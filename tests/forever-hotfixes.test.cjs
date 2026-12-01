"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { notices, readKey } = require("../src/core/forever-hotfixes.cjs");
const pack = require("../data/forever/pack.json");

const now = Date.parse("2026-12-01T12:00:00.000Z");
const profile = { id: "mage", clientBuild: "1.60.1.71037", source: { kind: "wow-addon", id: "source" } };
const objective = { id: "pin-1", profileId: "mage", sourceId: "source", kind: "quest", questId: 5863, baselineAt: "2026-11-14T00:00:00.000Z" };

test("a dated official change applies only to the exact pinned quest and owner", () => {
  const [notice] = notices(profile, objective, now);
  assert.equal(notice.date, "2026-11-20");
  assert.equal(pack.quests[objective.questId].title, "The Dunemaul Compound");
  assert.match(notice.detail, /respawns sooner/);
  for (const change of [{ profileId: "hunter" }, { sourceId: "other" }, { questId: 1 }, { completion: { at: now } }, { baselineAt: "2026-11-21T00:00:00.000Z" }]) {
    assert.deepEqual(notices(profile, { ...objective, ...change }, now), []);
  }
  assert.deepEqual(notices({ ...profile, clientBuild: "2.0.0.123" }, objective, now), []);
  assert.deepEqual(notices(profile, objective, Date.parse("2026-11-19T23:59:59.000Z")), []);
});

test("read keys identify a notice on an individual pin", () => {
  const [notice] = notices(profile, objective, now);
  assert.notEqual(readKey(objective, notice), readKey({ ...objective, id: "pin-2" }, notice));
});

test("an updated escort note supersedes the earlier publisher notice", () => {
  const afterFirst = { ...objective, questId: 94927, baselineAt: "2026-11-21T00:00:00.000Z" };
  const [notice] = notices(profile, afterFirst, now);
  assert.equal(pack.quests[afterFirst.questId].title, "Dunston Checks Out");
  assert.equal(notice.date, "2026-11-23");
  assert.match(notice.detail, /near the end/);
});

test("profession and reputation notes require the exact pinned skill or faction", () => {
  const profession = { ...objective, kind: "profession", questId: undefined, skillLineId: 202 };
  const reputation = { ...objective, kind: "reputation", questId: undefined, factionId: 47 };
  assert.match(notices(profile, profession, now)[0].detail, /Goblin Mortar/);
  assert.match(notices(profile, { ...profession, skillLineId: 165 }, now)[0].detail, /Centaur Hoofwarmers/);
  assert.match(notices(profile, reputation, now)[0].detail, /Uncovering the Past/);
  assert.match(notices(profile, { ...reputation, factionId: 609 }, now)[0].detail, /intentionally unavailable/);
  assert.deepEqual(notices(profile, { ...profession, skillLineId: 47 }, now), []);
  assert.deepEqual(notices(profile, { ...reputation, factionId: 202 }, now), []);
  assert.deepEqual(notices(profile, { ...profession, baselineAt: "2026-11-24T00:00:00.000Z" }, now), []);
  assert.deepEqual(notices(profile, { ...reputation, completion: { at: now } }, now), []);
});
