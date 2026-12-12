"use strict";

const { buildProfessionCoach } = require("./profession-coach.cjs");
const { legacyPlan } = require("./legacy-planner.cjs");
const { usable } = require("./build-compat.cjs");
const { buildDungeonCampaign } = require("./dungeon-campaign.cjs");
const { MAP_NAMES } = require("./map-names.cjs");
const { pointsNeeded, rewardAmount } = require("./rep-planner.cjs");
const { SIDES, STANDINGS } = require("./ledger.cjs");

const DAY = 86400000;
const SUPPLY_AGE = 7 * DAY;
const ROSTER_AGE = 30 * DAY;
const LIMIT = 4;
const WORKSHOP_KINDS = new Set(["craft-ready", "materials-needed", "profession-cap", "craft-plan"]);
const READY_SOURCES = new Set(["bags", "bank"]);
const VENDOR_LOCATION_SPREAD = .02;

function savedAt(profile, now) {
  const time = Date.parse(profile?.source?.updatedAt);
  return profile?.source?.kind === "wow-addon" && profile.clientBuild && time <= now ? time : null;
}

function recent(at, through, now, window = SUPPLY_AGE) {
  return Number.isFinite(at) && at > 0 && at <= through && now - at <= window;
}

function sameRoster(a, b) {
  return Boolean(a.realm && a.realm === b.realm && a.faction && a.faction === b.faction &&
    usable(a.clientBuild, b.clientBuild));
}

function storageLeads(row, profile, eligible, now, shortfall) {
  const ordered = [...row.ownStorage, ...row.altStock]
    .filter(lead => READY_SOURCES.has(lead.place) && eligible.has(lead.profileId) &&
      recent(lead.seenAt * 1000, eligible.get(lead.profileId), now))
    .sort((a, b) => Number(b.count >= shortfall && shortfall !== null) - Number(a.count >= shortfall && shortfall !== null) ||
      Number(b.profileId === profile.id) - Number(a.profileId === profile.id) ||
      Number(b.complete) - Number(a.complete) || b.seenAt - a.seenAt ||
      Number(a.place !== "bags") - Number(b.place !== "bags") || b.count - a.count || a.name.localeCompare(b.name));
  const shown = new Set();
  const leads = [];
  for (const entry of ordered) {
    if (shown.has(entry.profileId)) continue;
    shown.add(entry.profileId);
    leads.push({ name: entry.name, own: entry.profileId === profile.id, place: entry.place, count: entry.count,
      seenAt: new Date(entry.seenAt * 1000).toISOString(), complete: entry.complete });
    if (leads.length === 2) break;
  }
  return leads;
}

