"use strict";
(function(root){
  const KEY="bf-personal-companion-v1";
  const modes=["Quiet","Guide","Adventurer","Veteran"];
  const professions=["Mining","Herbalism","Skinning","Tailoring","Enchanting","Engineering","Fishing","Cooking","Alchemy","Blacksmithing","Leatherworking","First Aid","Jewelcrafting","Inscription"];
  const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const valid=(id,s)=>Boolean(id && s?.liveProfileId===id && s.signal==="live" && s.frame?.position &&
    !s.frame.combat && !s.frame.dead && !s.frame.afk);
  const count=n=>Number.isSafeInteger(n) && n>=0 ? Math.min(n,99999) : 0;
  function clean(r={}) {
    return {learning:r.learning===true,mode:modes.includes(r.mode)?r.mode:"Guide",interrupt:r.interrupt===true,
      sessions:Array.isArray(r.sessions)?r.sessions.filter(n=>Number.isInteger(n)&&n>0&&n<=720).slice(-12):[],
      skills:Object.fromEntries(professions.filter(k=>count(r.skills?.[k])).map(k=>[k,count(r.skills[k])])),
      solo:count(r.solo),group:count(r.group),detours:count(r.detours),grind:count(r.grind),zones:count(r.zones),
      chapters:Array.isArray(r.chapters)?r.chapters.slice(-12).filter(c=>Number.isSafeInteger(c?.at)&&c.at>0&&c.at<=8640000000000000)
        .map(c=>({at:c.at,done:count(c.done),zones:count(c.zones),levels:count(c.levels)})):[],
      bestHandIns:count(r.bestHandIns),bestAreas:count(r.bestAreas),progress:count(r.progress),active:count(r.active)};
  }
  function create(storage) {
    let rows=new Map(), last=null, notices=new Map();
    try {
      const saved=JSON.parse(storage.getItem(KEY));
      for(const [id,r] of saved.slice(-100)) if(typeof id==="string" && id.length<=128 && r) rows.set(id,clean(r));
    } catch {}
    const read=id=>clean(rows.get(id));
    function save(id,row) {
      if(!id || typeof id!=="string" || id.length>128) return false;
      const next=new Map(rows);
      if(row) next.set(id,clean(row)); else next.delete(id);
      if(next.size>100) return false;
      try {
        if(next.size) storage.setItem(KEY,JSON.stringify([...next])); else storage.removeItem(KEY);
        rows=next;return true;
      } catch {return false;}
    }
    function remove(id) {
      last=null;notices.clear();
      if(id!==undefined) return save(id,null);
      rows.clear();
      try {storage.removeItem(KEY);return true;} catch {return false;}
    }
    function set(id,key,value) {
      if(!["learning","mode","interrupt"].includes(key)) return false;
      if(key==="learning") last=null;
      return save(id,{...read(id),[key]:value});
    }
    function reset(id) {
      const {mode,interrupt}=read(id);last=null;notices.clear();
      return save(id,{mode,interrupt});
    }
    function recordSession(id,status,guide,now=Date.now()){
      if(!valid(id,status) || guide?.profileId!==id || guide.mapId!==status.frame.position.mapId ||
          !(guide.expiresAt>now) || !guide.journal)return false;
      const r=read(id);
      if(!r.learning)return false;
      const best=Math.max(r.bestHandIns,count(guide.journal.done));
      const areas=Math.max(r.bestAreas,count(guide.journal.zones));
      const j=guide.journal, chapters=r.chapters, previous=chapters.at(-1);
      const changed=Number.isSafeInteger(j.startedAt) && j.startedAt>0 && j.startedAt<=now &&
        (!previous || j.startedAt>=previous.at) && (j.done || j.levels || j.zones>1) &&
        (previous?.at!==j.startedAt || previous.done!==j.done || previous.levels!==j.levels || previous.zones!==j.zones);
      if(changed){
        if(previous?.at===j.startedAt)chapters.pop();
        chapters.push({at:j.startedAt,done:j.done,zones:j.zones,levels:j.levels});
      }
      return !!(changed || best>r.bestHandIns || areas>r.bestAreas) && save(id,{...r,chapters,bestHandIns:best,bestAreas:areas});
    }
    function minutes(id) {
      const r=read(id), times=r.sessions.filter(n=>n>=10).sort((a,b)=>a-b);
      if(!r.learning || !times.length) return 30;
      const typical=times[Math.floor(times.length/2)];
      return typical<23?15:typical<45?30:60;
    }
    function observe(id,status,now=Date.now(),advice) {
      if(!rows.get(id)?.learning || !valid(id,status)) {
        if(last && (last.id!==id || status?.liveProfileId!==id || status?.signal!=="live")) last=null;
        else if(last && !last.pause) {
          // Keep completed play fragments, but never bridge missing telemetry.
          const elapsed=now-last.at;
          if(elapsed>=0 && elapsed<60000) last.elapsed+=elapsed;
          last.pause=true;
        }
        return;
      }
      const f=status.frame, map=f.position.mapId;
      if(!Number.isSafeInteger(map) || map<1) return;
      const r=read(id);
      const fresh=!last || id!==last.id || now<last.at || now-last.at>=120000;
      if(fresh) last={id,at:now,map,minutes:0,elapsed:0};
      const s=last;
      let changed=false;
      if(advice?.profileId===id) {
        const shared=advice.cooperative?.questId;
        if(shared && shared!==s.shared){r.group++;changed=true;}
        s.shared=shared;
        const next=advice.expedition?.next;
        if(next?.choice==="accepted-detour" && next.key!==s.detour){r.detours++;s.detour=next.key;changed=true;}
      }
      if(!fresh && !s.pause && now-s.at<120000 && s.map!==map) {r.zones++;changed=true;}
      s.map=map;
      const xp=Number.isFinite(f.xpPercent) && Number.isInteger(f.level) ? f.level*100+f.xpPercent : null;
      if(fresh || s.pause) {
        Object.assign(s,{xp,log:f.questLogHash,sampleMap:map});
      } else {
        s.elapsed+=now-s.at;
        const whole=Math.floor(s.elapsed/60000);
        if(whole) {
          s.elapsed%=60000;
          if(!s.minutes) r.sessions.push(0);
          s.minutes=Math.min(720,s.minutes+whole);
          r.sessions[r.sessions.length-1]=s.minutes;
          r.active+=whole;
          if(xp!==null && s.xp!==null && xp>s.xp){
            r.progress++;
            if(s.sampleMap===map && Number.isInteger(f.questLogHash) && f.questLogHash===s.log) r.grind++;
          }
          Object.assign(s,{xp,log:f.questLogHash,sampleMap:map});
          changed=true;
        }
      }
      s.at=now;
      s.pause=false;
      if(changed) save(id,r);
    }
    function skill(id,status,m,now=Date.now()){
      if(!valid(id,status) || !rows.get(id)?.learning || !professions.includes(m?.skill) ||
         !Number.isFinite(m.at) || m.at>now || now-m.at>60000 || last?.id!==id || last.skillAt>=m.at) return;
      last.skillAt=m.at;
      const r=read(id);r.skills[m.skill]=(r.skills[m.skill]||0)+1;save(id,r);
    }
    function solo(id,status) {
      if(!valid(id,status) || !rows.get(id)?.learning) return;
      observe(id,status);
      if(last?.id!==id || last.solo) return;
      const r=read(id);r.solo++;last.solo=save(id,r);
    }
    function cue(id,status,key,now=Date.now()){
      const r=read(id);
      if(!valid(id,status)||r.mode==="Quiet"||!key) return false;
      const h=notices.get(id);
      if(h && (now-h.at<90000 || now-(h.seen.get(key)??-Infinity)<900000)) return false;
      const seen=h?.seen || new Map();
      for(const [k,t] of seen) if(now-t>=900000) seen.delete(k);
      seen.set(key,now);notices.set(id,{at:now,seen});return true;
    }
    return {set,reset,remove,read,recordSession,minutes,observe,skill,solo,cue};
  }

  function point(m){
    const n=m?.npc, a=n?.entities?.[0], p=a?.positions?.[0];
    if(m?.kind!=="npc" || n?.status!=="found" || n.entities?.length!==1 || !Number.isSafeInteger(a?.id) || a.id<=0 ||
       typeof a.name!=="string" || !a.name.trim() || !Number.isSafeInteger(p?.mapId) || p.mapId<=0 ||
       ![p.x,p.y].every(n=>Number.isFinite(n)&&n>=0&&n<=1)) return null;
    return {mapId:p.mapId,x:p.x,y:p.y,label:a.name.slice(0,100),npcId:a.id,kind:"npc",source:"Historical NPC interaction · approximate"};
  }
  function evidence(m){
    if(m.kind==="ai") return "AI prediction · check in game";
    if(m.kind==="npc") return point(m) ? m.npc.entities[0].build && m.npc.entities[0].sourceCommit
      ? "Last observed · historical community location" : "Last observed · approximate NPC location" : "Local NPC lookup";
    if(m.kind==="travel") return "Local travel reference · check conditions";
    if(m.kind==="intent" && m.itemId) return "Community observations · stock and drops may change";
    if(m.kind==="intent") return "Local Forever reference";
    return "Local guidance";
  }
  if(typeof module==="object" && module.exports){module.exports={create,point,evidence};return;}
  let storage;
  try {storage=root.localStorage;} catch {}
  const c=create(storage);
  const owner=()=>typeof state!=="undefined" && state && !characterSelectionPending() ? state.activeProfileId : null;
  const status=()=>root.LiveLink?.status?.();
  function tips(id){
    const r=c.read(id);
    if(!r.learning) return [];
    const result=[], skill=Object.entries(r.skills).sort((a,b)=>b[1]-a[1])[0];
    if(r.sessions.some(n=>n>=10)) result.push("Try a "+c.minutes(id)+" minute expedition. Your timed plan starts with that length.");
    if(r.bestHandIns || r.bestAreas) result.push("Session records · "+r.bestHandIns+" hand-ins · "+r.bestAreas+" areas visited.");
    if(skill) result.push("Look for "+skill[0]+" opportunities. You reached "+skill[1]+" recorded milestones.");
    if(r.group>r.solo) result.push("Check shared quests before splitting up. You had "+r.group+" shared quest signals.");
    if(r.solo>r.group) result.push("Try a solo objective. You chose solo play "+r.solo+" times.");
    if(r.detours) result.push("Check nearby errands before leaving. You accepted "+r.detours+" detours.");
    if(r.zones>=3 && r.zones>r.grind) result.push("Try Exploration on the map. You crossed zones "+r.zones+" times.");
    if(r.grind>=3 && r.grind>=r.zones) result.push("A short local loop may suit you. XP rose in the same zone without a quest log change for "+r.grind+" sampled minutes.");
    if(r.active>=10) result.push("XP rose during "+r.progress+" of "+r.active+" sampled minutes.");
    return result;
  }
  function panel(p){
    if(!p?.id) return "";
    const id=p.id,r=c.read(id), lines=tips(id);
    return `<details class="pc-panel" data-personal="${esc(id)}" data-living-disclosure="personal-${esc(id)}"><summary>Personal Companion <small>${r.mode} · ${r.learning?"Learning locally":"Learning off"}</small></summary>
      <div class="pc-controls">
      <label>Commentary<select data-pc="mode">${modes.map(m=>`<option${r.mode===m?" selected":""}>${m}</option>`).join("")}</select></label>
      <small>Quiet hides commentary. Guide gives practical hints. Adventurer adds ideas. Veteran keeps it short. Your in-game mode stays unchanged.</small>
      <label><input type="checkbox" data-pc="interrupt" ${r.interrupt?"checked":""} ${r.mode==="Quiet"?"disabled":""}> Show occasional tips on Now</label>
      <label><input type="checkbox" data-pc="learning" ${r.learning?"checked":""}> Learn locally for ${esc(p.name)}</label>
      <small>Uses active minutes, XP changes, zone changes, dates and counts from up to 12 sessions, profession milestones and plan choices. No chat or coordinates saved here. These patterns stay on this device.</small>
      ${r.learning?`<strong>Personal estimates</strong><ul>${lines.length?lines.map(l=>"<li>"+esc(l)+"</li>").join(""):"<li>Learning as you play with Live Link.</li>"}</ul>
      <button type="button" data-pc-solo>Playing solo this session</button>`:""}
      <button type="button" data-pc-reset>Forget patterns and stop learning</button></div></details>`;
  }
  function comment(id,scene){
    const r=c.read(id);
    if(!scene || r.mode==="Quiet" || scene.mode==="In combat" || scene.mode==="Away") return "";
    if(scene.quiet) return scene.note;
    if(r.mode==="Veteran") return scene.leaving?.title || scene.note.split(/(?<=\.) /)[0];
    const ideas=tips(id);
    if(r.mode==="Adventurer" && !ideas.length && !scene.stuck && !scene.leaving)
      return scene.note+" "+(scene.resource?"Look for a gathering stop along your route.":"Check World Map for discoveries along the way.");
    const idea=r.mode==="Adventurer" && ideas.length ? ideas[Math.floor(Date.now()/600000)%ideas.length] : null;
    return scene.note+(idea?" Personal estimate · "+idea:"");
  }
  function observeAdvice(id,a){
    if(id!==owner() || a?.profileId!==id) return;
    const live=status();c.observe(id,live,Date.now(),a);
    const r=c.read(id),scene=a.living;
    if(scene?.milestone) c.skill(id,live,scene.milestone);
    if(!r.interrupt || !scene?.live || scene.quiet || root.CommandCenter?.discoveryEnabled?.(id) ||
       !["Level up","Before you leave","Need a hint?","Welcome back","Ready to turn in"].includes(scene.mode)) return;
    if(c.cue(id,live,scene.mode+"-"+a.nextAction?.key)) root.toast?.(comment(id,scene));
  }
  function card(m,index) {
    // Travel has its own source card and keeps its route choices above the fold.
    if(m.role!=="assistant" || m.kind==="scope" || m.kind==="travel") return "";
    const spot=point(m);
    const item=m.kind==="intent" && Number.isSafeInteger(m.itemId) && m.itemId>0 ? m.itemId : null;
    const icon=item?"repair":spot?"hand-in":"quest";
    const portrait=spot && new Map([["cairne bloodhoof","tauren-male-warrior"],["thrall","orc-male-shaman"],["lady jaina proudmoore","human-female-mage"]]).get(spot.label.toLowerCase());
    const image=portrait?`<img alt="Illustrative archetype" title="Illustrative archetype" src="art/portraits/${portrait}.webp">`:
       `<span class="pc-art pc-${icon}" aria-hidden="true"></span>`;
    return `<div class="pc-evidence" ${spot?'data-zone-art="'+spot.mapId+'"':""}>
      <div class="pc-symbol">${image}${item?'<span data-pc-item="'+item+'"></span>':""}</div>
      <div><strong>${esc(evidence(m))}</strong>${spot?`<small>${esc(spot.label)} · ${esc(m.npc.entities[0].positions[0].mapLabel || "Map "+spot.mapId)} · ${(100*spot.x).toFixed(1)}, ${(100*spot.y).toFixed(1)}</small>`:""}
      ${m.personal?"<small>Personal memory selected for this question</small>":""}</div>
      ${spot?`<button type="button" data-pc-map="${index}">View on map</button>`:""}</div>`;
  }
  async function icons(chat){
    if(!chat) return;
    root.ZoneArt?.paint?.(chat);
    const spans=[...chat.querySelectorAll("[data-pc-item]")].slice(-12);
    if(!spans.length || !root.backstage?.gameItems) return;
    try{
      const list=await root.backstage.gameItems(spans.map(n=>Number(n.dataset.pcItem)));
      spans.forEach((span,i)=>{
        const file=list[i]?.iconFileId;
        if(!span.isConnected || !Number.isSafeInteger(file) || file<=0) return;
        span.innerHTML='<canvas width="40" height="40" class="game-icon" data-game-icon="'+file+'"></canvas>';
        root.GameIcons?.paint(span);
      });
    }catch{}
  }
  function edit(e) {
    const box=e.target.closest?.("[data-personal]");
    if(!box || box.dataset.personal!==owner()) return;
    const id=owner(),t=e.target;
    let ok;
    if(e.type==="change" && t.dataset.pc) ok=c.set(id,t.dataset.pc,t.tagName==="SELECT"?t.value:t.checked);
    else if(e.type==="click" && t.hasAttribute("data-pc-reset")) ok=c.reset(id);
    else if(e.type==="click" && t.hasAttribute("data-pc-solo")){
      if(!valid(id,status())) {root.toast?.("Connect Live Link outside combat first.");return;}
      c.solo(id,status());ok=true;
    } else return;
    if(!ok) root.toast?.("Could not save this preference on this device.");
    const selector=t.dataset.pc?'[data-pc="'+t.dataset.pc+'"]':"[data-pc=learning]";
    const wrap=document.createElement("div");
    wrap.innerHTML=panel(profile());
    const next=wrap.firstElementChild;next.open=true;box.replaceWith(next);
    next.querySelector(selector)?.focus({preventScroll:true});
  }
  document.addEventListener("change",edit);
  document.addEventListener("click",edit);
  document.addEventListener("DOMContentLoaded",()=>root.backstage?.onLiveLink?.(s=>c.observe(owner(),s)));
  root.PersonalCompanion={...c,card,icons,point,panel,comment,observeAdvice};
})(globalThis);
