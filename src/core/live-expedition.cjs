"use strict";

const { direction } = require("./next-step.cjs");
const { usable } = require("./build-compat.cjs");
const { MAP_NAMES } = require("./map-names.cjs");

const DURATIONS = [15, 30, 60];
const QUEST_EVIDENCE = new Set(["verified-turn-in", "recorded-objective", "game-waypoint"]);
const STOPS_FOR_DURATION = { 15: 2, 30: 3, 60: 4 };
const MAX_HISTORY = 40;
const WRAP_UP_MS = 5 * 60_000;
const CHOICES = {
  "accepted-detour": "You chose to make this hand-in first. Your previous route is still available.",
  "continue-chain": "The next quest in this chain is in your live quest log.",
  group: "Following your party leader’s shared quest order.",
  pinned: "Your pinned quest takes priority.",
  "existing-stop": "You’re still on course for this stop.",
  "requested-repair": "You included a repair stop.",
  "same-zone": "This stop is in the zone used for your route.",
  "shared-priority": "This is the highest available stop in your shared plan.",
  "wrap-up": "Time is short. Your live quest log shows this nearby hand-in is ready.",
};
const hasPoint = p => Number.isSafeInteger(p?.mapId) && p.mapId > 0 &&
  [p.x, p.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);

function initialProgress(advice) {
  return {
    seenSave: Date.parse(advice.character?.savedAt) || 0,
    alreadyCompleted: new Set([...(advice.log?.completed || []), ...(advice.log?.liveCompleted || [])]),
    liveMap: null, nextKey: null, nextChoice: null, tracked: new Map(), confirmedTurnIns: new Set(), completed: [], progress: null,
  };
}

function startExpedition(advice, { minutes, repairs = false }, now = Date.now()) {
  if (advice?.status !== "ok" || !DURATIONS.includes(minutes) || typeof repairs !== "boolean") return null;
  return { ...initialProgress(advice), minutes, repairs, endsAt: now + minutes * 60_000 };
}

function startAutomaticExpedition(advice) {
  return { ...initialProgress(advice), automatic: true, minutes: null, repairs: false, endsAt: null };
}
function shortenExpedition(session, now = Date.now()) {
  if (!session || session.automatic || !Number.isSafeInteger(now) || session.fullEndsAt || session.endsAt - now <= WRAP_UP_MS) return false;
  session.fullEndsAt = session.endsAt;
  session.fullNextKey = session.nextKey;
  session.endsAt = now + WRAP_UP_MS;
  return true;
}

function resumeExpedition(session, now = Date.now()) {
  if (!session?.fullEndsAt || now >= session.fullEndsAt) return false;
  session.endsAt = session.fullEndsAt;
  session.nextKey = session.fullNextKey;
  session.nextChoice = null;
  delete session.fullEndsAt;
  delete session.fullNextKey;
  return true;
}

function clearDetour(session) {
  session.detourQuest = null;
  session.nextKey = session.detourReturnKey ?? null;
  session.nextChoice = null;
  delete session.detourReturnKey;
}

function trackStops(session, stops) {
  for (const stop of stops) {
    session.tracked.delete(stop.key);
    session.tracked.set(stop.key, stop);
  }
  while (session.tracked.size > MAX_HISTORY) session.tracked.delete(session.tracked.keys().next().value);
}

