"use strict";

window.SoloNoticeView = (() => {
  const ERRORS = {
    unavailable: "Community meetups aren’t available yet. You can still copy a chat message.",
    blocked: "Community meetups are unavailable for this installation.",
    busy: "The board needs a moment before the next request. Try again shortly.",
    gone: "This notice was removed or expired. Refresh to see what’s still available.",
    invalid: "BF couldn’t verify that quest for this character and zone.",
    offline: "Community meetups are offline. You can still copy a chat message.",
  };
  const READABLE_REASONS = { spam: "Spam", harassment: "Harassment", "wrong-objective": "Wrong objective" };
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });

  function mount(section, { profileId, mapId, questId, isCurrent, copy }) {
    if (typeof window.backstage?.soloNotice !== "function" || !profileId || !Number.isSafeInteger(mapId) ||
        mapId < 1411 || mapId > 1458 || mapId === 1414 || mapId === 1415) { section.hidden = true; return; }
    const scope = { profileId, mapId };
    const body = section.querySelector("[data-solo-public-list]");
    const status = section.querySelector("[data-solo-public-status]");
    const consent = section.querySelector("[data-solo-public-consent]");
    const publish = section.querySelector("[data-solo-public-publish]");
    if (!Number.isSafeInteger(questId)) section.querySelector("[data-solo-public-post]").hidden = true;
    const purpose = section.querySelector("[data-meet-purpose]");
    const options=section.querySelector("[data-bounty-options]");
    const activity=section.querySelector("[data-meet-activity]");
    const duration=section.querySelector("[data-meet-duration]");
    const bounty=()=>["bounty","volunteer"].includes(purpose?.value);
    for(const input of [purpose,activity,duration])input?.addEventListener("change",()=>{
      consent.checked=false;
      options.hidden=!bounty();
      section.querySelector("[data-meet-consent]").textContent="Share my character name, realm, faction, quest, zone and meetup type"+
        (bounty()?", activity and five-level range for "+duration.value:" for 20")+" minutes.";
      syncPublish();
    });
    const caption = row => row.activity?window.SocialProgress.caption(row)+" · "+row.title:(row.purpose==="mentor"?"Mentor available · ":row.purpose==="learner"?"Help requested · ":"")+row.title;
    const watch = section.querySelector("[data-watch-zone]");
    watch?.addEventListener("click", () => {
      if (isCurrent()) status.textContent = window.SocialProgress.watch(scope);
    });
    let pending = false, expiry = null;

    function show(view) {
      clearTimeout(expiry);
      body.replaceChildren();
      if (view.mine) {
        const mine = el("div", "");
        mine.className = "solo-notice-row";
        mine.append(el("strong", `Your notice · ${caption(view.mine)}`),
          control("Remove my notice", () => run("remove", { id: view.mine.id })));
        body.append(mine);
      }
      for (const row of view.notices) {
        const panel = el("article", "");
        panel.className = "solo-notice-row";
        panel.append(el("strong", caption(row)), el("p", `Whisper ${row.contact} · ${row.realm}`));
        const actions = el("div", "");
        actions.className = "actions";
        actions.append(
          control("Copy whisper", async () => {
            if (!isCurrent() || row.expiresAt<=Date.now()) return;
            const text = window.SoloHandoffModel.chatText(row.activity?window.SocialProgress.invitation(row):row.purpose==="mentor" ? `Could you show me how to do ${row.title}?` : row.purpose==="learner" ? `Would you like help with ${row.title}?` : `Hi, are you still looking for company for ${row.title}?`);
            if (text) status.textContent = await copy(`/w ${row.contact} ${text}`);
          }),
          control("Hide", () => run("dismiss", { id: row.id }, () =>
            show({ ...view, notices: view.notices.filter(other => other.id !== row.id) }))),
        );
        const options = el("details", "");
        const reason = el("select", "");
        reason.setAttribute("aria-label", "Reason for report");
        for (const [value, title] of Object.entries(READABLE_REASONS))
          reason.append(Object.assign(el("option", title), { value }));
        options.append(el("summary", "Block or report"), control("Block this player", () => run("block", { id: row.id })),
          reason, control("Report to moderators", () => run("report", { id: row.id, reason: reason.value })));
        if(row.purpose && !row.activity) panel.append(el("p","Once grouped, use /bf mentor Name in WoW. The other player can accept with /bf mentor accept."));
        panel.append(actions, options);
        body.append(panel);
      }
      if (!view.notices.length) body.append(el("p", "No other open quest meetups in this zone."));
      const times = [view.mine, ...view.notices].filter(Boolean);
      if (times.length) expiry = setTimeout(() => {
        if (!section.isConnected || !isCurrent()) return;
        const at = Date.now();
        show({ mine: view.mine?.expiresAt > at ? view.mine : null, notices: view.notices.filter(row => row.expiresAt > at) });
      }, Math.max(0, Math.min(...times.map(row => row.expiresAt)) - Date.now()) + 50);
    }

    function control(text, action) {
      const button = el("button", text);
      button.type = "button";
      button.addEventListener("click", action);
      return button;
    }

    async function run(action, extra = {}, apply = show) {
      if (pending || !isCurrent()) return;
      pending = true;
      section.setAttribute("aria-busy", "true");
      status.textContent = "Checking community meetups…";
      try {
        const view = await window.backstage.soloNotice(action, { ...scope, ...extra });
        if (!section.isConnected || !isCurrent()) return;
        if (view.status === "ok") {
          window.SocialProgress?.refresh(scope,action,view);
          apply(view);
          if (action === "publish") { consent.checked = false; syncPublish(); }
          status.textContent = ({
            publish: "Your notice is visible for "+(extra.minutes||20)+" minutes.", remove: "Your notice was removed.",
            block: "Future notices from this player are hidden.", report: "Report sent to moderators.",
            dismiss: "Notice hidden on this PC.", browse: "Meetups refreshed.",
          })[action];
        } else {
          status.textContent = ERRORS[view.status] || ERRORS.offline;
        }
      } catch {
        if (section.isConnected && isCurrent()) status.textContent = ERRORS.offline;
      } finally {
        pending = false;
        section.setAttribute("aria-busy", "false");
      }
    }

    function syncPublish() { publish.disabled = !consent.checked; }

    consent.addEventListener("change", syncPublish);
    publish.addEventListener("click", () => {
      if (consent.checked) run("publish", { consent: true, questId, ...(purpose?.value ? {purpose:purpose.value} : {}), ...(bounty()?{activity:activity.value,minutes:Number(duration.value)}:{}) });
    });
    section.querySelector("[data-solo-public-browse]").addEventListener("click", () => run("browse"));
    syncPublish();
    return () => clearTimeout(expiry);
  }

  return { mount };
})();
