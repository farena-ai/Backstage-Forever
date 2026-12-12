"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs");
const {FieldSession,road}=require("../src/core/living-guide.cjs");
const {miniNowView}=require("../src/core/mini-now-window.cjs");
const travel=require("../src/core/travel-data.cjs").loadTravelReference(fs.readFileSync("data/forever-travel/pack.json"));
function example() {
  const profile={id:"a",clientBuild:require("../src/core/travel-sources.cjs").BUILD,
    faction:"Horde",source:{kind:"wow-addon",updatedAt:"2026-12-08T13:00:00.000Z"}};
  const frame={position:{mapId:1454,x:.31,y:.52},questLog:[{id:7,complete:false}],level:17};
  const a={status:"ok",profileId:"a",log:{live:true,inLog:1,ready:[],active:[{id:7,title:"The Road"}]},
    nextAction:{key:"quest:7",kind:"objective",source:"live",questId:7,title:"The Road",detail:"Check the gate",
      where:{mapId:1456,x:.6,y:.52},evidence:"game-waypoint"}};
  const session=new FieldSession();
  return {profile,frame,a,session,read:(options={},now=10000)=>session.read(profile.id,profile,a,frame,{travel,...options},now)};
}
test("walking guidance requires an eligible build and faction, live quest, marker and a documented connection",()=>{
  const {read,profile,a,frame}=example();
  assert.match(read().rows[0].title,/Orgrimmar.*Thunder Bluff/);
  assert.equal(read().route.steps.length,5);
  assert.equal(road(profile,1454,99999,travel),null);
  profile.faction="Alliance";assert.equal(read().route,null);
  profile.faction="Horde";profile.clientBuild="0.0.0.0";assert.equal(read().route,null);
  frame.position={...a.nextAction.where};
  assert.match(read().rows[0].title,/marked area/);
  a.nextAction.evidence="guessed";assert.equal(read().rows.some(r=>/marker/.test(r.title)),false);
  a.nextAction.source="saved";assert.deepEqual(read().rows,[]);
});
test("wrong character, incomplete frames, partial logs, combat and pauses never carry a live guide forward",()=>{
  for(const change of [{combat:true},{dead:true},{afk:true},{questLog:[]},{questLogHash:111},{position:null}]) {
    const {frame,read}=example();
    assert.ok(read());Object.assign(frame,change);assert.equal(read(),null);
  }
  const {read,a}=example();a.expedition={status:"parked"};assert.equal(read(),null);
  delete a.expedition;a.profileId="b";assert.equal(read(),null);
});
test("journal counts confirmed transitions once, resets on long gaps and never exports positions",()=>{
  const {read,frame,a,profile}=example();
  assert.equal(read().journal.ready,0);frame.questLog[0].complete=true;
  a.log.ready=a.log.active;a.log.active=[];frame.level++;
  const j=read().journal;assert.equal(j.ready,1);assert.equal(j.levels,1);
  assert.match(j.entries[0].title,/The Road/);
  assert.doesNotMatch(JSON.stringify(j),/position|0\.31/);
  frame.turnedIn=[7];frame.questLog=[{id:8,complete:false}];
  a.log.ready=[];a.log.active=[{id:8,title:"Next"}];
  assert.equal(read().journal.done,1);assert.equal(read().journal.done,1);
  assert.equal(read({},400000).journal.done,0);
  frame.level++;assert.equal(read({},401000).journal.levels,1);
  a.profileId=profile.id="b";assert.equal(read({},402000).journal.levels,0);
});
test("party wait is temporary, respects a different pinned quest and holds Mini Now at a shared stop",()=>{
  const {read,frame,a}=example();a.log.ready=a.log.active;a.log.active=[];
  a.nextAction.kind="turnin";frame.questLog[0].complete=true;
  a.cooperative={ownReady:true,title:"The Road",titleKnown:true,expiresAt:12000,questId:7,active:2};
  const guide=read();
  assert.equal(guide.route,null);assert.equal(guide.rows[0].kind,"group");assert.equal(guide.expiresAt,12000);
  const mini=miniNowView({...a,guide},null,a.nextAction);
  assert.equal(mini.step,null);assert.equal(mini.cue.title,guide.rows[0].title);
  assert.ok(read({pinned:8}).route);assert.ok(read({},12000).route);
});
test("session alternatives use actual local markers and saved supply leads, excluding skipped and stale stops",()=>{
  const {read,a,frame}=example();
  a.nextAction.where={...frame.position};
  const s={...a.nextAction,kind:"turnin",questId:8,key:"hand-in:8",title:"Market",reputation:{amount:15,faction:"Town"}};
  a.recommendations=[s,s,{...s,key:"expired",questId:9}];
  a.log.ready=[{id:8,title:s.title}];a.log.inLog++;frame.questLog.push({id:8,complete:true});
  a.campaign={profileId:"a",supplies:[{name:"Cloth",shortfall:2,leads:[{own:false,count:4,name:"Private"}]}]};
  const {choices}=read();assert.equal(choices.length,4);
  assert.equal(choices[1].stops.length,2);assert.match(choices[2].stops[0],/4 last seen/);
  assert.doesNotMatch(JSON.stringify(choices),/Private/);
  assert.equal(read({hidden:[s.key]}).choices.length,1);
  a.expedition={endsAt:20000};assert.deepEqual(read().choices,[]);assert.equal(read().rows[0].kind,"time");
  frame.freeBagSlots=0;assert.equal(read().rows[0].kind,"supply");
  frame.inInstance=true;assert.equal(read().rows[0].kind,"group");
});
test("addon mirrors the road, checks hand-in proximity, and reuses only the selected recipe outside combat",()=>{
  const r=require("node:child_process").spawnSync(process.execPath,[require.resolve("./lua-stdin.cjs")],{encoding:"utf8",timeout:20000,input:`
SlashCmdList={}
InCombatLockdown=function() return false end
dofile('addon/BackstageForever/BackstageForeverTravelData.lua')
dofile('addon/BackstageForever/BackstageForeverHUD.lua')
local c={clientBuild=BackstageForeverTravelData.roadBuild,faction='Horde',location={mapId=1454,x=.43,y=.55}}
local s={source='game',phase='t',destination={mapId=1456,x=.43,y=.55}}
assert(#BackstageForeverApproach(c,s).steps==5)
c.faction='Alliance'
assert(not BackstageForeverApproach(c,s))
s.destination.mapId=1454
assert(BackstageForeverApproach(c,s).line:find('hand%-in'))
s.source='guess'
assert(not BackstageForeverApproach(c,s))
dofile('addon/BackstageForever/BackstageForeverShop.lua')
BackstageForeverHUDSettings={profession={recipeId=33,skillLineId=7,crafts=2}}
local calls=0
BackstageForeverBuildProfessionCoach=function()
 calls=calls+1
 return {selectedRecipe={id=33},shoppingRows={{itemId=7,required=8}}}
end
GetItemCount=function() return 3 end
BackstageForeverShopUpdate(c)
assert(BackstageForeverMaterialHint('item:7'):find('5 short'))
assert(not BackstageForeverMaterialHint('item:9') and calls==1)
InCombatLockdown=function() return true end
assert(not BackstageForeverMaterialHint('item:7'))
InCombatLockdown=function() return false end
BackstageForeverHUDSettings.profession.recipeId=52
assert(not BackstageForeverMaterialHint('item:7') and calls==2)
BackstageForeverShopUpdate(nil)
assert(not BackstageForeverMaterialHint('item:7'))
`});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,"");
});
test("turning in the last quest records the hand-in but a bad page hash does not",()=>{
  const {read,a,frame}=example();
  read();a.log.active=[];a.log.inLog=0;frame.questLog=[];frame.turnedIn=[7];frame.questLogHash=55;
  assert.equal(read(),null);
  frame.questLogHash=0;assert.equal(read().journal.done,1);assert.equal(read().route,null);
});
test("a confirmed targeted receiver beats travel when nearby only, and never while a peer is catching up",()=>{
  const {read,a,frame}=example();a.log.ready=a.log.active;a.log.active=[];
  frame.questLog[0].complete=true;
  Object.assign(a.nextAction,{kind:"turnin",npcId:777,destination:"Receiver"});
  frame.target={npcId:777};assert.equal(read().rows[0].kind,"travel");
  frame.position={...a.nextAction.where};assert.match(read().rows[0].title,/targeting Receiver/);
  a.cooperative={active:1,ready:1,questId:7,titleKnown:true,title:"A",ownReady:true,expiresAt:14000};
  assert.equal(read().rows[0].kind,"group");
});
test("a newly finished tracked objective retires its stale marker without rewriting the saved snapshot",()=>{
  const {resolveLiveQuests}=require("../src/core/leveling.cjs");
  const {profile,frame}=example();
  profile.quests=[{id:7,title:"Two errands",complete:false,objectives:[{text:"First",done:false,fulfilled:1},{text:"Second",done:false}],destination:{mapId:1454}}];
  frame.quest={id:7,objectivesDone:[1,1,44]};
  const [changed]=resolveLiveQuests(profile,frame,null);
  assert.deepEqual(changed.liveFinished,[1]);assert.equal(changed.objectives[0].done,true);
  assert.equal(changed.objectives[0].fulfilled,undefined);assert.equal(changed.objectives[1].done,false);
  assert.equal(changed.destination,undefined);assert.equal(profile.quests[0].objectives[0].done,false);
  frame.quest.id=8;assert.equal(resolveLiveQuests(profile,frame,null)[0].destination.mapId,1454);
});
test("leveling pickup filter requires compatible corroboration and distinguishes unknown history",()=>{
  const {LevelingAdvisor}=require("../src/core/leveling.cjs");
  const facts=require("../src/core/quest-prerequisites.cjs").loadPrerequisites();
  const [id,[prior]]=facts.needs.find(([,ids])=>ids.length===1);
  const pack={sourceCommit:facts.sourceCommit,build:facts.build,quests:{[id]:{id,level:12,givers:[{kind:"npc",id:1}]}},
    npcs:{"npc:1":{id:1,name:"Giver",positions:[{mapId:1454,x:.3,y:.5}]}}};
  const advisor=new LevelingAdvisor({knowledge:{bundled:{pack}}});
  const p={level:12,clientBuild:pack.build,history:{completedIdsKnown:true,completedIds:[]}};
  assert.equal(advisor.available(1454,p).length,0);
  assert.equal(advisor.available(1454,p,false).length,1);
  p.quests=[{id:prior}];assert.equal(advisor.available(1454,p,false).length,0);
  p.quests=[];p.history.completedIds=[prior];assert.equal(advisor.available(1454,p).length,1);
  p.history.completedIds=[];pack.sourceCommit="different";assert.equal(advisor.available(1454,p).length,1);
});
test("trail, local learning and recap respect owner, age, privacy and reset",()=>{
  const ctx={window:{}};require("node:vm").runInNewContext(fs.readFileSync("src/renderer/living-guide.js","utf8"),ctx);
  const guide=ctx.window.LivingGuide;
  const atlas={enabled:id=>id==="A",visitSegments:()=>[{mapId:1,lastAt:100,points:[[.2,.2],[.4,.4]]}]};
  const here={mapId:1,x:.4,y:.4};
  assert.equal(guide.trail(atlas,"B",here,110),null);
  assert.equal(guide.trail(atlas,"A",here,200000),null);
  assert.equal(guide.trail(atlas,"A",here,110).back[0],.2);
  const data={getItem(){return this.value;},setItem(k,v){this.value=v;}};
  const c=require("../src/renderer/personal-companion.js").create(data);
  const live={signal:"live",liveProfileId:"A",frame:{position:here}};
  const g={profileId:"A",mapId:1,expiresAt:400,journal:{zones:3,done:2,minutes:1,levels:0,entries:[{title:"PRIVATE"}]}};
  assert.equal(c.recordSession("A",live,g,200),false);c.set("A","learning",true);
  assert.equal(c.recordSession("B",live,g,200),false);
  assert.equal(c.recordSession("A",live,g,500),false);assert.equal(c.recordSession("A",live,g,200),true);
  assert.doesNotMatch(guide.recap(g.journal)+data.value,/PRIVATE|position|mapId|entries/);
  assert.equal(c.read("A").bestHandIns,2);c.reset("A");assert.equal(c.read("A").bestHandIns,0);
});
test("the actual /bf here dispatcher explains a stop, escalates on a repeat and stays quiet in combat",()=>{
  const r=require("node:child_process").spawnSync(process.execPath,[require.resolve("./lua-stdin.cjs")],{encoding:"utf8",timeout:20000,input:`
local fired,asked,lines,clock,combat=nil,0,{},40,false
SlashCmdList={}
GetTime=function()return clock end
InCombatLockdown=function() return combat end
DEFAULT_CHAT_FRAME={AddMessage=function(_,m)lines[#lines+1]=m end}
CreateFrame=function()
 return {RegisterEvent=function()end,SetScript=function(_,event,callback)
   if event=='OnEvent' then fired=callback end
 end}
end
dofile('addon/BackstageForever/BackstageForeverTravelData.lua')
dofile('addon/BackstageForever/BackstageForeverHUD.lua')
CreateFrame=nil
fired(nil,'PLAYER_LOGIN')
local c={id='a',clientBuild=BackstageForeverTravelData.roadBuild,faction='Horde',location={mapId=1454,x=.3,y=.5}}
local s={questId=17,title='Current stop',source='game',phase='o',destination={mapId=1456,x=.3,y=.5}}
BackstageForeverBuildPlan=function()return {steps={s}} end
BackstageForeverHowCommand=function(word,id)
 assert(word=='how' and id==17)
 asked=asked+1
 return {'more'}
end
BackstageForeverHUDUpdate(c)
local run=SlashCmdList.BACKSTAGEFOREVER
run('here')
assert(table.concat(lines,' '):find('Razor Hill',1,true))
clock=42
run('HERE')
assert(asked==1)
run('here')
clock=61
run('here')
assert(asked==1)
combat=true
local n=#lines
run('here')
assert(#lines==n and asked==1)
combat=false
c.id='b'
BackstageForeverHUDUpdate(c)
run('here')
assert(asked==1 and #lines>n)
`});
  assert.equal(r.status,0,r.stderr);assert.equal(r.stderr,"");
});
