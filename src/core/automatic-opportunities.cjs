"use strict";

const { matchingLiveFrame } = require("./character-freshness.cjs");
const { FRESH_MS } = require("./live-bridge.cjs");
const { completeQuestLog, validTurnIn } = require("./live-detour.cjs");
const { direction } = require("./next-step.cjs");

const HAND_IN_RADIUS = .075;
const POINT_MATCH_RADIUS = .001;
const MAX_LOG_STOPS = 60;
const PREPARATION_PAGES = new Set(["company", "dungeons", "ledger", "preparation", "attunements", "world-map", "characters", "ledger-crafts"]);

function localDistance(from, to) {
  return direction(from, to)?.distance ?? Infinity;
}

function tripCompanion(next, detour, log, dismissed) {
  if (!next?.where || detour?.status !== "opportunity" || detour.original?.key !== next.key ||
      localDistance(detour.original.where, next.where) > POINT_MATCH_RADIUS) return null;
  const step = detour.added?.[0];
  if (!step || step.key === next.key || localDistance(next.where, step.where) > HAND_IN_RADIUS ||
      (step.kind === "turnin" ? !validTurnIn(step, log) : !["supply", "training"].includes(step.kind) || step.source !== "reference")) return null;
  const key = `trip:${next.key}:${step.key}`;
  if (dismissed.includes(key)) return null;

  const reward = step.reputation;
  const rewardDetail = reward ? ` The reference lists ${reward.estimated ? "about " : ""}${reward.amount} ${reward.faction} reputation toward ${reward.target} for this hand-in.` : "";
  const detail = step.kind === "turnin"
    ? `This quest is ready and its verified receiver is near your current stop on this map.${rewardDetail}`
    : `This reference point is near your current stop on this map. ${step.detail || "Confirm availability in WoW."}`;
  return { key, title: step.title, detail, step: structuredClone(step), anchor: structuredClone(next), detourKey: detour.key };
}

function shortFinishOption(advice, log, here) {
  const nearest = [advice.nextAction, ...(advice.recommendations || []).slice(0, MAX_LOG_STOPS)]
    .filter(step => validTurnIn(step, log))
    .map(step => ({ step, distance: localDistance(here, step.where) }))
    .filter(stop => stop.distance <= HAND_IN_RADIUS)
    .sort((a, b) => a.distance - b.distance || a.step.questId - b.step.questId)[0]?.step;
  if (!nearest) return null;
  return { title: nearest.title,
    detail: "This nearby hand-in is ready in your live quest log. Walking time is unknown. Your current plan stays available.",
    step: structuredClone(nearest) };
}

function buildAutomaticOpportunities(advice, { detour, profile, liveStatus, dungeon, commitment, now = Date.now(), dismissed = [] } = {}) {
  const none = { trip: null, shortFinish: null, preparation: null };
  if (advice?.status !== "ok" || !profile?.id || advice.profileId !== profile.id || !advice.character?.live ||
      advice.character.dead || advice.automaticPlan?.status === "held") return none;
  const frame = matchingLiveFrame(profile, liveStatus);
  if (!frame || frame.combat || frame.dead || frame.afk || !Number.isFinite(frame.ageMs) || frame.ageMs < 0 ||
      frame.ageMs > FRESH_MS || localDistance(frame.position, advice.character.position) > POINT_MATCH_RADIUS) return none;
  const empty = advice.log?.live && advice.log.inLog === 0 && advice.log.active?.length === 0 && advice.log.ready?.length === 0 &&
    frame.questLog?.length === 0 && (frame.questLogHash == null || frame.questLogHash === 0);
  const log = empty ? new Map() : completeQuestLog(frame, advice.log);
  if (!log) return none;
  const run = [dungeon?.next, ...(dungeon?.upcoming || [])].find(row => row?.profileId === profile.id &&
    row.daysRemaining >= 0 && row.daysRemaining <= 1 && row.kind !== "checks-complete" && PREPARATION_PAGES.has(row.page));
  const start = Date.parse(commitment?.at), imminent = start > now && start - now <= 15 * 60_000;
  const preparation = imminent ? { name: commitment.title, title: "Your guild event starts soon",
    detail: `You signed up as ${commitment.role}. Open Guild to review the meeting point before adding another stop.`,
    page: "guild", evidence: "Recently synced guild sign-up" }
    : run ? { name: run.name, title: run.title, detail: run.detail, page: run.page, evidence: run.evidence } : null;
  return {
    trip: advice.expedition?.wrapUp || imminent ? null : tripCompanion(advice.nextAction, detour, log, dismissed),
    shortFinish: shortFinishOption(advice, log, frame.position),
    preparation: advice.expedition?.wrapUp ? null : preparation,
  };
}

module.exports = { buildAutomaticOpportunities };
