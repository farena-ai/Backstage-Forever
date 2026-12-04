"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

const code = readFileSync(require.resolve("../src/renderer/live-guild.js"), "utf8");
const revision = "1".repeat(64), rallyRevision = "2".repeat(64), prepRevision = "3".repeat(64);

test("the Guild controls send only the active viewer's explicit prep actions", async () => {
  const requests = [], handlers = new Map();
  const base = { status: "open", revision, rallyRevision, ready: [],
    rally: { place: "Camp", supplies: "Cooking supplies" }, mine: { version: 2, role: "healer" } };
  const open = { ...base, prep: { state: "open", revision: null, by: null, mine: false } };
  const claimed = { ...base, prep: { state: "claimed", revision: prepRevision, by: "Bea", mine: true } };
  let next = claimed, shown = "viewer";
  const window = { backstage: { liveGuildState() {}, async liveExpedition(request) { requests.push(request); return next; } } };
  const document = { addEventListener: (name, fn) => handlers.set(name, fn), querySelectorAll: () => [], getElementById: () => null,
    querySelector(selector) { return selector === "[data-guild-character]" ? { value: shown } : null; } };
  vm.runInNewContext(code, { window, document, setTimeout() {} });
  const guild = "membership", event = "event", profile = "viewer";
  window.LiveGuild.init({ page: () => "guild", profileId: () => profile });
  const state = window.LiveGuild._state();
  state.data = { guildId: guild, guilds: [{ memberId: guild }] };
  state.loadedFor = profile;
  state.expedition = { guild, event, profile, past: false, busy: false, value: base };
  async function click(action, displayed = state.expedition.value) {
    const button = { dataset: { lg: "expedition-prep", prep: action, guild, event, prepEventRevision: displayed.revision,
      prepRallyRevision: displayed.rallyRevision, prepRevision: displayed.prep?.revision ?? "" }, closest: () => button };
    handlers.get("click")({ target: button });
    await new Promise(setImmediate);
  }
  await click("claim");
  assert.equal(requests.length, 0, "the previous server cannot receive prep actions");
  state.expedition.value = open;
  await click("claim", { ...open, rallyRevision: "4".repeat(64) });
  assert.equal(requests.length, 0, "an earlier rendered button cannot claim supplies on a newer rally");
  await click("claim");
  assert.deepEqual(JSON.parse(JSON.stringify(requests[0])), { profileId: profile, guildId: guild, eventId: event,
    intent: { revision, rallyRevision, signupVersion: 2, signupRole: "healer", prepRevision: null, prepAction: "claim" } });
  await click("claim");
  assert.equal(requests.length, 1, "an occupied assignment cannot be claimed again");
  next = { ...claimed, prep: { ...claimed.prep, state: "complete", revision: "4".repeat(64) } };
  await click("complete");
  assert.equal(requests.at(-1).intent.prepRevision, prepRevision);
  shown = "alt";
  await click("release");
  assert.equal(requests.length, 2, "an alt switch stops a stale action");
  shown = profile;
  next = open;
  await click("release");
  assert.equal(requests.at(-1).intent.prepAction, "release");
});
