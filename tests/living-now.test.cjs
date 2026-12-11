"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const { LivingNow } = require("../src/core/living-now.cjs");
function fixture() {
  const engine = new LivingNow();
  const advice = { character:{level:15}, log:{live:true}, nextAction:{kind:"objective",key:"quest:1",title:"Explore",questId:1},
    recommendations:[{kind:"turnin",key:"hand-in:2",questId:2,title:"Return",evidence:"verified-turn-in",where:{mapId:1,x:.5,y:.5}}] };
  const frame = {position:{mapId:1,x:.5,y:.5},quest:{id:1,objectivesDone:[]},questLog:[{id:1,complete:false},{id:2,complete:true}],level:15};
  const read=(t,more={},owner="A")=>engine.read(owner,{...frame, ...more,receivedAt:t},advice,t);
  return {engine,advice,read,frame};
}
test("a ready verified stop receding across samples earns one before-leaving cue",()=>{
  const {read}=fixture();const at=x=>({position:{mapId:1,x,y:.5}});
  assert.equal(read(1).mode,"Questing");
  assert.ok(!read(4000,at(.54)).leaving);
  const note=read(8000,at(.58));
  assert.equal(note.leaving.questId,2);
  assert.equal(read(8000,at(.58)).leaving.questId,2);
  assert.ok(!read(99000,at(.6)).leaving);
});
test("no departure alert for guesses, missing log, stale routes or an alt",()=>{
  for(const mode of ["guess","log","alt","hold","complete"]){
    const {read,advice,frame}=fixture();
    read(1);read(4000,{position:{mapId:1,x:.54,y:.5}});
    if(mode==="guess")advice.recommendations[0].evidence="likely-quest-giver";
    if(mode==="log")advice.log.live=false;
    if(mode==="hold")advice.automaticPlan={status:"held"};
    if(mode==="complete")frame.questLog[1].complete=false;
    assert.ok(!read(8000,{position:{mapId:1,x:.58,y:.5}},mode==="alt"?"B":"A").leaving);
  }
});
test("combat and AFK hold advice and resume only the unchanged task",()=>{
  for(const flag of ["combat","afk","inInstance","resting"]){
    const {read,advice}=fixture();read(0);
    assert.ok(!read(50,{[flag]:true}).leaving);
    assert.equal(read(1000).resume.questId,1);
    advice.nextAction={kind:"training",key:"train"};
    assert.ok(!read(1100).resume);
  }
});
test("only repeated active movement without a watched milestone produces a hint",()=>{
  const {read}=fixture();read(0);
  for(let i=1;i<=16;i++)read(i*20000,{position:{mapId:1,x:i%2?.52:.5,y:.5}});
  assert.ok(read(321000).stuck);
  assert.ok(!read(322000,{quest:{id:1,objectivesDone:[1]}}).stuck);
  assert.ok(!read(322001,{},"B").stuck);
});
test("stationary, disconnected and combat frames cannot fabricate progress",()=>{
  const {read,engine,advice}=fixture();read(0);
  assert.ok(!read(600000).stuck);
  assert.equal(read(601000,{combat:true,position:null}).quiet,true);
  const last=engine.read("A",null,advice,602000);
  assert.equal(last.live,false);assert.ok(!last.resume);
  assert.ok(!read(603000).resume);
});
test("priority respects confirmed hand-in, death, and reset",()=>{
  const {read,engine,advice}=fixture();advice.nextAction=advice.recommendations[0];
  assert.equal(read(0).mode,"Ready to turn in");
  assert.equal(read(100,{dead:true}).mode,"Recovery");
  engine.clear();assert.ok(!read(200).resume);
});

test("map and Companion retire hints on a changed owner, discovery, combat, or hand-in",()=>{
  const context={window:{}};
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../src/renderer/live-opportunity.js"),"utf8"),context);
  const select=context.window.LiveOpportunityView.living;
  const receipt={profileId:"a",living:{live:true,mode:"Before you leave",leaving:{questId:2},mapId:1}};
  const live={signal:"live",liveProfileId:"a",questPreview:{},frame:{questLog:[{id:2,complete:true}],position:{mapId:1}}};
  const show=(patch={})=>select(receipt,{profileId:"a",live,...patch});
  assert.equal(show(),receipt.living);
  for(const patch of [{profileId:"b"},{pending:true},{discovery:true},{live:{...live,signal:"stale"}},{live:{...live,liveProfileId:"b"}}]) assert.equal(show(patch),null);
  for(const patch of [{combat:true},{afk:true},{dead:true},{position:{mapId:2}},{turnedIn:[2]},{questLog:[]}])
    assert.equal(show({live:{...live,frame:{...live.frame,...patch}}}),null);
});

test("returning to a stop and fresh completion suppress a stale reminder",()=>{
  const {read}=fixture();read(1);
  const moving=x=>({position:{mapId:1,x,y:.5}});
  read(4000,moving(.54));const cue=read(8000,moving(.58));
  assert.equal(cue.expires,53000);
  assert.ok(!read(9000,{...moving(.59),turnedIn:[2]}).leaving);
});
test("without a fresh matching log the activity is never labeled as live progress",()=>{
  const {read}=fixture();
  assert.equal(read(0,{questLog:null}).mode,"Last saved quest log");
  assert.equal(read(1,{freeBagSlots:0}).mode,"Bags full");
  assert.equal(read(2,{mounted:true}).mode,"Traveling");
  assert.equal(read(3,{level:16}).mode,"Level up");
});

test("profession milestones interrupt the current quest once, then offer the same route",()=>{
  const {engine,read}=fixture();read(100);
  engine.profession("A",{skill:"Herbalism",rank:50,at:500},600);
  const gathering=read(650);
  assert.equal(gathering.mode,"Gathering");
  assert.match(gathering.note,/Herbalism.*50/);
  assert.equal(gathering.resource,"herb");
  assert.equal(read(61000).resume.questId,1);
  engine.profession("A",{skill:"Mining",rank:50,at:11000},80000);
  assert.ok(!read(80000).resource);
  engine.profession("A",{skill:"Mining",rank:50,at:82000},82000);
  assert.ok(!read(83000,{},"B").resource);
});
test("city context recognizes capital maps without inventing a nearby trainer",()=>{
 const {read}=fixture();
 assert.equal(read(100,{position:{mapId:1454,x:.35,y:.35}}).mode,"In town");
});

test("a short rest cannot make the same departure reminder nag again",()=>{
  const {read}=fixture();const moving=x=>({position:{mapId:1,x,y:.5}});
  read(1);read(2000,moving(.54));assert.ok(read(5000,moving(.58)).leaving);
  read(6000,{resting:true});
  read(8000);read(9000,moving(.54));assert.ok(!read(11000,moving(.58)).leaving);
});
test("a ready hand-in stays ahead of a profession cue without inventing skill progress",()=>{
  const {engine,read,advice}=fixture();read(100);
  engine.profession("A",{skill:"Mining",rank:75,at:500},600);
  advice.nextAction=advice.recommendations[0];
  assert.equal(read(700).mode,"Ready to turn in");
  assert.ok(!read(800).resource);
});
