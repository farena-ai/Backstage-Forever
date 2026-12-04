"use strict";

const { MAP_NAMES } = require("./map-names.cjs");

const FRESH_MS = 2 * 60_000;
const BEFORE_MS = 15 * 60_000;
const AFTER_MS = 30 * 60_000;

function rallyPoint(result) {
  const place = result?.rally?.place;
  if (result?.status !== "open" || !result.mine || !/^[a-f0-9]{64}$/.test(result.rallyRevision || "") ||
      typeof place !== "string" || /[\x00-\x1f\x7f]/.test(place)) return null;
  const match = /^Map ([1-9]\d{0,5}) @ (\d{1,3}(?:\.\d{1,2})?), (\d{1,3}(?:\.\d{1,2})?)$/.exec(place);
  if (!match) return null;
  const mapId = Number(match[1]), x = Number(match[2]) / 100, y = Number(match[3]) / 100;
  return MAP_NAMES[mapId] && x <= 1 && y <= 1 ? { mapId, mapName: MAP_NAMES[mapId], x, y } : null;
}

// These choices are private and in memory. A restarted app asks the player to follow again.
class GuildRallyPlans {
  constructor({ now = Date.now } = {}) {
    this.now = now;
    this.plans = new WeakMap();
  }

  followedEvent(guild) {
    return this.plans.get(guild)?.eventId ?? null;
  }

  begin(guild, eventId) {
    const plan = this.plans.get(guild);
    if (plan?.eventId !== eventId) return null;
    return (plan.pending = {});
  }

  observe(guild, eventId, result, ticket) {
    const plan = this.plans.get(guild);
    if (!ticket || plan?.eventId !== eventId || plan.pending !== ticket) return;
    plan.latest = result;
    plan.seenAt = this.now();
  }

  accept(guild, profileId, event, fresh, expected) {
    if (!profileId || !event?.id || event.cancelled || !Number.isFinite(Date.parse(event.at)) ||
        this.now() > Date.parse(event.at) + AFTER_MS || fresh?.arrived || !rallyPoint(fresh) || fresh.rallyRevision !== expected) return false;
    this.plans.set(guild, { profileId, eventId: event.id, eventAt: event.at, eventTitle: event.title, eventRevision: fresh.revision,
      revision: expected, place: fresh.rally.place, latest: fresh, seenAt: this.now() });
    return true;
  }

  clear(guild, profileId, eventId) {
    const plan = this.plans.get(guild);
    if (!plan || plan.profileId !== profileId || plan.eventId !== eventId) return false;
    return this.plans.delete(guild);
  }

  forProfile(guild, profileId, event, localRevision) {
    const plan = this.plans.get(guild), now = this.now(), start = Date.parse(plan?.eventAt);
    if (!plan || plan.profileId !== profileId || plan.eventId !== event?.id || event.cancelled || !Number.isFinite(start) || now > start + AFTER_MS) return null;
    const { latest } = plan;
    if (latest && (latest.status !== "open" || !latest.mine)) return null;
    const due = now >= start - BEFORE_MS;
    const where = rallyPoint(latest);
    const status = now < plan.seenAt || now - plan.seenAt > FRESH_MS || !latest ? "waiting"
      : !where || latest.rallyRevision !== plan.revision || latest.rally.place !== plan.place || latest.revision !== plan.eventRevision ||
        event.at !== plan.eventAt || (localRevision !== undefined && localRevision !== plan.eventRevision) ? "changed"
      : latest.arrived ? "arrived" : "accepted";
    const step = status === "accepted" ? {
      key: `rally:${event.id}:${plan.revision}`, kind: "rally", title: "Go to the guild meeting point", where,
      evidence: "guild-rally", source: "guild", destination: "Guild meeting point",
      detail: `Meeting point you accepted for ${plan.eventTitle}. Check travel and access in WoW.`,
      reason: "You chose to follow this rally in Guild.",
    } : null;
    const preparation = status === "arrived" ? null : {
      name: plan.eventTitle, page: "guild", evidence: "Guild expedition",
      title: status === "accepted" ? "Guild meeting point accepted" : "Review your guild meeting point",
      detail: status === "waiting" ? "The latest meeting point could not be confirmed yet. Your personal route stays available."
        : status === "changed" ? "The meeting details changed. Open Guild and choose whether to follow the latest point."
        : `Accepted meeting point in ${where.mapName}.`,
    };
    return { status, due, step, preparation };
  }
}

function applyGuildRally(advice, rally, pinnedQuest) {
  if (!rally) return advice;
  const following = { ...advice, rallyFollowing: true };
  if (advice.status !== "ok" || !rally.due || rally.status === "arrived" || advice.character?.dead || advice.automaticPlan?.status === "held") return following;
  const nextAction = rally.step && pinnedQuest == null && !advice.expedition && !advice.loop ? rally.step : advice.nextAction;
  return { ...following, nextAction, opportunity: null, detour: null,
    automaticOptions: { ...advice.automaticOptions, trip: null, shortFinish: null, preparation: rally.preparation } };
}

module.exports = { GuildRallyPlans, rallyPoint, applyGuildRally };
