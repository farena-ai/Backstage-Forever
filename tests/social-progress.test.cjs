"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const vm=require("node:vm");
const fs=require("node:fs");

function fixture(){
  let now=100000, owner="player", resolve;
  const requests=[], slot={dataset:{}}, frame={position:{mapId:1413},questLog:[{id:96}]};
  const profile={readiness:{workshop:{}}};
  const window={
    addEventListener(){},LiveLink:{status:()=>({signal:"live",liveProfileId:owner,questPreview:{},frame})},
    backstage:{soloNotice:(action,scope)=>new Promise(r=>{requests.push({action,...scope});resolve=r;})}
  };
  vm.runInNewContext(fs.readFileSync("src/renderer/social-progress.js","utf8"),{window,
    Date:{now:()=>now,parse:Date.parse},setTimeout(){},clearTimeout(){}});
  const api=window.SocialProgress;
  api.init({profileId:()=>owner,owner:()=>owner,character:()=>profile,esc:x=>x,
    root:{querySelector:()=>slot,addEventListener(){}},notify:assert.fail});
  slot.scrollIntoView=()=>{};
  return {frame,api,slot,requests,workshop:profile.readiness.workshop,change:()=>{owner="alt";api.sync();},
    advance:ms=>{now+=ms;api.sync();},reply:async view=>{resolve(view);await new Promise(setImmediate);}};
}
const scope={profileId:"player",mapId:1413};
const view={status:"ok",mine:{mapId:1413,questId:96,purpose:"learner",expiresAt:500000},
  notices:[{id:"a",mapId:1413,questId:95,contact:"Other",expiresAt:500000},
    {id:"b",mapId:1413,questId:96,contact:"Teacher",purpose:"mentor",title:"Quest",expiresAt:500000}]};
test("zone watch only browses by consent, checks exact live overlap and clears delayed replies",async()=>{
  const f=fixture();
  f.api.sync();assert.equal(f.requests.length,0);
  f.api.watch(scope);
  assert.deepEqual(f.requests,[{action:"browse",...scope}]);
  await f.reply(view);
  assert.match(f.slot.innerHTML,/Teacher/);
  f.frame.combat=true;f.advance(60001);
  assert.equal(f.requests.length,1);assert.equal(f.slot.innerHTML,"");
  f.frame.combat=false;f.api.sync();assert.equal(f.requests.length,2);
  f.api.refresh(scope,"dismiss",{status:"ok"});
  await f.reply(view);assert.doesNotMatch(f.slot.innerHTML,/Teacher/);
  f.advance(60001);f.change();await f.reply(view);
  assert.equal(f.slot.innerHTML,"");
});
test("leaving the zone or timing out stops checks",async()=>{
  for(const leave of [true,false]){
    const f=fixture();f.api.watch(scope);
    if(leave)f.frame.position.mapId=1456;
    f.advance(leave?1000:1200000);await f.reply(view);
    assert.equal(f.requests.length,1);assert.equal(f.slot.innerHTML,"");
  }
});
test("track net bag increases from complete newer saves on the original character only",()=>{
  const f=fixture();
  const materials=f.workshop.materials={complete:true,scope:"bags-0-4",observedAt:new Date(90000).toISOString(),items:[{itemId:7,count:2}]};
  f.api.track({character:{id:"player"},batchCurrent:true,coverage:{materials},selectedRecipe:{name:"Ink"},
    shoppingList:{rows:[{name:"Leaf",itemId:7,have:2,projectedPurchase:3}]}});
  materials.items[0].count=4;f.api.sync();assert.match(f.slot.innerHTML,/Leaf 0\/3/);
  materials.observedAt=new Date(101000).toISOString();materials.complete=false;
  f.advance(2000);assert.match(f.slot.innerHTML,/Leaf 0\/3/);
  materials.complete=true;f.api.sync();assert.match(f.slot.innerHTML,/Leaf 2\/3/);
  materials.items[0].count=8;materials.observedAt=new Date(102000).toISOString();
  f.api.sync();assert.match(f.slot.innerHTML,/Supplies covered/);
  f.change();assert.equal(f.slot.innerHTML,"");
});

test("a bounty watch pairs the opposite intent, same quest and activity and rejects expired or mismatched listings",async()=>{
 const f=fixture();f.api.watch(scope);
 const mine={mapId:1413,questId:96,band:16,purpose:"bounty",activity:"elite",expiresAt:600000};
 const candidate={...mine,purpose:"volunteer",title:"Call of Water",id:"c",contact:"Ready"};
 await f.reply({status:"ok",mine,notices:[{...candidate,contact:"Far",band:36},{...candidate,contact:"Wrong",activity:"craft"},
   {...candidate,contact:"Old",expiresAt:100},{...candidate,contact:"Same",purpose:"bounty"},candidate]});
 assert.match(f.slot.innerHTML,/Ready/);assert.doesNotMatch(f.slot.innerHTML,/Old|Wrong|Far|Same/);
 f.frame.questLog=[];f.api.sync();assert.doesNotMatch(f.slot.innerHTML,/Ready/);
});
