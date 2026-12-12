"use strict";
const assert = require("node:assert/strict");
const test = require("node:test");
const { identityHash, rememberLiveKey } = require("../src/core/live-bridge.cjs");
const { buildLiveDetour, sharedQuestStop } = require("../src/core/live-detour.cjs");
const travelPack = require("../data/forever-travel/pack.json");

const build = "1.60.1.71139";
const sourceId = "live-detour-test-character";
const guid = "Player-00-797A";
rememberLiveKey(sourceId, guid);
const point = (mapId, x, y = .5) => ({ mapId, x, y });
const turnIn = (id, x, options = {}) => ({
  key: `hand-in:${id}`, kind: "turnin", questId: id, title: `Hand in Quest ${id}`,
  where: point(1454, x), source: "live", evidence: "verified-turn-in", ...options,
});

function fixture({ destination = 1454, origin = 1454 } = {}) {
  const profile = { id: "owner", className: "Priest", faction: "Horde", clientBuild: build,
    source: { kind: "wow-addon", id: sourceId } };
  const nextAction = turnIn(3700, .59, { where: point(destination, .59) });
  const extra = turnIn(3701, .55, { where: point(destination, .55) });
  const position = point(origin, .52);
  const questLog = [3700, 3701].map(id => ({ id, complete: true }));
  const advice = {
    profileId: profile.id, status: "ok",
    character: { live: true, position: { ...position }, level: 22 },
    nextAction, recommendations: [nextAction, extra],
    log: { live: true, inLog: questLog.length, ready: [{ id: 3700 }, { id: 3701 }], active: [] },
  };
  const frame = { position, ageMs: 340, characterHash: identityHash(guid), questLog, turnedIn: [] };
  const liveStatus = { enabled: true, signal: "live", frame };
  const trainerPack = { build, trainers: [{
    id: 3706, name: "A recorded trainer", title: "Priest Trainer",
    positions: [point(destination, .56), point(destination, .5601)],
    observedReactionsByFaction: { Horde: [4, 5], Alliance: [2] },
    services: [{ spellId: 2, name: "A class skill", observedLevel: 22 }],
    lastSeen: "2026-11-25",
  }] };
  return { advice, context: { profile, liveStatus, trainerPack, travelPack } };
}

test("bundles verified nearby turn-ins and an eligible trainer without changing the current action", () => {
  const { advice, context } = fixture();
  const before = structuredClone(advice);
  const result = buildLiveDetour(advice, context);
  assert.equal(result.status, "opportunity");
  assert.equal(result.original.key, advice.nextAction.key);
  assert.deepEqual(result.stops.map(stop => stop.key), ["hand-in:3701", "train:3706", "hand-in:3700"]);
  assert.equal(result.first.key, "hand-in:3701");
  assert.equal(result.added.length, 2);
  assert.equal(result.comparison.kind, "same-map");
  assert.equal(result.comparison.minutes, null);
  assert.match(result.why, /2 ready quests/);
  assert.match(result.added[1].detail, /already know/i);
  assert.deepEqual(advice, before);
  result.first.where.x = .99;
  assert.deepEqual(advice, before);
});

test("keeps the material key stable despite player motion or recommendation ordering", () => {
  const { advice, context } = fixture();
  const first = buildLiveDetour(advice, context);
  advice.character.position.x = context.liveStatus.frame.position.x = .525;
  advice.recommendations.reverse();
  assert.equal(buildLiveDetour(advice, context).key, first.key);
});

test("retires the previous preview when a confirmed receiver or waypoint changes", () => {
  const { advice, context } = fixture();
  const first = buildLiveDetour(advice, context);
  advice.recommendations[1].destination = "Alternate receiver";
  advice.recommendations[1].npcId = 93;
  advice.recommendations[1].where.x = .552;
  const updated = buildLiveDetour(advice, context);
  assert.notEqual(updated.key, first.key);
  assert.equal(updated.added[0].destination, "Alternate receiver");
});

