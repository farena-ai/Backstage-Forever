"use strict";

const { strict: assert } = require("node:assert");
const { test } = require("node:test");
const { createSoloNoticeHandler } = require("../src/core/solo-notice-client.cjs");
const { CommunityService } = require("../src/core/community.cjs");

test("the desktop only publishes a matching verified character's quest with explicit consent", async () => {
  const calls = [];
  let profile = { id: "hunter", name: "Lia", faction: "Horde", realm: "Thunder Hold", source: { kind: "wow-addon" } };
  const community = { settings: { installId: "install-id" }, async requestSoloNotice(body) {
    calls.push(body);
    return { status: 201, json: { ok: true, mine: null, notices: [] } };
  } };
  const command = createSoloNoticeHandler({ community, getProfile: () => profile, getQuestIds: () => new Set([96]), enabled: true });
  const scope = { profileId: "hunter", mapId: 1413, questId: 96 };
  assert.equal((await command("publish", scope)).status, "invalid");
  assert.equal((await command("publish", { ...scope, consent: true, x: 0.4 })).status, "invalid");
  assert.equal((await command("publish", { ...scope, questId: 97, consent: true })).status, "invalid");
  assert.equal((await command("publish", { ...scope, consent: true })).status, "ok");
  assert.deepEqual(calls, [{
    schema: 1, installId: "install-id", action: "publish", realm: "Thunder Hold", faction: "horde", mapId: 1413,
    consent: true, contact: "Lia", questId: 96,
  }]);
  assert.equal((await command("publish",{...scope,consent:true,purpose:"bad"})).status,"invalid");
  assert.equal((await command("publish",{...scope,consent:true,purpose:"mentor"})).status,"ok");
  assert.equal(calls.pop().purpose,"mentor");
  profile = { ...profile, id: "alt" };
  assert.equal((await command("browse", { profileId: "hunter", mapId: 1413 })).status, "invalid");
  assert.equal(calls.length, 1);
});

test("dismissals stay local, expired rows vanish, and older servers are handled", async () => {
  let status = 200;
  let calls = 0;
  const profile = { id: "hunter", name: "Lia", faction: "Horde", realm: "Thunder Hold", source: { kind: "wow-addon" } };
  const row = { id: "a".repeat(24), questId: 96, title: "Call of Water", mapId: 1413, contact: "Alia", realm: "Thunder Hold", expiresAt: 100_000 };
  const command = createSoloNoticeHandler({ enabled: true, now: () => 1, getProfile: () => profile,
    getQuestIds: () => new Set(), community: { settings: { installId: "install-id" }, requestSoloNotice: async () => {
      calls++;
      return { status, json: { ok: true, mine: { ...row, expiresAt: 0 }, notices: [row] } };
    } } });
  const scope = { profileId: profile.id, mapId: 1413 };
  assert.deepEqual(await command("browse", scope), { status: "ok", notices: [row], mine: null });
  assert.equal((await command("dismiss", { ...scope, id: row.id })).status, "ok");
  assert.equal(calls, 1);
  assert.deepEqual((await command("browse", scope)).notices, []);
  status = 404;
  assert.equal((await command("browse", scope)).status, "unavailable");
});

test("Forget me drains pending public writes before purge and admits no further notice work", async () => {
  const calls = [];
  const finish = new Map();
  const original = "11111111-1111-4111-8111-111111111111", replacement = "22222222-2222-4222-8222-222222222222";
  let generated = 0;
  const service = new CommunityService({
    baseUrl: "http://127.0.0.1", randomUUID: () => generated++ ? replacement : original,
    fetch: async (url, details) => {
      const body = JSON.parse(details.body);
      const action = url.endsWith("/forget") ? "forget" : body.action;
      calls.push([action, body.installId]);
      await new Promise(resolve => finish.set(action, resolve));
      return new Response(JSON.stringify({ ok: true, mine: null, notices: [] }));
    },
  });
  const profile = { id: "hunter", name: "Lia", faction: "Horde", realm: "Thunder Hold", source: { kind: "wow-addon" } };
  const command = createSoloNoticeHandler({ enabled: true, community: service, getProfile: () => profile, getQuestIds: () => new Set([96]) });
  const scope = { profileId: "hunter", mapId: 1413 };
  const publish = command("publish", { ...scope, questId: 96, consent: true });
  const remove = command("remove", { ...scope, id: "a".repeat(24) });
  const forgotten = service.forget();
  assert.deepEqual(calls, [["publish", original], ["remove", original]]);
  assert.equal((await command("browse", scope)).status, "busy");
  finish.get("publish")();
  await publish;
  assert.equal(calls.some(([action]) => action === "forget"), false);
  finish.get("remove")();
  await remove;
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.at(-1)[0], "forget");
  assert.equal((await command("publish", { ...scope, questId: 96, consent: true })).status, "busy");
  finish.get("forget")();
  await forgotten;
  assert.equal(service.settings.installId, replacement);
  const browse = command("browse", scope);
  assert.deepEqual(calls.at(-1), ["browse", replacement]);
  finish.get("browse")();
  assert.equal((await browse).status, "ok");
});

test("bounty posting derives a band from this character and rejects extra or forged fields",async()=>{
 const sent=[],profile={id:"p",name:"Lia",level:18,realm:"Thunder Hold",faction:"Horde",source:{kind:"wow-addon"}};
 const solo=createSoloNoticeHandler({getProfile:()=>profile,getQuestIds:()=>new Set([96]),enabled:true,now:()=>1,community:{
   settings:{installId:"internal"},requestSoloNotice:async body=>{
     sent.push(body);
     return {status:201,json:{ok:true,mine:{...body,id:"a".repeat(24),title:"Call of Water",expiresAt:600001},notices:[]}};
   }
 }});
 const post={profileId:"p",mapId:1413,questId:96,purpose:"bounty",minutes:10,activity:"gather",consent:true};
 for(const bad of [{band:16},{activity:"other"},{minutes:60},{consent:false},{contact:"Notme"}])
   assert.equal((await solo("publish",{...post,...bad})).status,"invalid");
 assert.equal(sent.length,0);
 const result=await solo("publish",post);
 assert.equal(sent[0].band,16);assert.equal(result.mine.activity,"gather");assert.equal(result.mine.minutes,10);
 assert.ok(!("level" in sent[0] || "installId" in result.mine));
});

test("the public privacy table describes every voluntary bounty field",()=>{
  const {GUILD,FIELDS}=require("../src/renderer/privacy-wording.js");
  for(const key of ["purpose","activity","band","minutes"])assert.ok(FIELDS.meetups.some(row=>row[0]===key));
  assert.match(GUILD.meetups,/five-level range/);
  assert.match(GUILD.meetups,/10, 15 or 20 minutes/);
});