function repairStop(pack, profile, here) {
  if (!hasPoint(here) || profile?.source?.kind !== "wow-addon" ||
      !["Alliance", "Horde"].includes(profile.faction) || !pack?.builds?.some(build => usable(build, profile.clientBuild))) return null;
  let best = null;
  for (const vendor of pack.vendors) {
    const reactions = vendor.observedReactionsByFaction?.[profile.faction];
    if (!vendor.repairs || !reactions?.length || !reactions.every(value => value >= 4 && value <= 8) ||
        !vendor.positions.length || vendor.positions.some(position => position.mapId !== here.mapId)) continue;
    for (const position of vendor.positions) {
      if (!hasPoint(position)) continue;
      const range = direction(here, position)?.distance;
      if (range <= .24 && (!best || range < best.range)) best = { vendor, position, range };
    }
  }
  if (!best) return null;
  const { vendor, position } = best;
  return {
    key: `repair:${vendor.id}`, kind: "repair", title: `Repair at ${vendor.name}`,
    detail: `Repairs observed ${vendor.lastSeen}. Confirm availability in WoW.`,
    where: { ...position, mapName: MAP_NAMES[position.mapId] || null },
    destination: vendor.name, npcId: vendor.id, source: "reference", evidence: "reference",
    spoken: `Check repairs at ${vendor.name}.`, reason: "You added a repair stop.", manual: true,
  };
}

