"use strict";

const { fieldEvidence } = require("./field-evidence.cjs");
const { network } = require("./walking-network.cjs");
const { MAP_NAMES } = require("./map-names.cjs");
const { BUILD } = require("./travel-sources.cjs");
const { usable } = require("./build-compat.cjs");
const { distance } = require("./adventure-intelligence.cjs");
const { completeQuestLog } = require("./live-detour.cjs");

const minute = 60000;
const position = p => p && Number.isSafeInteger(p.mapId) && [p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1);
const label = p => MAP_NAMES[p?.mapId] || p?.mapName || "Another area";
const point = p => [p.x,p.y].map(n=>(n*100).toFixed(1)).join(", ");
function journalLog(frame,log) {
  if (log?.live && log.inLog===0 && log.ready?.length===0 && log.active?.length===0 &&
      Array.isArray(frame.questLog) && !frame.questLog.length && (frame.questLogHash==null || frame.questLogHash===0))return new Map();
  return completeQuestLog(frame,log);
}
const known = new Set(["game-waypoint","verified-turn-in"]);
const blocked = (frame,a) => !frame || frame.combat || frame.afk || frame.dead ||
  a.automaticPlan?.status==="held" || ["parked","paused"].includes(a.expedition?.status);

function road(profile, from, to, reference) {
  if (!reference || !from || !to || from===to || profile.source?.kind!=="wow-addon" ||
      !Number.isFinite(Date.parse(profile.source.updatedAt)) || !usable(BUILD,profile.clientBuild)) return null;
  const route=network(reference)[from]?.[to];
  if(!route || (route.side!=="neutral" && route.side!==profile.faction))return null;
  return {title:MAP_NAMES[from]+" → "+MAP_NAMES[to],steps:route.steps.slice(0,12),date:reference.reviewedOn,
    zones:route.via.map(id=>MAP_NAMES[id]),source:route.source};
}

// Forecast only from the player's own evidence. No implied path, XP estimate or quest acceptance.
function comparePlans(a, log, here, campaign, shared, options) {
  const paths=[];
  const picked=new Set(), skipped=new Set(options.hidden||[]);
  const add=(title,benefit,stops,page,source)=>{
    if(stops.length)paths.push({title,benefit,stops:stops.slice(0,3),page,source});
  };
  const mapSteps=[];
  for(const s of [a.nextAction,...(a.recommendations||[])]) {
    if(!s?.questId || skipped.has(s.key) || picked.has(s.questId) || !s.title ||
       !["objective","turnin"].includes(s.kind) || s.source!=="live" || !known.has(s.evidence) ||
       !log.has(s.questId) || log.get(s.questId)!==(s.kind==="turnin") || !Number.isFinite(distance(here,s.where))) continue;
    picked.add(s.questId);
    mapSteps.push(s);
  }
  const line=s=>s.title+" · "+point(s.where);
  const ready=mapSteps.filter(s=>s.kind==="turnin" && !shared.some(g=>g.questId===s.questId && g.active>0));
  ready.sort((a,b)=>distance(here,a.where)-distance(here,b.where));
  add("Clear my log","Up to "+Math.min(ready.length,3)+" hand-ins on this map. Check access before leaving.",
    ready.map(line),"quest-guide","Live log · map distance");
  let cluster=[];
  for(const s of mapSteps) {
    const nearby=mapSteps.filter(t=>distance(s.where,t.where)<.04);
    if(nearby.length>cluster.length)cluster=nearby;
  }
  if(cluster.length>=2) add("Stay in one area","These markers are close on the map. Terrain can separate them.",
    cluster.map(line),"world-map","Game or verified markers");
  const supplies=(campaign?.supplies||[]).filter(s=>s.shortfall>0 && s.name).map(s=>{
    const store=s.leads?.find(l=>l.own && l.count>0 && l.place);
    const others=(s.leads||[]).filter(l=>!l.own && l.count>0).reduce((n,l)=>n+l.count,0);
    return s.name+" · "+s.shortfall+" short"+(store?" · check "+store.place:"")+
      (others?" · "+others+" last seen on other characters":"");
  });
  add("Stock the workshop","Check known supplies before making another trip.",supplies,"preparation","Last saved · verify inventory");
  add("Catch up together","Compare objectives and wait for anyone still working.",
    shared.filter(g=>g.titleKnown && g.active>0).map(g=>g.title+" · "+g.active+" still working"),"party","Recent shared logs");
  const progress=mapSteps.filter(s=>s.reputation?.amount>0 && s.reputation.faction);
  add("Build reputation","These quests have reported gains. Check the reward before you turn in.",
    progress.map(s=>s.title+" · "+(s.reputation.estimated?"about ":"")+"+"+s.reputation.amount+" "+s.reputation.faction),
    "ledger-reputation","Reputation plan");
  return paths;
}

