"use strict";
// Immutable provenance and original factual curation; no guide prose is redistributed.
const COMMIT = "23f9636486d3d60479dc0bcee2356053c33faf2c";
const BUILD = "1.60.1.70862";
const ROAD_REVIEWED_ON = "2026-11-28";
const REVIEWED_ON = "2026-11-30";
const INPUTS = [
  {
    name: "flights.json",
    url: "https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/23f9636486d3d60479dc0bcee2356053c33faf2c/data/wowf/1.60.1.70862/flights.json",
    bytes: 21454,
    sha256: "4f5192576501cf17ceb4cbf0cbb56a63658525a5e0e16f299506ddf66d16e1cd",
    meta: {
      attribution:
        "Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0.",
      clientBuild: "1.60.1.70862",
      collectedOn: {
        first: "2026-11-09",
        last: "2026-11-09",
      },
      dataset: "flights",
      license: "CC BY 4.0",
      product: "wowf",
      schemaVersion: 1,
      sources: 3,
    },
  },
  {
    name: "npcs.json",
    url: "https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/23f9636486d3d60479dc0bcee2356053c33faf2c/data/wowf/1.60.1.70862/npcs.json",
    bytes: 499984,
    sha256: "aaa77747a6ad15f2828168e784fe0d639c9ced14c696a830bdb1688a22a9aded",
    meta: {
      attribution:
        "Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0.",
      clientBuild: "1.60.1.70862",
      collectedOn: {
        first: "2026-11-09",
        last: "2026-11-09",
      },
      dataset: "npcs",
      license: "CC BY 4.0",
      product: "wowf",
      schemaVersion: 1,
      sources: 3,
    },
  },
  {
    name: "quests.enUS.json",
    url: "https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/23f9636486d3d60479dc0bcee2356053c33faf2c/data/wowf/1.60.1.70862/quests.enUS.json",
    bytes: 4141584,
    sha256: "fece8cc749952f9a3eb8eeb223e6ebaea3d4d8244dd6ebd7c18091e93f5bed47",
    meta: {
      attribution:
        "Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0.",
      cacheFiles: 68,
      cachesLeftOut: 0,
      clientBuild: "1.60.1.70862",
      collectedOn: {
        first: "2026-11-07",
        last: "2026-11-09",
      },
      dataset: "quests",
      license: "CC BY 4.0",
      locale: "enUS",
      product: "wowf",
      schemaVersion: 1,
      sources: 3,
    },
  },
];
const SOURCES = [
  {
    product: "wowf",
    id: "E1",
    publisher: "Efficient Games",
    url: "https://github.com/JIVESCORP/eg-link-output-wowf/tree/23f9636486d3d60479dc0bcee2356053c33faf2c/data/wowf/1.60.1.70862",
    commit: "23f9636486d3d60479dc0bcee2356053c33faf2c",
    build: "1.60.1.70862",
    scope: "exact-build-observation",
    observedOn: "2026-11-09",
    license:
      "CC BY 4.0 for compilation and observations; excludes Blizzard rights",
    reviewedOn: "2026-11-10",
  },
  {
    product: "wowf",
    id: "E2",
    publisher: "GamerBlurb",
    author: "GamerBlurb Team",
    url: "https://gamerblurb.com/articles/how-to-get-to-thunder-bluff-from-orgrimmar-in-wow-forever",
    publishedOn: "2026-11-06",
    scope: "published-forever-guidance",
    license: "All rights reserved; original factual curation only",
    reviewedOn: "2026-11-10",
  },
  {
    product: "wowf",
    id: "E3",
    publisher: "How To Video Game",
    author: "Mrs. and Mr. Video Games",
    url: "https://howtovideogame.com/wow-forever-thunder-bluff-get-to/",
    publishedOn: "2026-11-06",
    scope: "published-forever-guidance",
    license:
      "No open redistribution grant established; original factual curation only",
    reviewedOn: "2026-11-10",
  },
  {
    product: "wowf",
    id: "E4",
    publisher: "Method",
    author: "Geekmandem",
    url: "https://www.method.gg/wow-forever/all-travel-routes-in-wow-forever-boats-zeppelins",
    publishedOn: "2026-10-14",
    scope: "published-forever-guidance-prelaunch",
    license: "All rights reserved; original factual curation only",
    reviewedOn: "2026-11-10",
  },
  {
    product: "wowf", id: "E5", publisher: "Kiljó Kitten",
    url: "https://www.youtube.com/watch?v=6PXvjnhyKgU",
    scope: "published-forever-guidance", license: "Original factual curation only",
    reviewedOn: ROAD_REVIEWED_ON,
  },
  {
    product: "wowf", id: "E6", publisher: "Clan Camp Gaming",
    url: "https://clancamp.gg/wow/forever/zones/camp-gevrek-17223",
    observedOn: "2026-11-10", scope: "published-forever-guidance",
    license: "Original factual curation only", reviewedOn: ROAD_REVIEWED_ON,
  },
  {
    product: "wowf", id: "E7", publisher: "Bind on Forever",
    url: "https://bindonforever.com/zones/stonetalon-mountains",
    publishedOn: "2026-10-11", scope: "published-forever-guidance-prelaunch",
    license: "Original factual curation only", reviewedOn: ROAD_REVIEWED_ON,
  },
  {
    product: "wowf", id: "E8", publisher: "r/wowforever player report",
    url: "https://www.reddit.com/r/wowforever/comments/1y2wluk/faster_way_from_thunder_bluff_to_the_barrens_and/",
    publishedOn: "2026-11-22", scope: "published-forever-guidance",
    license: "Original factual curation only", reviewedOn: ROAD_REVIEWED_ON,
  },
  {
    product: "wowf", id: "E9", publisher: "Bind on Forever",
    url: "https://bindonforever.com/zones/westfall",
    publishedOn: "2026-10-11", scope: "published-forever-guidance-prelaunch",
    license: "Original factual curation only", reviewedOn: ROAD_REVIEWED_ON,
  },
  {
    product: "wowf", id: "E10", publisher: "GAMES.GG",
    url: "https://games.gg/world-of-warcraft/guides/wow-forever-westfall-guide/",
    publishedOn: "2026-11-27", scope: "published-forever-guidance",
    license: "Original factual curation only", reviewedOn: ROAD_REVIEWED_ON,
  },
  {
    product: "wowf", id: "E11", publisher: "Forever Guide",
    url: "https://foreverguide.net/travel/boats-and-zeppelins/",
    scope: "published-forever-guidance", license: "Original factual curation only", reviewedOn: REVIEWED_ON,
  },
  {
    product: "wowf", id: "E12", publisher: "AzerothCompass",
    url: "https://azerothcompass.com/en/wow-forever/travel-map/?map=1&select=s-riverglades",
    observedOn: "2026-11-08", scope: "published-forever-guidance",
    license: "Original factual curation only", reviewedOn: REVIEWED_ON,
  },
  {
    product: "wowf", id: "E13", publisher: "Blizzard Entertainment",
    url: "https://news.blizzard.com/en-us/article/24304071/world-of-warcraft-forever-found-photos-panel-recap",
    publishedOn: "2026-09-12", scope: "published-forever-guidance-prelaunch",
    license: "Original factual curation only", reviewedOn: REVIEWED_ON,
  },
  {
    product: "wowf", id: "E14", publisher: "Daily Respawn",
    url: "https://dailyrespawn.com/article/wow-forever-horde-leveling-route-levels-12-20-step-by-step",
    publishedOn: "2026-11-20", scope: "published-forever-guidance",
    license: "Original factual curation only", reviewedOn: "2026-12-01",
  },
];

