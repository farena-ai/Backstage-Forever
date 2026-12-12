"use strict";
(() => {
  const KEY = "bf-living-atlas-v1";
  const MAX_PROFILES = 20, MAX_MAPS = 16, MAX_POINTS = 300;
  const MAX_TIMELINE_VISITS = 12, MAX_LANDMARKS = 24;
  const GAP_MS = 60000, MIN_MOVEMENT = 0.004;
  const validId = id => typeof id === "string" && id.length > 0 && id.length <= 100;
  const validMap = id => Number.isSafeInteger(id) && id > 0;
  const validCoordinate = n => Number.isFinite(n) && n >= 0 && n <= 1;
  const validTime = n => Number.isSafeInteger(n) && n >= 0 && n <= 1e14;
  const validPoint = p => Array.isArray(p) && validCoordinate(p[0]) && validCoordinate(p[1]) &&
    validTime(p[2]) && typeof p[3] === "boolean";
  const rounded = n => Math.round(n * 10000) / 10000;
  const validLandmark = value => validMap(value?.mapId) && validCoordinate(value.x) && validCoordinate(value.y) &&
    validTime(value.at) && typeof value.label === "string" && value.label.trim() && value.label.length <= 60 && !/[\x00-\x1f\x7f]/.test(value.label);

  // Visit limits count segments, independently for each map. Zero retains the existing point cap.
  const limits = [0,1,3,12];
  function trim(points, limit) {
    if (limit) {
      let visits = 0;
      for (let i=points.length-1;i>=0;i--) {
        if (points[i][3] && ++visits===limit) return points.slice(i);
      }
    }
    return points;
  }

  function pointSource(p) {
    if (p.community) return p.yours ? "Community · also seen by you" : "Community report";
    if (p.kind==="find") return "Your saved find";
    if (p.provenance?.kind==="game-waypoint") return "Game marker";
    if (["quest-turnin","quest-objective"].includes(p.kind)) return "Quest log + reference";
    return "Reference";
  }
  function compareRoutes(mapId, visits, pins, ranked) {
    const finds = pins.filter(p=>p.kind==="find" && !p.community && p.mapId===mapId &&
      ["ore","herb"].includes(p.gather) && Number.isFinite(p.at));
    const rows = visits.filter(v=>v.mapId===mapId && v.points.length>1).map(v=>({
      ...v, count:finds.filter(p=>p.at>=v.firstAt && p.at<=v.lastAt &&
        v.points.some(([x,y])=>Math.hypot(x-p.x,y-p.y)<.018)).length,
    }));
    const best = rows.reduce((a,v)=>v.count>(a?.count||0)?v:a,null);
    const points = [];
    const candidates = ranked.filter(p=>(p.mapId==null || p.mapId===mapId) && validCoordinate(p.x) && validCoordinate(p.y) && p.eligible===true && ["ore","herb"].includes(p.method));
    while (candidates.length && points.length<5) {
      const last=points.at(-1);
      const d=p=>Math.hypot(p.x-last[0],p.y-last[1]);
      if (last) candidates.sort((a,b)=>d(a)-d(b));
      const p=candidates.shift();
      if (last && d(p)>.20) break;
      if (!last || d(p)>.006) points.push([p.x,p.y]);
    }
    return {previous:rows[0]||null,best,recommended:points.length>1?{points}:null};
  }

  // Rank only pins left visible by player filters. No new source of quest or spawn truth.
  function spotlight(pins, {mode="auto",hidden,skills={},items=[],rep=[],gates=[],className,questId,levelFit,gathering,here}={}) {
    if (mode==="off") return [];
    const rows=[];
    for (const p of pins) {
      const method=p.gather || p.kind;
      const gather=["ore","herb"].includes(method);
      if (gather && (skills[method]===-1 || (Number.isInteger(p.skill) && !(skills[method]>=p.skill)))) continue;
      const quest=p.questId && !hidden;
      const scores={
        quests:quest && p.kind!=="quest-giver" ? (questId===p.questId?120:55) : 0,
        leveling:quest && p.kind==="quest-giver" && levelFit ? 46 : 0,
        training:p.kind==="class-trainer" && className && p.sub?.toLowerCase().startsWith(className.toLowerCase()+" ") ? 64 : 0,
        gathering:gather && Number.isInteger(p.skill) && skills[method]>=p.skill ? (gathering===method?105:40) : 0,
        craft:items.length && p.itemIds?.some(i=>items.includes(i)) ? 110 : 0,
        reputation:quest && rep.includes(p.questId) ? 90 : 0,
        dungeon:quest && gates.includes(p.questId) ? 100 : 0,
        explore:["rare","flight","chest"].includes(p.kind)?32:0,
      };
      const score=mode==="auto"?Math.max(...Object.values(scores)):scores[mode];
      if (score>0) rows.push({p,score,range:here ? Math.hypot(p.x-here.x,p.y-here.y) : 0});
    }
    return rows.sort((a,b)=>b.score-a.score || a.range-b.range).slice(0,8).map(row=>row.p);
  }

  function create(storage) {
    let profiles = [];
    let previous = null;
    try {
      const saved = JSON.parse(storage.getItem(KEY));
      if (Array.isArray(saved)) profiles = saved.slice(-MAX_PROFILES)
        .filter(row => validId(row?.id) && Array.isArray(row.maps))
        .map(row => ({
          id: row.id,
          limit: limits.includes(row.limit) ? row.limit : 0,
          enabled: row.enabled === true,
          landmarks: (Array.isArray(row.landmarks) ? row.landmarks : []).slice(-MAX_LANDMARKS).filter(validLandmark),
          maps: row.maps.slice(-MAX_MAPS)
            .filter(map => validMap(map?.id) && Array.isArray(map.points))
            .map(map => ({ id: map.id, points: map.points.slice(-MAX_POINTS).filter(validPoint) })),
        }));
    } catch {}
    const profile = id => profiles.find(row => row.id === id);
    const enabled = id => profile(id)?.enabled === true;
    function save(next) {
      try {
        if (next.length) storage.setItem(KEY, JSON.stringify(next));
        else storage.removeItem(KEY);
        profiles = next;
        return true;
      } catch { return false; }
    }
    function enable(id, value) {
      if (!validId(id)) return false;
      const existing = profile(id);
      if (!existing && profiles.length >= MAX_PROFILES) return false;
      const row = existing || { id, maps: [] };
      previous = null;
      return save([...profiles.filter(entry => entry.id !== id), { ...row, enabled: value === true }]);
    }
    const limit = id => profile(id)?.limit || 0;
    function retain(id, value) {
      if (!validId(id) || !limits.includes(value)) return false;
      const row=profile(id);
      if (!row) return false;
      return save(profiles.map(p=>p!==row?p:{...p,limit:value,
        maps:p.maps.map(m=>({...m,points:trim(m.points,value)}))}));
    }
    function clear(id) {
      previous = null;
      return save(id === undefined ? [] : profiles.map(row => row.id === id ? { ...row, maps: [] } : row));
    }
    function remove(id) {
      if (id === undefined) {
        try {
          for (let i = storage.length - 1; i >= 0; i--) {
            const key = storage.key(i);
            if (key?.startsWith("bf-world-map-explored-v1:")) storage.removeItem(key);
          }
        } catch {}
        return clear();
      }
      previous = null;
      return save(profiles.filter(row => row.id !== id));
    }
    const points = (id, mapId) => profile(id)?.maps.find(map => map.id === mapId)?.points || [];
    function record(id, mapId, position, at = Date.now()) {
      if (!enabled(id) || !validMap(mapId) || !validCoordinate(position?.x) || !validCoordinate(position?.y) || !validTime(at)) {
        previous = null;
        return false;
      }
      const startsSegment = previous?.id !== id || previous.mapId !== mapId || at < previous.at || at - previous.at > GAP_MS;
      previous = { id, mapId, at };
      const row = profile(id);
      const map = row.maps.find(entry => entry.id === mapId) || { id: mapId, points: [] };
      const last = map.points.at(-1);
      if (!startsSegment && last && Math.hypot(last[0] - position.x, last[1] - position.y) < MIN_MOVEMENT) return false;
      const point = [rounded(position.x), rounded(position.y), at, startsSegment];
      const maps = [...row.maps.filter(entry => entry.id !== mapId),
        { id: mapId, points: trim([...map.points, point].slice(-MAX_POINTS),row.limit) }].slice(-MAX_MAPS);
      return save(profiles.map(entry => entry === row ? { ...row, maps } : entry));
    }
    const visits = id => (profile(id)?.maps || []).filter(map => map.points.length).slice().reverse().map(map => map.id);
    function visitSegments(id, mapId = null) {
      const timeline = [];
      for (const map of profile(id)?.maps || []) {
        if (mapId && map.id!==mapId) continue;
        let segment;
        for (const point of map.points) {
          const [, , at, startsSegment] = point;
          // A capped trail can start midway through a segment.
          if (!segment || startsSegment) {
            segment = { mapId: map.id, firstAt: at, lastAt: at, points: [] };
            timeline.push(segment);
          } else segment.lastAt = at;
          segment.points.push(point.slice(0, 2));
        }
      }
      return timeline.sort((a, b) => b.lastAt - a.lastAt).slice(0, MAX_TIMELINE_VISITS);
    }
    const visitTimeline = id => visitSegments(id).map(({ mapId, firstAt, lastAt }) => ({ mapId, firstAt, lastAt }));
    const landmarks = id => (profile(id)?.landmarks || []).slice().reverse().map(point => ({ ...point }));
    function saveLandmark(id, mapId, position, label, at = Date.now()) {
      if (!validId(id)) return false;
      const point = { mapId, x: position?.x, y: position?.y, label: typeof label === "string" ? label.trim() : null, at };
      if (!validLandmark(point)) return false;
      const old = profile(id);
      if (!old && profiles.length >= MAX_PROFILES) return false;
      const row = old || { id, maps: [], enabled: false };
      const records = (row.landmarks || []).filter(record => record.mapId !== mapId || record.at !== at);
      records.push({ ...point, x: rounded(point.x), y: rounded(point.y) });
      return save([...profiles.filter(other => other !== old), { ...row, landmarks: records.slice(-MAX_LANDMARKS) }]);
    }
    function deleteLandmark(id, mapId, at) {
      const row = profile(id);
      if (!row?.landmarks?.some(point => point.mapId === mapId && point.at === at)) return false;
      return save(profiles.map(other => other === row ? { ...row,
        landmarks: row.landmarks.filter(point => point.mapId !== mapId || point.at !== at) } : other));
    }
    return { compareRoutes, spotlight, pointSource, limit, retain, enabled, enable, clear, remove, record, points, visits, visitTimeline, visitSegments, landmarks, saveLandmark, deleteLandmark,
      breakTrail: () => { previous = null; } };
  }

  if (typeof module === "object" && module.exports) module.exports = { create, compareRoutes, spotlight, pointSource };
  else {
    let storage;
    try { storage = window.localStorage; } catch {}
    window.LivingAtlas = create(storage);
  }
})();
