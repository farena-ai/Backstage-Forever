"use strict";
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("node:fs"), vm = require("node:vm");
const { buildDirector } = require("../src/core/director.cjs");
const { buildGuidance } = require("../src/core/guidance.cjs");

const now = Date.parse("2026-12-01T12:00:00Z");
const profile = {
  id: "profile", level: 14, faction: "Horde", clientBuild: "1.15.8.64000",
  source: { kind: "wow-addon", id: "test-source", updatedAt: new Date(now).toISOString() },
  location: { mapId: 1, x: 0.3, y: 0.5 },
};
const quest = (id, extra = {}) => ({
  id, title: `Quest ${id}`, complete: false,
  objectives: [{ text: "Defeat the Hidden Captain", done: false }], ...extra,
});

function renderer() {
  const stored = new Map();
  const context = {
    window: {},
    document: { addEventListener() {} },
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
      removeItem: key => stored.delete(key),
    },
  };
  vm.createContext(context);
  for (const file of ["interaction", "command-center", "director", "adventure-coach"]) {
    vm.runInContext(fs.readFileSync(require.resolve(`../src/renderer/${file}.js`), "utf8"), context);
  }
  Object.assign(context, context.window);
  return context;
}

const escape = v => String(v ?? "").replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");

function render(quests, { character = {}, details = () => ({ status: "missing" }), destination = () => null, project = model => model, discoveryEnabled = false } = {}) {
  const p = { ...profile, ...character, quests };
  const model = buildDirector(p, buildGuidance(p, { now, knowledge: { details, destination, followUps: () => [] } }));
  const context = renderer();
  context.Director.init({
    root: { addEventListener() {} }, active: () => true, profileId: () => p.id,
    esc: escape,
    options: () => ({ minutes: 30, focus: "balanced" }), discoveryEnabled: () => discoveryEnabled,
  });
  return context.Director.panel(project(model));
}

test("Adventure Discovery is off for legacy preferences and persists independently for each character", () => {
  const { CommandCenter, localStorage } = renderer();
  localStorage.setItem("bf-guidance-v1:profile", '{"minutes":60,"focus":"nearby"}');
  assert.equal(CommandCenter.discoveryEnabled("profile"), false);
  CommandCenter.setDiscovery("profile", true);
  assert.equal(CommandCenter.discoveryEnabled("profile"), true);
  assert.equal(CommandCenter.discoveryEnabled("alt"), false);
  assert.equal(CommandCenter.options("profile").minutes, 60);
  CommandCenter.save("profile", { minutes: 15, focus: "turn-ins" });
  assert.equal(CommandCenter.discoveryEnabled("profile"), true);
  assert.deepEqual(Object.keys(CommandCenter.options("profile")), ["minutes", "focus"]);
  CommandCenter.setDiscovery("profile", false);
  assert.equal(CommandCenter.discoveryEnabled("profile"), false);
  CommandCenter.setDiscovery("profile", true);
  CommandCenter.remove("profile");
  assert.equal(CommandCenter.discoveryEnabled("profile"), false);
});

test("Opted-in Adventure quest plan sends the player to graded hints without printing spoilers", () => {
  const { CommandCenter } = renderer();
  const plan = {
    status: "ready", counts: { shown: 1, observed: 1, ready: 0 },
    steps: [{
      questId: 1, title: "Quest 1", reason: "Find the Hidden Captain",
      objectives: quest(1).objectives, destination: { mapId: 1, x: 0.45, y: 0.35, text: "Hidden Captain" },
    }],
    followUps: [{ questId: 2, title: "Crown of the Hidden King" }],
  };
  const ordinary = CommandCenter.steps(plan, profile.id, escape);
  assert.match(ordinary, /Hidden Captain.*45\.0, 35\.0.*Crown of the Hidden King.*Explain my plan/);
  assert.match(ordinary, /<input type="checkbox" id="adventure-discovery-mode"[^>]*>/);
  assert.doesNotMatch(ordinary, /id="adventure-discovery-mode"[^>]*checked/);
  CommandCenter.setDiscovery(profile.id, true);
  const discovery = CommandCenter.steps(plan, profile.id, escape);
  assert.match(discovery, /id="adventure-discovery-mode"[^>]*checked/);
  assert.match(discovery, /data-coach-director[^>]*>Review quest hints/);
  assert.doesNotMatch(discovery, /Hidden Captain|45\.0, 35\.0|Hidden King|Explain my plan|data-quest-open/);
  assert.match(CommandCenter.steps(plan, "alt", escape), /Hidden Captain/);
});

