"use strict";
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const {guidanceDecision} = require("../src/core/guidance-decision.cjs");

const position = {mapId: 1412, x: .2,y: .3};
const step = {key:"hand-in:42",questId:42,kind:"turnin",title:"Hand in Test",detail:"To Guide",
  where:{mapId:1412,x:.4,y:.5},destination:"Guide",source:"saved"};
const advice = {status:"ok",character:{position,live:true},log:{known:true,live:false},nextAction:step};
const live = {position,receivedAt:1000,questLog:[{id:42,complete:true}]};
const mixed = guidanceDecision("A",advice,live);

test("guidance separates position, log and saved fallback",()=>{
  assert.equal(mixed.evidence,"Live position · Last saved quest log");
  const current = {...advice,log:{known:true,live:true}};
  assert.equal(guidanceDecision("A",current,live).quests,"Live");
  assert.equal(guidanceDecision("A",current,{...live,combat:true}).quests,"Unknown");
  const saved = guidanceDecision("A",{...advice,character:{position}},null);
  assert.equal(saved.location,"Last saved");
  assert.equal(saved.receivedAt,null);
  assert.equal(guidanceDecision("A",{...advice,profileId:"B"},live),null);
  assert.equal(guidanceDecision("A",{...advice,nextAction:null},live),null);
});

test("moving without changing objectives keeps the action, switches and changing evidence retire it",()=>{
  assert.equal(guidanceDecision("A",advice,{...live,receivedAt:1100}).revision,mixed.revision);
  assert.notEqual(guidanceDecision("B",advice,live).revision,mixed.revision);
  for(const change of [{detail:"New target"},{where:position},{destination:"Another guide"},{key:"other"}])
    assert.notEqual(guidanceDecision("A",{...advice,nextAction:{...step,...change}},live).revision,mixed.revision);
  assert.notEqual(guidanceDecision("A",{...advice,log:{live:true}},live).revision,mixed.revision);
  assert.doesNotMatch(JSON.stringify(mixed),/Guide|Hand in Test|questLog|1412/);
});

test("map does not route on a late character switch or a changed stop",async()=>{
  let id="A",resolve;
  const context={window:{backstage:{questLoop:()=>new Promise(done=>{resolve=done;})},addEventListener(){}},
    characterSelectionPending:()=>false,profile:()=>({id})};
  vm.runInNewContext(fs.readFileSync(require.resolve("../src/renderer/world-map.js"),"utf8"),context);
  const map=context.window.WorldMapView;
  assert.match(map._nextActionMarkup(step,false,null,mixed),/Live position · Last saved quest log/);
  const first=map.focusCurrentAction(step,id,mixed,()=>true);
  id="B"; resolve({profileId:"A",nextAction:step,guidance:mixed});
  assert.equal(await first,false);
  id="A";
  const second=map.focusCurrentAction(step,id,mixed,()=>true);
  resolve({profileId:id,nextAction:step,guidance:{...mixed,revision:"changed"}});
  assert.equal(await second,false);
});
