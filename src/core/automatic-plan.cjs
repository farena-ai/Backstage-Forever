"use strict";

const { startAutomaticExpedition, updateExpedition, trackStops } = require("./live-expedition.cjs");

class AutomaticPlan {
  constructor(checkpoints) {
    this.checkpoints = checkpoints;
  }

  update(id, owner, advice, plan, { live, pinnedQuest = null }) {
    if (!id || advice.status !== "ok") return null;
    let entry = this.checkpoints.get(id);
    if (entry?.owner !== owner) entry = null;
    if (!entry && !live) return null;
    const session = entry?.session ?? startAutomaticExpedition(advice);
    const pin = pinnedQuest != null && plan.recommendations.find(step => step.questId === pinnedQuest);
    const currentQuests = live ? new Set([...(advice.log.active || []), ...(advice.log.ready || [])].map(quest => quest.id)) : null;
    const confirmed = step => step && !(step.source === "live" && currentQuests?.has(step.questId)) &&
      (session.confirmedTurnIns.has(step.questId) || session.completed.some(stop => stop.key === step.key));
    const remaining = () => plan.recommendations.filter(step => !confirmed(step));
    const fallback = steps => (pin && steps.includes(pin) ? pin : steps.find(step => step.key === session.nextKey) || steps[0]) || null;
    if (session.held || !live) {
      const recommendations = remaining();
      return {
        automatic: true,
        status: session.held ? "held" : advice.character.live && advice.log.live ? "waiting-live" : "saved",
        next: fallback(recommendations), stops: [], completed: session.completed, progress: session.progress, recommendations,
      };
    }
    const mapId = pin?.where?.mapId ?? advice.character.position.mapId;
    const candidates = plan.recommendations.filter(step =>
      step.where?.mapId === mapId && ["turnin", "objective"].includes(step.kind));
    const route = updateExpedition(session, advice, candidates, { pinnedQuest });
    const recommendations = remaining();
    const separatePin = pin && !confirmed(pin) && route.next?.questId !== pinnedQuest;
    const next = separatePin ? pin : route.next ?? fallback(recommendations);
    if (next?.source === "live" && currentQuests.has(next.questId) && ["turnin", "objective"].includes(next.kind)) {
      if (!session.tracked.has(next.key)) trackStops(session, [next]);
      session.nextKey = next.key;
    }
    try {
      if (entry) this.checkpoints.checkpoint(id);
      else {
        entry = { owner, session };
        this.checkpoints.set(id, entry);
      }
    } catch { /* Fresh advice remains available and the checkpoint can retry. */ }
    const nextAction = route.next === next && next ? { ...next, automaticRoute: true } : next;
    return { ...route, automatic: true, next: nextAction,
      ...(separatePin ? { status: "pinned", stops: [] } : route.next ? { stops: [nextAction, ...route.stops.slice(1)] } : {}),
      recommendations, restored: Boolean(entry?.restored) };
  }

  pause(id, owner, held) {
    const entry = this.checkpoints.get(id);
    if (!entry || entry.owner !== owner) return false;
    this.checkpoints.set(id, { ...entry, session: { ...entry.session, held } });
    return true;
  }
}

module.exports = { AutomaticPlan };
