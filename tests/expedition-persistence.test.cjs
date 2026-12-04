"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { startExpedition, updateExpedition, shortenExpedition, resumeExpedition } = require("../src/core/live-expedition.cjs");
const { recommendSteps } = require("../src/core/next-step.cjs");

const started = Date.parse("2026-12-01T00:00:00Z");
const owner = '["player-Realm","1.60.1.1234"]';
const point = { mapId: 1413, mapName: "The Barrens", x: .5, y: .3 };
const quest = (id, where = point) => ({ id, title: `Quest ${id}`, where: { ...where, evidence: "recorded-objective" } });
const journal = ({ save = started - 1000, live = true, position = point, active = [quest(1), quest(2)], ready = [], completed = [], liveCompleted = [] } = {}) => ({
  status: "ok", character: { live, position, savedAt: new Date(save).toISOString() },
  log: { live, active, ready, completed, liveCompleted },
});
const advance = (session, advice, options = {}) => updateExpedition(session, advice, recommendSteps(advice, options), { now: started + 500, ...options });

function fixture(t) {
  const { ExpeditionStore } = require("../src/core/expedition-persistence.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bf-expedition-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "expeditions.json");
  const open = (options = {}) => new ExpeditionStore({ file, now: () => started + 500, ...options });
  return { file, open };
}

test("an unfinished route and a pin resume for the same character using only current stop geometry", t => {
  const { file, open } = fixture(t);
  const first = open();
  const initial = journal();
  const session = startExpedition(initial, { minutes: 15 }, started);
  first.set("alpha", { owner, session });
  const pinned = advance(session, initial, { pinnedQuest: 2 });
  assert.equal(pinned.next.questId, 2);
  first.checkpoint("alpha");

  const disk = fs.readFileSync(file, "utf8");
  assert.doesNotMatch(disk, /"where"|"mapId"|"liveMap"|"source":"live"/);
  assert.equal(JSON.parse(disk).entries[0][1].session.lastLiveMapId, 1413);
  const reopened = open();
  assert.equal(reopened.get("beta"), undefined);
  const recovered = reopened.get("alpha");
  assert.equal(recovered.restored, true);
  assert.equal(recovered.session.endsAt, started + 15 * 60_000);
  const savedNow = journal({ live: false, active: [quest(1), quest(2, { ...point, x: .75 })] });
  const resumed = advance(recovered.session, savedNow, { pinnedQuest: 2 });
  assert.equal(resumed.next.choice, "pinned");
  assert.equal(resumed.next.questId, 2);
  assert.equal(resumed.next.source, "saved");
  assert.equal(resumed.next.where.x, .75);
});

test("a reusable route keeps the accepted order through restart and qualifies the current character again", t => {
  const { outlineChoices } = require("../src/core/expedition-outline.cjs");
  const { file, open } = fixture(t);
  const initial = journal({ active: [quest(1), quest(2), quest(3)] });
  const session = startExpedition(initial, { minutes: 30 }, started);
  session.outline = [3, 2, 1];
  const replan = (value, advice) => updateExpedition(value, advice,
    outlineChoices(value.outline, advice, recommendSteps(advice)).stops, { now: started + 500 });
  assert.deepEqual(replan(session, initial).stops.map(x => x.questId), [3, 2, 1]);
  open().set("alpha", { owner, session });
  assert.match(fs.readFileSync(file, "utf8"), /"outline":\[3,2,1\]/);
  const restored = open().get("alpha").session;
  assert.deepEqual(restored.outline, [3, 2, 1]);
  const changed = journal({ active: [quest(1), quest(2, { ...point, x: .75 })], completed: [3] });
  const resumed = replan(restored, changed);
  assert.deepEqual(resumed.stops.map(x => x.questId), [2, 1]);
  assert.equal(resumed.next.where.x, .75);
});

test("immediate live resume keeps an unpinned stop on the same map and replans after zoning", t => {
  const { open } = fixture(t);
  const first = open(), initial = journal();
  const session = startExpedition(initial, { minutes: 15 }, started);
  assert.equal(advance(session, initial).next.questId, 1);
  first.set("alpha", { owner, session });

  const reordered = journal({ active: [quest(2), quest(1, { ...point, x: .7 })] });
  assert.equal(recommendSteps(reordered)[0].questId, 2);
  const sameMap = advance(open().get("alpha").session, reordered);
  assert.equal(sameMap.next.questId, 1);
  assert.equal(sameMap.next.where.x, .7);
  assert.equal(sameMap.next.source, "live");

  const changedMap = { ...point, mapId: 1411 };
  const moved = advance(open().get("alpha").session, journal({ position: changedMap, active: [quest(1), quest(2, changedMap)] }));
  assert.equal(moved.next.questId, 2);
  assert.equal(moved.next.where.mapId, 1411);
});

test("a parked full expedition survives a restart until its original deadline", t => {
  const { open } = fixture(t);
  const initial = journal();
  const session = startExpedition(initial, { minutes: 15 }, started);
  assert.equal(advance(session, initial).next.questId, 1);
  shortenExpedition(session, started + 500);
  open().set("alpha", { owner, session });
  const afterWrap = started + 6 * 60_000;
  const recovered = open({ now: () => afterWrap }).get("alpha").session;
  assert.equal(advance(recovered, initial, { now: afterWrap }).status, "parked");
  assert.equal(resumeExpedition(recovered, afterWrap), true);
  assert.equal(advance(recovered, initial, { now: afterWrap }).next.questId, 1);
  assert.equal(open({ now: () => started + 15 * 60_000 }).get("alpha"), undefined);
});

test("a confirmed live turn-in is remembered and an older save cannot revive it", t => {
  const { open } = fixture(t);
  const first = open(), initial = journal();
  const session = startExpedition(initial, { minutes: 15 }, started);
  first.set("alpha", { owner, session });
  assert.equal(advance(session, initial).next.questId, 1);
  const live = advance(session, journal({ active: [quest(2)], liveCompleted: [1] }));
  assert.equal(live.progress.source, "live");
  first.checkpoint("alpha");

  const resumed = advance(open().get("alpha").session, journal({ live: false }));
  assert.equal(resumed.next.questId, 2);
  assert.equal(resumed.next.source, "saved");
  assert.deepEqual(resumed.progress, live.progress);
  assert.deepEqual(resumed.completed.map(stop => stop.key), ["quest:1"]);
  assert.equal(resumed.completed[0].where, undefined);
});

test("resume accepts a genuinely newer saved turn-in but never replays a save already seen while live", t => {
  const { open } = fixture(t);
  const first = open(), initial = journal();
  const session = startExpedition(initial, { minutes: 15 }, started);
  first.set("alpha", { owner, session });
  assert.equal(advance(session, initial).next.questId, 1);
  advance(session, journal({ save: started + 1000 }));
  first.checkpoint("alpha");

  const recovered = open().get("alpha").session;
  const stale = advance(recovered, journal({ save: started + 1000, live: false, completed: [1] }));
  assert.equal(stale.progress, null);
  assert.deepEqual(stale.completed, []);
  const fresh = advance(recovered, journal({ save: started + 2000, live: false, active: [quest(2)], completed: [1] }));
  assert.equal(fresh.next.questId, 2);
  assert.equal(fresh.progress.source, "saved");
});

test("ended, expired and replaced characters cannot regain a checkpoint", t => {
  const { open } = fixture(t);
  const store = open();
  const add = (id, minutes) => store.set(id, { owner, session: startExpedition(journal(), { minutes }, started) });
  add("ended", 60);
  add("expired", 15);
  add("different-owner", 60);
  add("removed", 60);
  add("kept", 60);
  store.delete("ended");
  const reopened = open({ now: () => started + 15 * 60_000 });
  reopened.retain(new Map([["different-owner", '["new-owner","1.60.1.1234"]'], ["kept", owner]]));
  const keys = ["ended", "expired", "different-owner", "removed"];
  for (const key of keys) assert.equal(open().get(key), undefined);
  assert.ok(reopened.get("kept"));
  reopened.clear();
  assert.equal(open().get("kept"), undefined);
});

test("a malformed checkpoint is ignored without losing another character's checkpoint", t => {
  const { file, open } = fixture(t);
  fs.writeFileSync(file, "{broken");
  const store = open();
  assert.equal(store.get("alpha"), undefined);
  const add = (id) => store.set(id, { owner, session: startExpedition(journal(), { minutes: 15 }, started) });
  add("bad");
  add("good");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  data.entries[0][1].session.endsAt = started + 3 * 60 * 60_000;
  data.entries[1][1].session.lastLiveMapId = "1413";
  fs.writeFileSync(file, JSON.stringify(data));
  const reopened = open();
  assert.equal(reopened.get("bad"), undefined);
  assert.equal(reopened.get("good").restored, true);
  assert.equal(reopened.get("good").session.liveMap, null);
});

test("a required retirement retries after an atomic write failure", t => {
  const { open } = fixture(t);
  open().set("alpha", { owner, session: startExpedition(journal(), { minutes: 15 }, started) });
  let retry = false;
  const store = open({ write: (file, body) => {
    if (!retry) throw new Error("Fixture denied the write");
    fs.writeFileSync(file, body);
  } });
  assert.throws(() => store.clear(), /expedition/i);
  assert.ok(store.get("alpha"));
  retry = true;
  store.clear();
  assert.equal(open().get("alpha"), undefined);
});
