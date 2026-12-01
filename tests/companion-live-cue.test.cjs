"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("../src/renderer/app.js"), "utf8");
function transition(history, advice) {
  const start = source.indexOf("function companionLiveTransition(");
  assert.ok(start >= 0, "Companion should derive cues from consecutive live quest logs");
  const run = vm.runInNewContext(source.slice(start, source.indexOf("\nfunction ", start + 1)) + "\ncompanionLiveTransition");
  return run(history, advice);
}

const quest = { id: 844, title: "Plainstrider Menace" };
const step = { questId: 844, kind: "turnin", evidence: "verified-turn-in", source: "live", where: { mapId: 1413, x: .5, y: .3 } };
const progress = { log: { live: true, active: [quest], ready: [] } };
const ready = { log: { live: true, active: [], ready: [quest] }, recommendations: [step] };

test("only an observed transition from in progress to ready produces a live cue", () => {
  assert.equal(transition(null, ready).notice, null);
  const history = transition(null, progress);
  const result = transition(history, ready);
  assert.equal(result.notice.quest, quest);
  assert.equal(result.notice.step, step);
  assert.equal(transition(result, ready).notice.quest, quest);
  assert.equal(transition({ ...result, notice: null }, ready).notice, null);
});

test("saved data and missing live logs break continuity and clear the cue", () => {
  const history = transition(transition(null, progress), ready);
  const saved = { ...ready, log: { ...ready.log, live: false } };
  assert.equal(transition(history, saved), null);
  assert.equal(transition(history, { log: { live: true } }), null);
  assert.equal(transition(transition(history, saved), ready).notice, null);
  assert.equal(transition(history, { log: { live: true, active: [], ready: [] } }).notice, null);
});

test("a ready quest can be announced without inventing a map destination", () => {
  const history = transition(null, progress);
  const uncertain = { ...ready, recommendations: [{ ...step, evidence: "likely-quest-giver" }] };
  assert.equal(transition(history, uncertain).notice.quest, quest);
  assert.equal(transition(history, uncertain).notice.step, null);
});
