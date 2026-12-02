"use strict";

const { matchingLiveFrame } = require("./character-freshness.cjs");
const { resolveLiveQuests } = require("./leveling.cjs");
const { FRESH_MS } = require("./live-bridge.cjs");

const LIVE_TTL_MS = 65000;
const SUMMARY = /^J1\|([1-9]\d{0,9})\|([01])\|([0-5])\|([0-5])$/;
const titleText = value => typeof value === "string" && value.trim().length > 0 &&
  value.length <= 160 && !/[\x00-\x1f\x7f]/.test(value);

function readSummary(text) {
  if (typeof text !== "string" || text.length > 23 || /[\x00-\x1f\x7f]/.test(text)) return null;
  if (text === "J1|-") return { revoked: true };
  const row = SUMMARY.exec(text);
  if (!row) return null;
  const [, rawId, own, a, b] = row;
  const questId = Number(rawId), ownReady = own === "1", ready = Number(a), active = Number(b);
  if (questId > 2147483647 || ready + active < 2 || ready + active > 5 || (ownReady ? ready === 0 : active === 0)) return null;
  return { questId, ownReady, ready, active };
}

/** Keep only the most recent anonymous summary for the live character. */
function createPartyCooperation({ getLive = () => null, questTitle = () => null, now = Date.now } = {}) {
  let latest = null;
  function ingest(signal) {
    if (signal?.kind !== "signal") return false;
    const summary = readSummary(signal.text);
    if (!summary || !Number.isFinite(signal.at) || now() - signal.at > LIVE_TTL_MS || signal.at > now() ||
        (latest && signal.at < latest.at)) return false;
    const status = getLive(), frame = status?.frame;
    if (!status?.enabled || status.signal !== "live" || !signal.characterHash || frame?.characterHash !== signal.characterHash) return false;
    latest = { ...summary, characterHash: signal.characterHash, at: signal.at };
    return true;
  }
  function read(profile) {
    if (!latest || latest.revoked || now() - latest.at > LIVE_TTL_MS) return null;
    const frame = matchingLiveFrame(profile, getLive());
    if (!frame || frame.characterHash !== latest.characterHash || frame.combat || frame.dead ||
        !Number.isFinite(frame.ageMs) || frame.ageMs < 0 || frame.ageMs > FRESH_MS ||
        !Array.isArray(frame.questLog) || frame.questLog.length > 60 ||
        frame.turnedIn?.includes(latest.questId)) return null;
    const matches = (resolveLiveQuests(profile, frame) || []).filter(quest => quest.id === latest.questId);
    if (matches.length !== 1 || matches[0].complete !== latest.ownReady) return null;
    const { questId, ownReady, ready, active, at } = latest;
    const saved = (profile.quests || []).find(quest => quest.id === questId)?.title;
    const sources = [saved, questTitle(questId)];
    const title = sources.find(titleText);
    return {
      questId, title: title || `Quest ${questId}`, titleKnown: Boolean(title), ownReady, ready, active,
      stage: !active ? "turn-in" : ready ? "catch-up" : "work-together", expiresAt: at + LIVE_TTL_MS,
    };
  }
  return { ingest, read, clear: () => { latest = null; } };
}

module.exports = { createPartyCooperation };