test("Opted-in Adventure coach masks quest objective text while still offering a next action", async () => {
  const { AdventureCoach, CommandCenter } = renderer();
  const primary = { kind: "quest", title: "Quest 1", reason: "Find the Hidden Captain", detail: "Defeat the Hidden Captain" };
  AdventureCoach.init({
    root: { addEventListener() {}, querySelector() { return null; } },
    active: () => true, profile: () => profile, esc: escape,
    discoveryEnabled: () => CommandCenter.discoveryEnabled(profile.id),
    api: { adventureCoach: async () => ({ recommendation: primary, alternatives: [
      { kind: "quest", title: "Quest 2", reason: "Meet the Hidden King" },
      { kind: "bags", title: "Make space", reason: "Sell grey items" },
    ] }) },
  });
  AdventureCoach.sync();
  await Promise.resolve();
  assert.match(AdventureCoach.render(), /Hidden Captain.*Hidden King/);
  CommandCenter.setDiscovery(profile.id, true);
  const html = AdventureCoach.render();
  assert.match(html, /Quest 1.*Review quest choices.*Quest 2.*Sell grey items/);
  assert.doesNotMatch(html, /Hidden Captain|Hidden King/);
});

test("Discovery reveals the hint, bearing and game destination at separately opened levels", () => {
  const html = render([quest(1, { destination: { mapId: 1, x: 0.45, y: 0.35, text: "Hidden Captain" } })]);
  assert.match(html, /<summary[^>]*>Discovery Mode<\/summary>\s*<p>([^<]*)<\/p>/);
  const hint = html.match(/>Discovery Mode<\/summary>\s*<p>([^<]*)<\/p>/)[1];
  assert.match(hint, /one unfinished objective/i);
  assert.doesNotMatch(hint, /Captain|45\.0|35\.0/);
  assert.match(html, /<details><summary[^>]*>Reveal direction<\/summary>\s*<p>[^<]*northeast[^<]*<\/p>/);
  assert.match(html, /<details><summary[^>]*>Reveal saved target<\/summary>\s*<p>[^<]*Hidden Captain[^<]*45\.0%[^<]*35\.0%/);
});

test("Discovery describes cross-map and approximate evidence without a verified route", () => {
  const html = render([quest(1)], {
    destination: () => ({ mapId: 2, x: 0.45, y: 0.35, evidence: "observed-objective-gain" }),
    details: () => ({ status: "match", provenance: { build: "1.15.8.64000", attribution: "Qualified fixture" } }),
  });
  assert.doesNotMatch(html, /Reveal direction|Reveal saved target/);
  assert.match(html, /Reveal approximate location/);
  assert.match(html, /Observed objective progress location/);
});

test("Discovery never turns mention-only geometry or missing coordinates into a target", () => {
  const html = render([quest(1), quest(2)], {
    destination: (_p, id) => id === 1 ? { mapId: 1, x: 0.45, y: 0.35, evidence: "mentioned-in-objective", name: "Hidden Captain" } : null,
  });
  assert.doesNotMatch(html, /Reveal direction|Reveal saved target|Reveal approximate location|Hidden Captain|45\.0%/);
  assert.match(html, /location clue only; no destination confirmed/);
  assert.match(html, /Destination unknown/);
});

