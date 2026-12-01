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
  const PROFESSION_CHANGES = new Map([
    [165, ["2026-11-23", "Leatherworking update: Pattern: Centaur Hoofwarmers can be learned again."]],
    [202, ["2026-11-23", "Engineering update: learning Goblin Mortar now also teaches The Mortar: Reloaded."]],
  ]);
  const REPUTATION_CHANGES = new Map([
    [47, ["2026-11-23", "Uncovering the Past and Gleaning Our Future now grant Ironforge reputation."]],
    [609, ["2026-11-25", "The repeatable Encrypted Twilight Texts turn-in for Cenarion Circle reputation is intentionally unavailable."]],
  ]);
  const TAURAJO_FLIGHT = Object.freeze({
    date: "2026-11-09", detail: "Blizzard fixed a pathing issue that could send this flight through objects.",
  });
  function flightNotice(fromNode, toNode, now) {
    // The verified Forever flight graph maps 77 to Omusa Thunderhorn and 22 to Tal.
    return fromNode === 77 && toNode === 22 && now >= Date.parse(TAURAJO_FLIGHT.date) ? TAURAJO_FLIGHT : undefined;
  }
  function notices(profile, objective, now = Date.now()) {
    if (profile?.source?.kind !== "wow-addon" || !objective || objective.completion ||
        !profile.id || !profile.source.id || profile.id !== objective.profileId || profile.source.id !== objective.sourceId ||
        !/^1\.60\.1\.\d{1,8}$/.test(profile.clientBuild) ||
        (objective.build != null && !/^1\.60\.1\.\d{1,8}$/.test(objective.build))) return [];
    const baseline = Date.parse(objective.baselineAt);
    const subject = objective.kind === "quest" ? objective.questId
      : objective.kind === "profession" ? objective.skillLineId : objective.factionId;
    const changes = objective.kind === "quest" ? CHANGES
      : objective.kind === "profession" ? PROFESSION_CHANGES
      : objective.kind === "reputation" ? REPUTATION_CHANGES : null;
    const change = changes?.get(subject);
    if (!Number.isFinite(baseline) || !change) return [];
    const [date, detail] = change;
    const published = Date.parse(date);
    if (!Number.isFinite(now) || baseline >= published || published > now) return [];
    const key = objective.kind === "quest" ? subject : `${objective.kind}-${subject}`;
    return [{ id: `forever-${date}-${key}`, date, detail }];
  }
  const readKey = (objective, notice) => JSON.stringify([objective.id, notice.id]);
  const api = { notices, flightNotice, readKey, SOURCE_URL };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.ForeverHotfixes = api;
})();
