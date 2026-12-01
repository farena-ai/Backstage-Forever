"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { rankResources } = require("../src/core/resource-atlas.cjs");

test("a selected recipe ranks historical sources and preserves unknown skill and build", () => {
  const pin = (id, extra) => ({ id, kind: "herb", label: id, mapId: 1413, x: .4, y: .3, ...extra });
  const pins = [pin("confirmed-fit", { skill: 25, itemIds: [12], lastSeen: "2026-11-01", build: "1.60.0.1234" }),
    pin("future-rank", { skill: 70, itemIds: [12] }), pin("unknown-rank", { itemIds: [12] }),
    pin("other-item", { skill: 5, itemIds: [24] }), pin("wrong-map", { mapId: 1411, itemIds: [12] })];
  const result = rankResources(pins, { mapId: 1413, skills: { herb: 50 }, itemIds: [12] });
  assert.deepEqual(result.map(row => row.id), ["confirmed-fit", "unknown-rank", "future-rank"]);
  assert.deepEqual(result.map(row => row.eligible), [true, null, false]);
  assert.deepEqual(result.map(row => row.build), ["1.60.0.1234", null, null]);
  assert.ok(result.every(row => row.availability === "historical"));
});

test("profession mode prioritizes a learned skill and will not classify an object as a herb by default", () => {
  const base = { mapId: 1, x: .4, y: .3 };
  const rows = rankResources([{ ...base, id: "generic", kind: "object" }, { ...base, id: "ore", kind: "ore", skill: 25 },
    { ...base, id: "herb", gather: "herb", kind: "find", skill: 1 }], { mapId: 1, skills: { ore: 28, herb: -1 } });
  assert.deepEqual(rows.map(row => row.id), ["ore", "herb"]);
});

test("a short watch list has room for distinct resources even when one herb has many nearby spots", () => {
  const common = { mapId: 1413, kind: "herb", skill: 1, y: .3 };
  const pins = Array.from({ length: 12 }, (_, i) => ({ ...common, id: `herb:${i}`, label: "Peacebloom", x: .4 + i / 1000 }));
  pins.push({ ...common, id: "earthroot", label: "Earthroot", skill: 15, x: .5 });
  const options = { mapId: 1413, skills: { herb: 50 }, here: { x: .4, y: .3 } };
  assert.equal(rankResources(pins, options).length, 10);
  const ranked = rankResources(pins, { ...options, distinct: true });
  assert.deepEqual(ranked.map(row => row.label), ["Peacebloom", "Earthroot"]);
  assert.equal(ranked[0].id, "herb:0");
});

test("the bundled acquisition spot preserves the reviewed node skill when ranked for its item", () => {
  const { buildStaticIndex } = require("../src/core/world-map.cjs");
  const acquisitionPack = require("../src/core/acquisition-data.cjs").loadAcquisitionPack();
  const row = acquisitionPack.rows.find(record => record.kind === "gathered-object-loot" && record.referenceName === "Copper Vein");
  assert.ok(row?.positions.length);
  const { mapId } = row.positions[0];
  const observed = rankResources(buildStaticIndex({ acquisitionPack }).get(mapId), { mapId, skills: { ore: 30 }, itemIds: [row.itemId] });
  assert.ok(observed.some(spot => spot.eligible === true && spot.needed === 1 && spot.build === row.clientBuild));
});
