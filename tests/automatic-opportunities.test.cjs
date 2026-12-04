"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { buildAutomaticOpportunities } = require("../src/core/automatic-opportunities.cjs");
const { rememberLiveKey, identityHash } = require("../src/core/live-bridge.cjs");

const owner = "automatic-errands-owner", guid = "Player-1798-ABC3";
rememberLiveKey(owner, guid);
const where = (x, mapId = 1454) => ({ mapId, x, y: .5, mapName: "Orgrimmar" });
const turnIn = (id, x) => ({ key: `hand-in:${id}`, kind: "turnin", questId: id, title: `Hand in Quest ${id}`,
  source: "live", evidence: "verified-turn-in", where: where(x), destination: "Quest receiver" });

function fixture() {
  const profile = { id: "current", source: { kind: "wow-addon", id: owner } };
  const anchor = turnIn(300, .56), extra = turnIn(301, .53);
  const provider = { key: "supply:1058", kind: "supply", title: "Check a reagent vendor", source: "reference",
    evidence: "reference", where: where(.545), detail: "A historical vendor listing. Confirm stock in WoW." };
  const detour = { key: "1454|1454|hand-in:300|hand-in:301,supply:1058|local|", original: anchor,
    status: "opportunity", stops: [extra, provider, anchor], added: [extra, provider], comparison: { kind: "same-map" } };
  const position = where(.5), log = [{ id: 300, complete: true }, { id: 301, complete: true }];
  const advice = { status: "ok", profileId: profile.id, nextAction: anchor, recommendations: [anchor, extra],
    character: { live: true, position }, log: { live: true, inLog: log.length, active: [], ready: [{ id: 300 }, { id: 301 }] } };
  const liveStatus = { signal: "live", enabled: true,
    frame: { ageMs: 200, characterHash: identityHash(guid), position, questLog: log } };
  return { advice, context: { profile, liveStatus, detour } };
}

test("surfaces one extra payoff around the original stop and chooses the closest confirmed hand-in for a short session", () => {
  const { advice, context } = fixture();
  const snapshot = structuredClone(advice);
  const { trip, shortFinish } = buildAutomaticOpportunities(advice, context);
  assert.equal(trip.anchor.key, "hand-in:300");
  assert.equal(trip.step.key, "hand-in:301");
  assert.equal(trip.detourKey, context.detour.key);
  assert.equal(shortFinish.step.key, "hand-in:301");
  assert.match(shortFinish.detail, /walking time is unknown/i);
  assert.deepEqual(advice, snapshot);
});

test("reuses a qualified supply or training lead with its original evidence and stable dismissal key", () => {
  const { advice, context } = fixture();
  context.detour.added.reverse();
  const first = buildAutomaticOpportunities(advice, context).trip;
  assert.equal(first.step.key, "supply:1058");
  assert.match(first.detail, /historical vendor listing/i);
  assert.match(first.detail, /confirm stock in wow/i);
  assert.equal(buildAutomaticOpportunities(advice, { ...context, dismissed: [first.key] }).trip, null);
  assert.ok(buildAutomaticOpportunities(advice, { ...context, dismissed: [first.key] }).shortFinish);
  const trainer = { ...first.step, key: "train:488", kind: "training", title: "Check class training",
    detail: "Check which skills you already know.", evidence: "verified-trainer" };
  context.detour.added = [trainer];
  assert.match(buildAutomaticOpportunities(advice, context).trip.detail, /which skills you already know/i);
  assert.equal(buildAutomaticOpportunities({ ...advice, expedition: { wrapUp: true } }, context).trip, null);
});

test("leaves a pinned stop in place and rejects an alternate computed for a prior route", () => {
  const { advice, context } = fixture();
  advice.automaticPlan = { status: "pinned" };
  assert.ok(buildAutomaticOpportunities(advice, context).trip);
  const changedTarget = { ...advice.nextAction, where: where(.8) };
  assert.equal(buildAutomaticOpportunities({ ...advice, nextAction: changedTarget }, context).trip, null);
  assert.equal(buildAutomaticOpportunities({ ...advice, nextAction: turnIn(900, .89) }, context).trip, null);
});

