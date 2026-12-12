"use strict";

window.SoloHandoff = (() => {
  const { chatDraft, meetupQuery, meetupMatches, chatText, CHAT_LIMIT } = window.SoloHandoffModel;
  let active = null;

  function open(initial, opener, { isCurrent, showMap, profileId, mapId, questId }) {
    if (active) return;
    const dialog = document.createElement("dialog");
    dialog.id = "solo-handoff";
    dialog.className = "panel";
    dialog.setAttribute("aria-labelledby", "solo-handoff-title");
    dialog.innerHTML = `
      <h2 id="solo-handoff-title">Meet up in WoW</h2>
      <p>Edit and copy a message, then send it in the game channel you choose.</p>
      <label for="solo-handoff-draft">Chat message</label>
      <textarea id="solo-handoff-draft" rows="3" maxlength="${CHAT_LIMIT}" autofocus></textarea>
      <div class="actions"><button type="button" class="primary" data-solo-copy>Copy message</button></div>
      <details>
        <summary>Got a reply?</summary>
        <label for="solo-handoff-reply">Paste the reply or enter a landmark</label>
        <textarea id="solo-handoff-reply" rows="2" maxlength="500" placeholder="Meet at the flight master’s name"></textarea>
        <div class="actions"><button type="button" data-solo-find>Find meeting place</button></div>
        <div data-solo-matches></div>
      </details>
      <details data-solo-public>
        <summary>Community quest meetups</summary>
        <p>Browse notices in this zone from players on your realm and faction.</p>
        <div class="actions"><button type="button" data-solo-public-browse>Browse notices</button></div>
        <p>Watching checks this zone once a minute while you play here. Each check sends your installation ID, realm, faction and zone. Nothing is posted.</p>
        <button type="button" data-watch-zone>Watch this zone for 20 min</button>
        <div data-solo-public-post>
          <label>Public meetup type <select data-meet-purpose><option value="">Quest together</option><option value="mentor">I can mentor</option><option value="learner">I want a mentor</option><option value="bounty">Post a quest bounty</option><option value="volunteer">Offer to help</option></select></label>
          <div data-bounty-options hidden>
            <p>Find someone working on this quest. Bounties are volunteer requests. No rewards, purchases or payment.</p>
            <label>Activity <select data-meet-activity><option value="quest">Quest objectives</option><option value="elite">Elite objective</option><option value="explore">Explore together</option><option value="dungeon">Dungeon quest</option><option value="gather">Gather materials</option><option value="craft">Crafting help</option></select></label>
            <label>Available for <select data-meet-duration><option value="10">10 minutes</option><option value="15">15 minutes</option><option value="20" selected>20 minutes</option></select></label>
          </div>
          <label><input type="checkbox" data-solo-public-consent> <span data-meet-consent>Share my character name, realm, faction, quest, zone and meetup type for 20 minutes.</span> Publishing replaces my previous notice.</label>
          <div class="actions"><button type="button" data-solo-public-publish disabled>Publish quest meetup</button></div>
        </div>
        <div data-solo-public-list></div>
        <p data-solo-public-status role="status"></p>
      </details>
      <p data-solo-status role="status"></p>
      <button type="button" data-solo-close>Close</button>`;
    document.body.append(dialog);
    const find = selector => dialog.querySelector(selector);
    const draft = find("#solo-handoff-draft"), reply = find("#solo-handoff-reply"), status = find("[data-solo-status]");
    const matches = find("[data-solo-matches]");
    let generation = 0;
    active = { dialog, isCurrent };
    const valid = () => dialog.open && isCurrent();
    draft.value = initial;
    const cleanupNotices = window.SoloNoticeView?.mount(find("[data-solo-public]"), {
      profileId, mapId, questId, isCurrent: valid, async copy(text) {
        try { await navigator.clipboard.writeText(text); return "Copied. Paste it into chat in WoW when you’re ready."; }
        catch { return `Type or copy this into WoW chat: ${text}`; }
      },
    });
    find("[data-solo-copy]").addEventListener("click", async () => {
      if (!valid()) return dialog.close();
      const text = chatText(draft.value);
      if (!text) { status.textContent = "Enter a plain chat message without a slash command."; draft.focus(); return; }
      try {
        await navigator.clipboard.writeText(text);
        if (valid()) status.textContent = "Copied. Paste it into chat in WoW when you’re ready.";
      } catch {
        if (valid()) { draft.focus(); draft.select(); status.textContent = "Press Ctrl+C to copy the selected message."; }
      }
    });
    reply.addEventListener("input", () => {
      generation++;
      matches.replaceChildren();
      status.textContent = "";
    });
    find("[data-solo-find]").addEventListener("click", async () => {
      if (!valid()) return dialog.close();
      const request = ++generation;
      matches.replaceChildren();
      const query = meetupQuery(reply.value);
      if (!query) { status.textContent = "Enter the landmark name, with its zone if you know it."; return; }
      status.textContent = "Checking the local reference…";
      try {
        const result = await window.backstage.worldSearch(query.name, { limit: 25 });
        if (!valid() || request !== generation) return;
        const places = meetupMatches(query, result);
        status.textContent = places.length
          ? (places.length > 1 ? "Choose the place they meant." : "Found in the local reference.")
          : "No exact match in the local reference. Check the name or ask for a named landmark.";
        for (const place of places) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = place.map
            ? `Show ${place.name} · ${place.zone || "map"} ${(place.map.x * 100).toFixed(1)}, ${(place.map.y * 100).toFixed(1)}`
            : `Open ${place.name} zone map`;
          button.addEventListener("click", () => {
            if (!valid()) return dialog.close();
            dialog.close();
            showMap(place);
          });
          matches.append(button);
        }
      } catch {
        if (valid() && request === generation) status.textContent = "Couldn’t check the local reference. Try again.";
      }
    });
    find("[data-solo-close]").addEventListener("click", () => dialog.close());
    dialog.addEventListener("close", () => {
      active = null;
      cleanupNotices?.();
      dialog.remove();
      if (opener.isConnected) opener.focus();
      else if (isCurrent()) document.querySelector("[data-solo-handoff-open]")?.focus();
    });
    dialog.showModal();
    window.I18n?.apply(dialog);
  }

  function mount(card, target, callbacks) {
    const initial = chatDraft(target);
    const actions = card.querySelector(".wm-card-actions");
    if (!initial || !actions) return;
    const button = document.createElement("button");
    button.type = "button";
    button.dataset.soloHandoffOpen = "";
    button.textContent = "Ask in WoW chat";
    button.addEventListener("click", () => {
      if (callbacks.isCurrent()) open(initial, button, {
        ...callbacks, mapId: target.pin.mapId, questId: target.pin.questId || target.goal?.questId,
      });
    });
    actions.append(button);
  }

  function reconcile() {
    if (active?.dialog.open && !active.isCurrent()) active.dialog.close();
  }

  return { mount, reconcile };
})();
