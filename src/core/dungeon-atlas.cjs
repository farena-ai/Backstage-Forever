"use strict";
// Dungeons & Raids atlas. Reference layers are kept separate from your own saved encounter recap:
//  - "Observed in Forever": bundled community encounter observations (CC BY 4.0).
//  - "Classic-era baseline": a hand-curated guide to the original instances (level band,
//    zone, approximate entrance, boss roster). Forever may differ; it is labelled as such.
const fs = require("node:fs");
const path = require("node:path");

const { tipFor } = require("./boss-tips.cjs");
const { normalizeEncounterHistory } = require("./journal-data.cjs");
const { loadRoster } = require("./encounter-roster.cjs");
const OFFICIAL_FOREVER_DUNGEONS_URL = "https://news.blizzard.com/en-us/article/24301455/explore-the-new-dungeons-of-world-of-warcraft-forever";
const OFFICIAL_FOREVER_RAIDS_URL = "https://news.blizzard.com/en-us/article/24320506/world-of-warcraft-forever-raids-go-live-december-9";
// Blizzard's article identifies these by name, with no map or encounter IDs for joining saved observations.
const OFFICIAL_FOREVER_BRIEFINGS = Object.freeze({
  reviewedOn: "2026-12-01",
  raidLaunch: "December 9, 2026 at 23:00 UTC",
  raids: Object.freeze([
    ["The Barrow Deeps", 10, "Mount Hyjal, Winterspring, or Blackmaw Hold", "Blizzard lists multiple entrances and eight bosses."],
    ["Hyjal Summit", 20, "Mount Hyjal near Nordrassil", "Blizzard describes 13 bosses and several paths through the raid."],
    ["Onyxia’s Lair", 40, "Dustwallow Marsh", "Keep the Drakefire Amulet in your bags. Blizzard recommends preparing fire resistance."],
  ].map(([name, size, location, brief]) => Object.freeze({ name, size, location, brief }))),
  dungeons: Object.freeze([
    ["Hall of Thanes", 13, 18, "Eastern Kingdoms", "Below Ironforge, Dun Morogh", "Intruders have entered the dwarven royal tombs. Horde groups must cross Alliance territory."],
    ["Ruins of Lordaeron", 15, 20, "Eastern Kingdoms", "Above the Undercity, Tirisfal Glades", "Help the Forsaken secure the ruins against the Scourge. Alliance groups must cross Horde territory."],
    ["Excavation Site", 24, 29, "Eastern Kingdoms", "Wetlands near Thelgen Rock and Dun Algaz", "Titan constructs and wildlife roam the area beyond the dig."],
    ["City of Dalaran", 28, 33, "Eastern Kingdoms", "Alterac Mountains", "Attunement is required. Alliance starts An Alarming Request with Emissary Jacques in Southshore. Horde starts Key to the City and Prison Break-In with Magus Wordeen Voidglare in Tarren Mill."],
    ["The Drowned City", 35, 40, "Eastern Kingdoms", "Off Stranglethorn Vale, west of Grom’gol", "An underwater approach leads to resurfaced troll ruins occupied by trolls and naga."],
    ["Krol’dok Stronghold", 40, 45, "Eastern Kingdoms", "Riverglades", "Track the ogre raids to a fortress of camps, workshops, and guarded passages."],
    ["Alcaz Prison", 48, 53, "Kalimdor", "Alcaz Island, Dustwallow Marsh", "Explore a prison caught in a fight between the Defias Brotherhood and the naga."],
    ["Blackmaw Hold", 55, 60, "Kalimdor", "Azshara", "Explore a furbolg city with several routes as corruption spreads through its groves and tunnels."],
    ["Shaper’s Terrace", 58, 60, "Kalimdor", "Northern Un’Goro Crater", "Power crystals gathered outdoors can be used at consoles inside the titan facility."],
  ].map(([name, min, max, region, location, brief]) => Object.freeze({ name, min, max, region, location, brief }))),
});
const BASELINE = [
  // id, name, kind, min, max, faction, zone, mapId, entrance [x,y] (approximate), instance map, bosses
  ["rfc", "Ragefire Chasm", "dungeon", 13, 18, "Horde", "Orgrimmar", 1454, [52, 49], 389, ["Oggleflint", "Taragaman the Hungerer", "Jergosh the Invoker", "Bazzalan"]],
  ["wc", "Wailing Caverns", "dungeon", 17, 24, null, "The Barrens", 1413, [46, 36], 43, ["Lady Anacondra", "Lord Cobrahn", "Kresh", "Lord Pythas", "Skum", "Lord Serpentis", "Verdan the Everliving", "Mutanus the Devourer"]],
  ["dm", "The Deadmines", "dungeon", 17, 26, "Alliance", "Westfall", 1436, [42, 72], 36, ["Rhahk'Zor", "Sneed", "Gilnid", "Mr. Smite", "Captain Greenskin", "Edwin VanCleef"]],
  ["sfk", "Shadowfang Keep", "dungeon", 22, 30, null, "Silverpine Forest", 1421, [44, 67], 33, ["Rethilgore", "Razorclaw the Butcher", "Baron Silverlaine", "Commander Springvale", "Odo the Blindwatcher", "Fenrus the Devourer", "Wolf Master Nandos", "Archmage Arugal"]],
  ["bfd", "Blackfathom Deeps", "dungeon", 24, 32, null, "Ashenvale", 1440, [14, 14], 48, ["Ghamoo-ra", "Lady Sarevess", "Gelihast", "Lorgus Jett", "Baron Aquanis", "Twilight Lord Kelris", "Old Serra'kis", "Aku'mai"]],
  ["stocks", "The Stockade", "dungeon", 24, 32, "Alliance", "Stormwind City", 1453, [50, 67], 34, ["Targorr the Dread", "Kam Deepfury", "Hamhock", "Bazil Thredd", "Dextren Ward"]],
  ["gnomer", "Gnomeregan", "dungeon", 29, 38, null, "Dun Morogh", 1426, [24, 39], 90, ["Grubbis", "Viscous Fallout", "Electrocutioner 6000", "Crowd Pummeler 9-60", "Mekgineer Thermaplugg"]],
  ["rfk", "Razorfen Kraul", "dungeon", 29, 38, null, "The Barrens", 1413, [42, 90], 47, ["Roogug", "Aggem Thorncurse", "Death Speaker Jargba", "Overlord Ramtusk", "Agathelos the Raging", "Charlga Razorflank"]],
  ["sm", "Scarlet Monastery", "dungeon", 34, 45, null, "Tirisfal Glades", 1420, [85, 32], 189, ["Interrogator Vishas", "Bloodmage Thalnos", "Houndmaster Loksey", "Arcanist Doan", "Herod", "High Inquisitor Fairbanks", "Scarlet Commander Mograine", "High Inquisitor Whitemane"]],
  ["rfd", "Razorfen Downs", "dungeon", 37, 46, null, "The Barrens", 1413, [49, 93], 129, ["Tuten'kash", "Mordresh Fire Eye", "Glutton", "Amnennar the Coldbringer"]],
  ["ulda", "Uldaman", "dungeon", 41, 51, null, "Badlands", 1418, [42, 18], 70, ["Revelosh", "Ironaya", "Obsidian Sentinel", "Ancient Stone Keeper", "Galgann Firehammer", "Grimlok", "Archaedas"]],
  ["zf", "Zul'Farrak", "dungeon", 44, 54, null, "Tanaris", 1446, [39, 21], 209, ["Antu'sul", "Theka the Martyr", "Witch Doctor Zum'rah", "Nekrum Gutchewer", "Sergeant Bly", "Hydromancer Velratha", "Chief Ukorz Sandscalp"]],
  ["mara", "Maraudon", "dungeon", 46, 55, null, "Desolace", 1443, [29, 62], 349, ["Noxxion", "Razorlash", "Lord Vyletongue", "Celebras the Cursed", "Landslide", "Tinkerer Gizlock", "Rotgrip", "Princess Theradras"]],
  ["st", "Sunken Temple", "dungeon", 50, 60, null, "Swamp of Sorrows", 1435, [70, 54], 109, ["Atal'alarion", "Dreamscythe", "Weaver", "Jammal'an the Prophet", "Ogom the Wretched", "Morphaz", "Hazzas", "Shade of Eranikus"]],
  ["brd", "Blackrock Depths", "dungeon", 52, 60, null, "Searing Gorge", 1427, [35, 84], 230, ["Lord Roccor", "High Interrogator Gerstahn", "Bael'Gar", "Lord Incendius", "General Angerforge", "Golem Lord Argelmach", "Ambassador Flamelash", "Magmus", "Emperor Dagran Thaurissan"]],
  ["lbrs", "Lower Blackrock Spire", "dungeon", 55, 60, null, "Searing Gorge", 1427, [35, 84], 229, ["Highlord Omokk", "Shadow Hunter Vosh'gajin", "War Master Voone", "Mother Smolderweb", "Overlord Wyrmthalak"]],
  ["dme", "Dire Maul", "dungeon", 55, 60, null, "Feralas", 1444, [59, 44], 429, ["Zevrim Thornhoof", "Hydrospawn", "Alzzin the Wildshaper", "Immol'thar", "Prince Tortheldrin", "King Gordok"]],
  ["scholo", "Scholomance", "dungeon", 58, 60, null, "Western Plaguelands", 1422, [69, 73], 289, ["Kirtonos the Herald", "Jandice Barov", "Rattlegore", "Ras Frostwhisper", "Darkmaster Gandling"]],
  ["strat", "Stratholme", "dungeon", 58, 60, null, "Eastern Plaguelands", 1423, [31, 15], 329, ["Timmy the Cruel", "Balnazzar", "Baroness Anastari", "Maleki the Pallid", "Ramstein the Gorger", "Baron Rivendare"]],
  ["ubrs", "Upper Blackrock Spire", "raid", 58, 60, null, "Searing Gorge", 1427, [35, 84], 229, ["Pyroguard Emberseer", "Warchief Rend Blackhand", "The Beast", "General Drakkisath"]],
  ["zg", "Zul'Gurub", "raid", 58, 60, null, "Stranglethorn Vale", 1434, [53, 17], 309, ["High Priestess Jeklik", "High Priest Venoxis", "High Priestess Mar'li", "High Priest Thekal", "High Priestess Arlokk", "Bloodlord Mandokir", "Jin'do the Hexxer", "Hakkar"]],
  ["mc", "Molten Core", "raid", 60, 60, null, "Searing Gorge", 1427, [35, 84], 409, ["Lucifron", "Magmadar", "Gehennas", "Garr", "Shazzrah", "Baron Geddon", "Golemagg the Incinerator", "Sulfuron Harbinger", "Majordomo Executus", "Ragnaros"]],
  ["ony", "Onyxia's Lair", "raid", 60, 60, null, "Dustwallow Marsh", 1445, [52, 76], 249, ["Onyxia"]],
  ["bwl", "Blackwing Lair", "raid", 60, 60, null, "Searing Gorge", 1427, [35, 84], 469, ["Razorgore the Untamed", "Vaelastrasz the Corrupt", "Broodlord Lashlayer", "Firemaw", "Ebonroc", "Flamegor", "Chromaggus", "Nefarian"]],
  ["aq20", "Ruins of Ahn'Qiraj", "raid", 60, 60, null, "Silithus", 1451, [36, 93], 509, ["Kurinnaxx", "General Rajaxx", "Moam", "Buru the Gorger", "Ayamiss the Hunter", "Ossirian the Unscarred"]],
  ["aq40", "Temple of Ahn'Qiraj", "raid", 60, 60, null, "Silithus", 1451, [28, 92], 531, ["The Prophet Skeram", "Battleguard Sartura", "Fankriss the Unyielding", "Princess Huhuran", "Twin Emperors", "C'Thun"]],
  ["naxx", "Naxxramas", "raid", 60, 60, null, "Eastern Plaguelands", 1423, [39, 26], 533, ["Anub'Rekhan", "Grand Widow Faerlina", "Maexxna", "Noth the Plaguebringer", "Heigan the Unclean", "Loatheb", "Instructor Razuvious", "Gothik the Harvester", "The Four Horsemen", "Patchwerk", "Grobbulus", "Gluth", "Thaddius", "Sapphiron", "Kel'Thuzad"]],
];
const ROLES = {
  dungeon: ["Tank (holds attention)", "Healer", "Three damage dealers"],
  raid: ["2–8 tanks by encounter", "Healers for roughly a quarter of the raid", "Ranged and melee damage", "Raid leader and loot rules agreed first"],
};
const PREP = {
  dungeon: ["Repair gear and empty bags", "Food and water for the run", "Hearthstone ready to return", "Quests for this instance picked up first"],
  raid: ["Consumables (potions, elixirs, food)", "Resistance gear where the encounter needs it", "Attunement or key requirements checked", "Repair and reagents"],
};
const norm = (s) => String(s || "").toLowerCase().replace(/[’‘']/g, "").replace(/[^a-z0-9]+/g, " ").trim();

// The boss roster merged over every build of the patch (encounter-roster.cjs). A file path loads
// the older single-build shape (data/forever-encounters), which the Companion's dated answer pins.
function loadEncounters(file) {
  if (file === undefined) return loadRoster();
  try {
    const p = JSON.parse(fs.readFileSync(file, "utf8"));
    if (p.kind !== "forever-encounters" || !Array.isArray(p.encounters) || p.encounters.length > 2000) return null;
    return p;
  } catch { return null; }
}
// WoW-style difficulty colour for the player's level against an instance band.
function difficulty(level, min, max) {
  if (!Number.isInteger(level)) return "unknown";
  if (level < min - 2) return "impossible";
  if (level < min) return "hard";
  if (level <= max - 3) return "right";
  if (level <= max) return "easy";
  return "trivial";
}
// Quests that send you into a dungeon: kill/collect objectives naming one of its bosses.
function dungeonQuests(pack, bossNames, profile, dungeonName = "", band = null) {
  if (!pack?.quests) return [];
  const faction = profile?.faction || null, level = Number.isInteger(profile?.level) ? profile.level : null;
  const inLog = new Set((profile?.quests || []).map((q) => q.id));
  const done = new Set(profile?.history?.completedIds || []);
  const out = [];
  for (const q of Object.values(pack.quests)) {
    if (inLog.has(q.id) || done.has(q.id)) continue;
    if (faction && q.sides?.length && !q.sides.includes(faction)) continue;
    if (level && q.minLevel && q.minLevel > level + 3) continue;
    // A dungeon quest sits near the dungeon's own levels; a level-6 crafting quest that happens to
    // mention a boss's name, or a level-60 holiday quest, is not one to pick up before going in.
    if (band && q.level && (q.level < band.min - 6 || q.level > band.max + 3)) continue;
    const hit = (q.objectives || []).some((o) => {
      const n = o.type === "monster" ? pack.creatures?.[String(o.objectId)]?.name : null;
      return n && bossNames.has(norm(n));
    });
    const text = norm(`${q.objectiveEvidence || ""} ${q.title || ""}`), place = norm(dungeonName);
    const named = (place && place.length > 4 && text.includes(place)) || [...bossNames].some((b) => b && b.length > 4 && text.includes(b));
    if (!hit && !named) continue;
    const giverRef = (q.givers || [])[0], giver = giverRef && pack.npcs?.[`${giverRef.kind}:${giverRef.id}`];
    const at = giver?.positions?.[0];
    out.push({ id: q.id, title: q.title, level: q.level || null, minLevel: q.minLevel || null, giver: giver ? { name: giver.name, npcId: giver.kind === "npc" ? giver.id : null, mapId: at?.mapId ?? null, x: at?.x ?? null, y: at?.y ?? null } : null });
  }
  return out.sort((a, b) => (a.level || 0) - (b.level || 0)).slice(0, 8);
}
// Renderer handoff (`dungeonAtlas` IPC): show recap.encounters only when recap.profileId
// matches the currently selected local profile. `at` is Unix seconds; null Atlas labels mean
// unmatched or ambiguous. Escape names, label it Last saved, and never infer runs or clears.
function encounterRecap(profile, entriesByMap) {
  let rows;
  try { rows = normalizeEncounterHistory(profile?.journal?.encounters); }
  catch { rows = []; }
  return {
    profileId: profile?.id ?? null,
    encounters: rows.sort((a, b) => b.at - a.at).map((row) => {
      const match = entriesByMap.get(row.instanceMap);
      return { ...row, atlasId: match?.id ?? null, atlasName: match?.name ?? null };
    }),
  };
}

const loadPinnedEncounters = () => loadEncounters(path.join(__dirname, "../../data/forever-encounters/pack.json"));
// A recorded name one or two letters off a baseline boss ("Geilhast", "Gelihast") is the same boss
// typed by another game language, not a new one.
function sameBoss(a, b) {
  a = norm(a); b = norm(b);
  if (a === b) return true;
  if (a.length < 7 || Math.abs(a.length - b.length) > 1) return false;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  let before = null;
  for (let i = 1; i <= a.length; i++) {
    const now = [i];
    for (let j = 1; j <= b.length; j++) {
      now[j] = Math.min(row[j] + 1, now[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (before && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) now[j] = Math.min(now[j], before[j - 2] + 1);
    }
    before = row.slice(); row.splice(0, row.length, ...now);
  }
  return row[b.length] <= 1;
}
function buildAtlas({ profile = null, encounters = null, knowledgePack = null } = {}) {
  const level = Number.isInteger(profile?.level) ? profile.level : null;
  const faction = profile?.faction || null;
  const observedByMap = new Map();
  for (const e of encounters?.encounters || []) {
    if (!observedByMap.has(e.instanceMap)) observedByMap.set(e.instanceMap, []);
    observedByMap.get(e.instanceMap).push(e);
  }
  const quests = profile?.quests || [];
  const entriesByMap = new Map();
  const entries = BASELINE.map(([id, name, kind, min, max, side, zone, mapId, [ex, ey], instanceMap, bosses]) => {
    // Several reference entries can share an instance map (e.g. Blackrock Spire).
    entriesByMap.set(instanceMap, entriesByMap.has(instanceMap) ? null : { id, name });
    const observed = observedByMap.get(instanceMap) || [];
    observedByMap.delete(instanceMap);
    // These optional Classic targets belong in the reference list, not the boss loot generator's BASELINE.
    const referenceBosses = id === "zg"
      ? [...bosses.slice(0, -1), "Gri'lek", "Hazza'rah", "Renataki", "Wushoolay", "Gahz'ranka", bosses.at(-1)]
      : bosses;
    const bossNames = new Set([...bosses, ...observed.map((o) => o.name)].map(norm));
    // Your quests that point here: dungeon-tagged titles, or objectives naming a boss.
    const yours = quests.filter((q) => (q.objectives || []).some((o) => [...bossNames].some((b) => b && norm(o.text).includes(b))) || norm(q.title).includes(norm(name))).map((q) => ({ id: q.id, title: q.title, complete: Boolean(q.complete), objectives: (q.objectives || []).slice(0, 6) }));
    const seenAs = (b) => observed.find((o) => sameBoss(o.name, b));
    return {
      id, name, kind, levels: { min, max }, faction: side, zone, mapId, entrance: { x: ex / 100, y: ey / 100, approximate: true },
      difficulty: difficulty(level, min, max),
      factionNote: side && faction && side !== faction ? `${side}-side entrance; reachable but deep in enemy territory.` : null,
      bosses: referenceBosses.map((b) => ({ name: b, observedInForever: Boolean(seenAs(b)), kills: seenAs(b)?.kills || 0, tip: tipFor(b) })),
      observedOnly: observed.filter((o) => !referenceBosses.some((b) => sameBoss(o.name, b))).map((o) => ({ name: o.name, kills: o.kills })),
      observedRuns: observed.reduce((m, o) => Math.max(m, o.runs || 0), 0),
      yourQuests: yours, roles: ROLES[kind], prep: PREP[kind], pickUp: dungeonQuests(knowledgePack, bossNames, profile, name, { min, max }),
      source: "Classic-era baseline (verify in Forever)" + (observed.length ? " + observed Forever encounters" : ""),
    };
  });
  // Instances observed in Forever that the baseline does not know (new Forever content).
  for (const [instanceMap, list] of observedByMap) {
    const id = `forever-${instanceMap}`, name = `Forever instance ${instanceMap}`;
    entriesByMap.set(instanceMap, { id, name });
    entries.push({
      id, name, kind: "dungeon", levels: null, faction: null, zone: null, mapId: null, entrance: null,
      difficulty: "unknown", factionNote: null, foreverOriginal: true,
      bosses: list.map((o) => ({ name: o.name, observedInForever: true, kills: o.kills })), observedOnly: [], observedRuns: list.reduce((m, o) => Math.max(m, o.runs || 0), 0),
      yourQuests: [], roles: ROLES.dungeon, prep: PREP.dungeon, source: "Observed Forever encounters only (name, level and entrance not yet observed)",
    });
  }
  const order = { right: 0, easy: 1, hard: 2, trivial: 3, impossible: 4, unknown: 5 };
  const suggested = entries.filter((e) => e.kind === "dungeon" && ["right", "easy"].includes(e.difficulty)).sort((a, b) => order[a.difficulty] - order[b.difficulty] || a.levels.min - b.levels.min).slice(0, 3).map((e) => e.id);
  return {
    level, faction, suggested, entries, recap: encounterRecap(profile, entriesByMap),
    officialForeverBriefings: OFFICIAL_FOREVER_BRIEFINGS,
    // Identity only: used to match the offline Fieldbook practice round trip.
    practiceOwner: profile ? { id: profile.id, clientBuild: profile.clientBuild ?? null,
      source: profile.source ? { kind: profile.source.kind, id: profile.source.id } : null } : null,
    attribution: encounters ? `${encounters.attribution} Encounters observed through ${(encounters.collectedOn || encounters.source?.collectedOn)?.last || "unknown"}.` : null,
    caution: "Baseline levels, entrances and bosses come from the original game era; World of Warcraft: Forever may differ. Observed Forever encounters are marked.",
  };
}
module.exports = { buildAtlas, loadEncounters, loadPinnedEncounters, sameBoss, difficulty, dungeonQuests, norm, BASELINE, OFFICIAL_FOREVER_DUNGEONS_URL, OFFICIAL_FOREVER_RAIDS_URL, OFFICIAL_FOREVER_BRIEFINGS };
