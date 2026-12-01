"use strict";
window.Voice = (() => {
  let host, guard, generation=0, statusEpoch=0, capability=null, capabilityError="", checking=false, session=null, operation=null, held=null, capture=null, timer=null, finalTimer=null, started=0, separate="", message="", phase="idle", voiceChoice="", cultureChoice="";
  const active=()=>Boolean(host?.active()), esc=value=>host.esc(value), field=()=>host.root.querySelector('#chat-form [name="prompt"]');
  const current=token=>token===generation && active();
  // Capability discovery must not overwrite an audio cancellation error.
  const statusMessage=()=> (phase==="error" && message) || capabilityError || message;
  let painting=false, guideAnswer=null;
  function clearTimers(){statusEpoch++;clearTimeout(timer);clearTimeout(finalTimer);timer=finalTimer=null;}
  function invalidate(){guideAnswer=null;generation++;clearTimers();held=null;capture=null;session=null;operation=null;separate="";phase="idle";message="";capabilityError="";guard?.invalidate();void host?.api.voiceCancel().catch(()=>{});}
  function cultureCaption(culture){
    try{return new Intl.DisplayNames(["en"],{type:"language",languageDisplay:"standard"}).of(culture)||culture;}catch{return culture;}
  }
  function markup(kind="input"){
    const cultures=capability?.recognition?.cultures||[], voices=capability?.synthesis?.voices||[];
    return `<section class="voice-console" data-voice data-phase="${esc(phase)}" aria-label="Local Windows voice"><div class="voice-heading"><span class="voice-sigil" aria-hidden="true">◉</span><div><span class="eyebrow">OPTIONAL · LOCAL WINDOWS VOICE</span><h3>${kind==="input"?"Speak a draft. Keep the last word.":"Hear your next steps."}</h3></div><span class="voice-clock" data-voice-clock></span></div><div class="voice-controls">${kind==="input"?`<button type="button" class="voice-hold" data-voice-hold ${!cultures.length||host.busy()?"disabled":""} aria-describedby="voice-instructions"><span aria-hidden="true">◉</span> Hold to dictate</button>${host.api.fieldGuide ? `<button type="button" class="voice-hold" data-voice-hold="guide" ${!cultures.length||host.busy()?"disabled":""} aria-describedby="voice-guide-instructions">Hold for field guide</button>` : ""}<label>Dictation language<select data-voice-culture aria-label="Dictation language">${cultures.length?cultures.map(c=>`<option value="${esc(c)}" ${c===cultureChoice?"selected":""}>${esc(cultureCaption(c))}</option>`).join(""):"<option>Unavailable</option>"}</select></label>`:""}<label>Reading voice<select data-voice-choice aria-label="Reading voice">${voices.length?voices.map(v=>`<option value="${esc(v.id)}" ${v.id===voiceChoice?"selected":""}>${esc(v.name)}</option>`).join(""):"<option>Unavailable</option>"}</select></label>${kind==="input"?`<button type="button" data-voice-read="answer" ${voices.length&&host.answer()&&!host.busy()?"":"disabled"}>Read answer</button>`:`<button type="button" data-voice-read="plan" ${voices.length&&host.plan()?.steps?.length?"":"disabled"}>Read plan</button>`}<button type="button" data-voice-stop ${["starting","listening","speaking"].includes(phase)?"":"disabled"}>Stop voice</button></div><p id="voice-instructions" class="voice-instructions">${kind==="input"?"Hold with mouse, Space or Enter. Release, Escape or leave this window to stop capture. Review your editable draft, then Send question.":"Reads bounded public quest facts with their saved dates and source qualifications."}</p>${kind==="input"&&host.api.fieldGuide?'<p id="voice-guide-instructions" class="voice-instructions">Ask about your next stop, a quest hand-in, or a route. Answers stay on this device.</p><div data-voice-guide-result hidden><p role="status"></p><button type="button" data-voice-guide-map>Show on World Map</button></div>':""}<p class="voice-status" data-voice-status role="status" aria-live="polite">${esc(statusMessage()|| (checking?"Checking installed local engines…":capability?.message||"Typed questions always work. Local voice is optional."))}</p><div data-voice-draft ${separate?"":"hidden"}><label>Separate dictated draft<textarea data-voice-separate readonly maxlength="4000">${esc(separate)}</textarea></label><button type="button" data-voice-insert>Insert dictated draft</button><p>Your question changed during capture. Insert only when you are ready.</p></div><button class="subtle" type="button" data-voice-check ${checking?"disabled":""}>Check local voice</button></section>`;
  }
  function paint(){if(!active())return;const node=host.root.querySelector("[data-voice]");if(!node)return;
    const summary=host.root.querySelector('[data-player-tool="voice"] > summary');
    if(summary)summary.textContent=phase==="error"||capabilityError?"Voice · Needs attention":separate?"Voice · Dictated draft to review":node.querySelector('[data-voice-hold]')?"Voice · optional dictation and reading":"Voice · optional local reading";
    if(phase==="error")PlayerNavigation.reveal(host.root,"voice");
    node.dataset.phase=phase;node.querySelector("[data-voice-status]").textContent=statusMessage()||capability?.message||"Checking installed local engines…";
    const clock=node.querySelector("[data-voice-clock]");clock.textContent=operation==="input"&&["starting","listening"].includes(phase)?`${Math.max(0,15-Math.floor((Date.now()-started)/1000))}s maximum`:operation==="output"&&phase==="speaking"?"Reading locally":"";
    node.querySelectorAll("[data-voice-hold]").forEach(hold => { hold.setAttribute("aria-pressed", String(Boolean(held && capture?.mode === (hold.dataset?.voiceHold || "draft")))); hold.disabled = !capability?.recognition?.available || host.busy(); });
    const guide = node.querySelector("[data-voice-guide-result]");
    if (guide) {
      guide.hidden = !guideAnswer;
      guide.querySelector("p").textContent = guideAnswer?.text || "";
      guide.querySelector("button").hidden = !(guideAnswer?.step || guideAnswer?.where || guideAnswer?.mapId);
    }
    node.querySelector("[data-voice-stop]").disabled=!["starting","listening","speaking","error"].includes(phase);
    node.querySelector("[data-voice-check]").disabled=checking;
    const draft=node.querySelector("[data-voice-draft]");draft.hidden=!separate;draft.querySelector("textarea").value=separate;
    node.querySelectorAll("[data-voice-read]").forEach(n=>n.disabled=!capability?.synthesis?.available||Boolean(held)||host.busy()||!(n.dataset.voiceRead==="plan"?host.plan()?.steps?.length:host.answer()));
  }
  function refreshControls(){
    if(!active()||guard.defer(refreshControls,"capabilities"))return;
    const node=host.root.querySelector("[data-voice]");if(!node)return;
    const focused=document.activeElement,attributes=["data-voice-hold","data-voice-culture","data-voice-choice","data-voice-read","data-voice-stop","data-voice-insert","data-voice-check"],key=node.contains(focused)?attributes.find(k=>focused.hasAttribute(k)):null,value=key?focused.getAttribute(key):null;
    painting=true;
    try{
      node.outerHTML=markup(node.querySelector("[data-voice-hold]")?"input":"plan");
      const replacement=host.root.querySelector("[data-voice]");
      const target=key?[...replacement.querySelectorAll(`[${key}]`)].find(n=>n.getAttribute(key)===value):null;
      if(target&&!target.disabled&&(document.activeElement===document.body||document.activeElement===focused))target.focus({preventScroll:true});
      paint();
    }finally{painting=false;}
  }
  async function check(){
    if(checking||!active())return;
    checking=true;const token=generation;paint();
    try{
      const result=await host.api.voiceCapabilities();
      if(current(token)){capability=result;capabilityError="";if(phase!=="error")message=result.message;refreshControls();}
    }catch{
      if(current(token))capabilityError="Local voice could not be checked. Keep typing, or check again when ready.";
    }finally{checking=false;paint();}
  }
  function insertDraft(text){if(!text||!capture||capture.applied)return;capture.applied=true;const node=field();if(!node)return;
    if(node.value===capture.value&&capture.value.length-(capture.end-capture.start)+text.length<=12000){node.value=capture.value.slice(0,capture.start)+text+capture.value.slice(capture.end);node.dispatchEvent(new Event("input",{bubbles:true}));node.setSelectionRange(capture.start+text.length,capture.start+text.length);if(document.hasFocus())node.focus({preventScroll:true});}
    else separate=text;
  }
  async function answerGuide(text, token) {
    if (!text || !capture?.released || capture.applied || document.hidden) return;
    capture.applied = true;
    const id = host.profileId();
    if (!id) { message = "Choose a character to use the field guide."; paint(); return; }
    try {
      const answer = await host.api.fieldGuide(id, text.slice(0, 500));
      if (!current(token) || document.hidden || answer.profileId !== id || host.profileId() !== id) return;
      guideAnswer = answer;
      paint();
      if (capability?.synthesis?.available) void read("guide");
    } catch {
      if (current(token)) { message = "Local field guidance could not be loaded."; paint(); }
    }
  }
  function accept(status,token){if(!current(token)||!status)return;if(session&&status.sessionId!==session)return;session=status.sessionId;if(status.phase==="listening"&&phase!=="listening")started=Date.now();phase=status.phase;message=status.message;
    if(!["starting","listening","speaking"].includes(phase)){held=null;if(operation==="input"){if(capture?.mode==="guide")void answerGuide(status.draft,token);else insertDraft(status.draft);}}
    paint();if(["starting","listening","speaking"].includes(phase))schedule(token);
  }
  function schedule(token){clearTimeout(timer);if(!current(token)||document.hidden||!session)return;const polling=++statusEpoch,id=session;timer=setTimeout(async()=>{if(!current(token)||polling!==statusEpoch||document.hidden||!session)return;try{const status=await host.api.voiceStatus(id);if(polling===statusEpoch)accept(status,token);}catch{if(current(token)&&polling===statusEpoch){phase="error";message="Local voice status is unavailable. Stop voice or continue typing.";paint();}}},120);}
  async function start(node,gesture){if(held||!active()||!capability?.recognition?.available||host.busy())return;
    const input=field();if(!input)return;clearTimers();const token=++generation;held=gesture;capture={value:input.value,start:input.selectionStart,end:input.selectionEnd,applied:false,mode:node.dataset?.voiceHold||"draft"};if(capture.mode==="guide")guideAnswer=null;session=null;separate="";operation="input";phase="starting";message="Preparing local capture. Release to stop.";started=Date.now();paint();
    try{await host.ready();if(!current(token)||!held)return;const status=await host.api.voiceStart({profileId:host.profileId()??null,culture:host.root.querySelector("[data-voice-culture]").value});if(!current(token)||!held){if(status.sessionId)void host.api.voiceStop(status.sessionId).catch(()=>{});return;}accept(status,token);}catch{if(current(token)){held=null;phase="unavailable";message="Local dictation is unavailable. Your typed question is ready to use.";paint();}}
  }
  // Retire startup continuations; Stop and its final status read own the new generation.
  async function stop(inputOnly=false, released=false){if(inputOnly&&operation!=="input")return;if(!operation)return;if(capture?.mode==="guide")capture.released=released;held=null;statusEpoch++;clearTimeout(timer);const token=++generation;phase="stopped";message=operation==="input"?capture?.mode==="guide"?"Stopping local field guide capture.":"Stopping local capture. Review the incomplete draft.":"Stopping local reading.";paint();
    try{const status=session?await host.api.voiceStop(session):await host.api.voiceCancel();if(!current(token))return;accept(status,token);
      // One bounded read exposes unconfirmed native disposal without retrying audio.
      clearTimeout(finalTimer);finalTimer=setTimeout(async()=>{if(!current(token)||document.hidden||!session)return;try{accept(await host.api.voiceStatus(session),token);}catch{}},1100);
    }catch{if(current(token)){phase="error";message="Local speech could not confirm it stopped. Keep typing; use Stop voice to try cancellation again.";paint();}}
  }
  function planText(){const plan=host.plan();if(!plan?.steps?.length)return "";const lines=["Saved public quest plan. This is a saved quest log, not live game state. Missing requirements remain unknown."];
    for(const step of plan.steps.slice(0,3)){const source=step.source?.observedAt?CommandCenter.savedTime(step.source.observedAt):"unknown date", publicRef=step.knowledge?.provenance;
      const line=`${String(step.title||"Untitled quest").slice(0,200)}. ${step.kind==="turn-in"?"Ready to turn in in this saved log; not yet turned in.":"Continue saved objectives."} Saved ${source}. Source: game snapshot. ${step.referenceDestination?"Community location; it may differ in game. ":""}${publicRef?`Public reference build ${String(publicRef.build).slice(0,80)}, observed through ${String(publicRef.observedThrough).slice(0,80)}. `:""}${step.knowledge?.status==="conflict"?"Public reference conflicts; current game title takes priority. ":""}${(step.sourceKind==="reference-clue"||step.referenceDestination?.evidence==="mentioned-in-objective")?"Public NPC mention is a clue only; destination and availability are unconfirmed.":""}`;
      if(lines.join(" ").length+line.length>4000)break;lines.push(line);
    }return lines.join(" ");
  }
  async function read(kind){if(!active()||!capability?.synthesis?.available||held)return;const text=kind==="plan"?planText():kind==="guide"?guideAnswer?.text:String(host.answer()||"");if(!text)return;if(text.length>4000){message="This answer is longer than local reading allows. Read it on screen.";paint();return;}
    clearTimers();const token=++generation;capture=null;session=null;operation="output";phase="starting";message="Preparing local reading…";paint();try{await host.ready();if(!current(token))return;accept(await host.api.voiceSpeak({profileId:host.profileId()??null,text,voiceId:host.root.querySelector("[data-voice-choice]").value}),token);}catch{if(current(token)){phase="unavailable";message="Local reading is unavailable. The answer remains on screen.";paint();}}
  }
  function init(value){host=value;guard=InteractionGuard.create({root:host.root,active,painting:()=>painting});
    host.root.addEventListener("pointerdown",e=>{const node=e.target.closest("[data-voice-hold]");if(!node||e.button!==0||node.disabled)return;e.preventDefault();node.setPointerCapture(e.pointerId);void start(node,{pointer:e.pointerId});});
    document.addEventListener("pointerup",e=>{if(held?.pointer===e.pointerId)void stop(true,true);});
    for(const name of ["pointercancel","lostpointercapture"])host.root.addEventListener(name,e=>{if(held?.pointer===e.pointerId)void stop(true);});
    host.root.addEventListener("keydown",e=>{if(e.target.matches("[data-voice-hold]")&&[" ","Enter"].includes(e.key)){e.preventDefault();if(!e.repeat&&!e.target.disabled)void start(e.target,{key:e.key});}if(e.key==="Escape")void stop(true);});
    document.addEventListener("keyup",e=>{if(held?.key===e.key){e.preventDefault();void stop(true,true);}});
    host.root.addEventListener("focusout",e=>{if(e.target.matches("[data-voice-hold]")&&held?.key)void stop(true);});
    window.addEventListener?.("blur",()=>void stop(true));document.addEventListener("visibilitychange",()=>{if(document.hidden)void stop(true);else if(session&&["starting","speaking"].includes(phase))schedule(generation);});
    host.root.addEventListener("change",e=>{if(e.target.matches("[data-voice-choice]"))voiceChoice=e.target.value;if(e.target.matches("[data-voice-culture]"))cultureChoice=e.target.value;});
    host.root.addEventListener("click",e=>{if(e.target.closest("[data-voice-stop]"))void stop();if(e.target.closest("[data-voice-check]"))void check();if(e.target.closest("[data-voice-guide-map]")&&guideAnswer?.profileId===host.profileId())host.guideMap?.(guideAnswer);const readButton=e.target.closest("[data-voice-read]");if(readButton)void read(readButton.dataset.voiceRead);if(e.target.closest("[data-voice-insert]")&&separate){const node=field();if(node&&node.value.length-(node.selectionEnd-node.selectionStart)+separate.length<=12000){node.setRangeText(separate,node.selectionStart,node.selectionEnd,"end");separate="";node.dispatchEvent(new Event("input",{bubbles:true}));node.focus();paint();}else{message="The dictated draft does not fit. Shorten your question before inserting.";paint();}}});
  }
  return {init,markup,invalidate,close:()=>stop(),deferRender:fn=>guard?.defer(fn,"root"),mounted(){paint();if(active()&&!capability&&!checking)void check();},stopInput:()=>stop(true)};
})();
