"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const watch = require("../src/renderer/field-watch.js");

const id = "character-a";
const savedAt = "2026-10-01T12:00:00.000Z";
const build = "1.60.1.71037";
const referenceBuild = "1.60.1.70888";
const advice = {
  profileId: id,
  status: "ok",
  character: { savedAt, clientBuild: build, faction: "Horde", position: { mapId: 14 }, live: false },
  log: { known: true, live: false, ready: [{ id: 27, title: "A completed quest" }] },
};
const zone = {
  profileId: id, mapId: 14, name: "Durotar", live: false,
  classTrainers: [{ npcId: 1234, label: "A trainer", sub: "Rogue Trainer", x: 0.4, y: 0.25 }],
};
const context = { profileId: id, advice, zone };
const source = { kind: "gathered-object-loot", qualification: "qualified-historical", clientBuild: referenceBuild,
  referenceName: "A herb", observedOn: "2026-03-02", positions: [{ mapId: 14, x: 0.23, y: 0.45 }] };
const material = { itemId: 991, name: "Watched material", acquisition: { sources: [source] } };

test("Nearby Watches ranks eligible, dated gathering observations, and requires an opt-in", () => {
  const contextWithResources = { ...context, opportunities: true, zone: { ...zone, gathering: [
    { id: "ore", label: "Copper Vein", lastSeen: "2026-10-01", build: referenceBuild, eligible: false, rank: 1, needed: 25, x: .5, y: .4 },
    { id: "herb", label: "Peacebloom", lastSeen: "2026-10-02", build: referenceBuild, eligible: true, rank: 20, needed: 1, x: .5, y: .5 },
    { id: "unknown", label: "Undated", eligible: true, x: .4, y: .4 },
  ] } };
  const s = store();
  assert.deepEqual(watch.evaluate(s.read(id), contextWithResources), []);
  assert.equal(s.setCategory(id, "gathering", true), true);
  const rows = watch.evaluate(s.read(id), contextWithResources);
  assert.deepEqual(rows.map(row => row.title), ["Peacebloom", "Copper Vein"]);
  assert.equal(rows[0].observedAt, "2026-10-02");
  assert.equal(rows[0].map, undefined);
  assert.deepEqual(watch.evaluate(s.read(id), { ...contextWithResources, zone: { ...contextWithResources.zone, mapId: 9 } }), []);
});

function store() {
  const storage = new Map();
  return watch.createStore({
    get length() { return storage.size; },
    key: index => Array.from(storage.keys())[index],
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
    removeItem: key => storage.delete(key),
  });
}

test("Field Watch is opt-in and settings belong to the chosen character", () => {
  const s = store();
  assert.deepEqual(watch.evaluate(s.read(id), context), []);
  assert.equal(s.setCategory(id, "quests", true), true);
  assert.deepEqual(watch.evaluate(s.read(id), context).map(row => row.key), ["quest:27"]);
  assert.deepEqual(s.read("character-b"), { quests: false, trainers: false, gathering: false, materials: [] });
  assert.equal(s.setCategory(id, "quests", false), true);
  assert.deepEqual(watch.evaluate(s.read(id), context), []);
});

test("clearing a character or the journal removes its local watches", () => {
  const s = store();
  s.setCategory(id, "quests", true);
  s.setCategory("character-b", "trainers", true);
  s.remove(id);
  assert.equal(s.read(id).quests, false);
  assert.equal(s.read("character-b").trainers, true);
  s.remove();
  assert.equal(s.read("character-b").trainers, false);
});

test("scheduled class training only appears when this character crosses a documented level", () => {
  const s = store();
  const training = {
    className: "Rogue", referenceBuild, nextAt: 24,
    watchedTrainer: { mapId: 14, npcId: 1234, name: "A trainer", x: .4, y: .25 },
  };
  const character = { ...advice.character, className: "Rogue", level: 23, live: true, liveLevel: 23 };
  const data = { ...context, advice: { ...advice, character, training }, liveSignal: "live", liveProfileId: id, liveMapId: 14 };
  assert.equal(s.setTraining(id, { ...training, faction: "Horde", level: 24 }), true);
  assert.deepEqual(watch.evaluate(s.read(id), data), []);
  const crossed = { ...data, advice: { ...data.advice, character: { ...character, level: 24, liveLevel: 24 } } };
  const [match] = watch.evaluate(s.read(id), crossed);
  assert.equal(match.evidence, "live-training-level");
  assert.equal(match.map.npcId, 1234);
  assert.equal(match.title, "Level 24 class training");
  assert.deepEqual(watch.evaluate(s.read(id), { ...crossed, liveSignal: "stale" }), []);
  assert.deepEqual(watch.evaluate(s.read(id), { ...crossed, liveProfileId: "character-b" }), []);
  assert.deepEqual(watch.evaluate(s.read("character-b"), crossed), []);
  assert.deepEqual(watch.evaluate(s.read(id), { ...crossed, advice: { ...crossed.advice,
    character: { ...crossed.advice.character, clientBuild: "1.61.0.1" } } }), []);
  const moved = { ...crossed, liveMapId: 17, advice: { ...crossed.advice,
    character: { ...crossed.advice.character, position: { mapId: 17 } } } };
  assert.equal(watch.evaluate(s.read(id), moved)[0].map, undefined);
  assert.equal(s.setTraining(id, null), true);
  assert.deepEqual(watch.evaluate(s.read(id), crossed), []);
});