function ingredientPlanner(workshop, profile, through, now) {
  const w = profile.readiness.workshop;
  if (w.professions?.observedAt > w.recipes?.observedAt || ![w.recipes, w.professions, w.materials].every(c => recent(Date.parse(c?.observedAt), through, now))) return () => [];
  const learned = new Set(w.professions.items.map(p => p.skillLineId));
  let carried = new Map(w.materials.items.map(m => [m.itemId, m.count]));
  for (const row of workshop.shoppingList.rows) carried.set(row.itemId, Math.max(0, (carried.get(row.itemId) || 0) - row.required));
  const blocked = new Set((profile.ledger?.cooldowns || []).filter(row => row.readyAt * 1000 > now).map(row => row.spellId));
  const byOutput = new Map();
  for (const recipe of w.recipes.items) {
    if (recipe.id === workshop.selectedRecipe.id || !recipe.outputItemId || !recipe.outputMin || !learned.has(recipe.skillLineId) ||
        !recipe.reagentsKnown || !recipe.reagents.length || blocked.has(recipe.id)) continue;
    if (!byOutput.has(recipe.outputItemId)) byOutput.set(recipe.outputItemId, []);
    byOutput.get(recipe.outputItemId).push(recipe);
  }
  return (row) => {
    let remaining = 36;
    function allocate(itemId, needed, available, visited) {
      if (--remaining < 0) return null;
      const have = available.get(itemId) || 0;
      if (have >= needed) {
        available.set(itemId, have - needed);
        return { available, craft: [] };
      }
      if (visited.size === 3 || visited.has(itemId)) return null;
      const path = new Set([...visited, itemId]);
      for (const recipe of byOutput.get(itemId) || []) {
        if (--remaining < 0) break;
        const attempts = Math.ceil((needed - have) / recipe.outputMin);
        if (attempts > 20) continue;
        let working = new Map(available);
        working.delete(itemId);
        const craft = [];
        for (const material of recipe.reagents) {
          const branch = allocate(material.itemId, material.required * attempts, working, path);
          if (!branch || (craft.length + branch.craft.length >= 4)) { working = null; break; }
          working = branch.available;
          craft.push(...branch.craft);
        }
        if (!working) continue;
        working.set(itemId, have + recipe.outputMin * attempts - needed);
        craft.push({ recipeId: recipe.id, skillLineId: recipe.skillLineId, name: recipe.name, attempts });
        return { available: working, craft };
      }
      return null;
    }
    if (!(row.shortfall > 0)) return [];
    const result = allocate(row.itemId, row.shortfall, new Map(carried), new Set());
    if (result) carried = result.available;
    return result?.craft || [];
  };
}

function workshopStep(workshop, profile, supplies, now, inventoryExact) {
  const recommendation = workshop?.recommendation;
  if (!WORKSHOP_KINDS.has(recommendation?.kind)) return null;
  const recipe = workshop.selectedRecipe;
  const action = { page: "preparation", label: "Open Professions",
    ...(recipe ? { recipeId: recipe.id, skillLineId: recipe.skillLineId } : {}) };
  const selectedName = recipe?.name;
  const missing = supplies.find(row => row.shortfall > 0);
  const leadRow = supplies.find(row => row.shortfall > 0 && row.leads.some(lead => lead.count >= row.shortfall && lead.complete));
  const lead = leadRow?.leads.find(entry => entry.count >= leadRow.shortfall && entry.complete);
  const leadLabel = lead?.own ? "Your bank" : lead ? `${lead.name}’s ${lead.place}` : null;
  const common = { evidence: "Last saved · profession and carried materials", action };
  if (recommendation.kind === "profession-cap") {
    const through = savedAt(profile, now);
    if (!recent(Date.parse(workshop.coverage?.professions?.observedAt), through, now)) return null;
    return { ...common, kind: "check-training", title: recommendation.title,
      detail: "Your saved rank is at its observed cap. Check the trainer for the next rank." };
  }
  if (!inventoryExact) return { ...common, kind: "check-supplies", title: `Check current supplies for ${selectedName}`,
    detail: "Open the profession and check your bags in WoW for an up-to-date material count." };
  if (missing && lead) {
    return { ...common, kind: "check-stock", title: `Check ${lead.own ? "your bank" : lead.name} for ${leadRow.name}`,
      detail: `${leadLabel} showed ${lead.count}. Compare with the ${leadRow.shortfall} missing from your saved bags. Verify stock and transfer eligibility in WoW.` };
  }
  if (missing) {
    const intermediate = missing.craft[0];
    if (intermediate) return { ...common, kind: "craft-intermediate", title: `Review ${intermediate.name}`,
      detail: `Start the saved ingredient plan for ${missing.name} in ${selectedName}. Your saved bags cover this first step. Check current supplies and recipe availability before crafting.`,
      action: { ...action, recipeId: intermediate.recipeId, skillLineId: intermediate.skillLineId, crafts: intermediate.attempts } };
    return { ...common, kind: "review-supplies", title: `Find ${missing.name} for ${selectedName}`,
      detail: `Your saved bags are ${missing.shortfall} short on ${missing.name}. Open the material list to compare any documented sources.` };
  }
  if (recommendation.kind === "craft-ready") return { ...common, kind: "check-craft", title: recommendation.title,
    detail: "Your last complete bag observation covers one attempt. Verify your current supplies before crafting." };
  return { ...common, kind: "review-craft", title: `Review ${selectedName}`,
    detail: "Your character’s save includes the recipe and its materials. Check your current skill and supply in WoW." };
}

