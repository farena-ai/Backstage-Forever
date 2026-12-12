"use strict";

const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const test = require("node:test");

const window = {};
runInNewContext(readFileSync(require.resolve("../src/renderer/adventure-outlook.js"), "utf8"), { window });
const { selection, markup } = window.AdventureOutlook;
const current = { key: "turnin:91", kind: "turnin", title: "An errand", source: "live" };
const other = { key: "turnin:92", kind: "turnin", title: "One more", source: "live" };
const detour = { key: "route-1", status: "opportunity", original: current, first: other, added: [other], stops: [other, current], why: "Two stops in town." };
const advice = {
  status: "ok", profileId: "first", nextAction: current, detour,
  recommendations: [current, other, { key: "quest:54", title: "Later" }, { key: "quest:56", title: "Further out" }],
};

test("the outlook belongs to the selected character and suppresses passive spoilers", () => {
  assert.equal(selection(advice, { profileId: "second" }), null);
  assert.equal(selection(advice, { profileId: "first", discovery: true }), null);
  assert.equal(selection(advice, { profileId: "first", pending: true }), null);
});

test("choosing to keep the plan suppresses the same option without changing the next action", () => {
  const visible = selection(advice, { profileId: "first", live: true });
  assert.equal(visible.detour.key, "route-1");
  assert.equal(visible.current, current);
  assert.equal(visible.outlook.length, 2);
  assert.equal(visible.outlook.some(step => step.key === current.key), false);
  assert.equal(selection(advice, { profileId: "first", live: true, dismissed: new Set(["route-1"]) }).detour, null);
  assert.equal(selection(advice, { profileId: "first", live: false }).detour, null);
});

test("markup labels the reference, exposes both choices, and escapes provider text", () => {
  const view = selection({ ...advice, detour: { ...detour, why: "<script>" } }, { profileId: "first", live: true });
  const html = markup(view, value => String(value).replace(/</g, "&lt;"), { surface: "assistant" });
  assert.match(html, /Worth the detour/);
  assert.match(html, /data-outlook-preview/);
  assert.match(html, /Keep my plan/);
  assert.match(html, /&lt;script>/);
  assert.doesNotMatch(html, /<script>/);
});

test("an opted-in party opportunity appears in the same quiet outlook", () => {
  const coop = { title: "A shared question", titleKnown: true, ready: 1, active: 2, stage: "catch-up" };
  const selectionWithParty = selection({ ...advice, cooperative: coop }, { profileId: "first", live: true });
  assert.match(markup(selectionWithParty, String, { surface: "now" }), /A shared question.*1 ready.*2 still working/s);
  assert.doesNotMatch(markup(selectionWithParty, String, { surface: "now" }), /data-outlook-party-map/);
  const mapped = { ...advice, cooperative: { ...coop, stop: { ...other, where: { mapId: 1454, x: .5, y: .5 } } } };
  assert.match(markup(selection(mapped, { profileId: "first", live: true }), String, { surface: "assistant" }), /Show shared quest on map/);
  const saved = selection(mapped, { profileId: "first", live: false });
  assert.doesNotMatch(markup(saved, String, { surface: "now" }), /A shared question/);
});

test("a focused map keeps the exact plan and preserves ordinary searches", () => {
  const { relevantMapPin } = window.AdventureOutlook;
  const scope = { quests: new Set([91]), npcs: new Set([10]), items: new Set([20]) };
  assert.equal(relevantMapPin({ questId: 91, kind: "quest-turnin" }, scope), true);
  assert.equal(relevantMapPin({ questId: 92, kind: "quest-giver" }, scope), false);
  assert.equal(relevantMapPin({ npcId: 10, kind: "class-trainer" }, scope), true);
  assert.equal(relevantMapPin({ itemId: 20, kind: "herb", gatherable: false }, scope), false);
  const requested = { npcId: 55, kind: "npc" };
  assert.equal(relevantMapPin(requested, scope, requested), true);
});

test("Companion can answer a live detour question offline using the same recommendation", () => {
  const { quickAnswer } = require("../src/core/quick-answers.cjs");
  const result = quickAnswer("Is it worth a detour?", { advise: () => advice });
  assert.match(result.text, /Two stops in town/);
  assert.equal(result.usedLive, true);
  const fallback = quickAnswer("Any detours?", { advise: () => ({ ...advice, detour: null }) });
  assert.match(fallback.text, /No verified detour/);
  assert.equal(fallback.usedLive, false);
});

test("Now and Map expose the same verified shared stops and drop stale and unknown titles",()=>{
  const row={titleKnown:true,expiresAt:Date.now()+60000,active:2,ready:0,stage:"work-together"};
  const cooperative={...row,title:"First",questId:41,others:[
    {...row,title:"Second",questId:42,stop:{questId:42,key:"quest:42"}},
    {...row,title:"Old",questId:43,expiresAt:1}]};
  const context={profileId:"first",live:true};
  const view=selection({...advice,cooperative},context);
  for(const surface of ["now","world-map"]){
    const html=markup(view,String,{surface});
    assert.match(html,/2 shared quests.*First.*Second.*data-outlook-party-map="1"/s);
    assert.doesNotMatch(html,/data-outlook-party-map="0"|Old/);
  }
  assert.equal(selection({...advice,cooperative},{...context,discovery:true}),null);
  assert.equal(selection({...advice,cooperative:{...cooperative,titleKnown:false}},context).cooperative.questId,42);
});
