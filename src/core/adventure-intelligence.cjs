"use strict";

const { completeQuestLog, validTurnIn } = require("./live-detour.cjs");
const valid = p => Number.isSafeInteger(p?.mapId) && p.mapId > 0 &&
  [p.x,p.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
const distance = (p,q) => valid(p) && valid(q) && p.mapId === q.mapId ? Math.hypot(p.x-q.x,p.y-q.y) : Infinity;

function errand(step, frame, advice) {
  if (step?.source !== "reference" || step.evidence !== "reference" || !step.key || !valid(step.where)) return false;
  if (step.kind === "training") return Boolean(advice.training?.newNow?.length);
  if (step.kind === "supply") return Boolean(step.observedOn);
  return step.kind === "pickup" && Number.isSafeInteger(step.questId) &&
    !frame.questLog.some(q => q.id === step.questId) && !frame.turnedIn?.includes(step.questId) &&
    !advice.log.completed?.includes(step.questId);
}

// Count distinct loot observations spanning at least a minute. A skill-up alone isn't a gathering run.
function gathering(records, mapId, now) {
  for (const method of ["mining","herbalism"]) {
    const times = new Set();
    for (const r of records || []) {
      if (r.mapId !== mapId || r.method !== method || r.evidence !== "observed-gathering-loot") continue;
      const age = now - Date.parse(r.observedAt);
      if (age >= 0 && age < 900000) times.add(age);
    }
    if (times.size >= 3 && Math.max(...times)-Math.min(...times) >= 60000)
      return method === "mining" ? "Mining" : "Herbalism";
  }
  return null;
}

function preview(frame, advice, options = {}) {
  const task = advice?.nextAction, here = frame?.position;
  if (!valid(here) || frame.dead || frame.afk || frame.combat || frame.inInstance || frame.resting ||
      advice.automaticPlan?.status === "held" || ["paused","parked"].includes(advice.expedition?.status) ||
      advice.automaticOptions?.preparation?.page === "guild" || !task || task.source !== "live") return null;
  const log = completeQuestLog(frame, advice.log);
  const ready = task.kind === "turnin";
  if (!log || !log.has(task.questId) || log.get(task.questId) !== ready || (!ready && task.kind !== "objective")) return null;
  const { hidden = [], pinnedQuest, details, now = Date.now() } = options;
  if (hidden.includes(task.key)) return null;
  const quest = (ready ? advice.log.ready : advice.log.active).find(q => q.id === task.questId);
  const info = details?.(task.questId);
  const match = info?.status === "match" && info.questId === task.questId ? info : null;
  const next = match?.links?.next?.[0];
  const receiver = !quest.turnIn?.guess && quest.turnIn?.evidence !== 'reference' && quest.turnIn?.name;
  const action = ready ? "Turn in the quest" : "Finish the objectives, then return";
  let outlook = action + (receiver ? " to " + receiver + "." : " at the quest destination.");
  if (next?.title && !log.has(next.id) && !frame.turnedIn?.includes(next.id) && !advice.log.completed?.includes(next.id))
    outlook += " Possible follow-up · " + next.title + ".";
  if (task.reputation) outlook += " " + (task.reputation.estimated ? "About " : "") + task.reputation.amount + " reputation with " + task.reputation.faction + ".";
  const end = advice.expedition?.endsAt ?? advice.automaticPlan?.endsAt;
  const minutes = Number.isFinite(end) ? Math.max(0,Math.ceil((end-now)/60000)) : null;
  const optional = pinnedQuest == null && !options.dismissed && (minutes == null || minutes > 5);
  const anchor = (ready ? validTurnIn(task, log) : task.evidence === "game-waypoint") && valid(task.where) ? task.where : null;
  const stops = [];
  if (optional) {
    const seen = new Set([task.key,...hidden]);
    for (const step of [...(advice.detour?.added || []),...(advice.recommendations || []),...(options.supplies || [])]) {
      if (!step || seen.has(step.key) || !(validTurnIn(step,log) || errand(step,frame,advice))) continue;
      seen.add(step.key);
      if (distance(anchor,step.where)<.04) stops.push(step);
    }
    stops.sort((a,b) => distance(a.where,anchor)-distance(b.where,anchor));
  }
  let hint = null;
  if (!ready && options.stuck) {
    const missing = match?.prerequisites?.find(f=>f.kind==="needs")?.quests?.find(q=>q.done===false && q.title);
    const creature = match?.record?.objectives?.find(o=>o.type==="monster");
    const name = creature && options.creatures?.[creature.objectId]?.name;
    if (missing) hint = "Check the earlier quest “"+missing.title+"” in your history.";
    else if (anchor && anchor.mapId !== here.mapId) hint = "The game waypoint is on another map. Check the destination before searching here.";
    else if (name) hint = "The quest lists "+name+". Check the remaining objective count in WoW.";
  }
  return {questId:task.questId, ready, outlook, minutes, optional, anchor, stops:stops.slice(0,3), hint,
    gathering:gathering(options.records,here.mapId,now)};
}

module.exports = { preview, errand, gathering, distance };