function batchCost(workshop, through, now) {
  const rows = workshop?.shoppingList?.rows;
  if (!rows?.length || !rows.every(row => row.projectedPurchase === 0 ||
    (row.projectedPurchase > 0 && Number.isSafeInteger(row.estimatedCopper) &&
     recent(row.price?.seenAt * 1000, through, now)))) return null;
  const total = rows.reduce((sum, row) => sum + row.estimatedCopper, 0);
  return Number.isSafeInteger(total) ? total : null;
}

function sourcing(row, observedSources, skillLines, through, now, shortfall) {
  const methods = [];
  if (row.vendor?.suggested) methods.push({ kind: "vendor", title: row.vendor.name,
    detail: "Historical seller listing. Current price, access, and stock are unknown." });
  const gathering = observedSources?.find(source => source.kind === "gathered-object-loot" &&
    source.qualification === "qualified-historical" && skillLines.has({ 2368: 182, 2576: 186 }[source.gatherSpellId]));
  if (gathering) methods.push({ kind: "gather", title: gathering.referenceName,
    detail: `Historical gathering observation on ${gathering.observedOn}. Current availability and any additional requirements are unknown.` });
  if (shortfall > 0 && recent(row.price?.seenAt * 1000, through, now) && Number.isSafeInteger(row.estimatedCopper)) {
    const seen = new Date(row.price.seenAt * 1000).toISOString().slice(0, 10);
    methods.push({ kind: "buy", title: `About ${coins(row.estimatedCopper)} to cover the saved shortfall`,
      detail: `Saved auction buyout from ${seen}. Check the current listing before buying.` });
  }
  return methods;
}

function campaignSupplyStops(workshop, supplies, now) {
  const byVendor = new Map();
  for (const row of supplies) {
    const shoppingRow = workshop.shoppingRows.find(entry => entry.itemId === row.itemId);
    for (const vendor of shoppingRow?.historicalSellers?.suggestions || []) {
      if (!vendor.suggested || Date.parse(vendor.lastSeen) > now) continue;
      const where = vendor.positions[0];
      if (!where || !vendor.positions.every(point => point.mapId === where.mapId &&
          Math.hypot(point.x - where.x, point.y - where.y) <= VENDOR_LOCATION_SPREAD)) continue;
      if (!byVendor.has(vendor.id)) byVendor.set(vendor.id, { vendor, where, materials: [] });
      byVendor.get(vendor.id).materials.push(row);
    }
  }
  const recipe = workshop.selectedRecipe.name;
  const inventoryDate = workshop.coverage.materials.observedAt.slice(0, 10);
  return [...byVendor.values()].map(({ vendor, where, materials }) => ({
    key: `supply:${vendor.id}:${materials.map(row => row.itemId).sort((a, b) => a - b).join(",")}`,
    kind: "supply", title: `Check supplies at ${vendor.name}`,
    detail: `${materials.map(row => `${row.shortfall} short on ${row.name}`).join(", ")} in your last saved bags (${inventoryDate}). Vendor listing observed ${vendor.lastSeen}. Confirm current stock and access in WoW.`,
    reason: `This vendor was observed selling supplies for ${recipe}.`,
    where: { ...where, mapName: MAP_NAMES[where.mapId] || null },
    destination: vendor.name, npcId: vendor.id, source: "reference", evidence: "reference",
    observedOn: vendor.lastSeen, manual: true,
  }));
}

