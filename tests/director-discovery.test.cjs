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

function render(quests, { character = {}, details = () => ({ status: "missing" }), destination = () => null, project = model => model } = {}) {
  const p = { ...profile, ...character, quests };
  const model = buildDirector(p, buildGuidance(p, { now, knowledge: { details, destination, followUps: () => [] } }));
  const context = { window: {}, document: { addEventListener() {} } };
  vm.createContext(context);
  for (const file of ["interaction", "command-center", "director"]) {
    vm.runInContext(fs.readFileSync(require.resolve(`../src/renderer/${file}.js`), "utf8"), context);
  }
  Object.assign(context, context.window);
  context.Director.init({
    root: { addEventListener() {} }, active: () => true, profileId: () => p.id,
    esc: v => String(v ?? "").replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;"),
    options: () => ({ minutes: 30, focus: "balanced" }),
  });
  return context.Director.panel(project(model));
}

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
