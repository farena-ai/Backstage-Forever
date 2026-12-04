"use strict";

const fs = require("node:fs");
const { isDeepStrictEqual } = require("node:util");
const { atomic } = require("./store.cjs");
const { DURATIONS } = require("./live-expedition.cjs");
const { validOutlineIds } = require("./expedition-outline.cjs");

const MAX_SESSIONS = 20;
const MAX_HISTORY = 40;
// Allow the fully supported saved quest history plus one complete set of live turn-in pages.
const MAX_QUEST_IDS = 20_090;
const MAX_READY_QUESTS = 90;
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_TIMESTAMP = 253402300799999;
const safeText = (text, length) => typeof text === "string" && text.length > 0 && text.length <= length && !/[\x00-\x1f\x7f]/.test(text);
const positiveId = id => Number.isSafeInteger(id) && id > 0 && id <= 2147483647;
const stamp = time => Number.isSafeInteger(time) && time >= 0 && time <= MAX_TIMESTAMP;
const cleanMapId = id => positiveId(id) ? id : null;

function validOwner(owner) {
  if (!safeText(owner, 1250)) return false;
  try {
    const ids = JSON.parse(owner);
    return Array.isArray(ids) && ids.length === 2 && JSON.stringify(ids) === owner &&
      (ids[0] === null || safeText(ids[0], 200)) &&
      (ids[1] === null || (typeof ids[1] === "string" && /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,8}$/.test(ids[1])));
  } catch { return false; }
}

function stopIdentity(stop) {
  if (!safeText(stop?.title, 240) || !safeText(stop.key, 120)) return null;
  const { key, kind, title } = stop;
  if (kind === "objective" || kind === "turnin") {
    if (!positiveId(stop.questId) || key !== `${kind === "objective" ? "quest" : "hand-in"}:${stop.questId}`) return null;
    return { key, kind, title, questId: stop.questId };
  }
  if (stop.manual === true && ((kind === "repair" && /^repair:[1-9]\d{0,9}$/.test(key)) ||
      (kind === "training" && /^train:[1-9]\d{0,2}:.+$/.test(key)))) return { key, kind, title, manual: true };
  return null;
}

function cleanStops(stops) {
  const cleaned = new Map();
  for (const raw of Array.isArray(stops) ? stops.slice(-MAX_HISTORY) : []) {
    const stop = stopIdentity(raw);
    if (stop) cleaned.set(stop.key, stop);
  }
  return [...cleaned.values()];
}

function cleanIds(ids) {
  return Array.isArray(ids) ? [...new Set(ids.slice(-MAX_QUEST_IDS).filter(positiveId))] : [];
}

function cleanProgress(progress, completed, turnIns) {
  const { questId: id, title, source } = progress || {};
  if (!["live", "saved"].includes(source) || !turnIns.includes(id) || !safeText(title, 240)) return null;
  // A persisted progress explanation must refer to an actual retained completion.
  return completed.some(stop => stop.questId === id && stop.title === title) ? { questId: id, title, source } : null;
}

function cleanReady(ids) {
  return Array.isArray(ids) ? [...new Set(ids.slice(0, MAX_READY_QUESTS).filter(positiveId))].sort((a, b) => a - b) : null;
}

function cleanCatchUp(raw, completed, turnIns) {
  if (!raw || !stamp(raw.at) || !["returned", "reopened", "switched"].includes(raw.reason)) return null;
  const turnedIn = [...new Map((Array.isArray(raw.turnedIn) ? raw.turnedIn.slice(0, 3) : [])
    .map(progress => cleanProgress(progress, completed, turnIns)).filter(Boolean).map(progress => [progress.questId, progress])).values()];
  const readyCount = Number.isSafeInteger(raw.readyCount) && raw.readyCount >= 0 && raw.readyCount <= MAX_READY_QUESTS ? raw.readyCount : 0;
  const nextChanged = raw.nextChanged === true && Boolean(readyCount || turnedIn.length);
  return readyCount || turnedIn.length ? { at: raw.at, reason: raw.reason, turnedIn, readyCount, nextChanged } : null;
}

