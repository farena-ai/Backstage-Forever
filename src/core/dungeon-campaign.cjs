"use strict";

const { BASELINE, OFFICIAL_FOREVER_BRIEFINGS, norm } = require("./dungeon-atlas.cjs");
const { usable } = require("./build-compat.cjs");

const DAY = 86400000;
const ROLES = Object.freeze({
  tank: { label: "Tank", task: "Check defensive abilities and discuss pulls with your group" },
  healer: { label: "Healer", task: "Check healing spells, water, and mana supplies" },
  damage: { label: "Damage", task: "Check interrupts, crowd control, and role supplies" },
});
const MINOR_HEALING_POTION = 118;
const DUNGEONS = new Map([
  ...BASELINE.filter(row => row[2] === "dungeon").map(([id, name, , min, max, faction, zone, , , , bosses]) =>
    [id, { id, name, min, max, faction, region: zone, bosses, published: false }]),
  ...OFFICIAL_FOREVER_BRIEFINGS.dungeons.map(row => {
    const id = "forever-" + norm(row.name).replaceAll(" ", "-");
    return [id, { id, name: row.name, min: row.min, max: row.max, region: row.location, published: true }];
  }),
]);
const CHOICES = [...DUNGEONS.values()].map(({ id, name, min, max, published }) => ({ id, name, min, max, published }))
  .sort((a, b) => a.name.localeCompare(b.name));
const ACCESS = Object.freeze({
  Alliance: { contact: "Emissary Jacques in Southshore", quests: ["An Alarming Request"] },
  Horde: { contact: "Magus Wordeen Voidglare in Tarren Mill", quests: ["Key to the City", "Prison Break-In"] },
});

function localDay(now) {
  const date = new Date(now);
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(value => String(value).padStart(2, "0")).join("-");
}
const DAY_PATTERN = /^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;
function validDay(value) {
  if (typeof value !== "string" || !DAY_PATTERN.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString().slice(0, 10) === value;
}

function validateDungeonGoal(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).some(key => !["instanceId", "date", "profileId", "role"].includes(key)) ||
      !DUNGEONS.has(value.instanceId) || !validDay(value.date) || !Object.hasOwn(ROLES, value.role) ||
      typeof value.profileId !== "string" || !value.profileId.trim() || value.profileId.length > 100 ||
      /[\x00-\x1f\x7f]/.test(value.profileId)) throw Error("Invalid dungeon campaign.");
  return { instanceId: value.instanceId, date: value.date, profileId: value.profileId, role: value.role };
}

function dungeonJourney(value, profiles, now) {
  const goal = validateDungeonGoal(value);
  const today = Date.parse(localDay(now));
  const until = Date.parse(goal.date) - today;
  if (!profiles.some(profile => profile.id === goal.profileId) || !(until >= 0 && until <= 366 * DAY))
    throw Error("Invalid dungeon campaign.");
  const dungeon = DUNGEONS.get(goal.instanceId);
  const tasks = [
    "Review entrance, access and relevant quests in WoW",
    ROLES[goal.role].task,
    "Review repairs and make room in your bags",
    "Confirm the meeting point and time with your group",
  ];
  return { title: `Prepare for ${dungeon.name}`, dungeon: goal, tasks };
}

function datedProfile(profile, now) {
  const at = Date.parse(profile?.source?.updatedAt);
  return profile?.source?.kind === "wow-addon" && usable(profile.clientBuild, profile.clientBuild) &&
    at > 0 && at <= now && now - at <= 30 * DAY ? at : null;
}

function allowsStock(recipient, holder) {
  return Boolean(recipient.realm && recipient.realm === holder.realm && recipient.faction &&
    recipient.faction === holder.faction && usable(recipient.clientBuild, holder.clientBuild));
}

