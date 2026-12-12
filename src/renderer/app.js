"use strict";
const api = window.backstage;
const root = document.getElementById("app");
const classes = [
  "Hunter",
  "Warrior",
  "Paladin",
  "Rogue",
  "Priest",
  "Shaman",
  "Mage",
  "Warlock",
  "Druid",
  "Other",
];
let stateMutationEpoch = 0,
  stateMutationBusy = 0;
let knowledgeStatus = null, questStatusRequest=0, questNavigationRequest=0;
let gameStatus = {},
  modelCatalogs = {},
  modelEpoch = 0,
  modelsLoading = false;
let questionRevision=0;
let chatScrollTop=0, lastPaintedMessage=null;
let currentQuestion = null, questionRecovery = null;
let shareCharacter = window.AskInGame?.sharing?.() === true;
let setupChoice = "";
try {
  setupChoice = localStorage.getItem("bf-setup-v4") || "";
} catch {}
let setupOpen = !["complete", "manual", "deferred"].includes(setupChoice),
  setupBusy = false;
let setupCandidates = null, setupGeneration = 0, launchBusy = false;
let livingDisclosureOwner = "", livingDisclosureGeneration = 0;
let adventureBrief = null,
  briefProfileId = null,
  briefEpoch = 0;
let guidance = null, guidanceProfileId = null, guidanceSignature = "", guidanceContextSignature = "", guidanceEpoch = 0;
function paintGuidance(directorOnly = false) {
  if (Director.deferPaint(() => paintGuidance(directorOnly))) return;
  if (directorOnly) { Director.paint(); return; }
  const region = root.querySelector('[aria-label="Your next steps"]');
  if (page !== "adventure" || !region) return;
  const focusedOption = document.activeElement?.dataset.planOption;
  const focusedDiscovery = document.activeElement?.id === "adventure-discovery-mode";
  region.outerHTML = CommandCenter.steps(guidance, state.activeProfileId, esc);
  Director.paint();
  if (focusedOption) root.querySelector(`[data-plan-option="${focusedOption}"]`)?.focus();
  if (focusedDiscovery) root.querySelector("#adventure-discovery-mode")?.focus({ preventScroll: true });
}
function briefChrome(brief) {
  if (!brief) return null;
  const { director, ...stable } = brief;
  return JSON.stringify(stable);
}
function syncGuidance() {
  const selectedId = state?.activeProfileId;
  if (guidanceProfileId !== selectedId) Director.invalidate();
  const selected = CommandCenter.options(selectedId);
  const brief = briefProfileId === selectedId ? adventureBrief : null;
  const selectedProfile = profile();
  const context = JSON.stringify([selectedId, selected, selectedProfile?.source?.kind, selectedProfile?.source?.id, selectedProfile?.clientBuild]);
  const signature = JSON.stringify([context, brief?.guidance, page === "adventure" ? brief?.director : null]);
  if (signature === guidanceSignature) return;
  guidanceSignature = signature;
  const epoch = ++guidanceEpoch;
  // Keep the dated current plan readable during an ordinary same-context refresh.
  if (context !== guidanceContextSignature || !brief) guidance = null;
  guidanceContextSignature = context;
  guidanceProfileId = selectedId;
  if (!selectedId || !brief) return;
  if (selected.minutes === 30 && selected.focus === "balanced" && brief.guidance) {
    guidance = { ...brief.guidance, director: brief.director };
    return;
  }
  if (!api.guidancePlan) return;
  api.guidancePlan(selectedId, selected).then(result => {
    if (epoch !== guidanceEpoch || selectedId !== state?.activeProfileId) return;
    const directorOnly = briefChrome(guidance) === briefChrome(result);
    guidance = result;
    paintGuidance(directorOnly);
  }).catch(() => {
    if (epoch !== guidanceEpoch || selectedId !== state?.activeProfileId) return;
    guidance = { status: "unavailable", headline: "Quest guidance could not be opened.", steps: [], counts: {}, limitations: ["Try refreshing the saved snapshot in Game Connection."] };
    paintGuidance();
  });
}
function chooseSetup(choice) {
  setupChoice = choice;
  try {
    if (choice) localStorage.setItem("bf-setup-v4", choice);
    else localStorage.removeItem("bf-setup-v4");
  } catch {}
}
function acceptBrief(result) {
  if (result?.knowledgeStatus) { if(JSON.stringify(knowledgeStatus)!==JSON.stringify(result.knowledgeStatus))questStatusRequest++;knowledgeStatus = result.knowledgeStatus; }
  if (result && Object.hasOwn(result, "brief")) {
    briefEpoch++;
    adventureBrief = result.brief;
    briefProfileId =
      result.briefProfileId ?? result.state?.activeProfileId ?? null;
    syncGuidance();
  }
}
async function refreshBrief() {
  const selectedId = state?.activeProfileId,
    epoch = ++briefEpoch,
    mutation = stateMutationEpoch;
  adventureBrief = null;
  briefProfileId = null;
  guidance = null;
  guidanceProfileId = selectedId;
  guidanceSignature = "";
  guidanceContextSignature = "";
  guidanceEpoch++;
  if (!api.adventureBrief || !selectedId) return;
  const [brief, referenceStatus] = await Promise.all([api.adventureBrief(selectedId), api.knowledgeStatus()]);
  if (
    epoch !== briefEpoch ||
    mutation !== stateMutationEpoch ||
    selectedId !== state?.activeProfileId
  )
    return;
  adventureBrief = brief;
  knowledgeStatus = referenceStatus;
  briefProfileId = selectedId;
  syncGuidance();
}
// Drafts live only in renderer memory; credentials never enter browser storage.
const formDrafts = new Map();
let autosaveQueue = Promise.resolve(),
  autosaveGeneration = 0;
function draftKey(form) {
  return `${form.id}:${state?.activeProfileId || ""}:${connection}:${authChoice}`;
}
function rememberDrafts() {
  root.querySelectorAll("form[data-draft-key]").forEach((form) => {
    if (form.closest("[data-company], [data-private-weekly], [data-private-after-action]")) return;
    const fields = [...form.elements].filter(
      (e) => e.name && !e.disabled && !e.readOnly,
    );
    if (
      fields.some((e) =>
        e.tagName === "SELECT"
          ? e.selectedIndex !==
            Math.max(
              0,
              [...e.options].findLastIndex((o) => o.defaultSelected),
            )
          : e.value !== e.defaultValue,
      )
    )
      formDrafts.set(
        form.dataset.draftKey,
        Object.fromEntries(fields.map((e) => [e.name, e.value])),
      );
  });
}
function restoreDrafts() {
  root.querySelectorAll("form").forEach((form) => {
    if (form.closest("[data-company], [data-private-weekly], [data-private-after-action]")) return;
    const key = draftKey(form);
    form.dataset.draftKey = key;
    const draft = formDrafts.get(key);
    if (draft)
      for (const [name, value] of Object.entries(draft)) {
        const field = form.elements.namedItem(name);
        if (field) field.value = value;
      }
  });
}
function savedFields(form, values) {
  formDrafts.delete(form.dataset.draftKey);
  if (!form.isConnected) return;
  for (const [name, value] of Object.entries(values)) {
    const field = form.elements.namedItem(name);
    if (field && field.value === value) {
      field.defaultValue = value;
      if (field.tagName === "SELECT")
        [...field.options].forEach((o) => (o.defaultSelected = o.selected));
    }
  }
  formDrafts.delete(form.dataset.draftKey);
}
function saveStatus(message, error = false) {
  let node = document.getElementById("autosave-status");
  if (!node) {
    node = document.createElement("p");
    node.id = "autosave-status";
    node.setAttribute("role", "status");
    root.querySelector(".content, .onboarding-form")?.prepend(node);
  }
  node.textContent = message;
  node.className = error ? "error" : "corner-note";
}
function autosaveForm(form) {
  if (!["character-form", "provider-form"].includes(form?.id)) return;
  if (!form.checkValidity()) {
    saveStatus("Complete the required fields to save this edit.", true);
    return;
  }
  const values = Object.fromEntries(new FormData(form)),
    selectedId = form.dataset.profileId || null;
  const selectedProvider = connection,
    selectedAuth = authChoice,
    generation = autosaveGeneration;
  const imported =
    state.profiles.find((p) => p.id === selectedId)?.source?.kind ===
    "wow-addon";
  const task = async () => {
    if (generation !== autosaveGeneration) return;
    saveStatus("Saving…");
    try {
      if (form.id === "character-form") {
        const original = state.profiles.find((p) => p.id === selectedId);
        if (!original) return;
        const next = structuredClone(state),
          target = next.profiles.find((p) => p.id === selectedId);
        target.notes = String(values.notes || "");
        if (!imported) {
          if (!String(values.name || "").trim()) return;
          for (const name of ["name", "realm", "className", "race", "faction"])
            target[name] = String(values[name] || "").trim();
          target.level = Number(values.level);
        }
        await persist(next);
      } else {
        const input = {
          provider: selectedProvider,
          authMode: ["ollama", "ollama-cloud"].includes(selectedProvider)
            ? "api"
            : selectedAuth,
          model: String(values.manualModel || values.model || "").trim(),
          endpoint:
            selectedProvider === "ollama"
              ? String(values.endpoint || "").trim()
              : metadata.find((p) => p.id === selectedProvider)?.endpoint,
        };
        if (values.apiKey?.trim()) input.apiKey = values.apiKey.trim();
        const refreshCatalog =
          Boolean(input.apiKey) ||
          input.endpoint !== state.provider.endpoint ||
          input.provider !== state.provider.id ||
          input.authMode !== state.provider.authMode;
        retireCompanion();
        const result = await mutateStateCall(() => api.saveProvider(input));
        if (generation !== autosaveGeneration) return;
        state = result.state;
        keys = result.secretStatus;
        if (
          input.apiKey &&
          form.isConnected &&
          form.elements.namedItem("apiKey")?.value === values.apiKey
        ) {
          form.elements.namedItem("apiKey").value = "";
          values.apiKey = "";
          form.elements.namedItem("apiKey").placeholder =
            "Key saved securely — leave blank to keep it";
        }
        if (refreshCatalog && connection === selectedProvider)
          fetchModels(true).catch(() => {});
      }
      if (generation === autosaveGeneration) {
        savedFields(form, values);
        saveStatus("Saved automatically.");
      }
    } catch (error) {
      if (generation === autosaveGeneration) {
        saveStatus(
          "Could not save. Your edit is still here; change the field or use Save to retry.",
          true,
        );
        toast(error.message, true);
      }
    }
  };
  autosaveQueue = autosaveQueue.then(task, task);
  return autosaveQueue;
}
function setupReady() {
  return LivingSetup.prepared(gameStatus);
}
function setupChecks() {
  return (gameStatus.checks || []).map(c => `<div class="setup-check" data-state="${esc(c.state)}"><span aria-hidden="true">${c.state === "done" ? "✓" : "◇"}</span><div><strong>${esc(c.label)}</strong><p>${esc(c.detail)}</p></div></div>`).join("");
}
function setupJourney() {
  return LivingSetup.journey({ status: gameStatus, candidates: setupCandidates, busy: setupBusy, brand, checks: setupChecks, esc });
}
function setupDock() {
  if (setupReady() || (setupChoice === "manual" && !LivingSetup.unavailable(gameStatus))) return "";
  return `<div class="companion-dock"><span class="companion-gem" aria-hidden="true">✧</span><span><strong>${LivingSetup.unavailable(gameStatus) ? "Your game folder is unavailable." : "Connect WoW Forever to fill these pages."}</strong><br>${LivingSetup.unavailable(gameStatus) ? "Reconnect its folder. Your saved characters and private journals are preserved." : "Setup finds your game and prepares the addon. Live link settings stay as they are."}</span><button data-command="setup-open">Companion setup</button></div>`;
}
const savedHelp = "Live guidance runs inside WoW. The desktop journal catches up after the game saves on logout.";
function closeSetup(choice) {
  if (setupBusy) void api.cancelCompanion().catch(() => {});
  setupGeneration++;
  setupBusy = false;
  setupCandidates = null;
  setupOpen = false;
  chooseSetup(choice);
}
async function enterPrepared(generation) {
  if (generation !== setupGeneration || !setupOpen || !setupReady()) return;
  if (!state.onboarded) {
    const next = await mutateStateCall(() => api.saveState({ ...state, onboarded: true }, state));
    if (generation !== setupGeneration || !setupOpen || !setupReady()) return;
    state = next;
    await refreshBrief();
    if (generation !== setupGeneration || !setupOpen || !setupReady()) return;
  }
  closeSetup("complete");
  page = "now";
  render();
}
async function prepareCompanion(fn) {
  if (setupBusy) return;
  const generation = ++setupGeneration;
  setupBusy = true;
  render();
  try {
    const result = await mutateStateCall(fn);
    if (generation !== setupGeneration || !setupOpen) return;
    if (result.setupCancelled) return;
    setupCandidates = Object.hasOwn(result, "setupCandidates") ? result.setupCandidates : null;
    await applyGame(result);
    if (!result.gameStatus?.setupIssue) await enterPrepared(generation);
  } finally {
    if (generation === setupGeneration) { setupBusy = false; render(); }
  }
}
async function planWithoutCharacter() {
  if (setupBusy) return;
  const generation = ++setupGeneration;
  setupBusy = true;
  render();
  try {
    if (!state.onboarded) {
      const epoch = stateMutationEpoch;
      const next = await mutateStateCall(() => api.saveState({ ...state, onboarded: true }, state));
      if (generation !== setupGeneration || stateMutationEpoch !== epoch + 2) return;
      state = next;
    }
    if (generation !== setupGeneration) return;
    closeSetup("deferred");
    page = "company";
    render();
  } finally {
    if (generation === setupGeneration) { setupBusy = false; render(); }
  }
}
let state,
  metadata = [],
  keys = {},
  version = "",
  desktopRouteBuild = null,
  page = "now",
  connection = "ollama",
  messages = [],
  sending = false,
  chatStarting = false,
  subscriptions = {},
  authChoice = "api",
  authPending = false,
  updateInfo = {
    phase: "unsupported",
    automatic: true,
    installOnQuit: true,
    progress: 0,
  },
  updateSaving = false,
  updatePendingPrefs = null,
  updateEpoch = 0,
  chatGeneration = 0,
  toastTimer;
const esc = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        char
      ],
  );
const profile = () =>
  state.profiles.find((item) => item.id === state.activeProfileId);
const id = () => crypto.randomUUID();
const brand = () =>
  `<div class="brand"><img src="../../assets/crest.svg" alt=""><div><strong>Backstage<br>Forever</strong><div class="eyebrow">Backstage Coding</div></div>${["Alliance", "Horde"].includes(profile()?.faction) ? `<img class="brand-faction" src="art/factions/${profile().faction.toLowerCase()}.webp" alt="${profile().faction}" title="${profile().faction}">` : ""}</div>`;
