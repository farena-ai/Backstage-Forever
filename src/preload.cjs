"use strict";
const { contextBridge, ipcRenderer } = require("electron");
const invoke = (name, ...args) =>
  ipcRenderer.invoke("backstage:" + name, ...args).catch((error) => {
    const message = String(error.message || "Action failed.").replace(
      /^Error invoking remote method '[^']+': Error: /,
      "",
    );
    throw new Error(message);
  });
contextBridge.exposeInMainWorld(
  "backstage",
  Object.freeze({
    bootstrap: () => invoke("bootstrap"),
    fieldDispatchHistory: () => invoke("fieldDispatchHistory"),
    fieldDispatchStartup: () => invoke("fieldDispatchStartup"),
    fieldDispatchPresented: (id) => invoke("fieldDispatchPresented", id),
    fieldDispatchAcknowledge: (id) => invoke("fieldDispatchAcknowledge", id),
    gameStatus: () => invoke("gameStatus"),
    partnerAddonsStatus: () => invoke("partnerAddonsStatus"),
    partnerAddonsCheck: () => invoke("partnerAddonsCheck"),
    partnerAddonsUpdateInstalled: () => invoke("partnerAddonsUpdateInstalled"),
    partnerAddonInstall: (...args) => invoke("partnerAddonInstall", ...args),
    partnerAddonSource: (...args) => invoke("partnerAddonSource", ...args),
    guidancePlan: (profileId, options) =>
      invoke("guidancePlan", profileId, options),
    adventureBrief: (profileId) => invoke("adventureBrief", profileId),
    companyBrief: () => invoke("companyBrief"),
    startDirectorSession: (...args) => invoke("startDirectorSession", ...args),
    professionCoach: (...args) => invoke("professionCoach", ...args),
    adventureCoach: (...args) => invoke("adventureCoach", ...args),
    preparationBrief: (...args) => invoke("preparationBrief", ...args),
    createPreparationJourney: (...args) => invoke("createPreparationJourney", ...args),
    partyBrief: (...args) => invoke("partyBrief", ...args),
    guildRun: (...args) => invoke("guildRun", ...args),
    supplyDesk: (...args) => invoke("supplyDesk", ...args),
    localPlanPack: (...args) => invoke("localPlanPack", ...args),
    partyPreview: (...args) => invoke("partyPreview", ...args),
    createPartyJourney: (...args) => invoke("createPartyJourney", ...args),
    exportPartyPlan: (...args) => invoke("exportPartyPlan", ...args),
    importPartyPlan: (...args) => invoke("importPartyPlan", ...args),
    commitPartyPlan: (...args) => invoke("commitPartyPlan", ...args),
    journeyAction: (action) => invoke("journeyAction", action),
    knowledgeStatus: () => invoke("knowledgeStatus"),
    refreshKnowledge: () => invoke("refreshKnowledge"),
    setKnowledgeAutomatic: (automatic) =>
      invoke("setKnowledgeAutomatic", automatic),
    searchQuests: (query, profileId, options) =>
      invoke("searchQuests", query, profileId, options),
    questDetails: (profileId, questId) =>
      invoke("questDetails", profileId, questId),
    // Hover cards' own read-only channel (same facts as questDetails).
    questCard: (profileId, questId) =>
      invoke("questCard", profileId, questId),
    copyQuestWaypoint: (profileId, questId, phase) =>
      invoke("copyQuestWaypoint", profileId, questId, phase),
    contextPreview: (profileId, share, prompt, memoryIds = []) =>
      invoke("contextPreview", profileId, share, prompt, memoryIds),
    prepareGame: (root) => invoke("prepareGame", root),
    startCompanion: () => invoke("startCompanion"),
    cancelCompanion: () => invoke("cancelCompanion"),
    launchGame: () => invoke("launchGame"),
    gameSnapshot: () => invoke("gameSnapshot"),
    discoverGame: () => invoke("discoverGame"),
    connectGame: (root) => invoke("connectGame", root),
    installGameAddon: () => invoke("installGameAddon"),
    refreshGame: () => invoke("refreshGame"),
    disconnectGame: () => invoke("disconnectGame"),
    listModels: (options) => invoke("listModels", options),
    updateStatus: () => invoke("updateStatus"),
    checkForUpdates: () => invoke("checkForUpdates"),
    setUpdatePreferences: (preferences) =>
      invoke("setUpdatePreferences", preferences),
    installUpdate: (version) => invoke("installUpdate", version),
    subscriptionStatus: () => invoke("subscriptionStatus"),
    connectSubscription: (provider) => invoke("connectSubscription", provider),
    disconnectSubscription: (provider) =>
      invoke("disconnectSubscription", provider),
    saveState: (state, base) => invoke("saveState", state, base),
    changeObjective: (choice) => invoke("changeObjective", choice),
    saveProvider: (settings) => invoke("saveProvider", settings),
    deleteKey: (provider) => invoke("deleteKey", provider),
    ask: (request) => invoke("ask", request),
    copyTravelGuidance: (...args) => invoke("copyTravelGuidance", ...args),
    createTravelPlan: (...args) => invoke("createTravelPlan", ...args),
    openTravelSource: (...args) => invoke("openTravelSource", ...args),
    askCompanion: (...args) => invoke("askCompanion", ...args),
    clearConversation: (...args) => invoke("clearConversation", ...args),
    onConversationReset: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid conversation listener.");
      const handler = (_event, reason) => listener(reason);
      ipcRenderer.on("backstage:conversationReset", handler);
      return () => ipcRenderer.removeListener("backstage:conversationReset", handler);
    },
    worldMap: (input) => invoke("worldMap", input),
    dungeonAtlas: () => invoke("dungeonAtlas"),
    gearAcquisition: (profileId, slot) => invoke("gearAcquisition", profileId, slot),
    dungeonLoot: (profileId, instanceId) => invoke("dungeonLoot", profileId, instanceId),
    itemCard: (profileId, itemId) => invoke("itemCard", profileId, itemId),
    setLootWish: (profileId, itemId, on) => invoke("setLootWish", profileId, itemId, on),
    openRadar: () => invoke("openRadar"),
    openMiniNow: () => invoke("openMiniNow"),
    nextStep: () => invoke("nextStep"),
    fieldGuide: (...args) => invoke("fieldGuide", ...args),
    worldTracker: () => invoke("worldTracker"),
    onboarding: () => invoke("onboarding"),
    guidedRoute: (input) => invoke("guidedRoute", input),
    routeEditor: (input) => invoke("routeEditor", input),
    routeEdit: (input) => invoke("routeEdit", input),
    copyRouteCode: (input) => invoke("copyRouteCode", input),
    saveRouteCode: (input) => invoke("saveRouteCode", input),
    openRouteCode: (input) => invoke("openRouteCode", input),
    importRouteCode: (input) => invoke("importRouteCode", input),
    challengeRun: () => invoke("challengeRun"),
    startChallengeRun: (rules) => invoke("startChallengeRun", rules),
    endChallengeRun: (how) => invoke("endChallengeRun", how),
    discordPresence: () => invoke("discordPresence"),
    setDiscordPresence: (patch) => invoke("setDiscordPresence", patch),
    routeReview: (input) => invoke("routeReview", input),
    setRouteReview: (input) => invoke("setRouteReview", input),
    exportRouteReview: () => invoke("exportRouteReview"),
    saveSharePicture: (bytes, kind) => (kind === undefined ? invoke("saveSharePicture", bytes) : invoke("saveSharePicture", bytes, kind)),
    badgeArt: (ids) => invoke("badgeArt", ids),
    setRadarTarget: (pin) => invoke("setRadarTarget", pin),
    worldMapSearch: (query) => invoke("worldMapSearch", query),
    worldSearch: (query, options) => invoke("worldSearch", query, options),
    worldSearchDetail: (kind, id) => invoke("worldSearchDetail", kind, id),
    worldMapNpc: (npcId) => invoke("worldMapNpc", npcId),
    levelingAdvice: () => invoke("levelingAdvice"),
    questLoop: (...args) => invoke("questLoop", ...args),
    adventureOpportunity: (...args) => invoke("adventureOpportunity", ...args),
    soloNotice: (...args) => invoke("soloNotice", ...args),
    changeExpedition: (...args) => invoke("changeExpedition", ...args),
    changeQuestLoop: (action, profileId) => invoke("changeQuestLoop", action, profileId),
    setNowDismissals: (profileId, keys) => invoke("setNowDismissals", profileId, keys),
    zoneBriefing: () => invoke("zoneBriefing"),
    dataCoverage: () => invoke("dataCoverage"),
    scoutNotes: () => invoke("scoutNotes"),
    exportScoutNotes: () => invoke("exportScoutNotes"),
    settingsProfiles: () => invoke("settingsProfiles"),
    sendSettingsProfile: (sourceId, name, targetId) => invoke("sendSettingsProfile", sourceId, name, targetId),
    cancelSettingsProfile: (key) => invoke("cancelSettingsProfile", key),
    talentCoach: (input) => invoke("talentCoach", input),
    travelPlaces: () => invoke("travelPlaces"),
    travelPlan: (input) => invoke("travelPlan", input),
    talentPlanner: (input) => invoke("talentPlanner", input),
    gatheringLoop: (input) => invoke("gatheringLoop", input),
    gatheringLoopUse: (input) => invoke("gatheringLoopUse", input),
    journey: () => invoke("journey"),
    badges: (profileId = null) => invoke("badges", profileId),
    weekly: () => invoke("weekly"),
    privateWeekly: () => invoke("privateWeekly"),
    privateAfterAction: () => invoke("privateAfterAction"),
    savePrivateAfterAction: (input) => invoke("savePrivateAfterAction", input),
    addPrivateWeekly: input => invoke("addPrivateWeekly", input),
    alts: () => invoke("alts"),
    ledger: () => invoke("ledger"),
    economyCalendar: () => invoke("economyCalendar"),
    setCalendarNotify: (on) => invoke("setCalendarNotify", on),
    exportCalendar: () => invoke("exportCalendar"),
    runHistory: (profileId = null) => invoke("runHistory", profileId),
    guildPage: (profileId = null) => invoke("guildPage", profileId),
    setGuildNote: (profileId, name, note) => invoke("setGuildNote", profileId, name, note),
    exportGuildEvents: () => invoke("exportGuildEvents"),
    story: () => invoke("story"),
    journeyTimeline: () => invoke("journeyTimeline"),
    screenshotThumb: (name) => invoke("screenshotThumb", name),
    showScreenshot: (name) => invoke("showScreenshot", name),
    raceBoard: () => invoke("raceBoard"),
    setRaceName: (name) => invoke("setRaceName", name),
    addRaceCode: (code) => invoke("addRaceCode", code),
    removeRaceFriend: (id) => invoke("removeRaceFriend", id),
    copyRaceCode: () => invoke("copyRaceCode"),
    saveRaceCode: () => invoke("saveRaceCode"),
    openRaceCode: () => invoke("openRaceCode"),
    coachNotes: () => invoke("coachNotes"),
    streamOverlay: () => invoke("streamOverlay"),
    setStreamOverlay: (on) => invoke("setStreamOverlay", on),
    copyOverlayAddress: () => invoke("copyOverlayAddress"),
    shareCharacter: (profileId = null) => invoke("shareCharacter", profileId),
    copySharePicture: (bytes) => invoke("copySharePicture", bytes),
    setGoldGoal: (...args) => invoke("setGoldGoal", ...args),
    characterSheet: () => invoke("characterSheet"),
    sheetComparison: (...args) => invoke("sheetComparison", ...args),
    statWeights: (profileId) => invoke("statWeights", profileId),
    setStatWeights: (profileId, choice) => invoke("setStatWeights", profileId, choice),
    gearPlan: (profileId) => invoke("gearPlan", profileId),
    recipeBook: (profileId, skillLineId = null) => invoke("recipeBook", profileId, skillLineId),
    whoCanCraft: (query) => invoke("whoCanCraft", query),
    cookNow: (profileId) => invoke("cookNow", profileId),
    setGearPin: (profileId, slot, itemId) => invoke("setGearPin", profileId, slot, itemId),
    repPlanner: (profileId, factionId, standing) => invoke("repPlanner", profileId, factionId, standing),
    attunements: (profileId = null) => invoke("attunements", profileId),
    collections: (profileId) => invoke("collections", profileId),
    playSession: () => invoke("playSession"),
    playTrail: (mapId) => invoke("playTrail", mapId),
    onPlayEvent: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid play event listener.");
      const handler = (_event, e) => listener(e);
      ipcRenderer.on("backstage:playEvent", handler);
      return () => ipcRenderer.removeListener("backstage:playEvent", handler);
    },
    moments: () => invoke("moments"),
    setMomentSettings: (input) => invoke("setMomentSettings", input),
    onMoment: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid moment listener.");
      const handler = (_event, m) => listener(m);
      ipcRenderer.on("backstage:moment", handler);
      return () => ipcRenderer.removeListener("backstage:moment", handler);
    },
    communityStatus: () => invoke("communityStatus"),
    setCommunitySettings: (input) => invoke("setCommunitySettings", input),
    communityForget: () => invoke("communityForget"),
    communityReportPreview: () => invoke("communityReportPreview"),
    communityReport: (input) => invoke("communityReport", input),
    // Backstage Desk: reports with replies, the privacy switches and messages from the team.
    deskStatus: () => invoke("deskStatus"),
    deskSetSettings: (input) => invoke("deskSetSettings", input),
    deskVisit: (input) => invoke("deskVisit", input),
    deskReportPreview: (input) => invoke("deskReportPreview", input),
    deskReportSend: (input) => invoke("deskReportSend", input),
    deskTickets: () => invoke("deskTickets"),
    deskTicket: (ticket) => invoke("deskTicket", ticket),
    deskReply: (input) => invoke("deskReply", input),
    deskDelete: (ticket) => invoke("deskDelete", ticket),
    deskCancelWaiting: (id) => invoke("deskCancelWaiting", id),
    deskSync: () => invoke("deskSync"),
    deskForget: () => invoke("deskForget"),
    deskAnnouncements: () => invoke("deskAnnouncements"),
    deskAnnouncementSeen: (id) => invoke("deskAnnouncementSeen", id),
    deskAnnouncementOpen: (id) => invoke("deskAnnouncementOpen", id),
    deskRendererError: (input) => invoke("deskRendererError", input),
    onDeskChanged: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid desk listener.");
      const handler = (_event, value) => listener(value);
      ipcRenderer.on("backstage:deskChanged", handler);
      return () => ipcRenderer.removeListener("backstage:deskChanged", handler);
    },
    // Backstage Live: guild setup and join, events, Discord, the party board, the group planner, regulars, the panel.
    liveGuildState: (profileId = null) => invoke("liveGuildState", profileId),
    liveGuildRefresh: (profileId = null) => invoke("liveGuildRefresh", profileId),
    liveGuildCreate: (input) => invoke("liveGuildCreate", input),
    liveGuildJoin: (input) => invoke("liveGuildJoin", input),
    liveGuildDecline: (input) => invoke("liveGuildDecline", input),
    liveGuildAllow: (key) => invoke("liveGuildAllow", key),
    liveGuildLeave: (guildId) => invoke("liveGuildLeave", guildId),
    liveGuildDelete: (input) => invoke("liveGuildDelete", input),
    liveGuildRotate: (guildId) => invoke("liveGuildRotate", guildId),
    liveGuildRemoveMember: (input) => invoke("liveGuildRemoveMember", input),
    liveDiscord: (input) => invoke("liveDiscord", input),
    liveEvent: (input) => invoke("liveEvent", input),
    liveExpedition: (...args) => invoke("liveExpedition", ...args),
    liveBoard: (input) => invoke("liveBoard", input),
    livePlan: (input) => invoke("livePlan", input),
    liveRegulars: (profileId = null) => invoke("liveRegulars", profileId),
    liveRegularNote: (input) => invoke("liveRegularNote", input),
    liveCopy: (text) => invoke("liveCopy", text),
    livePanel: (input) => invoke("livePanel", input),
    livePrivacy: (profileId = null) => invoke("livePrivacy", profileId),
    onLiveGuild: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid guild listener.");
      const handler = (_event, value) => listener(value);
      ipcRenderer.on("backstage:liveGuild", handler);
      return () => ipcRenderer.removeListener("backstage:liveGuild", handler);
    },
    mapArt: (mapId) => invoke("mapArt", mapId),
    gameDataStatus: () => invoke("gameDataStatus"),
    gameItems: (ids) => invoke("gameItems", ids),
    gameSpell: (spellId) => invoke("gameSpell", spellId),
    gameIcon: (fileId) => invoke("gameIcon", fileId),
    gameTalents: (className) => invoke("gameTalents", className),
    copyWaypoint: (input) => invoke("copyWaypoint", input),
    liveLinkStatus: () => invoke("liveLinkStatus"),
    diagnoseLiveLink: () => invoke("diagnoseLiveLink"),
    setLiveLink: (enabled) => invoke("setLiveLink", enabled),
    localAiStatus: () => invoke("localAiStatus"),
    localAiInstall: (tier) => invoke("localAiInstall", tier),
    localAiCancel: () => invoke("localAiCancel"),
    localAiRemove: () => invoke("localAiRemove"),
    onLocalAi: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid listener.");
      const handler = (_event, status) => listener(status);
      ipcRenderer.on("backstage:localAi", handler);
      return () => ipcRenderer.removeListener("backstage:localAi", handler);
    },
    onLiveLink: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid live link listener.");
      const handler = (_event, status) => listener(status);
      ipcRenderer.on("backstage:liveLink", handler);
      return () => ipcRenderer.removeListener("backstage:liveLink", handler);
    },
    cancelAsk: () => invoke("cancelAsk"),
    askInGameSettings: () => invoke("askInGameSettings"),
    setAskInGameSettings: (input) => invoke("setAskInGameSettings", input),
    initializeInGameShare: (legacy) => invoke("initializeInGameShare", legacy),
    onInGameShare: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid sharing listener.");
      const handler = (_event, enabled) => listener(enabled === true);
      ipcRenderer.on("backstage:inGameShare", handler);
      return () => ipcRenderer.removeListener("backstage:inGameShare", handler);
    },
    setInGameShare: (share) => invoke("setInGameShare", share),
    onInGameExchange: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid exchange listener.");
      const handler = (_event, exchange) => listener(exchange);
      ipcRenderer.on("backstage:inGameExchange", handler);
      return () => ipcRenderer.removeListener("backstage:inGameExchange", handler);
    },
    onOpenPage: (listener) => {
      if (typeof listener !== "function") throw new Error("Invalid page listener.");
      const handler = (_event, page) => listener(page);
      ipcRenderer.on("backstage:openPage", handler);
      return () => ipcRenderer.removeListener("backstage:openPage", handler);
    },
    companionContext: (...args) => invoke("companionContext", ...args),
    memoryList: (...args) => invoke("memoryList", ...args),
    memoryDraft: (...args) => invoke("memoryDraft", ...args),
    memoryPreview: (...args) => invoke("memoryPreview", ...args),
    saveMemory: (...args) => invoke("saveMemory", ...args),
    deleteMemory: (...args) => invoke("deleteMemory", ...args),
    clearMemory: (...args) => invoke("clearMemory", ...args),
    voiceCapabilities: (...args) => invoke("voiceCapabilities", ...args),
    voiceStart: (...args) => invoke("voiceStart", ...args),
    voiceStatus: (...args) => invoke("voiceStatus", ...args),
    voiceStop: (...args) => invoke("voiceStop", ...args),
    voiceSpeak: (...args) => invoke("voiceSpeak", ...args),
    voiceCancel: (...args) => invoke("voiceCancel", ...args),
    exportData: () => invoke("exportData"),
    importData: () => invoke("importData"),
    resetData: () => invoke("resetData"),
    recoveryList: (...args) => invoke("recoveryList", ...args),
    setRecoveryAutomatic: (...args) => invoke("setRecoveryAutomatic", ...args),
    checkpointNow: (...args) => invoke("checkpointNow", ...args),
    previewCheckpoint: (...args) => invoke("previewCheckpoint", ...args),
    restoreCheckpoint: (...args) => invoke("restoreCheckpoint", ...args),
    clearCheckpoints: (...args) => invoke("clearCheckpoints", ...args),
    diagnosticsPreview: (...args) => invoke("diagnosticsPreview", ...args),
    copyDiagnostics: (...args) => invoke("copyDiagnostics", ...args),
    exportDiagnostics: (...args) => invoke("exportDiagnostics", ...args),
    openLink: (id) => invoke("openLink", id),
    characterGuidance: (...args) => invoke("characterGuidance", ...args),
    searchGuidanceTrainers: (...args) => invoke("searchGuidanceTrainers", ...args),
    createCharacterChecklist: (...args) => invoke("createCharacterChecklist", ...args),
    characterGuidancePrompt: (...args) => invoke("characterGuidancePrompt", ...args),
  }),
);
