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
    const text = signal.text;
    if (typeof text !== "string" || text.length > 54) return false;
    const route = text.startsWith("J3|");
    const multi = route || text.startsWith("J2|");
    const rows = multi ? text.slice(3).split(";").map(row => readSummary("J1|" + row)) : [readSummary(text)];
    if (rows.some(row => !row) || (multi && (rows.length < (route ? 1 : 2) || rows.length > 3 ||
        rows.some(row => row.revoked) || new Set(rows.map(row => row.questId)).size !== rows.length))) return false;
    const summary = { route, rows, revoked: rows[0].revoked };
    if (!Number.isFinite(signal.at) || now() - signal.at > LIVE_TTL_MS || signal.at > now() ||
        (latest && signal.at < latest.at)) return false;
    const status = getLive(), frame = status?.frame;
    if (!status?.enabled || status.signal !== "live" || !signal.characterHash || frame?.characterHash !== signal.characterHash) return false;
    latest = { ...summary, characterHash: signal.characterHash, at: signal.at };
    return true;
  }
  function read(profile) {
    if (!latest || latest.revoked || now() < latest.at || now() - latest.at > LIVE_TTL_MS) return null;
    const frame = matchingLiveFrame(profile, getLive());
    if (!frame || frame.characterHash !== latest.characterHash || frame.combat || frame.dead ||
        !Number.isFinite(frame.ageMs) || frame.ageMs < 0 || frame.ageMs > FRESH_MS ||
        !Array.isArray(frame.questLog) || frame.questLog.length > 60) return null;
    const log = resolveLiveQuests(profile, frame);
    if (!log) return null;
    const groups = [];
    for (const {questId, ownReady, ready, active} of latest.rows) {
      const matches = log.filter(quest => quest.id === questId);
      if (matches.length !== 1 || matches[0].complete !== ownReady || frame.turnedIn?.includes(questId)) continue;
      const saved = (profile.quests || []).find(quest => quest.id === questId)?.title;
      const title = [saved, questTitle(questId)].find(titleText);
      groups.push({
        ...(latest.route ? {route:true} : {}),
        questId, title: title || `Quest ${questId}`, titleKnown: Boolean(title), ownReady, ready, active,
        stage: !active ? "turn-in" : ready ? "catch-up" : "work-together", expiresAt: latest.at + LIVE_TTL_MS,
      });
    }
    const [first, ...others] = groups;
    return first ? { ...first, ...(others.length ? { others } : {}) } : null;
  }
  return { ingest, read, clear: () => { latest = null; } };
}

module.exports = { createPartyCooperation };
