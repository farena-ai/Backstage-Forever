"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm"),
  path = require("node:path");
const { defaultState } = require("../src/core/validation.cjs");
const seed = () => ({
  ...defaultState(),
  activeProfileId: "p",
  profiles: [
    {
      id: "p",
      name: "Synthetic",
      realm: "Realm",
      className: "Mage",
      level: 12,
      notes: "PRIVATE_NOTES",
      goals: [],
      source: {
        kind: "wow-addon",
        id: "PRIVATE_SOURCE_ID",
        updatedAt: "2026-11-11T12:00:00.000Z",
      },
      clientBuild: "1.60.1.70862",
      quests: [],
      readiness: { bags: { free: 1, total: 16 } },
    },
  ],
});
function setup(travelReference) {
  assert.ok(
    fs.existsSync(path.join(__dirname, "../src/core/adventure-coach-ipc.cjs")),
    "Read-only coach endpoint missing",
  );
  let state = seed();
  const handlers = {};
  require("../src/core/adventure-coach-ipc.cjs").registerAdventureCoachHandlers(
    { handle: (n, f) => (handlers[n] = f), getState: () => state, travelReference },
  );
  return { handlers, state };
}
test("coach comparison receives the reviewed travel pack from main rather than the renderer", () => {
  const f = setup(require("../data/forever-travel/pack.json"));
  const p = f.state.profiles[0];
  p.faction = "Horde";
  p.location = { zone: "Orgrimmar", mapId: 1454 };
  p.quests = [{ id: 10, title: "Visit Thunder Bluff", complete: true, objectives: [], destination: { mapId: 1456, x: 0.4, y: 0.5 } }];
  p.readiness.workshop = { professions: { observedAt: p.source.updatedAt, complete: true, items: [{ skillLineId: 171, professionId: 4, name: "Alchemy", rank: 75, maxRank: 75 }] } };
  const { comparison } = f.handlers.adventureCoach("p", {});
  assert.equal(comparison.quest.route.destination, "Thunder Bluff");
  assert.throws(() => f.handlers.adventureCoach("p", { travelReference: {} }));
});
test("strict coach endpoint rejects forged inputs and requires current main-owned saved profile", () => {
  const f = setup(),
    read = f.handlers.adventureCoach;
  for (const args of [
    [],
    ["p"],
    ["p", undefined],
    ["p", null],
    ["p", []],
    ["p", {}, "extra"],
    ["p", { mode: "raid" }],
    ["p", { profile: f.state.profiles[0] }],
    ["p", { source: "FORGED" }],
    ["wrong", {}],
    [null, {}],
  ])
    assert.throws(() => read(...args));
  const before = structuredClone(f.state),
    out = read("p", {});
  assert.equal(out.recommendation.kind, "bags");
  assert.doesNotMatch(JSON.stringify(out), /PRIVATE_/);
  assert.deepEqual(f.state, before);
  f.state.profiles[0].readiness.bags.free = 4;
  assert.equal(read("p", {}).recommendation, null);
  f.state.activeProfileId = null;
  assert.throws(() => read("p", {}));
});
test("preload exposes exact read-only endpoint and forwards extras for rejection", async () => {
  let api, request;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../src/preload.cjs"), "utf8"),
    {
      require: () => ({
        contextBridge: { exposeInMainWorld: (_n, a) => (api = a) },
        ipcRenderer: {
          invoke: (...args) => {
            request = args;
            return Promise.resolve();
          },
        },
      }),
    },
  );
  assert.equal(typeof api.adventureCoach, "function");
  await api.adventureCoach("p", {}, "extra");
  assert.deepEqual(Array.from(request), [
    "backstage:adventureCoach",
    "p",
    {},
    "extra",
  ]);
});
