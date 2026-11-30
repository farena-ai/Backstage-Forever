"use strict";
const buildCompat = require("./build-compat.cjs");
const { CITIES, ENDPOINTS, ZONES, BUILD } = require("./travel-sources.cjs");
const { loadTravelReference } = require("./travel-data.cjs");
const { questionForEvidence } = require("./companion-conversation.cjs");
const normalize = (s) =>
  s.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ").trim();
const aliases = new Map([
  ...[...CITIES, ...ZONES].flatMap(([id, , names]) => names.map((n) => [normalize(n), id])),
  ...ENDPOINTS.map(([id, label]) => [normalize(label), id]),
]);
const labels = new Map(
  [...CITIES, ...ENDPOINTS, ...ZONES].map(([id, label]) => [id, label]),
);
const MODE_QUALIFIER = /\(\s*(?:(?:on|by) foot|by (?:road|flight|boat|ship|tram|zeppelin))\s*\)|\b(?:on|by) foot\b|\bby (?:road|flight|boat|ship|tram|zeppelin)\b/gi;
const MODE_VERB = /\b(walk(?:ing)?|fly(?:ing)?)\s+(?:from|to|there)\b/i;
const MODE_TRANSPORT = /\b(boat|ship|tram|zeppelin|flight)\s+(?=from\b|to\b)/gi;
const isBoardingQuestion = (q) => /^\s*where\b.*\b(?:catch|take|board)\b.*\b(?:boat|ship|tram|zeppelin)\b/i.test(q);
const TRIP_CLAUSE = /[,;:]?\s+how\s+(?:do|can|should)\s+(?:i|we|you)\s+(?:get|go|travel|walk)\s*$/i;
function trimTripTail(value) {
  return value.trim().replace(/[?.!,]+$/, "").replace(/\s+please$/i, "")
    .replace(/\s+in\s+(?:(?:wow|world of warcraft):?\s+)?forever$/i, "").trim();
}

