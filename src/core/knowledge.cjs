"use strict";
const buildCompat = require("./build-compat.cjs");
const { latinName } = require("./latin-name.cjs");
const { bundledPrerequisites, prerequisiteFacts } = require("./quest-prerequisites.cjs");
// Application code: MIT. Compiled publisher facts: CC BY 4.0 (see data/forever/NOTICE).
const { createHash } = require("node:crypto");
const FILES = Object.freeze([
  "quests.enUS.json",
  "npcs.json",
  "creature_details.enUS.json",
  "item_hotfixes.enUS.json",
  "turn_ins.json",
  "objectives.json",
]);
// Optional per-build name sources: only reward item names and qualities are read
// from them. A build lists them in its source lock only when upstream published them.
const OPTIONAL_FILES = Object.freeze(["vendors.json", "tooltip_scan.enUS.json"]);
// Classic faction IDs with well-known English names. Unknown IDs keep only their ID.
const FACTIONS = Object.freeze({
  21: "Booty Bay", 47: "Ironforge", 54: "Gnomeregan Exiles", 59: "Thorium Brotherhood",
  67: "Horde", 68: "Undercity", 69: "Darnassus", 70: "Syndicate", 72: "Stormwind",
  76: "Orgrimmar", 81: "Thunder Bluff", 87: "Bloodsail Buccaneers",
  92: "Gelkis Clan Centaur", 93: "Magram Clan Centaur", 169: "Steamwheedle Cartel",
  270: "Zandalar Tribe", 349: "Ravenholdt", 369: "Gadgetzan", 469: "Alliance",
  470: "Ratchet", 471: "Wildhammer Clan", 509: "League of Arathor", 510: "The Defilers",
  529: "Argent Dawn", 530: "Darkspear Trolls", 576: "Timbermaw Hold", 577: "Everlook",
  589: "Wintersaber Trainers", 609: "Cenarion Circle", 729: "Frostwolf Clan",
  730: "Stormpike Guard", 749: "Hydraxian Waterlords", 809: "Shen'dralar",
  889: "Warsong Outriders", 890: "Silverwing Sentinels", 909: "Darkmoon Faire",
  910: "Brood of Nozdormu",
});
const BUILD = /^\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,8}$/;
const COMMIT = /^[a-f0-9]{40}$/;
const ATTRIBUTION =
  "Data from Efficient Games (https://efficient.games), licensed under CC BY 4.0.";
// Per-file download/compile guard. The current client build's quest file is ~5.2 MB;
// each build's six files and the compiled pack keep their separate 12 MB bound.
const LIMIT = 8 * 1024 * 1024;
const TOTAL = 12 * 1024 * 1024;
const MAX_BUILDS = 12;
const id = (v) => Number.isSafeInteger(v) && v > 0 && v <= 2147483647;
const number = (v, max = 2147483647) =>
  Number.isSafeInteger(v) && v >= 0 && v <= max;
const text = (v, max = 200) =>
  typeof v === "string" &&
  v.length > 0 &&
  v.length <= max &&
  !/[\x00-\x1f\x7f]/.test(v);
const object = (v) => v && typeof v === "object" && !Array.isArray(v);
const day = (v) =>
  typeof v === "string" &&
  /^\d{4}-\d\d-\d\d$/.test(v) &&
  new Date(v).toISOString().slice(0, 10) === v;
const hash = (v) => createHash("sha256").update(v).digest("hex");
const observedBuild = (p) =>
  p?.source?.kind === "wow-addon" &&
  typeof p.source.updatedAt === "string" &&
  Number.isFinite(Date.parse(p.source.updatedAt)) &&
  BUILD.test(p.clientBuild);
function fail() {
  throw Error("Invalid Forever reference data.");
}
// ChrRaces.PlayableRaceBit of the eight classic races: Human 0, Orc 1, Dwarf 2, Night Elf 3,
// Undead 4, Tauren 5, Gnome 6, Troll 7.
const ALLIANCE_RACES = 0b01001101,
  HORDE_RACES = 0b10110010;
/**
 * The side a quest's race mask allows (16 hex digits, every bit set = every race), or null
 * when it allows races of both sides, none of the classic races, or everyone.
 */
function raceMaskSide(mask) {
  if (typeof mask !== "string" || !/^[a-f0-9]{16}$/.test(mask) || /^f{16}$/.test(mask))
    return null;
  const low = parseInt(mask.slice(-2), 16);
  const alliance = (low & ALLIANCE_RACES) !== 0,
    horde = (low & HORDE_RACES) !== 0;
  return alliance === horde ? null : alliance ? "Alliance" : "Horde";
}
function checkKeys(value, allowed) {
  if (!object(value) || Object.keys(value).some((k) => !allowed.includes(k)))
    fail();
}
function entries(v, max = 30000) {
  if (!object(v) || Object.keys(v).length > max) fail();
  return Object.entries(v);
}
function position(v) {
  if (
    !object(v) ||
    !id(v.uiMap) ||
    !["mapX", "mapY"].every(
      (k) =>
        typeof v[k] === "number" &&
        Number.isFinite(v[k]) &&
        v[k] >= 0 &&
        v[k] <= 1,
    )
  )
    return null;
  return { mapId: v.uiMap, x: v.mapX, y: v.mapY };
}
/**
 * Reward item names and qualities from one build's parsed datasets: item hotfixes,
 * then vendor listings, then the tooltip scan (the only quality source).
 */
function rewardItemFacts(raw) {
  const names = {},
    quality = {};
  for (const [key, r] of entries(raw.item_hotfixes?.items))
    if (id(+key) && r?.status === "valid" && text(r.name) && id(r.sources))
      names[key] = r.name;
  if (raw.vendors)
    for (const [, v] of entries(raw.vendors.vendors, 5000))
      for (const [, e] of object(v?.entries) ? entries(v.entries, 5000) : [])
        if (id(e?.itemId) && text(e.name) && latinName(e.name) && !names[e.itemId])
          names[e.itemId] = e.name;
  if (raw.tooltip_scan)
    for (const [key, r] of entries(raw.tooltip_scan.items))
      if (id(+key) && object(r)) {
        if (text(r.name) && !names[key]) names[key] = r.name;
        if (number(r.quality, 7)) quality[key] = r.quality;
      }
  return { names, quality };
}
/**
 * Fill gaps in `into` from `from` (both rewardItemFacts results); `into` wins.
 */