function cleanRecord(raw, now, automatic) {
  const s = raw?.session;
  const fullEndsAt = stamp(s?.fullEndsAt) && s.fullEndsAt > s.endsAt ? s.fullEndsAt : null;
  const deadline = fullEndsAt ?? s?.endsAt;
  if (!validOwner(raw?.owner) || !stamp(s?.seenSave)) return null;
  if (automatic ? s.automatic !== true || s.minutes !== null || s.endsAt !== null || s.repairs !== false
    : !DURATIONS.includes(s.minutes) || typeof s.repairs !== "boolean" ||
      !stamp(s.endsAt) || deadline <= now || deadline > now + s.minutes * 60_000) return null;
  const alreadyCompleted = cleanIds(s.alreadyCompleted), baseline = new Set(alreadyCompleted);
  const confirmedTurnIns = cleanIds(s.confirmedTurnIns).filter(id => !baseline.has(id));
  const completed = cleanStops(s.completed);
  const done = new Set(completed.map(stop => stop.key));
  const tracked = cleanStops(s.tracked).filter(stop => !done.has(stop.key) && !baseline.has(stop.questId));
  const nextKey = tracked.some(stop => stop.key === s.nextKey) ? s.nextKey : null;
  const fullNextKey = tracked.some(stop => stop.key === s.fullNextKey) ? s.fullNextKey : null;
  const detourQuest = positiveId(s.detourQuest) && tracked.some(stop => stop.key === `hand-in:${s.detourQuest}`) ? s.detourQuest : null;
  const detourReturnKey = tracked.some(stop => stop.key === s.detourReturnKey) ? s.detourReturnKey : null;
  const progress = cleanProgress(s.progress, completed, confirmedTurnIns);
  return { owner: raw.owner, session: { minutes: s.minutes, repairs: s.repairs, endsAt: s.endsAt, seenSave: s.seenSave,
    alreadyCompleted, confirmedTurnIns, completed, tracked, nextKey, progress, lastLiveMapId: cleanMapId(s.lastLiveMapId),
    ...(fullEndsAt && { fullEndsAt, fullNextKey }),
    ...(!automatic && validOutlineIds(s.outline) && { outline: [...s.outline] }),
    ...(automatic && { automatic: true, held: s.held === true, readyAtCheckpoint: cleanReady(s.readyAtCheckpoint),
      catchUp: cleanCatchUp(s.catchUp, completed, confirmedTurnIns) }),
    ...(detourQuest && { detourQuest, detourReturnKey, ...(s.opportunityOnly === true && { opportunityOnly: true }) }) } };
}

function hydrate(record) {
  const { lastLiveMapId, ...s } = record.session;
  return { owner: record.owner, restored: true, session: { ...s,
    alreadyCompleted: new Set(s.alreadyCompleted), confirmedTurnIns: new Set(s.confirmedTurnIns),
    completed: s.completed.map(stop => ({ ...stop })), tracked: new Map(s.tracked.map(stop => [stop.key, { ...stop }])),
    progress: s.progress && { ...s.progress }, liveMap: lastLiveMapId, nextChoice: null } };
}

function snapshot(entry, old) {
  const s = entry.session;
  // These sets only receive additions. Reuse their bounded snapshots on ordinary planner reads.
  const alreadyCompleted = old?.session.alreadyCompleted || cleanIds([...s.alreadyCompleted]);
  const confirmedTurnIns = old?.session.confirmedTurnIns.length === s.confirmedTurnIns.size
    ? old.session.confirmedTurnIns : cleanIds([...s.confirmedTurnIns]);
  const completed = cleanStops(s.completed);
  const tracked = cleanStops([...s.tracked.values()]);
  return { owner: entry.owner, session: { minutes: s.minutes, repairs: s.repairs, endsAt: s.endsAt, seenSave: s.seenSave,
    alreadyCompleted, confirmedTurnIns, completed, tracked, nextKey: s.nextKey,
    ...(s.fullEndsAt && { fullEndsAt: s.fullEndsAt, fullNextKey: s.fullNextKey ?? null }),
    ...(!s.automatic && validOutlineIds(s.outline) && { outline: [...s.outline] }),
    ...(s.automatic && { automatic: true, held: s.held === true, readyAtCheckpoint: cleanReady(s.readyAtCheckpoint),
      catchUp: cleanCatchUp(s.catchUp, completed, confirmedTurnIns) }),
    ...(s.detourQuest && { detourQuest: s.detourQuest, detourReturnKey: s.detourReturnKey ?? null,
      ...(s.opportunityOnly === true && { opportunityOnly: true }) }),
    progress: cleanProgress(s.progress, completed, confirmedTurnIns),
    // The map ID only detects a zone change against the next matching live frame.
    lastLiveMapId: cleanMapId(s.liveMap) } };
}

