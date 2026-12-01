"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const source = fs.readFileSync(require.resolve("../src/renderer/app.js"), "utf8");
function load(name) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `Companion must implement ${name}`);
  return vm.runInNewContext(source.slice(start, source.indexOf("\nfunction ", start + 1)) + `\n${name}`);
}
const transition = load("companionLiveTransition");

const quest = { id: 844, title: "Plainstrider Menace" };
const step = { questId: 844, kind: "turnin", evidence: "verified-turn-in", source: "live", where: { mapId: 1413, x: .5, y: .3 } };
const character = { live: true, position: { mapId: 1413, x: .52, y: .3 } };
const progress = { log: { live: true, active: [quest], ready: [] } };
const ready = { log: { live: true, active: [], ready: [quest] }, character, nextAction: step, recommendations: [step] };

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
  const uncertain = { ...ready, nextAction: { ...step, evidence: "likely-quest-giver" }, recommendations: [{ ...step, evidence: "likely-quest-giver" }] };
  assert.equal(transition(history, uncertain).notice.quest, quest);
  assert.equal(transition(history, uncertain).notice.step, null);
});

test("a live cue follows the shared action and offers a quiet approach cue only after a baseline", () => {
  const other = { id: 845, title: "Other quest" };
  const selected = { ...step, questId: other.id };
  const competing = { ...ready, nextAction: selected, log: { ...ready.log, ready: [quest, other] } };
  assert.equal(transition(transition(null, progress), competing).notice, null);
  const far = { ...ready, character: { live: true, position: { ...character.position, x: .8 } } };
  assert.equal(transition(null, ready).notice, null);
  const approached = transition(transition(null, far), ready);
  assert.equal(approached.notice.quest, quest);
  assert.equal(transition({ ...approached, notice: null }, ready).notice, null);
  assert.equal(transition(transition(null, far), ready, new Set([quest.id])).notice, null);
});

test("nearby errands use the same live anchor and qualify gathering history and saved skill", () => {
  const errands = load("companionNearbyErrands");
  const training = { key: "train:15", kind: "training", source: "reference", title: "Trainer", where: { ...step.where, x: .55 } };
  const remote = { ...training, key: "far", where: { ...step.where, mapId: 1412 } };
  const herb = { id: "mint", label: "Herb", method: "herb", eligible: true, rank: 50, needed: 1, x: .53, y: .31, lastSeen: "2026-11-09", build: "1.60.1.70862" };
  const advice = { ...ready, profileId: "A", recommendations: [step, remote, training] };
  const zone = { live: true, mapId: 1413, profileId: "A", gathering: [herb] };
  const rows = errands(advice, zone, true);
  assert.equal(Array.from(rows, row => row.kind).join(","), "training,gathering");
  assert.match(rows[1].detail, /Historical.*2026-11-09.*Saved skill.*availability/i);
  assert.equal(errands(advice, { ...zone, profileId: "B" }, true).length, 1);
  assert.equal(errands(advice, zone, false).length, 1);
  assert.equal(errands({ ...advice, character: { ...character, live: false } }, zone, true).length, 0);
});

test("a racing advisor receipt must describe the same complete live quest log as the bridge", () => {
  const matches = load("companionCueMatchesLog");
  const frame = { questLog: [{ id: 844, complete: true }, { id: 845, complete: false }] };
  const log = { live: true, ready: [quest], active: [{ id: 845 }] };
  assert.equal(matches(frame, log), true);
  assert.equal(matches(frame, { ...log, live: false }), false);
  assert.equal(matches(frame, { ...log, ready: [{ id: 845 }], active: [quest] }), false);
  assert.equal(matches(frame, { ...log, active: [] }), false);
});

test("a ready quest loses its map action when the shared planner picks a different stop", async () => {
  const start = source.indexOf("async function confirmCompanionCue(");
  const selected = { ...step, key: "hand-in:844" };
  const notice = { quest, step: selected };
  const history = { notice };
  let reply = { profileId: "A", nextAction: selected };
  let repaint = 0;
  const confirm = vm.runInNewContext(source.slice(start, source.indexOf("\nfunction ", start + 1)) + "\nconfirmCompanionCue", {
    api: { levelingAdvice: async () => reply }, state: { activeProfileId: "A" }, companionCueHistory: history,
    companionCueFrame: () => ({ position: character.position }), companionCueStillReady: () => true,
    CommandCenter: { discoveryEnabled: () => false }, paintCompanionLiveCue: () => repaint++, refreshCompanionGuidance() {},
  });
  assert.equal((await confirm({ isConnected: true }, notice, "A")).selected, selected);
  reply = { ...reply, nextAction: { ...selected, key: "hand-in:845", questId: 845 } };
  assert.equal(await confirm({ isConnected: true }, notice, "A"), null);
  assert.equal(history.notice, null);
  assert.equal(repaint, 1);
});
