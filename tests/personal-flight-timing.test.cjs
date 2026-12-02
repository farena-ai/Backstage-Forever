"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const vm = require("node:vm");
const { compileTransport } = require("../src/core/transport-data.cjs");
const { normalizeTravelCapture } = require("../src/core/travel-planner.cjs");
const { travelPlan } = require("../src/core/travel-planner-ipc.cjs");
const { parseSavedVariables } = require("../src/core/game-sync.cjs");
const { mergeSnapshot } = require("../src/core/profile-sync.cjs");
const { combineSnapshots } = require("../src/core/game-roster.cjs");
const { defaultState } = require("../src/core/validation.cjs");
const fixture = require("./fixtures/transport.cjs");

const now = Date.parse("2026-12-01T18:00:00.000Z") / 1000;
const source = { kind: "wow-addon", id: "a", updatedAt: new Date(now * 1000).toISOString() };
const timing = (seconds, extra) => ({ from: 1, to: 2, build: fixture.build, samples: seconds.map((s, i) => ({ at: now - 75 + i, seconds: s })), ...extra });
const travel = timings => ({ seenAt: now, nodes: [1, 2, 3].map(id => ({ id, known: true })), timings });
const profile = (id, timings, extra) => ({ id, source, clientBuild: fixture.build, name: id, faction: "Horde", travel: travel(timings), ...extra });
const pack = () => compileTransport([{ build: fixture.build, files: fixture.buffers() }], { commit: fixture.commit });
function fly(state, from = 1, to = 2) {
  return travelPlan(state, { from: `node:${from}`, to: `node:${to}` }, { transport: pack(), now })
    .options.find(option => option.kind === "flight");
}

test("repeated matching directed flights calibrate the option, preserve a published comparison, and report an observed range", () => {
  const owner = profile("a", [timing([115, 121, 120])]);
  const state = { profiles: [owner, profile("b", [timing([55, 56])])], activeProfileId: "a" };
  const f = fly(state);
  assert.equal(f.seconds, 120);
  assert.equal(f.flightSeconds, 120);
  assert.equal(f.exact, false);
  assert.equal(f.flightTiming, "personal");
  assert.deepEqual(f.personalFlightTiming, { latestAt: now - 73, count: 3, median: 120, min: 115, max: 121, referenceSeconds: 100, used: true });
  assert.equal(fly(state, 2, 1).personalFlightTiming, undefined);
  assert.equal(fly({ ...state, activeProfileId: "b" }).personalFlightTiming.median, 56);
});

test("one measurement or a wide spread stays informational and old, future, or mismatched timing is hidden", () => {
  const rows = [
    [timing([90])], [timing([70, 140])], [timing([5, 6])],
    [timing([90, 93], { build: "1.61.1.99999" })],
    [timing([90, 93], { samples: [{ at: now + 5, seconds: 90 }, { at: now + 9, seconds: 93 }] })],
    [timing([90, 93], { samples: [{ at: now - 35 * 86400, seconds: 90 }, { at: now - 33 * 86400, seconds: 93 }] })],
  ];
  for (const [i, value] of rows.entries()) {
    const result = fly({ profiles: [profile("a", value)], activeProfileId: "a" });
    assert.equal(result.flightSeconds, 100);
    assert.equal(result.personalFlightTiming?.used, i < 3 ? false : undefined);
  }
  assert.equal(fly({ profiles: [profile("a", rows[0], { source: undefined })], activeProfileId: "a" }).personalFlightTiming, undefined);
});

test("normalization bounds records and discards malformed optional timings without harming saved nodes", () => {
  const valid = travel([timing([120, 122])]);
  assert.deepEqual(normalizeTravelCapture(valid), valid);
  for (const rows of [
    [timing([120, 122]), timing([116])],
    [timing([120, 122], { from: 2 })],
    [timing([123, 124], { samples: [{ at: now - 10, seconds: 123 }, { at: now - 10, seconds: 124 }] })],
    [timing([1])], [timing([120, 121], { build: "anything" })], Array(31).fill(timing([180])),
  ]) {
    assert.deepEqual(normalizeTravelCapture(travel(rows)), { seenAt: now, nodes: valid.nodes });
  }
});