function savingsOutlook(state, profile, through, now, estimate) {
  const goal = state?.goldGoal;
  if (!goal || !Number.isSafeInteger(goal.copper)) return null;
  const money = profile.ledger?.money;
  const hasSavedMoney = Number.isSafeInteger(money) && recent(profile.ledger.moneyAt * 1000, through, now);
  const remaining = hasSavedMoney ? Math.max(0, goal.copper - money) : null;
  const afterBatch = hasSavedMoney && Number.isSafeInteger(estimate) && estimate > 0 && money >= estimate
    ? Math.max(0, goal.copper - (money - estimate)) : null;
  const title = goal.label || "Your savings goal";
  const detail = remaining === null ? "Check this character’s current gold before planning to spend." :
    afterBatch !== null ? `Shortfall: ${coins(remaining)} from saved gold, or ${coins(afterBatch)} if this batch cost the dated estimate.` :
      remaining === 0 ? "This character’s saved gold meets your goal. Check your current balance before buying." :
        `${coins(remaining)} to go based on this character’s saved gold.`;
  return { kind: "savings", title, detail, remaining, afterBatch, evidence: "Last saved · this character’s gold",
    action: { page: "ledger-gold", label: "Review savings" } };
}

function coins(copper) {
  const gold = Math.floor(copper / 10000), silver = Math.floor(copper % 10000 / 100), coins = copper % 100;
  return [gold && `${gold}g`, silver && `${silver}s`, (coins || copper === 0) ? `${coins}c` : null].filter(Boolean).join(" ");
}

function attunementOutlook(attunements, profileId) {
  if (attunements?.profileId !== profileId) return null;
  const chain = attunements.chains?.find(c => c.status === "started" &&
    c.current?.confirmed === true && c.current.type === "quest" && c.current.state === "in-log");
  return chain ? { kind: "attunement", title: chain.name,
    detail: `Your saved quest log shows ${chain.current.title}.`, evidence: "Last saved · quest log",
    action: { page: "attunements", label: "Review attunement" } } : null;
}

function legacyOutlook(roster, profileId, now) {
  const dated = roster.filter(p => recent(savedAt(p, now), now, now, ROSTER_AGE));
  const plan = legacyPlan(dated);
  const row = [...plan.levels, ...plan.crafts].filter(m => m.candidate && (m.key.startsWith("class:") ? m.remaining <= 2 : m.remaining <= 5))
    .sort((a, b) => a.remaining - b.remaining || Number(b.candidate.id === profileId) - Number(a.candidate.id === profileId))[0];
  if (!row) return null;
  const unit = row.key.startsWith("class:") ? "level" : "skill point";
  return {
    kind: "legacy",
    title: `${row.name} ${unit === "level" ? "level " : ""}${row.target}`,
    detail: row.reached ? `${row.candidate.name} reaches the saved threshold. Confirm in WoW’s Legacy panel.` :
      `${row.candidate.name} is ${row.remaining} ${unit}${row.remaining === 1 ? "" : "s"} away in the last save. Confirm in WoW when reached.`,
    evidence: "Last saved · roster progress",
    action: { page: "characters", label: "Review Legacy planner" },
  };
}

function pinnedObjective(state, profile) {
  return state.objectives?.find(row => row.profileId === profile.id && !row.completion &&
    row.sourceId === profile.source.id && usable(row.build, profile.clientBuild));
}

function reputationGoal(objective, profile, through, now) {
  if (objective?.kind !== "reputation") return null;
  const side = ["Alliance", "Horde"].find(faction => SIDES[faction].includes(objective.factionId));
  if (side && side !== profile.faction) return null;
  const faction = profile.ledger?.reputations?.factions.find(row => row.id === objective.factionId);
  const observedAt = (faction?.observedAt ?? 0) * 1000;
  const standing = recent(observedAt, through, now) && usable(faction.observedBuild, profile.clientBuild);
  return {
    factionId: objective.factionId,
    name: faction?.name || objective.title,
    target: STANDINGS[objective.targetStanding],
    build: profile.clientBuild,
    remaining: standing ? pointsNeeded(faction, objective.targetStanding).need : null,
    observedAt: standing ? new Date(observedAt).toISOString() : null,
  };
}

