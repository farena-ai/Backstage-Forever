"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { exportOutline, parseOutline, outlineChoices } = require("../src/core/expedition-outline.cjs");

const point = (mapId = 9, x = .2) => ({ mapId, x, y: .3 });
const quest = (questId, fields = {}) => ({ questId, kind: "objective", title: `Quest ${questId}`,
  source: "live", evidence: "game-waypoint", where: point(), ...fields });
const log = ids => ({ active: ids.map(id => ({ id })), ready: [], completed: [], live: true });
const state = (logged = log([5, 7, 11])) => ({ status: "ok", character: { position: point(), live: true }, log: logged });

test("exports an ordered outline with no owner, position, title, inventory or completion data", () => {
  const text = exportOutline({ minutes: 30, profile: "my-alt", bags: [{ name: "Sensitive" }], completed: [quest(5)],
    stops: [quest(5), { kind: "repair", where: point() }, quest(7, { title: "private" })] });
  assert.deepEqual(JSON.parse(text), { kind: "backstage-forever-route", version: 1, minutes: 30, questIds: [5, 7] });
  assert.deepEqual(parseOutline(text), JSON.parse(text));
  assert.equal(exportOutline({ minutes: 30, completed: [], stops: [] }), null);
});

test("rejects tampered, oversized, duplicate, out-of-range and unsupported outlines", () => {
  const outline = { kind: "backstage-forever-route", version: 1, minutes: 30, questIds: [5, 7] };
  for (const value of [
    [], null, { ...outline, version: 2 }, { ...outline, minutes: 99 }, { ...outline, questIds: [5, 5] },
    { ...outline, questIds: [0] }, { ...outline, questIds: [2147483648] }, { ...outline, position: {} },
    { ...outline, questIds: ["5"] }, { ...outline, questIds: [] },
  ]) assert.equal(parseOutline(JSON.stringify(value)), null);
  assert.equal(parseOutline(" ".repeat(5000) + JSON.stringify(outline)), null);
  assert.equal(parseOutline("garbage"), null);
});

test("rechecks current character eligibility, location and evidence in route order", () => {
  const options = [quest(7), quest(5), quest(11, { where: point(4) }), quest(13), quest(17, { evidence: "community" })];
  const result = outlineChoices([5, 7, 11, 13, 17, 19], state(log([5, 7, 11, 17])), options);
  assert.deepEqual(result.stops.map(step => step.questId), [5, 7]);
  assert.deepEqual(result.unavailable, [11, 13, 17, 19]);
  const moved = outlineChoices([5, 7], { ...state(), character: { position: point(4) } }, options);
  assert.deepEqual(moved.stops, []);
  const finished = outlineChoices([5, 7], state({ ...log([5, 7]), completed: [5] }), options);
  assert.deepEqual(finished.stops.map(step => step.questId), [7]);
  const ids = [5, 7];
  const original = outlineChoices(ids, state(), [quest(7), quest(5)]);
  const changed = outlineChoices(ids, state(), [quest(7), quest(5, { where: point(9, .4) })]);
  assert.notEqual(original.revision, changed.revision);
  const movedPlayer = { ...state(), character: { live: true, position: point(9, .25) } };
  assert.equal(original.revision, outlineChoices(ids, movedPlayer, [quest(7), quest(5)]).revision);
});
