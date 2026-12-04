"use strict";

const { startAutomaticExpedition, updateExpedition, trackStops } = require("./live-expedition.cjs");

const AWAY_MS = 5 * 60_000;
const RECAP_MS = 24 * 60 * 60_000;

function recapChanges(session, previous, log, next, reason, now) {
  const turnedIn = [...new Map(session.completed.filter(stop =>
    !previous.completed.includes(stop) && session.confirmedTurnIns.has(stop.questId) && !previous.confirmed.has(stop.questId))
    .map(stop => [stop.questId, { questId: stop.questId, title: stop.title,
      source: log.liveCompleted?.includes(stop.questId) ? "live" : "saved" }])).values()];
  const readyCount = previous.ready ? session.readyAtCheckpoint.filter(id => !previous.ready.includes(id)).length : 0;
  const nextChanged = Boolean(previous.nextKey && next?.source === "live" && next.key !== previous.nextKey &&
    (turnedIn.some(({ questId }) => previous.nextKey === `quest:${questId}` || previous.nextKey === `hand-in:${questId}`) ||
      (previous.ready && next.kind === "turnin" && !previous.ready.includes(next.questId))));
  return turnedIn.length || readyCount || nextChanged ? { at: now, reason, turnedIn: turnedIn.slice(0, 3), readyCount, nextChanged } : null;
}

class AutomaticPlan {
  #active = null;
  #switched = false;

  constructor(checkpoints, { now = Date.now } = {}) {
    this.checkpoints = checkpoints;
    this.now = now;
  }

  select(id) {
    if (this.#active === id) return;
    this.#switched ||= this.#active !== null;
    this.#active = id;
  }

  noteUnavailable(id, owner) {
    const entry = this.checkpoints.get(id);
    if (entry?.owner === owner && !entry.session.held) entry.awaySince ??= this.now();
  }

  update(id, owner, advice, plan, { live, pinnedQuest = null, linkedQuest }) {
    if (!id || advice.status !== "ok") return null;
    this.select(id);
    let entry = this.checkpoints.get(id);
    if (entry?.owner !== owner) entry = null;
    if (!entry && !live) return null;
    const now = this.now();
    const session = entry?.session ?? startAutomaticExpedition(advice);
    const pin = pinnedQuest != null && plan.recommendations.find(step => step.questId === pinnedQuest);
    const currentQuests = live ? new Set([...(advice.log.active || []), ...(advice.log.ready || [])].map(quest => quest.id)) : null;
    const confirmed = step => step && !(step.source === "live" && currentQuests?.has(step.questId)) &&
      (session.confirmedTurnIns.has(step.questId) || session.completed.some(stop => stop.key === step.key));
    const remaining = () => plan.recommendations.filter(step => !confirmed(step));
    const fallback = steps => (pin && steps.includes(pin) ? pin : steps.find(step => step.key === session.nextKey) || steps[0]) || null;
    if (session.held || !live) {
      if (!(advice.character.live && advice.log.live)) this.noteUnavailable(id, owner);
      const recommendations = remaining();
      return {
        automatic: true,
        status: session.held ? "held" : advice.character.live && advice.log.live ? "waiting-live" : "saved",
        next: fallback(recommendations), stops: [], completed: session.completed, progress: session.progress, recommendations, catchUp: null,
      };
    }
    let reason = null;
    if (entry && this.#switched) reason = "switched";
    else if (entry?.restored && !entry.checkedReturn) reason = "reopened";
    else if (entry?.awaySince != null && now - entry.awaySince >= AWAY_MS) reason = "returned";
    this.#switched = false;
    const previous = reason ? { completed: session.completed, confirmed: new Set(session.confirmedTurnIns),
      ready: session.readyAtCheckpoint, nextKey: session.nextKey } : null;
    const previousProgress = session.progress;
    session.readyAtCheckpoint = [...new Set((advice.log.ready || []).map(quest => quest.id))].sort((a, b) => a - b);
    const mapId = pin?.where?.mapId ?? advice.character.position.mapId;
    const candidates = plan.recommendations.filter(step =>
      step.where?.mapId === mapId && ["turnin", "objective"].includes(step.kind));
    const route = updateExpedition(session, advice, candidates, { pinnedQuest, linkedQuest });
    const recommendations = remaining();
    const separatePin = pin && !confirmed(pin) && route.next?.questId !== pinnedQuest;
    const next = separatePin ? pin : route.next ?? fallback(recommendations);
    if (next?.source === "live" && currentQuests.has(next.questId) && ["turnin", "objective"].includes(next.kind)) {
      if (!session.tracked.has(next.key)) trackStops(session, [next]);
      session.nextKey = next.key;
    }
    if (session.catchUp && (session.catchUp.at > now || now - session.catchUp.at >= RECAP_MS || (!reason && previousProgress !== session.progress))) {
      session.catchUp = null;
    }
    if (reason) session.catchUp = recapChanges(session, previous, advice.log, next, reason, now) || session.catchUp;
    if (entry) {
      entry.checkedReturn = true;
      entry.awaySince = null;
    }
    try {
      if (entry) this.checkpoints.checkpoint(id);
      else {
        entry = { owner, session };
        this.checkpoints.set(id, entry);
      }
    } catch { /* Fresh advice remains available and the checkpoint can retry. */ }
    const nextAction = route.next === next && next ? { ...next, automaticRoute: true } : next;
    const catchUp = session.catchUp ? { reason: session.catchUp.reason, turnedIn: session.catchUp.turnedIn,
      readyCount: session.catchUp.readyCount, nextChanged: session.catchUp.nextChanged } : null;
    return { ...route, automatic: true, next: nextAction,
      ...(separatePin ? { status: "pinned", stops: [] } : route.next ? { stops: [nextAction, ...route.stops.slice(1)] } : {}),
      recommendations, restored: Boolean(entry?.restored), catchUp };
  }

  pause(id, owner, held) {
    const entry = this.checkpoints.get(id);
    if (!entry || entry.owner !== owner) return false;
    this.checkpoints.set(id, { ...entry, session: { ...entry.session, held } });
    return true;
  }

  dismissCatchUp(id, owner) {
    const entry = this.checkpoints.get(id);
    if (!entry || entry.owner !== owner || !entry.session.catchUp) return false;
    this.checkpoints.set(id, { ...entry, session: { ...entry.session, catchUp: null } });
    return true;
  }
}

module.exports = { AutomaticPlan };