function endpoint(raw) {
  const cleaned = trimTripTail(raw)
    .replace(TRIP_CLAUSE, "")
    .trim();
  const id = aliases.get(normalize(cleaned)) || null;
  const label = id
    ? labels.get(id)
    : /^[a-z][a-z0-9 '\-]{0,79}$/i.test(cleaned) &&
        !/\b(?:how|should|could|would|want|need)\b/i.test(cleaned) &&
        !/^(?:here|there|home)$/i.test(cleaned)
      ? cleaned
      : null;
  return { id, label };
}
function savedOrigin(profile) {
  if (
    profile?.source?.kind !== "wow-addon" ||
    typeof profile.source.updatedAt !== "string" ||
    !Number.isFinite(Date.parse(profile.source.updatedAt))
  )
    return null;
  const location = profile.location;
  for (const value of [location?.subZone, location?.zone])
    if (typeof value === "string") {
      const e = endpoint(value);
      if (e.id && [...CITIES, ...ZONES].some(([id]) => id === e.id)) return e;
    }
  return null;
}
/** previousQuestion must be a main-owned original USER question, never assistant prose. */
function parseTravelIntent(question, { previousQuestion, profile, liveOrigin, allowSavedOrigin = true } = {}) {
  if (
    typeof question !== "string" ||
    !question.trim() ||
    question.length > 12000
  )
    return null;
  const q = question.trim();
  // Reuse the conversation service's grammar without depending on its state.
  const marker = {};
  if (questionForEvidence(q, marker) === marker)
    return typeof previousQuestion === "string" && previousQuestion !== q
      ? parseTravelIntent(previousQuestion, { profile, liveOrigin, allowSavedOrigin })
      : null;
  if (
    /\bget\s+to\s+(?:level\s*|lvl\s*)\d+/i.test(q) ||
    /\b(?:quest|level)\s+next\b/i.test(q)
  )
    return null;
  const modeWords = q.match(MODE_QUALIFIER) || [];
  const verb = q.match(MODE_VERB)?.[1]?.toLowerCase();
  const modes = new Set(modeWords.map(phrase => {
    const word = phrase.toLowerCase().match(/(foot|road|flight|boat|ship|tram|zeppelin)\b/)[1];
    return word === "foot" ? "road" : word === "ship" ? "boat" : word;
  }));
  for (const [, word] of q.toLowerCase().matchAll(MODE_TRANSPORT)) modes.add(word === "ship" ? "boat" : word);
  if (verb) modes.add(verb.startsWith("walk") ? "road" : "flight");
  const mode = modes.size === 1 ? [...modes][0] : null;
  const routeQuestion = trimTripTail(q.replace(MODE_QUALIFIER, " ").replace(/\s+/g, " "));
  const forward = routeQuestion.match(/\bfrom\s+(.+?)\s+to\s+(.+)$/i);
  const reverse = routeQuestion.match(/.*\bto\s+(.+?)\s+from\s+(.+)$/i);
  const simple = routeQuestion.match(/^([a-z '\-]+?)\s+to\s+(.+)$/i);
  const barePair =
    simple &&
    !/\b(?:how|what|why|when|from|way|get|go|take|travel|walk|fly|boat|ship|tram|zeppelin|flight|route|want|need)\b/i.test(
      simple[1],
    );
  const routeParts =
    forward?.slice(1) || reverse?.slice(1) || (barePair ? simple.slice(1) : []);
  const geographic =
    modes.size > 0 || /\b(?:travel|flight|fly|zeppelin|boat|tram)\b/i.test(q) ||
    routeParts.some((part) => endpoint(part).id);
  // A quest route can mean ordering objectives, without requesting transport.
  // Explicit travel language or endpoints still take the ordinary travel path.
  if (!geographic && /\b(?:quests?|questing)\b/i.test(q) && !/\b(?:from|to)\s+\S+/i.test(q))
    return null;
  // Progression and spec changes also use from/to grammar. A named place or
  // explicit transport request keeps incidental level/talent words harmless.
  if (
    !geographic &&
    (/\b(?:level(?:ing)?|lvl|talents?|specs?|spec(?:c?ed|cing)|specialization|respec|switch(?:ing)?|chang(?:e|ing)|ranks?|points?|tiers?|max(?:ed)?|improved)\b/i.test(
      q,
    ) ||
      // Talent rank notation ("3/3", "2 / 5") is never a place.
      /\b\d{1,2}\s*\/\s*\d{1,2}\b/.test(q) ||
      // "goes up to 5": a destination that starts with a number is a count, not a place.
      routeParts.some((part) => /^\s*\d/.test(part)))
  )
    return null;
  const travel =
    geographic ||
    /\b(?:route|fastest way)\b/i.test(q) ||
    /\b(?:get|go|take me|walk)\b.*\b(?:to|from|there)\b/i.test(q) ||
    barePair;
  if (!travel) return null;
  const result = {
    status: "clarify",
    question: q,
    mode,
    originId: null,
    destinationId: null,
    originLabel: null,
    destinationLabel: null,
    originSource: "unknown",
    reason: "missing-endpoint",
    clarification: "What are your starting place and destination?",
  };
  if (
    modes.size > 1 || /\b(?:or|then|and|via|through)\b/i.test(q) ||
    routeParts.some((part) => /\bto\b/i.test(part))
  ) {
    result.reason = "ambiguous";
    result.clarification =
      "Which single starting place and destination should I use for this trip?";
    return result;
  }
  let from,
    to,
    explicit = false;
  if (forward) {
    [, from, to] = forward;
    explicit = true;
  } else if (reverse) {
    to = reverse[1];
    from = reverse[2];
    explicit = true;
  } else {
    if (barePair) {
      from = simple[1];
      to = simple[2];
      explicit = true;
    } else {
      const destination = routeQuestion.match(/.*\bto\s+(.+)$/i);
      if (destination) to = destination[1];
    }
  }
  if (from) {
    const e = endpoint(from);
    result.originId = e.id;
    result.originLabel = e.label;
    result.originSource = "explicit";
  }
  if (to) {
    const e = endpoint(to);
    result.destinationId = e.id;
    result.destinationLabel = e.label;
  }
  if (!explicit || (liveOrigin && /^here[?.!]*$/i.test(from?.trim() || ""))) {
    const e = liveOrigin || (!explicit && allowSavedOrigin ? savedOrigin(profile) : null);
    if (e) {
      result.originId = e.id;
      result.originLabel = e.label;
      result.originSource = liveOrigin ? "live-location" : "saved-location";
    }
  }
  if (result.originId && result.destinationId) {
    result.status = "ready";
    delete result.reason;
    delete result.clarification;
  } else if ((from && !result.originId) || (to && !result.destinationId)) {
    result.reason = "unknown-endpoint";
    result.clarification = result.destinationId
      ? "Which named starting place are you using?"
      : "Which named destination or transport stop are you using?";
  } else if (result.destinationId)
    result.clarification = "Where are you starting this trip?";
  else if (result.originId)
    result.clarification =
      "Where do you want to travel from " + result.originLabel + "?";
  return result;
}
const COVERAGE =
  "The Forever reference covers selected directions. Hearth travel is not covered because your bind location and readiness are unknown.";
function planTravel(reference, intent, { profile } = {}) {
  const result = {
    status: "unavailable",
    text: "The local Forever travel reference is unavailable. I cannot verify this trip from it.",
    origin: null,
    destination: null,
    options: [],
    cautions: [],
    claims: [],
    sources: [],
    coverage: COVERAGE,
  };
  let ref;
  try {
    ref = loadTravelReference(JSON.stringify(reference));
  } catch {
    return result;
  }
  if (!intent || !["ready", "clarify"].includes(intent.status)) return result;
  const node = (id) => ref.nodes.find((n) => n.id === id);
  const safeLabel = (value) =>
    typeof value === "string" && /^[a-z][a-z0-9 '\-]{0,99}$/i.test(value)
      ? value
      : null;
  const origin = node(intent.originId),
    destination = node(intent.destinationId);
  result.origin = origin
    ? { id: origin.id, label: origin.label }
    : safeLabel(intent.originLabel)
      ? { id: null, label: intent.originLabel }
      : null;
  result.destination = destination
    ? { id: destination.id, label: destination.label }
    : safeLabel(intent.destinationLabel)
      ? { id: null, label: intent.destinationLabel }
      : null;
  if (intent.originSource === "saved-location" && result.origin)
    result.cautions.push(
      "Starting from your last-saved location, not a live position. Confirm you are still at " +
        result.origin.label +
        ".",
    );
  if (intent.originSource === "live-location" && result.origin)
    result.cautions.push("The starting place came from the Live Link when you asked for this trip.");
  if (intent.status === "clarify" || !origin || !destination) {
    if (
      intent.reason === "unknown-endpoint" &&
      result.origin &&
      result.destination
    ) {
      result.status = "uncovered";
      result.text =
        `I don't have a ${intent.mode === "road" ? "walking route" : "route"} in the Forever reference from ` +
        result.origin.label +
        " to " +
        result.destination.label +
        ". A nearby town, gate or landmark can help narrow the route.";
    } else {
      result.status = "clarify";
      result.text =
        intent.reason === "ambiguous"
          ? "Which single starting place and destination should I use for this trip?"
          : intent.reason === "correction"
            ? "Which starting place and destination did you mean for Forever?"
            : result.destination
              ? "Where are you starting this trip?"
              : result.origin
                ? "Which destination or transport stop do you mean from " +
                  result.origin.label +
                  "?"
                : "What are your starting place and destination?";
    }
    result.text = [result.text, ...result.cautions].join("\n\n");
    return result;
  }
  if (origin.id === destination.id) {
    result.status = "same-place";
    result.text =
      "Both endpoints name " +
      origin.label +
      ". That identifies the same named place, not your precise position or arrival at a specific stop.";
    result.text = [result.text, ...result.cautions].join("\n\n");
    return result;
  }
  const at = (endpointId, requested) =>
    endpointId === requested.id ||
    (requested.kind === "city" && node(endpointId)?.cityId === requested.id);
  const candidates = ref.edges.filter(
    (e) => (!intent.mode || e.mode === intent.mode) && at(e.from, origin) && at(e.to, destination),
  );
  const roads = ref.itineraries.filter(
    (i) => (!intent.mode || i.mode === intent.mode) && i.from === origin.id && i.to === destination.id,
  );
  const faction = ["Horde", "Alliance"].includes(profile?.faction)
    ? profile.faction
    : null;
  const eligible = (e) => e.faction === "neutral" || e.faction === faction;
  const matching =
    profile?.source?.kind === "wow-addon" &&
    buildCompat.usable(BUILD, profile?.clientBuild) &&
    typeof profile?.source?.updatedAt === "string" &&
    Number.isFinite(Date.parse(profile.source.updatedAt));
  const allowed = candidates.filter(
    (e) => eligible(e) && (e.mode !== "flight" || matching),
  );
  const availableRoads = roads.filter(eligible);
  if (candidates.some((e) => e.mode === "flight") && !matching)
    result.cautions.push(
      "Exact-build flight observations are not offered as a current route: a dated shared addon observation is missing, manual, or does not establish matching build " +
        BUILD +
        ".",
    );
  if ([...candidates, ...roads].some((e) => !eligible(e)))
    result.cautions.push(
      faction
        ? "This reference does not establish your " +
            faction +
            " eligibility for the faction-restricted routes."
        : "Your faction is unknown; faction-restricted routes are not offered as usable.",
    );
  for (const e of [...allowed, ...availableRoads])
    result.options.push({
      id: e.id,
      title:
        e.mode === "road"
          ? "Documented road itinerary"
          : e.mode === "flight"
            ? "Check the flight master"
            : "Documented " + e.mode + " segment",
      mode: e.mode,
      conditional: true,
      steps: [...e.steps],
      sourceIds: [...e.sourceIds],
    });
  const negatives = ref.negatives.filter(
    (n) => (!intent.mode || n.mode === intent.mode) && n.from === origin.id && n.to === destination.id,
  );
  result.claims = negatives.map((n) => ({ text: n.text, sourceIds: [...n.sourceIds] }));
  // The pinned reference has one comparable pair: a directed flight and the
  // road itinerary for the same endpoints. Don't compose other legs to fill it.
  const flight = allowed.find((e) => e.mode === "flight");
  const compare =
    result.options.length === 2 && !!flight && availableRoads.length === 1;
  if (!result.options.length) {
    result.status =
      !faction && [...candidates, ...roads].some((e) => e.faction !== "neutral")
        ? "clarify"
        : "uncovered";
    result.text =
      result.status === "clarify"
        ? "Which faction is this trip for?"
        : `I don't have a sourced ${intent.mode === "road" ? "walking" : intent.mode || "usable"} route from ` +
          origin.label +
          " to " +
          destination.label +
          ".";
  } else {
    result.status = "route";
    result.text =
      (compare ? "Compare two documented options from " : "From ") +
      origin.label + " to " + destination.label + ":";
  }
  result.cautions.push(
    "Player unlocks, current service operation, costs, timing and level suitability are unknown.",
  );
  if (compare) {
    const master = node(flight.from).flightMaster.name;
    result.cautions.push(
      `Flight: your unlock is unknown. Check ${master} in game; if the destination is not offered, do not count on this flight.`,
      "Road: this itinerary does not require a flight unlock. It gives broad published landmarks, not continuous navigation or a safety assessment.",
    );
  } else if (availableRoads.length) {
    result.cautions.push(
      "The road itinerary gives broad published landmarks, not continuous navigation or a safety assessment.",
    );
  }
  if (result.options.length === 1 && !intent.mode)
    result.cautions.push("No second eligible option is verified for this direction in this reference.");
  if (
    compare ||
    (typeof intent.question === "string" && /\b(?:fastest|quickest)\b/i.test(intent.question))
  )
    result.cautions.push("The fastest route is unknown.");
  const ids = new Set([
    ...result.options.flatMap((o) => o.sourceIds),
    ...negatives.flatMap((n) => n.sourceIds),
  ]);
  result.sources = ref.sources
    .filter((s) => ids.has(s.id))
    .map((s) => ({ ...s }));
  const sections = [
    result.text,
    ...result.options.map(
      (o) =>
        o.title +
        " [" +
        o.sourceIds.join(", ") +
        "]\n" +
        o.steps.map((s, i) => i + 1 + ". " + s).join("\n"),
    ),
    ...negatives.map((n) => n.text + " [" + n.sourceIds.join(", ") + "]"),
    ...result.cautions,
  ];
  if (result.sources.length)
    sections.push(
      "Sources:\n" +
        result.sources
          .map(
            (s) =>
              s.id +
              " — " +
              s.publisher +
              ": " +
              (s.scope === "exact-build-observation"
                ? "published community observations, build " +
                  s.build +
                  ", observed " +
                  s.observedOn
                : s.scope.includes("prelaunch")
                  ? "general prelaunch Forever guidance, published " +
                    s.publishedOn
                  : "general published Forever guidance" + (s.publishedOn || s.observedOn ? ", " + (s.publishedOn || s.observedOn) : "")) +
              "; reviewed " +
              s.reviewedOn +
              ". " +
              s.url,
          )
          .join("\n"),
    );
  sections.push(COVERAGE);
  result.text = sections.join("\n\n");
  return result;
}
function originForMap(mapId) {
  const name = require("./map-names.cjs").MAP_NAMES[mapId];
  const e = name && endpoint(name === "Stormwind City" ? "Stormwind" : name);
  return e?.id ? e : null;
}

module.exports = { parseTravelIntent, planTravel, originForMap, isBoardingQuestion };
