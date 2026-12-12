"use strict";
// A local reminder for a player-arranged session. No remote membership or persistence.
window.TeamUp = (() => {
  let host, session, timer;
  function stop() {
    clearTimeout(timer);
    session = null;
    host.root.querySelector("[data-team-up]")?.replaceChildren();
  }
  function sync() {
    clearTimeout(timer);
    const s = session;
    if (!s) return;
    const remaining = s.end - Date.now();
    if (remaining <= 0 || remaining > s.duration || s.owner !== host.owner()) return stop();
    timer = setTimeout(sync, Math.min(remaining, 60000));
    const el = host.root.querySelector("[data-team-up]");
    if (!el) return;
    const status = window.LiveLink?.status?.();
    const frame = status?.signal === "live" && status.liveProfileId === s.id ? status.frame : null;
    if (frame?.combat || frame?.dead) { el.replaceChildren(); return; }
    let stage = "";
    if (s.questId && frame && status.questPreview) {
      const quest = frame.questLog?.find(q=>q.id===s.questId);
      if (frame.turnedIn?.includes(s.questId)) stage = "You turned it in. Check on your partner.";
      else if (quest?.complete) stage = "You’re ready. Check whether your partner needs help.";
      else if (quest) stage = "Still in your live log.";
    }
    if (!el.firstChild || el.dataset.step !== String(s.index)) {
      el.dataset.step = String(s.index);
      el.innerHTML = `<section class="bf-path team-up"><div><h3>Team up · ${host.esc(s.title)}</h3>
        <p><b data-team-time></b> · Your checklist · ${s.index+1} of ${s.steps.length}</p>
        <p>${host.esc(s.steps[s.index])} <span data-team-stage></span></p></div>
        <button type="button" data-team-next>${s.index===s.steps.length-1?"Finish":"Next step"}</button>
        <button type="button" class="subtle" data-team-end>End early</button></section>`;
    }
    const label = Math.ceil(remaining/60000)+" min left";
    const clock = el.querySelector("[data-team-time]"), note = el.querySelector("[data-team-stage]");
    if(clock.textContent!==label)clock.textContent=label;
    if(note.textContent!==stage)note.textContent=stage;
  }
  function start(id, title, minutes, questId, activity) {
    sync();
    if (session) return host.notify("End your current team-up before starting another.");
    const owner = host.owner();
    if (!owner || id !== host.profileId() || ![15,30,45,60].includes(minutes)) return;
    const duration = minutes*60000;
    const goal = questId ? "Compare quest progress and help with unfinished objectives." :
      ["Pick a quest you both have.", "Agree on who needs which materials.", "Choose a landmark and a return route.",
       "Confirm roles and check dungeon access.", "Ask your mentor to demonstrate one step, then try it yourself.",
       "Let the new player lead and offer help on the next step."][activity];
    session = { owner,id,title,questId,duration,end:Date.now()+duration,index:0,
      steps:["Agree on a meeting point in chat.",goal,"Check everyone’s progress before splitting up."] };
    sync();
    host.root.querySelector("[data-team-up]")?.scrollIntoView({block:"nearest"});
  }
  function init(value) {
    host = value;
    host.root.addEventListener("click",event=>{
      const button = event.target.closest("[data-team-next],[data-team-end]");
      if (!button || !session || !button.closest("[data-team-up]")) return;
      const move = button.hasAttribute("data-team-next");
      if (!move || session.owner!==host.owner() || Date.now()>=session.end || ++session.index>=session.steps.length) return stop();
      sync();
      host.root.querySelector("[data-team-next]")?.focus({preventScroll:true});
    });
    window.addEventListener("bf-live-status",sync);
  }
  return {init,start,sync};
})();