test("A changed target closes a prior exact reveal without closing the quest hint", () => {
  const before = render([quest(1, { destination: { mapId: 1, x: 0.45, y: 0.35, text: "Old target" } })]);
  const after = render([quest(1, { destination: { mapId: 1, x: 0.45, y: 0.35, text: "New target" } })]);
  const revealKey = (html, text) => html.match(new RegExp(`<summary data-interaction-key="([^"]+)">${text}</summary>`))[1];
  assert.equal(revealKey(before, "Discovery Mode"), revealKey(after, "Discovery Mode"));
  assert.notEqual(revealKey(before, "Reveal saved target"), revealKey(after, "Reveal saved target"));
  assert.notEqual(revealKey(before, "Reveal direction"), revealKey(after, "Reveal direction"));
});

test("What-if compares two saved choices and qualifies unknown requirements", () => {
  const html = render([
    quest(1, { complete: true, destination: { mapId: 2, x: 0.5, y: 0.5 } }),
    quest(2, { destination: { mapId: 1, x: 0.4, y: 0.5 } }),
    quest(3),
  ], {
    details: (_p, id) => id === 2 ? {
      status: "match", record: { minLevel: 12, sides: ["Horde"] },
      prerequisites: [{ kind: "needs", quests: [{ title: "Done lead", done: true }, { title: "Unknown lead" }] }],
    } : { status: "conflict", record: { minLevel: 99 } },
  });
  const comparison = html.match(/>What-if planning<\/summary>([\s\S]*?)<\/details>/)[1];
  assert.match(comparison, /Quest 1[\s\S]*Ready to turn in[\s\S]*different map/);
  assert.match(comparison, /Quest 2[\s\S]*unfinished objective[\s\S]*same saved map/);
  assert.match(comparison, /minimum level 12/i);
  assert.match(comparison, /Horde/);
  assert.match(comparison, /Done lead[\s\S]*completed[\s\S]*Unknown lead[\s\S]*unknown/i);
  assert.match(comparison, /unknown/i);
  assert.doesNotMatch(comparison, /Quest 3|minimum level 99|flight path|minutes|chance of/i);
});

test("What-if reports an unavailable comparison when only one choice is saved", () => {
  const html = render([quest(1)]);
  assert.match(html, /What-if planning/);
  assert.match(html, /Two saved quest choices are needed/);
});

test("Discovery asks before revealing named prerequisites in a comparison", () => {
  const html = render([quest(1), quest(2)], {
    discoveryEnabled: true,
    details: (_p, id) => id === 2 ? {
      status: "match", prerequisites: [{ kind: "needs", quests: [{ title: "Secret origin quest" }] }],
    } : { status: "missing" },
  });
  assert.match(html, /<details><summary[^>]*>Reveal prerequisites<\/summary><ul><li>Reported prerequisite Secret origin quest/);
});

test("Live phase and position are labelled separately from saved target evidence", () => {
  const html = render([quest(1, { complete: true, destination: { mapId: 1, x: 0.45, y: 0.35 } }), quest(2)], {
    project(model) {
      model.liveQuestLog = true;
      model.character.locationLive = true;
      model.session.available = false;
      for (const choice of model.choices) choice.questPhaseLive = true;
      return model;
    },
  });
  assert.match(html, /Ready to turn in according to your live quest log/);
  assert.match(html, /unfinished objectives in your live quest log/);
  assert.match(html, /saved target lies northeast of your current position/);
  assert.match(html, /same map as your current position/);
  assert.match(html, /Saved game destination/);
  assert.match(html, /Tracking becomes available when these choices match your last save/);
  assert.doesNotMatch(html, /Ready to turn in according to your saved log|Both choices are in your saved log/);
});

test("An empty qualified live quest log has its own empty presentation", () => {
  const html = render([], { project: model => ({ ...model, liveQuestLog: true }) });
  assert.match(html, /No matching live quest choices/);
  assert.doesNotMatch(html, /Quest choices come from your saved quest log/);
});