function toast(message, error = false) {
  const element = document.getElementById("toast");
  element.textContent = message;
  // An error message can be turned into a report: "Report this" opens Help → Report a problem with it filled in.
  if (error && message && window.DeskView && state?.onboarded && !setupOpen && page !== "report") { element.innerHTML = `<span>${esc(message)}</span>${DeskView.reportThis(message)}`; }
  element.className = `visible${error ? " error" : ""}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => (element.className = ""), 6500);
}
async function action(fn) {
  try {
    await fn();
  } catch (error) {
    // The one place errors of the app are shown: Desk remembers the message for a report the player may write.
    window.DeskView?.caught(error, error?.message);
    toast(
      error.message.replace(
        /^Error invoking remote method '[^']+': Error: /,
        "",
      ),
      true,
    );
  }
}
async function mutateStateCall(fn) {
  pendingSnapshot = null;
  QuestGuide.invalidate();
  stateMutationEpoch++;
  stateMutationBusy++;
  try {
    return await fn();
  } finally {
    stateMutationBusy--;
    stateMutationEpoch++;
  }
}
let pendingCharacterSelection = null;
let fieldbookTrip = null;
let runRehearsal = null;
function characterSelectionPending() { return pendingCharacterSelection !== null; }
function invalidateCharacterSelection() {
  questNavigationRequest++; questStatusRequest++;
  CharacterGuidance.invalidate(); QuestGuide.invalidate(); Company.invalidate();
  Director.invalidate(); Preparation.invalidate(); Party.invalidate();
  root.querySelector("[data-helper-owner]")?.remove();
  JourneyView.invalidate();
  globalThis.TravelPlannerView?.invalidate?.();
  root.querySelector("[data-companion-expedition]")?.remove();
  resetCompanionLiveCue();
  const preview = root.querySelector("[data-companion-quest-preview]");
  if (preview) {
    preview.replaceChildren();
    delete preview.dataset.previewState;
    delete preview.dataset.questProfile;
    delete preview.dataset.questSource;
  }
  // Talents belong to one character: without this the page kept showing the previous one.
  globalThis.TalentsView?.invalidate();
  fieldbookTrip = null;
  runRehearsal = null;
  if (page === "practice-lab") root.querySelector("#fieldbook-return")?.setAttribute("hidden", "");
  if (page === "practice-lab") root.querySelector("#rehearsal-return")?.setAttribute("hidden", "");
  root.querySelector("[data-field-watch]")?.replaceChildren();
  root.querySelector("[data-academy-dps]")?.remove();
  root.querySelector(".cov-patch")?.setAttribute("hidden", "");
  root.querySelector("[data-activity-packing]")?.remove();
  GuidedRouteView.retireRecovery();
  WorldMapView.retireRouteFocus();
}
async function selectActiveCharacter(id) {
  const previous = pendingCharacterSelection;
  const selection = { id };
  pendingCharacterSelection = selection;
  paintCharacterFreshness();
  invalidateCharacterSelection();
  // Keep saves in picker order, including when the player changes their mind mid-save.
  selection.save = (async () => {
    if (previous) await previous.save.catch(() => {});
    if (pendingCharacterSelection === selection)
      await persist({ ...state, activeProfileId: id, ...(gameStatus.connected ? { followGameCharacter: false } : {}) });
  })();
  try {
    await selection.save;
  } finally {
    if (pendingCharacterSelection === selection) {
      pendingCharacterSelection = null;
      // A failed save leaves the committed character in charge again.
      render();
    }
  }
}
async function persist(next) {
  state = await mutateStateCall(() => api.saveState(next, state));
  await refreshBrief();
}
async function setFollowWoW(follow) {
  const previous = state.activeProfileId;
  rememberDrafts();
  await persist({ ...state, followGameCharacter: follow });
  if (previous !== state.activeProfileId) invalidateCharacterSelection();
  render();
}
function editedState(edit) {
  const next = structuredClone(state);
  edit(next);
  return next;
}
function isEditing() {
  if (document.activeElement?.matches("input,textarea,select:not([data-plan-option])")) return true;
  return [
    ...document.querySelectorAll("form input,form textarea,form select"),
  ].some((el) => {
    if (el.tagName === "SELECT") {
      const original = [...el.options].findLastIndex(
        (option) => option.defaultSelected,
      );
      return el.selectedIndex !== Math.max(0, original);
    }
    return el.value !== el.defaultValue;
  });
}
function refreshGameStatusWidget(status = gameStatus) {
  const chip = root.querySelector(".game-status-chip");
  if (!chip) return;
  const unavailable = LivingSetup.unavailable(status);
  chip.dataset.connectionState = unavailable ? "unavailable" : status.connected ? "connected" : "disconnected";
  const label = chip.querySelector("[data-game-connection-label]");
  if (label) label.textContent = unavailable ? "Game folder unavailable" : status.connected ? LivingSetup.prepared(status) ? "Compass prepared" : "Game connected" : "Connect game";
}
function followWoWControl() {
  if (!gameStatus.connected || !profile()) return "";
  const following = state.followGameCharacter !== false;
  return `<small>${following ? "Following WoW" : "Character pinned"}</small><button type="button" data-shell-control="follow-wow" data-command="toggle-follow-wow">${following ? "Pin this character" : "Resume Follow WoW"}</button>`;
}
function selectedCharacterFreshness() {
  const selected = state && !characterSelectionPending() ? profile() : null;
  if (!selected) return { text: "", repair: false };
  const live = window.LiveLink?.status();
  const savedAt = selected.source?.kind === "wow-addon" ? Date.parse(selected.source.updatedAt) : NaN;
  const kind = live?.signal === "live" && live.liveProfileId === selected.id ? "live" : Number.isFinite(savedAt) ? "saved" : "manual";
  return { ...CharacterFreshness.header({ kind, savedAt, checkedAt: Date.now() }), kind };
}
function paintCharacterFreshness() {
  const status = root.querySelector("[data-character-freshness]");
  if (!status) return;
  const { text, kind, repair } = selectedCharacterFreshness();
  const label = window.I18n?.tr(text) || text;
  if (status.textContent !== label) status.textContent = label;
  status.hidden = !text;
  status.dataset.characterFreshness = kind || "";
  const repairButton = root.querySelector("[data-command='fix-character-connection']");
  repairButton.hidden = !repair;
  const link = window.LiveLink?.status();
  const place = root.querySelector("[data-journal-place]");
  if (place) {
    const liveZone = kind === "live" && link?.frame?.position && link.frame.zone;
    const zone = liveZone || (kind && profile()?.location?.zone);
    const source = liveZone ? "Live location" : "Saved location";
    const line = zone ? (window.I18n?.tr(source) || source) + " · " + zone : "";
    if (place.textContent !== line) place.textContent = line;
    place.hidden = !line;
  }
  if (repair) repairButton.title = CharacterFreshness.recovery({ signal: link?.signal === "live" ? "other-character" : link?.signal });
  else repairButton.removeAttribute("title");
  const followNote = root.querySelector("[data-follow-wow-note]");
  if (followNote) {
    const follow = state.followGameCharacter !== false && link?.followSelection;
    const note = follow === "unsaved" ? "Waiting for this character’s first WoW save."
      : follow === "unmatched" ? "Showing saved progress until the live character can be matched."
      : repair && ["minimized", "nogame", "compact-unreadable", "hairline-unreadable"].includes(link?.signal) ? repairButton.title : "";
    const translated = window.I18n?.tr(note) || note;
    if (followNote.textContent !== translated) followNote.textContent = translated;
    followNote.hidden = !note;
  }
  const location = root.querySelector("[data-companion-character-location]");
  if (location) {
    const current = characterSelectionPending() ? null : profile();
    const frame = kind === "live" ? window.LiveLink.status().frame : null;
    const saved = current?.location;
    const translate = (value) => window.I18n?.tr(value) || value;
    const description = frame?.position && frame.zone ? `${translate("Live location")} · ${frame.zone}` : saved?.zone ? `${translate("Saved location")} · ${saved.zone}${saved.subZone ? " · " + saved.subZone : ""}` : translate("Location not yet received");
    if (location.textContent !== description) location.textContent = description;
    const live = kind === "live" ? window.LiveLink.status().questPreview : null;
    paintCompanionQuestPreview(current, live);
  }
  refreshCompanionGuidance();
}
window.addEventListener("bf-live-status", () => {
  paintCharacterFreshness();
  paintUpdateOffer();
  const live = window.LiveLink?.status();
  if (state && live?.liveProfileId && live.liveProfileId !== state.activeProfileId) void refreshGameSnapshot();
});

let companionGuidanceRead = null;
let companionCueContext = null;
let companionCueHistory = null;
let companionCueAnnounced = null;
let companionWatch = null;
const companionDismissals = new Map();

function companionLiveTransition(history, advice, dismissed = new Set()) {
  const log = advice?.log;
  if (!log?.live || advice.character?.dead || !Array.isArray(log.active) || !Array.isArray(log.ready)) return null;
  const active = new Set(log.active.map(quest => quest.id));
  const ready = new Set(log.ready.map(quest => quest.id));
  const seen = new Set(history?.seen);
  const point = advice.character?.live && advice.character.position;
  const mapped = step => step?.kind === "turnin" && step.source === "live" && step.where &&
    ["verified-turn-in", "game-waypoint"].includes(step.evidence);
  const near = step => mapped(step) && point && step.where.mapId === point.mapId &&
    Math.hypot(point.x - step.where.x, point.y - step.where.y) <= (history?.nearby?.has(step.questId) ? .16 : .12);
  const nearby = new Set((advice.recommendations || []).filter(near).map(step => step.questId));
  const selected = advice.nextAction;
  const quest = selected?.kind === "turnin" && selected.source === "live" && log.ready.find(quest => quest.id === selected.questId);
  let notice = null;
  if (quest && !dismissed.has(quest.id) && (!mapped(selected) || near(selected))) {
    const becameReady = history?.active.has(quest.id);
    const arrived = history?.ready?.has(quest.id) && !history.nearby?.has(quest.id) && near(selected);
    if (history?.notice?.quest.id === quest.id || (!seen.has(quest.id) && (becameReady || arrived))) {
      seen.add(quest.id);
      notice = { quest, step: mapped(selected) ? selected : null };
    }
  }
  return { active, ready, nearby, seen: new Set([...seen].slice(-128)), notice };
}

function companionNearbyErrands(advice, zone, watchGathering) {
  const anchor = advice?.nextAction;
  const here = advice?.character?.live && advice.character.position;
  const point = anchor?.kind === "turnin" && anchor.source === "live" &&
    ["verified-turn-in", "game-waypoint"].includes(anchor.evidence) && anchor.where;
  if (!here || !point || here.mapId !== point.mapId || Math.hypot(here.x - point.x, here.y - point.y) > .16) return [];
  const close = target => target?.mapId === point.mapId && Math.hypot(target.x - point.x, target.y - point.y) <= .1;
  const candidates = (advice.recommendations || []).filter(step => step.questId !== anchor.questId && close(step.where) &&
    (step.kind === "training" || (step.kind === "turnin" && step.source === "live" && ["verified-turn-in", "game-waypoint"].includes(step.evidence))));
  const trainer = candidates.find(step => step.kind === "training");
  const quest = candidates.find(step => step.kind === "turnin");
  const spot = watchGathering && zone?.profileId === advice.profileId && zone.live && zone.mapId === point.mapId &&
    zone.gathering?.find(row => row.eligible === true && ["herb", "ore"].includes(row.method) && close({ ...row, mapId: zone.mapId }));
  const result = [quest, trainer].filter(Boolean);
  if (spot) result.push({ kind: "gathering", key: `gathering:${spot.id}`, title: spot.label,
    detail: `Historical spot · ${spot.lastSeen || "Date unavailable"}${spot.build ? ` · Build ${spot.build}` : ""} · Saved skill ${spot.rank} meets ${spot.needed}. Current availability is unknown.`,
    where: { mapId: zone.mapId, x: spot.x, y: spot.y }, mapKind: spot.method });
  return result;
}

function resetCompanionLiveCue() {
  companionGuidanceRead = null;
  companionCueContext = null;
  companionCueHistory = null;
  companionCueAnnounced = null;
  companionWatch = null;
  paintCompanionWatches();
  paintCompanionLiveCue();
}

function companionCueFrame() {
  const live = window.LiveLink?.status();
  const frame = live?.frame;
  if (live?.signal !== "live" || live.liveProfileId !== state?.activeProfileId || characterSelectionPending() || !frame || frame.dead) return null;
  return { questLog: live.questPreview && !frame.combat ? frame.questLog : null, turnedIn: frame.turnedIn,
    position: frame.position, quest:frame.quest, combat: frame.combat, afk:frame.afk, inInstance:frame.inInstance,
    resting:frame.resting, target:frame.target, freeBagSlots:frame.freeBagSlots };
}

function companionCueStillReady(frame, id) {
  return frame?.questLog?.some(quest => quest.id === id && quest.complete) && !frame.turnedIn?.includes(id);
}

function companionCueMatchesLog(frame, log) {
  if (!Array.isArray(frame?.questLog) || !log?.live || !Array.isArray(log.ready) || !Array.isArray(log.active)) return false;
  const entries = new Map([...log.active.map(quest => [quest.id, false]), ...log.ready.map(quest => [quest.id, true])]);
  return entries.size === frame.questLog.length && frame.questLog.every(quest => entries.get(quest.id) === quest.complete);
}

async function confirmCompanionCue(card, notice, profileId) {
  const receipt = await api.levelingAdvice().catch(() => null);
  if (!card.isConnected || state.activeProfileId !== profileId || companionCueHistory?.notice?.quest.id !== notice.quest.id ||
      !companionCueStillReady(companionCueFrame(), notice.quest.id) || CommandCenter.discoveryEnabled(profileId)) return null;
  const selected = receipt?.nextAction;
  const here = companionCueFrame()?.position;
  const where = selected?.where;
  if (receipt?.profileId === profileId && notice.step && selected?.key === notice.step.key && selected.source === "live" &&
      ["verified-turn-in", "game-waypoint"].includes(selected.evidence) && here && where?.mapId === here.mapId &&
      Math.hypot(here.x - where.x, here.y - where.y) <= .16) return { receipt, selected };
  companionCueHistory.notice = null;
  paintCompanionLiveCue();
  refreshCompanionGuidance();
  return null;
}

function paintCompanionLiveCue() {
  const card = root.querySelector("[data-companion-live-cue]");
  if (!card) return;
  const allowed = page !== "assistant" || shareCharacter;
  const opportunity = window.LiveOpportunityView?.paint(root.querySelector("[data-live-opportunity]"), companionWatch?.advice, {
    context: () => ({
      profileId: state?.activeProfileId, pending: characterSelectionPending(), discovery: CommandCenter.discoveryEnabled(state?.activeProfileId),
      allowed: page !== "assistant" || shareCharacter, live: window.LiveLink?.status(),
    }),
    fallback: () => root.querySelector(page === "assistant" ? '#chat-form [name="prompt"]' : "#main-content"),
    onRefresh: () => { companionGuidanceRead = null; refreshCompanionGuidance(); },
  });
  const frame = companionCueFrame();
  const current = companionCueHistory?.notice;
  const point = current?.step?.where;
  const nearby = !point || (point.mapId === frame?.position?.mapId &&
    Math.hypot(point.x - frame.position.x, point.y - frame.position.y) <= .16);
  const notice = allowed && nearby && companionCueStillReady(frame, current?.quest.id) &&
    opportunity?.step?.questId !== current?.quest.id && current;
  const text = card.querySelector("[role='status']");
  const title = notice ? `${notice.quest.title} is ready to turn in.` : "";
  const body = card.querySelector("[data-companion-cue-body]");
  const heading = body.querySelector("strong");
  if (heading.textContent !== title) heading.textContent = title;
  const restoreFocus = !notice && body.contains(document.activeElement);
  body.hidden = !notice;
  if (!notice) {
    if (text.textContent) text.textContent = "";
    if (restoreFocus) (root.querySelector('#chat-form [name="prompt"]') || root.querySelector('#main-content'))?.focus();
    return;
  }
  if (companionCueAnnounced !== notice.quest.id) {
    companionCueAnnounced = notice.quest.id;
    text.textContent = title;
  }
  const destination = card.querySelector("[data-companion-cue-destination]");
  const description = notice.step ? [notice.step.destination, notice.step.where.mapName].filter(Boolean).join(" · ") : "Hand-in location unverified.";
  if (destination.textContent !== description) destination.textContent = description;
  const map = card.querySelector("[data-companion-cue-map]");
  map.hidden = !notice.step;
  map.onclick = async () => {
    const id = state.activeProfileId;
    if (!card.isConnected || !notice.step) return;
    const current = await confirmCompanionCue(card, notice, id);
    if (!current) return;
    if (WorldMapView.focusNextAction(current.selected, id)) {
      root.querySelector('[data-nav="world-map"]')?.click();
    }
  };
  card.querySelector("[data-companion-cue-dismiss]").onclick = () => {
    if (!card.isConnected || !companionCueHistory?.notice) return;
    const dismissed = companionDismissals.get(companionCueContext) || new Set();
    dismissed.add(companionCueHistory.notice.quest.id);
    companionDismissals.set(companionCueContext, new Set([...dismissed].slice(-128)));
    if (companionDismissals.size > 20) companionDismissals.delete(companionDismissals.keys().next().value);
    companionCueHistory.notice = null;
    paintCompanionLiveCue();
  };
  const errands = card.querySelector("[data-companion-cue-errands]");
  const id = state.activeProfileId;
  const advice = companionWatch?.advice;
  const stops = advice?.nextAction?.questId === notice.quest.id && advice.profileId === id ?
    companionNearbyErrands(advice, companionWatch.zone, window.FieldWatch?.watchesGathering(id)) : [];
  errands.hidden = !stops.length;
  const signature = JSON.stringify([notice.quest.id, stops]);
  if (errands.dataset.signature === signature) return;
  errands.dataset.signature = signature;
  errands.querySelector("ol").innerHTML = stops.map((stop, index) => `<li><button type="button" data-errand-index="${index}">${esc(stop.title)}</button>
    <small>${esc(stop.kind === "training" ? "Trainer reference · Check available services in WoW." : stop.detail)}</small></li>`).join("");
  errands.querySelector("ol").onclick = async event => {
    const index = event.target.closest("[data-errand-index]")?.dataset.errandIndex;
    const requested = stops[Number(index)];
    if (!requested || !card.isConnected) return;
    const current = await confirmCompanionCue(card, notice, id);
    if (!current) return;
    const stop = companionNearbyErrands(current.receipt, companionWatch?.zone, window.FieldWatch?.watchesGathering(id))
      .find(row => row.key === requested.key);
    const live = companionCueFrame();
    if (!card.isConnected || state.activeProfileId !== id || !stop || live?.position?.mapId !== stop.where.mapId ||
        !companionCueStillReady(live, notice.quest.id) || (stop.kind === "turnin" && !companionCueStillReady(live, stop.questId))) return;
    const kind = stop.mapKind || (stop.kind === "turnin" ? "quest-turnin" : "class-trainer");
    if (WorldMapView.focus({ ...stop.where, kind, advisorProfile: id, questId: stop.questId,
      label: stop.destination || stop.title, source: stop.kind === "gathering" ? "Historical gathering reference" : "Forever reference",
      goal: { title: stop.title, questId: stop.questId, evidence: stop.evidence, steps: [stop.detail].filter(Boolean) },
    }, { revealGoal: true })) root.querySelector('[data-nav="world-map"]')?.click();
  };
}

window.addEventListener("bf-planner-changed", event => {
  if (!event.detail?.profileId || state?.activeProfileId !== event.detail.profileId) return;
  companionGuidanceRead = null;
  if (event.detail.opportunityId && event.detail.opportunityId === companionWatch?.advice?.opportunity?.id) {
    companionWatch.advice = { ...companionWatch.advice, opportunity: null };
  }
  if ((event.detail.dismiss || event.detail.opportunityId) && companionCueHistory) companionCueHistory.notice = null;
  refreshCompanionGuidance();
});

function companionCueMarkup() {
  return `${page === "assistant" ? "" : "<div data-living-guide hidden></div><div data-adventure-outlook></div>"}<div data-live-opportunity hidden></div><div data-companion-live-cue><span class="sr-only" role="status"></span><section class="companion-live-cue" data-companion-cue-body hidden>
    <span class="companion-quest-source">Live next step</span><strong></strong><span data-companion-cue-destination></span>
    <div class="button-row"><button type="button" data-companion-cue-map hidden>Show hand-in on map</button>
    <button type="button" class="subtle" data-companion-cue-dismiss>Dismiss</button></div>
    <details data-companion-cue-errands hidden><summary>Other stops nearby</summary><ol></ol></details>
  </section></div>`;
}

let outlookReceipt = null;
const outlookDismissals = new Map();

async function openCurrentDetour(key, id, control) {
  const now = await api.levelingAdvice().catch(() => null);
  const currentFrame = companionCueFrame();
  if (!control.isConnected || characterSelectionPending() || state?.activeProfileId !== id) return;
  if (CommandCenter.discoveryEnabled(id) || now?.detour?.key !== key || !currentFrame ||
      currentFrame.combat || currentFrame.position?.mapId !== now.character?.position?.mapId ||
      !companionCueMatchesLog(currentFrame, now.log)) {
    toast("This detour has changed. Review the current plan on Now.");
    return;
  }
  if (WorldMapView.previewDetour(now.detour, id) && page !== "world-map") root.querySelector('[data-nav="world-map"]')?.click();
}

async function openSharedQuest(expected, id, control) {
  const advice = await api.levelingAdvice().catch(() => null);
  if (!control.isConnected || characterSelectionPending() || state?.activeProfileId !== id) return;
  const frame = companionCueFrame();
  const group = advice?.cooperative;
  const step = [group, ...(group?.others || [])].find(row => row?.questId === expected.questId &&
    row.expiresAt > Date.now())?.stop;
  if (!frame || frame.combat || frame.dead || CommandCenter.discoveryEnabled(id) ||
      advice?.profileId !== id || !companionCueMatchesLog(frame, advice.log) ||
      !step || frame.turnedIn?.includes(step.questId) || step.key !== expected.key || step.where.mapId !== expected.where.mapId ||
      step.where.x !== expected.where.x || step.where.y !== expected.where.y) {
    toast("The shared quest has changed. Check Party Guide for the current quest.");
    return;
  }
  const target = {
    ...step.where, advisorProfile: id, questId: step.questId,
    kind: step.kind === "turnin" ? "quest-turnin" : "quest-objective", label: step.destination || step.title,
    goal: { title: step.title, questId: step.questId, evidence: step.evidence, steps: [step.detail].filter(Boolean) },
  };
  if (WorldMapView.focus(target, { revealGoal: true }) && page !== "world-map") {
    root.querySelector('[data-nav="world-map"]')?.click();
  }
}

function paintAdventureOutlook() {
  const slot = root.querySelector("[data-adventure-outlook]");
  if (!slot || !window.AdventureOutlook) return;
  const id = state?.activeProfileId;
  const selected = profile();
  const context = JSON.stringify([id, selected?.source?.id, selected?.clientBuild]);
  const frame = companionCueFrame();
  const pending = characterSelectionPending();
  const discovery = Boolean(id && CommandCenter.discoveryEnabled(id));
  const receipt = outlookReceipt?.context === context ? outlookReceipt.receipt : null;
  const live = Boolean(frame && !frame.combat && !frame.dead && receipt &&
    frame.position?.mapId === outlookReceipt?.mapId && companionCueMatchesLog(frame, receipt.log));
  const view = AdventureOutlook.selection(receipt, { profileId: id, pending, discovery, live, dismissed: outlookDismissals.get(context) });
  window.LivingGuide?.paint(root.querySelector("[data-living-guide]"),view && receipt?.guide,{
    esc,context,profileId:id,frame,live,surface:page,refresh:paintAdventureOutlook
  });
  TeamUp.observe(view?.cooperative);
  WorldMapView.reconcileDetour?.(view?.detour, id);
  WorldMapView.setPlanOutlook?.(view ? id : null, view?.campaign?.supplies);
  const outlook = view && receipt?.automaticOptions?.trip && page !== "world-map" ? { ...view, detour: null } : view;
  AdventureOutlook.paint(slot, outlook, { esc, surface: page,
    onPreview: detour => void openCurrentDetour(detour.key, id, slot),
    onPartyMap: (stop, control) => void openSharedQuest(stop, id, control),
    onDismiss(detour) {
      const keys = outlookDismissals.get(context) || new Set();
      outlookDismissals.set(context, new Set([...keys, detour.key].slice(-30)));
      if (outlookDismissals.size > 50) outlookDismissals.delete(outlookDismissals.keys().next().value);
      paintAdventureOutlook();
      const trip = receipt?.automaticOptions?.trip;
      if (trip?.detourKey === detour.key && id && state.activeProfileId === id && !characterSelectionPending()) {
        void api.changeExpedition(id, "dismiss-trip", trip.key).then(() => {
          if (state.activeProfileId === id && !characterSelectionPending()) {
            window.dispatchEvent(new CustomEvent("bf-planner-changed", { detail: { profileId: id } }));
          }
        }).catch(() => {
          if (state.activeProfileId === id) toast("This stop changed. Check your current plan.");
        });
      }
    },
  });
}

function paintCompanionWatches() {
  const live = window.LiveLink?.status();
  window.FieldWatch?.paint(root.querySelector("[data-companion-watches]"), {
    profileId: state?.activeProfileId, advice: companionWatch?.advice, zone: companionWatch?.zone,
    opportunities: true, pending: characterSelectionPending(), liveSignal: live?.signal,
    liveProfileId: live?.liveProfileId ?? null, liveMapId: live?.frame?.position?.mapId ?? null,
  });
}

function refreshCompanionGuidance() {
  const surface = root.querySelector("[data-companion-live-cue]");
  const preview = root.querySelector("[data-companion-quest-preview]");
  const id = state?.activeProfileId;
  paintAdventureOutlook();
  if (!surface || !id || characterSelectionPending()) {
    if (companionGuidanceRead || companionCueHistory) resetCompanionLiveCue();
    return;
  }
  const selected = profile();
  const frame = companionCueFrame();
  const context = frame && !CommandCenter.discoveryEnabled(id)
    ? JSON.stringify([id, selected?.source?.id, selected?.clientBuild]) : null;
  if (context !== companionCueContext) {
    resetCompanionLiveCue();
    companionCueContext = context;
  }
  if (companionCueHistory && frame?.combat) companionCueHistory.checkedAt = Date.now();
  if (companionCueHistory && Date.now() - companionCueHistory.checkedAt > 8000) companionCueHistory = null;
  if (companionCueHistory?.notice && Array.isArray(frame?.questLog) && !companionCueStillReady(frame, companionCueHistory.notice.quest.id)) {
    companionCueHistory.notice = null;
  }
  paintCompanionLiveCue();
  paintCompanionWatches();
  const signatureOf = value => JSON.stringify([value.position?.mapId, value.questLog, value.turnedIn, value.quest?.id, value.quest?.objectivesDone, value.target?.npcId, value.inInstance, value.resting, value.freeBagSlots]);
  const questSignature = context && Array.isArray(frame.questLog) ? signatureOf(frame) : null;
  const observed = selected?.source?.updatedAt ?? null;
  if (companionGuidanceRead?.surface === surface && companionGuidanceRead.questSignature === questSignature &&
      companionGuidanceRead.observed === observed && Date.now() - companionGuidanceRead.at < (frame ? 3000 : 30_000)) return;
  const request = companionGuidanceRead = { surface, at: Date.now(), questSignature, observed };
  const adviceRead = api.levelingAdvice();
  const zoneRead = window.FieldWatch?.needsZone(id) && api.zoneBriefing ? api.zoneBriefing().catch(() => null) : null;
  const ownsRead = () => companionGuidanceRead === request && surface.isConnected &&
    !characterSelectionPending() && state.activeProfileId === id;
  adviceRead.then(receipt => {
    if (!ownsRead() || receipt?.profileId !== id) return;
    const freshFrame = companionCueFrame();
    outlookReceipt = { context: JSON.stringify([id, selected?.source?.id, selected?.clientBuild]),
      mapId: frame?.position?.mapId === freshFrame?.position?.mapId ? freshFrame?.position?.mapId : null, receipt };
    paintAdventureOutlook();
    companionWatch = { advice: receipt, zone: zoneRead ? companionWatch?.zone : null };
    paintCompanionWatches();
    if (zoneRead) void zoneRead.then(zone => {
      if (!ownsRead()) return;
      companionWatch = { advice: receipt, zone };
      paintCompanionWatches();
      paintCompanionLiveCue();
    });
    // WoW can publish a new quest-log hash before every page of that log arrives.
    // Keep the recent baseline through that short gap, but wait for a complete log to announce a change.
    if (questSignature && freshFrame && !CommandCenter.discoveryEnabled(id) &&
        signatureOf(freshFrame) === questSignature && companionCueMatchesLog(freshFrame, receipt.log)) {
      const observed = companionLiveTransition(companionCueHistory, receipt, companionDismissals.get(context));
      companionCueHistory = observed && { ...observed, checkedAt: Date.now() };
      if (companionCueHistory?.notice && !companionCueStillReady(freshFrame, companionCueHistory.notice.quest.id)) companionCueHistory.notice = null;
    }
    paintCompanionLiveCue();
    if (!preview) return;
    const card = preview.parentElement.querySelector("[data-companion-expedition]");
    const expedition = receipt.expedition || receipt.automaticPlan;
    const pinned = expedition?.status === "pinned";
    const stop = pinned || receipt.nextAction?.kind === "rally" ? receipt.nextAction : (receipt.nextAction || expedition?.next);
    const reveal = !CommandCenter.discoveryEnabled(id);
    const recovery = receipt.recovery && (reveal || !["quest", "map"].includes(receipt.recovery.action?.id)) ? receipt.recovery : null;
    const trip = reveal && receipt.automaticOptions?.trip;
    const prep = reveal && !receipt.opportunity && !trip && receipt.automaticOptions?.preparation;
    if ((!stop && !expedition?.progress && !recovery && !prep) || (expedition?.status === "paused" && !receipt.nextAction)) { card?.remove(); return; }
    const display = card || document.createElement("section");
    const guidance = stop && receipt.guidance?.key === stop.key ? receipt.guidance : null;
    const label = guidance?.evidence ? esc(guidance.evidence) : stop?.source === "guild" ? "Guild meeting point" : stop?.source === "live" ? "Live" : stop?.source === "saved" ? "Last saved" : "Forever reference";
    const held = expedition?.status === "held";
    const progress = !held && reveal ? expedition?.progress : null;
    const why = pinned ? "Your pinned quest takes priority." : stop?.choiceReason;
    const living = window.LiveOpportunityView?.living?.(receipt, {
      profileId:id, pending:characterSelectionPending(), discovery:!reveal, live:window.LiveLink?.status?.()
    });
    const commentary = window.PersonalCompanion?.comment(id,living) ?? living?.note;
    const observation = living && commentary ? `<div class="living-note" data-living-companion><strong>${esc(living.mode)}</strong> ${esc(commentary)}${living.trip && living.trip.outlook !== living.note ? "<br>"+esc(living.trip.outlook) : ""}</div>` : "";
    const signature = JSON.stringify([guidance?.revision,observation,stop, label, progress, why, expedition?.restored, expedition?.automatic, held, recovery, trip, prep]);
    if (display.dataset.expeditionSignature === signature) return;
    display.dataset.companionExpedition = "";
    display.dataset.expeditionSignature = signature;
    display.className = "companion-expedition";
    const completed = progress ? `<p class="expedition-progress"><strong>Turn-in confirmed</strong> · ${esc(progress.title)} <small>${progress.source === "live" ? "Live turn-in" : "Last saved turn-in"}</small></p>` : "";
    const help = recovery && !held ? `<p><strong>${esc(recovery.title)}</strong> ${esc(recovery.detail)}</p>${recovery.action?.id === "game" ? `<button type="button" data-nav="game">${esc(recovery.action.label)}</button>` : recovery.action?.id === "quest" ? `<button type="button" data-quest-open="${esc(recovery.action.questId)}">${esc(recovery.action.label)}</button>` : ""}` : "";
    const extraStop = trip ? `<p><strong>Make this trip count twice</strong> ${esc(trip.title)}.</p><button type="button" data-companion-trip-map>Preview extra stop</button>`
      : prep ? `<p><strong>${esc(prep.title)}</strong> · ${esc(prep.name)}. ${esc(prep.detail)}</p><button type="button" data-nav="${esc(prep.page)}">Review preparation</button>` : "";
    display.innerHTML = `<h3>${expedition && !expedition.automatic ? "Expedition next stop" : "Automatic plan"}</h3>${held ? '<small>Automatic planning paused</small>' : expedition?.restored && !expedition.automatic ? '<small>Resumed expedition</small>' : ""}${completed}${stop ? `<p><strong>${esc(stop.title)}</strong> · ${label}</p>${why ? `<p>${esc(why)}</p>` : ""}${stop.where ? '<button type="button" data-companion-plan-map>Show next stop</button>' : ""}` : recovery ? "" : "<p>No further mapped stop.</p>"}${help}${extraStop}${observation}`;
    const extra = display.querySelector("[data-companion-trip-map]");
    if (extra) extra.onclick = () => void openCurrentDetour(trip.detourKey, id, extra);
    const button = display.querySelector("[data-companion-plan-map]");
    if (button) button.onclick = () => {
      if (state.activeProfileId !== id || characterSelectionPending() || !display.isConnected) return;
      if (stop.kind === "rally") {
        void WorldMapView.focusGuildRally(stop, id, () => button.isConnected)
          .then(opened => { if (opened) root.querySelector('[data-nav="world-map"]')?.click(); });
        return;
      }
      void WorldMapView.focusCurrentAction(stop, id, guidance, () => button.isConnected && state.activeProfileId === id)
        .then(opened => { if (opened) root.querySelector('[data-nav="world-map"]')?.click(); });
    };
    if (!card) preview.before(display);
  }).catch(() => {
    if (companionGuidanceRead === request) {
      outlookReceipt = null;
      paintAdventureOutlook();
      companionCueHistory = null;
      companionWatch = null;
      paintCompanionWatches();
      paintCompanionLiveCue();
    }
  });
}

function paintCompanionQuestPreview(current, live) {
  const panel = root.querySelector("[data-companion-quest-preview]");
  if (!panel) return;
  const saved = current?.quests;
  const source = live ? "live" : Array.isArray(saved) ? "saved" : "unknown";
  const savedReady = source === "saved" ? saved.filter((quest) => quest.complete) : [];
  const preview = live || (source === "saved" ? {
    count: saved.length, ready: savedReady.length,
    entries: [...savedReady, ...saved.filter((quest) => !quest.complete)].slice(0, 5),
  } : null);
  const label = live ? "Live" : preview ? "Last saved" : "";
  const rows = preview?.entries.map((quest) => [quest.title, quest.complete]) || [];
  const owner = current?.id || "";
  const discovery = CommandCenter.discoveryEnabled(owner);
  const wasOpen = panel.dataset.questProfile === owner && panel.querySelector("details")?.open;
  const signature = JSON.stringify([owner, discovery, source, preview?.count, preview?.ready, rows]);
  if (panel.dataset.previewState === signature) return;
  panel.dataset.previewState = signature;
  panel.dataset.questSource = source;
  panel.dataset.questProfile = owner;
  const summary = !preview ? "No quest log received yet." : preview.count === 0 ? "Your quest log is empty." : `${preview.count} quests · ${preview.ready} ready to turn in`;
  const quests = rows.length ? `<ul>${rows.map(([title, complete]) => `<li><strong>${esc(title)}</strong><small>${complete ? "Ready to turn in" : "In progress"}</small></li>`).join("")}</ul>` : "";
  const details = discovery && quests ? `<details${wasOpen ? " open" : ""}><summary>Reveal quest titles</summary>${quests}</details>` : quests;
  panel.innerHTML = `<h3>Quest log${label ? ` <span class="companion-quest-source">${label}</span>` : ""}</h3><p>${summary}</p>${details}`;
}

async function recoverCharacterConnection(button) {
  if (!selectedCharacterFreshness().repair || button.disabled) return;
  const selectedId = state.activeProfileId;
  const scope = setupGeneration;
  button.disabled = true;
  try {
    const result = await mutateStateCall(() => api.refreshGame());
    if (scope !== setupGeneration) return;
    await applyGame(result);
    if (state.activeProfileId !== selectedId || !selectedCharacterFreshness().repair) {
      toast("Character data is up to date.");
      return;
    }
    if (LivingSetup.unavailable(gameStatus) || !gameStatus.connected || !gameStatus.addonCurrent) {
      setupOpen = true;
      setupCandidates = null;
      await prepareCompanion(() => api.startCompanion());
      return;
    }
    const live = window.LiveLink?.status();
    const signal = live?.signal === "live" ? "other-character" : live?.signal;
    toast(CharacterFreshness.recovery({ signal }));
  } finally {
    if (button.isConnected) button.disabled = false;
  }
}
function companyChromeSignature(saved, status) {
  const selected = saved.profiles.find(p => p.id === saved.activeProfileId);
  return JSON.stringify([
    saved.activeProfileId,
    saved.profiles.map(p => [p.id, p.name, p.level]),
    selected?.className, selected?.faction, selected?.source?.kind, selected?.source?.updatedAt,
    LivingSetup.signature(status),
  ]);
}
function options(values, selected) {
  return values
    .map(
      (value) =>
        `<option${value === selected ? " selected" : ""}>${esc(value)}</option>`,
    )
    .join("");
}
function characterFields(p = {}) {
  const imported = p.source?.kind === "wow-addon";
  const lock = imported ? "readonly" : "";
  return `<div class="form-grid"><label>Character name<input name="name" maxlength="100" value="${esc(p.name)}" required autocomplete="off" ${lock}></label><label>Realm<input name="realm" maxlength="100" value="${esc(p.realm)}" autocomplete="off" placeholder="Your home realm" ${lock}></label><label>Class<select name="className" ${imported ? "disabled" : ""}>${options(classes.includes(p.className) ? classes : [...classes, p.className].filter(Boolean), p.className || "Hunter")}</select></label><label>Level<input name="level" type="number" min="1" max="60" value="${esc(p.level || 1)}" required ${lock}></label><label>Faction<select name="faction" ${imported ? "disabled" : ""}><option value="">Not set</option>${options([...new Set(["Alliance", "Horde", p.faction].filter(Boolean))], p.faction)}</select></label><label>Race<input name="race" maxlength="100" value="${esc(p.race)}" ${lock} placeholder="Optional"></label></div>${imported ? '<p class="corner-note">Character details come from your saved game snapshot. Notes and goals remain editable.</p>' : ""}`;
}
function onboarding() {
  root.innerHTML = `<main class="onboarding"><section class="onboarding-art">${brand()}<div><div class="eyebrow">Your world. Your adventure.</div><h1>A companion for<br>the road ahead.</h1><p>Your next quest, your trainer and your map,<br>right beside the game.</p></div><small>DESIGNED BY FRANK ARENA &amp; JASON BABIUCH</small></section><section class="onboarding-form"><div class="eyebrow">Welcome, adventurer · 01 / 01</div><h2>Every adventure starts somewhere.</h2><p>Start with a character, then connect your game to import saved character snapshots. Your journal stays on this computer.</p><form id="onboard">${characterFields()}<div class="actions"><button class="primary" type="submit">Begin my adventure</button></div></form><div class="callout">◈ &nbsp; No account. No subscription required for the app.<br>Profiles and planning work offline. AI is optional and uses your own provider access.</div><p class="snapshot-hint">${savedHelp}</p><button type="button" class="subtle" data-command="setup-company" ${setupBusy ? "disabled" : ""}>Plan without a character</button><button type="button" class="subtle" data-command="open-setup-how-to">How-To</button><p class="onboarding-footer">Independent companion for World of Warcraft: Forever.<br>Not affiliated with or endorsed by Blizzard Entertainment.</p></section></main>`;
}
let howToOverlay = false;
let restoreHowToFocus = false;
function render() {
  syncCompanion();
  Support.sync();
  Recovery.sync();
  if (Recovery.deferRender(render)) return;
  if (Support.deferRender(render)) return;
  if (Voice.deferRender(render) || Memory.deferRender(render)) return;
  if (AdventureCoach.deferRender(render) || CharacterGuidance.deferRender(render) || QuestGuide.deferRender(render) || Company.deferRender(render) || Director.deferRender(render) || Preparation.deferRender(render) || Party.deferRender(render)) return;
  if (fieldbookTrip && !fieldbookTripCurrent(fieldbookTrip)) fieldbookTrip = null;
  if (runRehearsal && !runRehearsalCurrent(runRehearsal)) runRehearsal = null;
  DesktopViewPresets.sync(page === "game" && !setupOpen ? profile()?.id ?? null : null);
  // Snapshot the executed paint, after native interaction guards have released.
  // Disclosure choices belong only to this screen, character and setup lifecycle.
  const disclosureOwner = JSON.stringify([page, setupOpen, setupGeneration, autosaveGeneration,
    state?.onboarded, state?.activeProfileId, Boolean(gameStatus.connected), livingDisclosureGeneration]);
  const disclosures = livingDisclosureOwner === disclosureOwner
    ? new Map([...root.querySelectorAll("details[data-living-disclosure]")].map(node => [node.dataset.livingDisclosure, node.open]))
    : new Map();
  const focusedSummary = livingDisclosureOwner === disclosureOwner && document.activeElement?.tagName === "SUMMARY"
    ? document.activeElement.closest("details[data-living-disclosure]")?.dataset.livingDisclosure : null;
  livingDisclosureOwner = disclosureOwner;
  const focusedOption = document.activeElement?.dataset.planOption;
  // A background repaint must not steal keyboard focus from shell controls (character picker, skip link, main).
  const focusedShell = document.activeElement && document.activeElement !== document.body
    ? (document.activeElement.id ? `#${CSS.escape(document.activeElement.id)}` : document.activeElement.dataset?.shellControl ? `[data-shell-control="${CSS.escape(document.activeElement.dataset.shellControl)}"]` : null) : null;
  CharacterGuidance.beginRender();
  QuestGuide.beginRender();
  Company.beginRender();
  Preparation.beginRender();
  Party.beginRender();
  AdventureCoach.beginRender();
  Director.beginRender();
  try {
  QuestGuide.sync(profile(), knowledgeStatus);
  syncGuidance();
  AdventureCoach.sync();
  rememberDrafts();
  PlayerNavigation.remember(root);
  const previousChat=document.getElementById("chatlog");
  if(previousChat)chatScrollTop=previousChat.scrollTop;
  const selected = profile();
  window.I18n?.setGameLocale(selected?.locale || null);
  document.body.dataset.page = page;
  document.body.dataset.class = classKey(selected?.className);
  document.body.dataset.faction = ["Alliance", "Horde"].includes(
    selected?.faction,
  )
    ? selected.faction.toLowerCase()
    : "neutral";
  document.body.classList.toggle("setup-mode", setupOpen);
  const tourOpen = window.Onboarding?.isOpen();
  if (!setupOpen && state.onboarded && !tourOpen) howToOverlay = false;
  if (howToOverlay) {
    root.innerHTML = `<main>${HowToView.page({ setup: true, returnLabel: tourOpen ? "Back to tour" : "Back to setup" })}</main>`;
    HowToView.mount(root.querySelector("[data-how-to]"), esc);
    root.querySelector(focusedShell || "#how-to-search")?.focus();
    return;
  }
  if (setupOpen) {
    root.innerHTML = setupJourney();
    return;
  }
  if (!state.onboarded) {
    onboarding();
    root.insertAdjacentHTML("beforeend", setupDock());
    restoreDrafts();
    return;
  }
  const current = PlayerNavigation.current(page);
  const previousSupplyDesk = root.querySelector("[data-supply-desk]");
  const supplyFocus = previousSupplyDesk?.contains(document.activeElement) ? document.activeElement : null;
  const previousPracticeLab = page === "practice-lab" ? root.querySelector("[data-practice-lab]") : null;
  root.innerHTML = `<button type="button" class="skip-content" data-shell-control="skip-content" data-action="skip-content">Skip to content</button><div class="shell"><aside class="rail">${brand()}${WorldSearchView.railButton()}${PlayerNavigation.main(page)}<div class="rail-bottom">${PlayerNavigation.secondary(page)}<div class="status"><i class="dot"></i>Local journal · private</div><small><button type="button" class="rail-link" data-link="website" title="Open backstagecoding.com in your browser">BACKSTAGE CODING</button><br>Frank Arena &amp; Jason Babiuch<br>v${esc(version)}${/^0./.test(String(version)) ? " · Desktop preview" : ""}</small></div></aside><main class="main" id="main-content" tabindex="-1" aria-labelledby="page-heading"><header class="topbar"><div class="breadcrumb"><span>Your field journal</span><span>/</span><span id="page-heading" role="heading" aria-level="1">${current.label}${current.label !== current.pageLabel ? " / " + current.pageLabel : ""}</span><small class="journal-place" data-journal-place hidden></small></div><button data-shell-control="connection-status" class="game-status-chip" data-nav="game" aria-label="Review Game Connection"><i class="dot" aria-hidden="true"></i><span><span data-game-connection-label>${LivingSetup.unavailable(gameStatus) ? "Game folder unavailable" : gameStatus.connected ? setupReady() ? "Compass prepared" : "Game connected" : "Connect game"}</span></span></button><div class="active-character-status"><label><span class="sr-only">Active character</span><select data-shell-control="active-character" id="active-character" aria-label="Active character">${state.profiles.length ? state.profiles.map((p) => `<option value="${esc(p.id)}" ${p.id === state.activeProfileId ? "selected" : ""}>${esc(p.name)} · Level ${p.level}</option>`).join("") : "<option value=\"\">No characters yet</option>"}</select></label><div class="character-freshness-row">${followWoWControl()}<small data-character-freshness hidden></small><button type="button" data-shell-control="fix-character-connection" data-command="fix-character-connection" hidden>Fix connection</button></div><small data-follow-wow-note role="status" hidden></small></div></header><div class="content${["game", "connections", "updates", "assistant"].includes(page) ? " bf-parchment" : ""}">${PlayerNavigation.subtabs(page)}${["practice-lab", "how-to"].includes(page) ? "" : setupDock()}${["now","world-map","party"].includes(page) ? "<div data-team-up></div><div data-team-recap></div>" : ""}${["now","world-map","party","preparation"].includes(page) ? "<div data-social-progress></div>" : ""}${["now", "world-map", "assistant"].includes(page) ? companionCueMarkup() : ""}${{ now: NowView.page, adventure: adventure, company: Company.page, party: Party.page, preparation: Preparation.page, "practice-lab": () => '<div data-practice-lab-host></div>', "world-map": WorldMapView.page, dungeons: DungeonAtlas.page, "quest-guide": QuestGuide.page, characters: characters, assistant: assistant, connections: connections, game: gameConnection, guide: guide, "how-to": () => HowToView.page(), commands: CommandsView.page, coverage: () => CoverageView.page(characterSelectionPending() ? null : profile(), desktopRouteBuild), report: () => DeskView.reportPage(), reports: () => DeskView.inboxPage(), privacy: () => DeskView.privacyPage(), talents: () => TalentsView.academy(characterSelectionPending() ? null : profile()) + TalentsView.page(), journey: JourneyView.page, badges: BadgesView.page, alts: AltsView.page, zones: WorldTrackerView.page, travel: TravelPlannerView.page, "guided-route": GuidedRouteView.page, sheet: SheetView.page, ledger: LedgerView.bags, "ledger-gold": LedgerView.gold, "ledger-crafts": LedgerView.crafts, calendar: EconomyView.calendar, guild: GuildView.page, "guild-guide": () => LiveGuild.guidePage(), "run-history": EconomyView.runs, attunements: AttunementsView.page, "ledger-reputation": LedgerView.reputation, "ledger-cooldowns": LedgerView.cooldowns, updates: updatesPage }[page]()}</div></main></div><aside class="update-offer panel" aria-label="Backstage Forever update" data-update-offer hidden></aside>`;
  if (pendingCharacterSelection) document.getElementById("active-character").value = pendingCharacterSelection.id;
  void NowView.syncDismissals();
  paintCharacterFreshness();
  PlayerNavigation.mounted(root);
  if (page === "company" || page === "preparation")
    SupplyDesk.mount({ root, page, previous: previousSupplyDesk, focus: supplyFocus, api, esc });
  if (page === "practice-lab") {
    const trip = fieldbookTrip;
    const rehearsal = runRehearsal;
    PracticeLabView.mount(root.querySelector("[data-practice-lab-host]"), {
      previous: previousPracticeLab,
      rehearsal: rehearsal?.plan,
      returnToRehearsal: rehearsal ? () => returnToRunAtlas(rehearsal) : null,
      fieldbook: trip && {
        drillId: trip.action.drillId,
        returnToPlan: (instanceId, drillId) => returnToFieldbook(trip, instanceId, drillId),
      },
    });
  }
  window.ZoneArt?.paint(root);
  refreshGameStatusWidget();
  restoreDrafts();
  if (page === "assistant") {
    const chat=document.getElementById("chatlog"), newest=messages.at(-1);
    CompanionTravel.mounted(chat,messages);
    void window.PersonalCompanion?.icons(chat);
    window.FreeAI?.mounted(state.provider.id);
    if(newest!==lastPaintedMessage){
      const message=chat.lastElementChild;
      chat.scrollTop=message ? message.getBoundingClientRect().top-chat.getBoundingClientRect().top : 0;
    } else chat.scrollTop=chatScrollTop;
    lastPaintedMessage=newest;
    chatScrollTop=chat.scrollTop;
  }
  // Actions keep the character shown when rendered, even if an autosave later
  // receives a newer active-character selection from the game watcher.
  root
    .querySelectorAll(
      '#character-form,#goal-form,#chat-form,[data-goal],[data-remove-goal],[data-command="delete-character"]',
    )
    .forEach((node) => {
      node.dataset.profileId = selected?.id || "";
    });
  refreshUpdateWidgets();
  HowToView.mount(root.querySelector("[data-how-to]"), esc);
  QuestGuide.mounted();
  Company.mounted();
  CharacterGuidance.mounted();
  WorldMapView.mounted();
  NowView.mounted();
  refreshCompanionGuidance();
  if (page === "game") window.PartnerAddons?.refresh();
  CommandsView.mounted();
  CoverageView.mounted();
  window.DeskView?.mounted();
  window.LiveGuild?.mounted();
  TalentsView.mounted();
  JourneyView.mounted();
  BadgesView.mounted();
  AltsView.mounted();
  WorldTrackerView.mounted();
  TravelPlannerView.mounted();
  GuidedRouteView.mounted();
  LedgerView.mounted();
  EconomyView.mounted();
  GuildView.mounted();
  AttunementsView.mounted();
  SheetView.mounted(characterSelectionPending() ? null : profile());
  DungeonAtlas.mounted(openAtlasQuestion, { open: openFieldbookPractice, returning: restoreFieldbookPlan, rehearse: openRunRehearsal }, ownsDungeonProgression);
  Preparation.mounted();
  Party.mounted();
  TeamUp.sync();
  SocialProgress.sync();
  Director.mounted();
  AdventureCoach.mounted();
  Voice.mounted();
  Memory.mounted();
  if (page === "game") HelperPreferences.mount(root.querySelector("[data-helper-owner]"));
  Recovery.paint();
  if (focusedOption) root.querySelector(`[data-plan-option="${focusedOption}"]`)?.focus();
  void desktopDispatch.startup();
  } finally {
    for (const node of root.querySelectorAll("details[data-living-disclosure]")) {
      if (disclosures.has(node.dataset.livingDisclosure)) node.open = disclosures.get(node.dataset.livingDisclosure);
      if (node.dataset.livingDisclosure === focusedSummary && document.activeElement === document.body)
        node.querySelector(":scope > summary")?.focus({preventScroll:true});
    }
    if (focusedShell && (!document.activeElement || document.activeElement === document.body)) root.querySelector(focusedShell)?.focus({ preventScroll: true });
    CharacterGuidance.endRender();
    QuestGuide.endRender();
    Company.endRender();
    Preparation.endRender();
  Party.endRender();
    Director.endRender();
    AdventureCoach.endRender();
    if (restoreHowToFocus && !howToOverlay) {
      restoreHowToFocus = false;
      const control = document.querySelector(".bf-onboarding:not(.out) .ob-primary") ||
        root.querySelector('[data-command="open-setup-how-to"]');
      control?.focus({ preventScroll: true });
    }
  }
}
function classKey(className) {
  return String(className || "other")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
}
// One painted set of class crests everywhere (art/classes); other classes keep the wolf medallion.
function portrait(who) {
  return PageHero.portrait(who) || "../../assets/wolf-medallion.png";
}
function sigil(className) {
  return (
    {
      Hunter: "➶",
      Warrior: "⚔",
      Paladin: "✠",
      Rogue: "⚒",
      Priest: "✧",
      Shaman: "ϟ",
      Mage: "❄",
      Warlock: "☽",
      Druid: "❧",
      "Death Knight": "☠",
      "Demon Hunter": "◭",
      Monk: "☯",
      Evoker: "♜",
    }[className] || "◈"
  );
}
function snapshotLabel(p) {
  const timestamp = p?.source?.updatedAt;
  if (!timestamp) return "Manual character · no saved game snapshot";
  const minutes = Math.max(
    0,
    Math.floor((Date.now() - new Date(timestamp).getTime()) / 60000),
  );
  const when = new Date(timestamp);
  const age = !Number.isFinite(minutes) ? "time unavailable" : minutes < 1 ? "less than a minute ago" : minutes < 60 ? minutes + " min ago" : minutes < 2880 ? Math.floor(minutes / 60) + " hr ago" : Math.floor(minutes / 1440) + " days ago";
  // A readable local date, not the raw ISO string; the exact value stays in the tooltip.
  const date = Number.isFinite(when.getTime()) ? when.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "";
  return `Saved snapshot · ${age}${date ? " · " + date : ""}`;
}
// Three painted doors out of Adventure; each opens the page its title names.
function situationCards() {
  const p = profile(), loc = p?.location || {};
  const mapId = Number.isSafeInteger(loc.mapId) ? loc.mapId : window.ZoneArt?.idFor(loc.zone);
  const biome = mapId ? window.ZoneArt?.biome(mapId) : null;
  const craft = p?.workshop?.professions?.items?.find((x) => x?.name);
  const lvl = Number(p?.level) || 1;
  const zone = loc.zone ? `<button class="illustrated-card expedition-card${biome ? ` zone-${esc(biome)}` : ""}"${mapId && window.ZoneArt?.painted(mapId) ? ` data-zone-art="${Number(mapId)}"` : ""} data-task="session" data-map-zone="${esc(mapId || loc.zone)}"><span class="eyebrow">EXPLORE · SAVED LOCATION</span><strong>${esc(loc.zone)}</strong><span>${loc.subZone ? esc(loc.subZone) + " · " : ""}Open it on the World Map →</span></button>`
    : `<button class="illustrated-card expedition-card" data-task="session" data-nav="world-map"><span class="eyebrow">EXPLORE · WORLD MAP</span><strong>The road ahead</strong><span>Quest givers, trainers, flight masters and herbs on the map →</span></button>`;
  return `<section class="situation-cards" aria-label="Explore more"><button class="illustrated-card dungeon-card" data-task="dungeon" data-nav="dungeons"><span class="eyebrow">DUNGEONS & RAIDS</span><strong>Beyond the dungeon gate</strong><span>Dungeons around level ${lvl}, their bosses and loot →</span></button><button class="illustrated-card forge-card" data-task="profession" data-nav="preparation"><span class="eyebrow">PROFESSIONS</span><strong>${craft ? esc(craft.name) + (Number.isFinite(craft.rank) ? ` <small>${esc(craft.rank)}${Number.isFinite(craft.maxRank) ? " / " + esc(craft.maxRank) : ""}</small>` : "") : "Learn a profession"}</strong><span>${craft ? "Your next craft, skill-ups and shopping list" : "Pick two, find a trainer and plan your first crafts"} →</span></button>${zone}</section>`;
}
function helperDraftCharacter() {
  if (characterSelectionPending()) return null;
  const current = profile();
  // Other rendering can run while an unrelated edit defers the saved switch.
  const deferred = pendingSnapshot?.result.state;
  if (deferred && HelperPreferences.owner(current) !== HelperPreferences.owner(
    deferred.profiles.find(p => p.id === deferred.activeProfileId)
  )) return null;
  return current;
}
function gameConnection() {
  return `${PageHero.render({ art: "settings", compact: true, eyebrow: "Settings · Game connection", title: "Connect WoW Forever", subtitle: gameStatus.connected ? (gameStatus.addonCurrent ? "Connected · addon up to date" : "Connected · addon needs an update") : "Not connected yet: find your game folder below." })}<section class="panel"><h2>${setupReady() ? "Companion files prepared" : "Game connection"}</h2><p class="setup-status">${esc(gameStatus.companionMessage || gameStatus.message || "Choose your game folder to begin.")}</p><div class="actions">${(LivingSetup.unavailable(gameStatus) || gameStatus.setupIssue) ? '<button class="primary" data-command="game-connect">Choose game folder</button>' : ""}<button class="${(LivingSetup.unavailable(gameStatus) || gameStatus.setupIssue) ? "subtle" : "primary"}" data-command="setup-open">Set up my companion</button></div>${LivingSetup.activation(gameStatus, esc)}${LivingSetup.savedRecovery(gameStatus, esc)}${LivingSetup.coverage(gameStatus, esc)}<hr class="rule"><h3>Desktop saved characters</h3><label class="check-label"><input type="checkbox" id="follow-game-character" ${state.followGameCharacter !== false ? "checked" : ""}>Follow WoW</label><p>Switch to the character you’re playing as soon as BF recognizes them. When the live link is unavailable, BF follows new saved progress. Picking an alt pins that character until you resume following.</p><p>${esc(profile() ? snapshotLabel(profile()) : "Desktop · no saved character yet")}</p><p>${savedHelp}</p><details data-living-disclosure="connection-checks"><summary>Connection checks and tools</summary>${setupChecks()}<div class="actions"><button data-command="game-discover">Find my game</button><button data-command="game-connect">Choose game folder</button>${gameStatus.connected ? '<button data-command="game-install">Repair companion addon</button><button data-command="game-refresh">Refresh saved snapshot</button><button data-command="game-disconnect">Disconnect game</button>' : ""}</div><p>Refresh reads existing saved files. It does not request a save or interrupt your game.</p></details>${window.LiveLink ? LiveLink.markup() : ""}${window.AskInGame ? AskInGame.markup() : ""}${window.MomentsView ? MomentsView.settingsMarkup() : ""}${HelperPreferences.markup(esc, helperDraftCharacter(), root.querySelector('[data-helper-owner]'))}${window.CommunityView ? CommunityView.markup() : ""}</section>${window.PartnerAddons?.markup() || ""}${window.SettingsProfiles ? SettingsProfiles.markup() : ""}<section class="panel">${DesktopViewPresets.markup(profile()?.id ?? null, esc)}</section>`;
}
async function mutateGame(fn) {
  const generation = setupGeneration;
  const result = await mutateStateCall(fn);
  if (generation === setupGeneration) await applyGame(result);
}
async function applyGame(result) {
  if (!result) return;
  stateMutationEpoch++;
  if (result.state) state = result.state;
  gameStatus = result.gameStatus || result;
  acceptBrief(result);
  render();
}
const catalogKey = () =>
  `${connection}:${["ollama", "ollama-cloud"].includes(connection) ? "api" : authChoice}`;
