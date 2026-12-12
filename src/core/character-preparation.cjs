"use strict";

const { upgradeVerdict, equipmentContext } = require("./boss-loot.cjs");
const { enrichRewards } = require("./knowledge-ipc.cjs");

// Restrict item lookups to the selected character. No equipment or bag scan on
// movement ticks. Store replacements, weight changes and game builds invalidate.
function createComparisons() {
  let cache;
  return function compare(profile, step, gameData, weights, details, now = Date.now()) {
    const build = profile.clientBuild;
    if (!build || !profile.className || !Array.isArray(profile.readiness?.equipment) ||
        (!profile.ledger?.bags?.items?.length && step?.kind !== "turnin")) return {};
    const questId = step?.kind === "turnin" ? step.questId : null;
    const key = JSON.stringify([profile.id, profile.source?.updatedAt, build, weights, questId, profile.ledger?.bags?.seenAt]);
    if (cache?.profile === profile && cache.key === key && now >= cache.at && now-cache.at < 60000)
      return cache.value;

    cache = {profile,key,at:now,value:{}};
    if (gameData.build() !== build) return {};
    const worn = equipmentContext(profile, gameData, weights);
    if (!worn.buildMatches) return {};
    const value = {};
    const bags = profile.ledger?.bags;
    if (bags?.complete && bags.items?.length) {
      const ids = [...new Set(bags.items.map(item => item.id))];
      const found = gameData.items(ids);
      const upgrades = [];
      for (const [i,item] of found.entries()) {
        if (!item || item.id !== ids[i]) continue;
        const result = upgradeVerdict(item, worn);
        if (result.verdict === "upgrade" || result.verdict === "upgrade-later")
          upgrades.push({ name:item.name, level:item.requiredLevel, seen:bags.seenAt,
            later:result.verdict === "upgrade-later", delta:result.delta, reason:result.reasons?.[0],
            replaces:result.replaces?.map(r=>r.name).filter(Boolean).join(" and ") });
      }
      upgrades.sort((a,b)=>Number(a.later)-Number(b.later) || b.delta-a.delta);
      value.bag = upgrades[0];
    }
    if (Number.isSafeInteger(questId)) {
      const record = details(questId);
      if (record?.status === "match" && record.questId === questId && record.rewards?.choices?.length) {
        const copy = { rewards:record.rewards };
        enrichRewards(copy,profile,gameData,weights);
        const pick = copy.rewardPick;
        if (pick?.upgrade && copy.rewards.choices.every(c=>c.details) &&
            upgradeVerdict(copy.rewards.choices[pick.index].details,worn).verdict === "upgrade")
          value.reward = { questId, name:pick.name, reason:pick.reasons[0] };
      }
    }
    cache = {profile,key,at:now,value};
    return value;
  };
}

// Only personal loot observations near the planned stop qualify. A location
// records where the player stood. It says nothing about current spawns.
function gatheringStop(profile, advice, campaign, now) {
  const log = profile.gathering, anchor = advice.nextAction?.where;
  const skills = profile.readiness?.workshop?.professions;
  const saved = Date.parse(profile.source?.updatedAt);
  if (!anchor || !profile.clientBuild || !log?.recording || log.status !== "available" ||
      !skills?.complete || ![saved,Date.parse(skills.observedAt)].every(at=>at<=now && now-at<7*86400000) ||
      !["game-waypoint","verified-turn-in","recorded-objective"].includes(advice.nextAction.evidence) ||
      advice.expedition?.wrapUp || (advice.living?.live && !advice.living.trip?.optional)) return null;
  const lines = new Set(skills.items.map(skill=>skill.skillLineId));
  const methods = new Set();
  if (lines.has(182)) methods.add("herbalism");
  if (lines.has(186)) methods.add("mining");
  const needs = campaign?.profileId === profile.id ? campaign.supplies?.filter(row=>row.shortfall>0) : [];
  let best;
  for (const record of log.records) {
    const at = Date.parse(record.observedAt);
    if (!record.id || !methods.has(record.method) || record.mapId !== anchor.mapId ||
        record.clientBuild !== profile.clientBuild || record.evidence !== "observed-gathering-loot" ||
        !(at<=saved && now-at<30*86400000)) continue;
    const distance = Math.hypot(record.x-anchor.x,record.y-anchor.y);
    if (!(distance < .04)) continue;
    const need = needs?.find(row=>record.itemIds.includes(row.itemId));
    if (best && (best.need && !need || Boolean(best.need) === Boolean(need) && best.distance<=distance)) continue;
    best = {record,need,distance,at};
  }
  if (!best) return null;
  const {record,need,at} = best;
  return {kind:"gather",title:"Near your stop · " + (record.name || record.method), at,
    detail:(need ? "Saved bags short by " + need.shortfall + " × " + need.name + ". " : "") +
      "Your previous gathering spot. Check for a fresh spawn.",
    findId:"find:" + record.id, mapId:record.mapId};
}

