"use strict";
const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs");
const at = "2026-11-11T12:00:00.000Z",
  col = (items) => ({ observedAt: at, complete: true, items });
function profile() {
  return {
    id: "p",
    name: "Synthetic",
    realm: "Synthetic",
    className: "Mage",
    level: 12,
    notes: "PRIVATE_NOTES",
    goals: [],
    source: { kind: "wow-addon", id: "PRIVATE_SOURCE_ID", updatedAt: at },
    clientBuild: "1.60.1.70862",
    location: { zone: "Forest", mapId: 1413 },
    quests: [
      {
        id: 42,
        title: "Distant work",
        complete: false,
        objectives: [{ text: "Find things", done: false }],
      },
    ],
    readiness: {
      bags: { free: 1, total: 16 },
      workshop: {
        professions: col([
          {
            skillLineId: 171,
            professionId: 4,
            name: "Alchemy",
            rank: 75,
            maxRank: 75,
          },
        ]),
        recipes: col([
          {
            id: 100,
            skillLineId: 171,
            name: "Potion",
            canSkillUp: true,
            reagentsKnown: true,
            reagents: [{ itemId: 200, required: 2 }],
          },
        ]),
        materials: { ...col([{ itemId: 200, count: 3 }]), scope: "bags-0-4" },
      },
    },
  };
}
function build(p, o, dependencies) {
  assert.ok(
    fs.existsSync(
      require
        .resolve("../src/core/validation.cjs")
        .replace("validation.cjs", "adventure-coach.cjs"),
    ),
    "Coach policy is not implemented",
  );
  return require("../src/core/adventure-coach.cjs").buildAdventureCoach(p, o, dependencies);
}

test("what-if can compare saved quest work against a dated craft even outside the three ranked cards", () => {
  const p = profile();
  p.quests = [42, 43, 44].map(id => ({
    id, title: `Quest ${id}`, complete: true, objectives: [],
    destination: { mapId: 1413, x: 0.4, y: 0.5 },
  }));
  const { comparison, alternatives } = build(p, { mode: "questing" });
  assert.ok(alternatives.every(row => row.kind !== "craft-ready"));
  assert.deepEqual(comparison.quest, { title: "Quest 42", phase: "turn-in", mapRelation: "same-map", route: null });
  assert.equal(comparison.profession.title, "Try Potion");
  assert.match(comparison.profession.reason, /complete|cover one learned/i);
  assert.match(comparison.profession.reason, /Check training before expecting rank progress/);
  assert.match(comparison.profession.detail, /not guaranteed/);
  assert.equal(comparison.profession.observedAt, at);
  delete p.quests[0].destination;
  p.quests = p.quests.slice(0, 1);
  delete p.readiness.workshop.materials;
  const comparisonWithoutCounts = build(p).comparison;
  assert.equal(comparisonWithoutCounts.quest.mapRelation, "unknown");
  assert.equal(comparisonWithoutCounts.profession.title, "Check Alchemy training");
  assert.match(comparisonWithoutCounts.profession.detail, /not established/);
  delete p.readiness.workshop;
  assert.equal(build(p).comparison, null);
});

test("what-if only surfaces existing directed travel options for a saved game destination", () => {
  const p = profile();
  const travelReference = require("../data/forever-travel/pack.json");
  p.faction = "Horde";
  p.location = { zone: "Orgrimmar", mapId: 1454 };
  p.quests[0].destination = { mapId: 1456, x: 0.4, y: 0.5, text: "Quest target" };
  const getQuest = () => build(p, {}, { travelReference }).comparison.quest;
  assert.equal(getQuest().mapRelation, "other-map");
  assert.deepEqual(getQuest().route, {
    origin: "Orgrimmar", destination: "Thunder Bluff", options: ["Check the flight master", "Documented road itinerary"],
  });
  assert.doesNotMatch(JSON.stringify(getQuest()), /seconds|yards|Quest target|PRIVATE_/);
  p.clientBuild = "1.61.0.71800";
  assert.deepEqual(getQuest().route?.options, ["Documented road itinerary"]);
  p.faction = "Alliance";
  assert.equal(getQuest().route, null);
  p.faction = "Horde";
  p.location = { zone: "Thunder Bluff", mapId: 1456 };
  p.quests[0].destination.mapId = 1454;
  assert.deepEqual(getQuest().route, {
    origin: "Thunder Bluff",
    destination: "Orgrimmar",
    options: ["Documented road itinerary"],
  });
  p.quests[0].destination.mapId = 1458;
  assert.equal(getQuest().route, null, "an undocumented road to Undercity is not inferred");
  delete p.quests[0].destination;
  const knowledge = { details: () => null, followUps: () => [], destination: () => ({ mapId: 1454, x: 0.4, y: 0.5 }) };
  const approximate = build(p, {}, { travelReference, knowledge }).comparison.quest;
  assert.equal(approximate.mapRelation, "unknown");
  assert.equal(approximate.route, null);
});

