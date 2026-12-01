"use strict";

// Short factual summaries of Blizzard's publications. Older Warcraft background is labelled.
const SKYBORNE = "https://news.blizzard.com/en-us/article/24302071/wow-forever-meet-the-new-skyborne";
const FOREVER = "https://news.blizzard.com/en-gb/article/24315820/world-of-warcraft-forever-now-live";
const CLASSIC = "https://us.media.blizzard.com/manuals/wow/wow-classic-manual-enUS.pdf";
const HOTFIXES = "https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-november-25-2026";
const TOPICS = [
  { aliases: ["skyborne", "windshaper", "windshapers", "high order skyborne", "zephras isle", "shen'dorei"], title: "The Skyborne", url: SKYBORNE,
    scope: "Forever race introduction", text: "The Skyborne descend from Highborne exiles who made a pact with wind elementals and built a civilization in Skywall. On Zephras Isle, their elemental patrons have disappeared. Windshaper Skyborne join the Horde and seek to restore the spirits. High Order Skyborne join the Alliance and seek the arcane legacy of Eldre'Thalas." },
  { aliases: ["shen'dralas"], title: "Shen'dralas", url: FOREVER,
    scope: "Forever launch overview", text: "Shen'dralas lies between Mulgore and Desolace. Its story connects the centaur tribes with the Shen'dralar, the ancient city of Eldre'Thalas, and Dire Maul." },
  { aliases: ["riverglades"], title: "The Riverglades", url: FOREVER,
    scope: "Forever launch overview", text: "The Riverglades is a frontier of waterways, grassland and trade roads. Forever explores settlements struggling to survive there and the old rivalries that tie those communities together." },
  { aliases: ["mount hyjal", "darkwhisper gorge"], title: "Mount Hyjal", url: FOREVER,
    scope: "Forever launch overview", text: "Forever visits Mount Hyjal in the aftermath of Archimonde's defeat. The story takes players through Darkwhisper Gorge and explores what comes next for the land after the battle." },
  { aliases: ["varimathras"], title: "Varimathras", url: CLASSIC,
    scope: "Foundational Warcraft background · Classic manual, pp. 190–191", text: "Varimathras is a dreadlord who helped Sylvanas Windrunner move against Arthas in Lordaeron. Sylvanas then turned on the dreadlords. Varimathras pledged himself to her to survive and served her in the Undercity as her majordomo." },
  { aliases: ["sylvanas", "forsaken"], title: "Sylvanas and the Forsaken", url: CLASSIC,
    scope: "Foundational Warcraft background · Classic manual, p. 190", text: "Sylvanas Windrunner commanded Silvermoon's rangers before Arthas killed her and raised her as a banshee. She regained her will when the Lich King's power weakened, led undead rebels away from the Scourge, and ruled the Forsaken from the Undercity of Lordaeron." },
];

const normalize = value => value.toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9' ]+/g, " ").replace(/\s+/g, " ").trim();
const SKYBORNE_RACE = "((?:horde |alliance |high order )?skyborne|windshapers?)";
const CLASS = "(druid|hunter|mage|paladin|priest|rogue|shaman|warlock|warrior)s?";
const SKYBORNE_CLASSES = new RegExp(`^(?:what|which) classes can (?:the )?${SKYBORNE_RACE} (?:play|be|choose)$`);
const SKYBORNE_CLASS = new RegExp(`^can (?:a |an |the )?${SKYBORNE_RACE} (?:be|become|play) (?:a |an )?${CLASS}$`);
const SHARED_CLASSES = ["Druid", "Hunter", "Rogue", "Warrior"];
const SKYBORNE_SCOPE = "Forever race introduction";
const RIDING_QUESTS = [
  { title: "Justice and Retribution", who: "Forsaken Paladins", recovery: "Speak to Danitha Morr at Bandarion Keep" },
  { title: "Judgment and Redemption", who: "Human and Dwarf Paladins", recovery: "Speak to Lord Grayson Shadowbreaker in the Stormwind Cathedral" },
  { title: "Dreadsteed of Xoroth", who: "Warlocks", recovery: "Horde Warlocks can speak to Zevrost at the Cleft of Shadow in Orgrimmar. Alliance Warlocks can speak to Ursula Deline at the Slaughtered Lamb in Stormwind" },
];

