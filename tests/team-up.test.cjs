"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const read = file => fs.readFileSync(require.resolve("../src/renderer/"+file), "utf8");

test("team-up is memory only, checks live quest state and retires on timeout or owner change",()=>{
  let now=0, owner="first", tick, shown=false;
  const recap={dataset:{}},time={}, stage={}, frame={questLog:[{id:7,complete:false}]};
  const slot={
    dataset:{},scrollIntoView(){},replaceChildren(){shown=false;},
    set innerHTML(value){shown=value;},get firstChild(){return !!shown;},
    querySelector(key){return key==="[data-team-time]"?time:stage;}
  };
  const window={addEventListener(){},LiveLink:{status:()=>({signal:"live",liveProfileId:owner,frame,questPreview:{}})}};
  vm.runInNewContext(read("team-up.js"),{window,Date:{now:()=>now},setTimeout:f=>{tick=f;},clearTimeout(){}});
  const team=window.TeamUp;
  team.init({root:{addEventListener(){},querySelector:key=>key==="[data-team-recap]"?recap:slot},owner:()=>owner,profileId:()=>owner,esc:s=>s});
  team.start("first","Quest",15,7,0);
  assert.match(shown,/Quest/);
  assert.equal(time.textContent,"15 min left");
  assert.match(stage.textContent,/live log/);
  frame.combat=true; team.sync();assert.equal(shown,false);
  frame.combat=false; frame.questLog[0].complete=true; tick();
  assert.match(stage.textContent,/partner needs help/);
  frame.turnedIn=[7];tick();assert.match(stage.textContent,/turned it in/);
  team.observe({questId:7,expiresAt:2000});
  now=15*60000;tick();assert.equal(shown,false);
  assert.match(recap.innerHTML,/1 became ready · 1 turned in · 1 shared/);
  team.start(owner,"Gather",30,null,1);assert.match(shown,/Gather/);
  owner="second";team.sync();assert.equal(shown,false);
  owner="first";team.sync();assert.equal(shown,false);
});

test("requests use only exact remaining quantities and fit complete items into private chat drafts",()=>{
  const code=read("preparation.js");
  const messages=vm.runInNewContext(code.slice(code.indexOf("  function materialMessages("),code.indexOf("  function materialRequest("))+"materialMessages",{TextEncoder});
  const row={projectedPurchase:3,name:"Sunleaf",altStock:[{name:"Private"}]};
  const m={batchCurrent:true,selectedRecipe:{name:"Potion"},shoppingList:{rows:[row,
    {...row,projectedPurchase:0,name:"Have"}, {...row,steps:[{}],name:"Craft"}]}};
  assert.equal(messages(m).join(""),"Can anyone help with 3 × Sunleaf for Potion?");
  assert.equal(messages({...m,batchCurrent:false}).length,0);
  for(const bad of [{projectedPurchase:null},{name:"unsafe|H"},{name:"bad\n/run"}]){
    assert.equal(messages({...m,shoppingList:{rows:[{...row,...bad}]}}).length,0);
  }
  m.shoppingList.rows=Array.from({length:8},(_,i)=>({...row,name:"葉".repeat(24)+i}));
  const lines=messages(m);
  assert.ok(lines.length>1);
  assert.ok(lines.every(line=>Buffer.byteLength(line)<=240));
  assert.equal(lines.join("").match(/3 ×/g).length,8);
});
