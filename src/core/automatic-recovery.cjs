"use strict";

const positiveId = (value) => Number.isSafeInteger(value) && value > 0;
const validPoint = (where) => positiveId(where?.mapId) &&
  [where.x, where.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1);
const gameAction = (label = "Open game connection") => ({ id: "game", label });
const questAction = (questId, label = "Open quest") => ({ id: "quest", label, questId });
const issue = (kind, title, detail, action = null) => ({ kind, title, detail, action });

const SIGNAL_RECOVERY = {
  "old-addon": ["old-addon", "WoW has an older addon loaded", "Type /reload in WoW once to load the prepared addon."],
  "no-signal": ["live-strip", "WoW is open, but BF cannot see its live line", "Type /bf live on in WoW to show the line."],
  "hairline-unreadable": ["live-strip-unreadable", "The live line is hard to read", "Type /bf live safe in WoW for the larger live strip."],
  "compact-unreadable": ["live-strip-unreadable", "The live line is hard to read", "Type /bf live safe in WoW for the larger live strip."],
  unreadable: ["live-strip-unreadable", "The live line is hard to read", "Check whether HDR, Night light, or a color filter is changing the live strip."],
  small: ["game-window-size", "The WoW window is too small to read", "Make the WoW window larger or use borderless window mode."],
  minimized: ["game-minimized", "WoW is minimized", "Restore its window and BF will check for live progress again."],
  nogame: ["game-closed", "WoW is outside BF's live view", "Open WoW Forever and enter the world to resume live guidance."],
  error: ["live-retry", "The live reader stopped", "BF is retrying. If this stays here, open Game connection to check the link."],
  stale: ["live-stale", "BF lost sight of the live line", "Bring WoW back into view to resume live guidance."],
};

function connectionIssue(game, live, profile) {
  if (!game) return null;
  if (!game.connected || game.phase === "folder-unavailable") {
    return issue("game-folder", "Find your Forever installation", "Connect the Forever game folder so BF can prepare your addon.", gameAction("Find game folder"));
  }
  if (!game.addonCurrent) {
    if (game.addonInstalled || game.setupIssue === "install-failed") {
      return issue("addon-repair", "The companion addon needs repair", "Prepare the companion files again in Game connection.", gameAction("Repair addon"));
    }
    return issue("missing-addon", "Prepare the companion addon", "Install BF’s addon files so WoW can share your character snapshots.", gameAction("Prepare addon"));
  }
  if (!profile && !game.lastSync) {
    return issue("first-save", "Waiting for your first character save", "Enter the world on your character with the addon enabled. Type /reload once or log out normally so BF can import that first save.", gameAction("Open game setup"));
  }
  if (!profile) return null;
  if (live?.signal === "unsupported") return null;
  if (live?.enabled === false) {
    return issue("live-off", "Live link is off", "Last saved progress is still available. Log out normally to refresh it.");
  }
  if (live?.signal === "live" && live.frame) {
    return issue("different-character", "WoW is on another character", "This plan stays on your selected character and shows Last saved until a matching live signal returns.");
  }
  const signalIssue = SIGNAL_RECOVERY[live?.signal];
  if (!signalIssue) return null;
  const [kind, title, detail] = signalIssue;
  const canOpenSetup = !["minimized", "nogame", "starting"].includes(live.signal);
  return issue(kind, title, `Last saved. ${detail}`, canOpenSetup ? gameAction() : null);
}

function contextualIssue(advice, questDetails, entrance) {
  const step = advice?.nextAction;
  if (!positiveId(step?.questId)) return null;
  const questId = step.questId;
  if (step.kind === "pickup" && typeof questDetails === "function") {
    const log = advice.log;
    const current = [...(log.active || []), ...(log.ready || [])].some(quest => quest.id === questId);
    if (!current && !log.completed?.includes(questId)) {
      const knowledge = questDetails(questId);
      const requirements = knowledge?.status === "match" && knowledge.questId === questId &&
        knowledge.prerequisites?.find(fact => fact.kind === "needs")?.quests;
      const missing = requirements && requirements.find(quest => positiveId(quest.id) &&
        quest.id !== questId && quest.done === false && typeof quest.title === "string" && !log.completed?.includes(quest.id));
      if (missing) {
        return issue("prerequisite", "Check the previous quest", `Forever records list ${missing.title} first, and it does not appear in your completion history.`, questAction(missing.id, "Open previous quest"));
      }
    }
  }
  if (!validPoint(step.where) && ["objective", "pickup", "turnin"].includes(step.kind)) {
    if (entrance?.questId === questId && entrance.evidence === "verified-entrance" && validPoint(entrance.where)) {
      const { mapId, x, y, mapName } = entrance.where;
      const where = { mapId, x, y, ...(typeof mapName === "string" ? { mapName } : {}) };
      return issue("entrance", "Start at the verified entrance", entrance.name || "Use the entrance shown on the map to start looking for the objective.", { id: "map", label: "Show entrance", questId, where });
    }
    const detail = step.kind === "turnin"
      ? "Your live log says the quest is ready. Check its hand-in instructions in WoW before traveling."
      : "BF has no verified waypoint for this step. Open the quest for the recorded instructions and check its objective in WoW.";
    return issue("missing-waypoint", "This quest step has no verified waypoint", detail, questAction(questId));
  }
  if (step.kind === "turnin" && ["likely-quest-giver", "reference"].includes(step.evidence)) {
    return issue("uncertain-receiver", "Check who's expecting the hand-in", "The nearby marker is a reference lead. Confirm the receiver in the WoW quest log before traveling.", questAction(questId));
  }
  return null;
}

// The caller supplies only a frame already matched to the selected profile. No missing
// quest pages, absent history, or unverified position may become proof of a blocker.
function automaticRecovery({ advice, gameStatus, liveStatus, frame, profile, questDetails, entrance }) {
  if (profile && profile.source?.kind !== "wow-addon") return null;
  if (frame?.combat || frame?.dead || frame?.afk) return null;
  if (advice?.automaticPlan?.status === "held") {
    return issue("paused", "Automatic plan paused", "BF will keep your place until you're ready to follow live progress again.", { id: "resume", label: "Resume automatic plan" });
  }
  if (!frame) return connectionIssue(gameStatus, liveStatus, profile);
  if (!advice?.character?.live || !frame.position) {
    return issue("live-position", "Waiting for your live location", "BF sees your character. A supported map position will resume automatic guidance.");
  }
  if (!advice?.log?.live) {
    return issue("quest-log", "Waiting for your current quest log", "Your location is live. BF shows Last saved guidance while the full quest log arrives.");
  }
  return contextualIssue(advice, questDetails, entrance);
}

module.exports = { automaticRecovery };
