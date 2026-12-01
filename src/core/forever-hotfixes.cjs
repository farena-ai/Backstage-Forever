"use strict";
(() => {
  const SOURCE_URL = "https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-november-25-2026";
  // Publisher hotfixes are date-scoped. This source does not specify a client build for each change.
  const CHANGES = new Map([
    [2039, ["2026-11-11", "The quest is now categorized under Loch Modan in the log."]],
    [5096, ["2026-11-13", "The Command Tent interaction was repaired for players on this quest."]],
    [92707, ["2026-11-13", "A fix restored the Witherbark Mallet step needed to proceed to this quest."]],
    [2969, ["2026-11-13", "The quest’s cage door now resets."]],
    [554, ["2026-11-19", "A fix lets players replace a destroyed Ensorcelled Parchment during this quest."]],
    [8924, ["2026-11-19", "The creature type used for gathering ectoplasm was corrected."]],
    [98203, ["2026-11-20", "Eligible group members can receive their own copy of Witch Doctor Ti’ik’s head."]],
    [7738, ["2026-11-20", "The quest-starting hide should no longer drop again while the quest is active."]],
    [5863, ["2026-11-20", "Gor’marok respawns sooner during this quest."]],
    [94927, ["2026-11-23", "Dunston Willis runs near the end of the escort."]],
    [98313, ["2026-11-23", "This quest now grants rewards."]],
    [299, ["2026-11-23", "This quest now grants Ironforge reputation."]],
    [98310, ["2026-11-23", "This quest now grants Ironforge reputation."]],
  ]);
  function notices(profile, objective, now = Date.now()) {
    if (profile?.source?.kind !== "wow-addon" || objective?.kind !== "quest" || objective.completion ||
        !profile.id || !profile.source.id || profile.id !== objective.profileId || profile.source.id !== objective.sourceId ||
        !/^1\.60\.1\.\d{1,8}$/.test(profile.clientBuild)) return [];
    const baseline = Date.parse(objective.baselineAt);
    const change = CHANGES.get(objective.questId);
    if (!Number.isFinite(baseline) || !change) return [];
    const [date, detail] = change;
    const published = Date.parse(date);
    if (!Number.isFinite(now) || baseline >= published || published > now) return [];
    return [{ id: `forever-${date}-${objective.questId}`, date, detail }];
  }
  const readKey = (objective, notice) => JSON.stringify([objective.id, notice.id]);
  const api = { notices, readKey, SOURCE_URL };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.ForeverHotfixes = api;
})();
