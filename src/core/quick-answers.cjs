"use strict";
// Quick answers: the most common questions, answered instantly from the app's own data with no AI
// model, no account and no internet. Used when no model is chosen, so every player has a useful
// companion from the first launch. Each answer says where its facts came from.

const norm = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’‘']/g, "").replace(/[^a-z0-9#]+/g, " ").trim();
const { talentQuickAnswer } = require("./talent-context.cjs");
const { direction, recommendSteps } = require("./next-step.cjs");
const { usable } = require("./build-compat.cjs");
const pct = (v) => (Number.isFinite(v) ? (v * 100).toFixed(1) : "?");

const QUEST = /\b(how (do|can|should|would) i( do| finish| complete| get| beat)?|how to (do|finish|complete)|help( me)? (with|on|for)|stuck (on|with)|what do i do (for|in|with|on)|where do i (go|find|get) .*(for|in) (the )?(quest )?)\b/;
const NEXT = /\b(what (should|do|can) i do( next| now)?|what now|what next|where should i (level|go|quest)|next step|what to do next|where (do|should) i level)\b/;
const isNextQuestion = (question) => /^(?:(?:what (?:(?:quest|quests) )?|which quest )should i do (?:next|now)|what next|what now|where should i (?:level|quest)(?: next)?|(?:what is|whats) (?:my|the) next (?:expedition )?stop|next expedition stop|why did (?:my|the) expedition (?:change|move on)|where did (?:we|i) leave off|why this next step)(?: in wow forever)?$/.test(norm(question));
const isDetourQuestion = (question) => /^(?:is it worth (?:a|the) detour|any detours|should i detour|show (?:a|the|my) detour)(?: in wow forever)?$/.test(norm(question));
const isRecoveryQuestion = question => /^(?:get me unstuck|i (?:am|m) stuck|im stuck|help me get unstuck)(?: in wow forever)?$/.test(norm(question));
const isCatchUpQuestion = question => /^(?:what changed (?:while i was away|since i last played)|catch me up(?: on my character)?)(?: in wow forever)?$/.test(norm(question));
const isShortFinishQuestion = question => /^(?:(?:help me do |give me )?one (?:quick|worthwhile) thing(?: before i log off)?|what can i (?:do|finish) before i log off|i (?:only )?have (?:5|five|10|ten) minutes(?: what (?:can|should) i do)?)(?: in wow forever)?$/.test(norm(question));
const isTargetQuestion = (question) => /^(?:what am i looking at|(?:who|what) is my (?:current )?target|what am i targeting)(?: in wow forever)?$/.test(norm(question));
const isTurnInQuestion = (question) => /^(?:where|can|how|who|is|did|have)\b.*\b(?:turn(?:ed)? (?:\S+ ){0,8}in|hand(?:ed)? (?:\S+ ){0,8}in)\b/.test(norm(question));
const COMPLETION_QUERY = /^(?:(?:have|do) i (?:already )?(?:have |completed? )?|did i (?:already )?complete )(.+?)(?: (?:already|completed?|yet))+$/;
const isQuestProgressQuestion = (question) => {
  if (isTurnInQuestion(question)) return true;
  const q = norm(question);
  if (COMPLETION_QUERY.test(q)) return true;
  return /^(?:how|what|where|can|is)\b/.test(q) &&
    /\b(?:this|my|current|tracked) quest\b/.test(q) &&
    /\b(?:finished?|completed?|ready|objectives?)\b/.test(q);
};
const TRAIN = /\b(what (can|do|should) i (learn|train)|new (spells|skills|abilities)|when do i train|class trainer|where (is|s) my trainer|go train|training)\b/;
const TONIGHT = /\b(tonight|this evening|plan (my|a|the|this) (session|night|evening|evening s play)|what should i play|who should i play|which (character|alt|toon) (should i|to) play|plan my play)\b/;
// Words that are question scaffolding, not part of a quest title.
const FILLER = new Set("how do can should would i to finish complete get beat help me with on for stuck what in where go find the quest quests this that my a an do please".split(" "));