test("combines a ready hand-in and a documented supply lead without replacing the expedition", () => {
  const { advice, context } = fixture();
  const supply = { key: "supply:42:2320", kind: "supply", title: "Check supplies at a vendor",
    detail: "A saved shortfall and historical listing. Confirm stock in WoW.", reason: "Reagent for the recipe.",
    where: point(1454, .57), npcId: 42, source: "reference", evidence: "reference", manual: true };
  const result = buildLiveDetour(advice, { ...context, supplyStops: [supply] });
  assert.deepEqual(result.added.map(stop => stop.key), ["hand-in:3701", supply.key]);
  assert.equal(result.original.key, advice.nextAction.key);
  assert.match(result.why, /check a reagent vendor/);
  assert.equal(result.added[1].detail, supply.detail);

  supply.where = point(1454, .8);
  assert.equal(buildLiveDetour(advice, { ...context, supplyStops: [supply] }).added.some(stop => stop.kind === "supply"), false);
  supply.where = point(1454, .57);
  context.liveStatus.signal = "stale";
  assert.equal(buildLiveDetour(advice, { ...context, supplyStops: [supply] }), null);
});

test("a nearby eligible hand-in can advance a pinned reputation goal without inventing earned points", () => {
  const { advice, context } = fixture();
  advice.recommendations[1].reputation = { faction: "Orgrimmar", target: "Friendly", amount: 75, estimated: false };
  const result = buildLiveDetour(advice, context);
  assert.match(result.why, /lists 75 Orgrimmar reputation toward Friendly/);
  assert.match(result.why, /hand-in reward/i);
});

test("a pinned quest can anchor an optional preview without exposing a different primary route", () => {
  const { advice, context } = fixture();
  assert.equal(buildLiveDetour(advice, { ...context, pinnedQuest: 3700 }), null);
  const preview = buildLiveDetour(advice, { ...context, pinnedQuest: 3700, allowPinnedPreview: true });
  assert.equal(preview.original.key, advice.nextAction.key);
  assert.equal(preview.stops.at(-1).key, advice.nextAction.key);
  assert.equal(buildLiveDetour(advice, { ...context, pinnedQuest: 999, allowPinnedPreview: true }), null);
});

test("a known shared hand-in adds a reason without replacing the character's expedition", () => {
  const { advice, context } = fixture();
  const group = { stage: "turn-in", questId: advice.recommendations[1].questId, ownReady: true, ready: 2 };
  const proposal = buildLiveDetour(advice, { ...context, cooperative: group });
  const second = buildLiveDetour(advice, { ...context, cooperative: {questId:99,stage:"catch-up",others:[group]} });
  assert.equal(second.key,proposal.key);
  assert.equal(second.why,proposal.why);
  assert.match(proposal.why, /Your party is ready for one of these hand-ins/);
  assert.equal(proposal.original.key, advice.nextAction.key);
});

test("a shared quest can map its verified live stop without changing the pinned expedition", () => {
  const { advice, context } = fixture();
  const group = { questId: 3701, ownReady: true, ready: 2, active: 0 };
  assert.equal(sharedQuestStop(advice, { ...group, active:1 }, context.liveStatus.frame), null);
  assert.deepEqual(sharedQuestStop(advice, group, context.liveStatus.frame), advice.recommendations[1]);
  assert.equal(advice.nextAction.questId, 3700);
  assert.equal(sharedQuestStop(advice, { ...group, ownReady: false }, context.liveStatus.frame), null);
  assert.equal(sharedQuestStop(advice, group, { ...context.liveStatus.frame, combat: true }), null);
  assert.equal(sharedQuestStop(advice, group, { ...context.liveStatus.frame, turnedIn: [3701] }), null);
  advice.recommendations[1].evidence = "likely-quest-giver";
  assert.equal(sharedQuestStop(advice, group, context.liveStatus.frame), null);
});

test("invalid live receipts do not offer detours", () => {
  const variations = [
    (a, c) => { c.liveStatus.signal = "stale"; },
    (a, c) => { c.liveStatus.frame.combat = true; },
    (a, c) => { c.liveStatus.frame.dead = true; },
    (a, c) => { c.liveStatus.frame.afk = true; },
    (a, c) => { c.liveStatus.frame.characterHash += 1; },
    (a, c) => { c.liveStatus.frame.ageMs = 4001; },
    (a, c) => { delete c.liveStatus.frame.questLog; },
    (a, c) => { c.liveStatus.frame.questLog.splice(1); },
    (a, c) => { c.liveStatus.frame.questLogHash = 140; },
    (a, c) => { c.liveStatus.frame.questLog[1].complete = false; },
    (a, c) => { c.liveStatus.frame.turnedIn = [3700]; },
    (a, c) => { c.liveStatus.frame.position.x = .3; },
    (a, c) => { c.pinnedQuest = 3700; },
    (a) => { a.log.live = false; },
    (a) => { a.profileId = "alt"; },
    (a) => { a.nextAction.evidence = "likely-quest-giver"; },
  ];
  for (const alter of variations) {
    const { advice, context } = fixture();
    alter(advice, context);
    assert.equal(buildLiveDetour(advice, context), null, String(alter));
  }
});

