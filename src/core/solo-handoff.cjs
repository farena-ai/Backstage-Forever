"use strict";

(() => {
  const QUEST_PINS = new Set(["quest-turnin", "quest-objective", "objective-area"]);
  const LANDMARK_PINS = new Set(["town", "flight", "npc", "vendor", "profession-trainer", "class-trainer"]);
  const MATCH_KINDS = new Set(["npc", "flight", "object"]);
  const QUEST_EVIDENCE = new Set(["verified-turn-in", "game-waypoint", "recorded-objective"]);
  const CHAT_LIMIT = 240;
  const plain = (s) => typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/gu, " ").replace(/\s+/gu, " ").trim() : "";
  const norm = (s) => plain(s).normalize("NFKC").toLowerCase().replace(/[’']/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const point = (p) => Number.isSafeInteger(p?.mapId) && p.mapId > 0 && [p.x, p.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
  const landmarkName = (s) => {
    const value = plain(s);
    return value && value.length <= 80 && /^[\p{L}\p{N}][\p{L}\p{N}\p{M} .'’\-–:,&()]*$/u.test(value) ? value : null;
  };

  function chatText(input) {
    const value = plain(input);
    return value && !value.startsWith("/") && !value.includes("|") && value.length <= CHAT_LIMIT ? value : null;
  }

  function chatDraft({ pin, goal, mapName } = {}) {
    if (!point(pin) || pin.otherFaction || pin.community) return null;
    const zone = landmarkName(mapName);
    if (!zone || /^Map \d+$/u.test(zone)) return null;
    if (QUEST_PINS.has(pin.kind) && pin.status !== "available") {
      const trusted = QUEST_EVIDENCE.has(goal?.evidence) || pin.source === "Your quest log + reference" ||
        pin.provenance?.kind === "verified-reference";
      const quest = landmarkName(pin.questTitle || goal?.title || pin.sub?.replace(/^Turn in: /u, ""));
      return trusted && quest ? chatText(`Anyone working on ${quest} in ${zone}? I'd be up for teaming up.`) : null;
    }
    const label = landmarkName(pin.label);
    const placed = pin.provenance?.kind === "verified-reference" || pin.source === "Reviewed travel reference" ||
      (pin.source === "Efficient Games, CC BY 4.0" && !!pin.build);
    return LANDMARK_PINS.has(pin.kind) && placed && label ? chatText(`Anyone want to meet near ${label} in ${zone}?`) : null;
  }

  function meetupQuery(reply) {
    const value = plain(reply);
    if (!value || value.length > 500 || /[|\/]/u.test(value)) return null;
    const place = value
      .replace(/^(?:\[[^\]]{1,35}\]|[\p{L}\p{N}'’-]+) whispers:\s*/iu, "")
      .replace(/^(?:(?:let['’]s\s+)?meet(?:\s+(?:me|us))?|i['’]ll be)\s+(?:at|near|by|outside|in)\s+/iu, "")
      .replace(/[.!?]+$/u, "").trim();
    const parts = place.match(/^(.+?)\s+in\s+(.+)$/iu);
    const name = landmarkName(parts ? parts[1] : place);
    const zone = parts ? landmarkName(parts[2]) : null;
    return name && (!parts || zone) ? { name, zone } : null;
  }

  function meetupMatches(query, response) {
    if (!query?.name) return [];
    const name = norm(query.name), zone = norm(query.zone);
    const places = new Map();
    for (const group of response?.groups || []) for (const row of group.results || []) {
      if (row.otherFaction || norm(row.name) !== name || (zone && norm(row.zone) !== zone)) continue;
      const knownZone = row.kind === "zone" && row.source === "app" &&
        Number.isSafeInteger(row.target?.zone) && row.target.zone > 0;
      const map = row.target?.map;
      if (knownZone) {
        places.set(`zone:${row.target.zone}`, { name: row.name, zone: row.zone, map: null, mapId: row.target.zone });
      } else if (MATCH_KINDS.has(row.kind) && row.source === "bundled" && point(map)) {
        const key = Number.isSafeInteger(map.npcId) ? `${map.mapId}:npc:${map.npcId}` : `${map.mapId}:${map.x}:${map.y}`;
        if (!places.has(key)) places.set(key, { name: row.name, zone: row.zone, map });
      }
    }
    return [...places.values()];
  }

  const api = { chatDraft, meetupQuery, meetupMatches, chatText, CHAT_LIMIT };
  if (typeof module !== "undefined") module.exports = api;
  else window.SoloHandoffModel = api;
})();
