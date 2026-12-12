"use strict";

const { MAP_NAMES } = require("./map-names.cjs");

const ID = /^[0-9a-f]{24}$/u;
const NAME = /^[\p{L}\p{M}]{2,24}$/u;
const REALM = /^[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N} '’-]{0,39}$/u;
const ACTIONS = new Map([
  ["browse", []], ["publish", ["consent", "questId"]], ["dismiss", ["id"]],
  ["remove", ["id"]], ["block", ["id"]], ["report", ["id", "reason"]],
]);
const REASONS = new Set(["spam", "harassment", "wrong-objective"]);
const supportedMap = (id) => Number.isSafeInteger(id) && id >= 1411 && id <= 1458 &&
  id !== 1414 && id !== 1415 && Object.hasOwn(MAP_NAMES, id);
const positiveId = n => Number.isSafeInteger(n) && n > 0;
const matches = (value, pattern) => typeof value === "string" && pattern.test(value);

function row(value, at) {
  if (!matches(value?.id, ID) || !positiveId(value.questId) || !supportedMap(value.mapId) ||
      !matches(value.contact, NAME) || !matches(value.realm, REALM) ||
      !Number.isSafeInteger(value.expiresAt) || value.expiresAt <= at || value.expiresAt > at + 25 * 60_000 ||
      typeof value.title !== "string" || !value.title || value.title.length > 160) return null;
  const { id, questId, title, mapId, contact, realm, expiresAt } = value;
  return { ...(["mentor","learner"].includes(value.purpose) ? { purpose:value.purpose } : {}), id, questId, title, mapId, contact, realm, expiresAt };
}

function createSoloNoticeHandler({ community, getProfile, getQuestIds, enabled, now = Date.now }) {
  const dismissed = new Map();
  let dismissInstall = null;
  return async function soloNotice(action, input, ...extra) {
    if (!enabled) return { status: "unavailable" };
    if (community.forgetting) return { status: "busy" };
    if (community.settings.blocked) return { status: "blocked" };
    const purpose = action === "publish" && Object.hasOwn(input ?? {}, "purpose");
    const additional = purpose ? [...ACTIONS.get(action), "purpose"] : ACTIONS.get(action);
    const profile = getProfile();
    const faction = profile?.faction?.toLowerCase();
    if (!additional || extra.length || !input || typeof input !== "object" || Array.isArray(input) ||
        Object.keys(input).length !== additional.length + 2 || !additional.every(key => Object.hasOwn(input, key)) ||
        !profile || input.profileId !== profile.id || profile.source?.kind !== "wow-addon" || !matches(profile.realm, REALM) ||
        !["alliance", "horde"].includes(faction) || !supportedMap(input.mapId)) {
      return { status: "invalid" };
    }
    const installId = community.settings.installId;
    if (dismissInstall !== installId) { dismissInstall = installId; dismissed.clear(); }
    for (const [id, expiresAt] of dismissed) if (expiresAt <= now()) dismissed.delete(id);
    const body = { schema: 1, installId, action, realm: profile.realm, faction, mapId: input.mapId };
    if (action === "publish") {
      if (input.consent !== true || !positiveId(input.questId) || !matches(profile.name, NAME) || !getQuestIds(profile)?.has(input.questId)) return { status: "invalid" };
      if (purpose && !["mentor","learner"].includes(input.purpose)) return {status:"invalid"};
      if (purpose) body.purpose = input.purpose;
      Object.assign(body, { consent: true, contact: profile.name, questId: input.questId });
    } else if (action !== "browse") {
      if (!matches(input.id, ID)) return { status: "invalid" };
      if (action === "dismiss") {
        if (dismissed.size >= 150) dismissed.delete(dismissed.keys().next().value);
        dismissed.set(input.id, now() + 20 * 60_000);
        return { status: "ok" };
      }
      body.id = input.id;
      if (action === "report") {
        if (!REASONS.has(input.reason)) return { status: "invalid" };
        body.reason = input.reason;
      }
    }
    try {
      const result = await community.requestSoloNotice(body);
      if (result.status === 404) return { status: action === "browse" || action === "publish" ? "unavailable" : "gone" };
      if (result.status === 403) return { status: "blocked" };
      if (result.status === 429) return { status: "busy" };
      if (result.status === 400 || result.status === 409) return { status: "invalid" };
      if (result.status >= 300 || result.json?.ok !== true) return { status: "offline" };
      if (getProfile()?.id !== profile.id || community.settings.installId !== installId) return { status: "invalid" };
      const at = now(), notices = Array.isArray(result.json.notices) ? result.json.notices.slice(0, 30) : [];
      return { status: "ok", mine: row(result.json.mine, at),
        notices: notices.map(value => row(value, at)).filter(value => value?.mapId === input.mapId && !dismissed.has(value.id)) };
    } catch (error) {
      return { status: error?.code === "busy" ? "busy" : "offline" };
    }
  };
}

module.exports = { createSoloNoticeHandler };