function modelOptions(selected) {
  const models = modelCatalogs[catalogKey()]?.models || [];
  const entries =
    selected && !models.some((m) => m.id === selected)
      ? [{ id: selected, label: selected + " (saved selection)" }, ...models]
      : models;
  return entries
    .map(
      (m) =>
        `<option value="${esc(m.id)}" ${m.id === selected ? "selected" : ""}>${esc(m.label || m.id)}</option>`,
    )
    .join("");
}
function catalogStatus() {
  const result = modelCatalogs[catalogKey()];
  return modelsLoading
    ? "Reading the provider’s model catalog…"
    : result
      ? `${result.message || "Catalog read complete. Model access depends on your account."}${result.checkedAt ? " Checked " + new Date(result.checkedAt).toLocaleTimeString() : ""}`
      : "Save your access first, then refresh the model catalog. No model is chosen for you.";
}
async function fetchModels(refresh = false) {
  if (!api.listModels) return;
  const epoch = ++modelEpoch,
    key = catalogKey(),
    provider = connection;
  const endpoint =
    document.querySelector('[name="endpoint"]')?.value ||
    (state.provider.id === connection
      ? state.provider.endpoint
      : metadata.find((p) => p.id === connection)?.endpoint);
  modelsLoading = true;
  refreshModelWidgets();
  const status = document.querySelector("[data-model-status]");
  if (status) status.textContent = catalogStatus();
  try {
    const result = await api.listModels({
      provider,
      authMode: ["ollama", "ollama-cloud"].includes(provider)
        ? "api"
        : authChoice,
      endpoint,
      refresh,
    });
    if (epoch !== modelEpoch || key !== catalogKey()) return;
    modelCatalogs[key] = result;
  } catch (error) {
    if (epoch === modelEpoch)
      modelCatalogs[key] = {
        models: modelCatalogs[key]?.models || [],
        message: error.message,
      };
  } finally {
    if (epoch === modelEpoch) {
      modelsLoading = false;
      refreshModelWidgets();
      const picker = document.getElementById("model-picker");
      if (picker) {
        const selected = picker.value;
        const saved = modelCatalogs[catalogKey()]?.models || [];
        if (selected && !saved.some((m) => m.id === selected))
          modelCatalogs[catalogKey()].models = [
            ...saved,
            { id: selected, label: selected + " (saved selection)" },
          ];
        picker.innerHTML =
          '<option value="">Choose a model after connecting</option>' +
          modelOptions(selected);
        picker.value = selected;
      }
      const status = document.querySelector("[data-model-status]");
      if (status) status.textContent = catalogStatus();
    }
  }
}
function refreshModelWidgets() {
  document.querySelectorAll('[data-command="refresh-models"]').forEach(button=>{
    button.textContent=modelsLoading ? "Checking…" : "Refresh models";
    button.disabled=modelsLoading;
  });
}
function adventure() {
  const p = profile();
  const plan = guidanceProfileId === p?.id ? guidance : null;
  const brief = briefProfileId === p?.id ? adventureBrief : null;
  const quests = p?.quests || [], ready = quests.filter((q) => q.complete).length;
  const goals = p?.goals || [], done = goals.filter((g) => g.done).length;
  const facts = p ? [`Level ${esc(p.level)} ${esc(p.className || "adventurer")}`,
    quests.length ? `<strong>${ready}</strong> of ${quests.length} quest${quests.length === 1 ? "" : "s"} ready to hand in` : "No saved quests yet",
    goals.length ? `<strong>${done}</strong> of ${goals.length} goal${goals.length === 1 ? "" : "s"} done` : ""].filter(Boolean).join(" · ") : "";
  const hero = PageHero.render({ art: "adventure", eyebrow: "Adventure · Journal", title: p ? esc(p.name) : "Your journal", character: p,
    subtitle: p ? `${facts}. The next step is on Now.` : "Connect the game and log in once. The next step will be on Now." });
  if (!p) return `<div class="bf-page adventure-page">${hero}${LivingSetup.empty(gameStatus, esc)}${AdventureCoach.render()}${PlayerNavigation.disclosure("coach-quest-plan", "Quest plan & session details", Director.panel(null))}</div>`;
  const goalCard = `<section class="bf-card adventure-journal"><h2>Your goals <small>${done} / ${goals.length} complete</small></h2>${goals.length ? goals.map((g) => `<div class="goal"><label class="${g.done ? "done" : ""}"><input type="checkbox" data-goal="${esc(g.id)}" ${g.done ? "checked" : ""}><span>${esc(g.text)}</span></label><button data-remove-goal="${esc(g.id)}" aria-label="Delete goal: ${esc(g.text)}">×</button></div>`).join("") : `<p>Write down what you want from this character: a profession at 150, your first mount at 40, a dungeon with friends. Tick them off as you go.</p>`}<form id="goal-form" class="inline goal-form"><label>New goal<input name="goal" maxlength="1000" placeholder="e.g. Reach 150 in Tailoring" required></label><button type="submit" aria-label="Add goal">+ Add</button></form></section>`;
  return `<div class="bf-page adventure-page">${hero}${LivingSetup.coverage(gameStatus, esc)}<div class="bf-grid"><div class="bf-col">${AdventureCoach.render()}${CommandCenter.steps(plan, p.id, esc)}${PlayerNavigation.disclosure("coach-quest-plan", "Quest plan & session details", Director.panel(plan?.director || null))}</div><div class="bf-col">${goalCard}${CommandCenter.readiness(brief, esc)}</div></div>${situationCards()}${PlayerNavigation.disclosure("voice", "Voice · optional local reading", Voice.markup("plan"))}</div>`;
}
function characters() {
  const p = profile();
  return `<div class="bf-page bf-parchment characters-page">${PageHero.render({ art: "characters", eyebrow: "Characters · Journal", title: p ? esc(p.name) : "Your characters", character: p, subtitle: p ? `Level ${esc(p.level)} ${esc(p.className || "")} · ${esc(CommandCenter.age(p))}` : "Play a character with the addon on and log out: they appear here. Or add one by hand below.", aside: `<span class="ph-chip">${state.profiles.length} character${state.profiles.length === 1 ? "" : "s"}</span>` })}${CharacterGuidance.page()}${window.LegacyRoster?.markup(state) || ""}<div class="grid"><section class="panel"><div class="panel-header"><h3>${p ? "Character journal" : "Create a character"}</h3>${p ? '<button type="button" class="subtle" data-nav="badges" data-active-badge-case>View badge case</button>' : '<span class="tag">Stored locally</span>'}</div><form id="character-form">${characterFields(p)}<label class="full notes-label">Private notes<textarea name="notes" maxlength="20000" placeholder="Build ideas, profession plans, places to revisit…">${esc(p?.notes || "")}</textarea></label><div class="actions"><button type="submit" class="${p ? "subtle" : "primary"}">${p ? "Save character" : "Create character"}</button>${p ? '<button type="button" data-command="delete-character" class="danger">Delete character</button>' : ""}</div></form><p class="snapshot-hint"><span data-snapshot-age>${esc(snapshotLabel(p))}</span><br>${savedHelp}</p><p class="corner-note">Private notes and goals are never automatically included in AI requests.</p></section><aside class="panel"><div class="panel-header"><h3>Your roster</h3><button data-command="new-character" class="subtle">+ New</button></div><div class="character-list">${state.profiles.map((item) => `<button data-character="${esc(item.id)}" class="${item.id === p?.id ? "selected" : ""}"><span class="avatar class-sigil" data-class="${esc(item.className)}"><img src="${portrait(item.className)}" alt=""><span>${sigil(item.className)}</span></span><span>${esc(item.name)}<small>${esc(item.className)} · Level ${item.level} · ${esc(item.realm || "Realm not set")}</small><small>${item.source?.kind === "wow-addon" ? "Game snapshot · " + esc(CommandCenter.age(item)) : "Manual journal"}</small></span></button>`).join("") || '<div class="empty">No characters yet.</div>'}</div><div class="callout">Another character missing? Play them with the addon on and log out (or type /reload): they appear here.</div></aside></div></div>`;
}
function assistant() {
  const p = profile();
  const provider = metadata.find((item) => item.id === state.provider.id);
  const reportAt = messages.findLastIndex((reply, index) => reply.role === "assistant" && messages[index - 1]?.role === "user");
  return `${PageHero.render({ art: "companion", eyebrow: "Companion", title: "Ask about WoW Forever", subtitle: "Local Forever references answer travel, quest, item and trainer questions. Your selected AI can help with broader advice." })}<div class="grid companion-grid"><section class="panel companion-conversation"><p class="corner-note" data-conversation-notice role="status">${esc(conversationNotice)}</p><div class="chatlog" id="chatlog" role="log" aria-label="Conversation" aria-live="polite">${messages.length ? messages.map((m, index) => `<div class="message ${m.role}"><div class="companion-message-heading"><span class="eyebrow">${m.role === "user" ? (m.inGame ? "You · from the game" : "You") : m.kind === "travel" ? "Forever travel reference · local" : m.kind === "npc" ? "Forever NPC reference · local" : m.kind === "intent" ? "Forever game reference · local" : m.kind === "quick" ? "Companion · offline answer" : m.lookups?.length ? "Companion · AI with local reference lookups" : "Companion · AI suggestion"}</span>${m.role === "assistant" && m.characterContext ? `<small class="companion-character-context">${esc(CharacterFreshness.answer(m.characterContext))}</small>` : ""}</div>${window.PersonalCompanion?.card(m,index) || ""}<div class="message-text ${m.role === "assistant" ? "companion-reply" : ""}">${m.kind === "travel" && m.travel ? CompanionTravel.render(m.travel,index,m.text) : m.kind === "npc" ? CompanionReply.renderNpc(m.text,m.npc,body => PlayerNavigation.disclosure("npc-source-"+index,"Source & evidence",body)) : m.role === "assistant" ? CompanionReply.render(m.text) : esc(m.text)}</div>${m.detourKey && shareCharacter ? `<button type="button" class="subtle" data-reply-detour="${esc(m.detourKey)}">Preview stops on map</button>` : ""}${m.role === "assistant" && m.lookups?.length ? `<small class="lookup-trail" data-lookup-trail>Checked: ${m.lookups.map(esc).join(" · ")}</small>` : ""}</div>`).join("") : ""}</div>${reportAt >= 0 ? `<button type="button" class="subtle companion-report" data-reply-report="${reportAt}">Review and report last answer</button>` : ""}${!state.provider.model ? '<div class="ai-setup-hint"><span>Try NPC lookup, travel or dungeon preparation offline. Connect AI for broader advice.</span><button type="button" data-nav="connections">Configure AI connection</button></div>' : ""}<p class="companion-cost" data-companion-cost>Local NPC locations and travel stay offline. AI provider · ${esc(provider?.name || state.provider.id)} · ${state.provider.id === "ollama" ? "Your local Ollama service" : state.provider.authMode === "subscription" ? "Your subscription and its plan limits" : "Cloud API · charges may apply"}. Nothing is sent until you ask.</p><form id="chat-form" class="chat-form"><label>Your question<textarea name="prompt" maxlength="12000" required placeholder="Help me prepare for my next adventure…" ${sending ? "disabled" : ""}></textarea></label><label class="check-label"><input type="checkbox" id="share-profile" ${shareCharacter ? "checked" : ""} ${sending ? "disabled" : ""}>Use my active character</label>${QuestGuide.contextMarkup()}<small>Sharing applies to all characters and in-game questions until switched off. Learned patterns stay local.</small><small data-memory-selection-summary>${Memory.summary()}</small><div class="button-row"><button class="primary" type="submit" ${sending ? "disabled" : ""}>${sending ? "Thinking…" : "Send question"}</button>${sending ? '<button type="button" data-command="stop-response">Stop response</button>' : ""}<button type="button" data-command="clear-chat">Clear conversation</button></div><div class="suggestions"><button type="button" data-prompt="What should I do next?">What should I do next?</button><button type="button" data-prompt="What is the fastest way from Orgrimmar to Thunder Bluff?">Plan a trip · local reference</button><button type="button" data-prompt="Dungeon prep for The Deadmines?">Dungeon preparation · offline</button><button type="button" data-prompt="Help me plan a relaxed 45-minute game session around a goal I will describe next.">Plan a short session</button></div>${PlayerNavigation.disclosure("voice", "Voice · optional dictation and reading", Voice.markup())}</form>${questionRecovery ? `<div class="callout" data-question-recovery role="status"><p>${esc(questionRecovery.message)}</p><button type="button" data-command="edit-question">Edit question</button></div>` : ""}${PlayerNavigation.disclosure("memory", Memory.summary(), Memory.markup())}</section><aside class="panel companion-intel">${window.PersonalCompanion?.panel(p) || ""}${window.FreeAI ? FreeAI.card(state.provider.id) : ""}<img class="hero-medallion" src="${portrait(p?.className)}" alt=""><h2>${esc(p?.name || "Choose your character")}</h2><p>${p ? `Level ${p.level} ${esc(p.className)} · ${esc(p.race || "Race not yet received")} · ${esc(p.faction || "Faction not yet received")}` : "Your character snapshot will bring this page to life."}</p><p data-companion-character-location></p><div class="callout brass">${esc(snapshotLabel(p))}<br>${esc(briefProfileId === p?.id ? adventureBrief?.freshness?.message : "Desktop saved data arrives after the game saves on logout.")}</div><section class="companion-quest-preview" data-companion-quest-preview></section><div data-companion-watches></div><div data-living-guide hidden></div><div data-adventure-outlook></div><h3>Experience</h3><p>${esc(briefProfileId === p?.id ? adventureBrief?.progress?.message : "Experience data unavailable.")}</p>${briefProfileId === p?.id && adventureBrief?.progress?.percent != null ? `<p>${adventureBrief.progress.percent}% of this level</p>` : ""}${p?.source?.kind !== "wow-addon" || !p?.race || !p?.faction ? '<div class="callout"><p>Connect your game to receive your character’s race, faction, quests and progress. Missing details are never guessed.</p><button data-command="setup-open">Set up my companion</button></div>' : ""}<hr class="rule"><p class="corner-note">${esc(provider?.name || "Choose a provider")} · ${esc(state.provider.model || "No model selected")}<br>${state.provider.id === "ollama" ? "Uses your local Ollama service." : state.provider.authMode === "subscription" ? "Uses your subscription and its plan limits." : "Cloud API questions may cost money."} Nothing is sent until you press Send; private notes and goals stay here.</p><button data-nav="connections">Configure provider</button></aside></div>`;
}
const providerNotes = {
  ollama:
    "Install Ollama and download a model first. Use the exact installed model name. A local model stays on your machine; cloud-backed models may still contact their own service.",
  openai:
    "A ChatGPT subscription is not an API key. Choose subscription sign-in to use eligible ChatGPT plan access, or choose API key for separate API billing.",
  anthropic:
    "Use your Claude plan through the official installed Claude tool, or choose an Anthropic API key for API billing. Never paste website cookies or session tokens.",
  "ollama-cloud":
    "Use an Ollama Cloud API key. Cloud requests leave this computer and follow your Ollama account limits; local Ollama is a separate connection.",
  xai: "Grok subscription access uses the official provider sign-in route when available. API key access is a separate billing mode. Never paste browser cookies or session tokens.",
};
function providerTitle(id) {
  return (
    {
      ollama: "Ollama",
      "ollama-cloud": "Ollama Cloud",
      openai: "ChatGPT / OpenAI",
      anthropic: "Claude / Anthropic",
      xai: "Grok / xAI",
    }[id] || id
  );
}
function connections() {
  const selected = metadata.find((item) => item.id === connection);
  const saved = state.provider.id === connection;
  const subscription = subscriptions[connection] || {};
  const isSubscription =
    !["ollama", "ollama-cloud"].includes(connection) &&
    authChoice === "subscription";
  const subscriptionNames = {
    openai: "Continue with ChatGPT",
    anthropic: "Sign in with Claude",
    xai: "Sign in with Grok",
  };
  return `${PageHero.render({ art: "settings", compact: true, eyebrow: "Settings · AI connection", title: "Choose an AI for the companion", subtitle: "A free local model, your subscription, or your own API key. Nothing switches to paid API billing by itself." })}
    <div class="providers">${metadata.map((item) => `<button aria-label="${esc(item.name)}" data-provider="${item.id}" class="provider ${connection === item.id ? "selected" : ""}"><strong>${esc(item.id === "openai" ? "ChatGPT / OpenAI" : item.id === "anthropic" ? "Claude / Anthropic" : item.id === "xai" ? "Grok / xAI" : item.name)}</strong><small>${item.id === "ollama" ? "LOCAL MODEL OPTION" : item.id === "ollama-cloud" ? "CLOUD API" : item.id === "xai" ? "API · SUBSCRIPTION PENDING" : "SUBSCRIPTION OR API"}</small></button>`).join("")}</div>
    <div class="grid"><section class="panel"><div class="panel-header"><h3>${esc(providerTitle(connection))} connection</h3><span class="tag">${saved ? "Selected provider" : "Not selected"}</span></div>
    <div class="callout brass">${esc(providerNotes[connection])}</div>
    <form id="provider-form"><div class="form-grid provider-fields">
    ${!["ollama", "ollama-cloud"].includes(connection) ? `<label class="full">Access method<select id="access-method" name="authMode"><option value="subscription" ${isSubscription ? "selected" : ""}>Subscription sign-in (OAuth)</option><option value="api" ${!isSubscription ? "selected" : ""}>API key (API billing)</option></select></label>` : ""}
    <label class="full">Available models<select name="model" id="model-picker"><option value="">Choose a model after connecting</option>${modelOptions(saved ? state.provider.model : "")}</select></label>
    <div class="full model-status"><span data-model-status>${esc(catalogStatus())}</span><button type="button" data-command="refresh-models">${modelsLoading ? "Checking…" : "Refresh models"}</button></div>
    <details class="full"><summary>Advanced: enter a model ID manually</summary><label>Manual model ID<input name="manualModel" maxlength="200" placeholder="Only if your model is missing from the list" autocomplete="off"></label></details>
    ${connection === "ollama" ? `<label class="full">Ollama address<input name="endpoint" value="${esc(saved ? state.provider.endpoint : selected?.endpoint)}" required></label>` : !isSubscription ? `<label class="full">API key<input name="apiKey" type="password" maxlength="2000" placeholder="${keys[connection] ? "Key saved securely — leave blank to keep it" : "Paste your own API key"}" autocomplete="off" spellcheck="false"></label>` : ""}</div>
    ${isSubscription ? `<div class="callout subscription-box"><strong>${subscription.connected ? "Signed in" : "Not signed in"}</strong><p>${esc(subscription.message || "Sign-in availability is being checked.")}</p>${subscription.account ? `<p>${esc(subscription.account)}</p>` : ""}<div class="actions"><button type="button" class="primary" data-command="subscription-login" ${authPending || !subscription.supported ? "disabled" : ""}>${authPending ? "Waiting for browser sign-in…" : subscriptionNames[connection]}</button>${subscription.connected ? '<button type="button" data-command="subscription-logout">Sign out</button>' : ""}<button type="button" data-command="refresh-subscriptions">Refresh status</button></div></div>` : ""}
    <p class="corner-note">${connection === "ollama" ? "Loopback addresses only: localhost, 127.0.0.1, or [::1]. Default port: 11434." : isSubscription ? "Your provider controls plan eligibility, model access and usage limits. Credentials are excluded from backups. Sign-in and inference require internet." : `Endpoint: ${esc(selected?.endpoint)}<br>Key stored: ${keys[connection] ? "Yes" : "No"}. Keys are encrypted by your operating system and excluded from backups.`}</p>
    <p class="corner-note">Changes save automatically. Model choices save immediately; text saves when you leave the field.</p><div class="actions"><button class="subtle" type="submit">Retry saving</button><button type="button" data-link="${connection}">Open ${connection === "ollama" ? "Ollama website" : "provider website"} ↗</button>${keys[connection] && !isSubscription ? '<button type="button" class="danger" data-command="delete-key">Remove saved key</button>' : ""}</div></form></section>
    <aside class="panel"><h3>One app. Your own access.</h3><div class="steps"><div class="step"><b>1</b><div><p>Choose how you connect</p><small>Subscription sign-in, your own API key, or a local model.</small></div></div><div class="step"><b>2</b><div><p>Sign in with the provider</p><small>Use the official browser flow or official installed tool. Your password never goes into this app.</small></div></div><div class="step"><b>3</b><div><p>Choose a model, then ask</p><small>Changes save automatically. No AI question is sent until you ask.</small></div></div></div><div class="callout">Each friend signs in independently. We never bundle Frank’s credentials or share someone else’s subscription.</div><p class="corner-note">Subscription usage and API billing are separate modes. No automatic paid fallback.</p></aside></div>`;
}