test("pending selection and mismatched advice hide the previous character’s rows", () => {
  const s = store();
  s.setCategory(id, "quests", true);
  s.setCategory(id, "trainers", true);
  assert.deepEqual(watch.evaluate(s.read(id), { ...context, pending: true }), []);
  assert.deepEqual(watch.evaluate(s.read(id), { ...context, advice: { ...advice, profileId: "character-b" } }), []);
});

test("quest results deduplicate readiness and accurately label saved and live quest logs", () => {
  const s = store();
  s.setCategory(id, "quests", true);
  const ready = [...advice.log.ready, ...advice.log.ready, { id: -1, title: "Invalid id" }];
  const withLog = (log, character = advice.character) => ({ ...context, advice: { ...advice, log, character } });
  const [saved] = watch.evaluate(s.read(id), withLog({ ...advice.log, ready }));
  assert.equal(watch.evaluate(s.read(id), withLog({ ...advice.log, ready })).length, 1);
  assert.equal(saved.evidence, "saved-quest-log");
  assert.equal(saved.observedAt, savedAt);
  const unknown = withLog({ ...advice.log, ready }, { ...advice.character, savedAt: null });
  assert.deepEqual(watch.evaluate(s.read(id), unknown), []);
  const [live] = watch.evaluate(s.read(id), withLog({ ...advice.log, live: true, ready }));
  assert.equal(live.evidence, "live-quest-log");
  assert.deepEqual(watch.evaluate(s.read(id), { ...withLog({ ...advice.log, live: true, ready }), liveSignal: "minimized" }), []);
});

test("trainers use an observed matching character zone and a compatible faction", () => {
  const s = store();
  s.setCategory(id, "trainers", true);
  const [trainer] = watch.evaluate(s.read(id), context);
  assert.equal(trainer.evidence, "trainer-reference");
  assert.equal(trainer.zoneEvidence, "last-saved-zone");
  assert.equal(trainer.mapId, 14);
  assert.deepEqual(watch.evaluate(s.read(id), { ...context, zone: { ...zone, profileId: "character-b" } }), []);
  assert.deepEqual(watch.evaluate(s.read(id), { ...context, zone: { ...zone, mapId: 9 } }), []);
  assert.deepEqual(watch.evaluate(s.read(id), { ...context,
    advice: { ...advice, character: { ...advice.character, faction: null } } }), []);
});

test("materials expose deduplicated build-matched historical leads without map targets", () => {
  const s = store();
  const sources = [source, source, { ...source, clientBuild: "1.61.0.456", referenceName: "Wrong patch" }];
  assert.equal(s.setMaterial(id, { ...material, acquisition: { sources } }, build, true), true);
  assert.equal(s.read(id).materials.length, 1);
  assert.equal(watch.evaluate(s.read(id), context)[0].evidence, "historical-gathering");
  const live = { ...context, advice: { ...advice, character: { ...advice.character, live: true } }, zone: { ...zone, live: true } };
  const [lead] = watch.evaluate(s.read(id), live);
  assert.equal(lead.evidence, "historical-gathering");
  assert.deepEqual(lead.sources, [{ name: "A herb", observedOn: "2026-03-02", referenceBuild }]);
  assert.equal(lead.map, undefined);
  assert.equal(lead.mapId, undefined);
  assert.equal(lead.x, undefined);
  const otherBuild = { ...context, advice: { ...advice, character: { ...advice.character, clientBuild: "1.61.0.42" } } };
  assert.deepEqual(watch.evaluate(s.read(id), otherBuild), []);
  assert.equal(s.setMaterial(id, material, build, true), true);
  assert.equal(s.read(id).materials.length, 1);
  assert.equal(s.setMaterial(id, material, build, false), true);
  assert.deepEqual(watch.evaluate(s.read(id), context), []);
});

test("browse-only records, vendors and invalid gathering points produce zero matches", () => {
  const s = store();
  const sources = [{ ...source, qualification: "browse-only" }, { ...source, kind: "historical-vendor-listing" },
    { ...source, positions: [{ mapId: 14, x: -1, y: 0 }] }];
  assert.equal(s.setMaterial(id, { ...material, acquisition: { sources } }, build, true), true);
  assert.deepEqual(watch.evaluate(s.read(id), context), []);
});
