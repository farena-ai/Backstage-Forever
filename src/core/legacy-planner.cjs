"use strict";

(() => {
  const LEGACY_SOURCE = "https://news.blizzard.com/en-us/article/24307383/get-to-know-the-world-of-warcraft-forever-legacy-system";
  const CLASSES = ["Warrior", "Paladin", "Hunter", "Rogue", "Priest", "Shaman", "Mage", "Warlock", "Druid"];
  const CRAFTS = { 164: "Blacksmithing", 165: "Leatherworking", 171: "Alchemy", 197: "Tailoring", 202: "Engineering", 333: "Enchanting" };
  const LEVELS = [25, 45, 60];
  const RANKS = [150, 225, 300];
  const LEGACY_PERKS = [
    { name: "Working Overtime", tree: "Professions", effect: "Improves the chance of a profession skill increase." },
    { name: "Bountiful Harvest", tree: "Professions", effect: "Helps gather extra scarce resources from herbs, ore, or skins." },
    { name: "Bartering", tree: "Professions", effect: "Reduces prices when buying from vendors." },
    { name: "Performance Bonus", tree: "Professions", effect: "Sometimes increases Merchant’s Favor gains with the two commerce factions." },
    { name: "Master Chef", tree: "Professions", effect: "Gives cooking crafts a chance to yield extra results." },
    { name: "Luremaster", tree: "Professions", effect: "Gives fishing a chance to yield extra fish." },
    { name: "Dedicated Study", tree: "Professions", effect: "Adds a daily profession boost and can yield elemental essences after skill caps are reached." },
    { name: "Well Rested", tree: "Adventure", effect: "Increases the rested XP cap and accumulation rate." },
    { name: "Thrill of Adventure", tree: "Adventure", effect: "Restores some health and mana after eligible kills." },
    { name: "High Alert", tree: "Adventure", effect: "Improves stealth detection outside battlegrounds." },
    { name: "Field Guide", tree: "Adventure", effect: "Shortens the cooldown for placing camp features." },
    { name: "Field Medicine", tree: "Adventure", effect: "Shortens the Recently Bandaged effect outside dungeons, raids, and battlegrounds." },
    { name: "Talented", tree: "Adventure", effect: "Lets you unlock talent points earlier in leveling." },
    { name: "Frequent Flier", tree: "Adventure", effect: "Makes flights faster and less expensive." },
    { name: "Gourmand", tree: "Resourcefulness", effect: "Extends food buffs." },
    { name: "The Quick and the Dead", tree: "Resourcefulness", effect: "Speeds corpse runs and removes the cost of group buffs after resurrection." },
    { name: "Reinforce", tree: "Resourcefulness", effect: "Reduces durability loss from death." },
    { name: "For Great Honor", tree: "Resourcefulness", effect: "Increases Honor rewards." },
    { name: "Diplomat", tree: "Resourcefulness", effect: "Increases reputation gains." },
    { name: "Permanence", tree: "Resourcefulness", effect: "Extends party, raid, and camp buffs." },
    { name: "Reagent Economy", tree: "Resourcefulness", effect: "Removes purchasable reagents for class abilities and material costs for tier-one camp features." },
  ];
  const OTHER_CHALLENGES = {
    PvP: [...[3, 7, 10, 13, 14].map(rank => `Reach PvP rank ${rank}`),
      ...[1, 2, 3, 4].map(slot => `Exalted battleground reputation ${slot} of 4`),
      ...[4, 7, 10].map(week => `Field of Honor Season’s Journey week ${week}`)],
    Adventure: ["Explore the entire world map on one character", "Complete the Lord Valthalak quest line"],
    Dungeons: ["Final bosses of all level 15–25 dungeons", "Final bosses of all level 26–45 dungeons", "Final bosses of all level 46–60 dungeons"],
    Raids: ["Defeat Onyxia", "Defeat all thirteen Hyjal Summit bosses", "Defeat all eight Barrow Deeps bosses"],
  };

  function legacyBudget(earned, spent) {
    const known = Number.isSafeInteger(earned) && earned >= 0;
    const limit = known ? Math.min(earned, 16) : null;
    return { limit, remaining: known ? Math.max(0, limit - spent) : null };
  }

  function legacyPlan(profiles, { confirmed = [], assignments = {} } = {}) {
    const checks = new Set(Array.isArray(confirmed) ? confirmed : []);
    const roster = profiles.filter(p => p.realmRuleset !== "hardcore" && !/hardcore/i.test(p.realm || ""));
    function milestones(kind, subjects, thresholds, valueFor) {
      return subjects.flatMap(([id, name]) => {
        const candidates = roster.map(p => ({ id: p.id, name: p.name, value: valueFor(p, id) }))
          .filter(p => Number.isSafeInteger(p.value) && p.value >= 0)
          .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id));
        const candidate = candidates[0];
        return thresholds.map(target => {
          const key = `${kind}:${id}:${target}`;
          const assigned = candidates.find(p => p.id === assignments?.[key]) || null;
          return { key, name, target, candidates, candidate, assigned, confirmed: checks.has(key),
            reached: Boolean(candidate && candidate.value >= target), remaining: candidate ? Math.max(0, target - candidate.value) : null };
        });
      });
    }
    const levels = milestones("class", CLASSES.map(name => [name, name]), LEVELS, (p, name) =>
      p.className?.toLowerCase() === name.toLowerCase() ? p.level : null);
    const crafts = milestones("craft", Object.entries(CRAFTS), RANKS, (p, id) =>
      p.readiness?.workshop?.professions?.items?.find(row => row.skillLineId === Number(id))?.rank);
    const other = Object.entries(OTHER_CHALLENGES).map(([category, titles]) => ({ category, entries: titles.map((name, i) => {
      const key = `manual:${category}:${i + 1}`;
      const candidates = roster.map(p => ({ id: p.id, name: p.name }));
      return { key, name, candidates, assigned: candidates.find(p => p.id === assignments?.[key]) || null, confirmed: checks.has(key) };
    }) }));
    const order = (a, b) => Number(a.confirmed) - Number(b.confirmed) || (a.remaining ?? Infinity) - (b.remaining ?? Infinity);
    return { levels: levels.sort(order), crafts: crafts.sort(order), other,
      confirmedCount: [...levels, ...crafts, ...other.flatMap(group => group.entries)].filter(row => row.confirmed).length };
  }

  const api = { LEGACY_SOURCE, LEGACY_PERKS, legacyPlan, legacyBudget };
  if (typeof module === "object" && module.exports) module.exports = api;
  else window.LegacyPlan = api;
})();
