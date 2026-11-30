"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { identityHash, rememberLiveKey } = require("../src/core/live-bridge.cjs");
const { liveCharacterSelection } = require("../src/core/profile-sync.cjs");

const alpha = "Player-1-00000101", beta = "Player-1-00000102";
rememberLiveKey("alpha-source", alpha);
rememberLiveKey("beta-source", beta);
const state = {
  profiles: [
    { id: "a", source: { kind: "wow-addon", id: "alpha-source" } },
    { id: "b", source: { kind: "wow-addon", id: "beta-source" } },
  ],
};
const roster = [{ id: "alpha-source" }, { id: "beta-source" }];
const live = (guid) => ({ enabled: true, signal: "live", frame: { characterHash: identityHash(guid) } });

test("selects a matching imported character from the connected game's roster", () => {
  assert.deepEqual(liveCharacterSelection(state, live(beta), roster), { kind: "matched", profileId: "b" });
  assert.deepEqual(liveCharacterSelection(state, live(beta), roster.slice(0, 1)), { kind: "unsaved" });
  assert.deepEqual(liveCharacterSelection({ profiles: state.profiles.slice(0, 1) }, live(beta), roster), { kind: "unmatched" });
});

test("keeps pins and ignores unavailable or anonymous live frames", () => {
  const status = live(beta);
  assert.deepEqual(liveCharacterSelection({ ...state, followGameCharacter: false }, status, roster), { kind: "saved" });
  assert.deepEqual(liveCharacterSelection(state, { ...status, signal: "minimized" }, roster), { kind: "saved" });
  assert.deepEqual(liveCharacterSelection(state, { ...status, enabled: false }, roster), { kind: "saved" });
  assert.deepEqual(liveCharacterSelection(state, { ...status, frame: { characterHash: 0 } }, roster), { kind: "saved" });
});

test("a colliding identity does not override the saved character", () => {
  rememberLiveKey("duplicate-source", beta);
  assert.deepEqual(liveCharacterSelection(state, live(beta), [...roster, { id: "duplicate-source" }]), { kind: "unmatched" });
});
