"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const code = readFileSync(require.resolve("../src/renderer/live-guild.js"), "utf8");
const revision = "7".repeat(64), changedRevision = "8".repeat(64);
const views = () => {
  const window = { ZoneArt: { nameFor: id => id === 1413 ? "The Barrens" : id === 1454 ? "Orgrimmar" : null } };
  vm.runInNewContext(code, { window });
  return window.LiveGuild._test;
};
const rally = (place = "Map 1413 @ 51.20, 32.40", rallyRevision = revision) =>
  ({ status: "open", rally: { place, supplies: "Bring a campfire" }, rallyRevision });
const clone = x => x && JSON.parse(JSON.stringify(x));

test("only exact supported guild map points get a pin", () => {
  const { rallyTarget } = views();
  assert.deepEqual(clone(rallyTarget(rally())), { mapId: 1413, x: .512, y: .324, label: "Guild meeting point", mapName: "The Barrens" });
  for (const place of [
    "Crossroads inn", "The Barrens 50,50", "Map 1413 @ 50.01, 41.20; use the back gate", "Map 1413 @ 115.1, 20", "Map 1413 @ -1, 20",
    "Map 1413 @ 20, 20\n", "Map 8888 @ 40, 40", "Map 01413 @ 25.2, 50.3", "Map 1413 @ 45e0, 20",
  ]) assert.equal(rallyTarget(rally(place)), null, place);
  assert.equal(rallyTarget({ ...rally(), status: "cancelled" }), null);
  assert.equal(rallyTarget(rally(undefined, "missing")), null);
});

test("drafting from WoW requires the matching current guild character and fresh game position", () => {
  const { rallyFromLive } = views();
  const status = { enabled: true, signal: "live", liveProfileId: "signer",
    frame: { receivedAt: Date.now(), position: { mapId: 1413, x: .512056, y: .324009 }, combat: false } };
  assert.equal(rallyFromLive(status, "signer", "signer"), "Map 1413 @ 51.21, 32.40");
  assert.equal(rallyFromLive(status, "signer", "alt"), null);
  assert.equal(rallyFromLive(status, "alt", "alt"), null);
  assert.equal(rallyFromLive({ ...status, signal: "stale" }, "signer", "signer"), null);
  for (const changes of [{ dead: true }, { combat: true }, { receivedAt: Date.now() - 4001 },
    { position: { mapId: 8888, x: .51, y: .32 } }, { position: { mapId: 1413, x: 0, y: 0 } }]) {
    assert.equal(rallyFromLive({ ...status, frame: { ...status.frame, ...changes } }, "signer", "signer"), null);
  }
});

test("a refreshed rally must match the displayed revision before opening a map", () => {
  const { readyRallyTarget, rallyChanged } = views();
  const prior = rally(), moved = rally("Map 1454 @ 44.15, 65.00", changedRevision);
  assert.notEqual(readyRallyTarget(prior, rally()), null);
  assert.equal(readyRallyTarget(prior, moved), null);
  assert.equal(readyRallyTarget(prior, rally(undefined, changedRevision)), null);
  assert.equal(readyRallyTarget(prior, { ...prior, rally: null }), null);
  assert.equal(rallyChanged(prior, moved), true);
  assert.equal(rallyChanged(prior, { ...prior, rally: null }), true);
  assert.equal(rallyChanged(prior, rally(undefined, changedRevision)), false);
  assert.equal(rallyChanged(null, moved), false);
});

test("the actual rally controls draft without sharing and verify fresh membership before showing the map", async () => {
  const requests = [], opened = [], nav = [], handlers = new Map();
  let selected = "signer", next = rally(), page = "guild";
  const window = {
    ZoneArt: { nameFor: id => id === 1413 ? "The Barrens" : id === 1454 ? "Orgrimmar" : null },
    LiveLink: { status: () => ({ enabled: true, signal: "live", liveProfileId: "signer",
      frame: { receivedAt: Date.now(), position: { mapId: 1413, x: .512, y: .324 } } }) },
    WorldMapView: { focus: (value, options) => { opened.push({ value, options }); return true; } },
    backstage: { liveGuildState() {}, async liveExpedition(request) { requests.push(request); return typeof next === "function" ? await next() : next; } },
  };
  const document = { addEventListener: (type, fn) => handlers.set(type, fn), querySelectorAll: () => [],
    querySelector(selector) {
      if (selector === "[data-guild-character]") return { value: "signer" };
      if (selector === '[data-nav="world-map"]') return { click: () => nav.push("world-map") };
      return null;
    },
    getElementById: () => null,
  };
  vm.runInNewContext(code, { window, document, setTimeout() {} });
  const LiveGuild = window.LiveGuild;
  LiveGuild.init({ page: () => page, profileId: () => selected });
  const state = LiveGuild._state(), guild = "membership", event = "event";
  state.data = { guildId: guild, guilds: [{ memberId: guild, canManage: true }] };
  state.loadedFor = "signer";
  state.expedition = { guild, event, profile: "signer", past: false, busy: false, value: rally() };
  async function click(action) {
    const fields = { "rally:place": state.drafts["rally:place"] || "", "rally:supplies": "A campfire" };
    const view = { querySelector: s => ({ value: fields[s.match(/"(.*)"/)[1]] }) };
    const button = { dataset: { lg: action, guild, event }, closest: selector => selector === "[data-lg-rally]" ? view : button };
    handlers.get("click")({ target: button });
    await new Promise(setImmediate);
  }
  await click("expedition-rally-position");
  assert.equal(state.drafts["rally:place"], "Map 1413 @ 51.20, 32.40");
  assert.equal(requests.length, 0, "live position stays local until the explicit share action");
  await click("expedition-rally");
  assert.equal(requests[0].intent.rally.place, "Map 1413 @ 51.20, 32.40");
  next = rally("Map 1454 @ 44.15, 65.00", changedRevision);
  await click("expedition-rally-map");
  assert.equal(opened.length, 0, "the older pin retires while the new point is displayed");
  assert.match(state.expedition.rallyMessage, /Meeting point updated/);
  await click("expedition-rally-map");
  assert.equal(opened[0].value.mapId, 1454);
  assert.equal(opened[0].value.advisorProfile, "signer");
  assert.deepEqual(nav, ["world-map"]);
  selected = "alt";
  await click("expedition-rally-map");
  assert.equal(opened.length, 1, "the guild screen cannot open another selected character’s marker");
  let finish;
  selected = "signer";
  const same = next;
  next = () => new Promise(resolve => { finish = resolve; });
  await click("expedition-rally-map");
  page = "party";
  finish(same);
  await new Promise(setImmediate);
  assert.equal(opened.length, 1, "a late response after navigation has no map side effect");
});
