const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const context = { window: { backstage: {}, addEventListener() {} } };
vm.runInNewContext(fs.readFileSync(require.resolve("../src/renderer/world-map.js"), "utf8"), context);
const map = context.window.WorldMapView;

test("World Map shows the same next action, exact destination, and turn-in evidence", () => {
  const html = map._nextActionMarkup({ title: "Hand in A Darker Truth", source: "saved", kind: "turnin",
    where: { mapId: 1412, mapName: "Mulgore", x: .46, y: .53 }, detail: "To Muln Earthfury at 46.0, 53.0", evidence: "verified-turn-in" });
  assert.match(html, /Hand in A Darker Truth.*Last saved.*Muln Earthfury.*46.0, 53.0.*Mulgore/s);
  assert.match(html, /Show next step on map/);
  const missing = map._nextActionMarkup({ title: "Unknown receiver", source: "live", detail: "Hand-in location not recorded yet.", evidence: "missing-location" });
  assert.match(missing, /Location missing/);
  assert.doesNotMatch(missing, /Show next step on map/);
});

test("Discovery keeps passively shown quest locations hidden and offers an explicit map action", () => {
  const html = map._nextActionMarkup({
    title: "Hand in A Darker Truth", source: "saved", kind: "turnin", turnIn: "Speak to Muln Earthfury",
    where: { mapId: 1412, mapName: "Mulgore", x: .46, y: .53 }, detail: "To Muln Earthfury at 46.0, 53.0",
    evidence: "verified-turn-in", reason: "East of your current position",
  }, true);
  assert.match(html, /Hand in A Darker Truth.*Last saved/s);
  assert.match(html, /Show next step on map/);
  assert.doesNotMatch(html, /Muln Earthfury|46\.0|53\.0|Mulgore|East of your current position/);
  const training = map._nextActionMarkup({ kind: "trainer", title: "Train", detail: "Ask the trainer at 46.0, 53.0" }, true);
  assert.match(training, /46\.0, 53\.0/);
});

test("map goal evidence distinguishes a verified hand-in from a likely giver and a missing location", () => {
  assert.match(map._goalEvidence("verified-turn-in"), /Verified turn-in/);
  assert.match(map._goalEvidence("likely-quest-giver"), /Likely quest giver.*Check.*quest log/s);
  assert.match(map._goalEvidence("missing-location"), /Location missing/);
  assert.equal(map._goalEvidence("<script>"), "");
});

test("quest loop map panel exposes numbered stops with explicit current and completed states", () => {
  const html = map._questLoopMarkup({ currentIndex: 1, stops: [
    { title: "A < B", done: true },
    { title: "Second stop", evidence: "recorded-objective" },
    { title: "Third stop", evidence: "verified-turn-in" },
  ] });
  assert.match(html, /Nearby quest loop/);
  assert.match(html, /data-wm-quest-stop="0"[^>]*>.*A &lt; B.*Completed/s);
  assert.match(html, /data-wm-quest-stop="1"[^>]*aria-current="step"[^>]*>.*Second stop.*Next stop/s);
  assert.match(html, /data-wm-quest-stop="2"[^>]*>.*Third stop/s);
  assert.doesNotMatch(html, /<script>|href=/);
});

test("the expedition preview lists dated stops and hides hidden quest details", () => {
  const where = { mapId: 1413, mapName: "The Barrens", x: .5, y: .6 };
  const next = { key: "first", title: "First quest", kind: "turnin", questId: 844, where, source: "live" };
  const second = { key: "second", title: "Second < quest", kind: "objective", questId: 845, where, source: "saved" };
  const service = { key: "repair", title: "Repair before leaving", kind: "repair", where, source: "reference" };
  const expedition = { status: "active", next, stops: [next, second, service] };
  const html = map._expeditionPreviewMarkup(expedition, false);
  assert.match(html, /data-wm-expedition-stop="second"[^>]*>.*Second &lt; quest.*Last saved/s);
  assert.match(html, /data-wm-expedition-stop="repair"[^>]*>.*Repair before leaving.*Forever reference/s);
  assert.doesNotMatch(html, /First quest/);
  assert.doesNotMatch(map._expeditionPreviewMarkup(expedition, true), /Second/);
  assert.equal(map._expeditionPreviewMarkup({ ...expedition, status: "parked" }, false), "");
});

test("the quest plan action uses the selected character and genuine quest title", () => {
  const calls = [];
  context.window.ObjectiveView = { pin: (...args) => { calls.push(args); return "existing pin controls"; } };
  const pin = { questId: 844, questTitle: "Reference name" };
  const owner = { id: "a", quests: [{ id: 844, title: "My quest name" }] };
  assert.equal(map._pinQuestAction(pin, null, owner, "a"), "existing pin controls");
  assert.equal(JSON.stringify(calls[0]), JSON.stringify([{ kind: "quest", questId: 844, title: "My quest name" }, "a"]));
  assert.equal(map._pinQuestAction(pin, null, owner, "b"), "");
  assert.equal(map._pinQuestAction({ questId: 0, questTitle: "Bad quest" }, null, owner, "a"), "");
});