function mergeItemFacts(into, from) {
  for (const k of ["names", "quality"])
    for (const [key, v] of Object.entries(from?.[k] || {}))
      if (into[k][key] === undefined) into[k][key] = v;
  return into;
}
function normalizeData(inputs, { commit, build, itemFacts } = {}) {
  if (!COMMIT.test(commit) || !BUILD.test(build)) fail();
  let total = 0,
    dropped = 0;
  const raw = {},
    files = {};
  const optional = (fn) => {
    try {
      return fn();
    } catch {
      dropped++;
      return null;
    }
  };
  for (const name of [
    ...FILES,
    ...OPTIONAL_FILES.filter((n) => inputs[n] !== undefined),
  ]) {
    let input = inputs[name];
    const bytes =
      typeof input === "string" || Buffer.isBuffer(input)
        ? Buffer.from(input)
        : Buffer.from(JSON.stringify(input));
    if (bytes.length > LIMIT || (total += bytes.length) > TOTAL)
      fail();
    const d =
      typeof input === "string" || Buffer.isBuffer(input)
        ? JSON.parse(bytes.toString("utf8"))
        : input;
    const m = d?.meta,
      dataset = name.split(".")[0];
    if (
      !object(m) ||
      m.dataset !== dataset ||
      m.product !== "wowf" ||
      m.clientBuild !== build ||
      m.schemaVersion !== 1 ||
      m.license !== "CC BY 4.0" ||
      m.attribution !== ATTRIBUTION ||
      !id(m.sources) ||
      !day(m.collectedOn?.first) ||
      !day(m.collectedOn?.last) ||
      m.collectedOn.first > m.collectedOn.last ||
      (name.includes(".enUS.")
        ? m.locale !== "enUS"
        : m.locale !== undefined && m.locale !== "enUS")
    )
      fail();
    raw[dataset] = d;
    files[name] = {
      sha256: hash(bytes),
      bytes: bytes.length,
      sources: m.sources,
      collectedOn: { first: m.collectedOn.first, last: m.collectedOn.last },
      url: `https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/${commit}/data/wowf/${build}/${name}`,
    };
  }
  const dates = Object.values(files).map((f) => f.collectedOn.last);
  const pack = {
    schemaVersion: 1,
    product: "wowf",
    build,
    locale: "enUS",
    sourceCommit: commit,
    license: "CC BY 4.0",
    attribution: ATTRIBUTION,
    observedThrough: dates.sort().at(-1),
    files,
    quests: {},
    npcs: {},
    creatures: {},
    items: {},
    counts: { dropped: 0 },
  };
  const names = {};
  for (const [key, r] of entries(raw.item_hotfixes.items))
    if (id(+key) && r?.status === "valid" && text(r.name) && id(r.sources)) {
      names[key] = r.name;
      pack.items[key] = { id: +key, name: r.name, sources: r.sources };
    }
  // Reward-only name sources (vendor listings, tooltip scan, and optionally other
  // pinned builds' facts). They never add rows to pack.items.
  const facts = rewardItemFacts(raw);
  if (itemFacts !== undefined) {
    if (!object(itemFacts?.names) || !object(itemFacts?.quality)) fail();
    const checked = { names: {}, quality: {} };
    for (const [key, v] of entries(itemFacts.names, 100000))
      if (id(+key) && text(v)) checked.names[key] = v;
    for (const [key, v] of entries(itemFacts.quality, 100000))
      if (id(+key) && number(v, 7)) checked.quality[key] = v;
    mergeItemFacts(facts, checked);
  }
  const { names: rewardNames, quality } = facts;
  const creatures = {};
  for (const [key, r] of entries(raw.creature_details.creatures))
    if (id(+key) && text(r?.name) && id(r.sources)) {
      creatures[key] = r.name;
      pack.creatures[key] = { id: +key, name: r.name, sources: r.sources };
    }
  for (const [key, q] of entries(raw.quests.quests))
    optional(() => {
      if (!id(+key) || !object(q) || !text(q.title) || !id(q.sources)) fail();
      const record = {
        id: +key,
        title: q.title,
        sources: q.sources,
        observedInPlay: false,
        givers: [],
        turnIns: [],
        objectiveLocations: [],
        mentions: [],
        rewards: { items: [], choices: [] },
      };
      for (const k of ["level", "minLevel"])
        if (q[k] !== undefined) {
          if (!number(q[k], 1000)) fail();
          record[k] = q[k];
        }
      if (id(q.nextQuestId)) record.nextQuestId = q.nextQuestId;
      if (typeof q.raceMask === "string" && /^[a-f0-9]{16}$/.test(q.raceMask))
        record.raceMask = q.raceMask;
      // Short delivery evidence only; narrative descriptions are deliberately never copied.
      if (text(q.objectivesText, 500))
        record.objectiveEvidence = q.objectivesText;
      record.objectives = [];
      if (Array.isArray(q.objectives))
        for (const o of q.objectives.slice(0, 10))
          optional(() => {
            if (
              !object(o) ||
              !number(o.storageIndex, 9) ||
              !text(o.type, 40) ||
              !number(o.amount, 100000)
            )
              fail();
            record.objectives.push({
              index: o.storageIndex + 1,
              type: o.type,
              required: o.amount,
              ...(id(o.objectId) ? { objectId: o.objectId } : {}),
              ...(text(o.text) ? { text: o.text } : {}),
            });
            return true;
          });
      for (const kind of ["items", "choices"])
        if (Array.isArray(q.rewards?.[kind]))
          for (const r of q.rewards[kind].slice(0, 12))
            optional(() => {
              if (!id(r.itemId) || !id(r.count)) fail();
              record.rewards[kind].push({
                itemId: r.itemId,
                count: r.count,
                name: rewardNames[r.itemId] || `Item #${r.itemId}`,
                ...(quality[r.itemId] !== undefined
                  ? { quality: quality[r.itemId] }
                  : {}),
              });
              return true;
            });
      if (number(q.rewards?.money))
        record.rewards.moneyCopper = q.rewards.money;
      const reputation = [];
      if (Array.isArray(q.rewards?.reputation))
        for (const r of q.rewards.reputation.slice(0, 10))
          optional(() => {
            if (
              !id(r?.factionId) ||
              !Number.isSafeInteger(r.tier) ||
              Math.abs(r.tier) > 9 ||
              (r.override !== undefined &&
                (!Number.isSafeInteger(r.override) ||
                  Math.abs(r.override) > 10000000))
            )
              fail();
            // Upstream overrides are stored in hundredths of a reputation point.
            const amount = r.override ? Math.trunc(r.override / 100) : undefined;
            if (!r.tier && !amount) return true;
            if (reputation.some((x) => x.factionId === r.factionId)) fail();
            reputation.push({
              factionId: r.factionId,
              tier: r.tier,
              ...(amount ? { amount } : {}),
            });
            return true;
          });
      if (reputation.length) record.rewards.reputation = reputation.slice(0, 5);
      optional(() => {
        const d = q.rewards?.xpDifficulty,
          m = q.rewards?.xpMultiplier;
        if (d === undefined && m === undefined) return true;
        if (
          !number(d, 10) ||
          typeof m !== "number" ||
          !Number.isFinite(m) ||
          m < 0 ||
          m > 10
        )
          fail();
        record.rewards.xp = { difficulty: d, multiplier: m };
        return true;
      });
      const spells = [];
      for (const s of [
        q.rewards?.spellId,
        ...(Array.isArray(q.rewards?.displaySpells)
          ? q.rewards.displaySpells.slice(0, 10).map((d) => d?.spellId)
          : []),
      ])
        if (id(s) && !spells.some((x) => x.spellId === s))
          spells.push({ spellId: s });
        else if (s !== undefined && !id(s)) dropped++;
      if (spells.length) record.rewards.spells = spells.slice(0, 6);
      pack.quests[key] = record;
      return true;
    });
  for (const [collection, kind] of [
    ["npcs", "npc"],
    ["objects", "object"],
  ])
    for (const [key, n] of entries(raw.npcs[collection]))
      optional(() => {
        if (!id(+key) || !object(n) || !text(n.name) || !id(n.sources)) fail();
        // "Unknown" is the game's placeholder for a name that had not loaded; it is not a name.
        if (n.name === "Unknown") fail();
        // A name seen in another language: the English creature name, or the row is left out.
        const name = latinName(n.name) ? n.name : kind === "npc" ? creatures[key] : undefined;
        if (!text(name)) fail();
        const npc = {
          id: +key,
          kind,
          name,
          sources: n.sources,
          positions: [],
          ...(day(n.lastSeen) ? { lastSeen: n.lastSeen } : {}),
          ...(n.side === "Horde" || n.side === "Alliance"
            ? { side: n.side }
            : {}),
        };
        for (const p of Array.isArray(n.positions)
          ? n.positions.slice(0, 100)
          : []) {
          const pos = position(p);
          if (pos) npc.positions.push(pos);
          else dropped++;
        }
        pack.npcs[`${kind}:${key}`] = npc;
        for (const [field, out] of [
          ["offers", "givers"],
          ["takes", "turnIns"],
        ])
          for (const [questId, observation] of n[field] === undefined
            ? []
            : optional(() => entries(n[field], 5000)) || []) {
            optional(() => {
              checkKeys(
                observation,
                field === "offers"
                  ? [
                      "title",
                      "level",
                      "frequency",
                      "repeatable",
                      "legendary",
                      "important",
                      "meta",
                      "infoId",
                    ]
                  : ["title", "level"],
              );
              if (
                !id(+questId) ||
                !text(observation.title) ||
                !observation.title.trim() ||
                (observation.level !== undefined &&
                  !number(observation.level, 1000))
              )
                fail();
              for (const k of ["repeatable", "legendary", "important", "meta"])
                if (
                  observation[k] !== undefined &&
                  typeof observation[k] !== "boolean"
                )
                  fail();
              for (const k of ["frequency", "infoId"])
                if (observation[k] !== undefined && !number(observation[k]))
                  fail();
              const q = pack.quests[questId];
              if (!q) return true;
              q[out].push({ id: npc.id, kind });
              q.observedInPlay = true;
              if (npc.side) {
                q.sides ||= [];
                if (!q.sides.includes(npc.side)) q.sides.push(npc.side);
              }
              return true;
            });
          }
        return true;
      });
  for (const [key, objectives] of entries(raw.objectives.quests)) {
    const q = pack.quests[key];
    if (!q) continue;
    for (const [index, o] of entries(objectives, 20))
      optional(() => {
        if (
          !id(+index) ||
          +index > 10 ||
          !text(o?.type, 40) ||
          !number(o.required, 100000) ||
          !id(o.gains) ||
          !id(o.sources)
        )
          fail();
        const positions = [];
        for (const p of Array.isArray(o.positions)
          ? o.positions.slice(0, 100)
          : []) {
          const pos = position(p);
          if (pos) positions.push(pos);
          else dropped++;
        }
        q.objectiveLocations.push({
          index: +index,
          type: o.type,
          required: o.required,
          gains: o.gains,
          sources: o.sources,
          positions,
        });
        q.observedInPlay = true;
        return true;
      });
  }
  for (const [key, observations] of entries(raw.turn_ins.quests)) {
    const q = pack.quests[key];
    if (!q || !Array.isArray(observations)) continue;
    q.observedXP = [];
    for (const r of observations.slice(0, 50))
      optional(() => {
        if (!number(r?.level, 1000) || !number(r.xp) || !id(r.sources)) fail();
        q.observedXP.push({ level: r.level, xp: r.xp, sources: r.sources });
        q.observedInPlay = true;
        return true;
      });
  }
  for (const q of Object.values(pack.quests)) {
    const evidence = q.objectiveEvidence;
    if (
      !evidence ||
      !/^\s*(speak (?:to|with)|report to|deliver|bring|return to|meet)\b/i.test(
        evidence,
      )
    )
      continue;
    for (const n of Object.values(pack.npcs)) {
      if (n.kind !== "npc") continue;
      const escaped = n.name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (
        new RegExp(
          `(?:^|[^\\p{L}\\p{N}])${escaped}(?=$|[^\\p{L}\\p{N}])`,
          "iu",
        ).test(evidence)
      )
        q.mentions.push({
          id: n.id,
          kind: "npc",
          relationship: "mentioned-in-objective",
        });
      if (q.mentions.length >= 10) break;
    }
  }
  // A quest only one side's races may take says which side it is for, where no quest
  // giver or finisher with a recorded side did.
  for (const q of Object.values(pack.quests)) {
    const side = q.sides?.length ? null : raceMaskSide(q.raceMask);
    if (side) q.sides = [side];
  }
  pack.counts = {
    quests: Object.keys(pack.quests).length,
    observedQuests: Object.values(pack.quests).filter((q) => q.observedInPlay)
      .length,
    npcs: Object.values(pack.npcs).filter((n) => n.kind === "npc").length,
    objects: Object.values(pack.npcs).filter((n) => n.kind === "object").length,
    approachedObjects: Object.keys(raw.npcs.approached || {}).length,
    creatureNames: Object.keys(creatures).length,
    itemNames: Object.keys(names).length,
    turnInQuests: Object.keys(raw.turn_ins.quests).length,
    objectiveQuests: Object.keys(raw.objectives.quests).length,
    dropped,
  };
  return pack;
}
function validateFiles(files, commit, build) {
  if (
    !object(files) ||
    FILES.some((n) => !Object.hasOwn(files, n)) ||
    Object.keys(files).some((n) => !FILES.includes(n) && !OPTIONAL_FILES.includes(n))
  )
    fail();
  for (const n of Object.keys(files)) {
    const f = files[n];
    checkKeys(f, ["sha256", "bytes", "sources", "collectedOn", "url"]);
    if (
      !/^([a-f0-9]{64})$/.test(f.sha256) ||
      !number(f.bytes, LIMIT) ||
      !id(f.sources) ||
      !day(f.collectedOn?.first) ||
      !day(f.collectedOn?.last) ||
      f.url !==
        `https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/${commit}/data/wowf/${build}/${n}`
    )
      fail();
  }
}
function validatePack(p) {
  if (
    !object(p) ||
    Buffer.byteLength(JSON.stringify(p)) > TOTAL ||
    p.schemaVersion !== 1 ||
    p.product !== "wowf" ||
    !BUILD.test(p.build) ||
    p.locale !== "enUS" ||
    !COMMIT.test(p.sourceCommit) ||
    p.license !== "CC BY 4.0" ||
    p.attribution !== ATTRIBUTION ||
    !day(p.observedThrough)
  )
    fail();
  const allowed = new Set([
    "schemaVersion",
    "product",
    "build",
    "locale",
    "sourceCommit",
    "license",
    "attribution",
    "observedThrough",
    "files",
    "quests",
    "npcs",
    "counts",
    "creatures",
    "items",
    "builds",
  ]);
  if (Object.keys(p).some((k) => !allowed.has(k))) fail();
  for (const collection of ["creatures", "items"])
    for (const [key, row] of entries(p[collection])) {
      checkKeys(row, ["id", "name", "sources"]);
      if (!id(+key) || row.id !== +key || !text(row.name) || !id(row.sources))
        fail();
    }
  validateFiles(p.files, p.sourceCommit, p.build);
  // Multi-build packs list every merged build newest-first; the first entry is the
  // pack's own build/commit/files, so single-build consumers stay unchanged.
  if (p.builds !== undefined) {
    if (
      !Array.isArray(p.builds) ||
      p.builds.length < 1 ||
      p.builds.length > MAX_BUILDS
    )
      fail();
    const seen = new Set();
    p.builds.forEach((b, i) => {
      checkKeys(b, ["build", "sourceCommit", "observedThrough", "files"]);
      const key = `${b.build}@${b.sourceCommit}`;
      if (
        !BUILD.test(b.build) ||
        !COMMIT.test(b.sourceCommit) ||
        !day(b.observedThrough) ||
        b.observedThrough > p.observedThrough ||
        seen.has(key)
      )
        fail();
      seen.add(key);
      validateFiles(b.files, b.sourceCommit, b.build);
      if (
        i === 0 &&
        (b.build !== p.build ||
          b.sourceCommit !== p.sourceCommit ||
          JSON.stringify(b.files) !== JSON.stringify(p.files))
      )
        fail();
    });
  }
  for (const [key, q] of entries(p.quests)) {
    checkKeys(q, [
      "id",
      "title",
      "sources",
      "observedInPlay",
      "givers",
      "turnIns",
      "objectiveLocations",
      "mentions",
      "rewards",
      "level",
      "minLevel",
      "nextQuestId",
      "raceMask",
      "objectiveEvidence",
      "objectives",
      "sides",
      "observedXP",
    ]);
    checkKeys(q.rewards, [
      "items",
      "choices",
      "moneyCopper",
      "reputation",
      "xp",
      "spells",
    ]);
    if (
      !id(+key) ||
      q?.id !== +key ||
      !text(q.title) ||
      !id(q.sources) ||
      typeof q.observedInPlay !== "boolean"
    )
      fail();
    for (const k of [
      "givers",
      "turnIns",
      "mentions",
      "objectiveLocations",
      "objectives",
    ])
      if (!Array.isArray(q[k]) || q[k].length > 100) fail();
    if (q.nextQuestId !== undefined && !id(q.nextQuestId)) fail();
    if (q.objectiveEvidence !== undefined && !text(q.objectiveEvidence, 500))
      fail();
    for (const k of ["level", "minLevel"])
      if (q[k] !== undefined && !number(q[k], 1000)) fail();
    if (
      q.raceMask !== undefined &&
      (typeof q.raceMask !== "string" || !/^[a-f0-9]{16}$/.test(q.raceMask))
    )
      fail();
    if (
      q.sides !== undefined &&
      (!Array.isArray(q.sides) ||
        q.sides.length > 2 ||
        q.sides.some((s) => !["Horde", "Alliance"].includes(s)))
    )
      fail();
    for (const k of ["givers", "turnIns", "mentions"])
      for (const r of q[k]) {
        checkKeys(
          r,
          k === "mentions" ? ["id", "kind", "relationship"] : ["id", "kind"],
        );
        if (
          !id(r?.id) ||
          !["npc", "object"].includes(r.kind) ||
          !p.npcs[`${r.kind}:${r.id}`] ||
          (k === "mentions" && r.relationship !== "mentioned-in-objective")
        )
          fail();
      }
    for (const o of q.objectives)
      if (
        !id(o?.index) ||
        o.index > 10 ||
        !text(o.type, 40) ||
        !number(o.required, 100000) ||
        (o.objectId !== undefined && !id(o.objectId)) ||
        (o.text !== undefined && !text(o.text))
      )
        fail();
    for (const o of q.objectiveLocations)
      if (
        !id(o?.index) ||
        o.index > 10 ||
        !text(o.type, 40) ||
        !number(o.required, 100000) ||
        !id(o.gains) ||
        !id(o.sources) ||
        !Array.isArray(o.positions) ||
        o.positions.length > 100 ||
        o.positions.some(
          (pos) => !position({ uiMap: pos.mapId, mapX: pos.x, mapY: pos.y }),
        )
      )
        fail();
    if (q.rewards?.moneyCopper !== undefined && !number(q.rewards.moneyCopper))
      fail();
    if (
      q.observedXP !== undefined &&
      (!Array.isArray(q.observedXP) ||
        q.observedXP.length > 50 ||
        q.observedXP.some(
          (o) => !number(o.level, 1000) || !number(o.xp) || !id(o.sources),
        ))
    )
      fail();
    for (const k of ["items", "choices"])
      if (
        !Array.isArray(q.rewards?.[k]) ||
        q.rewards[k].length > 12 ||
        q.rewards[k].some((r) => {
          checkKeys(r, ["itemId", "count", "name", "quality"]);
          return (
            !id(r.itemId) ||
            !id(r.count) ||
            !text(r.name) ||
            (r.quality !== undefined && !number(r.quality, 7))
          );
        })
      )
        fail();
    const { reputation, xp, spells } = q.rewards;
    if (
      reputation !== undefined &&
      (!Array.isArray(reputation) ||
        !reputation.length ||
        reputation.length > 5 ||
        reputation.some((r) => {
          checkKeys(r, ["factionId", "tier", "amount"]);
          return (
            !id(r.factionId) ||
            !Number.isSafeInteger(r.tier) ||
            Math.abs(r.tier) > 9 ||
            (r.amount !== undefined &&
              (!Number.isSafeInteger(r.amount) ||
                r.amount === 0 ||
                Math.abs(r.amount) > 100000))
          );
        }))
    )
      fail();
    if (xp !== undefined) {
      checkKeys(xp, ["difficulty", "multiplier"]);
      if (
        !number(xp.difficulty, 10) ||
        typeof xp.multiplier !== "number" ||
        !(xp.multiplier >= 0 && xp.multiplier <= 10)
      )
        fail();
    }
    if (
      spells !== undefined &&
      (!Array.isArray(spells) ||
        !spells.length ||
        spells.length > 6 ||
        spells.some((r) => {
          checkKeys(r, ["spellId"]);
          return !id(r.spellId);
        }))
    )
      fail();
  }
  for (const [key, n] of entries(p.npcs)) {
    checkKeys(n, [
      "id",
      "kind",
      "name",
      "sources",
      "positions",
      "lastSeen",
      "side",
    ]);
    if (
      !id(n?.id) ||
      !["npc", "object"].includes(n.kind) ||
      key !== `${n.kind}:${n.id}` ||
      !text(n.name) ||
      !id(n.sources) ||
      !Array.isArray(n.positions) ||
      n.positions.length > 100 ||
      n.positions.some(
        (pos) => !position({ uiMap: pos.mapId, mapX: pos.x, mapY: pos.y }),
      )
    )
      fail();
  }
  for (const n of Object.values(p.npcs))
    if (
      (n.lastSeen !== undefined && !day(n.lastSeen)) ||
      (n.side !== undefined && !["Horde", "Alliance"].includes(n.side))
    )
      fail();
  for (const [key, count] of entries(p.counts, 20))
    if (!number(count, 1000000)) fail();
  // Reject arbitrary cached fields, including private/narrative values, recursively.
  const keys = new Set([
    ...allowed,
    "id",
    "title",
    "sources",
    "observedInPlay",
    "givers",
    "turnIns",
    "objectiveLocations",
    "mentions",
    "rewards",
    "level",
    "minLevel",
    "nextQuestId",
    "raceMask",
    "objectiveEvidence",
    "objectives",
    "sides",
    "observedXP",
    "items",
    "choices",
    "moneyCopper",
    "quality",
    "reputation",
    "factionId",
    "tier",
    "amount",
    "difficulty",
    "multiplier",
    "spells",
    "spellId",
    "itemId",
    "count",
    "name",
    "index",
    "type",
    "required",
    "objectId",
    "text",
    "kind",
    "relationship",
    "gains",
    "positions",
    "lastSeen",
    "side",
    "mapId",
    "x",
    "y",
    "xp",
    "sha256",
    "bytes",
    "collectedOn",
    "first",
    "last",
    "url",
    ...FILES,
    ...OPTIONAL_FILES,
    "builds",
    "observedQuests",
    "objects",
    "approachedObjects",
    "creatureNames",
    "itemNames",
    "turnInQuests",
    "objectiveQuests",
    "dropped",
  ]);
  function walk(v, depth = 0) {
    if (depth > 10) fail();
    if (typeof v === "string" && !text(v, 700)) fail();
    if (typeof v === "number" && !Number.isFinite(v)) fail();
    if (v === null) fail();
    if (Array.isArray(v)) {
      if (v.length > 30000) fail();
      v.forEach((x) => walk(x, depth + 1));
    } else if (object(v))
      for (const [k, x] of Object.entries(v)) {
        if (!keys.has(k) && !/^\d+$/.test(k) && !/^(npc|object):\d+$/.test(k))
          fail();
        walk(x, depth + 1);
      }
  }
  walk(p);
  return p;
}
// Bounded caps for unions; they never exceed the validator's own array limits.
const MERGE_CAPS = Object.freeze({
  positions: 100,
  refs: 100,
  mentions: 10,
  objectivePositions: 100,
  observedXP: 50,
});
const pointKey = (p) => `${p.mapId}:${p.x}:${p.y}`;
function union(lists, key, cap) {
  const seen = new Set(),
    out = [];
  for (const list of lists)
    for (const row of list || []) {
      const k = key(row);
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(structuredClone(row));
      if (out.length >= cap) return out;
    }
  return out;
}
const newest = (rows, field) => rows.find((r) => r[field] !== undefined)?.[field];
const latestDay = (values) =>
  values.filter((v) => v !== undefined).sort().at(-1);
