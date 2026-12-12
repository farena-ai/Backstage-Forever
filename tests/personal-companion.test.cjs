"use strict";
const test=require("node:test"), assert=require("node:assert/strict");
const {create,point,evidence}=require("../src/renderer/personal-companion.js");
const storage=()=>({getItem(){return this.raw},setItem(k,v){this.raw=v},removeItem(){delete this.raw}});
const live=(xp=0,mapId=1)=>({signal:"live",liveProfileId:"A",frame:{level:12,xpPercent:xp,position:{mapId},questLogHash:1}});
test("opt-in, no cross-character learning or private chat, reset and removal",()=>{
 const db=storage(), c=create(db);
 c.observe("A",live(),1000); assert.equal(db.raw,undefined);
 c.set("A","learning",true);
 c.observe("B",live(),2000); assert.equal(c.read("A").sessions.length,0);
 for(let i=0;i<20;i++) c.observe("A",live(i),3000+i*60000);
 assert.equal(create(db).minutes("A"),15);
 assert.ok(c.read("A").grind>0);
 assert.doesNotMatch(db.raw,/xpPercent|position|questLogHash|prompt/);
 c.set("A","learning",false);const before=db.raw;
 c.observe("A",live(40),1300000);assert.equal(db.raw,before);
 c.reset("A"); assert.equal(c.read("A").grind,0);
 c.remove("A");assert.equal(db.raw,undefined);
});
test("combat, AFK, mismatched characters and duplicate cues stay silent",()=>{
 const c=create(storage());
 assert.equal(c.cue("A",live(),"Road",1000),true);
 assert.equal(c.cue("A",live(),"Road",2500),false);
 for(const k of ["combat","afk","dead"]) {const f=live();f.frame[k]=true;assert.equal(c.cue("A",f,k,3000),false);}
 assert.equal(c.cue("B",live(),"Hi",3000),false);
 c.set("A","mode","Quiet");assert.equal(c.cue("A",live(),"Next",4000),false);
});
test("social, profession and detour evidence is bounded and applied once per change",()=>{
 const c=create(storage());c.set("A","learning",true);
 const a={profileId:"A",cooperative:{questId:2},expedition:{next:{key:"a",choice:"accepted-detour"}}};
 for(let i=0;i<4;i++) c.observe("A",live(i,i+1),i*60000,a);
 const x=c.read("A");assert.equal(x.group,1);assert.equal(x.detours,1);assert.ok(x.zones>=2);
 assert.equal(x.solo,0);
 c.solo("A",live());c.solo("A",live());assert.equal(c.read("A").solo,1);
 c.skill("A",live(),{skill:"Mining",at:6000},6500);assert.equal(c.read("A").skills.Mining,1);
});
test("route cards require a resolved historical point, AI text cannot create a link",()=>{
 const r={kind:"npc",npc:{status:"found",entities:[{id:5,name:"Guide",positions:[{mapId:12,x:.2,y:.3}]}]}};
 assert.equal(point(r).npcId,5);assert.equal(point({...r,kind:"ai"}),null);
 r.npc.entities[0].positions[0].x=2;assert.equal(point(r),null);
 assert.match(evidence({kind:"ai",text:"verified"}),/AI/);
 assert.doesNotMatch(evidence({kind:"ai",text:"verified"}),/Verified/);
});

test("interrupted play accumulates eligible time without counting paused XP",()=>{
 for(const pause of ["combat","dead","afk"]){
  const c=create(storage()); c.set("A","learning",true);
  for(let t=0;t<=1200;t++){
   const f=live(Math.floor(t/60));f.frame[pause]=t%60>=50;
   c.observe("A",f,t*1000);
  }
  assert.deepEqual(c.read("A").sessions,[16]);
  assert.equal(c.read("A").progress,0);
  assert.equal(c.minutes("A"),15);
 }
});
test("gaps and switching characters discard partial intervals",()=>{
 const c=create(storage());c.set("A","learning",true);
 c.observe("A",live(),0);c.observe("A",live(),45000);
 c.observe("A",live(),200000);c.observe("A",live(),245000);
 c.observe("B",live(),250000);c.observe("A",live(),260000);
 c.observe("A",live(),280000);assert.equal(c.read("A").active,0);
});
test("build metadata never implies an NPC is currently present",()=>{
 const msg={kind:"npc",npc:{status:"found",entities:[{name:"Cairne",id:1,build:"1",sourceCommit:"a",positions:[{mapId:1,x:.5,y:.4}]}]}};
 assert.match(evidence(msg),/^Last observed/);
 assert.doesNotMatch(evidence(msg),/verified/i);
});
