"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { identityHash, rememberLiveKey } = require("../src/core/live-bridge.cjs");
const { AdventureOpportunity } = require("../src/core/adventure-opportunity.cjs");
const { quickAnswer } = require("../src/core/quick-answers.cjs");

const guid = "Player-00-8119";
const profile = { id: "main", source: { kind: "wow-addon", id: "opportunity-test" } };
rememberLiveKey(profile.source.id, guid);

function observation({ ready = false, x = .5, targetX = .52, signal = "live", combat = false, evidence = "verified-turn-in", partial = false } = {}) {
  const position = { mapId: 1454, x, y: .5 };
  const step = {
    kind: "turnin", key: "hand-in:39", questId: 39, title: "Hand in Example",
    source: "live", evidence, where: { mapId: 1454, x: targetX, y: .5 },
  };
  return {
    profile,
    advice: {
      status: "ok", character: { name: "Player", level: 20, live: true, position },
      log: { live: true, inLog: 1, ready: ready ? [{ id: 39 }] : [], active: ready ? [] : [{ id: 39 }] },
      recommendations: ready ? [step] : [],
    },
    liveStatus: { enabled: true, signal, frame: { ageMs: 120, combat, characterHash: identityHash(guid),
      position, questLog: partial ? undefined : [{ id: 39, complete: ready }] } },
  };
}

test("offers only a newly actionable verified turn-in and dismisses it for the current character", () => {
  const tracker = new AdventureOpportunity();
  assert.equal(tracker.update(observation()), null);
  const cue = tracker.update(observation({ ready: true }));
  assert.equal(cue.kind, "turnin");
  assert.equal(cue.step.questId, 39);
  assert.equal(tracker.update(observation({ ready: true, x: .51 })).id, cue.id);
  assert.equal(tracker.dismiss("invalid"), false);
  assert.equal(tracker.dismiss(cue.id), true);
  tracker.update(observation({ ready: true, x: .15 }));
  assert.equal(tracker.update(observation({ ready: true })), null);
});

test("a login is quiet, but entering range makes a known ready quest timely", () => {
  const tracker = new AdventureOpportunity();
  assert.equal(tracker.update(observation({ ready: true, x: .15 })), null);
  assert.ok(tracker.update(observation({ ready: true })));
  assert.equal(tracker.update(observation({ ready: true, x: .15 })), null);
  assert.equal(tracker.update(observation({ ready: true })), null);
});

test("a changed destination invalidates the earlier opportunity ID", () => {
  const tracker = new AdventureOpportunity();
  tracker.update(observation());
  const original = tracker.update(observation({ ready: true }));
  const moved = tracker.update(observation({ ready: true, targetX: .54 }));
  assert.notEqual(moved.id, original.id);
  assert.equal(moved.step.where.x, .54);
  assert.equal(tracker.dismiss(original.id), false);
  assert.equal(tracker.dismiss(moved.id), true);
});

test("rejects stale, combat, incomplete, uncertain and wrong-character evidence", () => {
  const tracker = new AdventureOpportunity();
  assert.equal(tracker.update(observation()), null);
  assert.equal(tracker.update(observation({ ready: true, partial: true })), null);
  assert.equal(tracker.update(observation({ ready: true, combat: true })), null);
  assert.equal(tracker.update(observation({ ready: true, evidence: "likely-quest-giver" })), null);
  const bad = observation({ ready: true });
  bad.liveStatus.frame.characterHash += 1;
  assert.equal(tracker.update(bad), null);
  assert.equal(tracker.update(observation({ ready: true })), null);
  assert.equal(tracker.update(observation({ ready: true, signal: "stale" })), null);
  assert.equal(tracker.update(observation({ ready: true })), null);
});

test("Companion explains the shared opportunity while preserving the chosen next action", () => {
  const tracker = new AdventureOpportunity();
  tracker.update(observation());
  const current = observation({ ready: true });
  const opportunity = tracker.update(current);
  const chosen = { key: "quest:40", title: "My pinned objective", where: null };
  const advice = { ...current.advice, nextAction: chosen, opportunity };
  const reply = quickAnswer("what is my next stop?", { advise: () => advice });
  assert.match(reply.text, /My pinned objective/);
  assert.match(reply.text, /Nearby opportunity · Hand in Example/);
  assert.deepEqual(reply.nextAction, chosen);
});

test("get me unstuck offers a verified nearby fallback without changing a pinned quest", () => {
  const { advice } = observation({ ready: true });
  const pinned = { key: "quest:40", title: "My pinned objective", where: null, kind: "objective" };
  const selected = { ...advice, nextAction: pinned };
  const reply = quickAnswer("get me unstuck", { advise: () => selected });
  assert.match(reply.text, /My pinned objective/);
  assert.match(reply.text, /Hand in Example/);
  assert.match(reply.text, /keep your current plan/i);
  assert.equal(reply.nextAction, undefined);
  const noPoint = quickAnswer("I am stuck", { advise: () => ({ ...selected, recommendations: [] }) });
  assert.match(noPoint.text, /no verified nearby/i);
});
