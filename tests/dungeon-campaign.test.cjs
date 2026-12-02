"use strict";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");
const { defaultState, validateState } = require("../src/core/validation.cjs");
const { applyJourneyAction } = require("../src/core/journeys.cjs");
const { buildDungeonCampaign } = require("../src/core/dungeon-campaign.cjs");
const { buildCompany } = require("../src/core/company.cjs");

const now = Date.parse("2026-12-01T17:00:00.000Z");
const observedAt = "2026-12-01T14:00:00.000Z";
const ids = () => { let n = 0; return () => "plan" + ++n; };
const potion = n => ({ bags: { items: n ? [{ id: 118, n }] : [], seenAt: Date.parse(observedAt) / 1000, complete: true } });
function character(id, extra = {}) {
  return { id, name: id, realm: "Test realm", faction: "Horde", className: "Hunter", level: 22,
    source: { kind: "wow-addon", id: "PRIVATE_SOURCE_" + id, updatedAt: observedAt },
    clientBuild: "1.60.1.70862", goals: [{ id: "g", text: "PRIVATE_GOAL", done: false }], notes: "PRIVATE_NOTES", ...extra };
}
function roster(...profiles) {
  return { ...defaultState(), activeProfileId: profiles[0]?.id || null, profiles };
}
function newRun(state, extra = {}) {
  return applyJourneyAction(state, { type: "plan-dungeon", instanceId: "wc", date: "2026-12-05", profileId: "Hunter",
    role: "damage", ...extra }, { now, id: ids() });
}

test("creates a durable named Company plan, keeps ordinary checks editable and rejects unsafe input", () => {
  const initial = roster(character("Hunter"));
  const planned = newRun(initial, { role: "healer" });
  assert.equal(initial.journeys.length, 0);
  assert.deepEqual(planned.journeys[0].dungeon, { instanceId: "wc", date: "2026-12-05", profileId: "Hunter", role: "healer" });
  assert.match(planned.journeys[0].steps.map(step => step.text).join(" "), /mana/);
  assert.deepEqual(validateState(JSON.parse(JSON.stringify(planned))).journeys, planned.journeys);
  assert.deepEqual(newRun(planned, { role: "healer" }).journeys, planned.journeys);
  for (const extra of [
    { date: "2026-12-32" }, { date: "2026-11-30" }, { date: "2028-01-01" },
    { profileId: "missing" }, { instanceId: "unknown" }, { role: "chief" }, { ready: true },
  ]) assert.throws(() => newRun(planned, extra), /Invalid journey data/);
});

test("cross-roster next steps qualify alt stock and change when the adventurer is selected", () => {
  const start = newRun(roster(character("Priest", { ledger: potion(3), className: "Priest" }),
    character("Hunter", { ledger: potion(0) }), character("Other", { ledger: potion(99), realm: "Other" }),
    character("Stale", { ledger: potion(22), source: { kind: "wow-addon", id: "stale", updatedAt: "2026-11-05T14:00:00.000Z" } })));
  const before = buildDungeonCampaign(start, "Priest", { now }).next;
  assert.equal(before.profileId, "Hunter");
  assert.equal(before.kind, "alt-stock");
  assert.equal(before.switchProfileId, "Hunter");
  assert.match(before.detail, /Priest.*3.*Minor Healing Potion.*verify/i);
  assert.doesNotMatch(JSON.stringify(before), /PRIVATE_|Other|Stale/);
  const after = buildDungeonCampaign({ ...start, activeProfileId: "Hunter" }, "Hunter", { now }).next;
  assert.equal(after.switchProfileId, null);
  assert.equal(after.kind, "alt-stock");
  assert.match(after.evidence, /Last saved/i);
});

test("future dated goals show what comes next while missed runs and unknown eligibility stay separate", () => {
  let state = newRun(roster(character("Hunter", { level: 12 })), { role: "tank", instanceId: "forever-city-of-dalaran" });
  const later = applyJourneyAction(state, { type: "plan-dungeon", instanceId: "wc", date: "2026-12-07", profileId: "Hunter", role: "tank" },
    { now, id: () => require("node:crypto").randomUUID() });
  const p = buildDungeonCampaign(later, "Hunter", { now });
  assert.equal(p.next.name, "City of Dalaran");
  assert.equal(p.next.kind, "check-access");
  assert.match(p.next.detail, /Magus Wordeen Voidglare/);
  assert.match(p.next.detail, /Published level range 28–33/);
  assert.equal(p.upcoming[0].name, "Wailing Caverns");
  assert.equal(buildDungeonCampaign(later, "Hunter", { now: now + 7 * 86400000 }).next, null);
  state.profiles[0].quests = [{ id: 123, title: "Prison Break-In" }];
  const founded = buildDungeonCampaign(state, "Hunter", { now }).next;
  assert.match(founded.detail, /saved quest log contains.*Prison Break-In/i);
  assert.doesNotMatch(founded.detail, /ready to enter/i);
});

test("campaign can hand off to the run character's learned recipe and retires already-checked preparation", () => {
  const cover = items => ({ observedAt, complete: true, items });
  let state = newRun(roster(character("Hunter", { ledger: potion(0), readiness: { workshop: {
    professions: cover([{ skillLineId: 171, professionId: 4, name: "Alchemy", rank: 20, maxRank: 75 }]),
    recipes: cover([{ id: 2330, name: "Minor Healing Potion", skillLineId: 171, outputItemId: 118, outputMin: 1,
      reagentsKnown: true, canSkillUp: true, reagents: [{ itemId: 2447, name: "Peacebloom", required: 1 }] }]),
    materials: { ...cover([{ itemId: 2447, count: 1 }]), scope: "bags-0-4" },
  } } })));
  const candidate = buildDungeonCampaign(state, "Hunter", { now }).next;
  assert.equal(candidate.kind, "prepare-craft");
  assert.deepEqual(candidate.recipe, { recipeId: 2330, skillLineId: 171, crafts: 1 });
  for (const step of state.journeys[0].steps)
    state = applyJourneyAction(state, { type: "set-done", journeyId: state.journeys[0].id, stepId: step.id, done: true });
  const prepared = buildDungeonCampaign(state, "Hunter", { now }).next;
  assert.equal(prepared.kind, "checks-complete");
  assert.equal(prepared.finished, 4);
  assert.doesNotMatch(prepared.detail, /ready to enter/i);
});

test("ordinary Plans includes campaign choices and the renderer escapes labels with accessible controls", () => {
  const state = newRun(roster(character("Hunter", { name: "<Hunter>" })));
  const company = buildCompany(state, { now });
  assert.equal(company.dungeon.next.character, "<Hunter>");
  assert.equal(company.dungeon.choices.some(row => row.id === "forever-city-of-dalaran"), true);
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve("../src/renderer/campaign.js"), "utf8"), context);
  const escapes = value => String(value ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const view = context.window.CampaignView;
  assert.match(view.dungeonOutlook(company.dungeon, { esc: escapes }), /&lt;Hunter&gt;/);
  const form = view.dungeonForm(company.dungeon, { esc: escapes });
  assert.match(form, /<label>Dungeon/);
  assert.match(form, /<label>Character/);
  assert.match(form, /<label>Run date/);
  assert.match(form, /<label>Role/);
});
