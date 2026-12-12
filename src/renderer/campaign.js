"use strict";

window.CampaignView = (() => {
  const destinations = new Set(["preparation", "ledger", "ledger-gold", "attunements", "characters", "dungeons", "company", "now"]);

  function handoff(action, esc, primary) {
    if (!destinations.has(action?.page)) return "";
    const recipe = action.page === "preparation" && Number.isSafeInteger(action.recipeId) && Number.isSafeInteger(action.skillLineId)
      ? ` data-campaign-recipe="${action.recipeId}" data-campaign-skill="${action.skillLineId}" data-campaign-crafts="${validCount(action.crafts) ? action.crafts : 1}"` : "";
    const legacy = action.page === "characters" ? " data-campaign-legacy" : "";
    return `<button type="button" class="${primary ? "primary" : "subtle"}"${primary ? " data-campaign-primary" : ""} data-nav="${action.page}"${recipe}${legacy}>${esc(action.label)}</button>`;
  }

  const validCount = value => Number.isSafeInteger(value) && value >= 1 && value <= 20;
  const validId = value => Number.isSafeInteger(value) && value >= 1 && value <= 2147483647;
  function handleHandoff(button, profileId, preparation) {
    const card = button.closest?.("[data-campaign-owner]");
    if (!card) return true;
    if (!profileId || card.dataset.campaignOwner !== profileId || !destinations.has(button.dataset.nav)) return false;
    if (!button.dataset.campaignRecipe) return true;
    const recipeId = Number(button.dataset.campaignRecipe);
    const skillLineId = Number(button.dataset.campaignSkill);
    const crafts = Number(button.dataset.campaignCrafts);
    if (button.dataset.nav !== "preparation" || ![recipeId, skillLineId].every(validId) || !validCount(crafts) || !preparation) return false;
    preparation.save(profileId, { recipeId, skillLineId, crafts });
    return true;
  }

  function material(row, esc) {
    const places = row.leads.map(lead => {
      const date = /^[0-9]{4}-[0-9]{2}-[0-9]{2}/.exec(lead.seenAt || "")?.[0];
      const location = lead.own ? "Your bank" : `${lead.name}’s ${lead.place}`;
      return `<li>${esc(location)} · ${lead.complete ? "" : "at least "}${esc(lead.count)}${date ? ` · saved ${esc(date)}` : ""}</li>`;
    });
    const craft = row.craft.length
      ? `<li>From learned recipes. Check the current requirements in WoW.<ol>${row.craft.map(step =>
        `<li>${esc(step.name)} · ${step.attempts} ${step.attempts === 1 ? "attempt" : "attempts"}</li>`).join("")}</ol></li>` : "";
    const methods = row.methods.map(method =>
      `<li><strong>${esc(method.title)}</strong><p>${esc(method.detail)}</p></li>`).join("");
    return `<li><strong>${esc(row.name)}</strong> <span>${row.shortfall === null ? "Shortfall unknown" : `${esc(row.shortfall)} short from saved bags`}</span>${places.length || craft || methods ? `<ul>${places.join("")}${craft}${methods}</ul>` : ""}</li>`;
  }

  function dungeonOutlook(model, { esc, compact = false, planPage = false } = {}) {
    const run = model?.next;
    if (!run) return "";
    const days = run.daysRemaining === 0 ? "Today" : run.daysRemaining === 1 ? "Tomorrow" : `In ${run.daysRemaining} days`;
    const owner = model.owner ? ` data-campaign-owner="${esc(model.owner)}"` : "";
    const button = run.page === "preparation" ? handoff({ ...run.recipe, page: "preparation", label: "Open this recipe" }, esc, true) :
      !["ledger", "dungeons"].includes(run.page) ? "" : `<button type="button" class="primary" data-nav="${run.page}"${run.page === "dungeons" && !run.instanceId.startsWith("forever-")
        ? ` data-campaign-dungeon="${esc(run.instanceId)}"` : ""}>${run.page === "ledger" ? "Review bags and supplies" : "Open Instance Atlas"}</button>`;
    const plan = `<button type="button" class="${button ? "subtle" : "primary"}" data-nav="company" data-campaign-journey="${esc(run.journeyId)}">Review plan</button>`;
    const selected = run.character ? `${esc(run.character)} · ${esc(run.role)}` : "Character missing";
    const switchTo = run.switchProfileId ? `<button type="button" class="subtle" data-nav="now" data-campaign-switch="${esc(run.switchProfileId)}">Show ${esc(run.character)} in BF</button>` : "";
    const upcoming = !compact && model.upcoming.length ? `<details class="campaign-details"><summary>Later dungeon plans</summary><ul class="campaign-outlook">${model.upcoming.map(row =>
      `<li><strong>${esc(row.name)}</strong><p>${esc(row.character || "Character missing")} · ${esc(row.role)} · <time datetime="${esc(row.date)}">${esc(row.date)}</time></p><button type="button" class="subtle" data-nav="company" data-campaign-journey="${esc(row.journeyId)}">Review plan</button></li>`).join("")}</ul></details>` : "";
    return `<section class="campaign-card campaign-dungeon${compact ? " campaign-compact" : ""}" aria-label="Planned dungeon"${owner}>
      <div class="campaign-copy"><span class="campaign-evidence">${days} · <time datetime="${esc(run.date)}">${esc(run.date)}</time> · ${selected}</span><h3>${esc(run.name)}</h3>
      <p><strong>${esc(run.title)}</strong> · ${esc(run.detail)}</p><small class="campaign-evidence">${esc(run.evidence)} · ${run.finished} of ${run.total} prep checks</small></div>
      <div class="campaign-action">${button}${!compact || !button ? plan : ""}${planPage || !compact ? switchTo : ""}</div>${upcoming}</section>`;
  }

  function dungeonForm(model, { esc, field = () => "", value = (_, fallback) => fallback, busy = false } = {}) {
    if (!model?.roster.length) return "";
    const fieldNames = [ "instanceId", "profileId", "date", "role" ];
    const defaults = [ "", model.owner || model.roster[0].id, model.today, "damage" ];
    const selection = Object.fromEntries(fieldNames.map((name, index) => [name, value(name, defaults[index])]));
    const opts = (rows, active) => rows.map(row =>
      `<option value="${esc(row.id)}"${active === row.id ? " selected" : ""}>${esc(row.name)}${row.level ? ` · Level ${esc(row.level)}` : ""}</option>`).join("");
    return `<form class="company-create campaign-dungeon-form" data-company-form="dungeon">
      <div><h2>Plan a dungeon run</h2><p>Choose who is going and when. BF adds preparation checks to Plans.</p></div>
      <label>Dungeon<select name="instanceId" aria-label="Dungeon" required ${field("instanceId")}><option value="" disabled${selection.instanceId ? "" : " selected"}>Choose a dungeon</option>${opts(model.choices, selection.instanceId)}</select></label>
      <label>Character<select name="profileId" aria-label="Character" required ${field("profileId")}>${opts(model.roster, selection.profileId)}</select></label>
      <label>Run date<input type="date" name="date" aria-label="Run date" min="${esc(model.today)}" max="${esc(model.latestDate)}" value="${esc(selection.date)}" required ${field("date")}></label>
      <label>Role<select name="role" aria-label="Role" required ${field("role")}>${opts(model.roles, selection.role)}</select></label>
      <button type="submit" class="primary"${busy ? " disabled" : ""}>Save dungeon plan</button></form>`;
  }

  function render(model, { esc, compact = false } = {}) {
    if (!model || typeof esc !== "function") return "";
    const dungeon = dungeonOutlook(model.dungeon, { esc, compact });
    if (!model.next || (compact && dungeon)) return dungeon;
    const { next, outlook, supplies } = model;
    const details = !compact && (outlook.length || supplies.length)
      ? `<details class="campaign-details"><summary data-interaction-key="campaign-outlook">Supplies and what comes next</summary>
      ${supplies.length ? `<ul class="campaign-materials">${supplies.map(row => material(row, esc)).join("")}</ul>` : ""}
      ${outlook.length ? `<ul class="campaign-outlook">${outlook.map(item => `<li><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p>${handoff(item.action, esc, false)}</li>`).join("")}</ul>` : ""}</details>`
      : "";
    return `${dungeon}<section class="campaign-card${compact ? " campaign-compact" : ""}" aria-label="Campaign outlook" data-campaign-owner="${esc(model.profileId)}">
      <div class="campaign-copy"><span class="campaign-evidence">${esc(next.evidence)}</span>
      <h3>${esc(next.title)}</h3><p>${esc(next.detail)}</p></div>
      <div class="campaign-action">${handoff(next.action, esc, true)}</div>${details}</section>`;
  }

  function beforeLeaving(rows, owner, esc) {
    if (!rows?.length || !owner) return "";
    const icons = {gather:"profession", gear:"upgrade", reward:"chain", craft:"profession", training:"level"};
    const actions = {
      gather: row => `<button type="button" data-departure-find="${esc(row.findId)}">Show my find</button>`,
      gear: () => '<button type="button" data-nav="sheet">Compare gear</button>',
      training: () => '<button type="button" data-living-jump="train">See training</button>',
      reward: row => validId(row.questId) ? `<button type="button" data-quest-open="${row.questId}">See rewards</button>` : "",
      craft: row => `<div data-campaign-owner="${esc(owner)}">${handoff(row.action,esc,false)}</div>`
    };
    const render = row => {
      if (!Object.hasOwn(icons,row.kind)) return "";
      const art = row.kind === "training" ? "art/badge-level.webp" : "art/moments/" + icons[row.kind] + ".png";
      const stamp = Number.isFinite(row.at) ? new Date(row.at).toLocaleDateString(undefined,{month:"short",day:"numeric",year:"numeric"}) : "";
      return `<div class="departure-item" data-prep-kind="${row.kind}">
        <img src="${art}" alt="" width="44" height="44">
        <div><strong>${esc(row.title)}</strong><p>${esc(row.detail)}${stamp ? ` <small>${row.kind==="gather" ? "Found" : "Saved"} ${esc(stamp)}</small>` : ""}</p></div>
        ${actions[row.kind](row)}
      </div>`;
    };
    return `<section class="departure" data-departure-owner="${esc(owner)}" aria-label="Before you go">
      <h3>Before you go</h3>${render(rows[0])}
      ${rows.length > 1 ? `<details data-living-disclosure="departure"><summary>${rows.length===2 ? "Also worth checking" : "More ideas (" + (rows.length-1) + ")"}</summary>${rows.slice(1).map(render).join("")}</details>` : ""}
    </section>`;
  }

  return { render, handleHandoff, dungeonForm, dungeonOutlook, beforeLeaving };
})();