const hasRewards = (r) =>
  r.items.length > 0 || r.choices.length > 0 || r.moneyCopper !== undefined;
function mergeQuest(rows) {
  const [head] = rows;
  const q = {
    id: head.id,
    title: head.title,
    // Per-build sources count saved files; the maximum is a lower bound, never a sum.
    sources: Math.max(...rows.map((r) => r.sources)),
    observedInPlay: rows.some((r) => r.observedInPlay),
    givers: union(rows.map((r) => r.givers), (r) => `${r.kind}:${r.id}`, MERGE_CAPS.refs),
    turnIns: union(rows.map((r) => r.turnIns), (r) => `${r.kind}:${r.id}`, MERGE_CAPS.refs),
    objectiveLocations: [],
    mentions: union(rows.map((r) => r.mentions), (r) => `${r.kind}:${r.id}`, MERGE_CAPS.mentions),
    rewards: structuredClone(rows.find((r) => hasRewards(r.rewards))?.rewards || head.rewards),
  };
  // Reward facts outside the item/money block come from the newest build reporting each.
  for (const k of ["moneyCopper", "reputation", "xp", "spells"])
    if (q.rewards[k] === undefined) {
      const v = rows.find((r) => r.rewards[k] !== undefined)?.rewards[k];
      if (v !== undefined) q.rewards[k] = structuredClone(v);
    }
  for (const k of ["level", "minLevel", "nextQuestId", "raceMask", "objectiveEvidence"]) {
    const v = newest(rows, k);
    if (v !== undefined) q[k] = v;
  }
  q.objectives = structuredClone(rows.find((r) => r.objectives.length)?.objectives || []);
  const sides = [...new Set(rows.flatMap((r) => r.sides || []))];
  if (sides.length) q.sides = sides;
  // The newest build defines each objective slot; older rows only add positions to the same slot.
  const slots = new Map();
  for (const r of rows)
    for (const o of r.objectiveLocations) {
      const slot = slots.get(o.index);
      if (!slot) slots.set(o.index, { head: o, rows: [o] });
      else if (slot.head.type === o.type && slot.head.required === o.required)
        slot.rows.push(o);
    }
  q.objectiveLocations = [...slots.values()].map(({ head: o, rows: same }) => ({
    index: o.index,
    type: o.type,
    required: o.required,
    gains: Math.max(...same.map((s) => s.gains)),
    sources: Math.max(...same.map((s) => s.sources)),
    positions: union(same.map((s) => s.positions), pointKey, MERGE_CAPS.objectivePositions),
  }));
  if (rows.some((r) => r.observedXP)) {
    const xp = new Map();
    for (const r of rows)
      for (const o of r.observedXP || []) {
        const k = `${o.level}:${o.xp}`;
        if (!xp.has(k)) xp.set(k, { ...o });
        else xp.get(k).sources = Math.max(xp.get(k).sources, o.sources);
      }
    q.observedXP = [...xp.values()].slice(0, MERGE_CAPS.observedXP);
  }
  return q;
}
function mergeNpc(rows) {
  const [head] = rows;
  const n = {
    id: head.id,
    kind: head.kind,
    name: head.name,
    sources: Math.max(...rows.map((r) => r.sources)),
    positions: union(rows.map((r) => r.positions), pointKey, MERGE_CAPS.positions),
  };
  const lastSeen = latestDay(rows.map((r) => r.lastSeen));
  if (lastSeen) n.lastSeen = lastSeen;
  const side = newest(rows, "side");
  if (side) n.side = side;
  return n;
}
function mergeNamed(rows) {
  return {
    id: rows[0].id,
    name: rows[0].name,
    sources: Math.max(...rows.map((r) => r.sources)),
  };
}
function gather(packs, collection) {
  const rows = new Map();
  for (const p of packs)
    for (const [key, row] of Object.entries(p[collection])) {
      if (!rows.has(key)) rows.set(key, []);
      rows.get(key).push(row);
    }
  return rows;
}
/**
 * Merge validated packs given newest-first. Records are unioned with bounded caps and
 * exact dedupe; scalar facts come from the newest build that reports them. The result
 * keeps the newest pack's build/commit/files and lists every merged build in `builds`.
 */