function guide() {
  return `${PageHero.render({ art: "field-guide", eyebrow: "Help · Field guide", title: "How to play with Backstage Forever", subtitle: "Start here, look up a word, or find how to do one thing.", aside: (window.I18n ? I18n.control() + " " : "") + '<button type="button" class="subtle" data-ob-replay>Replay the welcome tour</button>' })}
  <div class="guide-grid bf-parchment">
    <section class="panel guide-start"><div class="actions"><button type="button" class="primary" data-nav="how-to">Open How-To</button></div><div class="eyebrow">New to WoW? · Start here</div><h3>Four steps and you're playing with a guide.</h3><ol class="guide-steps"><li><strong>Connect the game.</strong> Settings → Game connection finds your WoW Forever folder and installs the addon.</li><li><strong>Log in and type <code>/reload</code>.</strong> Do this once per new character so the app can read it.</li><li><strong>Open Now.</strong> It tells you the next thing to do and follows you while you play.</li><li><strong>Ask the game for directions.</strong> In chat type <code>/bf next</code> for an arrow to your next quest, <code>/bf train</code> for your class trainer, <code>/bf find flight master</code> to find anyone, and <code>/bf help</code> for the rest. Every command is explained under Help → Commands.</li></ol><p>The addon also warns you about dangerous enemies, points you back to your body when you die, celebrates level-ups and adds a <strong>Sell junk</strong> button at vendors.</p></section>
    <section class="panel guide-glossary"><div class="eyebrow">Words you'll see</div><h3>A pocket glossary.</h3><dl>
      <dt>Quest giver <span class="gls-ico">!</span></dt><dd>A yellow ! over someone's head means they have a quest for you.</dd>
      <dt>Hand in <span class="gls-ico">?</span></dt><dd>A yellow ? means a finished quest goes back to them for your reward. Also called "turn in".</dd>
      <dt>Rested</dt><dd>Bonus experience you build while logged out in an inn or city. Kills give double XP until it runs out (the blue part of your XP bar).</dd>
      <dt>Hearthstone</dt><dd>A stone in your bags that teleports you to the inn you chose as home, once an hour. Change it by talking to an innkeeper.</dd>
      <dt>Trainer</dt><dd>Teaches your class new spells and abilities, usually every two levels. It costs a little money.</dd>
      <dt>Flight master</dt><dd>Flies you between places you've already visited. Talk to every flight master you pass so you can fly back later.</dd>
      <dt>Enemy level colours</dt><dd>Grey: no XP. Green: easy. Yellow: fair. Orange: hard. Red or a skull: avoid.</dd>
      <dt>Elite</dt><dd>A dragon border on their portrait. Several times stronger than normal enemies; bring a group.</dd>
      <dt>Pull and aggro</dt><dd>Attacking draws an enemy to you (a pull). Getting too close also does, and nearby friends of theirs may join.</dd>
      <dt>Corpse run</dt><dd>When you die, release your spirit and run back to your body as a ghost to come back to life.</dd>
      <dt>Durability and repair</dt><dd>Gear wears out when you die or fight. Repair it at blacksmiths and many vendors.</dd>
      <dt>Vendor trash</dt><dd>Grey items. They're only for selling to any vendor for money.</dd>
      <dt>Dungeon</dt><dd>A private area for a group of five with tougher enemies and better rewards.</dd>
    </dl></section>
    <section class="panel"><div class="eyebrow">01 · Find your next quest</div><h3>Where do I go now?</h3><p><strong>Now</strong> lists what to do next: hand-ins first, then training, then the quest you're on. Every step has <strong>Show on map</strong>. In game, <code>/bf next</code> puts an arrow on it.</p><p><strong>Quests</strong> searches every quest by name or number and shows who gives it, where its objectives are, the rewards and a plain how-to. Rest the mouse on any quest name anywhere in the app for a quick card.</p><p data-guide-new="travel">Adventure → Travel compares walking, flying, boats and zeppelins and your Hearthstone to any place, fastest first. Adventure → Zones lists every zone for your level.</p><div class="actions"><button data-nav="now">Open Now</button><button data-nav="quest-guide">Open Quests</button><button data-nav="travel">Open Travel</button></div></section>
    <section class="panel"><div class="eyebrow">02 · Plan your character</div><h3>Notes, talents and goals.</h3><p><strong>Characters</strong> keeps private notes for each character and shows gear and class training from your last save. <strong>Talents</strong> suggests a talent path for leveling; <strong>Journey</strong> shows how fast each level went, and <strong>Badges</strong> keeps every badge you have earned, with the date, for each character.</p><p>Write goals on <strong>Adventure</strong> and tick them off. <strong>Plans</strong> holds longer checklists you can assign to characters.</p><p data-guide-new="talents">Characters → Talents also has a planner for a build of your own and lists what your trainer teaches next, with prices. Characters → Journey tells your story so far, shows a timeline and lets you race friends to each level.</p><div class="actions"><button data-nav="characters">Open Characters</button><button data-nav="talents">Open Talents</button><button data-nav="journey">Open Journey</button><button data-nav="company">Open Plans</button></div></section>
    <section class="panel"><div class="eyebrow">03 · Level a profession</div><h3>What do I craft next?</h3><p>Open your profession window once in game, then <strong>Professions</strong> shows the next recipe worth making (orange and yellow recipes give skill), how many crafts to the next rank and a shopping list with who sells each material.</p><p>Herbs and ore are on the <strong>World Map</strong> layers. Other characters' bags are never counted for you.</p><p data-guide-new="recipes">The same page has a recipe book for each profession, a worked-out path to the next skill rank, who among your characters can craft an item, and what you can cook from your bags.</p><div class="actions"><button data-nav="preparation">Open Professions</button><button data-nav="world-map">Open World Map</button></div></section>
    <section class="panel"><div class="eyebrow">04 · Group up for a dungeon</div><h3>Ready for a dungeon?</h3><p><strong>Dungeons</strong> lists the dungeons around your level with their bosses and loot. <strong>Party</strong> builds a five-check role list (roles, bag space, consumables, repairs, meeting point) and can save a portable party-plan file you send to friends yourself; importing one shows it first and adds only unchecked steps.</p><p data-guide-new="runs">The Dungeons page also opens your run history, with times, deaths and loot, and the keys and attunement chains with the step you are on.</p><div class="actions"><button data-nav="dungeons">Open Dungeons</button><button data-nav="run-history">Run history</button><button data-nav="attunements">Keys & attunements</button><button data-nav="party">Open Party</button></div></section>
    <section class="panel"><div class="eyebrow">05 · Ask the companion</div><h3>Questions in plain words.</h3><p><strong>Companion</strong> answers "where is…" and "how do I get to…" from the bundled reference, offline and without AI. Other questions need an AI connection: Settings → AI connection lets you pick a free local model or your own account.</p><p data-guide-talents><strong>Talents.</strong> The companion knows your class's WoW Forever talents, read from your own game: ask “what does Improved Renew do?”, “what talents should I take at level 20?” or “how many talent points at level 30?”. It answers these even without AI, uses your active character's class (or the class you name) and never borrows talents from other versions of WoW.</p><p>Nothing is sent until you press <strong>Send question</strong>. Chat is session-only; saved memory is off by default for each question and you choose what to share. Dictation creates text only (no audio files).</p><p data-guide-ask-in-game><strong>Ask from inside the game.</strong> Click the owl button on the edge of your minimap (or type <code>/bf ask</code>): the companion panel opens over the top-right of your game with the cursor in its question box. Type, press Enter, and the answer appears right under your question; ask a follow-up in the same box. Esc closes it and gives the keyboard back to WoW, so you never alt-tab. In combat the question waits until the fight is over. Drag the button around the minimap to move it; <code>/bf ask hide</code> hides it. The panel can be switched off in Settings → Game connection. The last five answers per character are kept on this computer, so they are still there after the app restarts; deleting the character or all local data removes them.</p><p data-guide-live-link><strong>How the app follows you.</strong> The addon draws a thin dark line, one pixel tall, along the top edge of the game; the app reads only that line from the game window, so it keeps working when another window covers WoW. When WoW is minimized nothing can be read: the app says live updates are paused, keeps showing where you were last and picks up again by itself when you bring the game back. If the app says it can't read the live line (remote desktop often changes its colours), type <code>/bf live safe</code> in WoW for a larger, sturdier strip in a corner.</p><div class="actions"><button data-nav="assistant">Open Companion</button><button data-nav="connections">AI connection</button></div></section>
    <section class="panel"><div class="eyebrow">06 · Keep your journal safe</div><h3>Backups, updates and starting over.</h3><p><strong>Export backup</strong> saves your characters, notes, goals and plans to a file; it leaves out credentials and saved memory. <strong>Import backup</strong> replaces them, clears saved memory and disconnects game observation until you reconnect.</p><p><strong>Community sharing</strong> is on by default: the herb, ore and chest spots you find and where you looted quest creatures are shared anonymously (rounded positions and game ids only, never names, realm, account or chat), and spots at least 3 players found appear on your World Map as Community finds. Turn it off any time in Settings → Game connection → Community; Forget my contributions deletes what you shared.</p><p data-guide-privacy><strong>What the app shares.</strong> <span>${esc(window.PrivacyWording?.SUMMARY)}</span> <span>The switches are under Settings → Privacy & sharing. To tell us about a problem and get an answer, open Help → Report a problem.</span></p><p>There's no reload needed for the native Compass: it follows quests, levels and zones as you play, and the desktop catches up when the game saves. Quest reference updates and app updates are separate from AI and send nothing from your journal.</p><div class="actions"><button data-command="export">Export backup</button><button data-command="import">Import backup</button><button data-nav="game">Game connection</button><button data-nav="updates">Updates</button></div><details><summary>Something not working?</summary><p>No characters? Open Game connection and use Find my game or Repair companion addon. AI errors: check the model and your access in Settings → AI connection (for Ollama, that it is running). A stuck update: Retry update or Open Releases in Updates.</p><p>If the journal can't start, the app offers Restore and restart from the newest good copy and keeps the damaged original until you clear it.</p></details><details><summary>Delete everything</summary><p>Delete all local data clears characters, plans, memory, preferences, keys and app sign-ins after you confirm. It does not delete backups you exported or anything stored by your AI provider.</p></details><button class="danger" data-command="reset">Delete all local data</button></section>
    <section class="panel"><div class="eyebrow">07 · Your ledger</div><h3>Where did that item go?</h3><p><strong>Ledger</strong> shows the bags, bank and mail of every character in one searchable list, their gold, reputations with every faction (Alliance and Horde alike) and profession cooldowns such as transmutes. Open your bank and mailbox once in game so the addon can see them; it keeps what it saw last, with the time. With <code>/bf prices</code> on, the addon remembers the lowest buyout on Auction House pages you open yourself. It never searches, bids or buys, and your ledger stays on this computer: it is not part of community sharing.</p><p data-guide-new="ledger">The Ledger also works out craft profit from the prices you saw, plans the way to a reputation standing, and lists the mounts, pets and recipes you hold. Plans → Calendar shows every cooldown and mail expiry.</p><div class="actions"><button data-nav="ledger">Open Ledger</button><button data-nav="ledger-reputation">Reputation</button><button data-nav="calendar">Open Calendar</button></div></section>
    <section class="panel"><div class="eyebrow">08 · Your character sheet</div><h3>Gear, stats and gear sets.</h3><p><strong>Characters → Sheet</strong> shows what your character wears slot by slot, in quality colours, with the average item level, empty slots, pieces that are falling behind your level and upgrades already in your bags or bank. The addon also reads your base stats, armor, attack power and resistances whenever it saves.</p><p>In game, <code>/bf set save dungeon</code> remembers what you wear; <code>/bf set wear dungeon</code> puts it back on from your bags, only when you type it and never in combat. The Sheet page lists every set and where each missing piece is: bank, mail or another character. On <strong>Ledger → Gold & prices</strong> you can set a gold goal, for example for riding and your first mount; the app counts gold on every character and estimates the days left from your recent pace.</p><p data-guide-new="gear-plan">Gear plan, on the same page, lets you weigh the stats you care about and shows up to three upgrades for each slot, with where each one comes from.</p><div class="actions"><button data-nav="sheet">Open Sheet</button><button data-nav="ledger-gold">Gold & prices</button></div></section>
    <section class="panel" data-guide-live><div class="eyebrow">09 · Guild &amp; Party, live</div><h3>Events, your group and a party board.</h3><p><strong>Plans → Guild</strong> connects your guild: a leader sets it up in three steps, members join with one click, and events and sign-ups then show live in the app and in your guild's Discord.</p><p><strong>Plans → Party</strong> has a group planner with tank, healer and damage slots, the people you have run with, and a party board for your realm. A small window can stay on top of the game with all three.</p><p>It is optional and shares nothing until you join. The guide has numbered steps for each part.</p><div class="actions"><button data-nav="guild-guide">Open the Guild &amp; Party guide</button><button data-nav="guild">Plans → Guild</button></div></section>
    ${Recovery.markup()}
    <section class="panel"><h3>Local plan pack</h3><p>Review a Deadmines preparation checklist before importing it on this computer.</p><button type="button" data-open-local-plan-pack>Open local plan pack</button></section>
    ${Support.markup()}
  </div><p class="corner-note">Backstage Forever v${esc(version)} · Backstage Coding · Designed by Frank Arena and Jason Babiuch · <button type="button" class="rail-link" data-link="website">backstagecoding.com ↗</button><br>World of Warcraft is a trademark of Blizzard Entertainment. This independent project is not endorsed by Blizzard.</p>`;
}

