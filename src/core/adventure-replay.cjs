"use strict";

(() => {
  const FIRSTS = { dungeon: "First dungeon visit", flight: "First flight", mount: "First mount", rested: "First rested experience", group: "First group", hearth: "First hearthstone use" };
  const coordinate = value => Number.isFinite(value) && value >= 0 && value <= 1;

  function buildReplay(profile, atlas) {
    if (profile?.source?.kind !== "wow-addon") return [];
    const cutoff = Date.parse(profile.source.updatedAt);
    const rows = [];
    const trail = (atlas?.visitSegments(profile.id) || []).slice().sort((a, b) => a.firstAt - b.firstAt);
    for (const [i, segment] of trail.entries()) {
      const { mapId, firstAt, points } = segment;
      const last = points.at(-1);
      rows.push({ kind: "visit", at: firstAt, mapId, gap: i > 0,
        trail: points,
        point: last && coordinate(last[0]) && coordinate(last[1]) ? { mapId, x: last[0], y: last[1] } : null });
    }
    const observed = time => Number.isSafeInteger(time) && time > 0 && time <= cutoff;
    const seen = new Set();
    for (const q of profile.history?.recent || []) {
      const at = q.completedAt * 1000, key = `${q.id}:${at}`;
      if (!observed(at) || seen.has(key)) continue;
      seen.add(key);
      rows.push({ kind: "quest", at, label: q.title, point: null });
    }
    for (const e of profile.journal?.encounters || []) {
      const at = e.at * 1000;
      if (observed(at) && ["party", "raid"].includes(e.instanceType)) rows.push({ kind: "encounter", at, label: e.name, point: null });
    }
    for (const event of profile.journal?.firsts || []) {
      const at = event.at * 1000, label = FIRSTS[event.key];
      if (label && observed(at)) rows.push({ kind: "first", at, label, point: null });
    }
    for (const record of profile.journal?.levels || []) {
      const at = record.at * 1000, level = record.level;
      if (observed(at) && Number.isInteger(level) && level >= 1 && level <= 60)
        rows.push({ kind: "level", at, label: `Level ${level} recorded`, point: null });
    }
    return rows.sort((a, b) => a.at - b.at).slice(-36);
  }

  function buildChapters(timeline, dateKey = at => new Intl.DateTimeFormat("en-CA", { dateStyle: "medium" }).format(at)) {
    const byDate = new Map();
    for (const [index, row] of timeline.entries()) {
      const date = dateKey(row.at);
      const chapter = byDate.get(date) || { date, first: index, mapId: null, visits: 0, levels: 0, turnIns: 0, encounters: 0 };
      if (row.kind === "visit") { chapter.visits++; chapter.mapId ??= row.mapId; }
      if (row.kind === "level") chapter.levels++;
      if (row.kind === "quest") chapter.turnIns++;
      if (row.kind === "encounter") chapter.encounters++;
      byDate.set(date, chapter);
    }
    return [...byDate.values()].slice(-6).reverse();
  }

  if (typeof module === "object" && module.exports) module.exports = { buildReplay, buildChapters };
  else window.AdventureReplayModel = { buildReplay, buildChapters };
})();
