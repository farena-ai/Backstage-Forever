"use strict";

(() => {
  function rankResources(pins, { mapId, skills = {}, itemIds = [], here = null, build = null, distinct = false }) {
    const wanted = new Set(itemIds);
    const results = [];
    for (const pin of pins) {
      if (pin.mapId !== mapId || ![pin.x, pin.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) continue;
      const method = pin.gather || pin.kind;
      const matches = (pin.itemIds || []).filter(id => wanted.has(id));
      if (wanted.size ? !matches.length : !["herb", "ore"].includes(method)) continue;
      const rank = skills[method];
      const eligible = rank === -1 ? false : Number.isInteger(rank) && Number.isInteger(pin.skill) ? rank >= pin.skill : null;
      results.push({ id: pin.id, label: pin.label, method, x: pin.x, y: pin.y, eligible, rank: rank ?? null, needed: pin.skill ?? null,
        build: pin.provenance?.build || pin.build || null, lastSeen: pin.lastSeen || null, source: pin.source || null,
        matches, availability: "historical" });
    }
    const fitness = row => row.eligible === true ? 0 : row.eligible === false ? 3 : Number.isInteger(row.rank) && row.rank >= 0 ? 1 : 2;
    const mismatch = row => Number(Boolean(build && row.build && build !== row.build));
    const range = row => here ? Math.hypot(row.x - here.x, row.y - here.y) : 0;
    const ranked = results.sort((a, b) => fitness(a) - fitness(b) || mismatch(a) - mismatch(b) || b.matches.length - a.matches.length ||
      String(b.lastSeen ?? "").localeCompare(String(a.lastSeen ?? "")) || range(a) - range(b) || a.id.localeCompare(b.id));
    if (!distinct) return ranked.slice(0, 10);
    const kinds = new Set();
    return ranked.filter(spot => {
      const key = `${spot.method}:${spot.label}`;
      if (kinds.has(key)) return false;
      kinds.add(key);
      return true;
    }).slice(0, 10);
  }

  if (typeof module === "object" && module.exports) module.exports = { rankResources };
  else window.ResourceAtlas = { rankResources };
})();
