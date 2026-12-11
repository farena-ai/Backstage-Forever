"use strict";
// Questions typed in game (0.38, roadmap A15). The live strip delivers the text (see
// live-bridge.cjs question pages); this answers it through the same path as the AI Companion page
// (offline reference first for where/how questions, then the AI the player chose) and shows the
// answer in the panel over the game. Since 0.39.1 the owl only sends an "open" signal and the
// question is typed in the panel itself (askTyped); /bf ask QUESTION still arrives over the strip.
// Saved preparation is desktop-only; the strip's short hash cannot authorize saved evidence.
// Only the typed text is used, plus the active character when
// the Companion page's own "Use my active character" setting is on and the question comes from
// that character. Nothing is ever sent to the game.
const { workshopQuestion } = require("./companion-workshop.cjs");
const { dungeonQuestion } = require("./companion-dungeon.cjs");
const RETRY_MS = 2000, RETRY_FOR_MS = 30000;
const RECENT_ANSWERS = 5, RECENT_PROFILES = 100;
// Companion errors meant for the player (same list as the main window's ask handler); others become generic.
const PLAYER_ERRORS = /^(Provider |Could not reach|Save an API|Choose a model|Choose a character|Choose the current character|ChatGPT |Claude |Grok |Install the official|Connect a supported|Subscription |The free AI)/;
const BUSY = /^Provider request (already in progress|is still stopping)/;
const NO_MODEL = /^Choose a model in Connections/;
const validHash = (hash) => Number.isInteger(hash) && hash > 0 && hash <= 0xffff;
const DESKTOP_PREP = "Workshop and dungeon preparation are available in the desktop Companion. Choose Open in app and ask there.";

/**
 * Who the question may describe: share is the Companion page's "Use my active character" setting;
 * expected is the live key of the active character (null when not known yet). A question from
 * another character than the app's active one gets no character details.
 */
function sharing({ share, expected, characterHash }) {
  if (!share) return { shareProfile: false, note: null };
  if (!validHash(expected) || !validHash(characterHash)) return { shareProfile: false, note: "Answered without character details: character identity is unconfirmed." };
  if (expected !== characterHash) return { shareProfile: false, note: "Answered without character details: another character is active in the app." };
  return { shareProfile: true, note: null };
}
function playerMessage(error) {
  const m = String(error?.message || "");
  if (NO_MODEL.test(m)) return "Where and how questions are answered offline; this one needs an AI. Open the app and turn on the free AI (one click on the Companion page) or choose a model in Connections.";
  return PLAYER_ERRORS.test(m) ? m.slice(0, 300) : "The companion could not answer. Open the app to try again.";
}

