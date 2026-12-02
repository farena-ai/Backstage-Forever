"use strict";

const { parts, usable } = require("./build-compat.cjs");
const { flightNotice } = require("./forever-hotfixes.cjs");

const MAX_ROUTES = 30;
const MAX_SAMPLES = 5;
const MAX_AGE = 30 * 86400;
const validId = value => Number.isSafeInteger(value) && value >= 1 && value <= 2147483647;
const bounded = (value, min, max) => Number.isSafeInteger(value) && value >= min && value <= max;

// Invalid optional timings never invalidate the flight-point list or Hearthstone.
function normalizeTimings(rows, through) {
  if (!Array.isArray(rows) || !rows.length || rows.length > MAX_ROUTES) return null;
  const seen = new Set();
  const out = [];
  for (const row of rows) {
    if (!row || !validId(row.from) || !validId(row.to) || row.from === row.to || !parts(row.build) ||
        !Array.isArray(row.samples) || !row.samples.length || row.samples.length > MAX_SAMPLES) return null;
    const key = `${row.from}>${row.to}`;
    if (seen.has(key)) return null;
    seen.add(key);
    const samples = [];
    for (const sample of row.samples) {
      if (!sample || !bounded(sample.at, 1, through) || !bounded(sample.seconds, 5, 3600) ||
          (samples.length && sample.at <= samples.at(-1).at)) return null;
      samples.push({ at: sample.at, seconds: sample.seconds });
    }
    out.push({ from: row.from, to: row.to, build: row.build, samples });
  }
  return out.sort((a, b) => a.from - b.from || a.to - b.to);
}

function ownedTimings(profile) {
  if (profile?.source?.kind !== "wow-addon" || !parts(profile.clientBuild)) return [];
  const snapshotTime = Math.floor(Date.parse(profile.source.updatedAt) / 1000);
  const through = Math.min(snapshotTime, profile.travel?.seenAt);
  if (!Number.isSafeInteger(through) || through <= 0) return [];
  return (normalizeTimings(profile.travel?.timings, through) || []).filter(row => usable(row.build, profile.clientBuild));
}

// Equal-second saves cannot establish which personal history came later. Preserve only evidence
// they have in common, including a clear from either save, without changing other travel fields.
function intersectTimings(baseTravel, otherTravel) {
  if (!baseTravel?.timings?.length) return baseTravel;
  const { timings, ...rest } = baseTravel;
  const other = new Map((otherTravel?.timings || []).map(row => [`${row.from}>${row.to}:${row.build}`, row.samples]));
  const shared = [];
  for (const row of timings) {
    const matches = other.get(`${row.from}>${row.to}:${row.build}`) || [];
    const samples = row.samples.filter(sample => matches.some(s => s.at === sample.at && s.seconds === sample.seconds));
    if (samples.length) shared.push({ ...row, samples });
  }
  return shared.length ? { ...rest, timings: shared } : rest;
}

function calibratedTiming(timings, route, now) {
  const from = route.hops[0];
  const to = route.hops.at(-1);
  const row = timings.find(row => row.from === from && row.to === to);
  if (!row || route.source === "worked-out" || !Number.isSafeInteger(now)) return null;
  const notices = route.legs.map(leg => flightNotice(leg.from, leg.to, now * 1000)).filter(Boolean);
  const since = Math.max(now - MAX_AGE, ...notices.map(notice => Date.parse(notice.date) / 1000));
  const observations = row.samples.filter(sample => sample.at >= since && sample.at <= now);
  if (!observations.length) return null;
  const ordered = observations.map(s => s.seconds).sort((a, b) => a - b);
  const count = ordered.length;
  const min = ordered[0];
  const max = ordered.at(-1);
  const median = Math.round((ordered[Math.floor((count - 1) / 2)] + ordered[Math.floor(count / 2)]) / 2);
  // Keep widely scattered times and huge departures from a documented time out of the ranking.
  const consistent = count >= 2 && max - min <= Math.max(12, median * .2);
  const nearReference = route.timing !== "observed" || (median >= route.seconds * .5 && median <= route.seconds * 2);
  return { latestAt: observations.at(-1).at, count, median, min, max,
    referenceSeconds: route.timing === "unknown" ? null : route.seconds, used: consistent && nearReference };
}

module.exports = { normalizeTimings, ownedTimings, calibratedTiming, intersectTimings };
