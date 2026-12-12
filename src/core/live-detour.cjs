"use strict";

const { createHash } = require("node:crypto");
const { matchingLiveFrame } = require("./character-freshness.cjs");
const { FRESH_MS } = require("./live-bridge.cjs");
const { usable } = require("./build-compat.cjs");
const { MAP_NAMES } = require("./map-names.cjs");

const MAX_QUESTS = 60;
const MAX_TRAINERS = 300;
const MAX_SUPPLY_STOPS = 12;
const STOP_RADIUS = .075;
const MAX_LOCAL_APPROACH = .22;
const MAX_LOCAL_EXTRA = .05;
const TURN_IN_EVIDENCE = new Set(["verified-turn-in", "game-waypoint"]);

const positive = n => Number.isSafeInteger(n) && n > 0;
const coordinate = n => Number.isFinite(n) && n >= 0 && n <= 1;
const position = point => positive(point?.mapId) && coordinate(point.x) && coordinate(point.y);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const samePosition = (a, b) => position(a) && position(b) && a.mapId === b.mapId && distance(a, b) <= .001;
const text = value => typeof value === "string" && value.trim() && value.length <= 240;

function completeQuestLog(frame, log) {
  const rows = frame.questLog;
  if (!log?.live || !Array.isArray(log.ready) || !Array.isArray(log.active) ||
      !Array.isArray(rows) || !rows.length || rows.length > MAX_QUESTS ||
      rows.length !== log.inLog || log.ready.length + log.active.length !== rows.length) return null;
  const entries = new Map();
  let hash = 0;
  for (const row of rows) {
    if (!positive(row?.id) || typeof row.complete !== "boolean" || entries.has(row.id)) return null;
    entries.set(row.id, row.complete);
    hash = (hash * 31 + row.id % 251 + Number(row.complete)) % 256;
  }
  if (frame.questLogHash != null && hash !== frame.questLogHash) return null;
  const seen = new Set();
  for (const [expected, quests] of [[true, log.ready], [false, log.active]]) {
    for (const quest of quests) {
      if (seen.has(quest?.id) || entries.get(quest?.id) !== expected) return null;
      seen.add(quest.id);
    }
  }
  for (const id of Array.isArray(frame.turnedIn) ? frame.turnedIn.slice(0, MAX_QUESTS) : []) entries.delete(id);
  return entries;
}

function validTurnIn(step, log) {
  return step?.kind === "turnin" && positive(step.questId) && step.key === `hand-in:${step.questId}` &&
    text(step.title) && step.source === "live" && TURN_IN_EVIDENCE.has(step.evidence) &&
    position(step.where) && log.get(step.questId) === true;
}

function currentStop(step, log) {
  if (validTurnIn(step, log)) return step;
  if (step?.kind === "objective" && positive(step.questId) && step.key === `quest:${step.questId}` &&
      text(step.title) && step.source === "live" && step.evidence === "game-waypoint" &&
      position(step.where) && log.get(step.questId) === false) return step;
  return null;
}

function sharedQuestStop(advice, group, frame) {
  if (!group || (group.ownReady && group.active > 0) || !frame || frame.dead || frame.combat) return null;
  const log = completeQuestLog(frame, advice.log);
  if (!log || log.get(group.questId) !== group.ownReady) return null;
  const step = [advice.nextAction, ...(advice.recommendations || []).slice(0, MAX_QUESTS)]
    .find(candidate => candidate?.questId === group.questId && currentStop(candidate, log));
  return step || null;
}

function nodeMap(node) {
  // A town may share its parent's map without representing where a road can be joined.
  if (!node || !["city", "zone"].includes(node.kind)) return null;
  if (positive(node.position?.uiMap)) return node.position.uiMap;
  const ids = Object.keys(MAP_NAMES).filter(id => MAP_NAMES[id] === node.label);
  return ids.length === 1 ? Number(ids[0]) : null;
}

