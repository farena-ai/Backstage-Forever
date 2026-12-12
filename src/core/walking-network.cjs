"use strict";
// Walking corridors are reviewed, directed excerpts of the bundled Forever itineraries.
// Intermediate starts explicitly name their entry landmark. Never infer a reverse edge.
const {originForMap}=require("./travel.cjs");
const {MAP_NAMES}=require("./map-names.cjs");
const {BUILD}=require("./travel-sources.cjs");
const cache=new WeakMap();
const crossings=[
  ["org-tb-road",[1454,1411,1413,1412,1456],[0,1,2,4,5],
    ["","At Razor Hill","On the Gold Road near the Crossroads","From Bloodhoof Village"]],
  ["tb-org-road",[1456,1412,1413,1411,1454],[0,1,2,3,4],
    ["","At Bloodhoof Village","At the Crossroads","At Razor Hill"]],
];
function network(ref) {
  if(!ref || ref.build!==BUILD || !Array.isArray(ref.itineraries))return {};
  if(cache.has(ref))return cache.get(ref);
  const result={},maps=new Map();
  for(const id of Object.keys(MAP_NAMES)){
    const e=originForMap(Number(id));
    if(e)maps.set(e.id,Number(id));
  }
  const insert=(from,to,side,steps,via,source,entry="")=>{
    if(!from||!to||from===to||!steps.length)return;
    const bucket=result[from]||={};
    bucket[to]??={side,steps:entry?[entry+" · "+steps[0],...steps.slice(1)]:steps,via,source};
  };
  for(const r of ref.itineraries) {
    const from=maps.get(r.from),to=maps.get(r.to);
    const chain=crossings.find(([id])=>id===r.id)?.[1] ||
      (r.id==="tb-stonetalon-road"?[1456,1412,1442]:[from,to]);
    insert(from,to,r.faction,r.steps,chain,r.id);
  }
  for(const [source,path,cuts,entries] of crossings) {
    const route=ref.itineraries.find(r=>r.id===source);
    if(!route || route.steps.length!==cuts.at(-1))continue;
    for(let i=0;i<path.length-1;i++){
      for(let j=i+1;j<path.length;j++){
        insert(path[i],path[j],route.faction,route.steps.slice(cuts[i],cuts[j]),path.slice(i,j+1),source,entries[i]);
      }
    }
  }
  // The Crossroads is explicitly named on both roads. Stop before the southbound leg.
  const west=ref.itineraries.find(r=>r.id==="barrens-stonetalon-road");
  const east=ref.itineraries.find(r=>r.id==="org-tb-road");
  if(east && west && /Crossroads/i.test(east.steps[2]) && /Crossroads/i.test(west.steps[0])){
    for(const from of [1454,1411]){
      const approach=result[from]?.[1413];
      if(approach)insert(from,1442,east.faction,[...approach.steps,"On the Gold Road, head south to the Crossroads.",...west.steps],
        [...approach.via,1442],east.id+" + "+west.id);
    }
  }
  cache.set(ref,result);
  return result;
}
module.exports={network};