const onMac = () => typeof navigator !== "undefined" && /Mac/.test(navigator.userAgent || "");
// Linux (AppImage): saved-only, and the app does not update itself there.
const onLinux = () => typeof navigator !== "undefined" && /Linux/.test(navigator.userAgent || "") && !/Android/.test(navigator.userAgent || "");
function updateSummary() {
  if (updateInstallTarget) return "Watch the Windows installer for progress. Backstage Forever will reopen when it finishes.";
  // Mac (1.0.1): the app checks the signed release feed and says when a new version is out; the player downloads it.
  if (updateInfo.phase === "available")
    return "Version " + updateInfo.availableVersion + " is out. Choose Download for Mac, unzip it and replace Backstage Forever in Applications. Your journal stays.";
  if (updateInfo.phase === "ready" && updateInfo.message)
    return updateInfo.message + (updateInfo.readyVersion ? " Version " + updateInfo.readyVersion + " is still verified and ready to install." : " A verified update is still ready to install.");
  if (updateInfo.phase === "ready")
    return updateInfo.automatic && updateInfo.installOnQuit
      ? "Your next version is ready. It installs when you close the app, or you can restart now."
      : "Your next version is ready. Choose Restart and update when you’re ready to install.";
  if (updateInfo.phase === "downloading")
    return updateInfo.retryAttempt > 1
      ? "Retrying the authenticated download (attempt " + updateInfo.retryAttempt + " of 3)…"
      : "Downloading an authenticated update in the background…";
  if (updateInfo.phase === "checking") return "Checking for a newer release…";
  if (updateInfo.phase === "current") return "You’re up to date.";
  if (updateInfo.phase === "error")
    return (
      updateInfo.message ||
      "Could not check for updates. Your current app is unaffected."
    );
  if (!updateInfo.automatic) return "Automatic update checks are off.";
  if (updateInfo.phase === "unsupported")
    return onMac() ? "Checks start in the Backstage Forever app from Applications. Source builds never check." : onLinux() ? "The Linux build does not update itself. Download the new AppImage from the releases page; your journal stays." : "Automatic checks start in the installed Windows app. Source builds never install updates.";
  return onMac() ? "Your companion checks for a new version while it is open and tells you here when one is out." : "Your companion checks for updates while it is open.";
}
let dismissedUpdateVersion = null;
let updateInstallTarget = null;
function updateOffer() {
  const phase = updateInfo.phase;
  const target = phase === "ready" ? updateInfo.readyVersion : phase === "available" ? updateInfo.availableVersion : null;
  if (!target) return null;
  const highlights = updateInfo.releaseHighlights;
  return { target, phase, items: highlights?.version === target && Array.isArray(highlights.items) ? highlights.items : [] };
}
function updateHighlightsMarkup(offer) {
  return offer.items.length
    ? `<ul>${offer.items.map((item) => `<li>${esc(item)}</li>`).join("")}</ul>`
    : "<p>Open Releases to read the release notes.</p>";
}
function paintUpdateOffer() {
  const offer = updateOffer();
  const details = document.querySelector("[data-update-highlights]");
  const banner = document.querySelector("[data-update-offer]");
  const markup = offer && updateHighlightsMarkup(offer);
  const replace = (node, html) => {
    if (node && node.dataset.updateMarkup !== html) {
      node.dataset.updateMarkup = html;
      node.innerHTML = html;
    }
  };
  replace(details, offer ? `<h4>What’s new in ${esc(offer.target)}</h4>${markup}` : "");
  if (!banner) return;
  if (updateInstallTarget) {
    banner.hidden = false;
    replace(banner, `<div role="status"><h2>Opening Windows installer…</h2>
      <p>Backstage Forever ${esc(updateInstallTarget)}</p><p>${esc(updateSummary())}</p></div>`);
    return;
  }
  banner.hidden = !offer || dismissedUpdateVersion === offer.target ||
    window.LiveLink?.status()?.frame?.combat === true || Boolean(document.querySelector("dialog[open]"));
  if (banner.hidden) return;
  replace(banner, `<div role="status"><h2>Backstage Forever ${esc(offer.target)} is ready${offer.phase === "ready" ? " to install" : " to download"}</h2>
    <strong>What’s new</strong>${markup}</div>
    <div class="actions">${offer.phase === "ready" ? '<button type="button" class="primary" data-command="install-update">Restart and update</button>' : '<button type="button" class="primary" data-link="releases">Download for Mac ↗</button>'}
    <button type="button" data-command="dismiss-update">Later</button>${offer.phase === "ready" ? '<button type="button" data-link="releases">Release notes ↗</button>' : ""}</div>`);
  const restart = banner.querySelector('[data-command="install-update"]');
  if (restart) {
    restart.disabled = updateSaving;
    restart.dataset.updateTarget = offer.target;
  }
}
function refreshUpdateWidgets() {
  document.querySelectorAll("[data-update-pref]").forEach((node) => {
    node.disabled = updateSaving || Boolean(updateInstallTarget);
    node.checked = Boolean(
      (updatePendingPrefs || updateInfo)[node.dataset.updatePref],
    );
  });
  document
    .querySelectorAll("[data-update-label]")
    .forEach(
      (node) =>
        (node.textContent =
          updateInstallTarget ? "Opening installer…" : updateInfo.phase === "ready"
            ? "Update ready"
            : updateInfo.phase === "available"
              ? "Version " + updateInfo.availableVersion + " is out"
            : updateInfo.phase === "unsupported"
              ? "Updates: manual"
            : updateInfo.phase === "downloading"
              ? "Downloading update"
              : updateInfo.automatic
                ? "Updates enabled"
                : "Updates paused"),
    );
  const summary = document.querySelector("[data-update-summary]");
  if (summary) summary.textContent = updateSummary();
  const progress = document.querySelector("[data-update-progress]");
  if (progress) {
    progress.value = Number(updateInfo.progress) || 0;
    progress.hidden = updateInfo.phase !== "downloading";
  }
  const available = document.querySelector("[data-update-version]");
  if (available)
    available.textContent = updateInfo.readyVersion && updateInfo.availableVersion !== updateInfo.readyVersion
      ? "Available: " + updateInfo.availableVersion + " · Ready: " + updateInfo.readyVersion
      : updateInfo.availableVersion
      ? "Available: " + updateInfo.availableVersion
      : "Installed: " + version;
  paintUpdateOffer();
  document.querySelectorAll('[data-command="install-update"]').forEach((restart) => {
    restart.disabled = updateSaving || Boolean(updateInstallTarget) || updateInfo.phase !== "ready";
    restart.dataset.updateTarget = restart.disabled ? "" : updateInfo.readyVersion;
  });
  const check = document.querySelector('[data-command="check-updates"]');
  if (check) {
    check.textContent = updateInfo.message && !["checking", "downloading"].includes(updateInfo.phase) ? "Retry update" : "Check for updates";
    check.disabled =
      updateSaving || Boolean(updateInstallTarget) || ["checking", "downloading"].includes(updateInfo.phase);
  }
}
function updatesPage() {
  if (onMac()) return macUpdatesPage();
  return `${PageHero.render({ art: "settings", compact: true, eyebrow: "Settings · Updates", title: "Keep the app up to date", subtitle: `Installed: version ${esc(version)}. Updates download in the background and install when you close the app.` })}
  <div class="grid"><section class="panel update-panel"><div class="panel-header"><h3>Backstage Forever updates</h3><span class="tag" data-update-version>Installed: ${esc(version)}</span></div><div class="update-highlights" data-update-highlights></div><p class="update-summary" data-update-summary>${esc(updateSummary())}</p><progress data-update-progress max="100" value="${Number(updateInfo.progress) || 0}" ${updateInfo.phase === "downloading" ? "" : "hidden"} aria-label="Update download progress"></progress>
  <div class="update-options"><label class="check-label"><input type="checkbox" data-update-pref="automatic" ${updateInfo.automatic ? "checked" : ""}>Automatically check and download updates</label><p>Check after startup and every six hours while the app is open. Downloads come from this project’s GitHub Releases.</p><label class="check-label"><input type="checkbox" data-update-pref="installOnQuit" ${updateInfo.installOnQuit ? "checked" : ""}>Install downloaded updates when I close the app</label><p>No forced restart during your game. You can also restart here when you’re ready.</p></div>
  <div class="actions">${FieldDispatchDesktop.button()}<button class="primary" data-command="check-updates">Check for updates</button><button data-command="install-update" ${updateInfo.phase === "ready" ? "" : "disabled"}>Restart and update</button><button data-link="releases">Open Releases ↗</button></div><p class="corner-note">Last checked: ${updateInfo.lastChecked ? esc(new Date(updateInfo.lastChecked).toLocaleString()) : "Not checked in this session"}</p></section>
  <aside class="panel"><h3>A trusted path forward.</h3><div class="steps"><div class="step"><b>1</b><div><p>Authenticate the release</p><small>Only releases signed by Backstage Forever’s update key are accepted.</small></div></div><div class="step"><b>2</b><div><p>Verify the download</p><small>The complete installer’s size and fingerprint must match before it can run.</small></div></div><div class="step"><b>3</b><div><p>Keep your journal</p><small>Profiles and provider settings remain in your Windows account’s app folder.</small></div></div></div><div class="callout brass">Older updater stuck? Open Releases and run the latest installer once. Older installed apps cannot receive these retry and recovery improvements until they are upgraded.</div><p class="corner-note">Application update signatures authenticate future downloads. Windows installers are signed by Frank Arena; Windows may still show a notice for a newly released download.</p></aside></div>`;
}
// Mac (1.0.1): checks only. Nothing downloads or installs by itself; the player replaces the app.
function macUpdatesPage() {
  return `${PageHero.render({ art: "settings", compact: true, eyebrow: "Settings · Updates", title: "Keep the app up to date", subtitle: `Installed: version ${esc(version)}. The app tells you when a new version is out.` })}
  <div class="grid"><section class="panel update-panel"><div class="panel-header"><h3>Backstage Forever updates</h3><span class="tag" data-update-version>Installed: ${esc(version)}</span></div><div class="update-highlights" data-update-highlights></div><p class="update-summary" data-update-summary>${esc(updateSummary())}</p>
  <div class="update-options"><label class="check-label"><input type="checkbox" data-update-pref="automatic" ${updateInfo.automatic ? "checked" : ""}>Check for new versions</label><p>After startup and every six hours while the app is open, from this project’s GitHub Releases. Only releases signed by Backstage Forever’s update key count.</p></div>
  <div class="actions">${FieldDispatchDesktop.button()}<button class="primary" data-command="check-updates">Check for updates</button><button data-link="releases">Download for Mac ↗</button></div><p class="corner-note">Last checked: ${updateInfo.lastChecked ? esc(new Date(updateInfo.lastChecked).toLocaleString()) : "Not checked in this session"}</p></section>
  <aside class="panel"><h3>Updating on a Mac.</h3><div class="steps"><div class="step"><b>1</b><div><p>Download</p><small>The macOS-arm64 zip for Apple silicon, or macOS-x64 for Intel.</small></div></div><div class="step"><b>2</b><div><p>Replace</p><small>Quit Backstage Forever, unzip, and drag the new app into Applications over the old one.</small></div></div><div class="step"><b>3</b><div><p>Keep your journal</p><small>Your characters and settings stay in your Mac account's app folder. The new app updates the addon; type /reload in WoW once.</small></div></div></div></aside></div>`;
}
let companionSignature = "", conversationOwner = "", conversationScope = null, companionReady = Promise.resolve();
let localConversationClears = 0;
let conversationNotice = "Follow-ups may include up to 6 recent exchanges. Select saved memories per question.";
function companionView() { return page === "assistant" && !setupOpen ? "ai" : "other"; }
function retireCompanion(notify = true, preserveMemory = false) {
  chatGeneration++;
  sending = false;
  chatStarting = false;
  currentQuestion = null;
  questionRecovery = null;
  Voice.invalidate();
  if (preserveMemory) Memory.retireDraft(); else Memory.invalidate();
  if (notify && state && api.companionContext) {
    companionReady = api.companionContext({profileId: state.activeProfileId ?? null, view: companionView()});
    companionReady.catch(() => {});
  }
}
function resetConversationView(preserveMemory = false, preserveRecovery = false) {
  QuestGuide.invalidateContext();
  const recovery = !sending && preserveRecovery ? questionRecovery : null;
  retireCompanion(false, preserveMemory);
  questionRecovery = recovery;
  messages = [];
  conversationScope = null;
  conversationNotice = "Recent messages accompany follow-ups. A fresh conversation starts when character, provider, sharing or selected memory changes. Saved memory remains separate and per question.";
}
function clearMainConversation(preserveMemory = false, preserveRecovery = false) {
  resetConversationView(preserveMemory, preserveRecovery);
  if (api.clearConversation) {
    localConversationClears++;
    companionReady = api.clearConversation().catch(error => { localConversationClears = Math.max(0, localConversationClears - 1); throw error; });
  } else companionReady = api.companionContext?.({profileId: state.activeProfileId ?? null, view: companionView()}) || Promise.resolve();
  companionReady.catch(() => {});
  render();
  return companionReady;
}
window.AskInGame?.onShareChange?.((enabled) => {
  if (shareCharacter === enabled) return;
  shareCharacter = enabled;
  if (!state) return;
  rememberDrafts();
  void clearMainConversation(true, true);
});
// Questions typed in game (0.38, A15) join this conversation as they are answered.
api.onInGameExchange?.((x) => {
  if (!state || typeof x?.question !== "string" || typeof x?.result?.text !== "string") return;
  if (x.result.conversation?.resetReason) messages = [];
  const nextScope = JSON.stringify([x.shareProfile === true, []]);
  if (conversationScope !== null && conversationScope !== nextScope) messages = [];
  conversationScope = nextScope;
  messages.push({ role: "user", text: x.question.slice(0, 1000), inGame: true });
  messages.push({ role: "assistant", text: x.result.text, kind: x.result.kind, travel: x.result.travel, npc: x.result.npc, characterContext: x.result.characterContext, lookups: Array.isArray(x.result.lookups) ? x.result.lookups.slice(0, 10).map(String) : undefined });
  if (page === "assistant" && !sending) { rememberDrafts(); render(); }
});
// "Open in app" on the answer panel: the Companion page, through the ordinary navigation.
// The Guild & Party panel opens Plans → Guild, Plans → Party and its guide the same way.
api.onOpenPage?.((target) => {
  if (!["now", "assistant", "guild", "party", "guild-guide", "how-to"].includes(target) || !state) return;
  if (target === "how-to" && (setupOpen || !state.onboarded || window.Onboarding?.isOpen())) {
    howToOverlay = true;
    render();
    return;
  }
  const existing = root.querySelector(`button[data-nav="${target}"]`);
  if (existing) { existing.click(); return; }
  const b = document.createElement("button");
  b.type = "button"; b.hidden = true; b.dataset.nav = target;
  root.append(b); b.click(); b.remove();
});
api.onConversationReset?.(reason => {
  if (reason === "clear" && localConversationClears) { localConversationClears--; return; }
  resetConversationView();
  if (state) render();
});
function syncCompanion() {
  if (!state) return;
  const selected = profile();
  const owner = JSON.stringify([state.activeProfileId ?? null, state.provider, selected?.source?.kind, selected?.source?.id]);
  if (conversationOwner && owner !== conversationOwner) resetConversationView();
  conversationOwner = owner;
  const signature = JSON.stringify([owner, companionView(), page, setupOpen]);
  if (signature === companionSignature) return;
  const previous = companionSignature;
  companionSignature = signature;
  retireCompanion(Boolean(previous) || companionView() === "ai");
}
window.DeskView?.init({ navigate: (next) => { page = next; render(); }, page: () => (state?.onboarded && !setupOpen ? page : "") });
window.LiveGuild?.init({ page: () => (state?.onboarded && !setupOpen ? page : ""), profileId: () => state?.activeProfileId ?? null,
  profile: id => state?.profiles.find(p => p.id === id) });
