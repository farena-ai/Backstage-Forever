"use strict";

window.LiveOpportunityView = (() => {
  let announced = null;
  const esc = value => String(value ?? "").replace(/[&<>"']/g, char =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);

  function mapPoint(opportunity) {
    const point = opportunity?.step?.where;
    return Number.isSafeInteger(point?.mapId) && point.mapId > 0 &&
      [point.x, point.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1) ? point : null;
  }

  function select(receipt, { profileId, pending, discovery, allowed = true, live } = {}) {
    const opportunity = receipt?.opportunity, frame = live?.frame;
    if (!opportunity?.id || !profileId || !allowed || pending || discovery || receipt.profileId !== profileId ||
        live?.signal !== "live" || live.liveProfileId !== profileId || !frame || frame.combat || frame.dead || frame.afk) return null;
    if (opportunity.kind === "turnin") {
      if (!live.questPreview) return null;
      const questId = opportunity.step?.questId;
      const point = mapPoint(opportunity);
      if (point && point.mapId !== frame.position?.mapId) return null;
      if (questId && (frame.turnedIn?.includes(questId) || !Array.isArray(frame.questLog) ||
          !frame.questLog.some(quest => quest.id === questId && quest.complete))) return null;
    }
    return opportunity;
  }

  function matchingMapOpportunity(shown, receipt, context) {
    const current = select(receipt, context);
    const expected = mapPoint(shown), point = mapPoint(current);
    return current?.id === shown?.id && expected && point &&
      point.mapId === expected.mapId && point.x === expected.x && point.y === expected.y &&
      ["key", "questId", "npcId", "destination", "evidence"].every(field => current.step[field] === shown.step[field]) ? current : null;
  }

  function markup(opportunity) {
    if (!opportunity) return "";
    return `<section class="live-opportunity" aria-label="Live opportunity">
      <div class="live-opportunity-copy">
        <span class="live-opportunity-source">Live opportunity</span>
        <strong>${esc(opportunity.title)}</strong><p>${esc(opportunity.reason)}</p>
      </div>
      <div class="button-row">
        ${opportunity.canAdd === true ? '<button type="button" class="primary" data-opportunity-action="add">Take this stop</button>' : ""}
        ${mapPoint(opportunity) ? '<button type="button" data-opportunity-action="map" data-opportunity-map>Show on map</button>' : ""}
        <button type="button" class="subtle" data-opportunity-action="dismiss">Not now</button>
      </div>
    </section>`;
  }

  function paint(host, receipt, { context, fallback, onRefresh } = {}) {
    if (!host) return null;
    const opportunity = select(receipt, context?.());
    const html = markup(opportunity);
    const step = opportunity?.step;
    const signature = JSON.stringify([opportunity?.id, step?.key, step?.where, step?.npcId, step?.destination, step?.evidence, html]);
    if (host.opportunitySignature === signature) return opportunity;
    const previousAction = host.contains(document.activeElement) ? document.activeElement.dataset.opportunityAction : null;
    host.opportunitySignature = signature;
    host.hidden = !html;
    host.innerHTML = html;
    if (previousAction) {
      (host.querySelector(`[data-opportunity-action="${previousAction}"]`) || fallback?.())?.focus({ preventScroll: true });
    }
    const status = document.querySelector("#live-opportunity-announcement");
    if (!opportunity) {
      if (status) status.textContent = "";
      return null;
    }
    if (announced !== opportunity.id) {
      announced = opportunity.id;
      if (status) status.textContent = `Live opportunity. ${opportunity.title}`;
    }
    const { profileId } = context();
    const show = host.querySelector("[data-opportunity-map]");
    const dismiss = host.querySelector('[data-opportunity-action="dismiss"]');
    const add = host.querySelector('[data-opportunity-action="add"]');
    const ownsHost = button => button.isConnected && host.opportunitySignature === signature && context()?.profileId === profileId;
    if (show) show.onclick = async () => {
      show.disabled = true;
      try {
        const fresh = await window.backstage.levelingAdvice();
        if (!ownsHost(show)) return;
        const current = matchingMapOpportunity(opportunity, fresh, context());
        if (!current) {
          window.toast?.("This opportunity changed. Check your current plan.");
          onRefresh?.();
          return;
        }
        if (window.WorldMapView?.focusOpportunity(current, profileId) && !document.querySelector("[data-world-map]")) {
          document.querySelector('[data-nav="world-map"]')?.click();
        }
      } catch {
        if (ownsHost(show)) window.toast?.("Could not check this opportunity. Try again.");
      } finally { if (ownsHost(show)) show.disabled = false; }
    };
    let changing = false;
    const change = async action => {
      if (changing) return;
      if (!select(receipt, context())) return;
      changing = true;
      const controls = [add, dismiss, show].filter(Boolean);
      const buttonHadFocus = controls.includes(document.activeElement);
      for (const control of controls) control.disabled = true;
      try {
        const changed = await window.backstage.adventureOpportunity(opportunity.id, action);
        if (changed === true) {
          if (ownsHost(dismiss)) {
            paint(host, null, { context, fallback, onRefresh });
            if (buttonHadFocus && document.activeElement === document.body) fallback?.()?.focus({ preventScroll: true });
          }
          window.dispatchEvent(new CustomEvent("bf-planner-changed", { detail: { profileId, opportunityId: opportunity.id, added: action === "add" } }));
        } else if (ownsHost(dismiss)) {
          window.toast?.("This opportunity changed. Check your current plan.");
          onRefresh?.();
        }
      } catch {
        if (ownsHost(dismiss)) window.toast?.("Could not change this opportunity. Try again.");
      } finally {
        changing = false;
        if (ownsHost(dismiss)) for (const control of controls) control.disabled = false;
      }
    };
    dismiss.onclick = () => change("dismiss");
    if (add) add.onclick = () => change("add");
    return opportunity;
  }

  function living(receipt, {profileId, pending, discovery, live}) {
    const scene = receipt?.living;
    const frame = live?.frame;
    if ((scene?.expires && Date.now() >= scene.expires) || !profileId || receipt?.profileId !== profileId || pending || discovery || !scene?.live || scene.quiet ||
        live?.signal !== "live" || live.liveProfileId !== profileId || !frame || frame.combat || frame.afk || frame.dead ||
        frame.resting || frame.inInstance || !live.questPreview || !Array.isArray(frame.questLog) ||
        frame.position?.mapId !== scene.mapId) return null;
    const id = scene.leaving?.questId;
    if (scene.trip && (!frame.questLog.some(q=>q.id===scene.trip.questId && q.complete===scene.trip.ready) || frame.turnedIn?.includes(scene.trip.questId))) return null;
    if (id && (frame.turnedIn?.includes(id) || (scene.leaving.kind==="pickup"
      ? frame.questLog.some(q=>q.id===id) : !frame.questLog.some(q => q.id === id && q.complete)))) return null;
    return scene;
  }

  return { living, mapPoint, matchingMapOpportunity, select, markup, paint };
})();