test("the Coach comparison keeps saved travel details out of Discovery Mode", async () => {
  const vm = require("node:vm");
  const p = profile();
  p.faction = "Horde";
  p.location = { zone: "Orgrimmar", mapId: 1454 };
  p.quests[0].destination = { mapId: 1456, x: 0.4, y: 0.5 };
  const travelReference = require("../data/forever-travel/pack.json");
  let discovery = false;
  const context = vm.createContext({
    window: {}, InteractionGuard: { create: () => ({ defer: () => false }) },
    CommandCenter: { savedTime: value => value },
  });
  vm.runInContext(fs.readFileSync(require.resolve("../src/renderer/adventure-coach.js"), "utf8"), context);
  const coach = context.window.AdventureCoach;
  coach.init({
    root: { addEventListener() {}, querySelector: () => null }, active: () => true,
    esc: value => String(value ?? ""), profile: () => p, discoveryEnabled: () => discovery,
    api: { adventureCoach: async () => build(p, {}, { travelReference }) },
  });
  coach.sync();
  await new Promise(resolve => setImmediate(resolve));
  const html = coach.render();
  assert.match(html, /What if I quest or work on a profession/);
  assert.match(html, /Reviewed travel from Orgrimmar to Thunder Bluff/);
  assert.match(html, /Check the flight master/);
  assert.match(html, /Confirm access and the remaining leg/);
  assert.match(html, /2026-11-11T12:00:00\.000Z/);
  discovery = true;
  assert.match(coach.render(), /Saved quest log has unfinished objectives/i);
  assert.doesNotMatch(coach.render(), /Orgrimmar|Thunder Bluff|Check the flight master|different map|Find things/i);
});
test("coach ranks bag pressure, bounds/detaches public opportunities", () => {
  const p = profile(),
    before = structuredClone(p),
    b = build(p, { mode: "adventure" });
  assert.equal(b.recommendation.kind, "bags");
  assert.ok(b.alternatives.length <= 2);
  assert.doesNotMatch(JSON.stringify(b), /PRIVATE_/);
  b.recommendation.title = "changed";
  assert.deepEqual(p, before);
});
test("modes favor ready/local quests then useful crafts before distant work", () => {
  const p = profile();
  p.readiness.bags.free = 5;
  assert.equal(build(p).recommendation.kind, "craft-ready");
  assert.equal(build(p, { mode: "questing" }).recommendation.kind, "quest");
  p.quests[0].complete = true;
  assert.equal(build(p).recommendation.kind, "quest");
  assert.equal(
    build(p, { mode: "professions" }).recommendation.kind,
    "craft-ready",
  );
  p.quests[0].complete = false;
  p.quests[0].zone = "Forest";
  assert.equal(build(p).recommendation.kind, "quest");
});
test("unknown, partial, stale or ambiguous materials and canSkillUp never become craft ready", () => {
  for (const change of [
    (w) => delete w.materials,
    (w) => (w.materials.complete = false),
    (w) => (w.materials.observedAt = "2026-11-10T12:00:00.000Z"),
    (w) => (w.recipes.items[0].canSkillUp = false),
    (w) => delete w.recipes.items[0].canSkillUp,
    (w) => (w.recipes.items[0].reagentsKnown = false),
    (w) => (w.materials.items = []),
    (w) =>
      (w.recipes.items[0].reagents = Array.from({ length: 11 }, (_, i) => ({
        itemId: i + 1,
        required: 1,
      }))),
  ]) {
    const p = profile();
    p.readiness.bags.free = 5;
    change(p.readiness.workshop);
    const b = build(p, { mode: "professions" });
    assert.ok(
      [b.recommendation, ...b.alternatives].every(
        (x) => x?.kind !== "craft-ready",
      ),
    );
  }
});
test("rank cap is qualified and signatures change only for relevant progress", () => {
  const p = profile();
  p.readiness.bags.free = 5;
  let b = build(p, { mode: "professions" });
  assert.match(b.recommendation.detail, /not guaranteed/);
  const sig = b.recommendation.signature;
  p.source.updatedAt = "2026-11-11T13:00:00.000Z";
  p.progress = { current: 500, max: 1000 };
  assert.equal(build(p, { mode: "professions" }).recommendation.signature, sig);
  p.readiness.workshop.materials.items[0].count++;
  assert.notEqual(
    build(p, { mode: "professions" }).recommendation.signature,
    sig,
  );
  delete p.readiness.workshop.recipes;
  assert.equal(
    build(p, { mode: "professions" }).recommendation.kind,
    "profession-cap",
  );
  assert.match(
    build(p, { mode: "professions" }).recommendation.detail,
    /available/,
  );
});
test("invalid options rejected and absent saved source is unavailable", () => {
  for (const o of [
    { mode: "raid" },
    { mode: "adventure", command: "x" },
    [],
    null,
  ])
    assert.throws(() => build(profile(), o));
  const p = profile();
  delete p.source;
  assert.equal(build(p).status, "unavailable");
});
module.exports = { profile };