function updateExpedition(session, advice, recommendations, { now = Date.now(), pinnedQuest = null, groupQuest = null, repair = null, confirm = null, linkedQuest } = {}) {
  const { character, log } = advice;
  const deadline = session.automatic ? Infinity : session.endsAt;
  const wrapUp = deadline - now <= WRAP_UP_MS;
  const canResume = session.fullEndsAt > now;
  const result = { minutes: session.minutes, endsAt: session.endsAt, completed: session.completed, stops: [], next: null,
    progress: session.progress, wrapUp, canResume, resumeUntil: canResume ? session.fullEndsAt : null };
  if (now >= deadline && !canResume) return { ...result, status: "expired" };
  if (character?.dead) return { ...result, status: "paused" };
  const savedAt = Date.parse(character?.savedAt) || 0;
  const newSavedLog = savedAt > session.seenSave && !log?.live;
  const newSavedCompletion = newSavedLog || session.automatic && savedAt > session.seenSave;
  session.seenSave = Math.max(session.seenSave, savedAt);
  const inLog = session.automatic ? new Set([...(log?.active || []), ...(log?.ready || [])].map(quest => quest.id)) : null;
  const reported = [...(log?.liveCompleted || []), ...(newSavedCompletion ? log?.completed || [] : [])];
  const turnedIn = new Set(inLog ? reported.filter(id => !inLog.has(id) &&
    !session.alreadyCompleted.has(id) && !session.confirmedTurnIns.has(id)) : reported);
  for (const id of turnedIn) if (!session.alreadyCompleted.has(id)) session.confirmedTurnIns.add(id);
  const ready = new Set(log?.live || newSavedLog ? (log?.ready || []).map(quest => quest.id) : []);
  const finished = [...session.tracked.values()].filter(stop =>
    (stop.manual && stop.key === confirm && session.nextKey === stop.key) ||
    (!stop.manual && (turnedIn.has(stop.questId) || (stop.kind === "objective" && ready.has(stop.questId)))));
  const handIns = finished.filter(stop => !stop.manual && turnedIn.has(stop.questId));
  const advanced = handIns.find(stop => stop.key === session.nextKey) || handIns[0];
  if (advanced) {
    session.progress = { questId: advanced.questId, title: advanced.title,
      source: log?.liveCompleted?.includes(advanced.questId) ? "live" : "saved" };
  }
  session.completed = [...session.completed, ...finished].slice(-MAX_HISTORY);
  for (const stop of finished) session.tracked.delete(stop.key);
  if (now >= deadline) return { ...result, completed: session.completed, progress: session.progress, status: "parked" };
  const done = new Set(session.completed.map(stop => stop.key));
  const here = character?.position;
  const moved = character?.live && here?.mapId && session.liveMap !== here.mapId;
  if (character?.live && here?.mapId) session.liveMap = here.mapId;
  const candidates = recommendations.filter(step => {
    if (!hasPoint(step.where)) return false;
    if (inLog?.has(step.questId) && step.source === "live") return QUEST_EVIDENCE.has(step.evidence);
    if (done.has(step.key)) return false;
    if (step.kind === "training") return step.where.mapId === here?.mapId;
    return QUEST_EVIDENCE.has(step.evidence) && !session.confirmedTurnIns.has(step.questId) && !session.alreadyCompleted.has(step.questId);
  }).map(step => step.kind === "training" ? { ...step, manual: true } : step);
  if (session.repairs && repair && !session.completed.some(stop => stop.kind === "repair")) candidates.push(repair);
  const accepted = session.detourQuest &&
    candidates.find(step => step.kind === "turnin" && step.questId === session.detourQuest &&
      ["verified-turn-in", "game-waypoint"].includes(step.evidence));
  if (session.detourQuest && (turnedIn.has(session.detourQuest) || (log?.live && !ready.has(session.detourQuest)))) clearDetour(session);
  const liveMap = here?.mapId || null;
  const successor = session.automatic && pinnedQuest == null && advanced && advanced.key === session.nextKey &&
    log.liveCompleted?.includes(advanced.questId) && linkedQuest?.(advanced.questId);
  const chainStep = successor && candidates.find(step => step.questId === successor && step.source === "live" && step.where.mapId === liveMap);
  const finalHandIn = wrapUp && pinnedQuest == null && character?.live && log?.live &&
    candidates.filter(step => step.kind === "turnin" && ready.has(step.questId) && step.source === "live" && step.where.mapId === liveMap)
      .map(step => ({ step, distance: direction(here, step.where)?.distance }))
      .filter(stop => Number.isFinite(stop.distance) && stop.distance <= .12)
      .sort((a, b) => a.distance - b.distance)[0]?.step;
  // Same-map distance is useful for grouping, but never represents a walking time or a cross-zone route.
  const choices = [
    ["accepted-detour", session.detourQuest && accepted],
    ["pinned", candidates.find(step => step.questId === pinnedQuest)],
    ["group", groupQuest && candidates.find(step => step.questId === groupQuest && step.source === "live")],
    ["continue-chain", chainStep],
    ["wrap-up", finalHandIn],
    [["group", "pinned", "wrap-up", null].includes(session.nextChoice) ? "existing-stop" : session.nextChoice, !moved && candidates.find(step => step.key === session.nextKey)],
    ["requested-repair", candidates.find(step => step.kind === "repair")],
    ["same-zone", candidates.find(step => step.where.mapId === liveMap)],
    ["shared-priority", candidates[0]],
  ];
  const [choice, preferred] = choices.find(([, stop]) => stop) || [];
  const stops = preferred ? [preferred] : [];
  const remaining = candidates.filter(step => step.key !== preferred?.key);
  const stopLimit = wrapUp ? 1 : session.automatic ? 3 : STOPS_FOR_DURATION[session.minutes];
  while (stops.length && stops.length < stopLimit && remaining.length) {
    const origin = stops.at(-1).where;
    const nearest = session.outline ? 0 : remaining.reduce((best, step, index) =>
      (direction(origin, step.where)?.distance ?? Infinity) < (direction(origin, remaining[best].where)?.distance ?? Infinity) ? index : best, 0);
    stops.push(remaining.splice(nearest, 1)[0]);
  }
  const next = preferred ? { ...preferred, choice, choiceReason: CHOICES[choice],
    ...(session.automatic
      ? { reason: preferred.reason }
      : { expeditionEndsAt: session.endsAt, reason: `Your expedition’s next stop. ${preferred.reason}` }) } : null;
  trackStops(session, stops);
  session.nextKey = next?.key || null;
  session.nextChoice = next?.choice || null;
  return { ...result, completed: session.completed, progress: session.progress, stops: next ? [next, ...stops.slice(1)] : [], next,
    status: next ? "active" : session.completed.length ? "complete" : "waiting" };
}

module.exports = { DURATIONS, startExpedition, startAutomaticExpedition, updateExpedition, trackStops,
  repairStop, shortenExpedition, resumeExpedition, clearDetour };
