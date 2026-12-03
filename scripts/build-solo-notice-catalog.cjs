"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { MAP_NAMES } = require("../src/core/map-names.cjs");
const pack = require("../data/forever/pack.json");

// Public, outdoor zone names only. Exclude continent, instance, and indoor floor maps.
const zones = Object.fromEntries(Object.entries(MAP_NAMES)
  .filter(([id]) => Number(id) >= 1411 && Number(id) <= 1458 && id !== "1414" && id !== "1415"));
const quests = {};
for (const quest of Object.values(pack.quests)) {
  if (!quest.observedInPlay || !quest.title) continue;
  const points = [
    ...(quest.objectiveLocations || []).flatMap(row => row.positions || []),
    ...(quest.turnIns || []).flatMap(row => pack.npcs[`${row.kind}:${row.id}`]?.positions || []),
    ...(quest.objectives || []).flatMap(row =>
      ["talkTo", "monster"].includes(row.type) ? pack.npcs[`npc:${row.objectId}`]?.positions || [] : []),
  ];
  const maps = [...new Set(points.map(point => point.mapId).filter(id => zones[id]))].sort((a, b) => a - b);
  if (maps.length) quests[quest.id] = [quest.title, maps, (quest.sides || []).map(side => side.toLowerCase())];
}
const target = path.join(__dirname, "..", "community-server", "lib", "solo-notice-catalog.json");
const generated = JSON.stringify({ sourceCommit: pack.sourceCommit, zones, quests }) + "\n";
if (process.argv.includes("--check")) {
  if (fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n") !== generated) throw Error("Update the solo notice catalog.");
} else {
  fs.writeFileSync(target, generated);
}
