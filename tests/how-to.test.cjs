"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const { categories, topics, findTopics } = require("../src/renderer/how-to-content.js");

test("every player destination has an offline guide topic and every handoff is real", () => {
  const window = {};
  runInNewContext(readFileSync(require.resolve("../src/renderer/player-navigation.js"), "utf8"), { window });
  const destinations = window.PlayerNavigation.destinations;
  assert.ok(destinations.includes("how-to"));
  const categoryIds = new Set(categories.map(category => category.id));
  assert.equal(new Set(topics.map(topic => topic.id)).size, topics.length);
  for (const destination of destinations) {
    assert.ok(topics.some(topic => topic.route === destination), `Missing How-To for ${destination}`);
  }
  for (const topic of topics) {
    assert.ok(categoryIds.has(topic.category), topic.id);
    assert.ok(destinations.includes(topic.route), topic.id);
    assert.ok(topic.steps.length >= 2 && topic.steps.every(step => typeof step === "string" && step.length > 20), topic.id);
  }
});

test("players can look up commands, everyday symptoms, and a category", () => {
  assert.equal(findTopics("/reload")[0].id, "first-character");
  assert.equal(findTopics("stuck waiting")[0].id, "repair-game");
  assert.equal(findTopics("how to install Questie")[0].id, "partner-addons");
  assert.equal(findTopics("where is my item")[0].id, "find-item");
  assert.equal(findTopics("how do I hide the adventure box")[0].id, "commands");
  assert.equal(findTopics("cannot see my character")[0].id, "first-character");
  assert.equal(findTopics("AI")[0].id, "providers");
  assert.equal(findTopics("XP")[0].id, "now");
  assert.equal(findTopics("where is the quest giver")[0].id, "quest");
  assert.equal(findTopics("addon disabled")[0].id, "repair-game");
  assert.equal(findTopics("stop sharing")[0].id, "sharing");
  assert.equal(findTopics("F1")[0].id, "using-help");
  assert.deepEqual(findTopics("ZZZ non-existent"), []);
  assert.ok(findTopics("", "groups").every(topic => topic.category === "groups"));
});
