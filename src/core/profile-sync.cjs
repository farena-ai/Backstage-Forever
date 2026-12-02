"use strict";
const { createHash } = require("node:crypto");
const { validateState, object, str } = require("./validation.cjs");
const { preserveMemories } = require("./memory-data.cjs");
const { latchBadgeAwards } = require("./badges.cjs");
const { normalizeEncounterHistory } = require("./journal-data.cjs");
const { liveKeyFor, ownsLiveKey } = require("./live-bridge.cjs");

/** Resolve only an unambiguous live identity from the connected game's saved roster. */
function liveCharacterSelection(state, status, roster) {
  const hash = status?.frame?.characterHash;
  if (state.followGameCharacter === false || !status?.enabled || status.signal !== "live" ||
      !Number.isInteger(hash) || hash <= 0 || hash >= 65521)
    return { kind: "saved" };
  const matches = roster.filter((character) => liveKeyFor(character.id) === hash);
  if (!matches.length) return { kind: "unsaved" };
  if (matches.length !== 1 || !ownsLiveKey(matches[0].id, hash)) return { kind: "unmatched" };
  const profile = state.profiles.find((p) => p.source?.kind === "wow-addon" && p.source.id === matches[0].id);
  return profile ? { kind: "matched", profileId: profile.id } : { kind: "unmatched" };
}

