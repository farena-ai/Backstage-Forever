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
  bridge.frame = { version: 3, heartbeat: 4, receivedAt: now, changedAt: now - HEARTBEAT_STALE_MS - 1 };
  assert.equal(bridge.hasFreshFrame(), false);
  bridge.frame = { version: 3, receivedAt: now, changedAt: now - 1000 };
  assert.equal(bridge.hasFreshFrame(), true);
});

test("a moved game folder is not still connected or addon-current", async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "bf-clarity-"));
  const sync = new GameSync({ dataDir: path.join(dir, "data"), addonDir: path.join(__dirname, "../addon/BackstageForever") });
  await sync.ready;
  sync.root = path.join(dir, "missing-forever");
  sync.state.connected = true;
  sync.state.addonCurrent = true;
  sync.state.addonInstalled = true;
  const status = await sync.refresh();
  assert.equal(status.phase, "folder-unavailable");
  assert.equal(status.connected, false);
  assert.equal(status.addonCurrent, false);
  assert.equal(status.addonInstalled, false);
});
