"use strict";
const { relation } = require("./build-compat.cjs");
const { nodeInfo, professionSkill } = require("./gathering-loop.cjs");

function recent(row, now) {
  if (!(row.installs >= 2) || !/^\d{4}-\d\d-\d\d$/.test(row.lastSeen)) return false;
  const at = Date.parse(row.lastSeen + "T00:00:00Z");
  return at <= now && now - at < 31 * 86400000 && new Date(at).toISOString().slice(0,10) === row.lastSeen;
}

// A community position may be where someone looted or spoke to the NPC.
// It can support a marker but must never move one or establish a spawn.
function fieldEvidence(profile, step, here, campaign, { pack, community }, now) {
  const build = relation(pack?.build, profile.clientBuild);
  const notes = [];
  let conflict = false, supply = null;
  if (step) {
    if (step.evidence === "game-waypoint") notes.push("The marker came from your last save. The current log confirms the quest only.");
    if (build === "match" || build === "carried") {
      notes.push((build === "match" ? "Quest reference matches your build " : "Quest reference from another build of this patch · ") + pack.build + ".");
      if (step.npcId && step.where && step.kind === "turnin") {
        const spots = (community?.npcPositions?.get(step.npcId) || []).filter(p => recent(p,now));
        const same = spots.filter(p => p.mapId === step.where.mapId);
        const near = same.find(p => Math.hypot(p.x-step.where.x,p.y-step.where.y) <= .03);
        if (near) notes.push("NPC also reported near this marker · " + near.installs + " installs · last seen " + near.lastSeen + " UTC. Check in game.");
        else if (spots.length) {
          conflict = true;
          notes.push("Recent community sightings are elsewhere. The NPC may move. Check the quest text before travelling.");
        }
      }
    } else notes.push(build === "mismatch" ? "Quest reference is for another patch. Check this quest in WoW." : "Couldn’t check the quest reference against your game build.");
  }
  if (campaign?.supplies?.length && community?.nodesByMap && (build === "match" || build === "carried")) {
    const needs = new Map(campaign.supplies.filter(s => s.shortfall > 0 && s.itemId).map(s => [s.itemId,s]));
    const skill = {herb:professionSkill(profile,"herbalism"),ore:professionSkill(profile,"mining")};
    let nearest = .08;
    for (const n of community.nodesByMap.get(here.mapId) || []) {
      if (!needs.size) break;
      if (!skill[n.kind]) continue;
      const d = Math.hypot(n.x-here.x,n.y-here.y);
      if (!(d < nearest) || !recent(n,now)) continue;
      const info = nodeInfo(n.name);
      if (!info || info.kind !== n.kind || skill[n.kind] < info.skill) continue;
      const item = n.items?.find(i => i.installs >= 2 && needs.has(i.itemId));
      if (!item) continue;
      nearest = d;
      supply = needs.get(item.itemId).name + " · " + info.node + " reported around " +
        [n.x,n.y].map(v=>(v*100).toFixed(1)).join(", ") + " on this map · " + n.lastSeen + " UTC. Past gathering spot only. Check your saved shopping list.";
    }
  }
  if (supply) notes.push(supply);
  return {build,notes,conflict,supply};
}
module.exports = {fieldEvidence};
