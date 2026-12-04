"use strict";
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path");
const { quickAnswer, questQuery } = require("../src/core/quick-answers.cjs");

test("Companion explains the same fresh return recap and declines to reconstruct unknown activity", () => {
  const advice = { status: "ok", character: { name: "Aeralyn", level: 16, live: true }, log: { live: true },
    automaticPlan: { catchUp: { turnedIn: [{ title: "The Missing Scout", source: "saved" }], readyCount: 2, nextChanged: true } },
    nextAction: { title: "Head to the camp", detail: "Verified route" } };
  const result = quickAnswer("What changed while I was away?", { advise: () => advice });
  assert.equal(result.topic, "catch-up");
  assert.match(result.text, /Missing Scout.*Last saved/s);
  assert.match(result.text, /2 quests newly ready/);
  assert.match(result.text, /Head to the camp/);
  advice.automaticPlan.catchUp = null;
  assert.match(quickAnswer("What changed while I was away?", { advise: () => advice }).text, /No verified return recap/);
});
const { createCompanionTools } = require("../src/core/companion-tools.cjs");
const { KnowledgeIndex } = require("../src/core/knowledge.cjs");
const { LevelingAdvisor } = require("../src/core/leveling.cjs");
const { planNextAction } = require("../src/core/next-step.cjs");
const { matchingLiveFrame } = require("../src/core/character-freshness.cjs");
const { identityHash, rememberLiveKey } = require("../src/core/live-bridge.cjs");
const root = path.join(__dirname, "..");
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const pack = read("data/forever/pack.json"), insights = read("data/forever-insights/pack.json");
const elixir = Object.values(pack.quests).find((q) => q.title === "That Shadowvale Green Elixir");

function setup(profile) {
  const index = new KnowledgeIndex(pack);
  const tools = createCompanionTools({ profile, shareProfile: true, knowledgeIndex: index, contextOptions: {} });
  const advisor = new LevelingAdvisor({ getState: () => ({ activeProfileId: "A", profiles: [profile] }), knowledge: { bundled: { pack } }, insights });
  return { tools, advise: () => advisor.advise("A") };
}
const hunter = { id: "A", name: "Vael", level: 16, faction: "Horde", className: "Hunter", race: "Orc", location: { mapId: 1413, x: 0.5, y: 0.3 }, quests: [], history: { completedIdsKnown: true, completedIds: [] } };

test("question scaffolding is stripped to the quest title", () => {
  assert.equal(questQuery("how do I do That Shadowvale Green Elixir?"), "shadowvale green elixir");
  assert.equal(questQuery('help with "Raptor Thieves" please'), "Raptor Thieves");
});
test("how do I do <quest> answers with steps, without any AI model", { skip: !elixir && "quest not in pack" }, () => {
  const a = quickAnswer("how do I do That Shadowvale Green Elixir?", setup(hunter));
  assert.equal(a.kind, "quick"); assert.equal(a.topic, "quest"); assert.equal(a.questId, elixir.id);
  assert.match(a.text, /How to do it:/);
  assert.match(a.text, /Bottle/);
});
test("what should I do next uses the Now advice", () => {
  const a = quickAnswer("What should I do next?", setup(hunter));
  assert.equal(a.topic, "next");
  assert.match(a.text, /Level in The Barrens/);
});
test("Companion uses the shared current stop and identifies its receiver and exact map point", () => {
  const advice = { status: "ok", character: { name: "Vael", level: 16, live: true }, log: { live: true,
    ready: [{ id: 1, title: "Closer hand-in", turnIn: { name: "Other Receiver" } }] },
    nextAction: { title: "Hand in Pinned quest", questId: 2, kind: "turnin", detail: "To Sergra Darkthorn at 52.2, 31.0",
      where: { mapId: 1413, mapName: "The Barrens", x: .522, y: .31 }, reason: "Stop 2 of 3 in your nearby quest loop." } };
  const answer = quickAnswer("What should I do next?", { advise: () => advice });
  assert.match(answer.text, /Hand in Pinned quest.*Sergra Darkthorn.*52.2, 31.0.*The Barrens/s);
  assert.match(answer.text, /Stop 2 of 3/);
  assert.doesNotMatch(answer.text, /Closer hand-in|Other Receiver/);
  assert.equal(answer.nextAction.questId, 2);
});
test("the shared action uses live, saved, and switched quest logs with their own destinations", () => {
  const profile = (id, questId) => ({ ...hunter, id, name: id, clientBuild: pack.build,
    source: { kind: "wow-addon", id: `shared-next-${id}`, updatedAt: "2026-11-28T12:00:00.000Z" },
    quests: [{ id: questId, title: pack.quests[questId].title, complete: true, objectives: [] }] });
  const alpha = profile("Alpha", 844), beta = profile("Beta", 4921);
  const guid = "Player-4373-00000073";
  rememberLiveKey(alpha.source.id, guid);
  rememberLiveKey(beta.source.id, "Player-4373-00000074");
  const state = { profiles: [alpha, beta], activeProfileId: alpha.id };
  const live = { enabled: true, signal: "live", frame: { characterHash: identityHash(guid),
    position: { mapId: 1412, x: .36, y: .18 }, questLog: [{ id: 96294, complete: true }] } };
  let status = live;
  const advisor = new LevelingAdvisor({ getState: () => state, knowledge: { bundled: new KnowledgeIndex(pack) }, getLive: p => matchingLiveFrame(p, status) });
  for (const [selected, signal, id, receiver, freshness] of [
    [alpha, live, 96294, "Muln Earthfury", "live"],
    [alpha, { ...live, signal: "stale" }, 844, "Sergra Darkthorn", "saved"],
    [beta, live, 4921, "Mankrik", "saved"],
    [alpha, live, 96294, "Muln Earthfury", "live"],
  ]) {
    state.activeProfileId = selected.id;
    status = signal;
    const advice = advisor.advise();
    const plan = planNextAction(advice);
    assert.equal(plan.nextAction.questId, id);
    assert.equal(plan.nextAction.destination, receiver);
    assert.equal(plan.nextAction.source, freshness);
    const answer = quickAnswer("What should I do next?", { advise: () => ({ ...advice, ...plan }) });
    assert.equal(answer.nextAction, plan.nextAction);
    assert.ok(answer.text.includes(receiver));
    assert.ok(answer.text.includes(plan.nextAction.where.mapName));
  }
});
test("what quest should I do next uses the character's location and labels missing hand-ins", () => {
  const a = quickAnswer("What quest should I do next?", { advise: () => ({ status: "ok",
    character: { name: "Vael", level: 16, live: true, position: { mapId: 1413, x: .52, y: .3 } },
    log: { live: false, ready: [{ id: 9, title: "Ready quest", turnIn: null }] },
    next: { name: "The Barrens", mapId: 1413, min: 10, max: 30 },
  }) });
  assert.match(a.text, /Hand in Ready quest.*Hand-in location not recorded/s);
  assert.match(a.text, /Live position.*Last saved quest log/s);
  assert.doesNotMatch(a.text, /undefined|probably at/i);
});
test("what do I train names the trainer and spells", () => {
  const a = quickAnswer("what can I learn at my trainer", setup(hunter));
  assert.equal(a.topic, "train");
  assert.match(a.text, /Nearest trainer: .+/);
});
test("other questions are left to the AI model (or the no-model message)", () => {
  assert.equal(quickAnswer("tell me a story about orcs", setup(hunter)), null);
  assert.equal(quickAnswer("", setup(hunter)), null);
});
