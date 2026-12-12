"use strict";
window.LivingGuide=(function create(){
  const pages=new Map(Object.entries({
    "world-map":"World Map",travel:"Travel", "quest-guide":"Quests",party:"Party",guild:"Guild",
    preparation:"Professions",ledger:"Bags & bank",sheet:"Character sheet",dungeons:"Dungeons",
    characters:"Characters", "ledger-gold":"Gold & prices",alts:"All characters",attunements:"Attunements","ledger-reputation":"Reputation",now:"Now",journey:"Journey"
  }));
  const icons={group:"helpers",travel:"finding-your-way",quest:"adventure-compass",time:"live-link",
    supply:"your-character",gear:"your-character",reward:"your-character"};
  let owner, muted=new Map(), quietUntil=0, timer;
  function choose(model,context,now) {
    if (owner!==context) {owner=context;muted.clear();quietUntil=0;}
    for(const [key,until] of muted) if(now>=until)muted.delete(key);
    if(!model || model.expiresAt<=now || quietUntil>now)return [];
    return model.rows.filter(r=>!muted.has(r.kind+"|"+r.title));
  }
  function trail(atlas,id,here,now) {
    if(!here || !atlas?.enabled?.(id))return null;
    const [visit,previous]=atlas.visitSegments(id,here.mapId);
    const valid=v=>v && v.mapId===here.mapId && v.points.length>1 && v.points.every(p=>
      p.length===2 && p.every(n=>Number.isFinite(n) && n>=0 && n<=1));
    if(!valid(visit)||visit.lastAt>now||now-visit.lastAt>120000)return null;
    const far=p=>Math.hypot(p[0]-here.x,p[1]-here.y);
    if(!(far(visit.points.at(-1))<.04))return null;
    const points=visit.points.slice(-80);
    const back=points.slice(0,-1).reverse().find(p=>far(p)>.014);
    if(!back)return null;
    return {points,back,previous:valid(previous)?previous.points.slice(-80):[]};
  }
  function sketch(t) {
    const all=t.points.concat(t.previous);
    const xs=all.map(p=>p[0]),ys=all.map(p=>p[1]);
    const width=Math.max(...xs)-Math.min(...xs),height=Math.max(...ys)-Math.min(...ys);
    const zoom=Math.min(282/(width||.001),108/(height||.001));
    const xy=p=>[(150+zoom*(p[0]-Math.min(...xs)-width/2)).toFixed(1),(62+zoom*(p[1]-Math.min(...ys)-height/2)).toFixed(1)];
    const path=(pts,color,dash)=>'<polyline points="'+pts.map(p=>xy(p).join(",")).join(" ")+'" stroke="'+color+'" stroke-dasharray="'+dash+'" stroke-linejoin="round" stroke-width="2" fill="none"/>';
    const mark=(p,c)=>'<circle cx="'+xy(p)[0]+'" cy="'+xy(p)[1]+'" r="4" fill="'+c+'" stroke="#15110c" stroke-width="1.5"/>';
    return '<svg role="img" aria-label="Your recent trail, north up" viewBox="0 0 300 124" class="lg-trace">'+
      (t.previous.length?path(t.previous,"#8cbbce","4 4"):"")+path(t.points,"#e4b568","none")+mark(t.back,"#ef9642")+mark(t.points.at(-1),"#fff9d2")+'</svg>'+
      '<p>Last sample in white · earlier point in orange at '+t.back.map(n=>(n*100).toFixed(1)).join(", ")+'. '+
      (t.previous.length?"Dashed blue shows the previous visit. ":"")+'Lines join your own samples and can cross obstacles.</p>';
  }
  const plural=(n,word)=>n+" "+word+(n===1?"":"s");
  function milestones(j,esc) {
    const list=[
      ["chain","Hand in three quests",j.done,3],
      ["zone","Visit three areas",j.zones,3],
      ["upgrade","Gain a level",j.levels,1]
    ];
    const medals=list.map(([icon,label,n,goal])=>'<div class="lg-medal-card'+(n>=goal?' earned':'')+'"><img src="art/moments/'+icon+'.png" alt=""><div><strong>'+label+'</strong><span>'+ (n>=goal?"✓ Complete":n+" of "+goal)+'</span></div></div>').join("");
    const notes=j.entries.map(e=>'<li><time>'+esc(new Date(e.at).toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"}))+'</time>'+esc(e.title)+'</li>').join("");
    return '<small>Personal challenges · this session only</small><div class="lg-medals">'+medals+'</div><ul class="lg-history">'+notes+'</ul>';
  }
  function recap(j) {
    return "My Forever session · "+j.minutes+" min · "+plural(j.done,"hand-in")+" · "+plural(j.zones,"area")+" visited · "+plural(j.levels,"level")+" gained";
  }
  function order(choices,r){
    if(!r?.learning)return choices;
    // A preference changes only the previews, never the shared next stop.
    const score=c=>c.page==="party" && r.group>r.solo ? 4 :
      c.page==="preparation" && Object.values(r.skills).some(n=>n>0) ? 3 :
      c.page==="world-map" && r.detours ? 2 :
      c.page==="quest-guide" && r.solo>r.group ? 1 : 0;
    return choices.slice().sort((a,b)=>score(b)-score(a));
  }
  function paint(host,model,{esc,context,profileId,live,frame,refresh,surface}){
    if(!host)return;
    clearTimeout(timer);
    const now=Date.now(), preferences=profileId && window.PersonalCompanion?.read?.(profileId), mode=preferences?.mode;
    const ok=live && (!model?.signal || model.signal===JSON.stringify([frame?.quest?.id,frame?.quest?.objectivesDone,frame?.target?.npcId,!!frame?.inInstance,!!frame?.resting,frame?.freeBagSlots])) && !frame?.combat && !frame?.dead && !frame?.afk && model?.profileId===profileId &&
      frame?.position?.mapId===model?.mapId && mode!=="Quiet";
    const rows=choose(ok?model:null,context,now);
    const head=rows[0];
    if(!head) {
      host.guide=null;
      host.replaceChildren();host.hidden=true;host.guideKey=null;
      return;
    }
    timer=setTimeout(()=>{if(host.isConnected && host.guide===model)paint(host,null,{esc,context,profileId});},Math.max(1,model.expiresAt-now));
    host.guide=model;
    const j=model.journal, route=model.route;
    const trace=frame.inInstance?null:trail(window.LivingAtlas,profileId,frame.position,now);
    const choices=order(model.choices||[],preferences);
    if(preferences?.learning)window.PersonalCompanion.recordSession(profileId,window.LiveLink?.status?.(),model,now);
    const key=JSON.stringify([context,model.key,model.mapId,model.minutes,rows,route,model.evidence,j,mode,surface,choices,trace]);
    if(host.guideKey===key)return;
    const opened=[...host.querySelectorAll("details[open]")].map(d=>d.dataset.lgFold);
    const focus=host.contains(document.activeElement)?document.activeElement?.dataset.lgFocus:null;
    const same=host.guideOwner===context && host.guideStep===model.key;
    host.guideKey=key;host.guideOwner=context;host.guideStep=model.key;host.hidden=false;
    const link=page=>pages.has(page)&&page!==surface?'<button type="button" data-lg-focus="'+page+'" data-nav="'+page+'">'+pages.get(page)+' →</button>':"";
    const zone=window.ZoneArt?.nameFor(model.mapId)||"Your journey";
    const fold=(id,label,inside)=>'<details data-lg-fold="'+id+'"><summary data-lg-focus="'+id+'">'+label+'</summary>'+inside+'</details>';
    const actions=rows.slice(1).map(r=>'<li><div><small>'+esc(r.source)+'</small><strong>'+esc(r.title)+'</strong><p>'+esc(r.detail)+'</p></div>'+link(r.page)+'</li>').join("");
    const journal=milestones(j,esc);
    const compare=choices.map(r=>'<section><small>'+esc(r.source)+'</small><strong>'+esc(r.title)+'</strong><p>'+esc(r.benefit)+'</p><ol>'+r.stops.map(s=>'<li>'+esc(s)+'</li>').join("")+'</ol>'+link(r.page)+'</section>').join("");
    const art=window.ZoneArt?.url(model.mapId);
    const card='<div class="lg-recap">'+(art?'<img alt="" src="'+esc(art)+'">':"")+'<small>Campfire · copy preview</small><p>'+esc(recap(j))+'</p><button type="button" data-lg-copy data-lg-focus="copy">Copy recap</button> <span role="status"></span></div>';
    host.innerHTML=`<details class="lg-panel" data-lg-fold="main">
      <summary data-lg-focus="main">
        ${art?'<img class="lg-scene" alt="" src="'+esc(art)+'">':""}
        <img class="lg-medal" alt="" src="art/icons/${icons[head.kind]||"adventure-compass"}.png">
        <div><small>Living Guide · ${esc(zone)} · ${esc(head.source)}</small>
        <strong>${esc(head.title)}</strong></div><span class="lg-open" aria-hidden="true">⌄</span>
      </summary>
      <div class="lg-body"><p>${esc(head.detail)}</p>
      <div class="lg-actions">${link(head.page)}
      <button type="button" data-lg-focus="skip" data-lg-skip>Skip this tip</button>
      <button type="button" data-lg-focus="mute" data-lg-mute>Quiet for 10 min</button></div>
      ${model.evidence?.notes.length?fold("evidence","Check the sources",model.evidence.notes.map(n=>"<p>"+esc(n)+"</p>").join("")):""}
      ${route?fold("road","Walking directions · "+esc(route.title),'<p>'+(route.zones||[]).map(esc).join(' → ')+'</p><ol>'+route.steps.map(t=>"<li>"+esc(t)+"</li>").join("")+"</ol><p>Walking reference · "+esc(route.date)+". Check current landmarks in WoW.</p>"):""}
      ${compare?fold("compare","What if I change plans?",'<p>Compare your options. Your current goal stays in place.</p><div class="lg-options">'+compare+'</div>'):""}
      ${trace?fold("trail","Retrace my steps",sketch(trace)+link("world-map")):""}
      ${actions?fold("ideas","Other options · "+(rows.length-1),'<ul>'+actions+'</ul>'):""}
      ${journal?fold("journal","This session · "+j.minutes+" min · "+j.done+" turned in",journal+card+'<small>Titles stay in memory. Local learning can remember session dates and counts.</small>'):""}
      </div></details>`;
    if(same)for(const d of host.querySelectorAll("details"))d.open=opened.includes(d.dataset.lgFold);
    if(same&&focus) [...host.querySelectorAll("[data-lg-focus]")].find(n=>n.dataset.lgFocus===focus)?.focus({preventScroll:true});
    const copy=host.querySelector("[data-lg-copy]");
    if(copy)copy.onclick=async()=>{
      if(!host.isConnected || owner!==context || host.guideKey!==key || host.guide.expiresAt<=Date.now())return;
      const status=copy.nextElementSibling;
      try {await navigator.clipboard.writeText(recap(j));status.textContent="Copied. Paste it when ready.";}
      catch {status.textContent="Select the preview above and copy it.";}
    };
    host.querySelector("[data-lg-skip]").onclick=()=>{
      if(owner!==context||host.guideKey!==key||host.guide.expiresAt<=Date.now())return;
      muted.set(head.kind+"|"+head.title,Date.now()+30*60000);
      refresh();
    };
    host.querySelector("[data-lg-mute]").onclick=()=>{
      if(owner!==context||host.guideKey!==key)return;
      quietUntil=Date.now()+600000;refresh();
    };
  }
  function chronicle(profile,esc) {
    const r=profile?.id && window.PersonalCompanion?.read(profile.id);
    if (!r?.learning || !r.chapters?.length) return "";
    const pages=r.chapters.slice().reverse().map(c=>
      '<article><img src="art/heroes/journey.webp" alt="" loading="lazy"><div><small>'+esc(window.I18n?.when?.(c.at) || new Date(c.at).toISOString().slice(0,10))+
      '</small><strong>'+c.done+' hand-ins · '+c.zones+' areas</strong><p>'+c.levels+' levels gained</p></div></article>');
    return '<details class="jr-card lg-book"><summary>Campfire journal · '+pages.length+
      '</summary><p>Last observed milestones from sessions with local learning on. Forget patterns clears this journal.</p><div class="lg-pages">'+pages.join("")+'</div></details>';
  }
  return {chronicle,paint,choose,trail,create,order,recap};
})();
