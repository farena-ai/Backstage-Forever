"use strict";

window.CampaignView = (() => {
  const destinations = new Set(["preparation", "ledger-gold", "attunements", "characters"]);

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

  function render(model, { esc, compact = false } = {}) {
    if (!model?.next || typeof esc !== "function") return "";
    const { next, outlook, supplies } = model;
    const details = !compact && (outlook.length || supplies.length)
      ? `<details class="campaign-details"><summary data-interaction-key="campaign-outlook">Supplies and what comes next</summary>
      ${supplies.length ? `<ul class="campaign-materials">${supplies.map(row => material(row, esc)).join("")}</ul>` : ""}
      ${outlook.length ? `<ul class="campaign-outlook">${outlook.map(item => `<li><strong>${esc(item.title)}</strong><p>${esc(item.detail)}</p>${handoff(item.action, esc, false)}</li>`).join("")}</ul>` : ""}</details>`
      : "";
    return `<section class="campaign-card${compact ? " campaign-compact" : ""}" aria-label="Campaign outlook" data-campaign-owner="${esc(model.profileId)}">
      <div class="campaign-copy"><span class="campaign-evidence">${esc(next.evidence)}</span>
      <h3>${esc(next.title)}</h3><p>${esc(next.detail)}</p></div>
      <div class="campaign-action">${handoff(next.action, esc, true)}</div>${details}</section>`;
  }

  return { render, handleHandoff };
})();
