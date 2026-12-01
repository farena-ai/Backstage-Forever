"use strict";
window.Director = (() => {
  let host,guard,generation=0,pending=false,error="",painting=false,view=null,focusRevision=0;
  const active=()=>host?.active();
  const esc=value=>host.esc(value);
  const discoveryEnabled=()=>host.discoveryEnabled?.() === true;
  const renderContext=()=>JSON.stringify([host.profileId()??null,generation,discoveryEnabled()]);
  const controls=()=>[...host.root.querySelectorAll('[data-director] summary[data-interaction-key],[data-director] [data-plan-option],[data-director] [data-director-start],[data-director] [data-nav]')];
  const controlKey=n=>n?.dataset.interactionKey?"summary:"+n.dataset.interactionKey:n?.dataset.planOption?"option:"+n.dataset.planOption:n?.dataset.directorControl?"action:"+n.dataset.directorControl:n?.dataset.nav?"nav:"+n.dataset.nav:null;
  function beginRender(){
    const node=host.root.querySelector("[data-director]");
    view=null;
    if(active()&&node?.dataset.directorContext===renderContext()){
      const nodes=controls(),focused=nodes.find(n=>n===document.activeElement);
      view={generation,profileId:host.profileId(),revision:focusRevision,key:controlKey(focused),disclosures:new Map(nodes.filter(n=>n.tagName==="SUMMARY").map(n=>[controlKey(n),n.parentElement.open]))};
    }
    painting=true;
  }
  function mounted(){
    if(!active()||!view||view.generation!==generation||view.profileId!==host.profileId())return;
    const nodes=controls();
    for(const n of nodes)if(n.tagName==="SUMMARY"&&view.disclosures.has(controlKey(n)))n.parentElement.open=view.disclosures.get(controlKey(n));
    if(view.revision!==focusRevision||!view.key)return;
    const node=nodes.find(n=>controlKey(n)===view.key);
    if(node&&!node.disabled&&(document.activeElement===document.body||!document.activeElement?.isConnected||document.activeElement===node))node.focus({preventScroll:true});
  }
  function endRender(){painting=false;view=null;}
  function invalidate(){generation++;pending=false;error="";view=null;guard?.invalidate();}
  function paint(){
    if(!active()||guard.defer(paint))return;
    const node=host.root.querySelector("[data-director]");
    if(node){beginRender();try{node.outerHTML=panel(host.model());mounted();}finally{endRender();}}
  }
  const hasMap = point => Number.isSafeInteger(point?.mapId) && point.mapId > 0;
  const hasPosition = point => hasMap(point) && [point.x, point.y].every(value => Number.isFinite(value) && value >= 0 && value <= 1);
  const mentionOnly = choice => !choice.destination && (choice.sourceKind === "reference-clue" || choice.referenceDestination?.evidence === "mentioned-in-objective");
  function qualifiedPoint(choice) {
    if (choice.destination) return hasPosition(choice.destination) ? choice.destination : null;
    const point = choice.referenceDestination;
    return choice.sourceKind === "reference" && !mentionOnly(choice) && hasPosition(point) ? point : null;
  }
  function destination(choice, point) {
    if (mentionOnly(choice)) return "Public NPC mention · location clue only; no destination confirmed.";
    if (!point) return "Destination unknown · check your in-game quest log.";
    return `${choice.destination ? "Saved game destination" : "Approximate community location"} · ${point.name || point.text || "Quest position"} · map ${point.mapId} · ${(point.x * 100).toFixed(1)}%, ${(point.y * 100).toFixed(1)}%`;
  }
  function referenceEvidence(choice, target) {
    const point=!choice.destination && (target || (mentionOnly(choice) && choice.referenceDestination));
    const labels={"observed-objective-gain":"Observed objective progress location","observed-turn-in-npc":"Observed turn-in NPC","observed-quest-giver":"Observed quest giver","mentioned-in-objective":"NPC mentioned in objective · clue only"};
    const provenance=choice.knowledge?.provenance;
    return `${point?`<p>${esc(labels[point.evidence]||"Qualified public observation")} · observed through ${esc(point.observedThrough||"unknown date")}</p>`:""}${provenance?`<p>Public reference · build ${esc(provenance.build)} · ${esc(provenance.attribution)}</p>`:""}`;
  }
  function summary(label, ...identity) {
    return `<summary data-interaction-key="${esc(JSON.stringify([host.profileId(), ...identity]))}">${esc(label)}</summary>`;
  }
  function questHint(choice) {
    if (choice.questPhaseLive) return choice.kind === "turn-in" ? "Ready to turn in according to your live quest log." : "Look for the unfinished objectives in your live quest log.";
    if (choice.kind === "turn-in") return "Ready to turn in according to your saved log.";
    const count = choice.objectives?.filter(objective => !objective.done).length;
    if (count === 1) return "Your saved log shows one unfinished objective.";
    if (count > 1) return `Your saved log shows ${count} unfinished objectives.`;
    return "Look for the unfinished objectives in your quest log.";
  }
  function direction(point, here) {
    if (!point || !hasPosition(here) || here.mapId !== point.mapId) return null;
    const dx = point.x - here.x, dy = point.y - here.y;
    if (Math.hypot(dx, dy) < 0.01) return null;
    // Map y grows southward. This is a bearing, regardless of obstacles on the map.
    const degrees = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    const names = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"];
    return names[Math.round(degrees / 45) % names.length];
  }
  function discovery(choice, character) {
    const point = qualifiedPoint(choice), bearing = direction(point, character?.location);
    const evidenceLabel = point ? choice.destination ? "Reveal saved target" : "Reveal approximate location" : "Location evidence";
    const targetIdentity = point ? [choice.kind, choice.sourceKind, point.mapId, point.x, point.y, point.name || point.text || null] : [];
    const position = character?.locationLive ? "current position" : "saved position";
    const directions = bearing ? `<details>${summary("Reveal direction", choice.questId, "quest-direction", ...targetIdentity)}<p>The ${choice.destination ? "saved target" : "approximate observation"} lies ${esc(bearing)} of your ${position} in a straight line.</p></details>` : "";
    const saved = choice.source?.observedAt ? `<p>Saved ${esc(CommandCenter.savedTime(choice.source.observedAt))}.</p>` : "";
    return `<details>${summary("Discovery Mode", choice.questId, "quest-hint")}<p>${esc(questHint(choice))}</p>${directions}<details>${summary(evidenceLabel, choice.questId, "quest-evidence", ...targetIdentity)}<p>${esc(destination(choice, point))}</p>${referenceEvidence(choice, point)}${saved}${choice.knowledge?.status === "conflict" ? '<p>The reference differs from the current game title. Game observations take priority.</p>' : ""}</details></details>`;
  }
  function choiceCard(choice,primary=false,index=0,character=null) {
    const phase = choice.kind === "turn-in" ? "◆ Ready to turn in" : choice.questPhaseLive ? "◇ Active objectives" : "◇ Saved objectives";
    const source = choice.questPhaseLive ? "Live quest log" : choice.sourceKind === "reference" ? "Qualified public reference" : mentionOnly(choice) ? "Public reference clue" : "Game snapshot";
    return `<article class="director-choice ${primary?"director-primary":"director-alternative"}" data-director-choice ${primary?"data-director-primary":""}><span class="director-priority">${primary?"01 · YOUR NEXT ACTION":`${String(index+2).padStart(2,"0")} · ANOTHER PATH`}</span><h3>${esc(choice.title)}</h3><p class="director-reason">${esc(choice.reason)}</p><div class="director-source">${phase} · ${source}</div>${discovery(choice,character)}</article>`;
  }
  function routeTradeoff(choice, other, character) {
    const here = character?.location, live = character?.locationLive;
    const target = qualifiedPoint(choice), otherTarget = qualifiedPoint(other);
    if (!target) return "Destination and route unknown.";
    const source = choice.destination ? "The saved target" : "The approximate observation";
    if (!hasMap(here)) return `${source} is available. Your saved map and route are unknown.`;
    if (target.mapId !== here.mapId) return `${source} is on a different map. The route is unknown.`;
    const sameMap = live ? "on the same map as your current position" : "on the same saved map";
    const difference = choice.distance - other.distance;
    const relative = otherTarget?.mapId === here.mapId && Number.isFinite(choice.distance) && Number.isFinite(other.distance) && Math.abs(difference) > 1e-6
      ? ` It is ${difference < 0 ? "closer to" : "farther from"} your ${live ? "current" : "saved"} position in a straight line.` : "";
    return `${source} is ${sameMap}.${relative} The route is unknown.`;
  }
  function comparisonRequirements(choice, character) {
    const knowledge = choice.knowledge?.status === "match" ? choice.knowledge : null;
    const record = knowledge?.record;
    const facts = [];
    if (Number.isInteger(record?.minLevel) && record.minLevel > 0) {
      const level = Number.isInteger(character?.level) ? ` · saved level ${character.level}` : " · saved level unknown";
      facts.push(`<li>Reference minimum level ${esc(record.minLevel)}${esc(level)}</li>`);
    }
    if (record?.sides?.length) {
      const faction = character?.faction ? ` · saved faction ${character.faction}` : " · saved faction unknown";
      facts.push(`<li>Reference reports ${esc(record.sides.join(" / "))}${esc(faction)}</li>`);
    }
    const required = knowledge?.prerequisites?.find(fact => fact.kind === "needs")?.quests ?? [];
    const prerequisites = required.map(quest => {
      const completion = quest.done === true ? "completed in saved history" : quest.done === false ? "completion absent from saved history" : "completion unknown";
      return `<li>Reported prerequisite ${esc(quest.title)} · ${completion}</li>`;
    });
    if (discoveryEnabled() && prerequisites.length) {
      const eligibility = facts.length ? `<ul>${facts.join("")}</ul>` : "<p>Reference eligibility is unknown.</p>";
      const identity = required.map(quest => [quest.title, quest.done]);
      return `${eligibility}<details>${summary("Reveal prerequisites", choice.questId, "what-if-prerequisites", identity)}<ul>${prerequisites.join("")}</ul></details>`;
    }
    facts.push(...prerequisites);
    return facts.length ? `<ul>${facts.join("")}</ul>` : "<p>Reference eligibility and prerequisites are unknown.</p>";
  }
  function whatIf(model) {
    const primary = model.primary;
    const alternatives = (model.alternatives || []).filter(choice => choice.questId !== primary.questId);
    const alternative = alternatives.find(choice => choice.kind !== primary.kind) || alternatives[0];
    const heading = summary("What-if planning", primary.questId, alternative?.questId ?? null, "what-if");
    if (!alternative) return `<details class="director-private">${heading}<p>Two ${model.liveQuestLog ? "live" : "saved"} quest choices are needed to compare.</p></details>`;
    const option = (choice, other) => `<li><strong>${esc(choice.title)}</strong><p>${esc(questHint(choice))} ${esc(routeTradeoff(choice, other, model.character))}</p>${comparisonRequirements(choice, model.character)}</li>`;
    return `<details class="director-choice director-private">${heading}<ol>${option(primary, alternative)}${option(alternative, primary)}</ol><p>Both choices are in your ${model.liveQuestLog ? "live quest log" : "saved log"}. Other eligibility and prerequisite details may be unknown.</p></details>`;
  }
  function panel(model) {
    const selected=host.options(),available=Boolean(model?.session?.available),primary=model?.primary;
    const live = model?.liveQuestLog;
    const sessionNote = available ? `Tracks up to ${{15:1,30:2,60:3}[selected.minutes]} saved quest choices · opens Plans`
      : live ? "Tracking becomes available when these choices match your last save" : "Saved actionable addon quests required";
    const session=`<div class="director-session">${CommandCenter.controls(selected,esc)}<div class="director-action"><button class="primary" data-director-start data-director-control="start" ${available&&!pending?"":"disabled"}>${pending?"Saving quest session…":"Start quest session"}</button><small>${sessionNote}</small></div></div>`;
    const title = primary ? "Pick quests for this session" : live ? "No matching live quest choices"
      : model?.status === "empty" ? "No quest choices yet" : "Quest choices appear after your first save";
    const empty = `<div class="director-empty"><p>${esc(model?.headline || "Open a character or connect a saved game snapshot to see your next quest choices.")}</p><p>${live ? "" : "Quest choices come from your saved quest log. "}You can still write your own checklist in Plans.</p><button data-nav="company">Plan it yourself in Plans →</button></div>${session}`;
    const choices = primary ? `<div class="director-choices"><div class="director-main">${choiceCard(primary,true,0,model.character)}${session}</div><div class="director-alternatives">${(model.alternatives||[]).map((c,i)=>choiceCard(c,false,i,model.character)).join("")}</div></div>${whatIf(model)}` : empty;
    const freshness = model?.freshness?.message || (live ? "Quest status comes from the live log. Targets use saved or qualified public evidence." : "Desktop choices reflect your last saved game snapshot.");
    return `<section class="director" data-director data-director-context="${esc(renderContext())}" aria-label="Adventure Director"><header class="director-heading"><div><span class="eyebrow">Quest session</span><h2>${title}</h2></div><span class="director-compass" aria-hidden="true">✧</span></header>${choices}${error?`<div class="director-error" role="alert"><p>${esc(error)}</p><button data-director-start data-director-control="retry">Retry quest session</button></div>`:""}${model?.preparation?`<p class="director-preparation">◈ ${esc(model.preparation.message)}</p>`:""}${model?.privateGoals?.length?`<details class="director-private">${summary(`${model.privateGoals.length} private ${model.privateGoals.length===1?"goal":"goals"} · only on this computer`,"private-goals")}<ul>${model.privateGoals.map(g=>`<li>${esc(g.text)}</li>`).join("")}</ul><p>These previews are never added to Explain my plan or tracked quest steps.</p></details>`:""}<p class="director-footnote">${esc(freshness)} You choose every action. Session length limits how many choices are tracked.</p></section>`;
  }
  async function start() {
    if(pending||!active()||!host.model()?.session?.available)return;
    const token=generation,id=host.profileId(),options={...host.options()};
    const valid=()=>token===generation&&active()&&id===host.profileId();
    pending=true;error="";
    // Disable the actual pressed node; defer replacement until physical dispatch ends.
    host.root.querySelectorAll("[data-director-start]").forEach(node=>{node.disabled=true;node.textContent="Saving quest session…";});
    try {
      const result=await host.mutate(id,options,valid);
      if(result&&valid())host.open(result);
    }catch{
      if(valid())error="This quest session could not be saved. Your existing plans are safe. Try again.";
    }finally{if(valid()){pending=false;paint();}}
  }
  function init(options) {
    host=options;guard=InteractionGuard.create({root:host.root,active,painting:()=>painting});
    document.addEventListener("focusin",event=>{if(active()&&!painting&&event.target!==document.body)focusRevision++;});
    document.addEventListener("pointerdown",()=>{if(active()&&!painting)focusRevision++;},true);
    document.addEventListener("keydown",event=>{if(active()&&!painting&&event.key==="Tab")focusRevision++;},true);
    host.root.addEventListener("click",event=>{if(event.target.closest("[data-director-start]"))start();});
  }
  return {init,panel,paint,invalidate,beginRender,mounted,endRender,deferRender:callback=>guard?.defer(callback,"root")||false,deferPaint:callback=>guard?.defer(callback,"guidance")||false};
})();
