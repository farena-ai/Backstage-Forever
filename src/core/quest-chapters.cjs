"use strict";
const {usable} = require("./build-compat.cjs");

// Rebuild the book from this character's recorded hand-ins on demand. A reference
// edge describes a relationship and cannot establish eligibility or completion.
function questChapters(profile, ref, now = Date.now()) {
  const saved = Date.parse(profile?.source?.updatedAt);
  if (!Number.isFinite(saved) || !ref?.details || !usable(ref.pack?.build,profile.clientBuild)) return [];
  const history = profile.history;
  const recent = (history?.recent || []).filter(e=>Number.isSafeInteger(e.completedAt) &&
    e.completedAt > 0 && e.completedAt * 1000 <= Math.min(saved,now) && Number.isSafeInteger(e.id) && e.id > 0)
    .sort((a,b)=>b.completedAt-a.completedAt);
  const done = new Set(history?.completedIdsKnown ? history.completedIds : []);
  for (const e of recent) done.add(e.id);
  const active = new Map((profile.quests || []).map(q=>[q.id,q.title]));
  const result = [], seen = new Set();
  for (const e of recent) {
    if (seen.has(e.id)) continue;
    seen.add(e.id);
    if (seen.size > 24 || result.length === 12) break;
    const d = ref.details(profile,e.id);
    if (d.status !== "match" || !d.record?.title) continue;
    const links = [];
    if (!d.warnings?.some(w=>/cycle/i.test(w))) {
      const visited = new Set([e.id]);
      for (const kind of ["next","previous"]) {
        for (const edge of d.links?.[kind] || []) {
          if (!edge.title || visited.has(edge.id) || links.length >= 6) continue;
          visited.add(edge.id);
          const status = active.has(edge.id) ? "In saved log" : done.has(edge.id) ? "Turned in" : "Progress unknown";
          const title = active.get(edge.id) || edge.title;
          links.push({kind,status,title:title===d.record.title ? title+" (#"+edge.id+")" : title});
        }
      }
    }
    const maps = new Set((d.turnIns || []).flatMap(r=>r.positions || []).map(p=>p.mapId).filter(Boolean));
    result.push({id:e.id,title:d.record.title,at:e.completedAt*1000,mapId:maps.size===1?[...maps][0]:null,links});
  }
  return result;
}
module.exports={questChapters};
