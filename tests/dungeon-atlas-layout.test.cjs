"use strict";
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { buildAtlas } = require('../src/core/dungeon-atlas.cjs');

test('official Forever briefings are available offline without joining anonymous encounters to a named dungeon', () => {
  const atlas = buildAtlas({ encounters: { encounters: [{ id: 100, name: 'Fixture boss', instanceMap: 9999, kills: 4, runs: 3 }] } });
  const { reviewedOn, dungeons } = atlas.officialForeverBriefings;
  assert.match(reviewedOn, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(dungeons.map(({ name, min, max }) => [name, min, max]), [
    ['Hall of Thanes', 13, 18], ['Ruins of Lordaeron', 15, 20], ['Excavation Site', 24, 29],
    ['City of Dalaran', 28, 33], ['The Drowned City', 35, 40], ['Krol’dok Stronghold', 40, 45],
    ['Alcaz Prison', 48, 53], ['Blackmaw Hold', 55, 60], ['Shaper’s Terrace', 58, 60],
  ]);
  assert.ok(dungeons.every(d => d.region && d.location && d.brief && !['entrance', 'mapId', 'instanceId', 'bosses'].some(key => Object.hasOwn(d, key))));
  assert.ok(dungeons.every(d => !atlas.entries.some(entry => entry.name === d.name)));
  const unknown = atlas.entries.find(entry => entry.id === 'forever-9999');
  assert.equal(unknown?.name, 'Forever instance 9999');
  assert.equal(unknown.entrance, null);
});

test('the atlas previews readiness in the catalog and keeps quest actions in the expanded entry',async()=>{
  const els=new Map(); let handle;
  const root={addEventListener(_type,fn){handle=fn;},querySelector(selector){ if(!els.has(selector))els.set(selector,{ addEventListener() {}, setAttribute() {} });return els.get(selector); },querySelectorAll:()=>[]};
  const dungeon={id:'rfc',name:'Ragefire Chasm',kind:'dungeon',difficulty:'right',zone:'Orgrimmar',levels:{min:13,max:18},mapId:0,entrance:{x:0.2,y:0.5},bosses:[],observedOnly:[],roles:[],prep:[],yourQuests:[],pickUp:[{id:5723,title:'Search for the Lost Satchel'}]};
  const window={backstage:{dungeonAtlas:async()=>({level:15,suggested:[],entries:[dungeon]})}};
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../src/renderer/dungeon-atlas.js'),'utf8'),{window,document:{querySelector:()=>root},CSS:{escape:s=>s},PageHero:{render:()=>''}});
  window.DungeonAtlas.mounted();
  await new Promise(setImmediate);
  const grid=root.querySelector('[data-atlas-grid]');
  assert.match(grid.innerHTML,/1 possible quest pickup/);
  assert.doesNotMatch(grid.innerHTML,/data-quest-open=/);
  root.querySelector('[data-atlas-card="rfc"]').scrollIntoView=()=>{};
  const click=()=>handle({target:{closest:selector=>selector==='[data-atlas-open]'?{dataset:{atlasOpen:'rfc'}}:null}});
  await click();
  assert.match(grid.innerHTML,/aria-expanded="true"/);
  assert.match(grid.innerHTML,/Search for the Lost Satchel/);
  assert.match(grid.innerHTML,/Possible quest pickups · Reference/);
  assert.match(grid.innerHTML,/data-quest-open="5723"/);
  assert.match(grid.innerHTML,/No usable entrance waypoint/);
  assert.doesNotMatch(grid.innerHTML,/data-atlas-(map|way)=/);
  await click();
  assert.doesNotMatch(grid.innerHTML,/data-quest-open=/);
});
