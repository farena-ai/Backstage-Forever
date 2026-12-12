"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const {create,compareRoutes,spotlight}=require("../src/renderer/living-atlas.js");
const here={mapId:1,x:.2,y:.3};
test("visit limits are durable, apply immediately and never cross characters or zones",()=>{
 const storage={getItem(){return this.raw},setItem(k,v){this.raw=v}};
 const atlas=create(storage);
 for(const id of ["alt","hero"]){
  atlas.enable(id,true);
  for(let i=0;i<4;i++) atlas.record(id,1,here,100000*i);
 }
 assert.equal(atlas.retain("hero",2),false);
 assert.equal(atlas.retain("hero",1),true);
 assert.equal(atlas.points("hero",1).length,1);
 atlas.record("hero",1,here,600000);
 const loaded=create(storage);
 assert.equal(loaded.limit("hero"),1);
 assert.equal(loaded.points("hero",1).length,1);
 assert.equal(loaded.points("alt",1).length,4);
 assert.equal(loaded.clear("hero"),true);
 assert.deepEqual(loaded.visitSegments("hero"),[]);
});
test("productive means dated personal finds near a recorded visit, never shared or future sightings",()=>{
 const visit={mapId:1,firstAt:100,lastAt:500,points:[[.2,.3],[.21,.3]]};
 const finds=[{...here,kind:"find",gather:"ore",at:200},{...here,kind:"ore",at:200,community:true},{...here,kind:"find",gather:"ore",at:600}];
 const result=compareRoutes(1,[{...visit,firstAt:1000,lastAt:2000},visit],finds,[]);
 assert.equal(result.previous.count,0);
 assert.equal(result.best.count,1);
 assert.equal(result.recommended,null);
 assert.equal(compareRoutes(2,[visit],finds,[]).best,null);
});
test("adaptive accents respect skill, recipe, class, reputation, overrides and privacy",()=>{
 const pins=[{...here,id:"1",kind:"class-trainer",sub:"Mage Trainer"},{...here,id:"2",kind:"ore",skill:20,itemIds:[4]},
 {...here,id:"3",kind:"quest-turnin",questId:7}];
 const context={className:"Mage",skills:{ore:10},items:[4],rep:[7],mode:"auto"};
 assert.deepEqual(spotlight(pins,context).map(p=>p.id).sort(),["1","3"]);
 assert.deepEqual(spotlight(pins,{...context,mode:"craft",skills:{ore:25}}).map(p=>p.id),["2"]);
 assert.deepEqual(spotlight(pins,{...context,mode:"off"}),[]);
 assert.deepEqual(spotlight(pins,{...context,mode:"reputation",hidden:true}),[]);
});

test("suggestions require multiple eligible points, ignore cross-zone and unknown observations",()=>{
 const spots=[{...here,method:"ore",eligible:true},{...here,x:.22,method:"herb",eligible:null},
   {...here,mapId:2,x:.24,method:"ore",eligible:true}];
 assert.equal(compareRoutes(1,[],[],spots).recommended,null);
 spots.push({...here,x:.25,method:"ore",eligible:true});
 assert.deepEqual(compareRoutes(1,[],[],spots).recommended.points,[[.2,.3],[.25,.3]]);
});
test("personal, observed, community and reference points retain different labels",()=>{
 const {pointSource}=require("../src/renderer/living-atlas.js");
 assert.equal(pointSource({kind:"find"}),"Your saved find");
 assert.equal(pointSource({kind:"community",community:true,yours:true}),"Community · also seen by you");
 assert.equal(pointSource({kind:"community",community:true}),"Community report");
 assert.equal(pointSource({kind:"quest-giver"}),"Reference");
 assert.equal(pointSource({kind:"quest-turnin"}),"Quest log + reference");
});

test("dungeon accents require an actual saved quest and a matching Forever reference",()=>{
 const {accessQuests}=require("../src/core/world-map.cjs");
 const pack=require("../data/forever/pack.json");
 const p={quests:[{id:7487,title:pack.quests[7487].title}]};
 assert.deepEqual(accessQuests(p,pack),[7487]);
 assert.deepEqual(accessQuests(p,null),[]);
 assert.deepEqual(accessQuests({...p,quests:[]},pack),[]);
 assert.deepEqual(accessQuests({...p,quests:[{id:7487,title:"Different quest"}]},pack),[]);
});

test("a nearer equally relevant stop wins, but an active quest still takes priority",()=>{
 const pins=[{...here,x:.7,kind:"quest-turnin",questId:1},{...here,x:.21,kind:"quest-turnin",questId:2}];
 assert.equal(spotlight(pins,{here})[0].questId,2);
 assert.equal(spotlight(pins,{here,questId:1})[0].questId,1);
});
