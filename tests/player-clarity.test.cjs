"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { WorldMap } = require("../src/core/world-map.cjs");
const { LiveBridge, HEARTBEAT_STALE_MS } = require("../src/core/live-bridge.cjs");
const { GameSync } = require("../src/core/game-sync.cjs");

function mapFor(profile, live = null) {
  return new WorldMap({
    getState: () => ({ activeProfileId: profile.id, profiles: [profile] }),
    knowledge: {
      bundled: { pack: { build: "t", quests: {}, npcs: {} } },
      index: () => ({
        pack: { build: "t", quests: {}, npcs: {} },
        details() {
          return {
            status: "known",
            turnIns: [],
            objectiveLocations: [
              { index: 1, positions: [{ mapId: 1413, x: 0.2, y: 0.3 }] },
              { index: 2, positions: [{ mapId: 1413, x: 0.4, y: 0.5 }] },
            ],
            record: { objectives: [] },
          };
        },
      }),
    },
    live: { status: () => ({ enabled: true, signal: live ? "live" : "nogame", frame: live }) },
  });
}

test("an unknown position does not open Orgrimmar as if the player were there", () => {
  const built = mapFor({ id: "A", name: "P", level: 10, faction: "Alliance" }).build({});
  assert.equal(built.positionKnown, false);
  assert.equal(built.mapId, null);
  assert.equal(built.player.saved, null);
  assert.equal(built.player.live, null);
});

test("a finished quest objective does not keep a map pin", () => {
  const built = mapFor({
    id: "A",
    name: "P",
    level: 12,
    faction: "Horde",
    location: { mapId: 1413, x: 0.5, y: 0.5 },
    quests: [{
      id: 7,
      title: "Two jobs",
      complete: false,
      objectives: [{ done: true, text: "Already done" }, { done: false, text: "Still going" }],
    }],
  }).build({ mapId: 1413 });
  const pins = built.pins.filter((pin) => pin.kind === "quest-objective");
  assert.deepEqual(pins.map((pin) => pin.label), ["Still going"]);
});

test("a frozen safe-mode strip is not treated as live", () => {
  let now = 50_000;
  const bridge = new LiveBridge({ now: () => now, platform: "win32" });
  bridge.enabled = true;
  bridge.signal = "live";
  bridge.heartbeatSeen = true;
  bridge.frame = { version: 3, heartbeat: 4, receivedAt: now, changedAt: now - HEARTBEAT_STALE_MS - 1 };
  assert.equal(bridge.hasFreshFrame(), false);
  bridge.heartbeatSeen = false;
  bridge.frame = { version: 3, receivedAt: now, changedAt: now - 1000 };
  assert.equal(bridge.hasFreshFrame(), true);
});

test("two Wow windows: the configured Forever process is the one captured", async (t) => {
  const root = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "forever-runtime-")));
  const other = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), "forever-runtime-")));
  t.after(() => Promise.all([fs.rm(root, { recursive: true, force: true }), fs.rm(other, { recursive: true, force: true })]));
  await fs.mkdir(path.join(root, "WTF"));
  await fs.writeFile(path.join(root, ".flavor.info"), "wowf");
  await fs.writeFile(path.join(root, "Wow.exe"), "synthetic");
  const { GameRuntime } = require("../src/core/game-runtime.cjs");
  const rows = [{ path: path.join(other, "Wow.exe"), id: 11 }, { path: path.join(root, "Wow.exe"), id: 4242 }];
  const runtime = new GameRuntime({ platform: "win32", execFile: (_e, _a, _o, cb) => cb(null, JSON.stringify(rows)) });
  const status = await runtime.probe(root);
  assert.equal(status.state, "running");
  assert.equal(status.processId, 4242);
});

test("a configured game does not fall back to the first Wow window", () => {
  const calls = [];
  const fake = (_exe, _args, opts) => {
    calls.push(opts);
    return { stdout: { setEncoding() {}, on() {} }, stderr: { on() {} }, stdin: { on() {} }, on() {}, kill() { calls.push("killed"); } };
  };
  const bridge = new LiveBridge({ spawn: fake, platform: "win32" });
  bridge.setEnabled(true);
  bridge.setCaptureTarget({ processId: 4242, strict: true });
  assert.equal(calls.at(-1).env.BF_LIVE_PID, "4242");
  assert.equal(calls.at(-1).env.BF_LIVE_STRICT, "1");
  bridge.setCaptureTarget({ processId: null, strict: true });
  assert.equal(calls.at(-1).env.BF_LIVE_PID, undefined);
  assert.equal(calls.at(-1).env.BF_LIVE_STRICT, "1");
});

test("a moved game folder stays connected and says the folder is unavailable", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bf-clarity-"));
  const sync = new GameSync({ dataDir: path.join(dir, "data"), addonDir: path.join(__dirname, "../addon/BackstageForever") });
  await sync.ready;
  sync.root = path.join(dir, "missing-forever");
  sync.state.connected = true;
  sync.state.addonCurrent = true;
  sync.state.addonInstalled = true;
  const status = await sync.refresh();
  assert.equal(status.phase, "folder-unavailable");
  assert.equal(status.connected, true);
  assert.equal(status.addonCurrent, true);
  assert.equal(status.addonInstalled, true);
});

test("an unknown map does not invent a zone, and dungeon help does not call unrecorded bosses left", async () => {
  const map = await fs.readFile(path.join(__dirname, "../src/renderer/world-map.js"), "utf8");
  const help = await fs.readFile(path.join(__dirname, "../addon/BackstageForever/BackstageForeverAssist.lua"), "utf8");
  const now = await fs.readFile(path.join(__dirname, "../src/renderer/now.js"), "utf8");
  assert.match(map, /Your position is unknown/);
  assert.match(map, /Position unknown/);
  assert.match(map, /model\.mapId == null \? `<option value="" selected>Position unknown<\/option>`/);
  assert.match(help, /boss status, your quests here/);
  assert.doesNotMatch(help, /bosses left/);
  assert.doesNotMatch(now, /class="primary" data-now-expedition/);
});