test("each visible craft carries its own observed-cap qualification in every mode", () => {
  const fixture = require("./fixtures/adventure-coach-cap.cjs");
  for (const mode of fixture.modes) {
    for (const options of [{}, { rank: 74 }, { mixed: true }]) {
      const p = fixture.profile(options), b = build(p, { mode });
      const visible = [b.recommendation, ...b.alternatives];
      assert.deepEqual(visible.map((row) => row.id), ["craft-ready:100", "craft-ready:101", "craft-ready:102"]);
      for (const row of visible) {
        const capped = options.rank !== 74 && !(options.mixed && row.recipeId === 101);
        if (capped) assert.match(row.reason, /Check training before expecting rank progress\./, `${mode}: ${row.id}`);
        else assert.doesNotMatch(row.reason + row.detail, /Check training before expecting rank progress/);
        assert.match(row.detail, /not guaranteed/);
      }
    }
  }
});

test("newer profession rank cannot imply old recipe skill-up capability is current", () => {
  const p = profile();
  p.readiness.bags.free = 5;
  p.source.updatedAt = "2026-11-11T13:00:00.000Z";
  p.readiness.workshop.professions.observedAt = p.source.updatedAt;
  assert.ok(
    [
      build(p, { mode: "professions" }).recommendation,
      ...build(p, { mode: "professions" }).alternatives,
    ].every((x) => x?.kind !== "craft-ready"),
  );
});

test("valid learned recipes in partial catalogs remain eligible only with complete fresh carried materials", () => {
  const p = profile();
  p.readiness.bags.free = 5;
  p.readiness.workshop.recipes.complete = false;
  assert.equal(
    build(p, { mode: "professions" }).recommendation.kind,
    "craft-ready",
  );
  p.readiness.workshop.recipes.items = [];
  assert.ok(
    [
      build(p, { mode: "professions" }).recommendation,
      ...build(p, { mode: "professions" }).alternatives,
    ].every((x) => x?.kind !== "craft-ready"),
  );
});

test("blank local objective prose requires a valid current-game marker; ready turn-ins remain first", () => {
  for (const prose of ["", "   ", " \u00a0 "]) {
    const p = profile();
    p.readiness.bags.free = 5;
    const q = p.quests[0];
    q.zone = "Forest";
    q.objectives = [{ text: prose, done: false }];
    assert.equal(
      build(p).recommendation.kind,
      "craft-ready",
      "Blank prose cannot establish local work",
    );
    q.destination = { mapId: 1413, x: 0.2, y: 0.3 };
    assert.equal(
      build(p).recommendation.kind,
      "quest",
      "Valid current marker remains actionable",
    );
    delete q.destination;
    q.complete = true;
    assert.equal(
      build(p).recommendation.kind,
      "quest",
      "Ready turn-in remains first",
    );
  }
  const p = profile();
  p.readiness.bags.free = 5;
  p.quests[0].zone = "Forest";
  p.quests[0].objectives = [{ text: "Find the scout", done: false }];
  assert.equal(build(p).recommendation.kind, "quest");
});

test("coach ranks the full bounded quest pool before choosing three opportunities", () => {
  for (const count of [4, 25]) {
    for (const evidence of ["prose", "marker", "turn-in", "remote-prose"]) {
      const p = profile();
      p.readiness.bags.free = 5;
      p.readiness.workshop.recipes.complete = false;
      p.quests = Array.from({ length: count }, (_, i) => ({
        id: i + 1,
        title: `Blank local ${i + 1}`,
        level: 12,
        zone: "Forest",
        complete: false,
        objectives: [{ text: "   ", done: false }],
      }));
      const q = p.quests.at(-1);
      q.title = "Known local task";
      if (evidence.includes("prose")) q.objectives[0].text = "Find the scout";
      if (evidence === "remote-prose") q.zone = "Desert";
      if (evidence === "marker")
        q.destination = { mapId: 1413, x: 0.2, y: 0.3 };
      if (evidence === "turn-in") q.complete = true;
      const b = build(p);
      if (evidence === "remote-prose") {
        assert.equal(b.recommendation.kind, "craft-ready");
        assert.equal(
          b.alternatives[0].id,
          `quest:${count}`,
          "Unknown fallbacks cannot hide established distant work",
        );
      } else {
        assert.equal(
          b.recommendation.id,
          `quest:${count}`,
          `${evidence} at slot ${count}`,
        );
        assert.equal(b.alternatives[0].kind, "craft-ready");
      }
      assert.equal(b.alternatives.length, 2);
      if (q.destination)
        assert.deepEqual(b.recommendation.questStep.destination, q.destination);
    }
  }
});

