"use strict";

window.AdventureOutlook = (() => {
  function relevantMapPin(pin, scope, requested) {
    return !scope || pin === requested || pin.kind === "town" ||
      scope.quests.has(pin.questId) || scope.npcs.has(pin.npcId) ||
      (scope.items.has(pin.itemId) && pin.gatherable !== false);
  }
  function selection(advice, { profileId, pending, discovery, live, dismissed } = {}) {
    if (!profileId || pending || discovery || advice?.status !== "ok" || advice.profileId !== profileId) return null;
    const current = advice.nextAction ?? null;
    const proposed = advice.detour;
    const detour = live && proposed?.status === "opportunity" && !dismissed?.has(proposed.key) ? proposed : null;
    const seen = new Set([current?.key, ...(detour?.stops || []).map(stop => stop.key)]);
    const outlook = (advice.expedition?.stops || advice.recommendations || []).filter(step => {
      if (!step?.title || !step.key || seen.has(step.key)) return false;
      seen.add(step.key);
      return true;
    }).slice(0, 2);
    const matches = live && advice.cooperative ? [advice.cooperative, ...(advice.cooperative.others || [])]
      .filter(row => row.titleKnown && (row.expiresAt == null || row.expiresAt > Date.now())) : [];
    return { current, detour, outlook, campaign: advice.campaign || null,
      cooperative: matches.length ? { ...matches[0], others: matches.slice(1) } : null };
  }

  function markup(view, esc, { surface } = {}) {
    if (!view) return "";
    const { current, detour, outlook, campaign, cooperative } = view;
    const includeCurrent = surface === "assistant" && current;
    const campaignCard = campaign && surface === "now" ? window.CampaignView?.render(campaign, { esc })
      : campaign?.dungeon && surface === "assistant" ? window.CampaignView?.dungeonOutlook(campaign.dungeon, { esc, compact: true }) : "";
    if (!detour && !outlook.length && !includeCurrent && !campaignCard && !cooperative) return "";
    const source = current?.source === "live" ? "Live" : current?.source === "saved" ? "Last saved" : "Forever reference";
    const upcoming = outlook.length ? `<ul>${outlook.map(step => `<li>${esc(step.title)}${step.destination ? ` <small>· ${esc(step.destination)}</small>` : ""}</li>`).join("")}</ul>` : "";
    const groups = cooperative ? [cooperative, ...(cooperative.others || [])] : [];
    const party = groups.length ? `<div class="party-intersections">${groups.map((row,index) => `
      <p><strong>${row.route ? "Group route · "+(index+1)+" · " : ""}${esc(row.title)}</strong> · ${row.ready} ready, ${row.active} still working
      <small>${!row.active ? "Hand in together" : row.ownReady ? "Help the others finish first" : "Work on this together"}</small>
      ${row.stop ? `<button type="button" class="subtle" data-outlook-party-map="${index}">Show shared quest on map</button>` : ""}</p>`).join("")}
      <button type="button" class="subtle" data-nav="party">Open Party Guide</button></div>` : "";
    return `<section class="adventure-outlook${detour ? " adventure-outlook-active" : ""}" aria-label="Adventure outlook">
      ${includeCurrent ? `<div class="outlook-current"><small>${source}</small><strong>${esc(current.title)}</strong></div>` : ""}
      ${detour ? `<div class="outlook-decision">
        <div><small>Live opportunity</small><h2>Worth the detour?</h2><p>${esc(detour.why)}</p>
          ${detour.comparison?.detail ? `<p class="outlook-evidence">${esc(detour.comparison.detail)}</p>` : ""}</div>
        <div class="outlook-actions"><button type="button" data-outlook-preview>Preview stops on map</button>
          <button type="button" class="subtle" data-outlook-dismiss>Keep my plan</button></div>
      </div>` : ""}
      ${upcoming || campaignCard || party ? `<details data-outlook-later><summary>On the horizon${groups.length ? " · " + groups.length + (groups.length===1?" shared quest":" shared quests") : ""}</summary>${upcoming}${party}${campaignCard || ""}</details>` : ""}
    </section>`;
  }

  function paint(host, view, { esc, surface, onPreview, onDismiss, onPartyMap } = {}) {
    if (!host) return;
    const group = view?.cooperative;
    const rows = group ? [group, ...(group.others || [])] : [];
    const partyKey = JSON.stringify(rows.map(row=>[row.route,row.questId,row.stage,row.ownReady,row.ready,row.active,row.stop?.key]));
    const partyChanged = host.outlookPartyKey !== partyKey;
    host.outlookPartyRows = rows;
    const html = markup(view, esc, { surface });
    if (!partyChanged && host.outlookMarkup === html) return;
    const focused = host.contains(document.activeElement);
    const detourKey = view?.detour?.key;
    const retiring = host.outlookDetourKey && host.outlookDetourKey !== detourKey;
    if (html && focused && !retiring && !partyChanged) return;
    host.outlookPartyKey = partyKey;
    const open = host.querySelector("[data-outlook-later]")?.open;
    host.outlookMarkup = html;
    host.outlookDetourKey = detourKey;
    host.innerHTML = html;
    const disclosure = host.querySelector("[data-outlook-later]");
    if (disclosure && open) disclosure.open = true;
    if (focused && retiring) disclosure?.querySelector("summary")?.focus({ preventScroll: true });
    const preview = host.querySelector("[data-outlook-preview]");
    const dismiss = host.querySelector("[data-outlook-dismiss]");

    if (preview) preview.onclick = () => onPreview(view.detour);
    for (const button of host.querySelectorAll("[data-outlook-party-map]")) {
      button.onclick = () => {
        const row = host.outlookPartyRows[Number(button.dataset.outlookPartyMap)];
        if (row?.stop && row.expiresAt > Date.now()) onPartyMap(row.stop, button);
      };
    }
    if (dismiss) dismiss.onclick = () => {
      dismiss.blur();
      onDismiss(view.detour);
    };
  }

  return { selection, markup, paint, relevantMapPin };
})();