Support.init({ api, root, esc, active: () => Boolean(state?.onboarded) && !setupOpen && page === "guide" });
async function refreshRecoveryDetails() {
  const restoredState = state, mutation = stateMutationEpoch;
  const [briefResult, statusResult] = await Promise.allSettled([refreshBrief(), api.gameStatus()]);
  if (state !== restoredState || mutation !== stateMutationEpoch) return false;
  if (statusResult.status === "fulfilled") gameStatus = statusResult.value;
  render();
  return briefResult.status === "fulfilled" && statusResult.status === "fulfilled";
}
Recovery.init({ api, root, esc, active: () => Boolean(state?.onboarded) && !setupOpen && page === "guide",
  refreshDetails: refreshRecoveryDetails,
  restore: async input => {
    await autosaveQueue;
    const next = await mutateStateCall(() => api.restoreCheckpoint(input));
    if (next) {
      JourneyView.invalidate();
      window.FieldWatch?.remove();
      window.LivingAtlas?.remove();
      window.PersonalCompanion?.remove();
      window.LegacyRoster?.clear();
      window.ObjectiveView?.clearNotices();
      retireCompanion(false); Support.invalidate();
      Company.invalidate(true); Director.invalidate(); QuestGuide.invalidate(true);
      CharacterGuidance.invalidate(true); Preparation.invalidate(); Preparation.remove(); LedgerView.invalidate(); globalThis.TravelPlannerView?.invalidate(); DesktopViewPresets.remove(); Party.invalidate(); Party.remove();
      autosaveGeneration++; formDrafts.clear(); state = next; messages = [];
      gameStatus = { connected: false };
      connection = state.provider.id; authChoice = state.provider.authMode || "api";
      // Replacement has committed; optional display failures cannot undo it.
      const detailsAvailable = await refreshRecoveryDetails().catch(() => false);
      return { detailsUnavailable: !detailsAvailable };
    }
    return next;
  }
});
window.LegacyRoster?.init({ root, state: () => state, escape: esc });
window.PartnerAddons?.init({ root, api, active: () => page === "game", esc });
Voice.init({api, root, esc, render,
  active: () => Boolean(state?.onboarded) && !setupOpen && ["assistant", "adventure"].includes(page),
  profileId: () => state?.activeProfileId,
  busy: () => sending || chatStarting,
  ready: () => companionReady,
  answer: () => messages.findLast(m => m.role === "assistant")?.text,
  guideMap: answer => {
    if (characterSelectionPending() || answer.profileId !== state?.activeProfileId) return;
    const opened = answer.step ? WorldMapView.focusNextAction(answer.step, answer.profileId)
      : answer.where ? WorldMapView.focus({ ...answer.where, kind: "quest-turnin", questId: answer.questId, label: answer.where.name || answer.title }, { revealGoal: true })
        : answer.mapId && WorldMapView.focusZone(answer.mapId);
    if (opened) root.querySelector('[data-nav="world-map"]')?.click();
  },
  plan: () => guidanceProfileId === state?.activeProfileId ? guidance : null,
});
Memory.init({api, root, esc,
  active: () => Boolean(state?.onboarded) && !setupOpen && page === "assistant",
  profileId: () => state?.activeProfileId,
  character: () => profile(),
  selectionChanged: ids => {
    const nextScope = JSON.stringify([shareCharacter, [...ids].sort()]);
    if (conversationScope !== null && conversationScope !== nextScope) void clearMainConversation(true, true);
    void QuestGuide.updateContext(true);
  },
  cleanError: e => e.message.replace(/^Error invoking remote method '[^']+': Error: /, ""),
  mutate: (kind, input, valid) => {
    const generation = autosaveGeneration;
    const task = async () => {
      if (generation !== autosaveGeneration || !valid()) return null;
      const epoch = stateMutationEpoch;
      const result = await mutateStateCall(() => kind === "save" ? api.saveMemory(input) : kind === "delete" ? api.deleteMemory(input) : api.clearMemory(input.profileId));
      if (generation !== autosaveGeneration || !valid() || stateMutationEpoch !== epoch + 2) return null;
      chatGeneration++;
      sending = false;
      chatStarting = false;
      Voice.invalidate();
      state = result;
      render();
      return result;
    };
    const result = autosaveQueue.then(task, task);
    autosaveQueue = result.catch(() => {});
    return result;
  },
});
window.ObjectiveView?.init(() => state);
LedgerView.init(() => state?.activeProfileId, characterSelectionPending);
JourneyView.init(profile, characterSelectionPending);
globalThis.TravelPlannerView?.init?.({ profile, selectionPending: characterSelectionPending });
QuestGuide.init({ api, root, esc, portrait, selectedMemoryIds: () => Memory.selectedIds(), ready: () => companionReady, notify: toast, onStatus: value => { questStatusRequest++;knowledgeStatus = value; } });
const adventureDiscoveryEnabled = () => CommandCenter.discoveryEnabled(state?.activeProfileId);
AdventureCoach.init({api,root,esc,profile,discoveryEnabled:adventureDiscoveryEnabled,active:()=>page === "adventure" && !setupOpen && Boolean(state?.onboarded)});
Director.init({
  root, esc,
  active: () => page === "adventure" && !setupOpen && Boolean(state?.onboarded),
  profileId: () => state?.activeProfileId,
  options: () => CommandCenter.options(state?.activeProfileId),
  discoveryEnabled: adventureDiscoveryEnabled,
  model: () => guidanceProfileId === state?.activeProfileId ? guidance?.director : null,
  mutate: (id, options, valid) => {
    const generation = autosaveGeneration;
    const task = async () => {
      // Accepted queued writes finish after navigation; only replies depend on the view.
      if (generation !== autosaveGeneration) return null;
      const epoch = stateMutationEpoch;
      const result = await mutateStateCall(() => api.startDirectorSession(id, options));
      if (generation !== autosaveGeneration || !valid() || stateMutationEpoch !== epoch + 2) return null;
      state = result.state;
      return result;
    };
    const result = autosaveQueue.then(task, task);
    autosaveQueue = result.catch(() => {});
    return result;
  },
  open: result => {
    Director.invalidate();
    Company.showJourney(result.journeyId);
    page = "company";
    render();
    toast(result.created ? "Quest session saved. Tracking starts from this saved capture." : "Opened your existing quest session. No duplicate plan was created.");
  },
});
function runRehearsalCurrent(rehearsal) {
  return runRehearsal === rehearsal && page === "practice-lab" && state?.onboarded && !setupOpen &&
    !characterSelectionPending() && rehearsal.profileId === (profile()?.id ?? null) && rehearsal.generation === autosaveGeneration;
}
function openRunRehearsal(plan) {
  if (page !== "dungeons" || setupOpen || characterSelectionPending() || !plan?.instanceId) return;
  questNavigationRequest++;
  fieldbookTrip = null;
  page = "practice-lab";
  runRehearsal = { plan, profileId: profile()?.id ?? null, generation: autosaveGeneration };
  render();
}
function returnToRunAtlas(rehearsal) {
  if (!runRehearsalCurrent(rehearsal)) return;
  questNavigationRequest++;
  runRehearsal = null;
  page = "dungeons";
  DungeonAtlas.focusRehearsal(rehearsal.plan.instanceId);
  render();
}
function fieldbookTripCurrent(trip) {
  return fieldbookTrip === trip && page === trip.page && state.onboarded && !setupOpen && !characterSelectionPending() &&
    trip.generation === autosaveGeneration &&
    CommandsView.scopedPractice.resolve(trip.action, profile(), trip.action.instanceId, trip.action.drillId);
}
function openFieldbookPractice(instanceId, drillId, mode, modelOwner) {
  if (page !== "dungeons" || setupOpen || characterSelectionPending()) return;
  const action = CommandsView.scopedPractice.create(profile(), instanceId, drillId, mode);
  if (!action || modelOwner === undefined || !CommandsView.scopedPractice.resolve(action, modelOwner, instanceId, drillId)) return;
  questNavigationRequest++;
  page = "practice-lab";
  fieldbookTrip = { action, page, generation: autosaveGeneration };
  render();
}
function returnToFieldbook(trip, instanceId, drillId) {
  if (page !== "practice-lab" || !fieldbookTripCurrent(trip) ||
      !CommandsView.scopedPractice.resolve(trip.action, profile(), instanceId, drillId)) return;
  questNavigationRequest++;
  DungeonAtlas.awaitPracticeReturn();
  page = "dungeons";
  fieldbookTrip = { ...trip, page };
  render();
}
function restoreFieldbookPlan(modelOwner, hasPlan) {
  const trip = fieldbookTrip;
  if (trip?.page !== "dungeons") return null;
  const mode = fieldbookTripCurrent(trip);
  fieldbookTrip = null;
  return mode && hasPlan && modelOwner !== undefined &&
    CommandsView.scopedPractice.resolve(trip.action, modelOwner, trip.action.instanceId, trip.action.drillId) ? mode : null;
}
function ownsDungeonProgression(model) {
  const p = profile();
  return !characterSelectionPending() && p?.source?.kind === "wow-addon" &&
    p.id === model.owner?.profileId && p.source.id === model.owner?.sourceId &&
    p.source.updatedAt === model.savedAt && p.clientBuild === model.clientBuild;
}
function openAtlasQuestion(entity, sourceCurrent) {
  if (entity.kind !== "dungeon-prep" || entity.id !== "dm") return;
  const profileId = state.activeProfileId;
  const current = () => page === "dungeons" && !setupOpen && !characterSelectionPending() &&
    state.activeProfileId === profileId && sourceCurrent();
  if (current()) return openQuestionDraft("Dungeon prep for #dm", current, { keepExisting: true });
}
async function openQuestionDraft(question,valid=()=>true,{keepExisting=false}={}){
  const revision=questionRevision,generation=autosaveGeneration;
  await autosaveQueue;
  if(!valid()||revision!==questionRevision||generation!==autosaveGeneration||sending||chatStarting)return;
  retireCompanion();
  page="assistant";render();
  const field=root.querySelector('#chat-form [name="prompt"]');
  if(!field)return;
  if (keepExisting && field.value.trim()) {
    toast("Kept your unsent question. Clear it before opening another draft.");
  } else {
    field.value=question;questionRevision++;
    field.dispatchEvent(new Event("input",{bubbles:true}));
  }
  field.focus();
  field.setSelectionRange(field.value.length, field.value.length);
  QuestGuide.updateContext();
}
root.addEventListener("input", event => {
  const field = event.target;
  if (!field.matches?.('#chat-form [name="prompt"]')) return;
  questionRevision++;
  if (field.value === "") formDrafts.delete(field.form.dataset.draftKey);
});
CharacterGuidance.init({
  api, root, esc, portrait, openDraft: openQuestionDraft,
  active: () => page === "characters" && !setupOpen && Boolean(state?.onboarded),
  profileId: () => state?.activeProfileId ?? null,
  sourceSignature: () => { const p=profile(); return JSON.stringify(p ? [p.id,p.name,p.className,p.race,p.faction,p.level,p.realm,p.clientBuild,p.locale,p.source,p.readiness?.equipment] : null); },
  mutate: (choice, valid) => {
    const generation=autosaveGeneration;
    const task=async()=>{
      if(generation!==autosaveGeneration||!valid())return null;
      const epoch=stateMutationEpoch;
      const result=await mutateStateCall(()=>api.createCharacterChecklist(choice));
      if(generation!==autosaveGeneration||!valid()||stateMutationEpoch!==epoch+2)return null;
      state=result.state;return result;
    };
    const result=autosaveQueue.then(task,task);autosaveQueue=result.catch(()=>{});return result;
  },
  open: result => { CharacterGuidance.invalidate(); Company.showJourney(result.journeyId); page="company"; render(); toast("Character checklist saved. Every step is a manual check."); }
});
DesktopViewPresets.init({ root, esc, activeId: () => page === "game" && !setupOpen ? profile()?.id : null });
window.FieldWatch?.bindWorkshop(root, () => page === "preparation" && !setupOpen && !characterSelectionPending() ? profile()?.id : null);
Preparation.init({
  api, root, esc, portrait, notify:toast,
  openDraft: openQuestionDraft,
  openMap: point => {
    if (WorldMapView.focus(point, { revealGoal: true })) { page = "world-map"; render(); }
  },
  sourcesInitiallyOpen: id => DesktopViewPresets.defaults(id).preparationSources,
  character: () => profile(),
  characterPending: characterSelectionPending,
  active: () => page === "preparation" && !setupOpen && Boolean(state?.onboarded),
  profileId: () => state?.activeProfileId,
  sourceSignature: () => JSON.stringify(state?.profiles.map(p => [p.id,p.clientBuild,p.source,p.readiness,p.ledger?.bags?.seenAt,p.name,p.realm,p.className,p.faction])),
  epoch: () => stateMutationEpoch,
  mutate: (id, options, valid) => {
    const generation = autosaveGeneration;
    const task = async () => {
      if (generation !== autosaveGeneration) return null;
      const epoch = stateMutationEpoch;
      const result = await mutateStateCall(() => api.createPreparationJourney(id, options));
      // Accepted writes persist; only their presentation depends on the current view.
      if (generation !== autosaveGeneration || !valid() || stateMutationEpoch !== epoch + 2) return null;
      state = result.state;
      return result;
    };
    const result = autosaveQueue.then(task, task);
    autosaveQueue = result.catch(() => {});
    return result;
  },
  open: result => {
    Preparation.invalidate();
    Company.showJourney(result.journeyId);
    page = "company";
    render();
    toast("Shopping checklist saved. Check off each step manually in Company.");
  },
});
const socialHost = { character:profile,
  root, esc, notify:toast, profileId:()=>state?.activeProfileId,
  owner:()=>!state?.onboarded || characterSelectionPending() || !profile()?.id ? null :
    JSON.stringify([autosaveGeneration,profile().id,profile().source?.id,profile().realm,profile().faction])
};
TeamUp.init(socialHost);
SocialProgress.init(socialHost);
Party.init({
  api, root, esc, portrait, notify: toast,
  character: () => profile(), profileId: () => state?.activeProfileId,
  active: () => page === "party" && !setupOpen && Boolean(state?.onboarded),
  sourceSignature: () => JSON.stringify([state?.provider,state?.profiles.map(p=>[p.id,p.source,p.readiness,p.name,p.className,p.faction])]),
  contextSignature: () => { const p=profile();return JSON.stringify([state?.provider,p?.id,p?.source?.kind,p?.source?.id,p?.clientBuild,p?.name,p?.realm,p?.className,p?.faction]); },
  epoch: () => stateMutationEpoch, ready: () => autosaveQueue,
  cancelPreview: () => { companionReady=api.companionContext({profileId:state.activeProfileId??null,view:companionView()});companionReady.catch(()=>{}); },
  cleanError: e => String(e?.message||"").replace(/^Error invoking remote method '[^']+': Error: /,""),
  mutate: (kind,input,valid) => {
    const generation=autosaveGeneration;
    const task=async()=>{
      // Reviewed portable content must still belong to the visible editor before dispatch.
      if(generation!==autosaveGeneration || (kind==="commit"&&!valid()))return null;
      const epoch=stateMutationEpoch;
      const result=await mutateStateCall(()=>kind==="create"?api.createPartyJourney(input):api.commitPartyPlan(input));
      if(generation!==autosaveGeneration||!valid()||stateMutationEpoch!==epoch+2)return null;
      state=result.state;return result;
    };
    const result=autosaveQueue.then(task,task);autosaveQueue=result.catch(()=>{});return result;
  },
  show: () => { Company.invalidate(); Party.invalidate(); page="party"; render(); },
  open: result => { Party.invalidate(); Company.showJourney(result.journeyId);page="company";render();toast("Manual plan saved. Check off each step yourself in Company."); },
});
Company.init({
  api, root, esc, portrait,
  active: () => page === "company" && !setupOpen && Boolean(state?.onboarded),
  epoch: () => stateMutationEpoch,
  mutate: (input, valid) => {
    const generation = autosaveGeneration;
    const task = async () => {
      // A blurred edit is accepted work, even after its view has closed.
      // Replacement generations cancel obsolete writes; view validity only gates replies.
      if (generation !== autosaveGeneration) return null;
      const epoch = stateMutationEpoch;
      const result = await mutateStateCall(() => api.journeyAction(input));
      // Another mutation or a replacement lifecycle may finish while IPC waits.
      if (generation !== autosaveGeneration || !valid() || stateMutationEpoch !== epoch + 2) return null;
      state = result.state;
      return result.company;
    };
    const result = autosaveQueue.then(task, task);
    autosaveQueue = result.catch(() => {});
    return result;
  },
  open: selectedId => action(async () => {
    await autosaveQueue;
    page = "now";
    await selectActiveCharacter(selectedId);
  }),
});
root.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.hasAttribute("data-pc-map")) {
    if (page==="assistant" && !characterSelectionPending()) {
      const point=window.PersonalCompanion?.point(messages[Number(button.dataset.pcMap)]);
      if (point && WorldMapView.focus(point)) { page="world-map"; render(); }
    }
    return;
  }
  if (button.hasAttribute("data-reply-report")) {
    const index = Number(button.dataset.replyReport);
    const answer = messages[index], question = messages[index - 1];
    if (page === "assistant" && !characterSelectionPending() && answer?.role === "assistant" && question?.role === "user")
      DeskView.reportCompanionAdvice({ question: question.text, answer: answer.text });
    return;
  }
  if (button.dataset.replyDetour) {
    if (page === "assistant" && shareCharacter) void openCurrentDetour(button.dataset.replyDetour, profile()?.id, button);
    return;
  }
  if (button.closest("[data-campaign-owner]")) {
    if (!CampaignView.handleHandoff(button, characterSelectionPending() ? null : profile()?.id, Preparation)) return;
    const switchTo = button.dataset.campaignSwitch;
    if (switchTo) {
      if (state.profiles.some(character => character.id === switchTo)) action(async () => {
        page = "now";
        await selectActiveCharacter(switchTo);
      });
      return;
    }
    if (button.hasAttribute("data-campaign-legacy")) {
      requestAnimationFrame(() => root.querySelector("[data-legacy-roster]")?.scrollIntoView({ block: "start" }));
    }
  }
  if (button.dataset.action === "skip-content") {
    root.querySelector("#main-content")?.focus();
    return;
  }
  if (button.hasAttribute("data-objective-confirm") || button.hasAttribute("data-objective-cancel")) {
    const group = button.closest(".objective-confirm"), toggle = group.querySelector("[data-objective-confirm]"), prompt = group.querySelector("[data-objective-confirmation]");
    const open = button === toggle && prompt.hidden;
    prompt.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    (open ? prompt.querySelector("[data-objective-cancel]") : toggle).focus();
    return;
  }
  if (button.dataset.objectiveNotice) {
    if (page === "now" && !characterSelectionPending() && ObjectiveView.markNotice(button.dataset.objectiveNotice)) {
      NowView.repaint();
      root.querySelector("[data-objective-heading]")?.focus({ preventScroll: true });
    }
    return;
  }
  if (button.dataset.objectiveChange) {
    const choice = JSON.parse(button.dataset.objectiveChange), from = page, request = questNavigationRequest, generation = autosaveGeneration;
    button.disabled = true;
    const task = async () => {
      try {
        if (generation !== autosaveGeneration || from !== page || request !== questNavigationRequest) return;
        const next = await mutateStateCall(() => api.changeObjective(choice));
        if (generation !== autosaveGeneration) return;
        state = next;
        if (from === page && request === questNavigationRequest && state.activeProfileId === choice.profileId) {
          page = "now";
          render();
          root.querySelector("[data-objective-heading]")?.focus();
        }
      } finally { button.disabled = false; }
    };
    const result = autosaveQueue.then(task, task);
    autosaveQueue = result.catch(() => {});
    action(() => result);
    return;
  }
  if (button.dataset.objectiveResume) {
    const id = button.dataset.objectiveResume, request = ++questNavigationRequest;
    action(async () => {
      await autosaveQueue;
      if (request !== questNavigationRequest || page !== "now") return;
      if (pendingSnapshot?.epoch === stateMutationEpoch && !stateMutationBusy) {
        state = pendingSnapshot.result.state;
        gameStatus = pendingSnapshot.result.gameStatus || {};
        acceptBrief(pendingSnapshot.result);
        pendingSnapshot = null;
      }
      const objective = ObjectiveView.resume(id);
      if (!objective) { render(); return; }
      if (objective.kind === "quest") {
        page = "quest-guide";
        render();
        await QuestGuide.open(objective.questId);
        if (request === questNavigationRequest && page === "quest-guide") root.querySelector('.quest-detail[tabindex="-1"]')?.focus();
      } else if (objective.kind === "reputation") {
        LedgerView.selectReputation(objective.profileId, objective.factionId);
        page = "ledger-reputation";
        render();
      } else {
        Preparation.invalidate();
        Preparation.selectProfession(objective.profileId, objective.skillLineId);
        page = "preparation";
        render();
        root.querySelector('[aria-label="Owned profession"]')?.focus();
      }
    });
    return;
  }
  if (button.hasAttribute("data-switch-layout")) {
    if(!PlayerNavigation.toggleLayout(page,root))toast("The sidebar setting could not be saved.");
    return;
  }
  if (button.hasAttribute("data-company-share")) { if(page==="company")Party.shareJourney(button.dataset.companyShare); return; }
  if (button.hasAttribute("data-journey-newcomer")) {
    if (page === "journey" && !setupOpen && !characterSelectionPending()) Party.openNewcomerRun();
    return;
  }
  if (button.closest("[data-recovery]") || (button.closest("[data-support]") && button.dataset.nav !== "game")) return;
  if (button.closest("[data-view-presets]") || button.closest("[data-practice-lab]")) return;
  if (button.closest("[data-party]") && !button.dataset.nav) return;
  if (button.hasAttribute("data-director-start") || button.hasAttribute("data-preparation-add") || button.hasAttribute("data-preparation-retry") || button.hasAttribute("data-preparation-ask")) return;
  if (button.hasAttribute("data-company-command") || button.hasAttribute("data-company-open") || button.closest("[data-company-form]")) return;
  if (button.dataset.nav && fieldbookTrip) {
    fieldbookTrip = null;
    root.querySelector("#fieldbook-return")?.setAttribute("hidden", "");
  }
  if (button.dataset.nav && runRehearsal) {
    runRehearsal = null;
    root.querySelector("#rehearsal-return")?.setAttribute("hidden", "");
  }
  if (button.dataset.nav || button.dataset.character || ["reset", "import", "new-character", "delete-character"].includes(button.dataset.command) || button.dataset.command?.startsWith("setup-")) { questNavigationRequest++;questStatusRequest++;CharacterGuidance.invalidate(); QuestGuide.invalidate(); Company.invalidate(); Director.invalidate(); Preparation.invalidate(); Party.invalidate(); }
  if (button.dataset.nav || button.dataset.character || button.dataset.provider || ["clear-chat", "reset", "import", "new-character", "delete-character", "delete-key", "subscription-login", "subscription-logout", "explain-plan"].includes(button.dataset.command) || button.dataset.command?.startsWith("setup-")) retireCompanion();
  // A click owns its navigation before the save barrier; reference polls cannot retarget it.
  const navigation=button.dataset.nav?Object.freeze({page:button.dataset.nav,request:questNavigationRequest}):null;
  const updateTarget = button.dataset.command === "install-update" ? button.dataset.updateTarget : null;
  const deleteTarget = button.dataset.command === "delete-character" && !characterSelectionPending() ? profile()?.id : null;
  action(async () => {
    await autosaveQueue;
    if (navigation) {
      if(navigation.request!==questNavigationRequest)return;
      if (pendingSnapshot?.epoch === stateMutationEpoch && !stateMutationBusy) {
        state = pendingSnapshot.result.state;
        gameStatus = pendingSnapshot.result.gameStatus || {};
        acceptBrief(pendingSnapshot.result);
        pendingSnapshot = null;
      }
      if (navigation.page === "badges" && button.hasAttribute("data-active-badge-case")) BadgesView.open();
      if (navigation.page === "sheet" && button.dataset.atlasCompare) {
        if (button.dataset.atlasProfile !== state.activeProfileId || document.getElementById("active-character")?.value !== state.activeProfileId) return;
        SheetView.focusItem(state.activeProfileId, Number(button.dataset.atlasCompare));
      }
      if (navigation.page === "company" && button.dataset.campaignJourney) Company.showJourney(button.dataset.campaignJourney);
      if (navigation.page === "dungeons" && button.dataset.campaignDungeon) DungeonAtlas.focus(button.dataset.campaignDungeon);
      page = navigation.page;
      render();
      if (page === "guild" && button.dataset.forProfile) GuildView.openFor(button.dataset.forProfile);
      if (page === "how-to") root.querySelector("#how-to-search")?.focus();
      if (button.hasAttribute("data-dispatch-destination") || button.hasAttribute("data-how-to-destination")) root.querySelector("#main-content")?.focus();
      if (page === "quest-guide") {
        const epoch = stateMutationEpoch;
        const id = state.activeProfileId,request=++questStatusRequest,saved=JSON.stringify(profile());
        const nextStatus = await api.knowledgeStatus();
        if (page==="quest-guide"&&request===questStatusRequest&&saved===JSON.stringify(profile())&&epoch === stateMutationEpoch && id === state.activeProfileId) {
          knowledgeStatus = nextStatus;
          QuestGuide.sync(profile(), nextStatus);
        }
      }
      if (page === "connections") await fetchModels();
      if (page === "game" && api.gameStatus) {
        gameStatus = await api.gameStatus();
        render();
      }
    }
    if (button.dataset.setupCandidate !== undefined) {
      const candidate = setupCandidates?.[Number(button.dataset.setupCandidate)];
      if (candidate) await prepareCompanion(() => api.connectGame(candidate.path));
    }
    if (button.dataset.mapFocus) {
      // Focus first, so the map mounts straight onto the target instead of racing a load of the old zone.
      try { const f = JSON.parse(button.dataset.mapFocus); if (WorldMapView.focus(f)) { page = "world-map"; render(); } } catch {}
    }
    if (button.dataset.questOpen) {
      if (button.dataset.ledgerQuestProfile && button.dataset.ledgerQuestProfile !== state.activeProfileId) return;
      if (button.dataset.atlasProfile && (button.dataset.atlasProfile !== state.activeProfileId || document.getElementById("active-character")?.value !== state.activeProfileId)) return;
      page = "quest-guide";
      render();
      await QuestGuide.open(Number(button.dataset.questOpen));
    }
    if (button.dataset.character) {
      await selectActiveCharacter(button.dataset.character);
    }
    if (button.dataset.provider) {
      connection = button.dataset.provider;
      authChoice =
        state.provider.id === connection
          ? state.provider.authMode || "api"
          : ["ollama", "ollama-cloud"].includes(connection)
            ? "api"
            : "subscription";
      render();
      await autosaveForm(document.getElementById("provider-form"));
      await fetchModels();
    }
    if (button.dataset.link) await api.openLink(button.dataset.link);
    if (button.dataset.mapZone) {
      const where = Number(button.dataset.mapZone);
      WorldMapView.focusZone(Number.isSafeInteger(where) && where > 0 ? where : button.dataset.mapZone);
      page = "world-map";
      render();
    }
    if (button.dataset.prompt) {
      const field = document.querySelector("[name=prompt]");
      field.value = button.dataset.prompt;
      field.focus();
      QuestGuide.updateContext();
    }
    if (button.dataset.removeGoal) {
      await persist(
        editedState((next) => {
          const p = next.profiles.find(
            (p) => p.id === button.dataset.profileId,
          );
          if (p)
            p.goals = p.goals.filter((g) => g.id !== button.dataset.removeGoal);
        }),
      );
      render();
    }
    switch (button.dataset.command) {
      case "copy-travel": {
        const message = messages[Number(button.dataset.messageIndex)];
        if (message?.kind === "travel") { await api.copyTravelGuidance(message.travel.choiceToken); toast("Full qualified guidance copied."); }
        break;
      }
      case "open-travel-source":
        await api.openTravelSource(button.dataset.sourceId);
        break;
      case "save-travel-plan": {
        const message = messages[Number(button.dataset.messageIndex)], token = message?.travel?.choiceToken;
        if (!token) break;
        const generation=chatGeneration, epoch=stateMutationEpoch, profileId=state.activeProfileId;
        const result = await mutateStateCall(() => api.createTravelPlan({profileId,token,optionId:button.dataset.optionId}));
        if(generation!==chatGeneration || stateMutationEpoch!==epoch+2 || profileId!==state.activeProfileId) break;
        state=result.state;
        const option=message.travel.options.find(o=>o.id===button.dataset.optionId);
        if(option)option.saved=true;
        button.textContent="Saved to Plans";
        toast(result.reused ? "This trip is already in Plans." : "Saved to Plans. Check off each step yourself.");
        break;
      }
      case "explain-plan": {
        if (adventureDiscoveryEnabled() || guidanceProfileId !== state.activeProfileId || !guidance?.steps?.length) break;
        const draft = shareCharacter ? CommandCenter.draft(guidance, CommandCenter.options(state.activeProfileId)) : "Explain how to plan a quest session in general. Character sharing is off; ask me for any details you need.";
        const selectedId=state.activeProfileId,chosenGuidance=guidance;
        void openQuestionDraft(draft,()=>page==="adventure"&&selectedId===state.activeProfileId&&guidance===chosenGuidance&&!adventureDiscoveryEnabled());
        break;
      }
      case "setup-open":
        setupGeneration++;
        setupBusy = false;
        setupCandidates = null;
        setupOpen = true;
        render();
        break;
      case "setup-manual":
        closeSetup("manual");
        render();
        break;
      case "setup-company":
        await planWithoutCharacter();
        break;
      case "setup-defer":
        closeSetup("deferred");
        render();
        break;
      case "setup-cancel":
        setupGeneration++;
        setupBusy = false;
        void api.cancelCompanion().catch(() => {});
        render();
        break;
      case "setup-ai":
        closeSetup("deferred");
        page = "connections";
        if (!state.onboarded) await persist({ ...state, onboarded: true });
        render();
        await fetchModels();
        break;
      case "setup-enter":
        await enterPrepared(setupGeneration);
        break;
      case "setup-prepare":
        await prepareCompanion(() => api.startCompanion());
        break;
      case "setup-folder":
        await prepareCompanion(() => api.connectGame());
        break;
      case "game-launch": {
        if (launchBusy) break;
        const generation = setupGeneration;
        launchBusy = true;
        button.disabled = true;
        try {
          const result = await mutateStateCall(() => api.launchGame());
          if (generation !== setupGeneration) break;
          await applyGame(result);
          const launch = result.launchResult;
          if (launch?.state !== "cancelled" && launch?.state !== "already-running")
            toast(launch?.state === "requested" ? "Launch requested. Sign in through the game as usual; this does not confirm the game or Compass loaded." : launch?.message || "Use your usual game launcher. Your prepared companion is ready.");
        } catch {
          if (generation === setupGeneration)
            toast("Forever could not be opened here. Use your usual game launcher; your prepared companion is ready.", true);
        } finally { launchBusy = false; if (button.isConnected) button.disabled = false; }
        break;
      }
      case "toggle-follow-wow":
        await setFollowWoW(state.followGameCharacter === false);
        break;
      case "refresh-models":
        await fetchModels(true);
        break;
      case "game-discover":
        setupOpen = true;
        setupCandidates = null;
        await prepareCompanion(() => api.startCompanion());
        break;
      case "game-connect":
        livingDisclosureGeneration++;
        await mutateGame(() => api.connectGame());
        break;
      case "game-install":
        await mutateGame(() => api.installGameAddon());
        break;
      case "game-refresh":
        await mutateGame(() => api.refreshGame());
        break;
      case "fix-character-connection":
        await recoverCharacterConnection(button);
        break;
      case "game-disconnect":
        setupGeneration++;
        setupBusy = false;
        setupCandidates = null;
        await mutateGame(() => api.disconnectGame());
        break;
      case "field-dispatch":
        await desktopDispatch.history(button);
        break;
      case "check-updates":
        if (updateSaving) break;
        const checkingEpoch = ++updateEpoch;
        updateInfo = { ...updateInfo, phase: "checking" };
        refreshUpdateWidgets();
        try {
          const status = await api.checkForUpdates();
          if (checkingEpoch === updateEpoch) updateInfo = status;
        } finally {
          refreshUpdateWidgets();
        }
        break;
      case "install-update":
        if (!updateTarget || updateInstallTarget || !confirm(
          "Open the Windows installer for version " + updateTarget + "? Backstage Forever will close and reopen after the update.",
        )) break;
        updateInstallTarget = updateTarget;
        refreshUpdateWidgets();
        const installedUpdate = await api.installUpdate(updateTarget).catch(() => null);
        if (installedUpdate?.phase === "installing") break;
        if (installedUpdate) updateInfo = installedUpdate;
        updateInstallTarget = null;
        refreshUpdateWidgets();
        toast("Windows could not open the installer. Try again.", true);
        break;
      case "open-setup-how-to":
        howToOverlay = true;
        render();
        break;
      case "close-setup-how-to":
        howToOverlay = false;
        restoreHowToFocus = true;
        render();
        break;
      case "dismiss-update":
        dismissedUpdateVersion = updateOffer()?.target ?? null;
        paintUpdateOffer();
        root.querySelector("#main-content")?.focus({ preventScroll: true });
        break;

      case "stop-response": {
        if (!sending || !currentQuestion) break;
        const question = currentQuestion;
        retireCompanion(false);
        const generation = chatGeneration;
        questionRecovery = { ...question, message: "Response stopped. Review your question and sharing choices before sending again. Stopping locally does not undo provider processing or charges." };
        // Queue cancellation before another request can be sent through this renderer.
        companionReady = api.cancelAsk();
        companionReady.catch(() => {});
        render();
        if (generation === chatGeneration) document.querySelector('[data-command="edit-question"]')?.focus();
        await companionReady;
        break;
      }
      case "edit-question": {
        if (!questionRecovery || sending) break;
        const field = document.querySelector('#chat-form [name="prompt"]');
        if (!field) break;
        if (field.value || questionRevision !== questionRecovery.revision) {
          questionRecovery.message = "Your newer draft was kept. The earlier question is still in the conversation above.";
          const message = document.querySelector('[data-question-recovery] p');
          if (message) message.textContent = questionRecovery.message;
          field.focus();
          break;
        }
        field.value = questionRecovery.prompt;
        field.dispatchEvent(new Event("input", { bubbles: true }));
        field.focus();
        field.setSelectionRange(field.value.length, field.value.length);
        break;
      }
      case "subscription-login": {
        const generation = chatGeneration;
        const selectedProvider = connection;
        authPending = true;
        render();
        try {
          const status = await api.connectSubscription(selectedProvider);
          if (generation === chatGeneration) {
            subscriptions = status;
            toast("Sign-in finished. Save this connection to use it.");
          }
        } finally {
          authPending = false;
          if (page === "connections") render();
          await fetchModels(true);
        }
        break;
      }
      case "subscription-logout": {
        if (
          !confirm(
            "Sign out of this provider connection? For an external official tool, this may also sign out that tool.",
          )
        )
          break;
        chatGeneration++;
        messages = [];
        subscriptions = await api.disconnectSubscription(connection);
        render();
        await fetchModels(true);
        toast("Provider connection signed out.");
        break;
      }
      case "refresh-subscriptions":
        subscriptions = await api.subscriptionStatus();
        render();
        break;

      case "new-character":
        await persist({ ...state, activeProfileId: null });
        render();
        break;
      case "delete-character": {
        const target = deleteTarget;
        if (target && !characterSelectionPending() && profile()?.id === target && confirm("Delete this character, their goals, private notes and saved memory? This also clears ALL local recovery points and any preserved damaged original. Exported backups remain separate.")) {
          const next = editedState((draft) => {
            draft.profiles = draft.profiles.filter((p) => p.id !== target);
            if (draft.activeProfileId === target)
              draft.activeProfileId = draft.profiles[0]?.id || null;
          });
          state = await mutateStateCall(() => api.saveState(next, state));
          NowView.removeDismissals(target);
          GuidedRouteView.removeSkips(target);
          CommandCenter.remove(target);
          Preparation.remove(target); LedgerView.invalidate();
          Party.remove(target);
          window.FieldWatch?.remove(target);
          window.LivingAtlas?.remove(target);
          window.PersonalCompanion?.remove(target);
          window.LegacyRoster?.clear(target);
          window.ObjectiveView?.clearNotices(target);
          DesktopViewPresets.remove(target);
          await refreshBrief();
          render();
        }
        break;
      }
      case "clear-chat":
        await clearMainConversation();
        toast("Conversation cleared from this session.");
        break;
      case "delete-key":
        keys = await api.deleteKey(connection);
        render();
        await fetchModels(true);
        toast("Saved key removed. Revoke it with the provider if needed.");
        break;
      case "export":
        if (await api.exportData())
          toast("Backup exported. API keys were excluded.");
        break;
      case "import": {
        stateMutationEpoch++;
        const next = await mutateStateCall(() => api.importData());
        if (next) {
          JourneyView.invalidate();
          Company.invalidate(true);
          CharacterGuidance.invalidate(true);
          Preparation.invalidate();
          Preparation.remove(); LedgerView.invalidate(); DesktopViewPresets.remove();
          Party.invalidate(); Party.remove();
          window.FieldWatch?.remove();
          window.LivingAtlas?.remove();
          window.PersonalCompanion?.remove();
          window.LegacyRoster?.clear();
          window.ObjectiveView?.clearNotices();
          chatGeneration++;
          autosaveGeneration++;
          formDrafts.clear();
          state = next;
          // A restored profile may keep its ID while replacing all quest evidence.
          // Refresh also invalidates plans still running against the old backup.
          await refreshBrief();
          gameStatus = await api.gameStatus();
          connection = state.provider.id;
          authChoice = state.provider.authMode || "api";
          messages = [];
          render();
          toast("Backup imported. Existing API keys preserved.");
        }
        break;
      }
      case "reset": {
        setupGeneration++;
        setupBusy = false;
        setupCandidates = null;
        await autosaveQueue;
        autosaveGeneration++;
        stateMutationEpoch++;
        const next = await mutateStateCall(() => api.resetData());
        if (next) {
          JourneyView.invalidate();
          Company.invalidate(true);
          CharacterGuidance.invalidate(true);
          Preparation.invalidate();
          Preparation.remove(); LedgerView.invalidate(); DesktopViewPresets.remove();
          Party.invalidate(); Party.remove();
          window.FieldWatch?.remove();
          window.LivingAtlas?.remove();
          window.PersonalCompanion?.remove();
          window.LegacyRoster?.clear();
          window.ObjectiveView?.clearNotices();
          CommandCenter.remove();
          GuidedRouteView.removeSkips();
          NowView.removeDismissals();
          QuestGuide.invalidate(true);
          knowledgeStatus = null;
          chatGeneration++;
          modelEpoch++;
          modelCatalogs = {};
          modelsLoading = false;
          state = next;
          autosaveGeneration++;
          formDrafts.clear();
          chooseSetup("");
          setupOpen = true;
          desktopDispatch.reset();
          gameStatus = {};
          adventureBrief = null;
          briefProfileId = null;
          briefEpoch++;
          keys = {};
          subscriptions = {};
          authPending = false;
          authChoice = "api";
          updateEpoch++;
          updateSaving = false;
          updatePendingPrefs = null;
          updateInfo = {
            ...updateInfo,
            phase: "disabled",
            automatic: false,
            availableVersion: null,
            progress: 0,
            lastChecked: null,
            message: "",
          };
          messages = [];
          page = "adventure";
          connection = "ollama";
          render();
          toast("Local data and saved keys deleted.");
          subscriptions = await api.subscriptionStatus();
        }
        break;
      }
    }
  });
});
root.addEventListener("change", (event) =>
  action(async () => {
    if (event.target.closest("[data-company],[data-preparation],[data-party],[data-view-presets]")) return;
    if (event.target.id === "active-character" || event.target.id === "access-method") retireCompanion();
    if (event.target.id === "adventure-discovery-mode") {
      const id = state.activeProfileId;
      if (page !== "adventure" || !id || event.target.value !== id || characterSelectionPending()) {
        event.target.checked = adventureDiscoveryEnabled();
        return;
      }
      if (!CommandCenter.setDiscovery(id, event.target.checked)) {
        event.target.checked = adventureDiscoveryEnabled();
        toast("Discovery Mode could not be saved for this character.", true);
        return;
      }
      render();
      return;
    }
    if (event.target.dataset.planOption && state.activeProfileId) {
      const selected = CommandCenter.options(state.activeProfileId);
      const key = event.target.dataset.planOption;
      selected[key] = key === "minutes" ? Number(event.target.value) : event.target.value;
      CommandCenter.save(state.activeProfileId, selected);
      Director.invalidate();
      syncGuidance();
      render();
      document.querySelector(`[data-plan-option="${key}"]`)?.focus();
    }
    if (event.target.dataset.updatePref) {
      if (updateSaving) {
        refreshUpdateWidgets();
        return;
      }
      const candidate = {
        automatic: updateInfo.automatic,
        installOnQuit: updateInfo.installOnQuit,
      };
      candidate[event.target.dataset.updatePref] = event.target.checked;
      const savingEpoch = ++updateEpoch;
      updateSaving = true;
      updatePendingPrefs = candidate;
      refreshUpdateWidgets();
      try {
        const status = await api.setUpdatePreferences(candidate);
        if (savingEpoch === updateEpoch) updateInfo = status;
      } finally {
        if (savingEpoch === updateEpoch) {
          updateSaving = false;
          updatePendingPrefs = null;
          refreshUpdateWidgets();
        }
      }
    }
    if (event.target.id === "follow-game-character") {
      await autosaveQueue;
      await setFollowWoW(event.target.checked);
    }
    if (event.target.id === "share-profile") {
      shareCharacter = event.target.checked;
      paintCompanionLiveCue();
      await clearMainConversation(true, true);
      document
        .querySelector(".context-preview")
        ?.classList.toggle("context-disabled", !shareCharacter);
    }
    if (event.target.id === "access-method") {
      authChoice = event.target.value;
      await autosaveForm(event.target.form);
      render();
      await fetchModels();
    }
    if (event.target.id === "active-character") {
      await selectActiveCharacter(event.target.value);
    }
    if (event.target.dataset.goal) {
      await persist(
        editedState((next) => {
          const goal = next.profiles
            .find((p) => p.id === event.target.dataset.profileId)
            ?.goals.find((g) => g.id === event.target.dataset.goal);
          if (goal) goal.done = event.target.checked;
        }),
      );
      render();
    }
  }),
);
root.addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.dataset.companyForm || form.dataset.privateWeeklyForm || form.hasAttribute("data-after-action-form")) return;
  if (form.id === "chat-form") {
    if (sending || chatStarting) return;
    chatStarting = true;
    Voice.invalidate();
  }
  const submitGeneration = chatGeneration;
  const data = new FormData(form);
  const renderedProfileId = form.dataset.profileId;
  action(async () => {
    await autosaveQueue;
    if (form.id === "onboard" || form.id === "character-form") {
      const existing =
        form.id === "onboard"
          ? null
          : state.profiles.find((p) => p.id === renderedProfileId);
      if (form.id === "character-form" && renderedProfileId) {
        if (!existing) {
          toast(
            "This character is no longer available. Reopen the journal.",
            true,
          );
          return;
        }
        await autosaveForm(form);
        render();
        return;
      }
      const next = {
        ...existing,
        id: existing?.id || id(),
        name: String(data.get("name")).trim(),
        realm: String(data.get("realm")).trim(),
        className: String(data.get("className")),
        level: Number(data.get("level")),
        notes: String(data.get("notes") || ""),
        goals: existing?.goals || [],
        race: String(data.get("race") || ""),
        faction: String(data.get("faction") || ""),
      };
      if (existing?.source?.kind === "wow-addon") {
        for (const key of [
          "name",
          "realm",
          "className",
          "level",
          "race",
          "faction",
        ])
          next[key] = existing[key];
      }
      if (!next.name) {
        toast(
          "Enter a character name with at least one visible character.",
          true,
        );
        return;
      }
      await persist(
        editedState((candidate) => {
          if (existing)
            candidate.profiles[
              candidate.profiles.findIndex((p) => p.id === next.id)
            ] = next;
          else candidate.profiles.push(next);
          candidate.activeProfileId = next.id;
          candidate.onboarded = true;
        }),
      );
      savedFields(form, Object.fromEntries(data));
      render();
      toast(
        existing
          ? "Character journal saved."
          : "Your adventure journal is ready.",
      );
    }
    if (form.id === "goal-form") {
      const text = String(data.get("goal")).trim();
      if (!text) {
        toast("Give your goal a few words first.", true);
        return;
      }
      await persist(
        editedState((next) => {
          const target = next.profiles.find((p) => p.id === renderedProfileId);
          if (target) target.goals.push({ id: id(), text, done: false });
        }),
      );
      render();
      document.querySelector("[name=goal]")?.focus();
    }
    if (form.id === "provider-form") {
      await autosaveForm(form);
    }
    if (form.id === "chat-form" && !sending) {
      if (submitGeneration !== chatGeneration || page !== "assistant") return;
      const prompt = String(data.get("prompt"));
      if (!prompt.trim()) return;
      const shareProfile = document.getElementById("share-profile").checked;
      const request = { provider: state.provider.id, prompt, shareProfile };
      if (renderedProfileId) request.profileId = renderedProfileId;
      const generation = chatGeneration;
      await companionReady;
      const memoryIds = await Memory.forQuestion(prompt);
      if (generation !== chatGeneration || page !== "assistant" || renderedProfileId !== (state.activeProfileId || "")) return;
      request.memoryIds = memoryIds;
      const nextScope = JSON.stringify([shareProfile, [...memoryIds].sort()]);
      if (conversationScope !== null && conversationScope !== nextScope) {
        messages = [];
        conversationNotice = "Recent messages accompany follow-ups. Sharing choices changed, so this question starts a fresh conversation. Saved memory must be selected for each question.";
      }
      conversationScope = nextScope;
      Voice.invalidate();
      Memory.beginQuestion();
      formDrafts.delete(form.dataset.draftKey);
      form.elements.namedItem("prompt").value = "";
      form.elements.namedItem("prompt").defaultValue = "";
      currentQuestion = { prompt, revision: questionRevision };
      questionRecovery = null;
      messages.push({ role: "user", text: prompt });
      chatStarting = false;
      sending = true;
      render();
      try {
        const result = api.askCompanion ? await api.askCompanion(request) : { text: await api.ask(request), kind: "ai" };
        if (generation === chatGeneration) {
          if (result.conversation?.resetReason) messages = [{ role: "user", text: prompt }];
          if (result.conversation?.omittedTurns) conversationNotice = "Recent messages accompany follow-ups; older exchanges were omitted to keep this request bounded. Your current question and selected saved memory stay intact.";
          messages.push({ role: "assistant", text: result.text, kind: result.kind, travel: result.travel, npc: result.npc, itemId: result.itemId, personal: result.kind==="ai" && memoryIds.length>0, detourKey: result.detourKey, characterContext: result.characterContext, lookups: Array.isArray(result.lookups) ? result.lookups.slice(0, 10).map(String) : undefined });
          void QuestGuide.updateContext(true);
          await Memory.review();
        }
      } catch (error) {
        if (generation === chatGeneration) {
          questionRecovery = { ...currentQuestion, message: error.message.replace(/^Error invoking remote method '[^']+': Error: /, "") };
        }
      } finally {
        if (generation === chatGeneration) {
          sending = false;
          currentQuestion = null;
          if (page === "assistant") render();
        }
      }
    }
  }).finally(() => {
    if (form.id === "chat-form" && submitGeneration === chatGeneration) {
      chatStarting = false;
      Voice.mounted();
    }
  });
});
// The free AI card changed the companion's provider: reload the saved settings and redraw.
window.addEventListener?.("bf-provider-changed", async () => {
  try { const fresh = await api.bootstrap(); state = fresh.state; keys = fresh.secretStatus; authChoice = state.provider.authMode || "api"; connection = state.provider.id; render(); fetchModels(); } catch {}
});
let tourReady = false;
const desktopDispatch = FieldDispatchDesktop.create({
  api, root,
  ready: () => Boolean(tourReady && state?.onboarded && !setupOpen && !setupBusy && !stateMutationBusy && root.querySelector("#main-content")),
  navigate(target) {
    const trigger = document.createElement("button");
    trigger.hidden = true;
    trigger.dataset.nav = target;
    trigger.dataset.dispatchDestination = "";
    root.append(trigger); trigger.click(); trigger.remove();
  },
  notify: message => toast(message, true),
});

