"use strict";

(() => {
  const LABELS = {
    disconnected: "Connect Forever", "not-installed": "Ready to install", installed: "Installed",
    current: "Up to date", update: "Update available", newer: "Newer version installed",
    unrecognized: "Review existing files", "unknown-build": "Forever build is unavailable",
    "unsupported-build": "Waiting for a compatible release",
  };
  const ICONS = {questie: "✦", gathermate2: "❧", auctionator: "◈", tomtom: "➶"};
  let app, busy = false;
  let nextRefresh = 0;
  let section;

  function markup() {
    return '<details class="panel partner-addons" data-partner-addons data-living-disclosure="partner-addons"><summary><span class="partner-seal" aria-hidden="true">✦</span><span><strong>Addons for Forever</strong><small>Find, install, and update compatible addons.</small></span></summary><div class="partner-addons-body"><div class="partner-addons-bar"><p>Close WoW before installing an addon. Your saved addon settings stay in place.</p><div class="actions"><button type="button" data-partner-check disabled>Check for updates</button><button type="button" class="primary" data-partner-update-all disabled>Update installed addons</button></div></div><p data-partner-status role="status" aria-live="polite"></p><div class="partner-addon-list" data-partner-output></div></div></details>';
  }

  function visible() {
    return app?.active() && app.root.querySelector("[data-partner-addons]");
  }

  function focusCurrent(output) {
    const before = document.activeElement;
    const key = before?.dataset?.partnerInstall || before?.dataset?.partnerSource;
    if (!key || !output.contains(before)) return () => {};
    const same = control => (control.dataset.partnerInstall || control.dataset.partnerSource) === key;
    const action = before.dataset.partnerInstall ? "[data-partner-install]" : "[data-partner-source]";
    return () => {
      const exact = [...output.querySelectorAll(action)].find(same);
      const source = [...output.querySelectorAll("[data-partner-source]")].find(same);
      (exact || source)?.focus({ preventScroll: true });
    };
  }

  function paint(host, brief) {
    const { esc } = app;
    const output = host.querySelector("[data-partner-output]");
    const restoreFocus = focusCurrent(output);
    host.querySelector("[data-partner-check]").disabled = !brief.connected || !brief.supported;
    host.querySelector("[data-partner-update-all]").disabled = !brief.addons.some(addon =>
      addon.installed && addon.status === "update" && addon.canInstall);
    output.innerHTML = (brief.addons || []).map(item => {
      const label = item.offline && !item.installed ? "Publisher check unavailable" : (!item.direct && !item.installed ? "Get from publisher" : LABELS[item.status]);
      const version = [item.installed && "Installed " + item.installed, item.dependency && "QuestieDB " + item.dependency,
        item.latest && item.latest !== item.installed && "Available " + item.latest].filter(Boolean).join(" · ");
      const install = item.canInstall ? '<button type="button" class="primary" data-partner-install="' + esc(item.id) + '">' + (item.status === "update" ? "Update" : "Install") + '</button>' : "";
      return '<article class="partner-addon-row" data-partner-state="' + esc(item.status) + '"><span class="partner-addon-icon" aria-hidden="true">' + (ICONS[item.id] || "✦") +
        '</span><div class="partner-addon-summary"><h3>' + esc(item.name) + '</h3><p>' + esc(item.description) +
        '</p><small>' + esc(item.publisher) + (version ? ' · ' + esc(version) : '') + '</small></div><div class="partner-addon-controls"><span class="partner-addon-status">' +
        esc(label || "") + '</span><div class="actions">' + install + '<button type="button" data-partner-source="' + esc(item.id) + '">Publisher</button></div></div></article>';
    }).join("");
    restoreFocus();
  }

  async function refresh(check = false) {
    const host = visible();
    if (!host?.open || busy) return;
    const ticket = ++nextRefresh;
    try {
      const data = await (check ? app.api.partnerAddonsCheck() : app.api.partnerAddonsStatus());
      if (ticket === nextRefresh && host.isConnected && visible() === host) paint(host, data);
    } catch {
      if (ticket === nextRefresh && host.isConnected && visible() === host) show(host, "Addon information is temporarily unavailable.");
    }
  }

  function show(host, message = "") {
    if (host?.isConnected) host.querySelector("[data-partner-status]").textContent = message;
  }

  async function run(event) {
    const button = event.target.closest?.("[data-partner-check], [data-partner-update-all], [data-partner-install], [data-partner-source]");
    const host = visible();
    if (!button || !host?.open || busy || button.disabled) return;
    const id = button.dataset.partnerInstall;
    const updateInstalled = button.dataset.partnerUpdateAll === "";
    const source = button.dataset.partnerSource;
    if (source) {
      try { await app.api.partnerAddonSource(source); }
      catch { show(host, "Could not open the publisher."); }
      return;
    }
    busy = true;
    nextRefresh++;
    host.setAttribute?.("aria-busy", "true");
    const installing = id || updateInstalled;
    show(host, updateInstalled ? "Updating installed addons…" : id ? "Verifying and preparing publisher files…" : "Checking publisher releases…");
    try {
      const result = updateInstalled ? await app.api.partnerAddonsUpdateInstalled()
        : id ? await app.api.partnerAddonInstall(id) : await app.api.partnerAddonsCheck();
      if (visible() === host) {
        if (installing) show(host, result.message);
        else {
          paint(host, result);
          show(host, result.addons.some(addon => addon.offline)
            ? "Some publisher checks were unavailable. Installed versions are still shown."
            : "Publisher check complete.");
        }
      }
    } catch { if (visible() === host) show(host, "Could not complete the addon action. Try again."); }
    finally {
      busy = false;
      host.removeAttribute?.("aria-busy");
      if (installing || visible() !== host) await refresh();
    }
  }

  function init(options) {
    app = options;
    app.root.addEventListener("click", run);
    app.root.addEventListener("toggle", event => {
      if (event.target === visible() && event.target.open && event.target !== section) {
        section = event.target;
        void refresh(true);
      }
    }, true);
  }

  window.PartnerAddons = { init, markup, refresh };
})();
