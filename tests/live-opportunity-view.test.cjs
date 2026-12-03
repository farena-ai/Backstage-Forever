"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const profileId = "active";
const frame = { position: { mapId: 1413 }, questLog: [{ id: 844, complete: true }] };
const context = { profileId, live: { signal: "live", liveProfileId: profileId, frame, questPreview: { count: 1, ready: 1 } } };
const receipt = { profileId, opportunity: { id: "one", kind: "turnin", title: "Ready < to go",
  reason: "You’re near the receiver.", step: { questId: 844, where: { mapId: 1413, x: .5, y: .5 } } } };

function load(window = {}, document = {}) {
  vm.runInNewContext(fs.readFileSync(require.resolve("../src/renderer/live-opportunity.js"), "utf8"), { window, document, CustomEvent });
  return window.LiveOpportunityView;
}

test("live opportunities are scoped to the observed character and current quest", () => {
  const { select } = load();
  assert.equal(select(receipt, context), receipt.opportunity);
  assert.equal(select(receipt, { ...context, pending: true }), null);
  assert.equal(select(receipt, { ...context, discovery: true }), null);
  assert.equal(select(receipt, { ...context, allowed: false }), null);
  assert.equal(select(receipt, { ...context, profileId: "alt" }), null);
  assert.equal(select(receipt, { ...context, live: { ...context.live, liveProfileId: "alt" } }), null);
  assert.equal(select(receipt, { ...context, live: { ...context.live, signal: "stale" } }), null);
  assert.equal(select(receipt, { ...context, live: { ...context.live, questPreview: null } }), null,
    "retire the cue while the latest quest pages are incomplete even if old rows still show ready");
  for (const drift of [{ combat: true }, { dead: true }, { turnedIn: [844] }, { position: { mapId: 1412 } },
    { questLog: [{ id: 844, complete: false }] }]) {
    assert.equal(select(receipt, { ...context, live: { ...context.live, frame: { ...frame, ...drift } } }), null);
  }
});

test("each surface can show an escaped reason and the same explicit map action", () => {
  const { markup } = load();
  assert.match(markup(receipt.opportunity), /Live opportunity.*Ready &lt; to go.*You’re near the receiver.*Show on map.*Not now/s);
  assert.doesNotMatch(markup(receipt.opportunity), /Take this stop/);
  assert.match(markup({ ...receipt.opportunity, canAdd: true }), /data-opportunity-action="add">Take this stop/);
  const unknown = { ...receipt.opportunity, step: { ...receipt.opportunity.step, where: null } };
  assert.doesNotMatch(markup(unknown), /data-opportunity-map/);
  const invalid = { ...unknown, step: { where: { mapId: 1413, x: 4, y: 0 } } };
  assert.doesNotMatch(markup(invalid), /data-opportunity-map/);
});

test("a map action must still match the shown opportunity after the advisor read", () => {
  const { matchingMapOpportunity } = load();
  assert.equal(matchingMapOpportunity(receipt.opportunity, receipt, context), receipt.opportunity);
  const moved = { ...receipt, opportunity: { ...receipt.opportunity,
    step: { ...receipt.opportunity.step, where: { ...receipt.opportunity.step.where, x: .7 } } } };
  assert.equal(matchingMapOpportunity(receipt.opportunity, moved, context), null);
  const replacedReceiver = { ...receipt, opportunity: { ...receipt.opportunity, step: { ...receipt.opportunity.step, npcId: 14 } } };
  assert.equal(matchingMapOpportunity(receipt.opportunity, replacedReceiver, context), null);
  assert.equal(matchingMapOpportunity(receipt.opportunity, receipt, { ...context, pending: true }), null);
});

test("taking a stop sends the shared ID and refreshes the route only when accepted", async () => {
  const updates = [], actions = [];
  const window = {
    backstage: { adventureOpportunity: async (...args) => { actions.push(args); return true; } },
    dispatchEvent: event => updates.push(event.detail),
  };
  const buttons = { add: {}, dismiss: {}, map: {} };
  for (const button of Object.values(buttons)) button.isConnected = true;
  const host = { contains: () => false, querySelector: selector =>
    selector.includes('"add"') ? buttons.add : selector.includes('"dismiss"') ? buttons.dismiss : buttons.map };
  const { paint } = load(window, { activeElement: {}, querySelector: () => null });
  const offered = { ...receipt, opportunity: { ...receipt.opportunity, canAdd: true } };
  paint(host, offered, { context: () => context });
  await buttons.add.onclick();
  assert.deepEqual(actions, [["one", "add"]]);
  assert.equal(updates.length, 1);
  assert.equal(updates[0].added, true);
  assert.equal(updates[0].profileId, profileId);
  assert.equal(host.hidden, true);
});
