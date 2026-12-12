"use strict";

const { strict: assert } = require("node:assert");
const { test } = require("node:test");
const { boot, call, uuid, REALM, admin, form, get } = require("./helpers");

async function request(s, input) {
  const response = await call(s.base, "POST", "/v1/solo-notices", input);
  return { status: response.status, body: await response.json() };
}

test("quest meetup notices share a confirmed zone and explicit contact until removed or expired", async t => {
  const s = await boot();
  t.after(() => s.close());
  const owner = uuid(), reader = uuid();
  const data = (installId, action, extra) => ({ schema: 1, installId, action, realm: REALM,
    faction: "horde", mapId: 1413, ...extra });
  const api = (installId, action, extra) => request(s, data(installId, action, extra));
  const posting = { questId: 96, contact: "Lia", consent: true };
  assert.equal((await api(owner, "publish", { ...posting, consent: false })).status, 400);
  assert.equal((await api(owner, "publish", { ...posting, x: 0.5 })).status, 400);
  assert.equal((await api(owner, "publish", { ...posting, mapId: 1454 })).status, 400);
  assert.equal((await api(owner,"publish",{...posting,purpose:"other"})).status,400);
  for (const purpose of ["mentor","learner"]) {
    assert.equal((await api(owner,"publish",{...posting,purpose})).status,201);
    assert.equal((await api(reader,"browse")).body.notices[0].purpose,purpose);
  }
  const post = await api(owner, "publish", posting);
  assert.equal(post.status, 201);
  const row = post.body.mine;
  assert.deepEqual(Object.keys(row).sort(), ["contact", "expiresAt", "id", "mapId", "questId", "realm", "title"]);
  assert.equal(row.title, "Call of Water");
  assert.equal(row.contact, "Lia");
  const otherRealm = await api(reader, "browse", { realm: "Other Realm" });
  assert.deepEqual(otherRealm.body.notices, []);
  const otherFaction = await api(reader, "browse", { faction: "alliance" });
  assert.deepEqual(otherFaction.body.notices, []);
  assert.deepEqual((await api(reader, "browse")).body.notices, [row]);
  assert.equal((await api(reader, "remove", { id: row.id })).status, 404);
  assert.equal((await api(owner, "remove", { id: row.id })).status, 200);
  assert.deepEqual((await api(reader, "browse")).body.notices, []);
  await api(owner, "publish", posting);
  s.clock.t += 20 * 60_000;
  assert.deepEqual((await api(reader, "browse")).body.notices, []);
});

test("a reported notice stays hidden for the reporter, and blocking hides future notices", async t => {
  const s = await boot();
  t.after(() => s.close());
  const owner = uuid(), reader = uuid(), third = uuid();
  const api = (installId, action, extra) => request(s, {
    schema: 1, installId, action, realm: REALM, faction: "horde", mapId: 1413, ...extra,
  });
  const posting = { questId: 96, contact: "Lia", consent: true };
  const { body: { mine } } = await api(owner, "publish", posting);
  assert.equal((await api(reader, "report", { id: mine.id, reason: "spam" })).status, 200);
  assert.equal((await api(reader, "browse")).body.notices.length, 0);
  assert.equal((await api(third, "browse")).body.notices.length, 1);
  assert.equal((await api(reader, "block", { id: mine.id })).status, 200);
  await api(owner, "publish", posting);
  assert.equal((await api(reader, "browse")).body.notices.length, 0);
  assert.equal((await api(third, "browse")).body.notices.length, 1);
  assert.equal(s.store.soloNotices.adminReports(s.clock.t)[0].reason, "spam");
  const forget = await call(s.base, "POST", "/v1/forget", { schema: 1, installId: owner });
  assert.equal(forget.status, 200);
  assert.deepEqual((await api(third, "browse")).body.notices, []);
  for (const table of ["solo_notices", "solo_notice_blocks", "solo_notice_reports"])
    assert.equal(s.store.db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get().n, 0);
});

test("admins can review reports and block an author through the existing protected page", async t => {
  const s = await boot();
  t.after(() => s.close());
  const a = await admin(s);
  const owner = uuid(), reader = uuid();
  const input = { schema: 1, realm: REALM, faction: "horde", mapId: 1413 };
  const posting = { ...input, installId: owner, action: "publish", questId: 96, contact: "Lia", consent: true };
  const { body: { mine } } = await request(s, posting);
  await request(s, { ...input, installId: reader, action: "report", id: mine.id, reason: "harassment" });
  const page = await (await get(s.base, "/admin/party", { cookie: a.cookie })).text();
  assert.match(page, /Quest meetup reports[\s\S]*Call of Water[\s\S]*harassment/);
  const path = `/admin/party/meetup/${mine.id}`;
  assert.equal((await form(s.base, path, { action: "block" }, { cookie: a.cookie })).status, 403);
  const result = await form(s.base, path, { action: "block", csrf: a.csrf }, { cookie: a.cookie });
  assert.equal(result.status, 303);
  assert.equal((await request(s, posting)).status, 403);
  assert.deepEqual(s.store.soloNotices.adminReports(s.clock.t), []);
});