class InGameAsk {
  constructor({ companion, getState, liveKeyFor = () => null, panel, notify = () => {}, getShare = () => false, matchesOrigin = () => true, wait = (ms) => new Promise((r) => setTimeout(r, ms)), now = Date.now, answers = null }) {
    Object.assign(this, { companion, getState, liveKeyFor, panel, notify, getShare, matchesOrigin, wait, now, answers });
    this.queue = Promise.resolve();
    this.handled = 0;
    this.seq = 0;
    this.lastHash = null;
    // Roadmap A1: the last answers per saved character, newest first. The desktop hand-off carries
    // them into the game the next time the addon is prepared. With an answers store
    // (ask-answers.cjs) they are also kept on this computer, so they survive an app restart.
    this.answered = new Map();
    try { const kept = answers?.load(); if (kept instanceof Map) this.answered = kept; } catch { /* Start without kept answers. */ }
  }
  /** Drops the answers of characters that are no longer saved. Returns true when something was dropped. */
  forget(keepIds) {
    const keep = new Set(keepIds);
    let changed = false;
    for (const id of [...this.answered.keys()]) if (!keep.has(id)) { this.answered.delete(id); changed = true; }
    if (changed) this.answers?.save(this.answered);
    return changed;
  }
  /** Delete all local data: every kept answer goes, in memory and on disk. */
  clear() {
    this.answered = new Map();
    this.answers?.clear();
  }
  /** The last answers given for one saved character: [{ question, answer, at }], newest first. */
  recent(profileId) {
    return (this.answered.get(profileId) || []).map((entry) => ({ ...entry }));
  }
  remember(profileId, question, answer) {
    if (typeof profileId !== "string" || !profileId || typeof question !== "string" || typeof answer !== "string" || !answer.trim()) return;
    const list = [{ question, answer, at: this.now() }, ...(this.answered.get(profileId) || [])].slice(0, RECENT_ANSWERS);
    this.answered.delete(profileId);
    this.answered.set(profileId, list);
    // A bounded number of characters: the one answered longest ago makes room.
    while (this.answered.size > RECENT_PROFILES) this.answered.delete(this.answered.keys().next().value);
    this.answers?.save(this.answered);
  }
  rememberOrigin(hash) {
    this.lastHash = validHash(hash) ? hash : null;
  }
  /** Queues a question from the live strip: { id, text, characterHash }. Resolves when answered. */
  handle(question) {
    // The owl button (0.39.1): open the panel with the keyboard in its question box.
    if (question && question.kind === "open") {
      this.rememberOrigin(question.characterHash);
      this.panel.open?.();
      return Promise.resolve(null);
    }
    // "Explain this" (roadmap A2): the panel opens with the text in its question box. Nothing is asked.
    if (question && question.kind === "prefill") {
      this.rememberOrigin(question.characterHash);
      this.panel.open?.(typeof question.text === "string" ? question.text : "");
      return Promise.resolve(null);
    }
    if (!question || typeof question.text !== "string" || !question.text.trim() || question.text.length > 1000) return Promise.resolve(null);
    this.rememberOrigin(question.characterHash);
    return this.enqueue(question.text, question.characterHash);
  }
  enqueue(text, characterHash) {
    const prompt = text.trim();
    const desktopOnly = workshopQuestion(prompt) || dungeonQuestion(prompt);
    const allowed = !desktopOnly && this.getShare() === true && this.matchesOrigin(characterHash);
    const activeId = desktopOnly ? null : this.getState().activeProfileId;
    const run = this.queue.then(() => this.answer(prompt, characterHash, allowed, activeId, desktopOnly)).catch(() => null);
    this.queue = run;
    return run;
  }
  /** A question typed in the panel: asked for the character that last opened it from the game. */
  askTyped(text) {
    if (typeof text !== "string" || !text.trim() || text.length > 1000) return Promise.resolve(null);
    return this.enqueue(text, this.lastHash);
  }
  async answer(prompt, characterHash, allowed, activeId, desktopOnly) {
    const id = ++this.seq;
    // Use the same intent matchers as desktop Companion, but never enter its request path.
    if (desktopOnly) {
      this.panel.show({ id, status: "answer", question: prompt, answer: { text: DESKTOP_PREP, kind: "scope" }, at: this.now() });
      return null;
    }
    const state = this.getState();
    const source = state.profiles?.find(p => p.id === state.activeProfileId)?.source;
    const expected = source?.kind === "wow-addon" ? this.liveKeyFor(source.id) : null;
    const decision = sharing({ share: this.getShare() === true, expected, characterHash });
    let note = decision.note;
    this.panel.show({ id, status: "thinking", question: prompt, at: this.now() });
    const request = { provider: state.provider.id, prompt, shareProfile: decision.shareProfile, memoryIds: [] };
    if (state.activeProfileId) request.profileId = state.activeProfileId;
    const started = this.now();
    for (;;) {
      if (request.shareProfile && (!allowed || !this.getShare() || this.getState().activeProfileId !== activeId || !this.matchesOrigin(characterHash))) {
        request.shareProfile = false;
        note = "Answered without character details: sharing is off or the live character could not be confirmed.";
      }
      try {
        let lastPush = -Infinity, active = true;
        const onDelta = (partial) => {
          const t = this.now();
          if (!active || id !== this.seq || t - lastPush < 60) return;
          lastPush = t;
          this.panel.show({ id, status: "streaming", question: prompt, answer: { text: partial, kind: "ai" }, note, at: t });
        };
        let result;
        try {
          result = typeof this.companion.askStream === "function"
            ? await this.companion.askStream(request, onDelta)
            : await this.companion.ask(request);
        } finally {
          active = false;
        }
        this.handled++;
        // Kept for /bf answers only when the question came from the app's active character.
        if (this.matchesOrigin(characterHash) && this.getState().activeProfileId === activeId && !(expected && characterHash && expected !== characterHash)) this.remember(activeId, prompt, result.text);
        this.panel.show({ id, status: "answer", question: prompt, answer: { text: result.text, kind: result.kind, characterContext: result.characterContext }, note, at: this.now() });
        // The exchange also joins the Companion page's conversation.
        this.notify({ question: prompt, shareProfile: request.shareProfile, result: { text: result.text, kind: result.kind, npc: result.npc, travel: result.travel, lookups: result.lookups, characterContext: result.characterContext, conversation: result.conversation } });
        return result;
      } catch (error) {
        // The main window is answering something else: wait for it, a little.
        if (BUSY.test(String(error?.message)) && this.now() - started < RETRY_FOR_MS) {
          await this.wait(RETRY_MS);
          continue;
        }
        const message = playerMessage(error);
        this.panel.show({ id, status: "error", question: prompt, message, at: this.now() });
        return null;
      }
    }
  }
}
module.exports = { InGameAsk, sharing, playerMessage };