function timestamp(value) {
  if (
    typeof value !== "string" ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    throw Error("Invalid snapshot timestamp");
  return value;
}

// A character's validated scan counter can break a timestamp tie only within
// the same build. It does not make any other fields in the export newer.
function mergeReputationScan(profile, incoming) {
  const previous = profile.ledger?.reputations;
  const reputations = incoming.ledger?.reputations;
  if (!profile.clientBuild || profile.clientBuild !== incoming.clientBuild ||
      previous?.scanId === undefined || reputations?.scanId === undefined ||
      reputations.scanId <= previous.scanId || reputations.seenAt < previous.seenAt ||
      reputations.seenAt * 1000 > Date.parse(incoming.source.updatedAt)) return;

  profile.ledger.reputations = reputations;
  // Evaluate only reputation evidence, not unrelated badge inputs from either export.
  const { source, clientBuild, faction, badgeAwards } = profile;
  const evidence = { source, clientBuild, faction, badgeAwards, ledger: { reputations } };
  latchBadgeAwards(evidence);
  if (evidence.badgeAwards) profile.badgeAwards = evidence.badgeAwards;
}

/** Merge a validated saved export without sharing mutable data with either input. */
function mergeSnapshot(state, snapshot, { allowActiveSelection = true, onOmitted = () => {} } = {}) {
  const next = validateState(state);
  object(snapshot, ["characters", "activeId", "observedAt"]);
  timestamp(snapshot.observedAt);
  if (!Array.isArray(snapshot.characters) || snapshot.characters.length > 100)
    throw Error("Invalid snapshot roster");
  const sources = new Map();
  let latestKnown = "";
  for (const profile of next.profiles) {
    if (!profile.source) continue;
    if (sources.has(profile.source.id))
      throw Error("Duplicate source identity");
    sources.set(profile.source.id, profile);
    if (profile.source.updatedAt > latestKnown)
      latestKnown = profile.source.updatedAt;
  }
  const seen = new Set();
  const records = snapshot.characters.map((record) => {
    object(record, [
      "id",
      "name",
      "realm",
      "className",
      "level",
      "race",
      "sex",
      "faction",
      "location",
      "updatedAt",
      "quests",
      "progress",
      "history",
      "readiness",
      "gathering",
      "lootSources",
      "journal",
      "ledger",
      "stats",
      "gearSets",
      "travel",
      "wares",
      "extras",
      "clientBuild",
      "locale",
      "captureVersion",
    ]);
    str(record.id, 200, false);
    timestamp(record.updatedAt);
    if (seen.has(record.id)) throw Error("Duplicate snapshot identity");
    seen.add(record.id);
    const profile = {
      id: "snapshot",
      name: record.name,
      realm: record.realm,
      className: record.className,
      level: record.level,
      notes: "",
      goals: [],
      source: { kind: "wow-addon", id: record.id, updatedAt: record.updatedAt },
    };
    for (const key of [
      "race",
      "sex",
      "faction",
      "location",
      "quests",
      "progress",
      "history",
      "readiness",
      "gathering",
      "lootSources",
      "journal",
      "ledger",
      "stats",
      "gearSets",
      "travel",
      "wares",
      "extras",
      "clientBuild",
      "locale",
      "captureVersion",
    ])
      if (record[key] !== undefined) profile[key] = record[key];
    return validateState({
      ...next,
      profiles: [profile],
      objectives: [],
      memories: [],
      activeProfileId: null,
    }).profiles[0];
  });
  if (snapshot.activeId !== null && !seen.has(snapshot.activeId))
    throw Error("Invalid active snapshot character");
  const usedIds = new Set(next.profiles.map((p) => p.id));
  let omitted = 0;
  for (const incoming of records) {
    let profile = sources.get(incoming.source.id);
    if (!profile) {
      const matches = next.profiles.filter(
        (p) =>
          !p.source && p.name === incoming.name && p.realm === incoming.realm,
      );
      const rosterMatches = records.filter(
        (p) => p.name === incoming.name && p.realm === incoming.realm,
      );
      if (matches.length === 1 && rosterMatches.length === 1)
        profile = matches[0];
    }
    if (!profile) {
      if (next.profiles.length >= 100) { omitted++; continue; }
      const base =
        "wow-" + createHash("sha256").update(incoming.source.id).digest("hex");
      let id = base,
        suffix = 0;
      while (usedIds.has(id)) id = `${base}-${++suffix}`;
      usedIds.add(id);
      profile = { ...incoming, id };
      latchBadgeAwards(profile);
      next.profiles.push(profile);
    } else if (
      !profile.source ||
      incoming.source.updatedAt > profile.source.updatedAt
    ) {
      // Backfill from legacy saved evidence before a newer snapshot can replace it.
      if (profile.source) latchBadgeAwards(profile);
      // Omission is not evidence of a reset. Carry only the bounded encounter
      // history from this source, not any of the previous journal's other fields.
      // A later save must not legitimize rows dated after their original export.
      const encounters = profile.source && incoming.journal?.encounters === undefined
        ? normalizeEncounterHistory(profile.journal?.encounters).filter(e => e.at <= Date.parse(profile.source.updatedAt) / 1000) : [];
      if (encounters.length) {
        incoming.journal = { ...(incoming.journal ?? { levels: [], firsts: [], zones: [] }), encounters };
      }
      for (const key of [
        "name",
        "realm",
        "className",
        "level",
        "race",
        "sex",
        "faction",
        "location",
        "quests",
        "progress",
        "history",
        "readiness",
        "gathering",
        "lootSources",
        "journal",
        "ledger",
        "stats",
        "gearSets",
        "travel",
      "wares",
        "extras",
        "clientBuild",
        "locale",
        "captureVersion",
        "source",
      ]) {
        if (incoming[key] !== undefined) profile[key] = incoming[key];
        else delete profile[key];
      }
      latchBadgeAwards(profile);
    } else if (incoming.source.updatedAt === profile.source.updatedAt) {
      const gathering = require("./gathering-data.cjs").intersectGatheringProfiles(profile.gathering, incoming.gathering);
      if (gathering === undefined) delete profile.gathering;
      else profile.gathering = gathering;
      if (profile.travel?.timings) profile.travel = require("./personal-flight-timing.cjs").intersectTimings(profile.travel, incoming.travel);
      mergeReputationScan(profile, incoming);
    }
    sources.set(incoming.source.id, profile);
  }
  // Never let an older on-disk export roll back the selected character.
  const active = sources.get(snapshot.activeId);
  if (
    active &&
    allowActiveSelection &&
    next.followGameCharacter !== false &&
    snapshot.observedAt >= latestKnown
  )
    next.activeProfileId = active.id;
  onOmitted(omitted);
  return validateState(next);
}

// Apply only fields changed since the form was rendered, preserving imports
// that advanced in the main process while the player was editing.
function mergeUserEdits(current, edited, base) {
  const next = validateState(current);
  edited = validateState(edited);
  base = validateState(base);
  const differs = (a, b) => JSON.stringify(a) !== JSON.stringify(b);
  const original = new Map(base.profiles.map((p) => [p.id, p]));
  const submitted = new Map(edited.profiles.map((p) => [p.id, p]));
  next.profiles = next.profiles.filter(
    (p) => !original.has(p.id) || submitted.has(p.id),
  );
  for (const change of edited.profiles) {
    const before = original.get(change.id);
    const target = next.profiles.find((p) => p.id === change.id);
    if (!before) {
      if (target) throw Error("Character identity already exists.");
      next.profiles.push(structuredClone(change));
    } else if (target) {
      const fields = target.source
        ? ["notes", "goals"]
        : [
            "name",
            "realm",
            "className",
            "level",
            "race",
            "faction",
            "notes",
            "goals",
          ];
      for (const key of fields)
        if (differs(change[key], before[key])) {
          if (change[key] === undefined) delete target[key];
          else target[key] = structuredClone(change[key]);
        }
    }
  }
  for (const key of ["onboarded", "followGameCharacter", "activeProfileId"])
    if (differs(edited[key], base[key])) {
      if (edited[key] === undefined) delete next[key];
      else next[key] = edited[key];
    }
  if (
    next.activeProfileId &&
    !next.profiles.some((p) => p.id === next.activeProfileId)
  )
    next.activeProfileId = next.profiles[0]?.id ?? null;
  return validateState(preserveMemories(current, next));
}
module.exports = { mergeSnapshot, mergeUserEdits, liveCharacterSelection };
