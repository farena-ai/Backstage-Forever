"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {preview,errand}=require("../src/core/adventure-intelligence.cjs");
const where={mapId:14,x:.4,y:.3};
const frame={position:where,questLog:[{id:1,complete:false}],questLogHash:1};
const task={kind:"objective",source:"live",key:"quest:1",questId:1,title:"Supplies",where,evidence:"game-waypoint"};
const pickup={kind:"pickup",source:"reference",evidence:"reference",key:"pickup:2",title:"Pick up a quest",questId:2,where};
const advice={nextAction:task,log:{active:[{id:1,turnIn:{name:"Ada"}}],ready:[],inLog:1,live:true},recommendations:[task,pickup]};
const details=()=>({questId:1,status:"match",links:{next:[{id:3,title:"Homeward"}]}});
const read=(f=frame,a=advice,opts={})=>preview(f,a,{details,...opts});
test("predicts a conditional follow-up and keeps the selected step",()=>{
 const p=read();
 assert.match(p.outlook,/Ada.*Homeward/);
 assert.deepEqual(p.stops,[pickup]);
 assert.equal(advice.nextAction,task);
 assert.equal(read(frame,advice,{pinnedQuest:1}).stops.length,0);
 assert.equal(read(frame,advice,{hidden:[pickup.key]}).stops.length,0);
 assert.equal(read(frame,{...advice,expedition:{endsAt:Date.now()+5000}}).stops.length,0);
});
test("quiet for incomplete, stale, switched, interrupted or already handed in objectives",()=>{
 for(const f of [null,{...frame,questLog:[]},{...frame,questLogHash:5},{...frame,combat:true},{...frame,turnedIn:[1]}])
   assert.equal(read(f),null);
 assert.equal(read(frame,{...advice,log:{...advice.log,live:false}}),null);
 assert.doesNotMatch(read(frame,advice,{details:()=>({status:"unknown"})}).outlook,/Homeward/);
});
test("only nearby, outstanding reference leads qualify",()=>{
 for(const step of [{...pickup,questId:1},{...pickup,where:{...where,mapId:13}},{...pickup,source:"guess"}])
  assert.equal(read(frame,{...advice,recommendations:[step]}).stops.length,0);
 assert.equal(errand(pickup,{...frame,turnedIn:[2]},advice),false);
});

const {LivingNow}=require("../src/core/living-now.cjs");
test("moving away from a pickup checks availability once and forgets it after acceptance",()=>{
 const s=new LivingNow(), a={...advice,allowErrands:true};
 const move=(x,at)=>s.read("a",{...frame,position:{...where,x}},a,at);
 move(.4,0);move(.42,1000);
 const scene=move(.445,2000);
 assert.equal(scene.leaving?.key,pickup.key);
 assert.match(scene.note,/availability/);
 assert.equal(s.read("a",{...frame,questLog:[...frame.questLog,{id:2,complete:false}]},a,3000).leaving,null);
});
test("a return point belongs to this character and quest only",()=>{
 const s=new LivingNow();
 function at(owner,x,time) {
  const f={...frame,position:{...where,x}};
  const scene=s.read(owner,f,advice,time);
  s.trip(scene,read(f),f,null,time);
  return scene.trip;
 }
 assert.equal(at("a",.4,0).back,undefined);
 assert.deepEqual(at("a",.52,1000).back,where);
 assert.equal(at("b",.52,2000).back,undefined);
 at("b",.4,3000);
 s.read("b",null,null,4000);
 assert.equal(at("b",.52,5000).back,undefined);
});
test("sustained recorded loot, party and reputation are independent of availability",()=>{
 const now=Date.now();
 const records=[0,50000,90000].map(age=>({mapId:14,method:"mining",evidence:"observed-gathering-loot",observedAt:new Date(now-age).toISOString()}));
 assert.equal(read(frame,advice,{records,now}).gathering,"Mining");
 assert.equal(read(frame,advice,{records,now:now+900001}).gathering,null);
 assert.equal(read(frame,advice,{records:records.slice(0,2),now}).gathering,null);
 const a={...advice,nextAction:{...task,reputation:{estimated:true,amount:100,faction:"Darkspear"}}};
 assert.match(read(frame,a).outlook,/About 100 reputation with Darkspear/);
 const s=new LivingNow(),scene=s.read("a",frame,a,now);
 s.trip(scene,read(frame,a),frame,{questId:1,ready:2,active:1});
 assert.equal(scene.trip.party.ready,2);
 s.trip(scene,read(frame,a),frame,null);
 assert.equal(scene.trip.party,undefined);
});
test("never sends players back to completed chains and prioritizes prerequisite hints",()=>{
 const a={...advice,log:{...advice.log,completed:[3]}};
 const p=read(frame,a,{stuck:true,details:()=>({...details(),prerequisites:[{kind:"needs",quests:[{title:"First",done:false}]}]})});
 assert.match(p.hint,/First/);
 assert.doesNotMatch(p.outlook,/Homeward/);
});