(async () => {
  try {
    const initial = await api.bootstrap();
    state = initial.state;
    metadata = initial.providers;
    keys = initial.secretStatus;
    version = initial.version;
    desktopRouteBuild = initial.desktopRouteBuild ?? null;
    gameStatus = initial.gameStatus || {};
    acceptBrief(initial);
    updateInfo = initial.updateStatus || updateInfo;
    subscriptions = initial.subscriptionStatus || {};
    authChoice = state.provider.authMode || "api";
    connection = state.provider.id;
    render();
    void window.Onboarding.start().then(() => { tourReady = true; return desktopDispatch.startup(); });
    fetchModels();
  } catch {
    root.innerHTML =
      '<main class="content"><h1>Your journal could not be opened.</h1><p>Your files were preserved. Close the app and consult the troubleshooting instructions in the README.</p></main>';
  }
})();

setInterval(() => {
  const pollingEpoch = updateEpoch;
  if (state?.onboarded && !updateSaving)
    api
      .updateStatus()
      .then((status) => {
        if (updateSaving || pollingEpoch !== updateEpoch) return;
        updateInfo = status;
        refreshUpdateWidgets();
      })
      .catch(() => {});
}, 5000);

// Refresh saved snapshots without replacing controls the player is editing.
let snapshotPolling = false,
  snapshotRenderPending = false,
  pendingSnapshot = null;