function documentedRoad(pack, profile, origin, destination) {
  if (!usable(pack?.build, profile.clientBuild) || !Array.isArray(pack.nodes) || !Array.isArray(pack.itineraries)) return null;
  const nodes = new Map(pack.nodes.map(node => [node.id, nodeMap(node)]));
  const road = pack.itineraries.find(road => road.mode === "road" &&
    (road.faction === "neutral" || road.faction === profile.faction) &&
    nodes.get(road.from) === origin && nodes.get(road.to) === destination);
  if (!road) return null;
  return {
    id: road.id, from: road.from, to: road.to, build: pack.build, reviewedOn: pack.reviewedOn,
    sourceIds: [...road.sourceIds], steps: [...road.steps],
  };
}

function nearbyTrainers(pack, profile, level, anchor) {
  if (!text(profile.className) || !["Alliance", "Horde"].includes(profile.faction) ||
      !positive(level) || !usable(pack?.build, profile.clientBuild) || !Array.isArray(pack.trainers)) return [];
  const title = `${profile.className} Trainer`.toLowerCase();
  const results = [];
  for (const trainer of pack.trainers.slice(0, MAX_TRAINERS)) {
    if (!positive(trainer.id) || !text(trainer.name) || trainer.title?.toLowerCase() !== title ||
        !trainer.observedReactionsByFaction?.[profile.faction]?.some(reaction => reaction >= 4)) continue;
    const first = trainer.positions?.[0];
    if (!position(first) || first.mapId !== anchor.mapId || distance(first, anchor) > STOP_RADIUS ||
        !trainer.positions.every(point => position(point) && point.mapId === first.mapId && distance(first, point) <= .02)) continue;
    const skills = (trainer.services || []).filter(skill => positive(skill.observedLevel) &&
      skill.observedLevel <= level && skill.observedLevel >= level - 1 && text(skill.name)).slice(0, 6);
    if (!skills.length) continue;
    results.push({
      key: `train:${trainer.id}`, kind: "training", title: `Check training with ${trainer.name}`,
      destination: trainer.name, npcId: trainer.id, where: { ...first, mapName: MAP_NAMES[first.mapId] || null },
      evidence: "verified-trainer", source: "reference", build: pack.build, observedOn: trainer.lastSeen || null,
      detail: `${skills.map(skill => skill.name).join(", ")}. Check which skills you already know.`,
    });
  }
  return results;
}

function orderAdditions(start, original, added) {
  const path = order => {
    let previous = start, length = 0;
    for (const step of [...order, original]) {
      length += distance(previous, step.where);
      previous = step.where;
    }
    return length;
  };
  const reversed = [...added].reverse();
  const straight = path(added), reverse = path(reversed);
  return reverse + 1e-8 < straight ? { order: reversed, length: reverse } : { order: added, length: straight };
}

function chooseAdditions(origin, original, candidates, limit) {
  // First keep the certain gains and then prefer a supply stop tied to the current recipe.
  // The order walks back into the current stop, so the rest of the plan retains its anchor.
  const priority = { turnin: 0, supply: 1, training: 2 };
  const sorted = [...candidates].sort((a, b) => priority[a.kind] - priority[b.kind] ||
    Number(Boolean(b.reputation)) - Number(Boolean(a.reputation)) ||
    distance(original.where, a.where) - distance(original.where, b.where) || a.key.localeCompare(b.key));
  let kept = [];
  for (const stop of sorted) {
    if (kept.length >= 2) break;
    if (kept.some(previous => previous.key === stop.key || (stop.kind !== "turnin" && previous.kind === stop.kind))) continue;
    const choice = orderAdditions(origin, original, [...kept, stop]);
    if (choice.length <= limit) kept = choice.order;
  }
  return kept;
}

function gainText(stops) {
  const turnIns = stops.filter(stop => stop.kind === "turnin").length;
  const gains = [];
  if (turnIns) gains.push(`hand in ${turnIns} ready quest${turnIns === 1 ? "" : "s"}`);
  if (stops.some(stop => stop.kind === "supply")) gains.push("check a reagent vendor");
  if (stops.some(stop => stop.kind === "training")) gains.push("check class training");
  return gains.join(" and ");
}

