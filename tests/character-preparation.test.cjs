"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const {prepare, createComparisons} = require("../src/core/character-preparation.cjs");
const now = Date.UTC(2026,11,12);
const profile = {id:"A",className:"Mage",level:24,clientBuild:"build",source:{updatedAt:new Date(now).toISOString()},
  readiness:{equipment:[{slot:5,itemId:1}]},ledger:{bags:{seenAt:now/1000,complete:true,items:[{id:2}]}}};
const nextAction = {kind:"turnin",questId:17,title:"Return the scroll"};
const advice = {status:"ok",profileId:"A",nextAction,character:{},training:{trainer:{name:"Teacher"},upcoming:[{level:25,spells:[{name:"Frostbolt"}]}]}};
const vendor = {kind:"supply",destination:"Quartermaster",detail:"Stock observed last week",key:"supply:2"};
const campaign = {profileId:"A",supplyStops:[vendor],next:{kind:"review-supplies",title:"Find silk",detail:"Two short",action:{page:"preparation",recipeId:33,skillLineId:4,label:"Open Professions"}}};
const data = {build:()=>"build",items:ids=>ids.map(id=>({id,name:"Robe "+id,quality:2,itemLevel:20,requiredLevel:20,classes:null,classId:4,subclassId:1,inventoryType:20,armor:40,stats:[{stat:"Intellect",amount:id*5}]}))};
const details = questId=>({status:"match",questId,rewards:{choices:[{itemId:3},{itemId:4}]}});

test("use client gear comparisons and reward choices without mutating the reference",()=>{
  const compare=createComparisons(), record=details(17);
  const items=compare(profile,nextAction,data,null,()=>record,now);
  assert.equal(items.bag.name,"Robe 2");
  assert.equal(items.reward.name,"Robe 4");
  assert.deepEqual(record,details(17));
  assert.equal(compare(profile,nextAction,data,null,()=>assert.fail(),now+500),items);
  assert.deepEqual(prepare(profile,advice,campaign,items,now).map(r=>r.kind),["reward","gear","craft"]);
  assert.equal(compare(profile,null,data,null,details,now).reward,undefined);
  assert.equal(compare({...profile,ledger:null},nextAction,data,null,details,now).bag,undefined);
  assert.equal(compare(profile,nextAction,data,null,id=>({...details(id),status:"reference"}),now).reward,undefined);
  assert.deepEqual(compare({...profile,clientBuild:"other"},nextAction,data,null,details,now),{});
});
test("planned supply stops come first only when matched, and fresh inventory retires the shortage",()=>{
  const a={...advice,living:{live:true,trip:{stops:[vendor]}}};
  const rows=prepare(profile,a,campaign,{},now);
  assert.equal(rows[0].title,"Near your stop · Quartermaster");
  assert.equal(rows[0].action.recipeId,33);
  assert.match(rows[1].detail,/Frostbolt/);
  assert.equal(prepare(profile,a,{...campaign,next:null},{},now)[0].kind,"training");
  assert.equal(prepare(profile,a,{...campaign,profileId:"B"},{},now)[0].kind,"training");
  assert.equal(prepare(profile,{...a,character:{liveLevel:25}},null,{},now).length,0);
});
test("combat, dead, paused, switched and stale gear never generate an equipment prompt",()=>{
  const items={bag:{name:"Robe",seen:now/1000}};
  for(const patch of [{character:{dead:true}},{living:{live:true,quiet:true}},{profileId:"B"},{automaticPlan:{status:"held"}}])
    assert.deepEqual(prepare(profile,{...advice,...patch},campaign,items,now),[]);
  assert.deepEqual(prepare(profile,{...advice,training:null},null,items,now+8*86400000),[]);
});
test("illustrated card escapes text and preserves owner-scoped profession handoff",()=>{
  const window={};
  require("node:vm").runInNewContext(require("node:fs").readFileSync(require.resolve("../src/renderer/campaign.js"),"utf8"),{window});
  const rows=prepare(profile,advice,campaign,{},now);
  rows[0].title="<untrusted>";
  const html=window.CampaignView.beforeLeaving(rows,"A",s=>String(s).replaceAll("<","&lt;"));
  assert.doesNotMatch(html,/<untrusted>/);
  assert.match(html,/data-campaign-owner="A"/);
  assert.match(html,/data-campaign-recipe="33"/);
  assert.match(html,/data-living-jump="train"/);
});

test("a profession and a nearby recorded find qualify, new bag evidence retires only the shortage",()=>{
  const record = {id:"personal",method:"herbalism",mapId:1413,x:.42,y:.21,observedAt:profile.source.updatedAt,
    itemIds:[9],clientBuild:"build",name:"Earthroot",evidence:"observed-gathering-loot"};
  const player = {...profile,gathering:{status:"available",recording:true,records:[record]},
    readiness:{workshop:{professions:{complete:true,observedAt:profile.source.updatedAt,items:[{skillLineId:182}]}}}};
  const a = {...advice,training:null,nextAction:{...nextAction,evidence:"verified-turn-in",where:{mapId:1413,x:.4,y:.2}}};
  const goal = {profileId:"A",supplies:[{itemId:9,name:"Earthroot",shortfall:2}]};
  const rows = prepare(player,a,goal,{},now);
  assert.equal(rows[0].kind,"gather");
  assert.equal(rows[0].findId,"find:personal");
  assert.match(rows[0].detail,/short by 2/);
  const {quickAnswer}=require("../src/core/quick-answers.cjs");
  const answer=quickAnswer("What should I do next?",{advise:()=>({...a,preparation:rows})});
  assert.match(answer.text,/Before you go.*Earthroot/);
  assert.doesNotMatch(answer.text,/0\.42/);
  goal.supplies[0].shortfall=0;
  assert.doesNotMatch(prepare(player,a,goal,{},now)[0].detail,/short by/);
  for (const change of [{clientBuild:"new"},{gathering:{...player.gathering,recording:false}},{readiness:{}}])
    assert.deepEqual(prepare({...player,...change},a,goal,{},now),[]);
  assert.deepEqual(prepare(player,{...a,living:{live:true,trip:{optional:false}}},goal,{},now),[]);
  record.mapId=1;
  assert.deepEqual(prepare(player,a,goal,{},now),[]);
});

test("wrapping up suppresses new errands while preserving the active turn-in comparison",()=>{
 const items={reward:{questId:17,name:"Robe"},bag:{seen:now/1000,name:"Tunic"}};
 const rows=prepare(profile,{...advice,expedition:{endsAt:now+300000}},campaign,items,now);
 assert.deepEqual(rows.map(r=>r.kind),["reward"]);
});
