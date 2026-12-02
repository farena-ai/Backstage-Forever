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
    return { current, detour, outlook, campaign: advice.campaign || null,
      cooperative: live && advice.cooperative?.titleKnown ? advice.cooperative : null };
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
    const party = cooperative ? `<p><strong>${esc(cooperative.title)}</strong> · ${cooperative.ready} ready, ${cooperative.active} still working
      ${cooperative.stop ? '<button type="button" class="subtle" data-outlook-party-map>Show shared quest on map</button>' : ""}
      <button type="button" class="subtle" data-nav="party">Open Party Guide</button></p>` : "";
    return `<section class="adventure-outlook${detour ? " adventure-outlook-active" : ""}" aria-label="Adventure outlook">
      ${includeCurrent ? `<div class="outlook-current"><small>${source}</small><strong>${esc(current.title)}</strong></div>` : ""}
      ${detour ? `<div class="outlook-decision">
        <div><small>Live opportunity</small><h2>Worth the detour?</h2><p>${esc(detour.why)}</p>
          ${detour.comparison?.detail ? `<p class="outlook-evidence">${esc(detour.comparison.detail)}</p>` : ""}</div>
        <div class="outlook-actions"><button type="button" data-outlook-preview>Preview stops on map</button>
          <button type="button" class="subtle" data-outlook-dismiss>Keep my plan</button></div>
      </div>` : ""}
      ${upcoming || campaignCard || party ? `<details data-outlook-later><summary>On the horizon</summary>${upcoming}${party}${campaignCard || ""}</details>` : ""}
    </section>`;
  }

  function paint(host, view, { esc, surface, onPreview, onDismiss, onPartyMap } = {}) {
    if (!host) return;
    host.outlookPartyStop = view?.cooperative?.stop;
    const html = markup(view, esc, { surface });
    if (host.outlookMarkup === html) return;
    const focused = host.contains(document.activeElement);
    const detourKey = view?.detour?.key;
    const retiring = host.outlookDetourKey && host.outlookDetourKey !== detourKey;
    if (html && focused && !retiring) return;
    const open = host.querySelector("[data-outlook-later]")?.open;
    host.outlookMarkup = html;
    host.outlookDetourKey = detourKey;
    host.innerHTML = html;
    const disclosure = host.querySelector("[data-outlook-later]");
    if (disclosure && open) disclosure.open = true;
    if (focused && retiring) disclosure?.querySelector("summary")?.focus({ preventScroll: true });
    const preview = host.querySelector("[data-outlook-preview]");
    const dismiss = host.querySelector("[data-outlook-dismiss]");
    const partyMap = host.querySelector("[data-outlook-party-map]");
    if (preview) preview.onclick = () => onPreview(view.detour);
    if (partyMap) partyMap.onclick = () => {
      if (host.outlookPartyStop) onPartyMap(host.outlookPartyStop, partyMap);
    };
    if (dismiss) dismiss.onclick = () => {
      dismiss.blur();
      onDismiss(view.detour);
    };
  }

  return { selection, markup, paint, relevantMapPin };
})();