test("the real saved-variable parser merges directed timings and keeps an equal-time clear from resurrecting", () => {
  const capture = (timings, time = now) => {
    const record = { name: "Synthetic", realm: "Synthetic", className: "Hunter", faction: "Horde", level: 20,
      id: "Player-0-ABC", updatedAt: time, clientBuild: fixture.build,
      travel: { ...travel(timings), seenAt: time } };
    return parseSavedVariables(`BackstageForeverExport = [=[${JSON.stringify({
      schema: 1, activeId: record.id, observedAt: time, characters: [record],
    })}]=]`);
  };
  const captured = capture([timing([115, 121, 120])]);
  const cleared = capture([]);
  let state = mergeSnapshot(defaultState(), captured);
  assert.equal(fly(state).personalFlightTiming.median, 120);
  state = mergeSnapshot(state, cleared);
  assert.equal(state.profiles[0].travel.timings, undefined);
  assert.equal(state.profiles[0].travel.nodes.length, 3);
  state = mergeSnapshot(state, captured);
  assert.equal(state.profiles[0].travel.timings, undefined);
  assert.equal(combineSnapshots([captured, cleared]).snapshot.characters[0].travel.timings, undefined);
  assert.equal(combineSnapshots([cleared, captured]).snapshot.characters[0].travel.timings, undefined);
  const later = mergeSnapshot(mergeSnapshot(defaultState(), captured), capture([], now + 60));
  assert.equal(fly(later).personalFlightTiming, undefined);
});

test("native exported timing is captured from a player-selected taxi with stable IDs, bounded and clearable", () => {
  const script = `
local clock, epoch=100, ${now}
local handler, take, activeTaxi=false,nil,false
CreateFrame=function() return {RegisterEvent=function() end,SetScript=function(_,name,fn) if name=='OnEvent' then handler=fn end end} end
hooksecurefunc=function(_,fn) take=fn end
TakeTaxiNode=function() end
GetBuildInfo=function() return '1.60.1','70862' end
GetTime=function() return clock end
GetServerTime=function() return epoch end
time=function() return epoch end
GetTaxiMapID=function() return 1413 end
UnitOnTaxi=function() return activeTaxi end
C_TaxiMap={GetAllTaxiNodes=function() return {
 {slotIndex=1,nodeID=100,state=0,name='Origin'},
 {slotIndex=2,nodeID=200,state=1,name='Destination'}
} end}
dofile('addon/BackstageForever/BackstageForeverComfort.lua')
handler(nil,'PLAYER_LOGIN')
for i=1,6 do
 handler(nil,'TAXIMAP_OPENED')
 take(2)
 activeTaxi=true;BackstageForeverFlightTick()
 clock=clock+100+i;epoch=epoch+100+i
 activeTaxi=false;BackstageForeverFlightTick()
end
local timed=BackstageForeverFlightTimingSnapshot(epoch)
assert(#timed==1 and timed[1].from==100 and timed[1].to==200 and timed[1].build=='1.60.1.70862')
assert(#timed[1].samples==5 and timed[1].samples[1].seconds==102 and timed[1].samples[5].seconds==106)
dofile('addon/BackstageForever/BackstageForeverTravel.lua')
assert(BackstageForeverTravelSnapshot().timings[1].to==200)
assert(BackstageForeverFlightClearTimes()==true)
assert(#BackstageForeverFlightTimingSnapshot(epoch)==0)
assert(BackstageForeverTravelSnapshot().timings==nil)
`;
  const result = spawnSync(process.execPath, [require.resolve("./lua-stdin.cjs")], { input: script, encoding: "utf8", timeout: 20000 });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
});

test("the Travel card explains whether a dated personal range affects its estimate", () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve("../src/renderer/travel-planner.js"), "utf8"), context);
  const { personalTiming } = context.window.TravelPlannerView._format;
  assert.match(personalTiming({ latestAt: now, count: 3, median: 120, min: 115, max: 121, referenceSeconds: 100, used: true }),
    /Your timed flights.*1 min 55 s.*2 min 01 s.*3 runs.*2026-12-01.*reference time.*1 min 40 s/s);
  assert.match(personalTiming({ latestAt: now, count: 1, median: 99, min: 99, max: 99, referenceSeconds: 100, used: false }),
    /1 run.*reference estimate still applies/s);
  assert.equal(personalTiming(null), "");
});
