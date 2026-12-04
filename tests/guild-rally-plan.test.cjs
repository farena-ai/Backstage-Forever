"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { GuildRallyPlans, applyGuildRally } = require("../src/core/guild-rally-plan.cjs");
const { GuildService, eventShape, memberId } = require("../src/core/guild-service.cjs");
const { registerLiveGuildHandlers } = require("../src/core/live-guild-ipc.cjs");

const accepted = "a".repeat(64), moved = "b".repeat(64);
const read = (rallyRevision = accepted, place = "Map 1413 @ 51.20, 32.40", extra = {}) =>
  ({ status: "open", mine: { role: "damage", version: 3 }, rallyRevision, rally: { place, supplies: "" }, ...extra });

test("the local rally plan requires the reviewed revision and confirms a moved point separately", () => {
  let now = Date.parse("2026-12-04T15:00:00Z");
  const plans = new GuildRallyPlans({ now: () => now });
  const guild = {};
  const event = { id: "hunt", title: "Guild hunt", at: new Date(now + 10 * 60_000).toISOString() };
  assert.equal(plans.accept(guild, "main", event, read(), moved), false);
  assert.equal(plans.accept(guild, "main", event, read(accepted, "Ask at the inn"), accepted), false);
  assert.equal(plans.accept(guild, "main", event, read(), accepted), true);
  assert.equal(plans.forProfile(guild, "alt", event), null);
  assert.equal(plans.forProfile(guild, "main", { ...event, id: "other" }), null);
  assert.deepEqual(plans.forProfile(guild, "main", event).step.where, { mapId: 1413, mapName: "The Barrens", x: .512, y: .324 });
  const previous = plans.begin(guild, event.id), update = plans.begin(guild, event.id);
  plans.observe(guild, event.id, read(moved, "Map 1454 @ 44.15, 65.00"), update);
  plans.observe(guild, event.id, read(), previous);
  assert.equal(plans.forProfile(guild, "main", event).status, "changed");
  assert.equal(plans.forProfile(guild, "main", event).step, null);
  assert.equal(plans.accept(guild, "main", event, read(moved, "Map 1454 @ 44.15, 65.00"), moved), true);
  assert.equal(plans.forProfile(guild, "main", event).step.where.mapId, 1454);
  now += 4 * 60_000;
  assert.equal(plans.forProfile(guild, "main", event).status, "waiting");
  assert.equal(plans.forProfile(guild, "main", event).step, null);
  assert.equal(plans.clear(guild, "alt", event.id), false);
  assert.equal(plans.clear(guild, "main", event.id), true);
  assert.equal(plans.forProfile(guild, "main", event), null);
});

test("a due accepted rally can take the optional stop without overriding a pin, manual expedition, or pause", () => {
  const next = { key: "quest:1", kind: "objective" }, meeting = { key: "rally:hunt", kind: "rally" };
  const prep = { name: "Guild hunt", title: "Review meeting point", page: "guild" };
  const advice = { status: "ok", character: {}, nextAction: next, automaticPlan: { status: "live" }, automaticOptions: { trip: { key: "other" } } };
  const rally = { status: "accepted", step: meeting, due: true, preparation: prep };
  assert.deepEqual(applyGuildRally(advice, rally).nextAction, meeting);
  assert.deepEqual(applyGuildRally(advice, rally, 1).nextAction, next);
  assert.deepEqual(applyGuildRally({ ...advice, expedition: {} }, rally).nextAction, next);
  assert.deepEqual(applyGuildRally({ ...advice, loop: {} }, rally).nextAction, next);
  assert.deepEqual(applyGuildRally({ ...advice, automaticPlan: { status: "held" } }, rally).nextAction, next);
  assert.deepEqual(applyGuildRally(advice, { ...rally, status: "changed", step: null }).nextAction, next);
  assert.deepEqual(applyGuildRally(advice, { ...rally, status: "changed", step: null }).automaticOptions.preparation, prep);
});

test("Guild IPC follows only an active character's fresh server rally and keeps that choice local", async () => {
  const now = Date.parse("2026-12-04T15:00:00Z"), character = { name: "Scout", realm: "Forever" };
  const event = eventShape({ id: "hunt", title: "Guild hunt", at: new Date(now + 10 * 60_000).toISOString(),
    creator: character, version: 1, place: "other", roles: { tank: 1, healer: 1, damage: 3 } });
  const revision = createHash("sha256").update(JSON.stringify(event)).digest("hex");
  const service = new GuildService({ now: () => now });
  const guild = { guildId: "g_hunt", character, faction: "horde", events: [event], signups: {} };
  service.state.guilds = [guild];
  const id = memberId(guild), profile = { ...character, id: "main", faction: "Horde" };
  const endpoints = {};
  let selected = "alt", calls = [], response = { ...read(), revision, ready: [], arrivals: [] };
  service.refreshEvents = async () => { calls.push(["GET", "/events"]); };
  service.guildCall = async (owner, method, path, body) => {
    assert.equal(owner, guild);
    assert.equal(body, undefined, "personal route actions have no server mutation payload");
    calls.push([method, path]);
    return response;
  };
  registerLiveGuildHandlers({ service, hub: { state: (profileId = null) => ({ context: { profileId: profileId ?? selected }, guildId: id }) },
    handle: (key, fn) => { endpoints[key] = fn; } });
  const req = { profileId: "main", guildId: id, eventId: "hunt" };
  const follow = (rallyRevision, eventRevision = revision) => endpoints.liveExpedition({ ...req,
    routeAction: { kind: "follow", revision: rallyRevision, eventRevision } });
  await assert.rejects(follow(accepted), /Invalid guild request/);
  assert.deepEqual(calls, []);
  selected = "main";
  assert.equal((await follow(accepted, moved)).routePlanChanged, true);
  assert.equal(service.rallyPlan(profile), null);
  assert.equal((await follow(accepted)).routePlan, "accepted");
  assert.equal(service.rallyPlan(profile).step.where.mapId, 1413);
  guild.events[0] = { ...event, title: "Unconfirmed local change" };
  assert.equal(service.rallyPlan(profile).step, null);
  guild.events[0] = event;
  response = { ...response, ...read(moved, "Map 1454 @ 44.15, 65.00") };
  await service.refreshRally(profile);
  assert.equal(service.rallyPlan(profile).status, "changed");
  assert.equal(service.rallyPlan(profile).step, null);
  const before = calls.length;
  assert.equal((await endpoints.liveExpedition({ ...req, routeAction: { kind: "clear" } })).routePlanCleared, true);
  assert.equal(calls.length, before);
  assert.equal(service.rallyPlan(profile), null);
  assert.ok(calls.every(([method]) => method === "GET"));
});