function supplyObservation(profile, now) {
  const saved = datedProfile(profile, now);
  const bags = profile?.ledger?.bags;
  if (!bags || !(bags.seenAt > 0 && bags.seenAt * 1000 <= saved && now - bags.seenAt * 1000 <= 7 * DAY)) return null;
  const item = bags.items.find(item => item.id === MINOR_HEALING_POTION);
  if (!item && !bags.complete) return null;
  return { count: item?.n || 0, complete: bags.complete, savedAt: new Date(bags.seenAt * 1000).toISOString() };
}

function roleSupplies(target, state, now) {
  const own = supplyObservation(target, now);
  if (!own || !own.complete || own.count !== 0) return null;
  return state.profiles.filter(profile => profile.id !== target.id && allowsStock(target, profile))
    .map(profile => ({ profile, supply: supplyObservation(profile, now) }))
    .filter(entry => entry.supply?.count > 0)
    .sort((a, b) => Number(b.profile.id === state.activeProfileId) - Number(a.profile.id === state.activeProfileId) ||
      b.supply.savedAt.localeCompare(a.supply.savedAt) || b.supply.count - a.supply.count ||
      a.profile.name.localeCompare(b.profile.name))[0] || null;
}

function preparationRecipe(target, state, now) {
  if (target.id !== state.activeProfileId || supplyObservation(target, now)?.count !== 0) return null;
  const workshop = target.readiness?.workshop;
  if (!workshop?.recipes || !workshop.professions || !workshop.materials?.complete ||
      [workshop.recipes, workshop.professions, workshop.materials]
        .some(collection => now - Date.parse(collection.observedAt) > 7 * DAY)) return null;
  const skills = new Set(workshop.professions.items.map(row => row.skillLineId));
  const recipe = workshop.recipes.items.find(row => row.outputItemId === MINOR_HEALING_POTION && row.outputMin > 0 &&
    row.reagentsKnown && row.reagents.length && skills.has(row.skillLineId));
  if (!recipe) return null;
  const pack = require("./profession-coach.cjs").buildProfessionCoach(state, target.id, { recipeId: recipe.id });
  if (!pack.planning.inventoryExact || !pack.shoppingList.rows.length || pack.shoppingList.rows.some(row => row.projectedPurchase !== 0))
    return null;
  return { kind: "prepare-craft", title: `Review ${recipe.name}`,
    detail: "Your saved supplies cover one attempt at this learned recipe. Confirm current supplies and what your group needs in WoW.",
    evidence: "Last saved · Workshop and carried ingredients", page: "preparation",
    recipe: { recipeId: recipe.id, skillLineId: recipe.skillLineId, crafts: 1 } };
}

