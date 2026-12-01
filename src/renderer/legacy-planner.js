"use strict";

window.LegacyRoster = (() => {
  const KEY = "bf-legacy-roster-v1";
  const perks = LegacyPlan.LEGACY_PERKS;
  let getState, esc, open = false;

  function read() {
    try {
      const value = JSON.parse(localStorage.getItem(KEY));
      if (value && typeof value === "object") return value;
    } catch {}
    return {};
  }

  function clear(id) {
    try {
      if (!id) { localStorage.removeItem(KEY); return; }
      const saved = read();
      if (saved.profiles) delete saved.profiles[id];
      for (const key of Object.keys(saved.assignments || {})) {
        if (saved.assignments[key] === id) delete saved.assignments[key];
      }
      localStorage.setItem(KEY, JSON.stringify(saved));
    } catch {}
  }

  const numeric = (value, max) => Number.isSafeInteger(value) && value >= 0 && value <= max ? value : null;
  function content(state) {
    const saved = read();
    const plan = LegacyPlan.legacyPlan(state.profiles, saved);
    const active = state.profiles.find(p => p.id === state.activeProfileId);
    const own = saved.profiles?.[active?.id] || {};
    const earned = numeric(saved.earned, 999);
    const spent = numeric(own.spent, 999);
    const budget = LegacyPlan.legacyBudget(earned, spent || 0);
    const milestones = rows => rows.map(row => {
      const label = row.target === undefined ? row.name : `${row.name} ${row.target}`;
      const hint = row.reached ? "Roster reaches threshold · confirm in WoW" : row.remaining == null ? "Check progress in WoW" : `${row.remaining} to go on ${row.candidate.name}`;
      return `<li><strong>${esc(label)}</strong><small>${esc(hint)}</small><label>Assign ${esc(label)}<select aria-label="Assign ${esc(label)}" data-legacy-assign="${esc(row.key)}"><option value="">Best candidate</option>${row.candidates.map(p => `<option value="${esc(p.id)}"${row.assigned?.id === p.id ? " selected" : ""}>${esc(p.name)}${p.value === undefined ? "" : ` · ${p.value}`}</option>`).join("")}</select></label><label class="check-label"><input type="checkbox" data-legacy-confirm="${esc(row.key)}"${row.confirmed ? " checked" : ""}> Confirmed in WoW</label></li>`;
    }).join("") || '<li>No matching character data has been saved.</li>';
    function perk(slot, index) {
      const selected = perks[numeric(own[slot], perks.length - 1) ?? index];
      return `<label>${slot === "first" ? "First perk" : "Compare with"}<select data-legacy-value="${slot}">${perks.map((p, i) => `<option value="${i}"${p === selected ? " selected" : ""}>${esc(p.name)} · ${esc(p.tree)}</option>`).join("")}</select></label><p>${esc(selected.effect)}</p>`;
    }
    return `<div class="bf-legacy-body"><p>Ranked by saved levels and crafting skill. Confirm your Battle.net account’s unlocks in WoW’s Legacy panel. Assign the other challenges and mark them when WoW confirms them.</p><div class="bf-legacy-budget"><label>Account points earned<input type="number" min="0" max="999" step="1" data-legacy-value="earned" value="${earned ?? ""}"></label>${active ? `<label>${esc(active.name)}’s points spent<input type="number" min="0" max="999" step="1" data-legacy-value="spent" value="${spent ?? ""}"></label>` : ""}<p><strong>${plan.confirmedCount}</strong> milestones confirmed here${active && earned !== null && spent !== null ? ` · ${budget.remaining} available for this character under the launch cap` : ""}</p></div>${active ? `<details><summary>Compare perks for ${esc(active.name)}</summary><div class="bf-legacy-budget"><div>${perk("first", 0)}</div><div>${perk("second", 7)}</div></div><p>Check the live tree for rank costs, prerequisites, and the current ruleset before spending.</p></details>` : ""}<details><summary>Class milestones</summary><ul>${milestones(plan.levels)}</ul></details><details><summary>Primary crafting milestones</summary><ul>${milestones(plan.crafts)}</ul></details>${plan.other.map(group => `<details><summary>${esc(group.category)} challenges</summary><ul>${milestones(group.entries)}</ul></details>`).join("")}<button type="button" class="subtle" data-link="legacyGuide">Read Blizzard’s Legacy guide</button></div>`;
  }

  function init({ root, state, escape }) {
    getState = state;
    esc = escape;
    root.addEventListener("toggle", e => {
      if (e.target.matches?.("[data-legacy-roster]")) open = e.target.open;
    }, true);
    root.addEventListener("change", e => {
      const control = e.target;
      const card = control.closest?.("[data-legacy-roster]");
      if (!card) return;
      const state = getState();
      const saved = read();
      const { legacyConfirm, legacyAssign, legacyValue } = control.dataset;
      if (legacyConfirm) {
        const set = new Set(saved.confirmed || []);
        if (control.checked) set.add(legacyConfirm); else set.delete(legacyConfirm);
        saved.confirmed = [...set];
      } else if (legacyAssign) {
        saved.assignments = { ...saved.assignments, [legacyAssign]: control.value };
      } else if (legacyValue) {
        const value = control.value === "" ? null : numeric(Number(control.value), 999);
        if (legacyValue === "earned") saved.earned = value;
        else if (state.activeProfileId) {
          const id = state.activeProfileId;
          saved.profiles = { ...saved.profiles, [id]: { ...saved.profiles?.[id], [legacyValue]: value } };
        }
      } else return;
      try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { window.toast?.("The Legacy planner could not save your change."); return; }
      const body = card.querySelector(".bf-legacy-body");
      const expanded = [...body.querySelectorAll("details")].map(node => node.open);
      const field = Object.keys(control.dataset)[0];
      const index = [...body.querySelectorAll("input, select")].findIndex(node => node.dataset[field] === control.dataset[field]);
      body.outerHTML = content(state);
      card.querySelectorAll(".bf-legacy-body details").forEach((node, i) => { node.open = expanded[i] === true; });
      const fields = [...card.querySelectorAll("input, select")];
      (fields.find(node => node.dataset[field] === control.dataset[field]) || fields[index])?.focus({ preventScroll: true });
    });
  }

  const markup = state => `<details class="panel bf-legacy" data-legacy-roster${open ? " open" : ""}><summary>Legacy roster planner</summary>${content(state)}</details>`;
  return { init, markup, clear };
})();