function withCampaignReputation(advice, campaign, pack) {
  const goal = campaign?.reputationGoal;
  if (!goal || advice?.profileId !== campaign.profileId || !usable(pack?.build, goal.build)) return advice;
  function decorate(step) {
    if (step?.kind !== "turnin" || !step.where || !["verified-turn-in", "game-waypoint"].includes(step.evidence) ||
        !["live", "saved"].includes(step.source)) return step;
    const rows = pack.quests?.[step.questId]?.rewards?.reputation?.filter(row => row.factionId === goal.factionId);
    const reward = rows?.length === 1 ? rewardAmount(rows[0]) : null;
    if (!reward) return step;
    const expected = `The Forever reference lists ${reward.exact ? "" : "about "}${reward.amount} ${goal.name} reputation toward ${goal.target}.`;
    const saved = goal.remaining > 0 ? ` Last saved standing still needed ${goal.remaining} points (${goal.observedAt.slice(0, 10)}).` : "";
    return { ...step, reason: [step.reason, expected + saved].filter(Boolean).join(" "),
      reputation: { faction: goal.name, target: goal.target, amount: reward.amount, estimated: !reward.exact } };
  }
  const decorateRoute = route => ({ ...route, next: decorate(route.next), stops: route.stops.map(decorate) });
  return { ...advice, nextAction: decorate(advice.nextAction),
    ...(advice.recommendations ? { recommendations: advice.recommendations.map(decorate) } : {}),
    ...(advice.loopStep ? { loopStep: decorate(advice.loopStep) } : {}),
    ...(advice.expedition ? { expedition: decorateRoute(advice.expedition) } : {}),
    ...(advice.automaticPlan ? { automaticPlan: decorateRoute(advice.automaticPlan) } : {}) };
}

function buildCampaign(state, profileId, { now = Date.now(), attunements = null, workshop, acquisitionPack = null, vendorPack = null } = {}) {
  const empty = { profileId, next: null, outlook: [], supplies: [] };
  if (!profileId || state?.activeProfileId !== profileId) return empty;
  const dungeon = state.journeys?.some(journey => journey.dungeon) ? buildDungeonCampaign(state, profileId, { now, includeChoices: false }) : null;
  if (dungeon?.next) empty.dungeon = dungeon;
  const profile = state.profiles.find(p => p.id === profileId);
  const through = savedAt(profile, now);
  if (through === null) return empty;
  const objective = pinnedObjective(state, profile);
  const reputation = reputationGoal(objective, profile, through, now);
  const roster = state.profiles.filter(p => p.id === profileId || (savedAt(p, now) !== null && sameRoster(profile, p)));
  const eligible = new Map(roster.map(p => [p.id, savedAt(p, now)]));
  if (workshop === undefined && profile.readiness?.workshop?.professions) {
    const options = objective?.kind === "profession" ? { skillLineId: objective.skillLineId } : {};
    workshop = buildProfessionCoach(state, profileId, options, { acquisitionPack, vendorPack });
  }
  if (workshop?.character?.id !== profileId) workshop = null;
  const inventoryExact = workshop?.planning?.inventoryExact &&
    recent(Date.parse(workshop.coverage?.materials?.observedAt), through, now) &&
    recent(Date.parse(workshop.coverage?.recipes?.observedAt), through, now);
  const craft = inventoryExact ? ingredientPlanner(workshop, profile, through, now) : () => [];
  const professionWindow = recent(Date.parse(workshop?.coverage?.professions?.observedAt), through, now);
  const skillLines = new Set((professionWindow ? workshop.professions : []).map(skill => skill.skillLineId));
  const supplies = (workshop?.shoppingList?.rows || []).filter(row => !inventoryExact || row.projectedPurchase > 0).slice(0, LIMIT).map(row => {
    const shortfall = inventoryExact ? row.projectedPurchase : null;
    const sources = workshop.shoppingRows.find(s => s.itemId === row.itemId)?.acquisition?.sources;
    return { itemId: row.itemId, name: row.name, required: row.required, shortfall,
      leads: storageLeads(row, profile, eligible, now, shortfall), craft: craft({ ...row, shortfall }),
      methods: sourcing(row, sources, skillLines, through, now, shortfall) };
  });
  const savings = savingsOutlook(state, profile, through, now, inventoryExact ? batchCost(workshop, through, now) : null);
  const attunement = recent(through, now, now, ROSTER_AGE) ? attunementOutlook(attunements, profileId) : null;
  const legacy = legacyOutlook(roster, profileId, now);
  const current = workshopStep(workshop, profile, supplies, now, inventoryExact);
  const supplyStops = current?.kind === "review-supplies" ? campaignSupplyStops(workshop, supplies, now) : [];
  const outlook = [attunement, savings, legacy].filter(Boolean);
  return { ...empty, next: current || outlook.shift() || null, outlook, supplies,
    ...(supplyStops.length ? { supplyStops } : {}),
    ...(reputation ? { reputationGoal: reputation } : {}) };
}

