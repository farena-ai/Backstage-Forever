"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { recommendSteps } = require("../src/core/next-step.cjs");
const { quickAnswer, isNextQuestion } = require("../src/core/quick-answers.cjs");
const { startExpedition, updateExpedition, repairStop, shortenExpedition, resumeExpedition } = require("../src/core/live-expedition.cjs");

const started = Date.parse("2026-12-01T00:00:00Z");
const point = (mapId, x = .5) => ({ mapId, mapName: mapId === 1413 ? "The Barrens" : "Durotar", x, y: .3 });
const active = (id, mapId = 1413) => ({ id, title: `Quest ${id}`, where: { ...point(mapId, .53), evidence: "recorded-objective" } });
const ready = id => ({ id, title: `Quest ${id}`, turnIn: { ...point(1413, .54), name: "Receiver", evidence: "verified-turn-in" } });
const journal = ({ mapId = 1413, live = true, active: a = [active(1), active(2)], ready: r = [], completed = [], liveCompleted = [], save = started - 1000 } = {}) => ({
  status: "ok",
  character: { name: "Player", level: 20, position: point(mapId), live, savedAt: new Date(save).toISOString() },
  log: { active: a, ready: r, completed, liveCompleted, live, known: true },
});
const update = (session, advice, options = {}) => updateExpedition(session, advice, recommendSteps(advice), { now: started + 500, ...options });

test("group routes change the live next stop without displacing personal pins",()=>{
  const advice=journal();
  const session=startExpedition(advice,{minutes:30},started);
  const first=update(session,advice).next.questId;
  const groupQuest=first===1?2:1;
  assert.equal(update(session,advice,{groupQuest}).next.choice,"group");
  assert.equal(update(session,advice,{groupQuest,pinnedQuest:first}).next.questId,first);
  assert.notEqual(update(session,advice).next.choice,"group");
});

test("wrap-up prefers one nearby live hand-in and never steals a pin or extends the deadline", () => {
  const initial = journal({ active: [active(1, 1411)] });
  const session = startExpedition(initial, { minutes: 30 }, started);
  assert.equal(update(session, initial).next.questId, 1);
  assert.equal(shortenExpedition(session, started + 500), true);
  const expiry = session.endsAt;
  assert.equal(shortenExpedition(session, started + 1000), false);
  const changed = journal({ active: [active(1, 1411)], ready: [ready(2), ready(3)] });
  const last = update(session, changed);
  assert.equal(last.next.kind, "turnin");
  assert.equal(last.stops.length, 1);
  assert.equal(last.wrapUp, true);
  assert.equal(last.next.choice, "wrap-up");
  assert.equal(update(session, changed, { pinnedQuest: 1 }).next.questId, 1);
  assert.equal(session.endsAt, expiry);
});

test("a short finish parks the full expedition without losing confirmed progress", () => {
  const initial = journal({ active: [active(1)], ready: [ready(2)] });
  const session = startExpedition(initial, { minutes: 30 }, started);
  const originalDeadline = session.endsAt;
  assert.equal(update(session, initial, { pinnedQuest: 1 }).next.questId, 1);
  assert.equal(shortenExpedition(session, started + 500), true);
  const changed = journal({ active: [active(1)], liveCompleted: [2] });
  const parked = update(session, changed, { now: session.endsAt + 1, pinnedQuest: 1 });
  assert.equal(parked.status, "parked");
  assert.equal(parked.canResume, true);
  assert.equal(parked.progress.questId, 2);
  assert.equal(resumeExpedition(session, session.endsAt + 1), true);
  assert.equal(session.endsAt, originalDeadline);
  const resumed = update(session, changed, { now: started + 360000, pinnedQuest: 1 });
  assert.equal(resumed.next.questId, 1);
  assert.equal(resumed.canResume, false);
});

test("an explicitly accepted hand-in takes one detour before resuming the pinned quest", () => {
  const initial = journal({ active: [active(1)], ready: [ready(2)] });
  const session = startExpedition(initial, { minutes: 30 }, started);
  const options = { pinnedQuest: 1 };
  assert.equal(update(session, initial, options).next.questId, 1);
  session.detourQuest = 2;
  assert.equal(update(session, initial, options).next.choice, "accepted-detour");
  assert.equal(update(session, initial, options).next.questId, 2);
  const completed = update(session, journal({ active: [active(1)], liveCompleted: [2] }), options);
  assert.equal(completed.next.questId, 1);
  assert.equal(completed.progress.questId, 2);
  assert.equal(session.detourQuest, null);
});

