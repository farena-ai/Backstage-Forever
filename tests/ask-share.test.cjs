"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { InGameAsk, sharing } = require("../src/core/ask-in-game.cjs");

test("unknown or invalid panel origins cannot authorize character sharing", () => {
  for (const [expected, characterHash] of [[null, 7], [7, null], [0, 0], [65536, 65536]]) {
    assert.equal(sharing({ share: true, expected, characterHash }).shareProfile, false);
  }
});

test("a busy retry cannot reuse consent or widen an unshared question", async () => {
  for (const initial of [true, false]) {
    let enabled = initial;
    const requests = [];
    const ask = new InGameAsk({
      getShare: () => enabled, liveKeyFor: () => 7,
      getState: () => ({ activeProfileId: "p", profiles: [{ id: "p", source: { kind: "wow-addon", id: "s" } }], provider: {} }),
      panel: { show() {} }, wait: async () => { enabled = !enabled; },
      companion: { ask: async req => {
        requests.push(req.shareProfile);
        if (requests.length === 1) throw Error("Provider request already in progress");
        return { text: "Answer" };
      } },
    });
    await ask.handle({ text: "Where next?", characterHash: 7 });
    assert.deepEqual(requests, [initial, false]);
  }
});

test("overlay choice survives stale renderer bootstrap and restart", t => {
  const { createShareChoice } = require("../src/core/ask-share.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bf-share-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const changes = [];
  fs.writeFileSync(path.join(dir, "ask-share.json"), "true");
  const choice = createShareChoice(dir, x => changes.push(x));
  assert.equal(choice.enabled(), false);
  assert.equal(choice.initialize(true), false);
  choice.set(false);
  assert.equal(choice.initialize(true), false);
  assert.equal(createShareChoice(dir).initialize(true), false);
  choice.set(true);
  assert.equal(createShareChoice(dir).initialize(false), true);
  assert.deepEqual(changes, [false, false, true]);
  assert.throws(() => choice.set("false"));
});

test("hotkey origin must be live, unique and match the active profile", () => {
  const { liveOrigin, matchesOrigin } = require("../src/core/ask-share.cjs");
  const live = { signal: "live", frame: { characterHash: 7 } };
  const profile = { source: { kind: "wow-addon", id: "p" } };
  assert.equal(liveOrigin({ ...live, signal: "stale" }), null);
  assert.equal(liveOrigin(live), 7);
  assert.equal(matchesOrigin(profile, live, 7, () => false), false);
  assert.equal(matchesOrigin(profile, live, 8, () => true), false);
  assert.equal(matchesOrigin(profile, live, 7, (id, hash) => id === "p" && hash === 7), true);
});

test("a late bootstrap cannot overwrite an overlay change or echo it to main", async () => {
  const vm = require("node:vm");
  let saved = "true", finish, broadcast;
  const reports = [], events = {};
  const context = {
    window: { backstage: {
      askInGameSettings: async () => ({}),
      initializeInGameShare: legacy => new Promise(resolve => { assert.equal(legacy, false); finish = resolve; }),
      setInGameShare: async value => reports.push(value),
      onInGameShare: listener => { broadcast = listener; },
    } },
    localStorage: { getItem: () => saved, setItem: (_, value) => { saved = value; } },
    document: { querySelectorAll: () => [], addEventListener: (name, cb) => { events[name] = cb; } },
  };
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "../src/renderer/ask-in-game.js"), "utf8"), context);
  const changes = [];
  context.window.AskInGame.onShareChange(value => changes.push(value));
  broadcast(false);
  finish(true);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(saved, "false");
  assert.equal(context.window.AskInGame.sharing(), false);
  assert.deepEqual(changes, [false]);
  assert.deepEqual(reports, []);
  events.change({ target: { id: "share-profile", checked: true } });
  assert.deepEqual(reports, [true]);
});

test("a queued question cannot inherit a new pinned character or enter its history", async () => {
  let activeProfileId = "a";
  const requests = [];
  const ask = new InGameAsk({
    getShare: () => true, liveKeyFor: () => 7,
    getState: () => ({ activeProfileId, profiles: ["a", "b"].map(id => ({ id, source: { kind: "wow-addon", id } })), provider: {} }),
    panel: { show() {} },
    companion: { ask: async req => { requests.push(req.shareProfile); return { text: "Answer" }; } },
  });
  const result = ask.handle({ text: "Where next?", characterHash: 7 });
  activeProfileId = "b";
  await result;
  assert.deepEqual(requests, [false]);
  assert.deepEqual(ask.recent("b"), []);
});
