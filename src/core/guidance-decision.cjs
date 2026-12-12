"use strict";

const { createHash } = require("node:crypto");

// Build this only after pins, expedition overrides and guild priorities are resolved.
// Never use the player's live position as proof of quest progress or an NPC sighting.
function guidanceDecision(profileId, advice, frame) {
  const step = advice?.nextAction;
  if (!profileId || advice?.status !== "ok" || !step?.key ||
      (advice.profileId && advice.profileId !== profileId)) return null;
  const { character, log } = advice;
  const location = character?.live && frame?.position ? "Live" :
    !character?.live && character?.position ? "Last saved" : "Unknown";
  const quests = log?.live && Array.isArray(frame?.questLog) && !frame.combat ? "Live" :
    !log?.live && log?.known ? "Last saved" : "Unknown";
  const positionLabel = location === "Unknown" ? "Position unavailable" : location + " position";
  const logLabel = quests === "Unknown" ? "Quest log unavailable" : quests + " quest log";
  const evidence = Number.isSafeInteger(step.questId) ? positionLabel + " · " + logLabel : "";
  const where = step.where;
  // Keep the identity stable across heartbeats and small movements. A changed stop,
  // source or objective must trigger another review before routing the player.
  const revision = createHash("sha256").update(JSON.stringify([
    profileId, step.key, step.kind, step.questId, step.source, step.evidence,
    step.title, step.detail, step.destination, step.turnIn, step.npcId,
    where?.mapId, where?.x, where?.y, character?.position?.mapId, location, quests
  ])).digest("hex");
  return {
    profileId, key: step.key, revision, location, quests, evidence,
    savedAt: character?.savedAt || null,
    receivedAt: frame?.receivedAt ?? null,
  };
}

module.exports = { guidanceDecision };