/** Offer a small route comparison from trusted, already collected game observations. */
function buildLiveDetour(advice, { profile, liveStatus, pinnedQuest = null, allowPinnedPreview = false,
  trainerPack, travelPack, cooperative, supplyStops = [] } = {}) {
  if (advice?.status !== "ok" || !profile?.id || (advice.profileId != null && advice.profileId !== profile.id) ||
      !advice.character?.live || advice.character.dead ||
      (pinnedQuest != null && (!allowPinnedPreview || advice.nextAction?.questId !== pinnedQuest))) return null;
  const frame = matchingLiveFrame(profile, liveStatus);
  if (!frame || frame.dead || frame.combat || frame.afk || !Number.isFinite(frame.ageMs) || frame.ageMs < 0 || frame.ageMs > FRESH_MS ||
      !samePosition(frame.position, advice.character.position)) return null;
  const log = completeQuestLog(frame, advice.log);
  const original = log && currentStop(advice.nextAction, log);
  if (!original) return null;

  const player = frame.position, anchor = original.where, local = player.mapId === anchor.mapId;
  const road = local ? null : documentedRoad(travelPack, profile, player.mapId, anchor.mapId);
  if (!local && !road) return null;
  const start = local ? player : anchor;
  const direct = distance(start, anchor);
  if (local && direct > MAX_LOCAL_APPROACH) return null;

  const nearbyTurnIns = (advice.recommendations || []).slice(0, MAX_QUESTS)
    .filter(step => step.key !== original.key && validTurnIn(step, log) && step.where.mapId === anchor.mapId &&
      distance(anchor, step.where) <= STOP_RADIUS);
  const trainers = nearbyTrainers(trainerPack, profile, advice.character.level, anchor);
  const suppliers = supplyStops.slice(0, MAX_SUPPLY_STOPS).filter(step => step.kind === "supply" &&
    typeof step.key === "string" && step.manual === true && step.evidence === "reference" && text(step.title) &&
    step.source === "reference" && position(step.where) && step.where.mapId === anchor.mapId &&
    distance(anchor, step.where) <= STOP_RADIUS);
  const allowance = local ? MAX_LOCAL_EXTRA : STOP_RADIUS * 2;
  const added = chooseAdditions(start, original, [...nearbyTurnIns, ...suppliers, ...trainers], direct + allowance);
  if (!added.length) return null;
  const stops = [...added, original];
  const material = stops.map(step => [step.key, step.where.x, step.where.y, step.evidence, step.npcId, step.destination])
    .sort(([a], [b]) => a.localeCompare(b));
  const receipt = createHash("sha256").update(JSON.stringify(material)).digest("hex").slice(0, 24);
  const shared = cooperative ? [cooperative, ...(cooperative.others || [])] : [];
  const partyGoal = stops.find(step => step.kind === "turnin" && shared.some(row =>
    row.questId === step.questId && row.stage === "turn-in" && row.ownReady && row.ready > 1))?.questId;
  const reputation = stops.find(step => step.reputation)?.reputation;
  const reward = reputation
    ? ` The reference lists ${reputation.estimated ? "about " : ""}${reputation.amount} ${reputation.faction} reputation toward ${reputation.target} as a hand-in reward.` : "";
  return structuredClone({
    key: [player.mapId, anchor.mapId, original.key, receipt, road?.id || "local", partyGoal || ""].join("|"),
    status: "opportunity", original, first: stops[0], stops, added,
    why: `You can ${gainText(stops)} near your current destination.${reward}${partyGoal ? " Your party is ready for one of these hand-ins." : ""}`,
    comparison: {
      kind: local ? "same-map" : "documented-road", minutes: null, road,
      detail: local
        ? "These stops are close on the same map. Walking time and obstacles are unknown."
        : "The reviewed road leads to the destination area. The extra stops are nearby on that map. Walking time is unknown.",
    },
  });
}

module.exports = { buildLiveDetour, sharedQuestStop, completeQuestLog, validTurnIn };