test("does not count speculative destinations, distant errands or already handed-in quests", () => {
  const { advice, context } = fixture();
  advice.recommendations[1].evidence = "reference";
  let result = buildLiveDetour(advice, context);
  assert.deepEqual(result.added.map(stop => stop.key), ["train:3706"]);
  advice.recommendations[1].evidence = "verified-turn-in";
  context.liveStatus.frame.turnedIn = [3701];
  assert.deepEqual(buildLiveDetour(advice, context).added.map(stop => stop.key), ["train:3706"]);
  context.liveStatus.frame.turnedIn = [];
  advice.recommendations[1].where.x = .96;
  assert.deepEqual(buildLiveDetour(advice, context).added.map(stop => stop.key), ["train:3706"]);
});

test("trainer matches require friendly observations, applicable class, a compatible build and an unambiguous spot", () => {
  const variations = [
    p => { p.build = "1.61.0.71200"; },
    p => { p.trainers[0].title = "Hunter Trainer"; },
    p => { p.trainers[0].observedReactionsByFaction.Horde = [2]; },
    p => { p.trainers[0].services[0].observedLevel = 40; },
    p => { p.trainers[0].positions.push(point(1456, .56)); },
  ];
  for (const alter of variations) {
    const { advice, context } = fixture();
    alter(context.trainerPack);
    assert.deepEqual(buildLiveDetour(advice, context).added.map(stop => stop.key), ["hand-in:3701"], String(alter));
  }
});

test("can preserve a current game-mapped objective as the original stop without claiming it is ready", () => {
  const { advice, context } = fixture();
  advice.nextAction = turnIn(3700, .59, { kind: "objective", key: "quest:3700", evidence: "game-waypoint" });
  context.liveStatus.frame.questLog[0].complete = false;
  advice.log.active = [advice.log.ready.shift()];
  const result = buildLiveDetour(advice, context);
  assert.equal(result.original.kind, "objective");
  assert.equal(result.stops.at(-1).key, "quest:3700");
  assert.match(result.why, /1 ready quest and check class training/);
  advice.nextAction.evidence = "recorded-objective";
  assert.equal(buildLiveDetour(advice, context), null);
});

test("compares extra map distance, rejects a backtrack, and caps the bundle", () => {
  const { advice, context } = fixture();
  const backtrack = turnIn(3702, .52, { where: point(1454, .59, .568) });
  const another = turnIn(3703, .57);
  const third = turnIn(3704, .58);
  advice.recommendations.push(backtrack, another, third);
  for (const id of [3702, 3703, 3704]) {
    advice.log.ready.push({ id });
    context.liveStatus.frame.questLog.push({ id, complete: true });
  }
  advice.log.inLog = 5;
  const result = buildLiveDetour(advice, context);
  assert.equal(result.stops.length, 3);
  assert.deepEqual(result.added.map(stop => stop.questId), [3703, 3704]);

  advice.recommendations = [advice.nextAction, backtrack];
  context.trainerPack = null;
  assert.equal(buildLiveDetour(advice, context), null);
});

test("outside the current map only suggests errands near the original destination on an applicable documented road", () => {
  const { advice, context } = fixture({ origin: 1456 });
  const result = buildLiveDetour(advice, context);
  assert.equal(result.comparison.kind, "documented-road");
  assert.equal(result.comparison.road.id, "tb-org-road");
  assert.equal(result.comparison.minutes, null);
  assert.ok(result.comparison.road.sourceIds.length);
  context.travelPack = { ...travelPack, itineraries: travelPack.itineraries.filter(road => road.id !== "tb-org-road") };
  assert.equal(buildLiveDetour(advice, context), null, "a route in the other direction is insufficient");
  context.travelPack = travelPack;
  context.profile.faction = "Alliance";
  assert.equal(buildLiveDetour(advice, context), null, "the road does not apply to this faction");
});