/** Local checkpoint of the itinerary, with fresh navigation rebuilt from matching-character advice. */
class ExpeditionStore {
  #entries = new Map();
  #records = new Map();
  #dirty = false;

  constructor({ file, now = Date.now, write = atomic, automatic = false }) {
    Object.assign(this, { file, now, write, automatic });
    this.capacity = automatic ? 100 : MAX_SESSIONS;
    try {
      const meta = fs.statSync(file);
      this.#dirty = true;
      if (!meta.isFile() || meta.size > (automatic ? 64 * 1024 * 1024 : MAX_BYTES)) return;
      const parsed = JSON.parse(fs.readFileSync(file, "utf8"));
      if (parsed?.version !== 1 || !Array.isArray(parsed.entries)) return;
      const timestamp = now();
      for (const pair of parsed.entries.slice(-this.capacity)) {
        if (!Array.isArray(pair) || pair.length !== 2 || !safeText(pair[0], 100) || this.#records.has(pair[0])) continue;
        const record = cleanRecord(pair[1], timestamp, automatic);
        if (!record) continue;
        this.#records.set(pair[0], record);
        this.#entries.set(pair[0], hydrate(record));
      }
      this.#dirty = !isDeepStrictEqual(parsed.entries, [...this.#records]);
    } catch { /* A missing or damaged checkpoint is safe to ignore. */ }
  }

  #save(records) {
    try { this.write(this.file, JSON.stringify({ version: 1, entries: [...records] })); }
    catch (cause) { throw new Error("The desktop could not save the expedition. Try again.", { cause }); }
    this.#records = records;
    this.#dirty = false;
  }

  #retireInvalid(owners) {
    const now = this.now(), records = new Map(this.#records);
    for (const [id, entry] of this.#entries) {
      if ((entry.session.automatic || now < (entry.session.fullEndsAt ?? entry.session.endsAt)) &&
          (!owners || owners.get(id) === entry.owner)) continue;
      this.#entries.delete(id);
    }
    for (const id of records.keys()) if (!this.#entries.has(id)) records.delete(id);
    if (this.#dirty || records.size !== this.#records.size) this.#save(records);
  }

  retain(owners) { this.#retireInvalid(owners); }

  get(id) {
    try { this.#retireInvalid(); } catch { /* An expired session stays retired while the disk write is retried. */ }
    return this.#entries.get(id);
  }

  set(id, entry) {
    const records = new Map([...this.#records].filter(([key]) => this.#entries.has(key)));
    records.set(id, snapshot(entry));
    if (records.size > this.capacity) records.delete(records.keys().next().value);
    this.#save(records);
    this.#entries.set(id, entry);
    for (const key of this.#entries.keys()) if (!records.has(key)) this.#entries.delete(key);
  }

  checkpoint(id) {
    const entry = this.#entries.get(id);
    if (!entry) return;
    const previous = this.#records.get(id), record = snapshot(entry, previous);
    if (isDeepStrictEqual(previous, record)) return;
    const records = new Map([...this.#records].filter(([key]) => this.#entries.has(key)));
    records.set(id, record);
    this.#save(records);
  }

  delete(id) {
    if (!this.#records.has(id)) return;
    const records = new Map([...this.#records].filter(([key]) => key !== id && this.#entries.has(key)));
    this.#save(records);
    this.#entries.delete(id);
  }

  clear() {
    if (this.#dirty || this.#records.size) this.#save(new Map());
    this.#entries.clear();
  }
}

module.exports = { ExpeditionStore };
