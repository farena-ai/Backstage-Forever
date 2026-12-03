"use strict";

const { strict: assert } = require("node:assert");
const { test } = require("node:test");
const { chatDraft, meetupQuery, meetupMatches, chatText } = require("../src/core/solo-handoff.cjs");

const point = { mapId: 1421, x: 0.5, y: 0.6 };

test("a known objective drafts a question without sharing player, waypoint, or channel", () => {
  const pin = { ...point, kind: "objective-area", questTitle: "Arugal's Folly", provenance: { kind: "verified-reference" },
    profileId: "private profile", label: "Dalar Dawnweaver" };
  assert.equal(chatDraft({ pin, mapName: "Silverpine Forest" }),
    "Anyone working on Arugal's Folly in Silverpine Forest? I'd be up for teaming up.");
  assert.equal(chatDraft({ pin: { ...pin, provenance: undefined }, mapName: "Silverpine Forest" }), null);
  assert.equal(chatDraft({ pin: { ...pin, x: 2 }, mapName: "Silverpine Forest" }), null);
  assert.equal(chatDraft({ pin: { ...point, kind: "find", label: "My campsite" }, mapName: "Silverpine Forest" }), null);
});

test("a named reference landmark can draft an editable meetup, while historical creature positions make no spawn claim", () => {
  const landmark = { ...point, kind: "flight", label: "Karos Razok", source: "Reviewed travel reference" };
  assert.equal(chatDraft({ pin: landmark, mapName: "Silverpine Forest" }),
    "Anyone want to meet near Karos Razok in Silverpine Forest?");
  assert.equal(chatDraft({ pin: { ...point, kind: "rare", label: "A rare" }, mapName: "Silverpine Forest" }), null);
  assert.equal(chatText("  Hello\nanyone questing?  "), "Hello anyone questing?");
  assert.equal(chatText("/run something"), null);
});

test("meeting previews require an exact local place and keep ambiguous landmarks separate", () => {
  const query = meetupQuery("Arden whispers: Meet me at Dalar Dawnweaver in Silverpine Forest!");
  assert.deepEqual(query, { name: "Dalar Dawnweaver", zone: "Silverpine Forest" });
  const row = { name: "Dalar Dawnweaver", kind: "npc", zone: "Silverpine Forest", source: "bundled", target: { map: { ...point, label: "Dalar Dawnweaver", npcId: 1938 } } };
  const another = { ...row, zone: "Tirisfal Glades", target: { map: { ...point, mapId: 1420 } } };
  const duplicateService = { ...row, kind: "flight", target: { map: { ...row.target.map, x: 0.501 } } };
  const rows = [row, another, duplicateService, { ...row, name: "Dalaran" }, { ...row, source: "community", zone: "The Barrens" }, { ...row, otherFaction: true }];
  const response = { groups: [{ results: rows }] };
  assert.deepEqual(meetupMatches(query, response), [{ name: row.name, zone: row.zone, map: row.target.map }]);
  assert.equal(meetupMatches({ name: row.name }, response).length, 2);
  assert.deepEqual(meetupMatches({ name: "Dalar", zone: row.zone }, response), []);
  assert.deepEqual(meetupMatches({ name: row.name, zone: row.zone }, { groups: [{ results: [{ ...row, otherFaction: true }] }] }), []);
  assert.deepEqual(meetupQuery("Let's meet outside The Crossroads."), { name: "The Crossroads", zone: null });
  assert.equal(meetupQuery("https://example.com"), null);
});

test("an exact zone can be previewed without inventing a meeting point", () => {
  const row = { name: "Thunder Bluff", kind: "zone", zone: "Thunder Bluff", source: "app", target: { zone: 1456 } };
  assert.deepEqual(meetupMatches(meetupQuery("Meet in Thunder Bluff"), { groups: [{ results: [row] }] }),
    [{ name: "Thunder Bluff", zone: "Thunder Bluff", map: null, mapId: 1456 }]);
});
