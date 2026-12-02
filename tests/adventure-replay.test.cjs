"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { buildReplay, buildChapters } = require("../src/core/adventure-replay.cjs");

test("a dated chapter groups observed levels, visits and turn-ins without filling gaps", () => {
  const profile = { id: "hero", source: { kind: "wow-addon", updatedAt: "2026-12-01T00:00:00Z" },
    journal: { levels: [{ level: 18, at: 1795999980 }, { level: 19, at: 1999000000 }] },
    history: { recent: [{ id: 12, title: "Visited", completedAt: 1795999991 }] } };
  const timeline = buildReplay(profile, { visitSegments: () => [{ mapId: 1412, firstAt: 1795999990000, points: [[.1, .2]] }] });
  assert.deepEqual(timeline.map(step => step.kind), ["level", "visit", "quest"]);
  const [chapter] = buildChapters(timeline, () => "2026-11-29");
  assert.deepEqual(chapter, { date: "2026-11-29", first: 0, mapId: 1412, visits: 1, levels: 1, turnIns: 1, encounters: 0 });
});

test("replay orders confirmed milestones, retains trail gaps and offers exact recorded stops", () => {
  const profile = { id: "hunter", source: { kind: "wow-addon", updatedAt: "2026-12-01T00:00:00.000Z" },
    history: { recent: [{ id: 2, title: "The Hunt", completedAt: 1796000000 }, { id: 3, title: "Future", completedAt: 1999000000 }] },
    journal: { encounters: [{ encounterId: 5, name: "Boss", instanceType: "party", at: 1795999999, instanceMap: 7 }] } };
  const first = 1795999990000, second = 1796000100000;
  const atlas = { visitSegments: id => id === "hunter" ? [{ mapId: 1, firstAt: second, lastAt: second, points: [[.5, .6]] },
    { mapId: 1, firstAt: first, lastAt: first, points: [[.2, .3]] }] : [] };
  const rows = buildReplay(profile, atlas);
  assert.deepEqual(rows.map(row => row.kind), ["visit", "encounter", "quest", "visit"]);
  assert.equal(rows[0].gap, false);
  assert.equal(rows[3].gap, true);
  assert.deepEqual(rows[3].point, { mapId: 1, x: .5, y: .6 });
  assert.equal(rows[2].point, null);
  assert.deepEqual(buildReplay({ id: "mage" }, atlas), []);
});

test("trails at the same timestamp keep their separate points across zone transitions", () => {
  const { create } = require("../src/renderer/living-atlas.js");
  const atlas = create({ getItem: () => null, setItem() {} });
  const profile = { id: "hunter", source: { kind: "wow-addon", updatedAt: "2026-12-01T00:00:00.000Z" } };
  atlas.enable(profile.id, true);
  atlas.record(profile.id, 1, { x: .1, y: .1 }, 1000);
  atlas.record(profile.id, 2, { x: .2, y: .2 }, 1000);
  atlas.record(profile.id, 1, { x: .7, y: .7 }, 1000);
  const visits = buildReplay(profile, atlas).filter(row => row.mapId === 1);
  assert.deepEqual(visits.map(row => row.trail), [[[.1, .1]], [[.7, .7]]]);
  assert.deepEqual(visits.map(row => row.point.x), [.1, .7]);
});