test("coach keeps deterministic Questing order and bounded ready/local and unknown pools", () => {
  const p = profile();
  p.readiness.bags.free = 5;
  const ids = (b) => [b.recommendation, ...b.alternatives].map((v) => v.id);
  p.quests = Array.from({ length: 8 }, (_, i) => ({
    id: 8 - i,
    title: `Task ${8 - i}`,
    level: 12,
    zone: "Forest",
    complete: i < 4,
    objectives: [{ text: "Find the scout", done: false }],
  }));
  assert.deepEqual(ids(build(p)), ["quest:5", "quest:6", "quest:7"]);
  p.quests.forEach((q) => (q.complete = false));
  assert.deepEqual(ids(build(p)), ["quest:1", "quest:2", "quest:3"]);
  p.quests.forEach(
    (q) => (q.objectives[0].text = q.id === 8 ? "Find the scout" : "   "),
  );
  const expected = require("../src/core/guidance.cjs")
    .buildGuidance(p)
    .candidates.slice(0, 3)
    .map((s) => `quest:${s.questId}`);
  assert.deepEqual(ids(build(p, { mode: "questing" })), expected);
  p.quests.reverse();
  assert.deepEqual(ids(build(p, { mode: "questing" })), expected);
  p.quests.forEach((q) => (q.objectives[0].text = "   "));
  delete p.readiness.workshop;
  assert.deepEqual(ids(build(p)), ["quest:1", "quest:2", "quest:3"]);
  p.quests = Array.from({ length: 26 }, (_, i) => ({
    id: i + 1,
    title: `Task ${i + 1}`,
    complete: true,
    objectives: [],
  }));
  assert.equal(
    build(p).recommendation,
    null,
    "Oversize desktop quest snapshots remain invalid",
  );
});

test("desktop profession follow-through precedes unknown log fallback and never has a quest command",()=>{const p=profile();p.readiness.bags.free=5;p.readiness.workshop.professions.items[0].rank=20;p.readiness.workshop.materials.items[0].count=1;p.quests[0].objectives=[];const m=build(p,{mode:'professions'});assert.equal(m.recommendation.kind,'materials-needed');assert.equal(m.recommendation.questStep,undefined);assert.equal(build(p).recommendation.kind,'materials-needed');});

test('actual Adventure renderer gives every emitted opportunity a sigil and safe fallback',async()=>{
 const vm=require('node:vm'),fs=require('node:fs');
 for(const kind of ['bags','quest','craft-ready','profession-cap','materials-needed','future-kind']) {
  const c={window:{},localStorage:{getItem:()=>null},InteractionGuard:{create:()=>({defer:()=>false})},CommandCenter:{savedTime:v=>v}};vm.createContext(c);vm.runInContext(fs.readFileSync(require.resolve('../src/renderer/adventure-coach.js'),'utf8'),c);
  c.window.AdventureCoach.init({root:{addEventListener(){},querySelector:()=>null},active:()=>true,esc:v=>String(v??''),profile:()=>({id:'a',source:{kind:'wow-addon'},clientBuild:'1.60.1.70862'}),api:{adventureCoach:async()=>({recommendation:{kind,title:'Supplies',reason:'Observed facts',detail:'Check materials',evidence:'Saved observations'}})}});
  c.window.AdventureCoach.sync();await new Promise(r=>setImmediate(r));const html=c.window.AdventureCoach.render();assert.doesNotMatch(html,/undefined|null/);assert.match(html,/<img class="coach-crest" src="art\/(steps|pins)\/[a-z-]+\.png"/);assert.equal((html.match(/data-coach-action/g)||[]).length,1,'one primary action');if(['materials-needed','craft-ready','profession-cap'].includes(kind))assert.match(html,/data-coach-action data-nav="preparation">Open Professions/);if(kind==='bags'){assert.doesNotMatch(html,/data-nav="preparation"/,'bag advice never sends the player to Professions');assert.match(html,/data-nav="world-map">Find a vendor/);assert.match(html,/data-nav="commands"/);}if(kind==='quest')assert.match(html,/data-coach-director/);
 }
});
