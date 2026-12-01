"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { fieldGuideAnswer } = require("../src/core/field-guide.cjs");

const where = { mapId: 1413, mapName: "The Barrens", x: .55, y: .31 };
const step = { key: "hand-in:844", title: "Hand in Plainstrider Menace", detail: "To Sergra Darkthorn", source: "live", where, destination: "Sergra Darkthorn" };
const advice = { status: "ok", nextAction: step, log: { live: true, ready: [{ id: 844, title: "Plainstrider Menace", turnIn: { ...where, name: "Sergra Darkthorn", evidence: "verified-turn-in" } }] } };

test("field guide speaks the shared next action and returns its explicit map target", () => {
  const answer = fieldGuideAnswer("What’s my next expedition stop?", { advice });
  assert.equal(answer.step, step);
  assert.match(answer.text, /Plainstrider Menace.*Sergra Darkthorn/);
  assert.match(answer.text, /Live/);
});

test("field guide qualifies the saved hand-in and leaves unknown requests local", () => {
  const saved = { ...advice, log: { ...advice.log, live: false } };
  const answer = fieldGuideAnswer("Who do I turn in Plainstrider Menace to?", { advice: saved });
  assert.match(answer.text, /Last saved.*Sergra Darkthorn/);
  assert.deepEqual(answer.where, saved.log.ready[0].turnIn);
  assert.equal(fieldGuideAnswer("write code for me", { advice }).kind, "unavailable");
});

test("field guide uses the tracked quest rather than an unrelated ready hand-in", () => {
  const tracked = { ...advice, log: { ...advice.log, active: [{ id: 845, title: "Other Quest" }], trackedQuestId: 845 } };
  const question = "Who do I turn my tracked quest in to?";
  const answer = fieldGuideAnswer(question, { advice: tracked });
  assert.equal(answer.questId, 845);
  assert.match(answer.text, /Other Quest still has objectives/);
  assert.equal(fieldGuideAnswer(question, { advice: { ...tracked, log: { ...tracked.log, trackedQuestId: null } } }).kind, "unavailable");
});

test("a documented walking itinerary offers the destination zone without inventing a coordinate", () => {
  const travelReference = require("../data/forever-travel/pack.json");
  const answer = fieldGuideAnswer("From Thunder Bluff to Stonetalon Mountains on foot", { travelReference, profile: { faction: "Horde" } });
  assert.equal(answer.mapId, 1442);
  assert.match(answer.text, /Gloomrise/);
  assert.doesNotMatch(answer.text, /\.\./);
  assert.equal(answer.where, undefined);
});