function mergePacks(packs) {
  if (!Array.isArray(packs) || !packs.length || packs.length > MAX_BUILDS) fail();
  const valid = packs.map((p) => validatePack(p));
  const [head] = valid;
  const builds = union(
    valid.map((p) =>
      p.builds || [
        {
          build: p.build,
          sourceCommit: p.sourceCommit,
          observedThrough: p.observedThrough,
          files: p.files,
        },
      ],
    ),
    (b) => `${b.build}@${b.sourceCommit}`,
    MAX_BUILDS,
  );
  const pack = {
    schemaVersion: 1,
    product: head.product,
    build: head.build,
    locale: head.locale,
    sourceCommit: head.sourceCommit,
    license: head.license,
    attribution: head.attribution,
    observedThrough: latestDay(valid.map((p) => p.observedThrough)),
    files: structuredClone(head.files),
    builds,
    quests: {},
    npcs: {},
    creatures: {},
    items: {},
    counts: {},
  };
  for (const [key, rows] of gather(valid, "creatures")) pack.creatures[key] = mergeNamed(rows);
  for (const [key, rows] of gather(valid, "items")) pack.items[key] = mergeNamed(rows);
  for (const [key, rows] of gather(valid, "npcs")) pack.npcs[key] = mergeNpc(rows);
  for (const [key, rows] of gather(valid, "quests")) pack.quests[key] = mergeQuest(rows);
  // Item names/qualities resolve across builds: an older build's vendor or tooltip
  // name fills a newer build's "Item #id" fallback for the same exact item ID.
  const known = new Map();
  for (const p of valid)
    for (const q of Object.values(p.quests))
      for (const r of [...q.rewards.items, ...q.rewards.choices]) {
        const k = known.get(r.itemId) || {};
        if (!k.name && r.name !== `Item #${r.itemId}`) k.name = r.name;
        if (k.quality === undefined && r.quality !== undefined) k.quality = r.quality;
        known.set(r.itemId, k);
      }
  for (const q of Object.values(pack.quests))
    for (const r of [...q.rewards.items, ...q.rewards.choices]) {
      const k = known.get(r.itemId) || {};
      if (r.name === `Item #${r.itemId}`)
        r.name = pack.items[r.itemId]?.name || k.name || r.name;
      if (r.quality === undefined && k.quality !== undefined) r.quality = k.quality;
    }
  const max = (k) => Math.max(...valid.map((p) => p.counts[k] || 0));
  const npcs = Object.values(pack.npcs);
  pack.counts = {
    quests: Object.keys(pack.quests).length,
    observedQuests: Object.values(pack.quests).filter((q) => q.observedInPlay).length,
    npcs: npcs.filter((n) => n.kind === "npc").length,
    objects: npcs.filter((n) => n.kind === "object").length,
    // Raw-file coverage indicators: the best single build, not a cross-build sum.
    approachedObjects: max("approachedObjects"),
    creatureNames: Object.keys(pack.creatures).length,
    itemNames: Object.keys(pack.items).length,
    turnInQuests: max("turnInQuests"),
    objectiveQuests: max("objectiveQuests"),
    dropped: valid.reduce((n, p) => n + (p.counts.dropped || 0), 0),
  };
  return validatePack(pack);
}
const MAX_LEVEL = 60;
/**
 * XP a quest gives at or below its own level, derived only when every observation
 * in the full-XP window (player level <= quest level + 5, below the level cap)
 * agrees. A second value about 3% higher (a character bonus seen in samples) is
 * tolerated and the lower value is kept. Otherwise undefined.
 */