test("a live objective advances to its exact hand-in and then to the next quest", () => {
  const initial = journal();
  const session = startExpedition(initial, { minutes: 30, repairs: false }, started);
  assert.equal(update(session, initial).next.key, "quest:1");
  const turn = update(session, journal({ active: [active(2)], ready: [ready(1)] }));
  assert.equal(turn.next.key, "hand-in:1");
  assert.equal(turn.next.destination, "Receiver");
  assert.deepEqual(turn.completed.map(stop => stop.key), ["quest:1"]);
  const next = update(session, journal({ active: [active(2)], liveCompleted: [1] }));
  assert.equal(next.next.key, "quest:2");
  assert.equal(next.progress.questId, 1);
  assert.equal(next.progress.source, "live");
  assert.equal(next.next.choice, "same-zone");
  assert.deepEqual(next.completed.map(stop => stop.key), ["quest:1", "hand-in:1"]);
  assert.equal(isNextQuestion("What is my next stop?"), true);
  assert.equal(isNextQuestion("What’s my next expedition stop?"), true);
  assert.equal(isNextQuestion("What's the next expedition stop?"), true);
  const reply = quickAnswer("What is my next stop?", { advise: () => ({ ...initial, nextAction: next.next }) });
  assert.match(reply.text, /Quest 2/);
  assert.match(reply.text, /expedition/i);
  assert.equal(isNextQuestion("Why did my expedition change?"), true);
  const explained = quickAnswer("Why did my expedition change?", { advise: () => ({ ...initial, nextAction: next.next, expedition: next }) });
  assert.match(explained.text, /Turn-in confirmed.*Quest 1.*Live turn-in.*Quest 2.*zone used for your route/s);
});

test("a saved turn-in explains a replan, and staying on course or pinning has its own reason", () => {
  const initial = journal({ live: false, active: [active(2)], ready: [ready(1)] });
  const session = startExpedition(initial, { minutes: 30 }, started);
  assert.equal(update(session, initial).next.key, "hand-in:1");
  const updated = journal({ live: false, active: [active(2)], completed: [1], save: started + 100 });
  assert.equal(update(session, updated).progress.source, "saved");
  assert.equal(update(session, updated).next.choice, "same-zone");
  assert.equal(update(session, updated, { pinnedQuest: 2 }).next.choice, "pinned");
});

test("a confirmed later stop explains progress without abandoning the pinned stop", () => {
  const initial = journal({ active: [active(1)], ready: [ready(2)] });
  const session = startExpedition(initial, { minutes: 30 }, started);
  const before = update(session, initial, { pinnedQuest: 1 });
  assert.equal(before.next.questId, 1);
  assert.equal(before.stops[1].questId, 2);
  const after = update(session, journal({ active: [active(1)], liveCompleted: [2] }), { pinnedQuest: 1 });
  assert.equal(after.next.questId, 1);
  assert.equal(after.progress.questId, 2);
  assert.equal(after.progress.source, "live");
  assert.deepEqual(after.completed.map(step => step.questId), [2]);
});

test("saved fallback and missing quests cannot award completion, and a live zone change reranks", () => {
  const initial = journal({ active: [active(1), active(2, 1411)] });
  const session = startExpedition(initial, { minutes: 15 }, started);
  assert.equal(update(session, initial).next.questId, 1);
  const fallback = update(session, journal({ live: false, active: [active(2, 1411)], completed: [1] }));
  assert.deepEqual(fallback.completed, []);
  assert.equal(fallback.next.source, "saved");
  const moved = update(session, journal({ mapId: 1411, active: [active(1), active(2, 1411)] }));
  assert.equal(moved.next.questId, 2);
  assert.deepEqual(moved.completed, []);
  const confirmed = update(session, journal({ mapId: 1411, active: [active(2, 1411)], liveCompleted: [1] }));
  assert.deepEqual(confirmed.completed.map(stop => stop.key), ["quest:1"]);
  assert.equal(update(session, initial, { now: started + 900000 }).status, "expired");
});

test("a confirmed turn-in cannot return as a different stop from an older save", () => {
  const initial = journal({ active: [active(1), active(2)] });
  const session = startExpedition(initial, { minutes: 15 }, started);
  assert.equal(update(session, initial).next.key, "quest:1");
  assert.equal(update(session, journal({ active: [active(2)], liveCompleted: [1] })).next.key, "quest:2");
  const fallback = update(session, journal({ live: false, active: [], ready: [ready(1)] }));
  assert.equal(fallback.next, null);
});

test("disconnect does not replay a save already superseded by live quest evidence", () => {
  const initial = journal();
  const session = startExpedition(initial, { minutes: 15 }, started);
  assert.equal(update(session, initial).next.key, "quest:1");
  const save = started + 1000;
  assert.deepEqual(update(session, journal({ save })).completed, []);
  const fallback = update(session, journal({ live: false, save, ready: [ready(1)], active: [active(2)] }));
  assert.deepEqual(fallback.completed, []);
  const freshSave = update(session, journal({ live: false, save: save + 1000, ready: [ready(1)], active: [active(2)] }));
  assert.deepEqual(freshSave.completed.map(stop => stop.key), ["quest:1"]);
});

