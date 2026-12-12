"use strict";
// Local display choices and reviewed text only; all saved facts and writes stay main-owned.
window.Party = (() => {
  const roles={unspecified:["◇","Choose together","No role selected"],tank:["⬡","Hold the line","Tank"],healer:["✧","Keep hope alive","Healer"],damage:["⚔","Bring the thunder","Damage"]};
  let host,guard,model=null,signature="",contextSignature="",generation=0,read=0,loading=false,pending=false,error="",errorKind="",editor=null,editorSerial=0,choicePending=false,painting=false,focus=null,requestedFocus=null,previewPending=false,suspendedFocus=null,focusRevision=0,failedJourney=null,retryFocus=null;
  const active=()=>host?.active(),esc=v=>host.esc(v),profile=()=>host.profileId()??null;
  function role(id=profile()){try{const r=localStorage.getItem("bf-party-role-v1:"+id);return Object.hasOwn(roles,r)?r:"unspecified";}catch{return "unspecified";}}
  function remove(id){try{if(id)localStorage.removeItem("bf-party-role-v1:"+id);else Object.keys(localStorage).filter(k=>k.startsWith("bf-party-role-v1:")).forEach(k=>localStorage.removeItem(k));}catch{}}
  function requestFocus(key,scroll=false){requestedFocus={key,scroll,revision:focusRevision};}
  function remember(){
    if(requestedFocus){const wanted=requestedFocus;requestedFocus=null;if(wanted.revision===focusRevision){focus=wanted;return;}}
    const n=document.activeElement;
    focus=n?.dataset.partyControl&&n.closest("[data-party]")?{key:n.dataset.partyControl,start:n.selectionStart,end:n.selectionEnd,revision:focusRevision}:suspendedFocus?.revision===focusRevision?suspendedFocus:null;
  }
  function restore(){
    if(!focus||focus.revision!==focusRevision)return;
    const n=[...host.root.querySelectorAll("[data-party-control]")].find(n=>n.dataset.partyControl===focus.key);
    if(!n)return;
    if(n.disabled){suspendedFocus=focus;return;}
    n.focus({preventScroll:true});suspendedFocus=null;
    if(focus.scroll){n.scrollIntoView({block:focus.scroll===true?"center":focus.scroll,behavior:"instant"});focus.scroll=false;}
    if(typeof focus.start==="number"&&n.setSelectionRange)try{n.setSelectionRange(focus.start,focus.end);}catch{}
  }
  function beginRender(){remember();painting=true;}function endRender(){painting=false;}
  function paint(){if(!active()||guard.defer(paint))return;if(document.activeElement?.matches?.("[data-lg-input]")&&document.activeElement.closest("[data-party]")){setTimeout(paint,400);return;}const n=host.root.querySelector("[data-party]");if(!n)return;beginRender();try{n.outerHTML=page();restore();}finally{endRender();}}
  function invalidate(){invite=null;GuildRun.invalidate();generation++;read++;loading=false;pending=false;previewPending=false;choicePending=false;model=null;signature="";contextSignature="";editor=null;error="";errorKind="";focus=null;requestedFocus=null;suspendedFocus=null;failedJourney=null;retryFocus=null;guard?.invalidate();}
  function identity(){return {generation,profileId:profile(),role:role()};}
  function valid(v){return active()&&v.generation===generation&&v.profileId===profile()&&v.role===role();}
  function displayed(n){try{return JSON.parse(n.dataset.partyIntent);}catch{return null;}}
  async function refresh(){if(!active())return;
    // Observation freshness owns reads; only a real context replacement owns the editor.
    const context=JSON.stringify([profile(),role(),host.contextSignature()]);
    if(contextSignature&&context!==contextSignature)invalidate();
    contextSignature=context;
    const next=JSON.stringify([context,host.sourceSignature()]);if(next===signature)return;signature=next;const token=generation,request=++read,epoch=host.epoch();loading=true;
    try{const result=await host.api.partyBrief({profileId:profile(),role:role()});if(!active()||token!==generation||request!==read)return;if(epoch!==host.epoch()){signature="";return;}model=result;choicePending=false;if(errorKind==="read"&&retryFocus?.revision===focusRevision)requestFocus("create");retryFocus=null;if(errorKind==="read"){error="";errorKind="";}paint();}
    catch{if(active()&&token===generation&&request===read){retryFocus=null;model=null;if(!error||errorKind==="read"){error="Your expedition facts could not be opened. Manual planning is still available. Try again.";errorKind="read";}paint();}}
    finally{if(token===generation&&request===read)loading=false;}
  }
  function mounted(){if(active()){restore();refresh();window.LiveGuild?.mounted();}}
  let lastCooperationRead=0, cooperationPending=false;
  function cooperationIsLive(id=profile()){
    const s=window.LiveLink?.status();
    return Boolean(id&&s?.signal==="live"&&s.liveProfileId===id&&s.questPreview&&!s.frame?.combat&&!s.frame?.dead);
  }
  function currentCooperation(){
    const fact=model?.cooperative, frame=window.LiveLink?.status()?.frame;
    if(!cooperationIsLive()||!fact)return null;
    const [first,...others]=[fact,...(fact.others||[])].filter(row=>row.expiresAt>Date.now()&&
      !frame.turnedIn?.includes(row.questId)&&frame.questLog?.some(q=>q.id===row.questId&&q.complete===row.ownReady));
    return first?{...first,others}:null;
  }
  function cooperationSignature(fact){return JSON.stringify(fact&&[fact.route,fact.questId,fact.title,fact.stage,fact.ownReady,fact.ready,fact.active,...(fact.others||[]).map(q=>[q.questId,q.title,q.ownReady,q.ready,q.active])]);}
  const activities = ["questing", "gathering", "exploring", "a dungeon run", "learning the ropes", "helping new players"];
  const durations = [15,30,45,60];
  let invite = null;
  function liveGoal(){
    if(!cooperationIsLive())return null;
    const entries=window.LiveLink.status().questPreview.entries;
    const title=entries?.find(q=>q.complete===false)?.title;
    // Keep a chat line short and exclude game formatting, links and control codes.
    return typeof title==="string" && title.trim() && !/[|\p{C}\p{Zl}\p{Zp}]/u.test(title) &&
      new TextEncoder().encode(title).length<=120 ? title : null;
  }
  function draftText(){
    if(!invite||invite.id!==profile())return "";
    const goal=invite.goal;
    if(goal && goal!==liveGoal())return "";
    return `Anyone up for ${goal ? "the quest “"+goal+"”" : activities[invite.activity]}? I have about ${invite.minutes} minutes.`;
  }
  function invitation(){
    if(!profile())return "";
    if(invite?.id!==profile())invite={id:profile(),open:false,activity:0,minutes:30,goal:null};
    const goal=liveGoal();
    if(goal!==invite.goal)invite.goal=null;
    return `<details class="party-invite" data-party-invite${invite.open?" open":""}>
      <summary data-party-control="invite">Find a partner · draft a chat message</summary>
      <div class="bf-path"><div>
        <label>Activity <select data-invite-activity data-party-control="activity">
          ${activities.map((text,i)=>`<option value="${i}"${!invite.goal&&invite.activity===i?" selected":""}>${esc(text)}</option>`).join("")}
          ${goal?`<option value="quest"${invite.goal?" selected":""}>Live quest · ${esc(goal)}</option>`:""}
        </select></label>
        <label>Time <select data-invite-time data-party-control="minutes">${durations.map(n=>`<option${n===invite.minutes?" selected":""} value="${n}">${n} min</option>`).join("")}</select></label>
        <p data-invite-preview aria-live="polite">${esc(draftText())}</p>
        <small>Private draft. Paste into WoW chat yourself. No names or coordinates added. Once you agree, start a local timer and checklist.</small>
      </div><button type="button" data-invite-copy data-party-control="copy-invite">Copy message</button><button type="button" data-team-start data-party-control="start-team">Start team-up</button></div></details>`;
  }
  function refreshInvite(){
    const el=host.root.querySelector("[data-party-invite]");
    if(!active()||!el||invite?.id!==profile())return;
    const option=el.querySelector('option[value="quest"]');
    const goal=liveGoal();
    if((option?.textContent||"")===(goal?"Live quest · "+goal:""))return;
    if(invite.goal!==goal)invite.goal=null;
    el.outerHTML=invitation();
  }
  function bindInvite(){
    host.root.addEventListener("toggle",event=>{
      if(active()&&event.target.matches("[data-party-invite]")&&event.target.isConnected&&invite?.id===profile())invite.open=event.target.open;
    },true);
    host.root.addEventListener("change",event=>{
      const el=event.target.closest("[data-party-invite]");
      if(!active()||!el||invite?.id!==profile())return;
      const value=el.querySelector("[data-invite-activity]").value;
      const minutes=Number(el.querySelector("[data-invite-time]").value);
      if(!durations.includes(minutes))return;
      if(value==="quest"){
        const goal=liveGoal();
        if(!goal||el.querySelector('option[value="quest"]').textContent!=="Live quest · "+goal)return refreshInvite();
        invite.goal=goal;
      }else if(activities[Number(value)]){invite.goal=null;invite.activity=Number(value);}
      invite.minutes=minutes;
      el.querySelector("[data-invite-preview]").textContent=draftText();
    });
    host.root.addEventListener("click",async event=>{
      if(!active()||!event.target.closest("[data-invite-copy],[data-team-start]"))return;
      const text=draftText();
      if(!text||text!==host.root.querySelector("[data-invite-preview]")?.textContent){
        refreshInvite();host.notify("Your quest changed. Review the message again.");return;
      }
      if(event.target.closest("[data-team-start]")){
        const questId=invite.goal?window.LiveLink.status().frame.questLog?.find(q=>q.complete===false)?.id:null;
        if(invite.goal&&!questId){host.notify("Check the live quest log first.");return;}
        window.TeamUp.start(profile(),invite.goal||activities[invite.activity],invite.minutes,questId,invite.activity);
        return;
      }
      try{await navigator.clipboard.writeText(text);host.notify("Copied. Paste in WoW chat when ready.");}
      catch{host.notify("Select the message and copy it manually.");}
    });
    window.addEventListener("bf-live-status",refreshInvite);
  }
  function cooperativeHelp(){
    return '<details class="party-cooperation-help"><summary data-party-control="cooperation-help" data-interaction-key="party-cooperation-help">Quest together</summary><p>In a party, type <code>/bf party guide on</code> to see quests you share with members using BF. Type <code>/bf party guide</code> to see individual progress in WoW. The desktop shows totals and the quest only.</p><p>To travel together, each player types <code>/bf party route on</code>. The leader shares up to three shared quest IDs in order. Start an expedition on Now. Personal pins come first. Use <code>/bf party route off</code> to return to your own route.</p></details>';
  }
  function cooperativeMarkup(fact=currentCooperation()){
    if(!fact)return "";
    if(fact.others?.length)return [{...fact,others:[]},...fact.others].map(cooperativeMarkup).join("");
    const title={ "turn-in":"Hand in together", "catch-up":"Help the party catch up", "work-together":"Work on this together" }[fact.stage];
    const canShowMap=!fact.ownReady||!fact.active;
    return `<div class="party-cooperation-card"><div><span class="eyebrow">${fact.route?"Group route":"Live party · shared quest"}</span><h2>${esc(title)}</h2><p><strong>${esc(fact.title)}</strong></p></div><div><p>${fact.ready} ready to turn in · ${fact.active} still working on it</p>
      <p class="party-cooperation-note">${fact.ownReady&&fact.active?"You are ready. Help members finish the remaining objectives.":"Includes you and party members who reported this exact quest."}</p>
      ${canShowMap?'<button type="button" data-party-control="cooperation-map-'+fact.questId+'" data-party-cooperation-map="'+fact.questId+'">Show quest on World Map</button>':""}</div></div>`;
  }
  function cooperativeSection(){
    const fact=currentCooperation();
    return `<section data-party-cooperation class="party-cooperation" aria-label="Shared party quests" data-cooperation-signature="${esc(cooperationSignature(fact))}"${fact?"":" hidden"}>${cooperativeMarkup(fact)}</section>`;
  }
  function paintCooperation(){
    const element=host.root.querySelector("[data-party-cooperation]");
    if(!element)return;
    const fact=currentCooperation(), next=cooperationSignature(fact);
    if(element.dataset.cooperationSignature===next){element.hidden=!fact;return;}
    if(guard.defer(paintCooperation)){
      if(!fact&&element.querySelector(".party-cooperation-card"))element.hidden=true;
      return;
    }
    element.hidden=!fact;
    element.dataset.cooperationSignature=next;
    element.innerHTML=cooperativeMarkup(fact);
  }
  async function refreshCooperation(){
    if(!active()||!model)return;
    paintCooperation();
    if(!cooperationIsLive()||cooperationPending||Date.now()-lastCooperationRead<2500)return;
    const owner=identity(),epoch=host.epoch();
    lastCooperationRead=Date.now();cooperationPending=true;
    try{
      const receipt=await host.api.partyBrief({profileId:owner.profileId,role:owner.role});
      if(valid(owner)&&epoch===host.epoch()&&cooperationIsLive(owner.profileId)&&model){
        model={...model,cooperative:receipt.cooperative};
        window.TeamUp?.observe?.(receipt.cooperative);
        paintCooperation();
      }
    }catch{ /* Ordinary Party tools remain usable while a live receipt is unavailable. */ }
    finally{cooperationPending=false;}
  }
  async function openCooperativeMap(id){
    const find=()=>{const g=currentCooperation();return g&&[g,...g.others].find(q=>q.questId===id);};
    const fact=find(),owner=identity();
    if(!fact||(fact.ownReady&&fact.active))return;
    const receipt=await host.api.levelingAdvice().catch(()=>null), current=find();
    if(!valid(owner)||current?.questId!==fact.questId||current.stage!==fact.stage||current.ownReady!==fact.ownReady)return;
    const group=receipt?.cooperative;
    const step=receipt?.profileId===owner.profileId&&group&&[group,...(group.others||[])].find(row=>
      row.questId===id&&row.ownReady===fact.ownReady&&row.stage===fact.stage&&row.expiresAt>Date.now())?.stop;
    if(!step){host.notify("The exact map point for this shared quest is unavailable.");return;}
    if(window.WorldMapView?.focus({...step.where,kind:fact.ownReady?"quest-turnin":"quest-objective",advisorProfile:owner.profileId,
      questId:step.questId,npcId:step.npcId,label:step.destination||step.title,sub:step.detail,
      goal:{title:step.title,questId:step.questId,evidence:step.evidence,steps:[step.detail].filter(Boolean)}},{revealGoal:true})){
      host.root.querySelector('[data-nav="world-map"]')?.click();
    }
  }
  function roleArt(key){
    const shapes={
      unspecified:'<circle cx="40" cy="36" r="24"/><circle cx="40" cy="36" r="19"/><path d="M40 6v9m0 42v9M10 36h9m42 0h9M40 16l7 20-7 20-7-20z"/><path class="party-foil" d="M40 17l7 19h-7zM40 55l-7-19h7z"/>',
      tank:'<path class="party-foil" d="M40 7L64 17v20c-1 13-11 23-24 29C27 60 17 50 16 37V17z"/><path d="M40 14l17 8v15c-1 10-8 17-17 22-9-5-16-12-17-22V22zM40 14v45M24 29h32"/><path d="M9 53l8-7m46 0l8 7M12 14l8 5m40 0l8-5"/>',
      healer:'<path d="M40 64V16M33 61h14M34 24c-13 0-19-7-16-16 11 0 17 5 16 16zM46 24c13 0 19-7 16-16-11 0-17 5-16 16zM35 40c-13 0-19-7-16-16 11 0 17 5 16 16zM45 40c13 0 19-7 16-16-11 0-17 5-16 16z"/><path class="party-foil" d="M40 3l7 10-7 10-7-10z"/><path d="M9 41h8m-4-4v8m49 4h8m-4-4v8"/>',
      damage:'<path class="party-foil" d="M16 7l12 5 30 36-7 7-32-35zM64 7l-12 5-30 36 7 7 32-35z"/><path d="M43 49l16-13M21 36l16 13M52 51l12 13M28 51L16 64M57 61l6-6M17 55l6 6M23 17l25 30M57 17L32 47"/>'
    };
    return '<svg viewBox="0 0 80 72" aria-hidden="true" focusable="false">'+shapes[key]+'</svg>';
  }
  function editorPage(){if(!editor)return previewPending?`<section class="party-editor" data-party-editor aria-label="Opening portable preview"><h2>Opening your portable preview…</h2><p>No plan is added or shared by opening this preview.</p><button data-party-control="close" data-party-close data-party-intent="${esc(JSON.stringify(identity()))}">Cancel preview</button></section>`:"";const intent=esc(JSON.stringify({...identity(),editor:editor.id}));return `<section class="party-editor" data-party-editor aria-labelledby="party-review-title"><div class="party-section-head"><div><span class="eyebrow">${editor.kind==="import"?"OPENED FILE · NOT ADDED YET":"PORTABLE COPY · NOT SAVED YET"}</span><h2 id="party-review-title">Check the plan before you save it</h2></div><button data-party-control="close" data-party-close data-party-intent="${intent}">Close preview</button></div><p class="party-privacy">Check and edit every line for personal information before sharing. Your wording may contain names or private details; it is not automatically redacted. Only the title and the text below belong to this portable plan. Character facts, assignments and completion proof are excluded.</p><label>Portable plan title<input aria-label="Portable plan title" maxlength="100" required data-party-control="title" data-party-field="title" value="${esc(editor.title)}"></label><ol>${editor.steps.map((s,i)=>`<li><label>Step ${i+1}<textarea aria-label="Portable step ${i+1}" maxlength="300" required rows="2" data-party-field="${i}" data-party-control="step-${i}">${esc(s.text)}</textarea></label><button data-party-control="remove-${i}" data-party-remove="${i}" data-party-intent="${intent}" aria-label="Remove portable step ${i+1}" ${editor.steps.length===1?"disabled":""}>×</button></li>`).join("")}</ol><div class="party-editor-actions"><button class="primary" data-party-control="editor-${editor.kind==="import"?"commit":"save"}" data-party-${editor.kind==="import"?"commit":"save"} data-party-intent="${intent}" ${pending?"disabled":""}>${pending?"Please wait…":editor.kind==="import"?"Add reviewed plan to Plans":"Save reviewed plan file"}</button><span>${editor.steps.length} / 50 lines · ${editor.kind==="import"?"Creates new, unchecked, unassigned manual steps":"You choose where the JSON file is saved"}</span></div></section>`;}
  function page(){const c=host.character?.()||{},m=model,selected=role(),intent=esc(JSON.stringify(identity()));
    return `<section class="party-expedition" data-party aria-label="Party expedition">${PageHero.render({ art: "party", eyebrow: "Plans · Party", title: "Get your group ready", crest: PageHero.classCrest(c.className),
      subtitle: `${esc(c.name||"No character chosen")}${c.className?` · ${esc(c.className)}`:""}${c.level?` · Level ${c.level}`:""}` })}${cooperativeSection()}<div class="party-dossier"><section class="party-plan"><span class="eyebrow">Your role</span><h2>What will you do in the group?</h2><p>Agree roles and the dungeon with your group; any class can pick any role here.</p><div class="party-roles">${Object.entries(roles).map(([key,[icon,motto,label]])=>`<button class="party-role ${selected===key?"chosen":""}" data-party-control="role-${key}" data-party-role="${key}" data-party-intent="${intent}" aria-pressed="${selected===key}" ${pending?"disabled":""}><span class="party-role-art" aria-hidden="true">${roleArt(key)}</span><b>${label}</b><small>${motto}</small></button>`).join("")}</div><label class="party-role-select">Your chosen role<select aria-label="Your chosen role" data-party-control="role" data-party-role-select>${Object.entries(roles).map(([key])=>`<option value="${key}" ${selected===key?"selected":""}>${roles[key][2]}</option>`).join("")}</select></label><div class="party-primary-actions"><button class="primary" data-party-control="create" data-party-create data-party-intent="${intent}" ${pending||choicePending||!model?"disabled":""}>${pending?"Saving dungeon checklist…":"Create dungeon checklist"}</button><button data-party-control="import" data-party-import data-party-intent="${intent}" ${pending?"disabled":""}>Import plan</button></div><p class="party-manual">Five manual checks: agree roles, bag space, consumables, repairs and a meeting point. Opens Plans; you check off each step.</p><button class="subtle" data-party-control="company" data-nav="company">Open Plans · choose a plan to share →</button></section><aside class="party-facts" aria-label="Current character facts"><span class="eyebrow">Before you go</span><h2>Your gear and bags</h2><p class="party-source">${esc(m?.source?.label||"Manual journal")}</p><small>${esc(m?.source?.savedAt?CommandCenter.savedTime(m.source.savedAt):"No saved addon observation")}</small><div class="party-fact"><span aria-hidden="true">◇</span><div><b>Equipment</b><p>${m?.equipment?.known?(m.equipment.items.length?`${m.equipment.items.length} saved equipped items`:"Known empty · no equipped items in this snapshot"):"Unknown · no saved equipment"}</p></div></div><div class="party-fact"><span aria-hidden="true">▱</span><div><b>Bag space</b><p>${m?.bags?.known?`${m.bags.free} / ${m.bags.total} slots free`:"Unknown · check your bags manually"}</p></div></div><p class="bf-note">From your last save; check in game before you set off.</p></aside></div>${error?`<div class="party-error" role="alert"><p>${esc(error)}</p>${errorKind==="read"?'<button data-party-control="retry" data-party-retry>Retry expedition facts</button>':errorKind==="preview"?`<button data-party-control="preview-retry" data-party-preview-retry data-party-intent="${intent}">Retry selected plan preview</button>`:"<p>Your reviewed text is kept here. Check it, then retry the same action.</p>"}</div>`:""}${editorPage()}<details class="party-details"><summary data-party-control="details" data-interaction-key="${esc(JSON.stringify([profile(),"party-facts"]))}">What you are wearing</summary>${m?.equipment?.known?`<ul>${m.equipment.items.map(i=>`<li>${esc(i.name||`Item ${i.itemId}`)} · Slot ${esc(i.slot)}${i.itemLevel?` · Item level ${i.itemLevel}`:""}</li>`).join("")||"<li>Known empty equipment snapshot.</li>"}</ul>`:"<p>Equipment is unknown, not empty.</p>"}${(m?.limitations||["Manual planning works offline, including without a character."]).map(s=>`<p>${esc(s)}</p>`).join("")}<p>Sharing is a file you save and send yourself. Importing one never links accounts or sends anything.</p></details>${invitation()}${cooperativeHelp()}${GuildRun.page()}${window.LiveGuild?.partyHtml()||""}</section>`;
  }
  function choose(value){if(!Object.hasOwn(roles,value)||value===role())return;try{localStorage.setItem("bf-party-role-v1:"+profile(),value);}catch{}GuildRun.invalidate();generation++;read++;signature="";contextSignature="";choicePending=true;pending=false;editor=null;error="";model=null;host.root.querySelectorAll("[data-party-create]").forEach(n=>n.disabled=true);paint();refresh();}
  function disable(){remember();if(focus)suspendedFocus={...focus};pending=true;host.root.querySelectorAll("[data-party-create],[data-party-import],[data-party-save],[data-party-commit],[data-party-remove],[data-party-role]").forEach(n=>n.disabled=true);}
  function report(e){const text=host.cleanError(e);error=text.includes("20 journeys")?"Your Plans already holds 20 plans. Remove one before adding another.":"This plan could not be completed. Your existing plans are safe. Check the preview and try again.";errorKind="write";}
  async function operation(kind,n){const v=displayed(n);if(!v||!valid(v))return;if(kind==="close"&&(previewPending||editor?.id===v.editor)){generation++;read++;pending=false;previewPending=false;editor=null;error="";signature="";host.cancelPreview();requestFocus("import");paint();refresh();return;}if(pending||choicePending)return;if(["save","commit","close","remove"].includes(kind)&&(!editor||editor.id!==v.editor))return;if(kind==="remove"){if(editor.steps.length>1){const index=Number(n.dataset.partyRemove),focused=document.activeElement===n;editor.steps.splice(index,1);editor.id=++editorSerial;if(focused)requestFocus("step-"+Math.min(index,editor.steps.length-1));paint();}return;}
    const content=editor?{title:editor.title,steps:editor.steps.map(s=>({text:s.text}))}:null;
    if(["save","commit"].includes(kind)&&(!content.title.trim()||content.steps.some(s=>!s.text.trim()||/[\x00-\x1f\x7f]/.test(s.text))||/[\x00-\x1f\x7f]/.test(content.title))){error="Give the plan and each step nonblank text without control characters.";errorKind="write";paint();return;}
    const intentFocus=focusRevision;disable();previewPending=kind==="import";error="";paint();try{if(kind==="create"||kind==="commit"){const result=await host.mutate(kind,kind==="create"?{profileId:v.profileId,role:v.role}:content,()=>valid(v)&&(!v.editor||editor?.id===v.editor));if(result&&valid(v))host.open(result);}
      else {await host.ready();if(!valid(v))return;const epoch=host.epoch();const result=await (kind==="import"?host.api.importPartyPlan():host.api.exportPartyPlan(content));if(!valid(v)||epoch!==host.epoch())return;if(kind==="import"&&result){editor={...result,steps:result.steps.map(s=>({text:s.text})),kind:"import",id:++editorSerial};if(focusRevision===intentFocus)requestFocus("title",true);}if(kind==="save"&&result)host.notify("Reviewed plan file saved. Share it yourself when ready.");}
    }catch(e){if(valid(v))report(e);}finally{if(valid(v)){pending=false;previewPending=false;paint();}}
  }
  async function shareJourney(journeyId){host.show();const v=identity(),intentFocus=focusRevision;disable();previewPending=true;paint();try{await host.ready();if(!valid(v))return;const epoch=host.epoch();const result=await host.api.partyPreview({journeyId});if(!valid(v)||epoch!==host.epoch())return;editor={...result,steps:result.steps.map(s=>({text:s.text})),kind:"export",id:++editorSerial};if(focusRevision===intentFocus)requestFocus("title",true);}catch(e){if(valid(v)){report(e);errorKind="preview";failedJourney=journeyId;if(focusRevision===intentFocus)requestFocus("preview-retry");}}finally{if(valid(v)){pending=false;previewPending=false;paint();}}}
  function init(value){host=value;bindInvite();
    GuildRun.init({...host,paint,requestFocus,focusVersion:()=>focusRevision});
    window.addEventListener("bf-live-status",refreshCooperation);
    host.root.addEventListener("click",event=>{if(active()&&event.target.closest("[data-party-cooperation-map]"))void openCooperativeMap(Number(event.target.closest("[data-party-cooperation-map]").dataset.partyCooperationMap));});
    const newerFocus=()=>{focusRevision++;suspendedFocus=null;requestedFocus=null;};
    document.addEventListener("focusin",e=>{if(active()&&!painting&&e.target!==document.body)newerFocus();});
    document.addEventListener("pointerdown",()=>{if(active()&&!painting)newerFocus();},true);
    document.addEventListener("keydown",e=>{if(active()&&!painting&&e.key==="Tab")newerFocus();},true);
    guard=InteractionGuard.create({root:host.root,active,painting:()=>painting});host.root.addEventListener("input",e=>{if(!active()||!editor||e.target.dataset.partyField===undefined)return;const field=e.target.dataset.partyField;if(field==="title")editor.title=e.target.value;else if(editor.steps[Number(field)])editor.steps[Number(field)].text=e.target.value;});host.root.addEventListener("change",e=>{if(active()&&e.target.hasAttribute("data-party-role-select"))choose(e.target.value);});host.root.addEventListener("click",e=>{const n=e.target.closest("button");if(!n||!active())return;if(n.dataset.partyRole){const v=displayed(n);if(v&&valid(v)&&!pending)choose(n.dataset.partyRole);return;}if(n.hasAttribute("data-party-preview-retry")){const v=displayed(n);if(v&&valid(v)&&failedJourney&&!pending)shareJourney(failedJourney);return;}if(n.hasAttribute("data-party-retry")){signature="";retryFocus={revision:focusRevision};refresh();return;}for(const kind of ["create","import","save","commit","close","remove"])if(n.hasAttribute("data-party-"+kind)){operation(kind,n);return;}});}
  function openNewcomerRun(){host.show();GuildRun.openTemplate();}
  return {selectedRole:role,init,page,mounted,refresh,invalidate,shareJourney,openNewcomerRun,beginRender,endRender,remove,deferRender:fn=>guard?.defer(fn,"root")||false};
})();