function questQuery(text) {
  const quoted = /["“”]([^"“”]{3,80})["“”]/.exec(text);
  if (quoted) return quoted[1];
  return norm(text).split(" ").filter((w) => !FILLER.has(w)).join(" ");
}
function lines(title, items) { return items.length ? `${title}\n${items.map((t) => `• ${t}`).join("\n")}` : ""; }

const QUEST_START = /^(?:where (?:do|can|should) i (?:pick up|start|accept)|who (?:gives|starts|offers)|(?:where|who) is the quest giver for) (.+)$/i;

function questStartAnswer(question, { index, profile = {} }) {
  const prompt = question.trim().replace(/[?!.]+$/, "").replace(/ in (?:world of warcraft|wow) forever$/i, "");
  const match = QUEST_START.exec(prompt);
  if (!match) return null;
  const rawTitle = match[1];
  const explicit = /quest giver for/i.test(prompt.slice(0, -rawTitle.length)) || /^(?:(?:the )?quest\b|#\d)/i.test(rawTitle);
  const title = rawTitle.replace(/^(?:the )?quest\s+(?=\S)/i, "").replace(/^["“](.+)["”]$/, "$1").trim();
  const idMatch = /^#?(\d{1,10})$/.exec(title);
  const query = idMatch ? String(Number(idMatch[1])) : title;
  const reply = (text, topic = "quest-start") => ({ text, topic });
  if (/^(?:this|my|the|a) quest$/i.test(rawTitle))
    return reply("Which quest are you looking for? Tell me its title or quest ID.", "quest-clarify");
  if (!index?.pack || !query || query.length > 120 || /[\x00-\x1f\x7f]/.test(query))
    return explicit ? reply("The local quest reference cannot check that request. Try the quest title or numeric quest ID.") : null;
  const { pack } = index;
  const sampled = profile.clientBuild === pack.build || pack.builds?.some(b => b.build === profile.clientBuild);
  const covered = !profile.clientBuild || usable(pack.build, profile.clientBuild);
  const rows = index.search(query, { ...profile, clientBuild: undefined }, { includeReferenceOnly: true, exactTitle: true })
    .filter(row => !idMatch || row.id === Number(query));
  if (!rows.length) return explicit ? reply(`I found no quest matching “${title}” in the local Forever reference. Check the title or quest ID in your quest log.`) : null;
  if (!covered) return reply(`I don't have quest-giver observations for your Forever build ${profile.clientBuild}.`);
  if (rows.length > 1)
    return reply(`${lines("I found several quests with that title.", rows.slice(0, 5).map(row => `#${row.id} · ${row.title}${row.level ? ` (level ${row.level})` : ""}`))}\nTell me the quest ID to check its giver.`, "quest-choices");
  const d = index.details(profile, rows[0].id);
  if (!d.record) return reply(`The Forever reference has no quest-giver record for #${rows[0].id}.`);
  if (d.status === "conflict") return reply(`The saved quest title for #${rows[0].id} differs from the English Forever reference. Check the quest title in game before using the reference.`);
  const heading = `**${d.record.title}** (#${d.record.id})`;
  const faction = profile.faction;
  const sources = d.provenance;
  const merged = pack.builds?.length > 1;
  const carried = profile.clientBuild && !sampled ? " Your game is on an unsampled build of the same patch." : "";
  const source = `Source: Efficient Games, CC BY 4.0 · ${merged ? `Forever observations across ${pack.builds.length} builds, compiled` : `Forever build ${sources.build}, observed`} through ${sources.observedThrough}.${carried}\n${merged ? sources.url.slice(0, sources.url.lastIndexOf("/")) : sources.url}`;
  if (faction && d.record.sides?.length === 1 && d.record.sides[0].toLowerCase() !== faction.toLowerCase())
    return reply(`${heading}\n\nThe recorded quest is for ${d.record.sides[0]}. Pickup for your ${faction} character is unverified.\n\n${source}`);
  const { placeLabel } = require("./companion-intents.cjs");
  const describe = ({ name, kind, id, lastSeen, positions = [] }) => {
    const locations = positions.filter((point, i) => positions.findIndex(p => p.mapId === point.mapId) === i).slice(0, 2)
      .map(p => `${placeLabel(p) || `map #${p.mapId}`} around ${pct(p.x)}, ${pct(p.y)}`);
    return `${name || `${kind === "object" ? "Object" : "NPC"} #${id}`} · ${locations.join(" or ") || "location unknown"}${lastSeen ? ` · last recorded ${lastSeen}` : ""}`;
  };
  const givers = d.givers.filter(giver => !faction || !giver.side || giver.side.toLowerCase() === faction.toLowerCase());
  const where = givers.length ? lines("Recorded quest giver", givers.slice(0, 3).map(describe))
    : "The recorded giver is unknown for this quest.";
  return reply(`${heading}\n\n${where}\n\n${source}`);
}

function turnInLocation(receiver) {
  if (!receiver) return "The turn-in NPC is missing from the Forever reference.";
  const location = receiver.locations?.[0];
  return `Go to ${receiver.name}${location ? ` in ${location.place || location.zone} around ${location.x}, ${location.y}` : ""}.`;
}

function questAnswer(question, { tools, live }) {
  const q = norm(question).replace(/ in (?:world of warcraft|wow) forever$/, "");
  const thisQuest = /\b(this|my|current|tracked) quest\b/.test(q);
  let id = null, title = null;
  if (thisQuest && live?.quest?.id) id = live.quest.id;
  const turnIn = isTurnInQuestion(question);
  const directHandIn = /^(?:where|who) is the (?:quest )?(?:turn|hand) in (?:for|of) (.+)$/.exec(q);
  const query = directHandIn?.[1] || (turnIn && !/["“”]/.test(question)
    ? q.replace(/^(?:where|can|how|who|is|did|have)\s+(?:(?:do|can|should|would|is)\s+)?(?:i\s+)?(?:already\s+)?/, "")
      .replace(/^(?:turn(?:ed)?|hand(?:ed)?) (?:in )?/, "")
      .replace(/\s+(?:yet|now|already)(?=\s|$)/g, "").replace(/\s+in(?: to)?(?: wow forever)?$/, "").replace(/^quest\s+(?=#?\d+$)/, "").trim()
    : !/["“”]/.test(question) && q.match(COMPLETION_QUERY)?.[1] || questQuery(question));
  if (thisQuest && !id && isQuestProgressQuestion(question))
    return { text: "Which quest do you mean? Tell me its quest title or ID, or track it in game so the live link can identify it.", topic: "quest-clarify" };
  if (!id && query.length >= 3) {
    const found = tools.lookup("search_quests", { query });
    const rows = found?.quests || [];
    // An active quest disambiguates duplicate titles and partial searches.
    const exact = rows.filter((r) => norm(r.title) === norm(query));
    const candidates = exact.length ? exact : rows;
    const pick = candidates.find((r) => r.inPlayersQuestLog) || (candidates.length === 1 ? candidates[0] : null);
    if (pick) { id = pick.id; title = pick.title; }
    else if (candidates.length > 1) {
      if (turnIn && /^(?:where|who)\b/.test(q) && exact.length && rows.length < 10) {
        const receivers = exact.map(({ id: questId }) => tools.lookup("get_quest", { quest_id: questId })?.turnIns);
        const npc = receivers[0]?.[0];
        if (npc && receivers.every((npcs) => npcs?.length === 1 && npcs[0].id === npc.id))
          return { text: `**${exact[0].title}**\n\nThe recorded steps with this title share a turn-in. ${turnInLocation(npc)}`, topic: "quest-turnin" };
      }
      return { text: `I found several quests matching “${query}”:\n${candidates.slice(0, 5).map((r) => `• ${r.title} (level ${r.questLevel ?? "?"}, #${r.id})`).join("\n")}\nTell me the quest ID so I can check the right step.`, topic: "quest-choices" };
    }
  }
  if (!id) return null;
  const d = tools.lookup("get_quest", { quest_id: id });
  if (!d || d.status === "invalid" || d.status === "unavailable") return null;
  if (d.status === "not-found" && !d.playerProgress?.inQuestLog && !d.playerProgress?.turnedIn)
    return thisQuest && live?.quest?.id === id ? { text: `The Live Link reported quest #${id}. I don't have a local record for its steps or turn-in yet.`, topic: "quest", usedLive: true } : null;
  title = d.title || title || `Quest ${id}`;
  const out = [`**${title}**${d.questLevel ? ` (level ${d.questLevel})` : ""}`];
  const progress = d.playerProgress;
  const usedLive = (thisQuest && live?.quest?.id === id) || progress?.source === "live-quest-log" || progress?.source === "live-turn-in";
  const result = () => ({ text: out.filter(Boolean).join("\n\n"), kind: "quick", topic: turnIn && !thisQuest ? "quest-turnin" : "quest", questId: id, usedLive });
  const progressLabel = progress?.source === "live-turn-in" ? "Live turn-in history"
    : progress?.source === "live-quest-log" ? "Live quest log" : "Last saved quest log";
  if (progress?.turnedIn) {
    out.push(`${progressLabel} · Already turned in.`);
    return result();
  }
  const receiver = d.turnIns?.[0];
  const tourNote = id === 93739 && receiver?.id === 4949 && turnIn
    ? " Cairne Bloodhoof is a tour objective in Thunder Bluff. Return to Thrall in Grommash Hold after the conversations are credited.\n\nSource: Exploring the Horde walkthrough\nhttps://playermanual.com/games/world-of-warcraft/forever/leveling-quests/exploring-the-horde-skyborne/"
    : "";
  const turnInPoint = turnInLocation(receiver) + tourNote;
  if (progress?.readyToTurnIn) {
    out.push(`${progressLabel} · Ready to turn in. ${turnInPoint}`);
    return result();
  }
  if (progress?.finishedObjectiveNumbers?.length)
    out.push("Your tracked quest shows these objective numbers finished · "+progress.finishedObjectiveNumbers.join(", ")+".");
  if (turnIn) {
    if (progress?.inQuestLog) out.push(`${progressLabel} · The remaining objectives need to be finished before you can turn it in.`);
    else if (progress?.source === "live-quest-log") out.push("Live quest log · This quest isn't listed as active.");
    out.push(receiver ? `Turn-in reference · ${turnInPoint}` : turnInPoint);
    if (d.objectiveText && progress?.inQuestLog) out.push(d.objectiveText);
    return result();
  }
  if (progress?.inQuestLog) out.push(`${progressLabel} · In progress.`);
  if (d.status === "not-found") {
    out.push("This quest's objectives are missing from the Forever reference.");
    return result();
  }
  const how = d.howToDoIt || [];
  if (how.length) out.push(lines("How to do it:", how));
  else if (d.objectiveText) out.push(`Objective: ${d.objectiveText}`);
  if (d.questSays?.length) out.push(`The quest says: “${d.questSays.join(" ")}”`);
  const giver = d.givers?.[0], loc = giver?.locations?.[0];
  if (!progress?.inQuestLog && giver) out.push(`Quest giver · ${giver.name}${loc ? ` in ${loc.zone || "the zone"} around ${loc.x}, ${loc.y}` : ""}.`);
  if (d.howToBasis?.length) out.push(`Based on ${d.howToBasis.join(", ")}.`);
  out.push("Open it on the Quests page for the map, rewards and the best pick for your class.");
  return result();
}

function nextAnswer(advice) {
  if (!advice || advice.status !== "ok") return null;
  const c = advice.character, log = advice.log || {}, out = [`**Next for ${c.name}** (level ${c.level}${c.className ? ` ${c.className}` : ""})`];
  const freshness = advice.guidance?.evidence || `${c.live ? "Live position" : "Saved position when available"} · ${log.live ? "Live quest log" : log.known === false ? "Quest log unavailable" : "Last saved quest log"}`;
  if (Object.hasOwn(advice, "nextAction")) {
    const step = advice.nextAction;
    const expedition = advice.expedition;
    const automatic = advice.automaticPlan;
    const progress = (expedition || automatic)?.progress;
    if (progress) out.push(`Turn-in confirmed · ${progress.title} (${progress.source === "live" ? "Live turn-in" : "Last saved turn-in"}).`);
    if (expedition?.status === "parked") out.push("Your full expedition is parked. Open Now to resume it.");
    if (automatic?.status === "saved") out.push("Your automatic route will advance when live progress is available again.");
    if (automatic?.status === "held") out.push("Automatic planning is paused. Open Now to resume it.");
    const opportunity = advice.opportunity;
    if (opportunity && opportunity.step.key !== step?.key) {
      out.push(`Nearby opportunity · ${opportunity.title}. ${opportunity.reason}`);
    }
    if (advice.recovery && automatic?.status !== "held") out.push(`**${advice.recovery.title}.** ${advice.recovery.detail}`);
    const trip = advice.automaticOptions?.trip;
    if (!opportunity && trip) out.push(`**Make this trip count twice.** ${trip.title}. ${trip.detail}`);
    const prep = advice.automaticOptions?.preparation;
    if (!opportunity && !trip && prep) out.push(`**Prepare for ${prep.name}.** ${prep.title}. ${prep.detail} (${prep.evidence})`);
    if (!step) return { text: [...out, "No next action is available from your current journal.", `${freshness}.`].join("\n\n"), kind: "quick", topic: "next", usedLive: Boolean(c.live || log.live) };
    const where = step.where && (step.where.mapName || `Map ${step.where.mapId}`);
    const point = step.where && step.kind !== "turnin" ? `${pct(step.where.x)}, ${pct(step.where.y)}` : null;
    out.push([`**${step.title}**`, step.detail, where, point, step.turnIn].filter(Boolean).join(" · "), step.reason,
      expedition?.status === "pinned" ? "Your pinned quest takes priority." : step.choiceReason,
      `${freshness}.${where ? " Open World Map and choose Show next step on map." : ""}`);
    const lead = advice.guide?.rows?.[0];
    if (lead && ["travel","group","time","supply"].includes(lead.kind))
      out.push("**"+lead.title+"** "+lead.detail+" ("+lead.source+")");
    const suggestion = advice.preparation?.[0];
    if (suggestion) out.push("**Before you go · " + suggestion.title + "** " + suggestion.detail);
        return { text: out.filter(Boolean).join("\n\n"), kind: "quick", topic: "next", nextAction: step, usedLive: Boolean(c.live || log.live || log.liveCompleted?.length) };
  }
  const steps = recommendSteps(advice).filter(step => step.kind !== "zone").slice(0, 3).map(step => {
    const point = step.where && step.kind !== "turnin" ? ` · ${step.where.mapName || "Map " + step.where.mapId} ${pct(step.where.x)}, ${pct(step.where.y)}` : "";
    return `${step.title} · ${step.detail}${point}`;
  });
  const n = advice.next;
  if (n && !c.dead) steps.push(`Level in ${n.name} (levels ${n.min}–${n.max})${n.available ? `: ${n.available} possible quests to check${n.quests?.length ? `, starting with ${n.quests.slice(0, 3).map((q) => q.title).join(", ")}` : ""}` : ""}.`);
  if (!steps.length) return null;
  out.push(lines("Suggested next steps", steps));
  out.push(`${freshness}. Open Now for destination evidence and maps.`);
  return { text: out.join("\n\n"), kind: "quick", topic: "next", usedLive: Boolean(c.live || log.live || log.liveCompleted?.length) };
}

function nearbyHandIn(advice, excludedKey) {
  if (advice.character.dead) return null;
  const here = advice.character.position;
  return (advice.recommendations || [])
    .filter(candidate => candidate.key !== excludedKey && candidate.kind === "turnin" &&
      ["verified-turn-in", "game-waypoint"].includes(candidate.evidence))
    .map(step => ({ step, distance: direction(here, step.where)?.distance ?? Infinity }))
    .filter(candidate => candidate.distance <= .075)
    .sort((a, b) => a.distance - b.distance)[0]?.step;
}

function catchUpAnswer(advice) {
  const recap = advice?.automaticPlan?.catchUp;
  const changes = recap ? recap.turnedIn.map(quest => `Turn-in confirmed · ${quest.title} (${quest.source === "live" ? "Live" : "Last saved"}).`) : [];
  if (recap?.readyCount) changes.push(`${recap.readyCount} ${recap.readyCount === 1 ? "quest" : "quests"} newly ready to turn in.`);
  if (!changes.length) changes.push("No verified return recap is available for this character.");
  const step = advice?.nextAction;
  if (step) changes.push(`**Current next step** · ${step.title}. ${step.detail}`);
  return { text: changes.join("\n\n"), kind: "quick", topic: "catch-up", usedLive: Boolean(advice?.log?.live) };
}

function recoveryAnswer(advice, shortFinish = false) {
  if (advice?.status !== "ok" && (shortFinish || !advice?.recovery)) return null;
  const issue = !shortFinish && advice.recovery;
  if (issue) return { text: `**${issue.title}.** ${issue.detail}${issue.action?.id === "game" ? " Open Settings → Game connection to continue." : ""}`,
    kind: "quick", topic: "recovery", usedLive: Boolean(advice.character?.live || advice.log?.live) };
  const step = advice.nextAction;
  const fallback = shortFinish && advice.automaticOptions
    ? advice.automaticOptions.shortFinish?.step : nearbyHandIn(advice, shortFinish ? null : step?.key);
  const out = [];
  if (step && !shortFinish) {
    out.push(`**Your current step · ${step.title}**`);
    if (step.detail) out.push(step.detail);
  }
  if (fallback) {
    const { where } = fallback;
    out.push(`**${shortFinish ? "One nearby finish" : "Nearby alternative"} · ${fallback.title}** · ${where.mapName || `Map ${where.mapId}`} ${pct(where.x)}, ${pct(where.y)}. ${fallback.detail || ""}`.trim());
    out.push(shortFinish
      ? "You can keep your current plan for later. Walking time here is unknown."
      : "You can keep your current plan and do this hand-in first.");
  } else {
    out.push(shortFinish
      ? "There’s no verified nearby hand-in I can suggest. You can stop here and resume your plan when you return."
      : "There’s no verified nearby hand-in I can suggest from this view. Open the current quest in your WoW journal and check what is still incomplete.");
  }
  out.push(`${advice.character.live ? "Live position" : "Last saved position"} · ${advice.log?.live ? "Live quest log" : "Saved quest evidence when available"}.`);
  return { text: out.join("\n\n"), kind: "quick", topic: shortFinish ? "short-finish" : "recovery",
    usedLive: Boolean(advice.character.live || advice.log?.live) };
}

// 1.4 (J16): "I have 90 minutes", "an hour", "2 hours", "half an hour" -> minutes (10 to 600).
function minutesIn(q) {
  const s = String(q || "").toLowerCase();
  let m = s.match(/\b(\d{1,3}(?:\.\d)?)\s*(?:hours?|hrs?|h)\b/);
  if (m) return Math.min(600, Math.max(10, Math.round(Number(m[1]) * 60)));
  m = s.match(/\b(\d{1,3})\s*(?:minutes?|mins?|m)\b/);
  if (m) return Math.min(600, Math.max(10, Number(m[1])));
  if (/\bhalf an hour\b/.test(s)) return 30;
  if (/\ban hour and a half\b/.test(s)) return 90;
  if (/\b(?:an|one) hour\b/.test(s)) return 60;
  if (/\bcouple (?:of )?hours\b/.test(s)) return 120;
  return null;
}
// Rough minutes per kind of step, for fitting a plan into the time you have.
const COST = { bags: 5, next: 10, train: 5, zone: 6, dungeon: 60, gear: 2 };
function budgeted(plan, minutes) {
  const c = plan.character, out = [];
  let left = minutes;
  const take = (min, text) => { if (min <= left) { out.push(`${text} (about ${min} min)`); left -= min; return true; } return false; };
  if (c.freeBagSlots !== null && c.freeBagSlots <= 3) take(COST.bags, `Empty your bags: only ${c.freeBagSlots} free slot${c.freeBagSlots === 1 ? "" : "s"}`);
  if (plan.gear?.upgradesInBags?.length) take(COST.gear, `Put on ${plan.gear.upgradesInBags.map((u) => u.item).filter(Boolean).join(", ")}`);
  if (plan.nextStep) take(COST.next, `${plan.nextStep.what}${plan.nextStep.detail ? `: ${plan.nextStep.detail}` : ""}${plan.nextStep.direction ? ` (${plan.nextStep.direction})` : ""}`);
  const d = plan.dungeonsForYou?.[0];
  if (d && left >= COST.dungeon + 10) take(COST.dungeon, `With a group: ${d.name} (levels ${d.levels})`);
  if (plan.zoneToClear && left >= COST.zone * 2) {
    const n = Math.min(plan.zoneToClear.left, Math.floor(left / COST.zone));
    take(n * COST.zone, `Quest in ${plan.zoneToClear.name}: about ${n} of the ${plan.zoneToClear.left} quests left there`);
  }
  return { steps: out, left };
}
// 0.47 (4.4): "what should I do tonight?" from the same plan the companion's plan_tonight tool returns.
function tonightAnswer(plan, { minutes = null } = {}) {
  if (!plan || plan.status !== "ok" || !plan.character) return null;
  const c = plan.character, steps = [];
  if (minutes) {
    const b = budgeted(plan, minutes);
    if (b.steps.length) {
      const pace = plan.session?.levelsPerHour;
      const out = [`**${minutes} minutes for ${c.name}** (level ${c.level}${c.restedPercent ? `, ${c.restedPercent}% of a level rested` : ""})`, lines("In this order:", b.steps)];
      if (pace > 0) out.push(`At this session's pace (${pace} levels an hour) that's about ${Math.round(pace * minutes / 6) / 10} level${Math.round(pace * minutes / 6) / 10 === 1 ? "" : "s"}.`);
      if (b.left >= 10) out.push(`About ${b.left} minutes spare: pick up whatever the Now page shows next.`);
      out.push("Times are rough guesses; the Now page keeps the next step current.");
      return { text: out.join("\n\n"), kind: "quick", topic: "tonight" };
    }
  }
  const head = `**Tonight for ${c.name}** (level ${c.level}${c.levelPercent !== null ? `, ${c.levelPercent}% through` : ""}${c.restedPercent ? `, ${c.restedPercent}% of a level rested` : ""})`;
  if (c.freeBagSlots !== null && c.freeBagSlots <= 3) steps.push(`Empty your bags first: only ${c.freeBagSlots} free slot${c.freeBagSlots === 1 ? "" : "s"} (Sell junk at any vendor).`);
  if (plan.nextStep) steps.push(`${plan.nextStep.what}${plan.nextStep.detail ? `: ${plan.nextStep.detail}` : ""}${plan.nextStep.direction ? ` (${plan.nextStep.direction})` : ""}.`);
  if (plan.zoneToClear) steps.push(`Then clear ${plan.zoneToClear.name}: ${plan.zoneToClear.left} quests left there at your level.`);
  const d = plan.dungeonsForYou?.[0];
  if (d) steps.push(`If you find a group: ${d.name} (levels ${d.levels}, ${d.difficulty === "right" ? "right for your level" : "easy for you"})${d.pickUpFirst?.length ? `; pick up ${d.pickUpFirst.slice(0, 2).join(" and ")} first` : ""}.`);
  if (plan.gear?.upgradesInBags?.length) steps.push(`Put on the upgrade${plan.gear.upgradesInBags.length > 1 ? "s" : ""} you already carry: ${plan.gear.upgradesInBags.map((u) => u.item).filter(Boolean).join(", ")}.`);
  else if (plan.gear?.emptySlots?.length) steps.push(`Fill your empty gear slots: ${plan.gear.emptySlots.join(", ")}.`);
  if (!steps.length) return null;
  const out = [head, lines("Do these in order:", steps)];
  if (c.restedFull) out.push("Your rested XP is full: kills give double experience until it runs out, so tonight is a good night to play this character.");
  if (plan.otherCharacters?.length) out.push(lines("Your other characters:", plan.otherCharacters.slice(0, 2).map((o) => `${o.name}: ${o.reasons.join("; ")}.`)));
  out.push("From the Now, Zones, Sheet and All characters pages.");
  return { text: out.join("\n\n"), kind: "quick", topic: "tonight" };
}

function trainAnswer(advice) {
  const t = advice?.training;
  if (!t) return null;
  if (!t.trainer) return { text: `No ${t.className} trainer is recorded for your faction yet.`, kind: "quick", topic: "train" };
  const where = t.trainer.mapName ? `${t.trainer.mapName} around ${pct(t.trainer.x)}, ${pct(t.trainer.y)}` : "location unknown";
  const out = [`**${t.className} training**`, `Nearest trainer: ${t.trainer.name}, ${where}.`];
  out.push(t.newNow.length ? `Ready to learn now: ${t.newNow.map((s) => s.name + (s.rank ? ` (${s.rank})` : "")).join(", ")}.` : `Nothing new at level ${advice.character.level}.`);
  if (t.nextAt) out.push(`Next spells at level ${t.nextAt}: ${t.nextSpells.slice(0, 6).map((s) => s.name).join(", ")}.`);
  out.push("Training costs a little money; drag new abilities onto your action bar.");
  return { text: out.join("\n\n"), kind: "quick", topic: "train" };
}

/** Returns { text, kind: "quick", topic } or null when the question isn't one we can answer locally. */
function quickAnswer(question, { tools = null, advise = null, live = null, talent = null } = {}) {
  const q = norm(question);
  if (!q) return null;
  try {
    if (advise && isRecoveryQuestion(question)) return recoveryAnswer(advise());
    if (advise && isCatchUpQuestion(question)) return catchUpAnswer(advise());
    if (advise && isShortFinishQuestion(question)) return recoveryAnswer(advise(), true);
    // Talents first: resolved by talent-context.cjs from the game client's own talent trees.
    if (talent) { const a = talentQuickAnswer(talent); if (a) return a; }
    if (advise && isDetourQuestion(q)) {
      const detour = advise()?.detour;
      if (detour?.status === "opportunity") {
        return { text: [detour.why, detour.comparison?.detail, "Open the detour preview on World Map."].filter(Boolean).join("\n\n"),
          kind: "quick", topic: "detour", usedLive: true, detourKey: detour.key };
      }
      return { text: "No verified detour is available for your current plan. Open Now to review your next step.",
        kind: "quick", topic: "detour", usedLive: false };
    }
    const minutes = minutesIn(q);
    if ((TONIGHT.test(q) || (minutes && /\b(i have|i've got|ive got|got|only have|plan|what (?:can|should) i do)\b/.test(q))) && tools) { const a = tonightAnswer(tools.lookup("plan_tonight", {}), { minutes }); if (a) return a; }
    if (TRAIN.test(q) && advise) { const a = trainAnswer(advise()); if (a) return a; }
    if ((isNextQuestion(question) || NEXT.test(q)) && advise) { const a = nextAnswer(advise()); if (a) return a; }
    if (tools && (QUEST.test(q) || /["“”]/.test(question) || /\b(this|my|current|tracked) quest\b/.test(q))) { const a = questAnswer(question, { tools, live }); if (a) return a; }
  } catch { return null; }
  return null;
}
const QUICK_HELP = "Without an AI model I can still answer right away: “how do I do <quest name>?”, “what should I do next?”, “what should I do tonight?”, “what do I train?”, “what does <talent> do?”, “what talents should I take?”, “how many talent points at level 20?”, “where is <NPC>?” and “how do I get to <place>?”. For anything else, turn on an AI model in Settings → Connections.";
module.exports = { quickAnswer, isNextQuestion, isDetourQuestion, isRecoveryQuestion, isCatchUpQuestion, isShortFinishQuestion, isTargetQuestion, isQuestProgressQuestion, questAnswer, questStartAnswer, questQuery, tonightAnswer, QUICK_HELP, minutesIn };
