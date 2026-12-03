"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { AutomaticPlan } = require("../src/core/automatic-plan.cjs");
const { ExpeditionStore } = require("../src/core/expedition-persistence.cjs");
const { planNextAction } = require("../src/core/next-step.cjs");

const owner = '["main-account-main","1.60.1.71139"]';
const alt = '["main-account-alt","1.60.1.71139"]';
const point = (mapId = 1413) => ({ mapId, x: .5, y: .5 });
const active = (id, mapId) => ({ id, title: `Quest ${id}`, where: { ...point(mapId), evidence: "game-waypoint" } });
const ready = id => ({ id, title: `Quest ${id}`, turnIn: { ...point(), name: "Receiver", evidence: "verified-turn-in" } });
function journal({ live = true, mapId = 1413, quests = [active(1), active(2)], turnIns = [], liveCompleted = [], completed = [], savedAt = "2026-12-03T01:00:00Z" } = {}) {
  return {
    status: "ok", character: { name: "Player", level: 20, live, position: point(mapId), savedAt },
    log: { active: quests, ready: turnIns, completed: [...completed, ...liveCompleted], liveCompleted, live },
  };
}
function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bf-automatic-plan-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "automatic.json");
  const open = () => new AutomaticPlan(new ExpeditionStore({ file, automatic: true }));
  return { open, file };
}
function update(planner, advice, { id = "main", identity = owner, live = advice.log.live, pinnedQuest = null } = {}) {
  return planner.update(id, identity, advice, planNextAction(advice, { pinnedQuest }), { live, pinnedQuest });
}

test("starts on matched live play, holds through movement, and follows a new zone", t => {
  const planner = fixture(t).open();
  assert.equal(update(planner, journal({ live: false })), null);
  const first = update(planner, journal({ quests: [active(1), active(2), active(3, 1411)] }));
  assert.equal(first.next.questId, 1);
  assert.equal(first.endsAt, null);
  assert.deepEqual(first.stops.map(stop => stop.questId), [1, 2]);
  assert.equal(update(planner, journal({ quests: [active(2), active(1)] })).next.questId, 1);
  assert.equal(update(planner, journal({ mapId: 1411, quests: [active(1), active(3, 1411)] })).next.questId, 3);
  assert.equal(update(planner, journal({ mapId: 1411, quests: [active(1), active(3, 1411)] }), { pinnedQuest: 1 }).next.questId, 1);
});

test("records an unmapped next quest when a live hand-in confirms it", t => {
  const planner = fixture(t).open();
  const quest = { id: 91, title: "An unmapped quest" };
  assert.equal(update(planner, journal({ quests: [quest] })).next.questId, 91);
  const finished = update(planner, journal({ liveCompleted: [91] }));
  assert.equal(finished.progress.questId, 91);
});

test("reconciles a newer saved completion only after the matched live link returns", t => {
  const planner = fixture(t).open();
  assert.equal(update(planner, journal()).next.questId, 1);
  const after = { quests: [active(2)], completed: [1], savedAt: "2026-12-03T01:05:00Z" };
  assert.equal(update(planner, journal({ ...after, live: false })).progress, null);
  const recovered = update(planner, journal(after));
  assert.equal(recovered.progress.source, "saved");
  assert.equal(recovered.progress.questId, 1);
  assert.equal(recovered.next.questId, 2);
});

test("a quest that is active again outranks historical completion and repeated receipts", t => {
  const planner = fixture(t).open();
  update(planner, journal({ quests: [active(1)] }));
  const first = update(planner, journal({ quests: [], liveCompleted: [1] }));
  const repeated = update(planner, journal({ quests: [active(1)], liveCompleted: [1] }));
  assert.equal(repeated.next.questId, 1);
  assert.equal(repeated.stops[0].questId, 1);
  assert.deepEqual(repeated.completed, first.completed);
});

test("records live out-of-order completion once and keeps the pinned quest", t => {
  const planner = fixture(t).open();
  update(planner, journal({ quests: [active(1)], turnIns: [ready(2)] }), { pinnedQuest: 1 });
  const changed = journal({ quests: [active(1)], liveCompleted: [2] });
  const after = update(planner, changed, { pinnedQuest: 1 });
  assert.equal(after.next.questId, 1);
  assert.equal(after.progress.questId, 2);
  assert.equal(after.progress.source, "live");
  assert.deepEqual(update(planner, changed, { pinnedQuest: 1 }).completed.map(stop => stop.questId), [2]);
});

test("saved fallback holds progress, pause survives restart, and another character gets its own plan", t => {
  const { open, file } = fixture(t);
  const original = open();
  assert.equal(update(original, journal()).next.questId, 1);
  const fallback = update(original, journal({ live: false, quests: [active(1)], completed: [2] }));
  assert.equal(fallback.status, "saved");
  assert.equal(fallback.next.source, "saved");
  assert.deepEqual(fallback.completed, []);
  assert.equal(update(original, journal({ quests: [active(3)] }), { id: "alt", identity: alt }).next.questId, 3);
  assert.equal(original.pause("main", owner, true), true);
  assert.doesNotMatch(fs.readFileSync(file, "utf8"), /"where"|"x"|"y"/);
  const reopened = open();
  assert.equal(update(reopened, journal()).status, "held");
  assert.equal(update(reopened, journal({ quests: [active(3)] }), { id: "alt", identity: alt }).next.questId, 3);
  assert.equal(reopened.pause("main", owner, false), true);
  assert.equal(update(reopened, journal()).next.questId, 1);
});

test("a paused character keeps its preference when the rest of the roster plays", t => {
  const { open } = fixture(t);
  const planner = open();
  update(planner, journal());
  assert.equal(planner.pause("main", owner, true), true);
  for (let i = 1; i < 100; i++) {
    update(planner, journal(), { id: `alt-${i}`, identity: JSON.stringify([`account-alt-${i}`, "1.60.1.71139"]) });
  }
  assert.equal(update(open(), journal()).status, "held");
});
