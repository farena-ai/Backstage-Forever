"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createPartyCooperation } = require("../src/core/party-cooperation.cjs");
const { GameGuildFeed } = require("../src/core/game-guild-feed.cjs");
const { identityHash, rememberLiveKey, LiveBridge, encodeSignalPages, encodeQuestionPages, parseQuestionPage } = require("../src/core/live-bridge.cjs");

test("ordered routes keep only current matches and reject malformed stops",()=>{
  const {signal,profile,service}=fixture();
  assert.equal(signal("J3|3700|1|2|0;3700|1|2|0"),false);
  assert.equal(signal("J3|3700|1|2|0"),true);
  assert.equal(service.read(profile).route,true);
  assert.equal(signal("J1|-"),true);
  assert.equal(service.read(profile),null);
});

function fixture() {
  let now = 10000;
  const sourceId = "cooperative-quest-local";
  const hash = identityHash("Player-00-186F");
  rememberLiveKey(sourceId, "Player-00-186F");
  const profile = { id: "main", source: { kind: "wow-addon", id: sourceId },
    quests: [{ id: 3700, title: "A local quest title" }] };
  const frame = { characterHash: hash, ageMs: 200, questLog: [{ id: 3700, complete: true }], turnedIn: [] };
  const status = { enabled: true, signal: "live", frame };
  const service = createPartyCooperation({ getLive: () => status, now: () => now });
  const signal = (text, options = {}) => service.ingest({ kind: "signal", text, characterHash: hash, at: now, ...options });
  return { signal, status, profile, hash, service, time: value => { now = value; } };
}

test("parties can catch up or turn in together using matching owner and quest phase evidence", () => {
  const { signal, service, profile, status } = fixture();
  assert.equal(service.read(profile), null);
  assert.equal(signal("J1|3700|1|2|1"), true);
  assert.deepEqual(service.read(profile), {
    questId: 3700, title: "A local quest title", stage: "catch-up",
    ready: 2, active: 1, ownReady: true, expiresAt: 75000, titleKnown: true,
  });
  assert.equal(signal("J1|3700|1|3|0"), true);
  assert.equal(service.read(profile).stage, "turn-in");
  assert.equal(signal("J1|3700|0|0|4"), true);
  assert.equal(service.read(profile), null, "the local character cannot be active and ready at once");
  status.frame.questLog[0].complete = false;
  assert.equal(service.read(profile).stage, "work-together");
  assert.equal(signal("J1|-"), true);
  assert.equal(service.read(profile), null);
});

test("rejects extra data, invalid counts, other owners, and old observations", () => {
  const { signal, service, profile, status, time } = fixture();
  for (const value of ["J1|3700|1|2|1|Player", "J1|3700|1|0|2", "J1|3700|1|1|0",
    "J1|3700|0|2|0", "J1|3700|0|3|3", "J1|03700|1|2|0", "J1|-\n", "P1|Some-Forever|Ada"]) {
    assert.equal(signal(value), false, value);
  }
  assert.equal(signal("J1|3700|1|2|1", { characterHash: 42 }), false);
  assert.equal(signal("J1|3700|1|2|1"), true);
  assert.equal(service.read({ ...profile, source: { ...profile.source, id: "another-character" } }), null);
  status.frame.combat = true;
  assert.equal(service.read(profile), null);
  status.frame.combat = false;
  status.frame.turnedIn = [3700];
  assert.equal(service.read(profile), null);
  status.frame.turnedIn = [];
  status.frame.questLogHash = 1;
  assert.equal(service.read(profile), null, "a replaced header cannot rely on old quest pages");
  delete status.frame.questLogHash;
  time(76000);
  assert.equal(service.read(profile), null);
  assert.equal(signal("J1|3700|1|2|1", { at: 10000 }), false);
  status.signal = "stale";
  assert.equal(signal("J1|3700|1|2|1"), false);
});

test("party summaries use the existing signal pages without consuming guild signals or questions", () => {
  const { service, profile, hash } = fixture();
  const bridge = new LiveBridge({ dataDir: ".", platform: "win32", now: () => 10000 });
  bridge.frame = { characterHash: hash };
  const feed = new GameGuildFeed(), signals = [], questions = [], parties = [];
  feed.attach(bridge);
  feed.on("party", value => parties.push(value));
  bridge.subscribeSignals(signal => { signals.push(signal.text); service.ingest(signal); });
  bridge.subscribeQuestions(({ text }) => questions.push(text));
  for (const frame of [
    ...encodeSignalPages(1, "J1|3700|1|2|1", hash),
    ...encodeSignalPages(4, "J2|3700|1|2|0;3701|0|0|2", hash),
    ...encodeSignalPages(2, "P1|Mine-Forever|-|-|0|-|0", hash),
    ...encodeQuestionPages(3, "Where is my trainer?", hash),
  ]) bridge.questionPage(parseQuestionPage(frame));
  assert.deepEqual(signals, ["J1|3700|1|2|1", "J2|3700|1|2|0;3701|0|0|2", "P1|Mine-Forever|-|-|0|-|0"]);
  assert.deepEqual(questions, ["Where is my trainer?"]);
  assert.equal(parties.length, 1);
  assert.equal(feed.stats.refused, 0);
  assert.equal(service.read(profile).questId, 3700);
});

test("a three-quest report retires individual changed rows and cannot survive a character switch", () => {
  const { service, signal, profile, status, time } = fixture();
  profile.quests.push({id:3701,title:"Meet"}, {id:3702,title:"Gather"});
  status.frame.questLog.push({id:3701,complete:false},{id:3702,complete:false});
  const report="J2|3700|1|2|0;3701|0|1|2;3702|0|0|2";
  assert.ok(signal(report));
  const first=service.read(profile);
  assert.equal(first.stage,"turn-in");
  assert.deepEqual(first.others.map(q=>q.stage),["catch-up","work-together"]);
  status.frame.turnedIn=[3700];
  assert.equal(service.read(profile).questId,3701);
  status.frame.questLog[1].complete=true;
  assert.equal(service.read(profile).questId,3702);
  assert.equal(service.read({...profile,source:{...profile.source,id:"other"}}),null);
  status.frame.combat=true;
  assert.equal(service.read(profile),null);
  status.frame.combat=false;
  assert.ok(signal("J1|-"));
  assert.equal(service.read(profile),null);
  for(const bad of ["J2|3700|1|2|0",report+";3703|0|0|2",report.replace("3701","3700"),
    report.replace("3701","Player"),report.replace("3702|0|0|2","-"),report+"\n"])assert.equal(signal(bad),false);
  assert.ok(signal(report));
  time(76001);
  assert.equal(service.read(profile),null);
});
