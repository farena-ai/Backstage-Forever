"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { create } = require("../src/renderer/living-atlas.js");

function fixture() {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  return { storage, atlas: create(storage) };
}

test("personal landmarks are explicitly recorded and can be removed without clearing trails", () => {
  const { atlas, storage } = fixture();
  assert.equal(atlas.saveLandmark("hunter", 1411, { x: .23659, y: .34 }, "  Camp entrance  ", 9200), true);
  assert.equal(atlas.saveLandmark("hunter", 1411, { x: -.1, y: .3 }, "Bad pin", 9201), false);
  assert.deepEqual(atlas.landmarks("mage"), []);
  const reopened = create(storage);
  const [point] = reopened.landmarks("hunter");
  assert.deepEqual(point, { mapId: 1411, x: .2366, y: .34, label: "Camp entrance", at: 9200 });
  reopened.clear("hunter");
  assert.equal(reopened.landmarks("hunter").length, 1);
  assert.equal(reopened.deleteLandmark("hunter", point.mapId, point.at), true);
  assert.deepEqual(create(storage).landmarks("hunter"), []);
});

test("persistent discoveries are opt-in, locally retained and separate for each character", () => {
  const { storage, atlas } = fixture();
  atlas.record("hunter", 1411, { x: 0.4, y: 0.4 }, 2000);
  assert.deepEqual(atlas.points("hunter", 1411), []);
  atlas.enable("hunter", true);
  atlas.record("hunter", 1411, { x: 0.4, y: 0.4 }, 3000);
  atlas.record("hunter", 1429, { x: 0.3, y: 0.3 }, 4000);
  atlas.record("hunter", 1411, { x: 0.41, y: 0.4 }, 5000);
  const reopened = create(storage);
  assert.deepEqual(reopened.points("hunter", 1411), [[0.4, 0.4, 3000, true], [0.41, 0.4, 5000, true]]);
  assert.deepEqual(reopened.points("mage", 1411), []);
  reopened.enable("hunter", false);
  reopened.record("hunter", 1411, { x: 0.42, y: 0.4 }, 6000);
  assert.equal(reopened.points("hunter", 1411).length, 2);
  reopened.clear("hunter");
  assert.equal(create(storage).points("hunter", 1411).length, 0);
});

test("a restart, disconnect or long gap breaks a trail, and points stay bounded", () => {
  const { storage, atlas } = fixture();
  atlas.enable("hunter", true);
  atlas.record("hunter", 1411, { x: 0.4, y: 0.4 }, 3000);
  const reopened = create(storage);
  reopened.record("hunter", 1411, { x: 0.41, y: 0.4 }, 5000);
  reopened.breakTrail();
  reopened.record("hunter", 1411, { x: 0.42, y: 0.4 }, 7000);
  reopened.record("hunter", 1411, { x: 0.43, y: 0.4 }, 71000);
  assert.ok(reopened.points("hunter", 1411).every(point => point[3]));
  for (let i = 0; i < 1000; i++) reopened.record("hunter", 1411, { x: i % 2 ? 0.45 : 0.5, y: 0.5 }, 72000 + i * 1000);
  assert.equal(reopened.points("hunter", 1411).length, 300);
  reopened.clear();
  assert.equal(reopened.enabled("hunter"), false);
});

test("the visit timeline preserves observed breaks after reopening and clearing a character", () => {
  const { storage, atlas } = fixture();
  atlas.enable("hunter", true);
  atlas.enable("mage", true);
  atlas.record("hunter", 1411, { x: 0.4, y: 0.4 }, 3000);
  atlas.record("hunter", 1411, { x: 0.41, y: 0.4 }, 5000);
  atlas.record("hunter", 1429, { x: 0.3, y: 0.3 }, 8000);
  atlas.record("hunter", 1411, { x: 0.41, y: 0.4 }, 12000);
  atlas.record("mage", 1438, { x: 0.4, y: 0.4 }, 13000);
  const reopened = create(storage);
  assert.deepEqual(reopened.visitTimeline("hunter"), [
    { mapId: 1411, firstAt: 12000, lastAt: 12000 },
    { mapId: 1429, firstAt: 8000, lastAt: 8000 },
    { mapId: 1411, firstAt: 3000, lastAt: 5000 },
  ]);
  assert.deepEqual(reopened.visitTimeline("unknown"), []);
  reopened.enable("hunter", false);
  assert.equal(reopened.visitTimeline("hunter").length, 3);
  reopened.clear("hunter");
  assert.deepEqual(reopened.visitTimeline("hunter"), []);
  assert.deepEqual(reopened.visitTimeline("mage"), [{ mapId: 1438, firstAt: 13000, lastAt: 13000 }]);
});

test("the timeline is bounded and uses the oldest retained point when a segment is trimmed", () => {
  const { atlas } = fixture();
  atlas.enable("hunter", true);
  for (let i = 0; i < 301; i++) atlas.record("hunter", 1411, { x: i % 2 ? 0.45 : 0.5, y: 0.5 }, i * 1000);
  assert.deepEqual(atlas.visitTimeline("hunter"), [{ mapId: 1411, firstAt: 1000, lastAt: 300000 }]);
  for (let i = 1; i <= 20; i++) {
    atlas.breakTrail();
    atlas.record("hunter", 1411, { x: 0.5, y: 0.5 }, 300000 + i * 1000);
  }
  assert.equal(atlas.visitTimeline("hunter").length, 12);
  assert.equal(atlas.visitTimeline("hunter")[0].lastAt, 320000);
  assert.equal(atlas.visitTimeline("hunter").at(-1).firstAt, 309000);
});

test("Journey renders dated private visits with the existing zone map action for the selected character", () => {
  const { atlas } = fixture();
  atlas.enable("hunter", true);
  atlas.record("hunter", 1411, { x: 0.4, y: 0.4 }, 3000);
  atlas.record("hunter", 1411, { x: 0.41, y: 0.4 }, 5000);
  atlas.record("hunter", 9999, { x: 0.3, y: 0.3 }, 8000);
  let profile = { id: "hunter", source: { kind: "wow-addon" } };
  let pending = false;
  const context = vm.createContext({ window: { LivingAtlas: atlas }, PageHero: { render: () => "", classCrest: () => "" } });
  for (const script of ["zone-art.js", "journey.js"]) {
    vm.runInContext(fs.readFileSync(require.resolve(`../src/renderer/${script}`), "utf8"), context);
  }
  const journey = context.window.JourneyView;
  journey.init(() => profile, () => pending);
  const page = journey.page();
  assert.match(page, /<h2[^>]*>Living Atlas<\/h2>/);
  assert.match(page, /Observed visits/);
  assert.match(page, /data-map-zone="1411"[^>]*>Durotar<\/button>/);
  assert.match(page, /data-map-zone="9999"[^>]*>Map 9999<\/button>/);
  assert.match(page, /datetime="1970-01-01T00:00:03\.000Z"/);
  assert.match(page, /datetime="1970-01-01T00:00:05\.000Z"/);
  pending = true;
  assert.doesNotMatch(journey.page(), /data-journey-atlas/);
  pending = false;
  profile = { id: "mage", source: { kind: "wow-addon" } };
  assert.match(journey.page(), /data-nav="world-map"[^>]*>Open World Map<\/button>/);
  assert.doesNotMatch(journey.page(), /Durotar/);
  profile = { id: "hunter", source: { kind: "manual" } };
  assert.doesNotMatch(journey.page(), /data-journey-atlas/);
});
