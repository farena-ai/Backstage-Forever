"use strict";
// The companion panel over the game (0.38, A15; one window since 0.39.1): your questions and the
// answers (formatted and escaped like the companion chat), a question box (Enter asks, Esc closes),
// close and "Open in app". Hovering keeps it from hiding by itself.
(() => {
  const api = window.askPanel, root = document.querySelector("[data-ask-panel]");
  if (!api || !root) return;
  const $ = (sel) => root.querySelector(sel);
  const SOURCE = { travel: "Forever travel reference · offline", npc: "Forever NPC reference · offline", quick: "Companion · offline answer", intent: "Forever game reference · offline", scope: "Companion", ai: "Companion · AI suggestion" };
  const input = $("[data-ap-input]"), form = $("[data-ap-form]"), list = $("[data-ap-log]"), body = $("[data-ap-body]");
  let typing = 0, draft = 0, sending = false, revision = -1;
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  function entry(s) {
    const item = el("article", "ap-item");
    item.dataset.status = s.status;
    const q = el("p", "ap-question"); q.append(el("span", "ap-label", "You asked"), document.createTextNode(" " + (s.question || ""))); item.append(q);
    const a = el("div", "ap-answer companion-reply");
    if (s.status === "answer") a.innerHTML = window.CompanionReply.render(s.answer?.text || "");
    else if (s.status === "streaming") { a.classList.add("ap-streaming"); a.innerHTML = window.CompanionReply.render(s.answer?.text || ""); }
    else if (s.status === "error") a.append(el("p", "ap-error", s.message || ""));
    else a.append(el("p", "ap-thinking", "Thinking…"));
    item.append(a);
    if (s.status === "answer" && typeof s.answer?.text === "string") {
      const ways = [...s.answer.text.matchAll(/\/bf (?:way|guide) [^\r\n`"'<>]{3,160}/g)].map((m) => m[0].trim()).slice(0, 2);
      if (ways.length) {
        const row = el("div", "ap-way-row");
        for (const cmd of ways) {
          const b = el("button", "ap-way-btn", "Copy Waypoint");
          b.type = "button";
          b.dataset.ap = "way";
          b.dataset.cmd = cmd;
          b.title = cmd;
          row.append(b);
        }
        item.append(row);
      }
    }
    if (s.note) item.append(el("p", "ap-note", s.note));
    if (s.status === "answer") {
      item.append(el("p", "ap-kind", SOURCE[s.answer?.kind] || SOURCE.ai));
      const context = window.CharacterFreshness?.answer(s.answer?.characterContext);
      if (context) item.append(el("p", "ap-kind", context));
    }
    return item;
  }
  function paint(v) {
    if (!v || !Array.isArray(v.log) || !Number.isSafeInteger(v.revision) || v.revision < revision) return;
    revision = v.revision;
    list.replaceChildren(...v.log.map(entry));
    $("[data-ap-empty]").hidden = v.log.length > 0;
    const liveBar = $("[data-ap-live]");
    if (liveBar && v.liveSummary) {
      liveBar.hidden = false;
      const dot = $("[data-ap-dot]"), txt = $("[data-ap-live-text]"), btn = $("[data-ap-share]"), modeBtn = $("[data-ap-mode]");
      if (dot) dot.dataset.state = v.liveSummary.live ? "live" : "saved";
      if (txt) txt.textContent = v.liveSummary.label || "";
      if (btn) {
        const on = v.liveSummary.shareProfile === true;
        btn.dataset.on = on ? "true" : "false";
        const paused = on && v.liveSummary.contextAvailable === false;
        btn.textContent = paused ? "Context: Paused" : on ? "Context: On" : "Context: Off";
        btn.setAttribute("aria-pressed", String(on));
        btn.title = paused ? "Sharing is enabled, but the live character could not be matched to the active desktop character. Click to turn sharing off." : "Change character sharing in both Companion and the panel";
      }
      if (modeBtn) {
        const m = v.liveSummary.playMode === "veteran" ? "veteran" : "explorer";
        modeBtn.dataset.mode = m;
        modeBtn.textContent = m === "veteran" ? "Veteran" : "Explorer";
      }
    }
    const chipsBox = $("[data-ap-chips]");
    if (chipsBox) {
      const chips = Array.isArray(v.liveSummary?.chips) && v.liveSummary.chips.length
        ? v.liveSummary.chips
        : ["What should I do next?", "Nearest trainer", "Nearest flight path", "Zone quests"];
      chipsBox.replaceChildren(...chips.map((label) => {
        const c = el("button", "ap-chip", label);
        c.type = "button";
        c.dataset.ap = "chip";
        c.dataset.q = label;
        return c;
      }));
    }
    const last = v.log.at(-1), at = last && Number.isFinite(last.at) ? new Date(last.at) : null;
    $("[data-ap-when]").textContent = at ? at.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : "";
    root.dataset.status = last ? last.status : "empty";
    body.scrollTop = body.scrollHeight;
    // Opened from the game (owl, /bf ask): the cursor goes straight into the question box.
    // "Explain this" from the game: the text is put in the box for you to read, change and send. It is never sent for you.
    if (v.draft && Number.isInteger(v.draft.seq) && v.draft.seq !== draft && typeof v.draft.text === "string") { draft = v.draft.seq; input.value = v.draft.text.slice(0, 1000); }
    if (Number.isInteger(v.typing) && v.typing !== typing) { typing = v.typing; input.focus(); }
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const q = input.value.trim();
    if (!q || sending) return;
    sending = true;
    api.ask(q).then(() => { input.value = ""; }).catch(() => {}).finally(() => { sending = false; input.focus(); });
  });
  document.addEventListener("keydown", (event) => { if (event.key === "Escape") { event.preventDefault(); api.close().catch(() => {}); } });
  // Act on the press itself (pointerdown), so a real click always lands even if the window is
  // still becoming active; the click that follows is ignored.
  let acted = 0;
  const act = (event) => {
    const b = event.target.closest("[data-ap]");
    if (!b) return;
    if (event.type === "click" && Date.now() - acted < 800) return;
    if (event.type === "pointerdown") { if (event.button !== 0) return; acted = Date.now(); event.preventDefault(); }
    if (b.dataset.ap === "close") api.close().catch(() => {});
    if (b.dataset.ap === "open") api.openApp().catch(() => {});
    if (b.dataset.ap === "share") api.toggleShare?.().then(paint).catch(() => {
      b.textContent = "Save failed";
      b.title = "Could not save character sharing. Check the setting after restarting.";
    });
    if (b.dataset.ap === "mode") api.toggleMode?.().then(paint).catch(() => {});
    if (b.dataset.ap === "chip" && b.dataset.q && !sending) {
      sending = true;
      api.ask(b.dataset.q).catch(() => {}).finally(() => { sending = false; input.focus(); });
    }
    if (b.dataset.ap === "way" && b.dataset.cmd) {
      api.copyWaypoint?.(b.dataset.cmd).then(() => { b.textContent = "Copied! Paste in WoW"; }).catch(() => {});
    }
  };
  root.addEventListener("pointerdown", act);
  root.addEventListener("click", act);
  root.addEventListener("mouseenter", () => api.hold(true).catch(() => {}));
  root.addEventListener("mouseleave", () => api.hold(false).catch(() => {}));
  api.onState(paint);
  api.state().then(paint).catch(() => {});
})();