// A bounded in-memory record of milestones. No movement history or character identifiers are exported.
class FieldSession {
  clear() { this.state=null; }
  observe(owner,frame,log,now=Date.now()) {
    if (!owner || !frame) { this.clear();return null; }
    let s=this.state;
    if (!s || owner!==s.owner || now<s.last || now-s.last>5*minute) {
      s=this.state={owner,start:now,entries:[],seen:new Set(),ready:new Set(),done:new Set(),zones:new Set(),levels:0};
    }
    s.last=now;
    if (frame.afk || frame.combat || frame.dead) return null;
    const add=(title,kind)=>{ s.entries.unshift({title,kind,at:now});s.entries.length=Math.min(12,s.entries.length); };
    const map=frame.position?.mapId;
    if (MAP_NAMES[map] && s.map!==map) {
      s.zones.add(map);add(MAP_NAMES[map],"zone");s.map=map;
    }
    if (Number.isInteger(frame.level) && frame.level>0) {
      if (s.level && frame.level>s.level) { s.levels+=frame.level-s.level;add("Level "+frame.level,"level"); }
      s.level=frame.level;
    }
    if (log) {
      for(const id of frame.turnedIn||[]) {
        if(log.has(id) || s.oldTurns?.has(id) || !s.seen.has(id) || s.done.has(id))continue;
        s.done.add(id);add("Turned in · "+(s.names?.get(id)||"Quest "+id),"done");
      }
      for(const [id,complete] of log) {
        if (s.previous?.get(id)===false && complete && !s.ready.has(id)) {
          s.ready.add(id);add("Ready · "+(s.names?.get(id)||"Quest "+id),"ready");
        }
        s.seen.add(id);
      }
      if(Array.isArray(frame.turnedIn))s.oldTurns=new Set(frame.turnedIn);
      s.previous=log;
    }
    return {startedAt:s.start,minutes:Math.floor((now-s.start)/minute),zones:s.zones.size,levels:s.levels,
      ready:s.ready.size,done:s.done.size,entries:s.entries.slice()};
  }
  read(owner,profile,a,frame,options={},now=Date.now()) {
    if (!profile?.id || a?.profileId!==profile.id || a.status!=="ok" || !owner || !frame) {
      this.clear();return null;
    }
    const log=journalLog(frame,a.log);
    const journal=this.observe(owner,frame,log,now);
    if(log) this.state.names=new Map([...a.log.ready,...a.log.active].map(q=>[q.id,q.title]));
    if (blocked(frame,a) || !journal || !position(frame.position)) return null;
    const step=a.nextAction, here=frame.position, campaign=a.campaign?.profileId===profile.id?a.campaign:null;
    const trip=step?.questId && a.living?.trip?.questId===step.questId?a.living.trip:null;
    const end=a.expedition?.endsAt??a.automaticPlan?.endsAt;
    const minutes=Number.isFinite(end)?Math.max(0,Math.ceil((end-now)/minute)):null;
    const wrap=!!a.expedition?.wrapUp || minutes!==null&&minutes<=5;
    const rows=[], seen=new Set();
    const add=(rank,kind,title,detail,page,source)=>{
      if (typeof title!=="string" || !title || typeof detail!=="string" || !detail || seen.has(title)) return;
      seen.add(title);
      rows.push({rank,kind,title,detail,page,source});
    };
    const deadline=a.automaticOptions?.preparation;
    const npc=frame.target?.npcId;
    if (deadline?.page==="guild") add(120,"group",deadline.title,deadline.detail||deadline.name,"guild","Scheduled");
    if (frame.inInstance) {
      const d=campaign?.dungeon?.next;
      add(110,"group","Inside an instance",d?.title||"Review your dungeon quests and the instance atlas. Outdoor guidance is on hold.","dungeons","Live instance · saved plan");
    } else if(!log) return null;
    const matched=step?.source==="live" && ["objective","turnin"].includes(step.kind) && step.questId && log?.has(step.questId) && log.get(step.questId)===(step.kind==="turnin");
    const evidence=fieldEvidence(profile,matched?step:null,here,!wrap && !frame.inInstance && !options.pinned?campaign:null,options,now);
    const target=matched && known.has(step.evidence) && position(step.where) ? step.where:null;
    const shared=[a.cooperative,...(a.cooperative?.others||[])].filter(g=>g?.expiresAt>now &&
      log?.has(g.questId) && log.get(g.questId)===g.ownReady);
    const waiting=shared.find(g=>g.titleKnown && g.ownReady && g.active>0 && g.questId===step?.questId && (!options.pinned || g.questId===options.pinned));
    const waitingHere=waiting && waiting.questId===step?.questId;
    const route=!evidence.conflict && !wrap && !frame.inInstance && !frame.resting && !waitingHere && target && road(profile,here.mapId,target.mapId,options.travel);
    const nearby=target && distance(here,target)<.023;
    if (!frame.inInstance) {
      if (!waitingHere && matched && step.kind==="turnin" && npc>0 && npc===step.npcId &&
          target && target.mapId===here.mapId && step.destination && nearby)
        add(106,"quest","You’re targeting "+step.destination,"Check the hand-in for "+(step.questTitle||step.title)+" in the conversation window.","quest-guide","Live target · quest reference");
      if (waiting) add(105,"group",waiting.active+" still working · "+waiting.title,
        "You’re ready. Compare objectives before leaving. Counts include only recent reports.","party","Party log");
      if (frame.freeBagSlots===0) add(100,"supply","Make room before collecting",
        "No free bag slots reported. Check the items reserved for your plans first.","ledger","Live bags");
      if (wrap) add(98,"time","Find a stopping point", (minutes??5)+" min left. "+
        (matched && step.kind==="turnin" && nearby && !waitingHere?"A ready hand-in is close on the map. Finish it if accessible.":"Keep the current goal for next time. Optional errands are paused."),"now","Session clock");
      if (!wrap && a.living?.leaving && !options.pinned) add(96,"travel","Before you leave",a.living.note,"world-map","Live movement");
      if (!wrap && !frame.resting && matched && !waitingHere) {
        if (evidence.conflict) add(94,"quest","Double-check the receiver","Recent sightings differ from this marker. Check the quest text and NPC before setting out.","quest-guide","Community · past reports");
        else if (route) add(93,"travel",route.title,route.steps[0],"travel","Documented road");
        else if (target && target.mapId!==here.mapId)
          add(92,"travel","Your destination is in "+label(target),"Check Travel for a connection. The marker alone cannot establish a walking route.","travel","Quest destination");
        else if (nearby) add(90,"quest",step.kind==="turnin"?"Check the receiver":"At the marked area",
          step.kind==="turnin"?step.detail:"Check the objective wording and nearby entrances. A map pin doesn’t tell you the floor.","quest-guide","Map proximity");
        if(a.living?.stuck) add(95,"quest","Check the missing step",trip?.hint||"Review the quest text and item source. Partial progress may be missing.","quest-guide","Progress check");
        if(trip?.back && position(trip.back)) add(89,"travel","Return to your earlier stop",
          label(trip.back)+" · "+point(trip.back)+". Your earlier location, not a verified path.","world-map","This visit");
      }
      if(!wrap && !options.pinned && trip?.optional && matched) {
        const stops=(trip.stops||[]).filter(s=>s.title && s.key!==step.key && distance(target,s.where)<.04);
        if(stops.length) add(84,"travel","Make this trip count",stops.map(s=>s.title).join(" · ")+". Near the same map marker. Check the terrain.","world-map","Nearby stops");
      }
      if(!wrap && log.size>=18 && a.log.ready.length) add(79,"quest","Clear space in your quest log",
        a.log.ready.length+" ready. Review hand-ins before abandoning any chain.","quest-guide","Live log");
      for(const row of a.preparation||[]) {
        if(wrap && row.kind!=="reward")continue;
        add(74,row.kind,row.title,row.detail,row.kind==="craft"?"preparation":row.kind==="gather"?"world-map":"sheet","Preparation");
      }
      if(!wrap && deadline?.page==="dungeons") add(73,"group",deadline.title,deadline.detail||deadline.name,"dungeons","Dungeon plan");
      if(evidence.supply) add(72,"supply","Gather for your shopping list",evidence.supply,"world-map","Community · past reports");
      if(!wrap && campaign) {
        for(const s of campaign.supplies||[]) {
          if(!(s.shortfall>0))continue;
          const own=s.leads?.find(l=>l.own && l.count>0);
          add(69,"supply","Keep "+s.name+" for crafting","Last saved · "+s.shortfall+" short after planned crafts."+
            (own?" Check your "+own.place+" before buying.":" Check storage before buying."),"preparation","Saved bags");
        }
        for(const item of [campaign.next,...(campaign.outlook||[])]) {
          if(item?.action?.page) add(62,"plan",item.title,item.detail,item.action.page,"Saved plan");
        }
      }
      if (matched && trip?.outlook && !waitingHere) add(51,"quest","After this step",trip.outlook,"quest-guide","Quest outlook");
      if(matched && !waitingHere) add(40,"quest",step.title,step.detail||step.reason,"quest-guide",step.evidence==="game-waypoint"?"Last saved marker · live log":"Quest log");
    }
    if (!wrap && frame.resting && !frame.inInstance) add(78,"time","Rest stop","Review class training and your supply list before heading back out.","preparation","Resting");
    if(!rows.length && log && !log.size) add(20,"quest","Your quest log is clear",
      a.next?.name?"Check "+a.next.name+" for possible quests at your level. Confirm availability in WoW.":"Review nearby quest givers on your map.","world-map","Live log");
    const group=shared.find(g=>g.titleKnown && g.questId===step?.questId);
    const party=group ? group.title+" · "+group.ready+" ready, "+group.active+" still working. Only recent shared reports are counted." : null;
    rows.sort((a,b)=>b.rank-a.rank);
    return {profileId:profile.id,mapId:here.mapId,key:step?.key||"",mode:a.living?.mode||"Adventure",
      signal:JSON.stringify([frame.quest?.id,frame.quest?.objectivesDone,frame.target?.npcId,!!frame.inInstance,!!frame.resting,frame.freeBagSlots]),
      choices:log && !wrap && !frame.inInstance ? comparePlans(a,log,here,campaign,shared,options):[],
      minutes,journal,party,evidence,route:route||null,rows:rows.slice(0,8),expiresAt:Math.min(now+15000,...shared.map(g=>g.expiresAt))};
  }
}
// These questions are private to this session, even with a cloud model selected.
function guideTopic(question) {
  const q=String(question).toLowerCase().replace(/[’']/g,"").replace(/[^a-z0-9]+/g," ").trim();
  if(/^(?:can i trust (?:my|the|this) (?:marker|pin)|how accurate is (?:my|the|this) (?:marker|pin)|check my marker)$/.test(q))return "evidence";
  if(/^(?:what (?:have i|did i) (?:do|done|achieve|accomplish|finish|turn in) (?:this session|so far)|(?:recap|summarize) (?:my|this) session|session recap)$/.test(q))return "recap";
  if(/^(?:what if i change plans|what else (?:can|could|should) i do(?: nearby| here| right now)?|compare my (?:plans|options)|what are my options(?: here| right now))$/.test(q))return "options";
  if(/^(?:which|what) (?:materials|reagents|items) (?:do i need to|should i|must i) (?:save|keep|hold onto)(?: for crafting)?$/.test(q))return "supplies";
  if(/^(?:how (?:do|can) i (?:walk|get) to (?:my|the) (?:next )?(?:stop|objective|quest)(?: on foot)?|walking directions to my next stop)$/.test(q))return "approach";
  if(/^(?:who (?:is|are) we waiting (?:on|for)|is (?:my|the) (?:party|group) ready(?: to hand in)?|what is (?:my|our) party doing)$/.test(q))return "party";
  return null;
}
function reply(topic,guide) {
  const j=guide.journal;
  if(topic==="evidence")return guide.evidence?.notes.join("\n") || "No verified marker for the current step. Check the quest text in WoW.";
  if(topic==="recap")return [`**This session · ${j.minutes} min**`,`${j.zones} areas · ${j.levels} levels gained · ${j.done} confirmed hand-ins`,
    ...j.entries.slice(0,6).map(e=>"• "+e.title)].join("\n");
  if(topic==="approach") {
    const first=guide.rows[0];
    if(first?.rank>=95 || guide.evidence?.conflict)return first.title+". "+first.detail;
    if(guide.route)return ["**"+guide.route.title+"**",...guide.route.steps.map((s,i)=>(i+1)+". "+s),
      "Walking reference reviewed "+guide.route.date+". Check the landmarks in WoW."].join("\n");
    const marker=guide.rows.find(r=>r.source==="Map proximity" || r.source==="Quest destination");
    return marker?.detail || "I can’t verify a walking connection to your current stop. Open World Map and check the quest marker and terrain.";
  }
  const choices=guide.choices.filter(c=>topic==="options" || c.page===(topic==="supplies"?"preparation":"party"));
  if(!choices.length){
    if(topic==="party")return guide.party || "I don’t have a recent shared quest report. Check Party Guide before leaving.";
    if(topic==="supplies")return "No verified shortage for your plan. Check the selected recipe and saved bag counts in Professions before selling.";
    return "No verified alternatives right now. Your current plan stays in place.";
  }
  return choices.map(c=>"**"+c.title+"** · "+c.source+"\n"+c.stops.join("\n")).join("\n\n");
}
module.exports={FieldSession,road,journalLog,guideTopic,reply};
