"use strict";

const { matchingLiveFrame } = require("./character-freshness.cjs");
const { FRESH_MS } = require("./live-bridge.cjs");
const { completeQuestLog, validTurnIn } = require("./live-detour.cjs");

const NEARBY = .075;
const ALREADY_PASSED = .095;
const MAX_QUESTS = 60;

function distance(here, there) {
  if (!here?.mapId || here.mapId !== there?.mapId) return Infinity;
  return Math.hypot(here.x - there.x, here.y - there.y);
}

function targetKey(step) {
  return JSON.stringify([step.evidence, step.where.mapId, step.where.x, step.where.y, step.destination, step.npcId]);
}

class AdventureOpportunity {
  constructor() {
    this.owner = null;
    this.nearby = null;
    this.announced = new Set();
    this.active = null;
    this.revision = 0;
  }

  update({ profile, advice, liveStatus }) {
    const owner = profile?.source?.kind === "wow-addon" ? profile.source.id : null;
    if (owner !== this.owner) {
      this.owner = owner;
      this.nearby = null;
      this.active = null;
      this.announced.clear();
    }
    const frame = matchingLiveFrame(profile, liveStatus);
    if (!frame || !Number.isFinite(frame.ageMs) || frame.ageMs < 0 || frame.ageMs > FRESH_MS) {
      this.nearby = null;
      this.active = null;
      return null;
    }
    if (!advice?.character?.live || frame.combat || frame.dead || frame.afk ||
        distance(frame.position, advice.character.position) > .001) return null;
    const log = completeQuestLog(frame, advice.log);
    if (!log) return null;

    const candidates = [advice.nextAction, ...(advice.recommendations || []).slice(0, MAX_QUESTS)]
      .filter(step => validTurnIn(step, log))
      .map(step => ({ step, range: distance(frame.position, step.where) }));
    const active = this.active && candidates.find(({ step, range }) =>
      step.key === this.active.step.key && range <= ALREADY_PASSED);
    if (!active) this.active = null;
    else {
      const former = this.active;
      const id = targetKey(former.step) === targetKey(active.step) ? former.id : null;
      this.active = this.cue(active.step, id);
    }

    const nearby = candidates.filter(({ range }) => range <= NEARBY);
    const previous = this.nearby;
    this.nearby = new Set(nearby.map(({ step }) => step.key));
    if (!this.active && previous) {
      const next = nearby.filter(({ step }) => !previous.has(step.key) && !this.announced.has(step.key))
        .sort((a, b) => a.range - b.range)[0]?.step;
      if (next) {
        this.announced.add(next.key);
        this.active = this.cue(next);
      }
    }
    return this.active;
  }

  cue(step, id) {
    const position = step.evidence === "game-waypoint" ? "The game’s hand-in waypoint" : "The verified hand-in point";
    const reward = step.reputation;
    const benefit = reward ? ` The Forever reference lists ${reward.estimated ? "about " : ""}${reward.amount} ${reward.faction} reputation toward ${reward.target}.` : "";
    return {
      id: id ?? `live-turnin:${++this.revision}`,
      kind: "turnin",
      title: step.title,
      reason: `Your live quest log shows this hand-in is ready. ${position} is nearby on this map.${benefit}`,
      step: structuredClone(step),
    };
  }

  dismiss(id) {
    if (this.active?.id !== id) return false;
    this.active = null;
    return true;
  }
}

module.exports = { AdventureOpportunity };