test("rejects stale, partial, mismatched and unsafe observations", () => {
  for (const change of [
    (a, c) => { c.liveStatus.signal = "stale"; },
    (a, c) => { c.liveStatus.frame.ageMs = 20_000; },
    (a, c) => { c.liveStatus.frame.combat = true; },
    (a, c) => { c.liveStatus.frame.afk = true; },
    (a, c) => { c.liveStatus.frame.dead = true; },
    (a, c) => { c.liveStatus.frame.characterHash += 1; },
    (a, c) => { c.liveStatus.frame.questLog.pop(); },
    (a, c) => { c.liveStatus.frame.position = where(.8); },
    (a) => { a.profileId = "another character"; },
    (a) => { a.automaticPlan = { status: "held" }; },
    (a) => { a.log.live = false; },
  ]) {
    const { advice, context } = fixture();
    change(advice, context);
    assert.deepEqual(buildAutomaticOpportunities(advice, context), { trip: null, shortFinish: null, preparation: null }, String(change));
  }
});

test("surfaces the first remaining preparation action for the current character’s dated run without replacing a stop", () => {
  const { advice, context } = fixture();
  const run = { profileId: "current", daysRemaining: 0, name: "The Deadmines", title: "Make room for loot",
    detail: "Four free slots in your last save.", kind: "bag-space", page: "ledger", evidence: "Last saved bag summary" };
  context.dungeon = { next: { ...run, profileId: "alt" }, upcoming: [run] };
  const options = buildAutomaticOpportunities(advice, context);
  assert.deepEqual(options.preparation, { name: run.name, title: run.title, detail: run.detail, page: "ledger", evidence: run.evidence });
  assert.equal(options.trip.anchor.key, advice.nextAction.key);
  context.dungeon.upcoming = [{ ...run, daysRemaining: 8 }];
  assert.equal(buildAutomaticOpportunities(advice, context).preparation, null);
  context.dungeon.upcoming = [{ ...run, kind: "checks-complete" }];
  assert.equal(buildAutomaticOpportunities(advice, context).preparation, null);
});

test("only offers a short finish in the current map with a still-ready, verified receiver", () => {
  const { advice, context } = fixture();
  advice.nextAction.where = where(.54, 1456);
  advice.recommendations[1].evidence = "likely-quest-giver";
  assert.equal(buildAutomaticOpportunities(advice, context).shortFinish, null);
  advice.recommendations[1].evidence = "game-waypoint";
  assert.equal(buildAutomaticOpportunities(advice, context).shortFinish.step.key, "hand-in:301");
  context.liveStatus.frame.turnedIn = [301];
  assert.equal(buildAutomaticOpportunities(advice, context).shortFinish, null);
});

test("an imminent accepted guild commitment replaces the extra errand and preserves the main stop", () => {
  const { advice, context } = fixture();
  context.now = Date.parse("2026-12-04T01:00:00Z");
  context.commitment = { at: "2026-12-04T01:08:00Z", title: "Guild dungeon", role: "healer" };
  const options = buildAutomaticOpportunities(advice, context);
  assert.equal(options.trip, null);
  assert.equal(options.preparation.page, "guild");
  assert.match(options.preparation.detail, /healer/);
  assert.equal(advice.nextAction.key, "hand-in:300");
  context.commitment.at = "2026-12-04T01:20:00Z";
  assert.equal(buildAutomaticOpportunities(advice, context).trip.step.key, "hand-in:301");
  context.commitment.at = "2026-12-04T01:08:00Z";
  advice.log = { live: true, inLog: 0, active: [], ready: [] };
  context.liveStatus.frame.questLog = [];
  assert.equal(buildAutomaticOpportunities(advice, context).preparation.page, "guild");
});
