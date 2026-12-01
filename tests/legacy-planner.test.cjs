"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { legacyPlan, LEGACY_PERKS, legacyBudget } = require("../src/core/legacy-planner.cjs");

test("the best roster candidate represents each class milestone only once", () => {
  const plan = legacyPlan([
    { id: "a", className: "Hunter", level: 24 },
    { id: "b", className: "Hunter", level: 14 },
    { id: "c", className: "Mage", level: 30 },
  ], { assignments: { "class:Hunter:25": "b" } });
  const hunters = plan.levels.filter(row => row.key === "class:Hunter:25");
  assert.equal(hunters.length, 1);
  assert.equal(hunters[0].candidate.id, "a");
  assert.equal(hunters[0].assigned.id, "b");
  assert.equal(plan.levels.find(row => row.key === "class:Mage:25").reached, true);
  assert.equal(plan.confirmedCount, 0);
});

test("crafting milestones exclude gathering and confirmations count once", () => {
  const p = { id: "a", className: "Mage", level: 15, readiness: { workshop: { professions: { items: [
    { skillLineId: 171, rank: 149 }, { skillLineId: 186, rank: 300 },
  ] } } } };
  const key = "craft:171:150";
  const plan = legacyPlan([p], { confirmed: [key, key, "craft:186:150"] });
  assert.equal(plan.crafts.find(row => row.key === key).remaining, 1);
  assert.ok(plan.crafts.every(row => !row.key.startsWith("craft:186:")));
  assert.equal(plan.confirmedCount, 1);
  assert.equal(legacyPlan([], { confirmed: [key] }).confirmedCount, 1);
  assert.ok(LEGACY_PERKS.some(perk => perk.name === "Field Guide"));
  assert.equal(LEGACY_PERKS.length, 21);
  assert.equal(plan.levels.length + plan.crafts.length + plan.other.reduce((total, group) => total + group.entries.length, 0), 65);
  assert.equal(legacyBudget(26, 12).remaining, 4);
  assert.equal(legacyBudget(7, 2).remaining, 5);
  assert.equal(legacyBudget(null, 4).remaining, null);
});