function planDetail(dungeon, target, state, role, now) {
  if (!target) return { kind: "unassigned", title: "Review this plan", detail: "The selected character is no longer in your roster.",
    evidence: "Local plan", page: "company" };
  const saved = datedProfile(target, now);
  const reference = `${dungeon.published ? "Published" : "Classic reference"} level range ${dungeon.min}–${dungeon.max}.`;
  const access = Object.hasOwn(ACCESS, target.faction) ? ACCESS[target.faction] : null;
  if (dungeon.id === "forever-city-of-dalaran") {
    const titles = new Set(access?.quests.map(norm));
    const seen = saved && target.quests?.find(quest => titles.has(norm(quest.title)));
    const detail = seen ? `Your saved quest log contains ${seen.title}. Verify the current attunement step in WoW.`
      : access ? `Blizzard lists ${access.contact} as the starting contact for this faction. Verify your current progress in WoW.`
        : "Blizzard describes an attunement with different starting contacts for each faction. Choose the correct faction in WoW.";
    return { kind: "check-access", title: "Check City of Dalaran attunement", detail: `${detail} ${reference}`,
      evidence: seen ? "Last saved quest log + Blizzard preview" : "Blizzard preview", page: "dungeons" };
  }
  if (saved && (target.level < dungeon.min || (dungeon.faction && dungeon.faction !== target.faction))) {
    const own = target.level < dungeon.min ? `Saved level ${target.level}. ${reference}` : `The reference places the entrance in ${dungeon.faction} territory.`;
    return { kind: "check-access", title: "Check the approach and requirements", detail: `${own} Verify access with your group in WoW.`,
      evidence: "Last saved + dungeon reference", page: "dungeons" };
  }
  const stock = roleSupplies(target, state, now);
  if (stock) return { kind: "alt-stock", title: `Check supplies on ${stock.profile.name}`,
    detail: `${stock.profile.name} had ${stock.supply.complete ? "" : "at least "}${stock.supply.count} Minor Healing Potion${stock.supply.count === 1 ? "" : "s"} in saved bags. Verify current stock and eligibility to transfer or use.`,
    evidence: `Last saved · ${stock.supply.savedAt.slice(0, 10)}`, page: "ledger" };
  const craft = preparationRecipe(target, state, now);
  if (craft) return craft;
  if (saved && Array.isArray(target.quests) && dungeon.bosses) {
    const bosses = new Set(dungeon.bosses.map(norm));
    const quest = target.quests.find(quest => (quest.objectives || []).some(objective =>
      bosses.has(norm(objective.text).replace(/^(?:\d+\s+of\s+\d+\s+|\d+\s+\d+\s+)/, "").replace(/\s+slain$/, ""))));
    if (quest) return { kind: "check-quest", title: `Review ${quest.title}`, detail: `This quest is in ${target.name}’s last saved log and names a boss in the dungeon reference.`,
      evidence: "Last saved quest log + Classic reference", page: "dungeons" };
  }
  if (saved && target.readiness?.bags?.total > 0 && target.readiness.bags.free < 4) {
    return { kind: "bag-space", title: "Make room for loot", detail: `Only ${target.readiness.bags.free} bag slots were free when last recorded. Check your bags before leaving.`,
      evidence: "Last saved bag summary · observation time unknown", page: "ledger" };
  }
  return { kind: "review-role", title: ROLES[role].task,
    detail: `${reference} Review your role and confirm the meeting point in game.`, evidence: "Local plan + dungeon reference", page: "company" };
}

function buildDungeonCampaign(state, activeProfileId, { now = Date.now(), includeChoices = true } = {}) {
  const today = localDay(now);
  const roster = state.profiles.map(({ id, name, level }) => ({ id, name, level }));
  const upcoming = state.journeys.filter(journey => journey.dungeon && journey.dungeon.date >= today)
    .sort((a, b) => a.dungeon.date.localeCompare(b.dungeon.date) ||
      Number(b.dungeon.profileId === activeProfileId) - Number(a.dungeon.profileId === activeProfileId) ||
      a.createdAt.localeCompare(b.createdAt)).slice(0, 4).map(journey => {
      const goal = journey.dungeon;
      const target = state.profiles.find(profile => profile.id === goal.profileId);
      const dungeon = DUNGEONS.get(goal.instanceId);
      const finished = journey.steps.filter(step => step.done).length;
      const allChecked = finished > 0 && finished === journey.steps.length;
      return {
        journeyId: journey.id, instanceId: dungeon.id, name: dungeon.name, date: goal.date,
        daysRemaining: (Date.parse(goal.date) - Date.parse(today)) / DAY,
        character: target?.name ?? null, role: ROLES[goal.role].label, profileId: goal.profileId,
        switchProfileId: target && target.id !== activeProfileId ? target.id : null,
        finished, total: journey.steps.length,
        ...(allChecked ? { kind: "checks-complete", title: "Preparation checks ticked",
          detail: "Confirm the time and your party’s plans in WoW.", evidence: "Local plan · checked steps", page: "company" } :
          planDetail(dungeon, target, state, goal.role, now)),
      };
    });
  return { owner: activeProfileId, next: upcoming[0] || null, upcoming: upcoming.slice(1),
    ...(includeChoices ? { choices: CHOICES, roster, today, latestDate: new Date(Date.parse(today) + 366 * DAY).toISOString().slice(0, 10),
      roles: Object.entries(ROLES).map(([id, row]) => ({ id, name: row.label })) } : {}) };
}

module.exports = { validateDungeonGoal, dungeonJourney, buildDungeonCampaign };