function prepare(profile, advice, campaign, items = {}, now = Date.now()) {
  if (!profile?.id || profile.id !== advice?.profileId || advice.status !== "ok" ||
      advice.character?.dead || (advice.living?.live && advice.living.quiet) ||
      advice.automaticPlan?.status === "held" || ["paused","parked"].includes(advice.expedition?.status)) return [];
  const rows = [], step = advice.nextAction;
  const saved = Date.parse(profile.source?.updatedAt);
  const recent = time => Number.isFinite(time) && time <= now && now-time < 7*86400000;
  const basis = items.custom ? "your stat weights" : profile.className + " weights";
  const {reward,bag} = items;
  if (reward && step?.kind === "turnin" && step.questId === reward.questId && recent(saved))
    rows.push({ kind:"reward", title:"Compare " + reward.name + " at turn-in", questId:step.questId,
      detail:[step.questTitle || step.title, reward.reason, "Compared with saved equipment using " + basis].filter(Boolean).join(" · "), at:saved });

  const end = advice.expedition?.endsAt ?? advice.automaticPlan?.endsAt;
  if (advice.expedition?.wrapUp || advice.expedition?.status === "pinned" ||
      advice.automaticPlan?.status === "pinned" || (Number.isFinite(end) && end-now <= 300000) ||
      advice.automaticOptions?.preparation?.page === "guild") return rows;

  const work = campaign?.profileId === profile.id ? campaign.next : null;
  const vendor = work && advice.living?.trip?.stops?.find(stop=>stop.kind === "supply" &&
    campaign?.supplyStops?.some(s=>s.key === stop.key));
  // Keep alt stock and transfers in the explicit campaign view.
  const craft = work?.action?.page === "preparation" && work.kind !== "check-stock" && work.kind !== "review-craft"
    ? {kind:"craft", title:vendor ? "Near your stop · " + vendor.destination : work.title,
        detail:vendor?.detail || work.detail, action:work.action} : null;
  if (craft && (vendor || work.kind === "check-training")) rows.push(craft);
  const gather = !vendor && gatheringStop(profile,advice,campaign,now);
  if (gather) rows.push(gather);
  if (bag && recent(saved) && recent(bag.seen*1000) && bag.seen*1000 <= saved+1000 &&
      (!bag.later || bag.level === profile.level+1))
    rows.push({ kind:"gear", title:(bag.later ? "Level " + bag.level + " gear" : "In your bags") + " · " + bag.name,
      detail:[bag.replaces && "Compare with " + bag.replaces,bag.reason,"Based on " + basis].filter(Boolean).join(" · "), at:bag.seen*1000 });
  if (craft && !rows.includes(craft)) rows.push(craft);

  const t = advice.training, level = advice.character?.liveLevel ?? profile.level;
  const upcoming = t?.upcoming?.find(row=>row.level > level && row.level <= level+2);
  if (Number.isInteger(level) && upcoming?.spells?.length && t.trainer && step?.kind !== "training")
    rows.push({kind:"training",title:"Level " + upcoming.level + " · Check class training",
      detail:"Ask a " + profile.className + " trainer about " + upcoming.spells.slice(0,2).map(s=>s.name).join(" and ") + ". Availability can vary."});
  return rows.slice(0,3);
}

module.exports = { createComparisons, prepare };
