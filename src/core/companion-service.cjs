"use strict";
const v=require('./validation.cjs');
const {buildMemoryPrompt}=require('./memory.cjs');
const {scopeResponse,modeInstruction}=require('./wow-policy.cjs');
const {ConversationSession}=require('./companion-conversation.cjs');
const {resolveNpcLocation}=require('./npc-location.cjs');
const {uuid}=require('./memory-data.cjs');
const {createCompanionTools}=require('./companion-tools.cjs');
const {quickAnswer,isNextQuestion,isDetourQuestion,isRecoveryQuestion,isCatchUpQuestion,isShortFinishQuestion,isTargetQuestion,isQuestProgressQuestion,questAnswer,questStartAnswer}=require('./quick-answers.cjs');
const {isBoardingQuestion}=require('./travel.cjs');
const {loreAnswer,fieldNoteAnswer}=require('./forever-lore.cjs');
const {workshopQuestion,workshopAnswer}=require('./companion-workshop.cjs');
const {dungeonQuestion,dungeonAnswer,dungeonFactsQuestion,dungeonFactsAnswer,officialDungeonAnswer}=require('./companion-dungeon.cjs');
const {resolve:resolveIntent}=require('./companion-intents.cjs');
const {resolveTalentQuestion,talentBlock,talentQuickAnswer,TALENT_MAX}=require('./talent-context.cjs');
const { matchingLiveFrame, characterContext } = require('./character-freshness.cjs');
// Providers accept at most this much context text (ChatGPT subscription limit).
const CONTEXT_LIMIT=20000;
const LOCAL_FACT_INTENTS = new Set(['place','npc-location','trainer','role','vendor','item-source','recipe','drops','creature','gather','quest-info','quest-turnin','turnin-which','class-unlock']);
const needsSynthesis = /[\r\n]|\b(?:compare|pros and cons|help me (?:decide|choose|plan|review)|how (?:much|many)|which [^?.!]{1,180} should i (?:choose|use|play)|and\s+(?:what|which|where|how|should|can|tell|show)\b)|\?\s*\S/i;
// These events cancel work/drafts without changing completed conversation ownership.
const SOFT_REASONS=new Set(['renderer-context','response-stop','memory-save']);
class CompanionService {
  constructor({store,context,requests,memory,ai,chatgpt,claude,knowledge,travel,npcReference,travelReference=null,vendorPack=null,acquisitionPack=null,dungeonEvidence={},lookups=true,live=null,advise=null,localAi=null,talents=null,planner=null,onReset=()=>{}}){
    // talents: { trees(className), build() } read from the player's own game client (never bundled).
    Object.assign(this,{store,context,requests,memory,ai,chatgpt,claude,knowledge,travel,npcReference,travelReference,vendorPack,acquisitionPack,dungeonEvidence,lookups,live,advise,localAi,talents,planner,onReset});
    this.session=new ConversationSession();this.rootEpoch=0;this.playMode='explorer';
    context.subscribe(({reason})=>{
      if(SOFT_REASONS.has(reason))return;
      this.rootEpoch++;this.session.clear(reason);onReset(reason);
    });
  }
  clear(...args){
    if(args.length)throw Error('Invalid conversation clear request.');
    this.context.invalidate('clear');this.memory.clearDraft();
    return {usedTurns:0,omittedTurns:0,resetReason:'clear'};
  }
  async legacy(...args){return (await this.ask(...args)).text;}
  owner(profileId){const s=this.store.state,p=s.profiles.find(p=>p.id===profileId);return {profileId,provider:{...s.provider},source:[p?.source?.kind,p?.source?.id],rootEpoch:this.rootEpoch};}
  previewLocation(profileId,shareProfile,prompt,memoryIds=[]){
    if(typeof shareProfile!=='boolean'||typeof prompt!=='string'||prompt.length>12000||!Array.isArray(memoryIds)||memoryIds.length>5||new Set(memoryIds).size!==memoryIds.length)throw Error('Invalid location preview.');
    memoryIds.forEach(uuid);if(profileId!==this.store.state.activeProfileId)throw Error('Choose the current character.');
    return shareProfile?this.session.previewLocation({owner:this.owner(profileId),shareProfile,memoryIds,prompt}):null;
  }
  setPlayMode(mode) {
    this.playMode = mode === 'veteran' ? 'veteran' : 'explorer';
    return this.playMode;
  }
  async askStream(input, onDelta) {
    return this.#respond(input, typeof onDelta === "function" ? onDelta : null);
  }
  async ask(...args){
    if(args.length!==1)throw Error('Invalid provider request.');
    return this.#respond(args[0], null);
  }
  async #respond(input, onDelta) {
    v.object(input,['provider','prompt','profileId','shareProfile','memoryIds']);v.provider(input.provider);v.str(input.prompt,12000,false);
    if(typeof input.shareProfile!=='boolean'||input.provider!==this.store.state.provider.id)throw Error('Invalid provider selection.');
    const selected={...this.store.state.provider};
    return this.requests.run(async signal=>{
      const state=this.store.state,profileId=input.profileId===undefined?state.activeProfileId:input.profileId;
      const token=this.memory.begin(profileId),memoryIds=input.memoryIds===undefined?[]:input.memoryIds;
      const augmented=buildMemoryPrompt(state,{profileId,prompt:input.prompt,memoryIds});
      const profile=state.profiles.find(p=>p.id===profileId);
      const checkedAt = Date.now();
      const savedContext = characterContext(profile, null, input.shareProfile, checkedAt);
      const scope={owner:this.owner(profileId),shareProfile:input.shareProfile,memoryIds};
      const refusal=scopeResponse(input.prompt);
      const finishPrivateQuick=(text,topic,meta,evidence=savedContext)=>{
        if(signal.aborted)throw signal.reason;
        const conversation=this.session.skip(scope);
        this.travel?.clear();
        return {text,kind:'quick',topic,characterContext:evidence,conversation:meta?.resetReason?{...conversation,resetReason:meta.resetReason}:conversation};
      };
      // Preparation and instance facts stay offline and out of conversation history and Memory.
      const workshop=!refusal&&workshopQuestion(input.prompt);
      if(workshop)return finishPrivateQuick(workshopAnswer(workshop,{state,profile,shareProfile:input.shareProfile,acquisitionPack:this.acquisitionPack}),'profession-materials');
      const officialDungeon=!refusal&&officialDungeonAnswer(input.prompt);
      if(officialDungeon)return finishPrivateQuick(officialDungeon,'official-dungeon');
      const dungeon=!refusal&&dungeonQuestion(input.prompt);
      if(dungeon)return finishPrivateQuick(dungeonAnswer(dungeon,{...this.dungeonEvidence,profile,shareProfile:input.shareProfile}),'dungeon-prep');
      const dungeonFacts=!refusal&&dungeonFactsQuestion(input.prompt);
      if(dungeonFacts)return finishPrivateQuick(dungeonFactsAnswer(dungeonFacts,this.dungeonEvidence),'dungeon-facts');
      const prepared=this.session.prepare({...scope,prompt:input.prompt,currentPrompt:augmented.prompt});
      if(prepared.meta.resetReason==='scope-change')this.travel?.clear();
      if(refusal){this.travel?.clear();return {text:refusal,kind:'scope',conversation:prepared.meta};}
      const finishQuick=({text,topic}, evidence = savedContext)=>{
        if(signal.aborted)throw signal.reason;
        this.memory.complete(token,input.prompt,text);
        if(!this.session.commit(prepared.token,{question:input.prompt,answer:text,kind:'quick'}))throw Error('Provider response is no longer current.');
        this.travel?.clear();return {text,kind:'quick',topic,characterContext:evidence,conversation:prepared.meta};
      };
      // Talent questions: WoW Forever's own trees from the game client. A clear talent question wins over
      // NPC and travel matching ("Improved Renew only goes to 3/3" is not a trip).
      let talent=null;
      try{talent=this.talents?resolveTalentQuestion(prepared.questionForEvidence,{profile,shareProfile:input.shareProfile,source:this.talents,previousQuestion:this.session.turns.at(-1)?.question}):null;}catch{talent=null;}
      const talentFirst=Boolean(talent&&(talent.intent==='strong'||talent.talents?.length||talent.tabName||/\b\d{1,2}\s*\/\s*\d{1,2}\b/.test(input.prompt)));
      if(talent&&(talent.status==='ask'||talent.status==='points')){
        // No class to answer for (ask, no AI call) or a pure points-per-level question: answered here.
        return finishQuick(talentQuickAnswer(talent));
      }
      const options={knowledge:this.knowledge.index(profile||{}),prompt:prepared.questionForEvidence,reportedLocation:prepared.reportedLocation};
      let usedLive = false;
      const liveStatusNow = () => {
        const observed = input.shareProfile ? this.live?.status?.() : null;
        const match = matchingLiveFrame(profile, observed);
        if (match) usedLive = true;
        return observed?.frame && !match ? {...observed, signal:'other-character', frame:null} : observed;
      };
      const liveNow = () => liveStatusNow()?.frame || null;
      const liveFrame = liveNow();
      const replyContext = () => characterContext(profile, usedLive, input.shareProfile, checkedAt);
      const localEvidence = usesLive => characterContext(profile, usesLive && liveFrame, input.shareProfile, checkedAt);
      const toolsFor = (live, liveStatus) => createCompanionTools({profile,shareProfile:input.shareProfile,knowledgeIndex:options.knowledge||this.knowledge.bundled||null,npcReference:this.npcReference,travelReference:this.travelReference,vendorPack:this.vendorPack,acquisitionPack:this.acquisitionPack,contextOptions:options,live,liveStatus,planner:this.planner});
      const field=require("./living-guide.cjs");
      const topic=field.guideTopic(input.prompt);
      if(topic){
        const answer=(text,live=false)=>finishPrivateQuick(text,"living-guide",prepared.meta,localEvidence(live));
        if(!input.shareProfile)return answer("Turn on Use my active character to consult your local Living Guide.");
        const guide=liveFrame && !liveFrame.dead && !liveFrame.afk && !liveFrame.combat && this.advise?.(profileId)?.guide;
        if(!guide || guide.profileId!==profileId || guide.mapId!==liveFrame.position?.mapId || guide.expiresAt<=Date.now())
          return answer("I need a current Living Guide for this character. Check Live Link on Now and wait for your quest log to update outside combat.");
        return answer(field.reply(topic,guide),true);
      }
      if(isTargetQuestion(input.prompt)){
        const observed = input.shareProfile && liveFrame && !liveFrame.combat && !liveFrame.dead
          ? toolsFor(liveFrame).lookup('get_live_state',{}).target : null;
        let answer = 'Select an NPC in WoW with the Live Link connected, then ask again.';
        if(!input.shareProfile) answer = 'Turn on Use my active character to look up your live target.';
        else if(liveFrame?.combat) answer = 'Wait until combat ends so the Live Link can read your target.';
        else if(Number.isSafeInteger(observed?.npcId)&&observed.npcId>0){
          answer = observed.name ? `Your live target is NPC #${observed.npcId}. The Forever reference names it **${observed.name}**.`
            : `Your live target is NPC #${observed.npcId}. Its identity is not verified in the Forever reference.`;
        }
        return finishPrivateQuick(answer, 'current-target', prepared.meta, localEvidence(Boolean(liveFrame)));
      }
      if(!talentFirst && !needsSynthesis.test(input.prompt)){
        const lore=fieldNoteAnswer(input.prompt)||loreAnswer(input.prompt);
        if(lore)return finishQuick(lore,{kind:'none'});
        const pickup=questStartAnswer(input.prompt,{index:options.knowledge||this.knowledge.bundled,profile:input.shareProfile?profile:undefined});
        if(pickup)return finishPrivateQuick(pickup.text,pickup.topic,prepared.meta);
        if(isQuestProgressQuestion(input.prompt)){
          const answer=questAnswer(input.prompt,{tools:toolsFor(liveFrame),live:liveFrame});
          if(answer)return finishQuick(answer,localEvidence(answer.usedLive));
        }
      }
      // A direct factual reply stays sourced. Requests that benefit from a model can use the facts as context.
      let intents=null;
      if(!talentFirst){try{intents=resolveIntent(prepared.questionForEvidence,{profile,shareProfile:input.shareProfile});}catch{intents=null;}}
      // The old dungeon classifier and its Atlas-derived travel destination are detection only.
      if(intents?.intent==='dungeon'){
        const facts=dungeonFactsQuestion(prepared.questionForEvidence,{legacyInstanceIntent:true});
        return finishPrivateQuick(dungeonFactsAnswer(facts,this.dungeonEvidence),'dungeon-facts',prepared.meta);
      }
      const verified=intents&&(intents.answer||intents.facts?.length)&&intents.intent!=='quest-next'?intents:null;
      // The NPC answer wins when it finds the person; otherwise a better understood answer wins.
      const npcAll=talentFirst?null:resolveNpcLocation(prepared.questionForEvidence,{profile,shareProfile:input.shareProfile,currentIndex:options.knowledge||this.knowledge.bundled,historicalPack:this.npcReference,liveFrame});
      const npc=npcAll&&(npcAll.dto?.status==='found'||!verified?.answer||['npc-location','lore','rp'].includes(verified.intent))?npcAll:null;
      if(!talentFirst&&npc?.dto?.status!=='found'){
        const note=fieldNoteAnswer(input.prompt,{npcFallback:true});
        if(note)return finishQuick(note,{kind:'none'});
      }
      if(npc){
        if(signal.aborted)throw signal.reason;
        this.memory.complete(token,input.prompt,npc.text);
        if(!this.session.commit(prepared.token,{question:input.prompt,answer:npc.text,kind:'npc'}))throw Error('Provider response is no longer current.');
        this.travel?.clear();return {text:npc.text,kind:'npc',npc:npc.dto,characterContext:localEvidence(npc.usesLive),conversation:prepared.meta};
      }
      // A travel route or a follow-up to an open trip stays with the travel planner.
      const tripOpen=Boolean(this.travel?.trip?.pending);
      const localAll=talentFirst?null:this.travel?.resolve(input.prompt,{profileId,shareProfile:input.shareProfile,liveFrame});
      // Recognized trips stay with the planner, including explicit transport requests with no sourced route.
      const route=localAll?.dto,trip=localAll?.trip?.intent;
      const boardingLookup=verified?.intent==='travel'&&trip?.originSource!=='explicit'&&isBoardingQuestion(input.prompt);
      const modeWithEndpoint=!boardingLookup&&trip?.mode&&(route.origin?.id||route.destination?.id);
      const kept=['route','unavailable','same-place'].includes(route?.status)||
        (route?.status==='clarify'&&((route.origin&&route.destination)||modeWithEndpoint))||
        (route?.status==='uncovered'&&modeWithEndpoint);
      const local=localAll&&(kept||tripOpen||!verified?.answer)?localAll:null;
      if(local){
        if(signal.aborted)throw signal.reason;
        this.memory.complete(token,input.prompt,local.text);
        if(!this.session.commit(prepared.token,{question:input.prompt,answer:local.text,kind:'travel'}))throw Error('Provider response is no longer current.');
        return {text:local.text,kind:'travel',characterContext:localEvidence(local.trip?.intent?.originSource==='live-location'),conversation:prepared.meta,travel:this.travel.commit(local)};
      }
      const directFact=verified?.facts?.length&&!verified.preferModel&&LOCAL_FACT_INTENTS.has(verified.intent)&&!needsSynthesis.test(input.prompt);
      if(verified?.answer&&(!selected.model||directFact)){
        if(signal.aborted)throw signal.reason;
        this.memory.complete(token,input.prompt,verified.answer);
        if(!this.session.commit(prepared.token,{question:input.prompt,answer:verified.answer,kind:'intent'}))throw Error('Provider response is no longer current.');
        this.travel?.clear();return {text:verified.answer,kind:'intent',intent:verified.intent,...(Number.isSafeInteger(verified.itemId)?{itemId:verified.itemId}:{}),characterContext:savedContext,conversation:prepared.meta};
      }
      const advise=input.shareProfile&&this.advise?()=>this.advise(profileId):null;
      const finishNext = next => ({
        ...finishPrivateQuick(next.text, next.topic, prepared.meta, localEvidence(next.usedLive)),
        ...(typeof next.detourKey === 'string' ? { detourKey: next.detourKey } : {}),
      });
      const lookingForDetour=isDetourQuestion(input.prompt);
      const lookingForRecovery=isRecoveryQuestion(input.prompt);
      const lookingForCatchUp=isCatchUpQuestion(input.prompt);
      const lookingForFinish=isShortFinishQuestion(input.prompt);
      if(lookingForDetour&&!advise) return finishPrivateQuick("Turn on Use my active character to compare a detour with your current plan.",'detour',prepared.meta);
      if(lookingForRecovery&&!advise) return finishPrivateQuick("Turn on Use my active character so Companion can check your quest log and suggest your next action.",'recovery',prepared.meta);
      if(lookingForCatchUp&&!advise) return finishPrivateQuick("Turn on Use my active character to check for a verified return recap.",'catch-up',prepared.meta);
      if(lookingForFinish&&!advise) return finishPrivateQuick("Turn on Use my active character so Companion can look for one useful nearby stop.",'short-finish',prepared.meta);
      if(advise&&(lookingForDetour||lookingForRecovery||lookingForCatchUp||lookingForFinish||isNextQuestion(input.prompt))){
        const next=quickAnswer(input.prompt,{advise});
        if(next)return finishNext(next);
      }
      // No model chosen: answer the common questions locally (quest how-to, next steps, training).
      if(!selected.model){
        const tools=toolsFor(liveFrame);
        const quick=quickAnswer(input.prompt,{tools,live:liveFrame,talent,advise});
        if(quick)return quick.topic === 'next' ? finishNext(quick) : finishQuick(quick, localEvidence(quick.usedLive));
        throw Error('Choose a model in Connections for AI questions. Local NPC locations, travel, quest how-to, next steps, training and talents need no model.');
      }
      let context=this.ai.profileContext(state,profileId,input.shareProfile,options);
      // The live link is a current game reading; it outranks the saved snapshot for position.
      if(liveFrame&&context)context+='\n\nLive game link (read from the game screen '+Math.round((liveFrame.ageMs||0)/1000)+'s ago; current, overrides savedLocation for position/level/target): '+JSON.stringify(require('./companion-tools.cjs').liveSummary(liveFrame));
      const modeHint = modeInstruction(this.playMode);
      if (modeHint && context) context = modeHint + '\n\n' + context;
      // Bounded talent facts for this class, within what every transport accepts. The Claude
      // subscription transport takes them separately (its context is the approved profile record).
      const talentText=talent?talentBlock(talent,{maxChars:Math.max(1500,Math.min(TALENT_MAX,CONTEXT_LIMIT-(context||'').length-2))}):'';
      const claudeSubscription=selected.authMode==='subscription'&&input.provider==='anthropic';
      if(talentText&&!claudeSubscription)context=[context,talentText].filter(Boolean).join('\n\n');
      // Sharing off sends the model only the player's own text, so the facts stay out too.
      const factsText=input.shareProfile&&verified?.facts?.length?'Verified WoW Forever facts for this question:\n'+verified.facts.slice(0,8).map(f=>'- '+String(f).slice(0,400)).join('\n'):'';
      if(factsText&&!claudeSubscription)context=[factsText,context].filter(Boolean).join('\n\n');
      // Read-only local lookups (NPCs, quests, items, travel, character) the model may call.
      const tools=this.lookups?toolsFor(liveNow,liveStatusNow):undefined;
      const request={model:selected.model,prompt:prepared.composedPrompt,context,signal,...(tools?{tools}:{})};
      let reply;
      if(selected.authMode==='subscription'&&input.provider!=='ollama'){
        if(input.provider==='openai')reply=await this.chatgpt.ask(request);
        else if(input.provider==='anthropic')reply=await this.claude.ask({...request,context:input.shareProfile?this.ai.approvedProfile(profile,options):undefined,live:liveFrame?require('./companion-tools.cjs').liveSummary(liveFrame):undefined,...(talentText||factsText?{talents:[factsText,talentText].filter(Boolean).join('\n\n')}:{})});
        else throw Error('Subscription inference is unavailable for this provider. Choose API mode explicitly if desired.');
      }else{
        // The built-in engine starts on first use (a few seconds) and stays up until the app closes.
        if(input.provider==='local'){if(!this.localAi)throw Error('The free AI is unavailable.');await this.localAi.start();}
        signal.throwIfAborted();
        let streaming = Boolean(onDelta);
        const forward = text => {
          if (streaming && !signal.aborted && typeof text === 'string' && text.length <= 100000) onDelta(text);
        };
        try {
          reply=await this.ai.ask({provider:input.provider,...selected,apiKey:this.store.getKey(input.provider),...request,...(onDelta?{onDelta:forward}:{})});
        } finally {
          streaming = false;
        }
      }
      if(signal.aborted)throw signal.reason;
      if(typeof reply!=='string'||!reply.trim()||reply.length>100000)throw Error('Provider response is invalid.');
      // Eligibility verifies the same current context before either main-owned commit.
      this.memory.complete(token,input.prompt,reply);
      if(!this.session.commit(prepared.token,{question:input.prompt,answer:reply,kind:'ai'}))throw Error('Provider response is no longer current.');
      this.travel?.clear();
      const lookups=tools?tools.trace.filter(t=>t.summary).slice(0,10).map(t=>t.summary):[];
      return {text:reply,kind:'ai',characterContext:replyContext(),conversation:prepared.meta,...(lookups.length?{lookups}:{})};
    },{waitForSettlement:selected.authMode==='subscription'&&input.provider==='anthropic'});
  }
}
module.exports={CompanionService};