async function refreshGameSnapshot() {
  if (!state || !api.gameSnapshot || snapshotPolling || stateMutationBusy)
    return;
  snapshotPolling = true;
  const pollingMutationEpoch = stateMutationEpoch;
  try {
    let result = await api.gameSnapshot();
    if (
      !result?.state ||
      stateMutationBusy ||
      pollingMutationEpoch !== stateMutationEpoch
    )
      return;
    // A retired "Plan without a character" save may have reached the store.
    // While manual onboarding is open, only an imported character can finish
    // onboarding via a poll; a bare saved flag cannot dismiss the form.
    if (!setupOpen && setupChoice === "manual" && !state.onboarded && result.state.onboarded &&
        !result.state.profiles.some(p => p.source?.kind === "wow-addon")) {
      result = { ...result, state: { ...result.state, onboarded: false } };
    }
    refreshGameStatusWidget(result.gameStatus || {});
    if (state.activeProfileId !== result.state.activeProfileId && result.state.followGameCharacter !== false) {
      // Retire the outgoing character before painting any new advice. Draft fields
      // remain keyed to the original character and can be restored when they return.
      rememberDrafts();
      invalidateCharacterSelection();
      pendingSnapshot = null;
      snapshotRenderPending = false;
      state = result.state;
      gameStatus = result.gameStatus || {};
      acceptBrief(result);
      render();
      return;
    }
    // Retire the outgoing draft before its focused preview can defer the poll.
    // Leave same-owner selections and other edits alone.
    const helperDraft = root.querySelector("[data-helper-owner]");
    if (helperDraft && helperDraft.dataset.helperOwner !== HelperPreferences.owner(
      result.state.profiles.find(p => p.id === result.state.activeProfileId)
    )) {
      helperDraft.remove();
      snapshotRenderPending = true;
    }
    const editing = isEditing();
    if (page === "party") {
      if(state.activeProfileId!==result.state.activeProfileId)Party.invalidate();
      pendingSnapshot=null;
      const chromeChanged=companyChromeSignature(state,gameStatus)!==companyChromeSignature(result.state,result.gameStatus);
      state=result.state;gameStatus=result.gameStatus||{};acceptBrief(result);
      if(chromeChanged)render();
      Party.refresh();return;
    }
    if (page === "characters" && state.activeProfileId === result.state.activeProfileId) {
      // Keep edited controls in place, but retain the surrounding roster/identity refresh until idle.
      const changed = JSON.stringify(state) !== JSON.stringify(result.state) ||
        LivingSetup.signature(gameStatus) !== LivingSetup.signature(result.gameStatus);
      snapshotRenderPending ||= changed;
      pendingSnapshot=null; state=result.state; gameStatus=result.gameStatus||{}; acceptBrief(result);
      if (snapshotRenderPending && !editing && !sending) {
        render(); // Existing interaction guards defer held buttons/native menus through their dispatch.
        snapshotRenderPending=false;
      }
      document.querySelectorAll("[data-snapshot-age]").forEach(node => { node.textContent=snapshotLabel(profile()); });
      CharacterGuidance.refresh(); return;
    }
    if (page === "preparation") {
      if (state.activeProfileId !== result.state.activeProfileId) { Preparation.invalidate(); }
      pendingSnapshot = null;
      const chromeChanged = companyChromeSignature(state, gameStatus) !== companyChromeSignature(result.state, result.gameStatus);
      state = result.state;
      gameStatus = result.gameStatus || {};
      acceptBrief(result);
      if (chromeChanged) render();
      else if (Preparation.packingChanged()) Preparation.paint();
      Preparation.refresh();
      return;
    }
    if (page === "company") {
      // Company fields keep their drafts independently of captured evidence.
      // Refresh only that region so newer proof can arrive during a text edit.
      pendingSnapshot = null;
      const chromeChanged = companyChromeSignature(state, gameStatus) !== companyChromeSignature(result.state, result.gameStatus);
      state = result.state;
      gameStatus = result.gameStatus || {};
      acceptBrief(result);
      if (chromeChanged) render();
      Company.refresh();
      return;
    }
    if (editing || sending) {
      pendingSnapshot = { result, epoch: pollingMutationEpoch };
      return;
    }
    pendingSnapshot = null;
    const priorDirector = page === "adventure" ? guidance?.director : null;
    const changed =
      JSON.stringify(result.state) !== JSON.stringify(state) ||
      LivingSetup.signature(result.gameStatus) !== LivingSetup.signature(gameStatus) ||
      briefChrome(result.brief) !== briefChrome(adventureBrief) ||
      result.briefProfileId !== briefProfileId ||
      JSON.stringify(result.knowledgeStatus) !== JSON.stringify(knowledgeStatus);
    state = result.state;
    gameStatus = result.gameStatus || {};
    acceptBrief(result);
    snapshotRenderPending ||= changed;
    document.querySelectorAll("[data-snapshot-age]").forEach((node) => {
      node.textContent = snapshotLabel(profile());
    });
    if (snapshotRenderPending && !editing && !sending) {
      render();
      snapshotRenderPending = false;
    } else if (page === "adventure" && JSON.stringify(priorDirector) !== JSON.stringify(guidance?.director)) {
      Director.paint();
    }
  } catch {
  } finally {
    snapshotPolling = false;
    paintCharacterFreshness();
  }
}
setInterval(async () => { await refreshGameSnapshot(); refreshCompanionGuidance(); }, 5000);

document.addEventListener("visibilitychange", () => {
  document.body.dataset.paused = String(document.hidden);
});
document.body.dataset.paused = String(document.hidden);

root.addEventListener("focusout", (event) => {
  if (
    event.target.matches("input,textarea") &&
    ["character-form", "provider-form"].includes(event.target.form?.id)
  )
    autosaveForm(event.target.form);
});
root.addEventListener("change", (event) => {
  if (
    event.target.matches("select") &&
    event.target.id !== "access-method" &&
    ["character-form", "provider-form"].includes(event.target.form?.id)
  ) {
    if (event.target.name === "model") {
      const manual = event.target.form.elements.namedItem("manualModel");
      if (manual) manual.value = "";
    }
    autosaveForm(event.target.form);
  }
});
root.addEventListener("keydown", (event) => {
  if (
    event.target.matches('#chat-form textarea[name="prompt"]') &&
    event.key === "Enter" &&
    !event.shiftKey &&
    !event.isComposing &&
    event.keyCode !== 229
  ) {
    event.preventDefault();
    // A held Enter can follow focus from an opener into the newly mounted draft.
    if (!event.repeat && !sending) event.target.form.requestSubmit();
  }
});
