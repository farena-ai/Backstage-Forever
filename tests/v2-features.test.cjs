"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { diagnoseLiveLink } = require("../src/core/live-doctor.cjs");
const { modeInstruction } = require("../src/core/wow-policy.cjs");
const root = path.join(__dirname, "..");

function lua(body) {
  const r = spawnSync(process.execPath, [require.resolve("./lua-stdin.cjs")], { cwd: root, input: body, encoding: "utf8", timeout: 20000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, "");
  return r.stdout.trim();
}

test("2.0.0 addon: Skin faction palettes, Explorer/Veteran mode, Command Dock tiles, and Death Recap ring", () => {
  const out = lua(`
dofile('addon/BackstageForever/BackstageForeverSkin.lua')
dofile('addon/BackstageForever/BackstageForeverDock.lua')
dofile('addon/BackstageForever/BackstageForeverRecap.lua')
local _, fa = BackstageForeverFactionPalette('Alliance')
local _, fh = BackstageForeverFactionPalette('Horde')
assert(fa == 'Alliance' and fh == 'Horde')
assert(BackstageForeverPlayMode() == 'explorer')
assert(BackstageForeverSetPlayMode('veteran') == 'veteran')
assert(BackstageForeverPlayMode() == 'veteran')
local tiles = BackstageForeverDockTiles()
assert(#tiles >= 10)
BackstageForeverRecapClear()
for i = 1, 8 do BackstageForeverRecapRecord('Defias Pillager', 'Fireball', 80 + i, i == 8 and 14 or 0, i) end
local hits = BackstageForeverRecapHits()
assert(#hits == 6, 'bounded to 6 hits')
local lines = BackstageForeverRecapSummary(hits)
assert(#lines == 6 and lines[1]:find('overkill 14', 1, true))
print('OK')
`);
  assert.equal(out, "OK");
});

test("2.0.0 desktop: Live Link Diagnostic Doctor and Veteran mode instruction", () => {
  const healthy = diagnoseLiveLink({
    liveStatus: { enabled: true, signal: "live", strip: { mode: "hairline" } },
    gameConnected: true,
    profile: { name: "Throk", level: 24, className: "Warrior", realm: "Forever" },
    provider: { id: "local", model: "qwen3-4b" },
    platform: "win32",
  });
  assert.equal(healthy.ok, true);
  assert.equal(healthy.checks.length, 4);

  const unreadable = diagnoseLiveLink({
    liveStatus: { enabled: true, signal: "hairline-unreadable" },
    gameConnected: false,
    profile: null,
    provider: { id: "local", model: "" },
    platform: "win32",
  });
  assert.equal(unreadable.ok, false);
  assert.match(unreadable.checks.find((c) => c.id === "live-link").detail, /\/bf live safe/);
  assert.match(modeInstruction("veteran"), /Veteran mode/);
  assert.equal(modeInstruction("explorer"), "");
});