const CITIES = [
  ["orgrimmar", "Orgrimmar", ["orgrimmar", "org"]],
  ["thunder-bluff", "Thunder Bluff", ["thunder bluff", "thunderbluff", "tb"]],
  ["crossroads", "Crossroads", ["crossroads", "the crossroads"]],
  ["undercity", "Undercity", ["undercity", "uc"]],
  ["gromgol", "Grom'gol", ["grom'gol", "gromgol"]],
  ["stormwind", "Stormwind", ["stormwind", "sw"]],
  ["ironforge", "Ironforge", ["ironforge"]],
  ["auberdine", "Auberdine", ["auberdine"]],
  ["ratchet", "Ratchet", ["ratchet"]],
  ["booty-bay", "Booty Bay", ["booty bay"]],
  ["steamwheedle-port", "Steamwheedle Port", ["steamwheedle port", "steamwheedle"], ["E11", "E12", "E13"]],
  ["powderfuse-port", "Powderfuse Port", ["powderfuse port", "powderfuse"], ["E11", "E12", "E13"]],
];
const ENDPOINTS = [
  ["orgrimmar-zeppelin-tower", "Orgrimmar zeppelin tower", "orgrimmar"],
  ["tirisfal-zeppelin-tower", "Tirisfal zeppelin tower", "undercity"],
  ["gromgol-zeppelin-tower", "Grom'gol zeppelin tower", "gromgol"],
  ["stormwind-harbour", "Stormwind Harbour", "stormwind"],
  ["auberdine-dock", "Auberdine dock", "auberdine"],
  ["stormwind-tram", "Stormwind tram entrance", "stormwind"],
  ["ironforge-tram", "Ironforge tram entrance", "ironforge"],
  ["ratchet-docks", "Ratchet docks", "ratchet", ["E11", "E12"]],
  ["booty-bay-docks", "Booty Bay docks", "booty-bay", ["E11", "E12"]],
  ["steamwheedle-dock", "Steamwheedle Port dock", "steamwheedle-port", ["E11", "E12"]],
  ["powderfuse-dock", "Powderfuse Port dock", "powderfuse-port", ["E11", "E12"]],
];
const ZONES = [
  ["mulgore", "Mulgore", ["mulgore"], ["E5", "E6"]],
  ["stonetalon-mountains", "Stonetalon Mountains", ["stonetalon mountains", "stonetalon"], ["E5", "E7"]],
  ["barrens", "The Barrens", ["the barrens", "barrens"], ["E7", "E8"]],
  ["ashenvale", "Ashenvale", ["ashenvale"], ["E7"]],
  ["astranaar", "Astranaar", ["astranaar"], ["E7"], "town"],
  ["elwynn-forest", "Elwynn Forest", ["elwynn forest", "elwynn"], ["E9", "E10"]],
  ["westfall", "Westfall", ["westfall"], ["E9", "E10"]],
];
const MASTERS = [
  {
    city: "orgrimmar",
    npcId: 3310,
    taxiNode: 23,
    name: "Doras",
    questId: 6385,
  },
  {
    city: "thunder-bluff",
    npcId: 2995,
    taxiNode: 22,
    name: "Tal",
    questId: 6363,
  },
  {
    city: "crossroads",
    npcId: 3615,
    taxiNode: 25,
    name: "Devrak",
    questId: 6361,
  },
];
// Every direction below is independently enumerated in the cited evidence.
const FLIGHTS = ["23>22", "22>23", "23>25", "25>23", "25>22", "22>25"];
const TRANSPORTS = [
  ["orgrimmar-zeppelin-tower", "tirisfal-zeppelin-tower", "zeppelin", "Horde"],
  ["tirisfal-zeppelin-tower", "orgrimmar-zeppelin-tower", "zeppelin", "Horde"],
  ["tirisfal-zeppelin-tower", "gromgol-zeppelin-tower", "zeppelin", "Horde"],
  ["gromgol-zeppelin-tower", "tirisfal-zeppelin-tower", "zeppelin", "Horde"],
  ["orgrimmar-zeppelin-tower", "gromgol-zeppelin-tower", "zeppelin", "Horde"],
  ["gromgol-zeppelin-tower", "orgrimmar-zeppelin-tower", "zeppelin", "Horde"],
  ["stormwind-tram", "ironforge-tram", "tram", "Alliance"],
  ["ironforge-tram", "stormwind-tram", "tram", "Alliance"],
  ["stormwind-harbour", "auberdine-dock", "boat", "Alliance"],
  ["auberdine-dock", "stormwind-harbour", "boat", "Alliance"],
  ["ratchet-docks", "booty-bay-docks", "boat", "neutral", ["E4", "E11", "E12"]],
  ["booty-bay-docks", "ratchet-docks", "boat", "neutral", ["E11", "E12"]],
  ["steamwheedle-dock", "powderfuse-dock", "boat", "neutral", ["E4", "E11", "E12", "E13"]],
  ["powderfuse-dock", "steamwheedle-dock", "boat", "neutral", ["E11", "E12"]],
];
const ROAD_STEPS = [
  "Leave Orgrimmar through the main gate and follow the road south toward Razor Hill.",
  "Turn west toward the Southfury bridge and continue past Far Watch Post.",
  "Follow the Barrens road south toward Crossroads, then Camp Taurajo.",
  "Turn west through the pass into Mulgore toward Bloodhoof Village.",
  "Head north toward the base of Thunder Bluff and use the lifts to reach the city.",
];
const STONETALON_STEPS = [
  "In northern Mulgore, look for the Camp Gev'rek signpost near 37.5, 14.3 on the Mulgore map. That point is the fork, not the zone border.",
  "Follow the sign for Stonetalon Mountains through the hills at Gloomrise into southern Stonetalon. Stay on the trail and watch for hostile spiders in the area.",
];
const ROADS = [
  { id: "org-tb-road", from: "orgrimmar", to: "thunder-bluff", faction: "Horde", sourceIds: ["E2", "E3"], steps: ROAD_STEPS },
  { id: "tb-org-road", from: "thunder-bluff", to: "orgrimmar", faction: "Horde", sourceIds: ["E2", "E3", "E14"], steps: [
    "Take a lift down from Thunder Bluff. Follow the road south through Bloodhoof Village in Mulgore.",
    "Take the eastbound pass into the Barrens and go through Camp Taurajo. Follow the Gold Road north to the Crossroads.",
    "From the Crossroads, head north to the Durotar junction. Take the east road past Far Watch Post and cross the Southfury River toward Razor Hill.",
    "At Razor Hill, follow the road north to Orgrimmar’s main gate.",
  ] },
  { id: "mulgore-crossroads-road", from: "mulgore", to: "crossroads", faction: "Horde", sourceIds: ["E14"], steps: [
    "Follow the road east out of Mulgore through the pass into the Barrens. Continue through Camp Taurajo.",
    "Take the Gold Road north from Camp Taurajo to the Crossroads.",
  ] },
  { id: "tb-stonetalon-road", from: "thunder-bluff", to: "stonetalon-mountains", faction: "neutral", sourceIds: ["E2", "E3", "E5", "E6"], steps: [
    "Take one of the Thunder Bluff lifts down to Mulgore, then head northwest across the plains toward the hills.",
    ...STONETALON_STEPS,
  ] },
  { id: "mulgore-stonetalon-road", from: "mulgore", to: "stonetalon-mountains", faction: "neutral", sourceIds: ["E5", "E6"], steps: STONETALON_STEPS },
  { id: "barrens-stonetalon-road", from: "barrens", to: "stonetalon-mountains", faction: "neutral", sourceIds: ["E7", "E8"], steps: [
    "From the Crossroads area, take the road west out of the Barrens toward Stonetalon Mountains.",
    "The road enters southeastern Stonetalon near Camp Aparaje and Grimtotem Post.",
  ] },
  { id: "stonetalon-barrens-road", from: "stonetalon-mountains", to: "barrens", faction: "neutral", sourceIds: ["E7", "E8"], steps: [
    "Head for southeastern Stonetalon, in the Malaka'jin and Camp Aparaje area.",
    "Follow the road east over the zone border. It leads toward the Crossroads in the Barrens.",
  ] },
  ...["astranaar", "ashenvale"].map(from => ({ id: `${from}-stonetalon-road`, from, to: "stonetalon-mountains", faction: "neutral", sourceIds: ["E7"], steps: [
    "In Ashenvale, look south of Astranaar for the entrance to Talondeep Path, around 42, 72 on the Ashenvale map.",
    "Take the tunnel to Stonetalon Mountains on the Webwinder Path side.",
  ] })),
  { id: "elwynn-westfall-road", from: "elwynn-forest", to: "westfall", faction: "neutral", sourceIds: ["E9", "E10"], steps: [
    "Take the road west out of Elwynn Forest. It enters northeastern Westfall near Jansen Stead.",
    "Continue toward Sentinel Hill if you want the main Westfall quest hub.",
  ] },
  { id: "westfall-elwynn-road", from: "westfall", to: "elwynn-forest", faction: "neutral", sourceIds: ["E9", "E10"], steps: [
    "From the Sentinel Hill area, follow the road toward northeastern Westfall and Jansen Stead.",
    "Follow the road across the border into western Elwynn Forest.",
  ] },
];
function freeze(value) {
  if (value && typeof value === "object") {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
module.exports = freeze({
  COMMIT,
  BUILD,
  REVIEWED_ON,
  INPUTS,
  SOURCES,
  CITIES,
  ENDPOINTS,
  MASTERS,
  FLIGHTS,
  TRANSPORTS,
  ZONES,
  ROADS,
});