function baseQuestXP(q) {
  if (!number(q.level, 1000) || !Array.isArray(q.observedXP)) return undefined;
  const values = [
    ...new Set(
      q.observedXP
        .filter((o) => o.level < MAX_LEVEL && o.level <= q.level + 5)
        .map((o) => o.xp),
    ),
  ].sort((a, b) => a - b);
  if (!values.length || values[0] <= 0 || values.length > 2) return undefined;
  if (values.length === 2 && !(values[1] / values[0] >= 1.02 && values[1] / values[0] <= 1.04))
    return undefined;
  return values[0];
}
/**
 * Approximate XP for a player level, from Forever turn-in samples: full XP up to
 * quest level + 5, then 80% (+6), 60% (+7) and 50% from +8 on (observed through
 * +13); none at the level cap. Rounding differs by a few points from the game.
 */
function estimateQuestXP(base, questLevel, playerLevel) {
  if (!number(base) || !number(questLevel, 1000) || !number(playerLevel, 1000))
    return null;
  if (playerLevel >= MAX_LEVEL) return 0;
  const over = playerLevel - questLevel;
  const factor = over <= 5 ? 1 : over === 6 ? 0.8 : over === 7 ? 0.6 : 0.5;
  return Math.round(base * factor);
}
function rewardDetails(q) {
  const r = q.rewards;
  const out = { ...r };
  if (r.reputation) {
    // A row without an exact amount still has a size; `standard` is what that size usually pays.
    const { standardAmount } = require("./rep-planner.cjs");
    out.reputation = r.reputation.map((x) => {
      const standard = Number.isInteger(x.amount) ? null : standardAmount(x.tier);
      return {
        ...x,
        ...(standard !== null ? { standard } : {}),
        ...(FACTIONS[x.factionId] ? { name: FACTIONS[x.factionId] } : {}),
      };
    });
  }
  if (r.xp || q.observedXP?.length) {
    const base = baseQuestXP(q);
    out.xp = {
      ...(r.xp || {}),
      observed: (q.observedXP || [])
        .map((o) => ({ level: o.level, xp: o.xp }))
        .sort((a, b) => a.level - b.level || a.xp - b.xp),
      ...(base !== undefined ? { base } : {}),
    };
  }
  return out;
}
class KnowledgeIndex {
  constructor(pack) {
    this.pack = validatePack(pack);
    this.reverse = new Map();
    for (const q of Object.values(pack.quests))
      if (q.nextQuestId) {
        const a = this.reverse.get(q.nextQuestId) || [];
        a.push(q.id);
        this.reverse.set(q.nextQuestId, a);
      }
  }
  compatible(p) {
    return Boolean(observedBuild(p) && buildCompat.usable(this.pack.build, p.clientBuild));
  }
  details(p = {}, questId) {
    if (!id(questId)) fail();
    const q = this.pack.quests[questId];
    const active = p.quests?.find((q) => q.id === questId);
    const mismatch = p.clientBuild && !buildCompat.usable(this.pack.build, p.clientBuild);
    const carried = buildCompat.carriedNote(this.pack.build, p.clientBuild);
    const conflict =
      active && (!p.locale || p.locale === "enUS") && active.title !== q?.title;
    const status =
      !q || mismatch
        ? "missing"
        : conflict
          ? "conflict"
          : this.compatible(p)
            ? "match"
            : "reference";
    const warnings = [];
    if (mismatch)
      warnings.push("No reference pack matches this character build.");
    if (carried && q) warnings.push(carried);
    if (conflict)
      warnings.push(
        "Game title differs from the English reference; current game data wins.",
      );
    if (p.locale && p.locale !== "enUS")
      warnings.push("English reference names; game text may be translated.");
    const provenance = {
      build: this.pack.build,
      sourceCommit: this.pack.sourceCommit,
      observedThrough: this.pack.observedThrough,
      attribution: this.pack.attribution,
      url: `https://github.com/JIVESCORP/eg-link-output-wowf/tree/${this.pack.sourceCommit}/data/wowf/${this.pack.build}`,
    };
    if (status === "missing")
      return {
        status,
        questId,
        record: null,
        chain: [],
        links: { previous: [], next: [] },
        givers: [],
        turnIns: [],
        objectiveLocations: [],
        mentions: [],
        rewards: null,
        provenance,
        warnings,
      };
    const resolve = (r) => ({
      ...this.pack.npcs[`${r.kind}:${r.id}`],
      ...r,
      approximate: true,
      evidence: r.relationship || "observed-npc-window",
    });
    const completed = new Set(
      p.history?.completedIdsKnown === true ? p.history.completedIds : [],
    );
    const seen = new Set();
    const activeQuests = new Map((p.quests || []).map((q) => [q.id, q]));
    const chain = [];
    const queue = [questId];
    while (queue.length && chain.length < 12) {
      const current = queue.shift();
      if (seen.has(current)) continue;
      seen.add(current);
      const row = this.pack.quests[current];
      const game = activeQuests.get(current);
      const titleConflict = Boolean(
        row && game && (!p.locale || p.locale === "enUS") && game.title !== row.title,
      );
      chain.push({
        id: current,
        title: game?.title || row?.title || `Quest #${current}`,
        referenceStatus: !row
          ? "missing"
          : titleConflict ? "conflict" : status === "reference" ? "reference" : "match",
        ...(row && game && game.title !== row.title
          ? { referenceTitle: row.title } : {}),
        status: !row
          ? "missing"
          : game
            ? "active"
            : completed.has(current)
              ? "completed"
              : "unknown",
        ...(row?.nextQuestId ? { nextQuestId: row.nextQuestId } : {}),
      });
      if (!row) continue;
      if (row.nextQuestId && !seen.has(row.nextQuestId))
        queue.push(row.nextQuestId);
      for (const previous of this.reverse.get(current) || [])
        if (!seen.has(previous)) queue.push(previous);
    }
    for (const node of chain) {
      const path = new Set();
      let current = node.id;
      for (let i = 0; i < 12 && current; i++) {
        if (path.has(current)) {
          warnings.push("Reported chain cycle detected.");
          break;
        }
        path.add(current);
        current = this.pack.quests[current]?.nextQuestId;
      }
    }
    if (queue.length) warnings.push("Chain display limited to 12 nodes.");
    const link = (questId) => ({
      id: questId,
      ...(this.pack.quests[questId] ? { title: this.pack.quests[questId].title } : {}),
    });
    const links = {
      previous: (this.reverse.get(questId) || []).slice(0, 12).map(link),
      next: q.nextQuestId ? [link(q.nextQuestId)] : [],
    };
    // B3: what recorded players had finished before taking this quest. Only with the quest
    // pack the prerequisite pack was built from; completion marks only with a known history.
    const prerequisitePack = bundledPrerequisites();
    const prerequisites = prerequisitePack && prerequisitePack.sourceCommit === this.pack.sourceCommit && prerequisitePack.build === this.pack.build
      ? prerequisiteFacts(prerequisitePack, questId, { title: (x) => this.pack.quests[x]?.title, done: p.history?.completedIdsKnown === true ? completed : null })
      : [];
    return {
      status,
      questId,
      record: q,
      chain,
      prerequisites,
      givers: q.givers.map(resolve),
      turnIns: q.turnIns.map(resolve),
      objectiveLocations: q.objectiveLocations,
      mentions: q.mentions.map(resolve),
      rewards: rewardDetails(q),
      links,
      provenance,
      warnings: [...new Set(warnings)],
    };
  }
  search(query, p = {}, options = {}) {
    if (
      typeof query !== "string" ||
      query.length > 120 ||
      /[\x00-\x1f\x7f]/.test(query) ||
      !object(options) ||
      Object.keys(options).some((k) => k !== "includeReferenceOnly" && k !== "exactTitle") ||
      (options.includeReferenceOnly !== undefined &&
        typeof options.includeReferenceOnly !== "boolean") ||
      (options.exactTitle !== undefined && typeof options.exactTitle !== "boolean")
    )
      fail();
    if (p.clientBuild && !buildCompat.usable(this.pack.build, p.clientBuild)) return [];
    const titleKey = options.exactTitle
      ? text => text.toLocaleLowerCase("en-US").replace(/[’‘']/g, "").replace(/\s+/g, " ").trim()
      : text => text.toLocaleLowerCase("en-US").trim();
    const active = new Map(p.quests?.map((q) => [q.id, q]) || []),
      needle = titleKey(query);
    const currentTitle = (q) => active.get(q.id)?.title || q.title;
    const matches = options.exactTitle
      ? title => titleKey(title) === needle
      : title => titleKey(title).includes(needle);
    const score = (q) =>
      Number(active.has(q.id)) * 4 +
      Number(String(q.id) === needle) * 2 +
      Number(titleKey(currentTitle(q)) === needle);
    return Object.values(this.pack.quests)
      .filter(
        (q) =>
          (q.observedInPlay ||
            active.has(q.id) ||
            options.includeReferenceOnly) &&
          (!needle ||
            String(q.id) === needle ||
            matches(currentTitle(q)) || matches(q.title)),
      )
      .sort((a, b) => score(b) - score(a) || a.id - b.id)
      .slice(0, 30)
      .map((q) => ({
        id: q.id,
        title: currentTitle(q),
        ...(currentTitle(q) !== q.title ? { referenceTitle: q.title } : {}),
        level: q.level ?? null,
        minLevel: q.minLevel ?? null,
        observedInPlay: q.observedInPlay,
        active: active.has(q.id),
        status: this.details(p, q.id).status,
        build: this.pack.build,
      }));
  }
  destination(p, questId, phase) {
    const d = this.details(p, questId);
    if (d.status !== "match" || !["t", "o", "r"].includes(phase)) return null;
    const active = p.quests?.find((q) => q.id === questId);
    if (phase !== "r" && (!active || (phase === "t") !== active.complete))
      return null;
    const first = (rows, evidence) => {
      for (const n of rows) {
        if (n.positions?.[0])
          return {
            ...n.positions[0],
            kind: n.kind,
            id: n.id,
            name: n.name,
            approximate: true,
            evidence,
            sources: n.sources,
            observedThrough: n.lastSeen || d.provenance.observedThrough,
          };
      }
      return null;
    };
    if (phase === "r" && !active) {
      const giver = first(d.givers, "observed-quest-giver");
      if (giver) return giver;
    }
    if (phase === "t" || phase === "r") {
      const dest = first(d.turnIns, "observed-turn-in-npc");
      if (dest) return dest;
    }
    if (phase === "o")
      for (const loc of d.objectiveLocations) {
        const o = active.objectives?.[loc.index - 1];
        if (
          o &&
          !o.done &&
          o.type === loc.type &&
          o.required === loc.required &&
          loc.positions[0]
        )
          return {
            ...loc.positions[0],
            objectiveIndex: loc.index,
            approximate: true,
            evidence: "observed-objective-gain",
            sources: loc.sources,
            observedThrough: d.provenance.observedThrough,
          };
      }
    if (
      d.mentions.length === 1 &&
      !d.record.objectives.some((o) =>
        ["monster", "item", "gameObject"].includes(o.type),
      )
    )
      return first(d.mentions, "mentioned-in-objective");
    return phase === "r" ? first(d.givers, "observed-quest-giver") : null;
  }
  followUps(p = {}) {
    if (!this.compatible(p) || p.history?.completedIdsKnown !== true) return [];
    const completed = new Set(p.history.completedIds),
      active = new Set(p.quests?.map((q) => q.id) || []),
      found = new Set(),
      out = [];
    for (const previous of [...completed].sort((a, b) => a - b)) {
      const next = this.pack.quests[previous]?.nextQuestId,
        q = this.pack.quests[next];
      if (
        !q ||
        !q.observedInPlay ||
        found.has(next) ||
        completed.has(next) ||
        active.has(next) ||
        (q.minLevel && p.level < q.minLevel) ||
        (p.faction && q.sides?.length && !q.sides.includes(p.faction))
      )
        continue;
      found.add(next);
      out.push({
        questId: next,
        title: q.title,
        previousQuestId: previous,
        label: "Check availability",
        reason:
          "Reported next quest link; race, class and reputation requirements remain unknown.",
        knowledge: this.details(p, next),
      });
      if (out.length === 3) break;
    }
    return out;
  }
  resolveWaypoint(p, questId, phase) {
    const descriptor = {
      phase: ["t", "o", "r"].includes(phase) ? phase : null,
      source: null,
      destination: null,
      canCopy: false,
      reason: "No compatible sourced waypoint for this quest phase.",
    };
    if (!id(questId) || !descriptor.phase) return descriptor;
    if (!this.compatible(p)) return descriptor;
    if (
      typeof p?.captureVersion !== "string" ||
      !/^(?:0\.(?:[6-9]|[1-9]\d+)|[1-9]\d*)\./.test(p.captureVersion)
    ) {
      descriptor.reason =
        "Update the addon and reload the game before copying a waypoint.";
      return descriptor;
    }
    const active = p.quests?.find((q) => q.id === questId);
    if (
      phase !== "r" &&
      (!active ||
        typeof active.complete !== "boolean" ||
        (phase === "t") !== active.complete)
    )
      return descriptor;
    let destination,
      source = "reference";
    // Game-reported points remain authoritative even without a matching reference row.
    if (phase !== "r" && active.destination !== undefined) {
      const actual = active.destination;
      const point =
        object(actual) &&
        position({ uiMap: actual.mapId, mapX: actual.x, mapY: actual.y });
      if (
        !point ||
        (actual.text !== undefined && actual.text !== "" && !text(actual.text))
      )
        return descriptor;
      destination = {
        ...point,
        ...(actual.text !== undefined ? { text: actual.text } : {}),
      };
      source = "game";
    } else destination = this.destination(p, questId, phase);
    if (!destination) return descriptor;
    return {
      ...descriptor,
      source,
      destination: {
        ...destination,
        // Preview and clipboard describe the exact same command precision.
        x: Number(destination.x.toFixed(4)),
        y: Number(destination.y.toFixed(4)),
      },
      canCopy: true,
      reason:
        source === "game"
          ? "Game-reported quest waypoint from the saved snapshot."
          : phase === "r"
            ? "Approximate reference marker; check availability."
            : "Approximate community observation for this quest phase.",
    };
  }
  waypoint(p, questId, phase) {
    const resolved = this.resolveWaypoint(p, questId, phase);
    if (!resolved.canCopy) throw Error(resolved.reason);
    const d = resolved.destination;
    return `/bf guide ${questId} ${phase} ${d.mapId} ${d.x.toFixed(4)} ${d.y.toFixed(4)} ${this.pack.build}`;
  }
}
module.exports = {
  raceMaskSide,
  FILES,
  OPTIONAL_FILES,
  FACTIONS,
  rewardItemFacts,
  mergeItemFacts,
  baseQuestXP,
  estimateQuestXP,
  BUILD,
  COMMIT,
  ATTRIBUTION,
  LIMIT,
  TOTAL,
  MAX_BUILDS,
  MERGE_CAPS,
  normalizeData,
  validatePack,
  mergePacks,
  KnowledgeIndex,
  hash,
  observedBuild,
};