test("repair visits use a same-map historical nonhostile record and explicit confirmation", () => {
  const initial = journal({ active: [] });
  const profile = { source: { kind: "wow-addon" }, faction: "Horde", clientBuild: "1.60.1.10" };
  const pack = { builds: ["1.60.1.10"], vendors: [
    { id: 1, name: "Hostile smith", repairs: true, lastSeen: "2026-11-09", positions: [point(1413)], observedReactionsByFaction: { Horde: [2] } },
    { id: 2, name: "Local smith", repairs: true, lastSeen: "2026-11-09", positions: [point(1413, .55)], observedReactionsByFaction: { Horde: [5] } },
  ] };
  const repair = repairStop(pack, profile, initial.character.position);
  assert.equal(repair.destination, "Local smith");
  assert.match(repair.detail, /2026-11-09/);
  assert.equal(repairStop(pack, { ...profile, faction: "Alliance" }, initial.character.position), null);
  const session = startExpedition(initial, { minutes: 30, repairs: true }, started);
  assert.equal(update(session, initial, { repair }).next.key, repair.key);
  assert.equal(update(session, initial, { repair }).completed.length, 0);
  const marked = update(session, initial, { repair, confirm: repair.key });
  assert.equal(marked.next, null);
  assert.equal(marked.completed.length, 1);
});

test("main planner follows confirmed group order and withholds a lone premature hand-in",()=>{
  const source=fs.readFileSync(require.resolve("../src/main.cjs"),"utf8");
  for (const wait of [false,true]){
    const advice=journal({active:[],ready:wait?[ready(2)]:[ready(1),ready(2)]});
    advice.log.inLog=advice.log.ready.length;
    const frame={questLog:advice.log.ready.map(({id})=>({id,complete:true}))};
    const session=startExpedition(advice,{minutes:15});
    const host={
      stepOptions:()=>({}),currentLoop:()=>null,loopOwner:()=>"fixture",
      ...require("../src/core/expedition-outline.cjs"),...require("../src/core/live-detour.cjs"),
      leveling:{profile:()=>({})},liveBridge:{status:()=>({frame})},
      partyCooperation:{read:()=>({route:true,questId:2,ownReady:true,active:Number(wait)})},
      expeditions:Object.assign(new Map([["Alpha",{owner:"fixture",session}]]),{checkpoint(){}}),
      planNextAction:require("../src/core/next-step.cjs").planNextAction,updateExpedition
    };
    vm.runInNewContext(source.slice(source.indexOf("  function planExpedition("),source.indexOf("  function suggestedStep(")),host);
    const result=host.adviceWithNextAction("Alpha",advice);
    if(wait)assert.equal(result.nextAction,null);
    else assert.equal(result.nextAction.choice,"group");
  }
});

test("the shared planner retires a confirmed trainer stop even when the advisor still recommends it", () => {
  const advice = journal({ active: [] });
  const session = startExpedition(advice, { minutes: 15 });
  const training = { key: "training:12", kind: "training", title: "Visit the trainer", where: point(1413) };
  const source = fs.readFileSync(require.resolve("../src/main.cjs"), "utf8");
  const host = {
    stepOptions: () => ({}), currentLoop: () => null, loopOwner: () => "fixture",
    ...require("../src/core/expedition-outline.cjs"),
    expeditions: Object.assign(new Map([["Alpha", { owner: "fixture", session }]]), { checkpoint() {} }),
    leveling:{profile:()=>({})},partyCooperation:{read:()=>null},
    planNextAction: () => ({ recommendations: [training], nextAction: training }), updateExpedition, structuredClone,
  };
  vm.runInNewContext(source.slice(source.indexOf("  function planExpedition("), source.indexOf("  function suggestedStep(")), host);
  assert.equal(host.adviceWithNextAction("Alpha", advice).nextAction.key, training.key);
  const completed = host.adviceWithNextAction("Alpha", advice, training.key);
  assert.equal(completed.expedition.status, "complete");
  assert.equal(completed.nextAction, null);
  assert.equal(completed.recommendations.length, 0);
});

test("an explicit unmapped pin stays visible even when the expedition has no mapped stop", () => {
  const advice = journal({ active: [] });
  const session = startExpedition(advice, { minutes: 15 });
  const pin = { key: "quest:4", kind: "objective", questId: 4, where: null };
  const source = fs.readFileSync(require.resolve("../src/main.cjs"), "utf8");
  const host = { stepOptions: () => ({ pinnedQuest: 4 }), currentLoop: () => null, loopOwner: () => "fixture",
    ...require("../src/core/expedition-outline.cjs"),
    expeditions: Object.assign(new Map([["Alpha", { owner: "fixture", session }]]), { checkpoint() {} }),
    planNextAction: () => ({ recommendations: [pin], nextAction: pin }), updateExpedition };
  vm.runInNewContext(source.slice(source.indexOf("  function planExpedition("), source.indexOf("  function suggestedStep(")), host);
  const result = host.adviceWithNextAction("Alpha", advice);
  assert.equal(result.expedition.status, "pinned");
  assert.equal(result.expedition.next, null);
  assert.equal(result.nextAction, pin);
});
