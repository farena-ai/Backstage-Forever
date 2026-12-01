"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { create } = require("../src/renderer/living-atlas.js");

function fixture() {
  const data = new Map();
  const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
  return { storage, atlas: create(storage) };
}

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