function workshopPlan(model, profile, profiles, compare, now = Date.now()) {
  if (!model.shoppingList?.rows || !model.selectedRecipe) return model;
  const through = savedAt(profile, now);
  const w = profile.readiness?.workshop;
  model.batchCurrent = Boolean(through && model.planning?.inventoryExact &&
    [w?.materials, w?.recipes].every(c => recent(Date.parse(c?.observedAt), through, now)));
  const craft = model.batchCurrent
    ? ingredientPlanner(model, profile, through, now) : () => [];
  const roster = new Map();
  if (compare) for (const alt of profiles) {
    const at = savedAt(alt, now);
    if (alt.id === profile.id || !at || !usable(profile.clientBuild, alt.clientBuild)) continue;
    roster.set(alt.id, { alt, at });
  }
  for (const row of model.shoppingList.rows) {
    row.altStock = (row.altStock || []).filter(lead => recent(lead.seenAt * 1000, roster.get(lead.profileId)?.at, now));
    row.steps = row.projectedPurchase > 0 ? craft({ ...row, shortfall: row.projectedPurchase }) : [];
    row.crafters = [];
    if (!model.batchCurrent || !(row.projectedPurchase > 0) || row.steps.length) continue;
    for (const { alt, at } of roster.values()) {
      const w = alt.readiness?.workshop;
      if (![w?.recipes, w?.professions].every(c => recent(Date.parse(c?.observedAt), at, now))) continue;
      if (w.professions.observedAt > w.recipes.observedAt) continue;
      const recipe = w.recipes.items.find(r => r.outputItemId === row.itemId &&
        w.professions.items.some(p => p.skillLineId === r.skillLineId));
      if (!recipe) continue;
      const profession = w.professions.items.find(p => p.skillLineId === recipe.skillLineId);
      row.crafters.push({ name: alt.name, realm: alt.realm, faction: alt.faction, profession: profession.name,
        rank: profession.rank, recipe: recipe.name, observedAt: w.recipes.observedAt });
      if (row.crafters.length === 3) break;
    }
  }
  model.compareRoster = compare;
  return model;
}

function reputationPreference(state, profile, pack, now = Date.now()) {
  const through = savedAt(profile, now);
  if (!through || state.activeProfileId !== profile.id) return null;
  const goal = reputationGoal(pinnedObjective(state, profile), profile, through, now);
  if (!(goal?.remaining > 0) || !usable(pack?.build, goal.build)) return null;
  return step => Boolean(withCampaignReputation({ profileId: profile.id, nextAction: step },
    { profileId: profile.id, reputationGoal: goal }, pack).nextAction?.reputation);
}

module.exports = { workshopPlan, reputationPreference, buildCampaign, withCampaignReputation };
