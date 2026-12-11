"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { diagnoseLiveLink } = require("../src/core/live-doctor.cjs");
const connected = {
  platform: "win32", gameConnected: true,
  profile: { name: "Sky", level: 9 }, provider: { id: "openai", model: "fixture" },
  liveStatus: { enabled: true, signal: "live" }
};
test("Doctor distinguishes a remembered folder, pending addon, wrong character and missing credentials", () => {
  const check = (id, input) => diagnoseLiveLink({ ...connected, ...input }).checks.find(c => c.id === id);
  assert.equal(check("game-folder", { gamePhase: "folder-unavailable" }).status, "fix");
  assert.equal(check("game-folder", { addonCurrent: false }).status, "fix");
  assert.equal(check("character", { matchesLive: false }).status, "warn");
  assert.equal(check("ai", { providerReady: false }).status, "fix");
  assert.equal(check("live-link", { liveStatus: { enabled: true, signal: "minimized" } }).title, "WoW is minimized");
});
