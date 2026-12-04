"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
const { automaticRecovery } = require("../src/core/automatic-recovery.cjs");

const profile = { id: "rolica", source: { kind: "wow-addon" } };
const where = { mapId: 1420, x: .53, y: .42 };
const frame = { position: where, questLog: [{ id: 3, complete: false }] };
const liveStatus = { signal: "live", enabled: true, frame };
const gameStatus = { connected: true, addonCurrent: true };
const action = { kind: "objective", questId: 3, where };
const advice = { status: "ok", character: { live: true, position: where }, log: { live: true, active: [{ id: 3 }] }, nextAction: action };
const diagnose = (options = {}) => automaticRecovery({ advice, profile, gameStatus, liveStatus, frame, ...options });

test("setup distinguishes folder, missing files, outdated addon and first save", () => {
  const setup = { advice: { status: "no-character" }, profile: null, frame: null };
  for (const [status, kind, label] of [
    [{ connected: false }, "game-folder", "Find game folder"],
    [{ connected: true, addonCurrent: false, addonInstalled: false }, "missing-addon", "Prepare addon"],
    [{ connected: true, addonCurrent: false, addonInstalled: true }, "addon-repair", "Repair addon"],
    [gameStatus, "first-save", "Open game setup"],
  ]) {
    const result = diagnose({ ...setup, gameStatus: status, liveStatus: { enabled: true, signal: "nogame" } });
    assert.equal(result.kind, kind);
    assert.deepEqual(result.action, { id: "game", label });
  }
  const first = diagnose({ ...setup, liveStatus }).detail;
  assert.match(first, /\/reload/);
  assert.match(first, /first/);
  const old = diagnose({ frame: null, liveStatus: { enabled: true, signal: "old-addon" } });
  assert.match(old.title, /older/);
  assert.match(old.detail, /\/reload/);
  assert.equal(old.action.id, "game");
});

test("ready advice and manual profiles do not acquire extra recovery chrome", () => {
  assert.equal(diagnose(), null);
  assert.equal(diagnose({ profile: { source: { kind: "manual" } }, gameStatus: { connected: false }, frame: null }), null);
  for (const flag of ["combat", "dead", "afk"]) {
    assert.equal(diagnose({ frame: { ...frame, [flag]: true } }), null);
  }
});

test("a paused plan keeps its own recovery and a pinned alt does not borrow a live frame", () => {
  const paused = diagnose({ advice: { ...advice, automaticPlan: { status: "held" } } });
  assert.equal(paused.kind, "paused");
  assert.equal(paused.action.id, "resume");
  const otherCharacter = diagnose({ frame: null });
  assert.equal(otherCharacter.kind, "different-character");
  assert.match(otherCharacter.detail, /Last saved/);
});

test("a matched location with incomplete quest pages is distinguished from a lost link and missing coordinates", () => {
  const waiting = diagnose({ advice: { ...advice, log: { live: false } } });
  assert.deepEqual([waiting.kind, waiting.action], ["quest-log", null]);
  assert.match(waiting.detail, /quest log/);
  const minimized = diagnose({ frame: null, liveStatus: { enabled: true, signal: "minimized" } });
  assert.equal(minimized.kind, "game-minimized");
  assert.match(minimized.detail, /Restore/);
  const missing = diagnose({ advice: { ...advice, nextAction: { ...action, where: null } } });
  assert.equal(missing.kind, "missing-waypoint");
  assert.deepEqual(missing.action, { id: "quest", label: "Open quest", questId: 3 });
  const uncertain = diagnose({ advice: { ...advice, nextAction: { ...action, kind: "turnin", evidence: "likely-quest-giver" } } });
  assert.equal(uncertain.kind, "uncertain-receiver");
  const privacy = diagnose({ frame: null, liveStatus: { enabled: false, signal: "off" } });
  assert.match(privacy.detail, /Last saved/);
  assert.equal(privacy.action, null);
});

test("a pickup suggests only qualified incomplete prerequisites absent from the current log", () => {
  const pickup = { ...action, kind: "pickup" };
  const record = { status: "match", questId: 3, prerequisites: [{ kind: "needs", quests: [{ id: 2, title: "The first step", done: false }] }] };
  const opts = { advice: { ...advice, log: { live: true, active: [] }, nextAction: pickup }, questDetails: () => record };
  const result = diagnose(opts);
  assert.equal(result.kind, "prerequisite");
  assert.match(result.detail, /The first step/);
  assert.equal(result.action.questId, 2);
  assert.equal(diagnose({ ...opts, advice: { ...opts.advice, log: { live: true, completed: [2] } } }), null);
  for (const status of ["reference", "conflict", "missing"]) {
    assert.equal(diagnose({ ...opts, questDetails: () => ({ ...record, status }) }), null);
  }
  assert.equal(diagnose({ ...opts, questDetails: () => ({ ...record, prerequisites: [{ kind: "seen", quests: [{ id: 2, done: false }] }] }) }), null);
  assert.equal(diagnose({ ...opts, questDetails: () => ({ ...record, prerequisites: [{ kind: "needs", quests: [{ id: 2 }] }] }) }), null);
});

test("only a qualified entrance for the actual quest can replace an unknown waypoint", () => {
  const entrance = { questId: 3, name: "Abandoned mine entrance", evidence: "verified-entrance", where };
  const opts = { advice: { ...advice, nextAction: { ...action, where: null } }, entrance };
  assert.deepEqual(diagnose(opts).action, { id: "map", label: "Show entrance", questId: 3, where });
  for (const unqualified of [{ questId: 4 }, { evidence: "observed-nearby" }, { where: { ...where, y: 1.1 } }]) {
    assert.equal(diagnose({ ...opts, entrance: { ...entrance, ...unqualified } }).kind, "missing-waypoint");
  }
});
