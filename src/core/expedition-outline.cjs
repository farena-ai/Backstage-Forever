"use strict";

const { createHash } = require("node:crypto");
const { DURATIONS } = require("./live-expedition.cjs");

const OUTLINE_KIND = "backstage-forever-route";
const MAX_STOPS = 8;
const MAX_LENGTH = 2048;
const QUEST_ID = id => Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
const EVIDENCE = {
  objective: new Set(["game-waypoint", "recorded-objective"]),
  turnin: new Set(["game-waypoint", "verified-turn-in"]),
};
const isPoint = point => QUEST_ID(point?.mapId) &&
  [point.x, point.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1);

function validOutlineIds(ids) {
  return Array.isArray(ids) && ids.length > 0 && ids.length <= MAX_STOPS &&
    ids.every(QUEST_ID) && new Set(ids).size === ids.length;
}

function exportOutline(expedition) {
  if (!DURATIONS.includes(expedition?.minutes)) return null;
  const questIds = [...new Set([...(expedition.completed || []), ...(expedition.stops || [])]
    .filter(stop => Object.hasOwn(EVIDENCE, stop.kind) && QUEST_ID(stop.questId))
    .map(stop => stop.questId))].slice(-MAX_STOPS);
  return questIds.length
    ? JSON.stringify({ kind: OUTLINE_KIND, version: 1, minutes: expedition.minutes, questIds })
    : null;
}

function parseOutline(text) {
  if (typeof text !== "string" || text.length > MAX_LENGTH) return null;
  try {
    const outline = JSON.parse(text);
    if (!outline || Object.keys(outline).sort().join(",") !== "kind,minutes,questIds,version" ||
        outline.kind !== OUTLINE_KIND || outline.version !== 1 ||
        !DURATIONS.includes(outline.minutes) || !validOutlineIds(outline.questIds)) return null;
    return outline;
  } catch { return null; }
}

function outlineChoices(ids, advice, recommendations) {
  const log = advice?.log, here = advice?.character?.position;
  const source = log?.live ? "live" : "saved";
  const eligible = new Map();
  if (advice?.status === "ok" && !advice.character.dead && isPoint(here) && log?.known !== false) {
    const completed = new Set(log?.completed);
    const phases = {
      objective: new Set(log?.active?.map(quest => quest.id)),
      turnin: new Set(log?.ready?.map(quest => quest.id)),
    };
    for (const step of recommendations) {
      if (Object.hasOwn(EVIDENCE, step.kind) && phases[step.kind].has(step.questId) &&
          !completed.has(step.questId) && step.source === source && EVIDENCE[step.kind].has(step.evidence) &&
          isPoint(step.where) && step.where.mapId === here.mapId) eligible.set(step.questId, step);
    }
  }
  const stops = ids.map(id => eligible.get(id)).filter(Boolean);
  const unavailable = ids.filter(id => !eligible.has(id));
  // The receipt changes with phase, source, target, or ordering, rather than ordinary position jitter.
  const targets = stops.map(step =>
    [step.questId, step.kind, step.title, step.source, step.evidence, step.npcId, step.where.mapId, step.where.x, step.where.y]);
  const revision = createHash("sha256").update(JSON.stringify([ids, targets])).digest("hex");
  return { revision, stops, unavailable };
}

module.exports = { exportOutline, parseOutline, outlineChoices, validOutlineIds };
