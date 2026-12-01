"use strict";

const { isNextQuestion, isQuestProgressQuestion } = require("./quick-answers.cjs");
const { parseTravelIntent, planTravel, originForMap } = require("./travel.cjs");
const { MAP_NAMES } = require("./map-names.cjs");
const normalize = value => String(value || "").toLowerCase().replace(/[’']/g, "").replace(/[^a-z0-9]+/g, " ").trim();
const absent = text => ({ kind: "unavailable", text });
const mapped = point => Number.isSafeInteger(point?.mapId) && point.mapId > 0 && [point.x, point.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);

function fieldGuideAnswer(question, { advice, profile, travelReference } = {}) {
  const text = normalize(question);
  if (isNextQuestion(question) || /^(where should i go next|what should i do|what is next|whats next|next stop)$/.test(text)) {
    const step = advice?.nextAction;
    if (!step) return absent("Your journal has no next stop yet. Open Now to check your character.");
    const source = step.source === "live" ? "Live" : step.source === "saved" ? "Last saved" : "Forever reference";
    return { kind: "next", text: [step.title, step.detail, step.where?.mapName, source].filter(Boolean).join(". "), step: mapped(step.where) ? step : null };
  }
  if (isQuestProgressQuestion(question)) {
    const { log } = advice || {};
    const ready = log?.ready || [], active = log?.active || [];
    const entries = [...ready, ...active];
    const matches = entries.filter(q => normalize(q.title) && ` ${text} `.includes(` ${normalize(q.title)} `));
    let quest = matches.length === 1 ? matches[0] : null;
    if (!matches.length && /\b(?:my|this|current|tracked) quest\b/.test(text)) {
      const tracked = log.live && log.trackedQuestId;
      if (tracked) quest = entries.find(q => q.id === tracked);
      else if (entries.length === 1 && !/\btracked quest\b/.test(text)) quest = ready[0];
    }
    if (!quest) return absent("Say the quest's full name as it appears in your log.");
    const point = quest.turnIn;
    const qualified = point && ["verified-turn-in", "game-waypoint"].includes(point.evidence);
    const position = qualified && mapped(point) ? point : null;
    const freshness = log.live ? "Live quest log" : "Last saved quest log";
    const phase = ready.includes(quest) ? "is ready to hand in" : "still has objectives to finish";
    const recipient = qualified && point.name ? ` Hand in to ${point.name}${point.mapName ? ` in ${point.mapName}` : ""}.` : position ? " WoW supplied a hand-in waypoint." : " The receiver is unverified in the local reference.";
    return { kind: "turn-in", text: `${freshness}. ${quest.title} ${phase}.${recipient}`, where: position, questId: quest.id, title: quest.title };
  }
  const current = advice?.character;
  const intent = parseTravelIntent(question, { profile, liveOrigin: current?.live ? originForMap(current.position?.mapId) : null, allowSavedOrigin: !current?.live });
  if (intent) {
    const trip = planTravel(travelReference, intent, { profile });
    const options = trip.options || [];
    const answer = options.length === 1 ? [options[0].label, ...options[0].steps.slice(0, 6)].filter(Boolean).map(line => /[.!?]$/.test(line) ? line : `${line}.`).join(" ")
      : options.length > 1 ? `There are ${options.length} documented options. Ask for one mode of travel to hear its directions.` : trip.text.split("\n")[0];
    const node = travelReference?.nodes?.find(p => p.id === trip.destination?.id);
    const zone = node && Object.entries(MAP_NAMES).find(([, name]) => name === node.label);
    const mapId = options.length ? node?.position?.uiMap || (zone ? Number(zone[0]) : null) : null;
    return { kind: "travel", text: [answer, ...trip.cautions.slice(0, 2)].filter(Boolean).join(" ").slice(0, 1200), mapId };
  }
  return absent("Ask about your next stop, a quest hand-in, or travel between two places in WoW Forever.");
}

module.exports = { fieldGuideAnswer };