function skyborneClasses(question) {
  const match = SKYBORNE_CLASSES.exec(question) || SKYBORNE_CLASS.exec(question);
  if (!match) return null;
  const [, race, skill] = match;
  const horde = /horde|windshaper/.test(race), alliance = /alliance|high order/.test(race);
  const name = skill ? skill[0].toUpperCase() + skill.slice(1) : null;
  const shared = `Both factions can play ${SHARED_CLASSES.join(", ")}.`;
  const factionClasses = "Horde Windshapers can also play Shaman. Alliance High Order Skyborne can also play Mage.";
  let answer = shared + " " + factionClasses;
  if (name === "Mage" && horde) answer = "Mage is available to High Order Skyborne on the Alliance. Horde Windshapers can choose Shaman instead.";
  else if (name === "Shaman" && alliance) answer = "Shaman is available to Horde Windshapers. High Order Skyborne on the Alliance can choose Mage instead.";
  else if (name && ![...SHARED_CLASSES, "Mage", "Shaman"].includes(name)) answer = `Blizzard does not list ${name} as a Skyborne class. ${answer}`;
  return { text: `**Skyborne classes**\n\n${answer}\n\nSource: Blizzard Entertainment · ${SKYBORNE_SCOPE}\n${SKYBORNE}`, topic: "lore" };
}

function loreAnswer(question) {
  const q = normalize(question).replace(/ in (?:world of warcraft|wow) forever$/, "");
  const classes = skyborneClasses(q);
  if (classes) return classes;
  if (!/^(?:who (?:is|are|was|were) |what(?: is|'s) (?:the (?:story|lore) (?:behind|of|about) )?|why (?:is|are|did|was|do) |tell me about |lore (?:of|about) )/.test(q)) return null;
  if (/\b(?:how (?:can|do|should)|where (?:can|do|should|to)|fastest way|quickest way|location of|coordinates|trainer|on foot|step by step|drop rate|turn in|quest reward|recommended level|best (?:\w+ )*class)\b/.test(q)) return null;
  const matches = TOPICS.filter(topic => topic.aliases.some(alias => ` ${q} `.includes(` ${alias} `)));
  if (!matches.length || matches.length > 2) return null;
  const text = matches.map(topic => `**${topic.title}**\n\n${topic.text}\n\nSource: Blizzard Entertainment · ${topic.scope}\n${topic.url}`).join("\n\n");
  return { text, topic: "lore" };
}

function fieldNoteAnswer(question, { npcFallback = false } = {}) {
  const q = normalize(question).replace(/ in (?:world of warcraft|wow) forever$/, "");
  let title, text, date;
  const forgeLead = npcFallback && /^where (?:is|can i find) toron rockhoof$/.test(q);
  if (/^(?:where (?:is|can i find) |can i use )(?:toron rockhoofs? forge(?: and anvil)?|the forge (?:at|in) summit of eternity)$/.test(q.replaceAll("'", "")) ||
      forgeLead) {
    title = "Toron Rockhoof’s forge";
    text = `${forgeLead ? "His current position is unverified. " : ""}Blizzard places Toron Rockhoof’s forge and anvil in Summit of Eternity and reports repairs for blacksmithing and smelting.`;
    date = "November 20";
  } else if (/^(?:what changed (?:in|for)|was there a hotfix for|is there a hotfix for) (?:the quest )?dunston checks out$/.test(q)) {
    title = "Dunston Checks Out";
    text = "This escort takes place in the Riverglades. Blizzard’s latest note about it says Dunston Willis runs near the end of the escort.";
    date = "November 23";
  } else {
    if (!/\b(?:journeyman riding|riding skill|riding training)\b/.test(q)) return null;
    const quests = RIDING_QUESTS.filter(quest => ` ${q} `.includes(` ${normalize(quest.title)} `));
    if (quests.length !== 1) return null;
    const quest = quests[0];
    title = quest.title;
    text = `${quest.who} should learn Journeyman Riding when they complete this quest. If you already completed it and are missing the skill, use the free dialogue option. ${quest.recovery}.`;
    date = "November 25";
  }
  return { text: `**${title}**\n\n${text}\n\nSource: Blizzard Entertainment · Forever hotfix, ${date}, 2026\n${HOTFIXES}`, topic: "forever-field-note" };
}

module.exports = { loreAnswer, fieldNoteAnswer };
