"use strict";

// Local session state only. Watching is explicit and never posts a notice.
window.SocialProgress = (() => {
  const minute = 60000;
  let host, zone, order, timer;
  const frame = id => {
    const status = window.LiveLink?.status?.();
    return status?.signal === "live" && status.liveProfileId === id ? status.frame : null;
  };
  function watch(scope) {
    if (!host.owner() || host.profileId() !== scope.profileId ||
        frame(scope.profileId)?.position?.mapId !== scope.mapId)
      return "Enter this zone with the live link active to watch it.";
    if (zone) return "Already watching. Stop watching before starting another check.";
    zone = { ...scope, owner:host.owner(), until:Date.now()+20*minute, next:0, rows:[] };
    sync();
    return "Watching for matching live quests on Now, World Map and Party.";
  }
  function refresh(scope, action, view) {
    if (!zone || zone.profileId !== scope.profileId) return;
    zone.request = null;
    zone.next = Date.now()+minute;
    zone.rows = scope.mapId === zone.mapId ? view.notices || [] : [];
    zone.mine = view.mine;
    zone.paused = view.status !== "ok";
    sync();
  }
  async function check(z) {
    const token = z.request = {};
    z.next = Date.now()+minute;
    let view;
    try {
      view = await window.backstage.soloNotice("browse",{profileId:z.profileId,mapId:z.mapId});
    } catch { view = {status:"offline"}; }
    if (zone===z && z.request===token) refresh(z,"browse",view);
  }
  const goals={quest:"Quest objectives",elite:"Elite objective",explore:"Exploration",dungeon:"Dungeon quest",gather:"Gathering",craft:"Crafting"};
  const caption=row=>(row.purpose==="bounty"?"Bounty":"Volunteer")+" · "+goals[row.activity]+" · Lv "+row.band+"–"+(row.band+4)+" · "+Math.max(1,Math.ceil((row.expiresAt-Date.now())/minute))+" min left";
  const invitation=row=>"Hi, "+(row.purpose==="bounty"?"can I help with ":"could you help with ")+row.title+" ("+goals[row.activity]+")?";
  function match(z, live) {
    if (!live || live.position?.mapId!==z.mapId || !window.LiveLink.status()?.questPreview) return;
    const eligible = z.rows.filter(row => row.expiresAt>Date.now() && row.mapId===z.mapId &&
      live.questLog?.some(q=>q.id===row.questId) && !live.turnedIn?.includes(row.questId));
    const mine = z.mine;
    const role = mine?.expiresAt>Date.now() && mine.mapId===z.mapId && mine.purpose;
    const level=live.level||host.character()?.level;
    if(role && mine.activity){
      const compatible=eligible.filter(r=>r.questId===mine.questId && r.activity===mine.activity &&
        r.purpose===(role==="bounty"?"volunteer":"bounty") && Math.abs(mine.band-r.band)<=5);
      return compatible.sort((a,b)=>Math.abs(a.band-mine.band)-Math.abs(b.band-mine.band) || b.expiresAt-a.expiresAt)[0];
    }
    if(!role && Number.isInteger(level)){
      const band=1+5*Math.floor((level-1)/5);
      const close=eligible.filter(r=>r.activity && Math.abs(band-r.band)<=5)
        .sort((a,b)=>Math.abs(a.band-band)-Math.abs(b.band-band) || b.expiresAt-a.expiresAt);
      if(close.length)return close[0];
    }
    return (role && eligible.find(r=>r.questId===mine.questId && !r.activity && r.purpose && r.purpose!==role)) ||
      eligible.find(r=>!r.activity && (!role || r.purpose!==role || r.questId!==mine.questId));
  }
  function bag() {
    const materials=host.character()?.readiness?.workshop?.materials;
    if (materials?.complete && materials.scope==="bags-0-4" && Array.isArray(materials.items) &&
        Date.parse(materials.observedAt)<=Date.now()) return materials;
  }
  const count = (bag,id) => bag.items.find(row=>row.itemId===id)?.count ?? 0;
  function track(m) {
    const b=bag(), owner=host.owner();
    if (order) return host.notify("Finish tracking your current request first.");
    const rows=m.shoppingList.rows.filter(r=>r.projectedPurchase>0 && !r.steps?.length);
    if (!owner || host.profileId()!==m.character.id || !m.batchCurrent || !b || !rows.length ||
        b.observedAt!==m.coverage?.materials?.observedAt ||
        rows.some(r=>count(b,r.itemId)!==r.have || !Number.isSafeInteger(r.projectedPurchase)))
      return host.notify("Refresh your saved bag counts before tracking materials.");
    order={ owner, build:host.character().clientBuild, title:m.selectedRecipe.name, rows,
      observed:b.observedAt, start:Date.now(), until:Date.now()+30*minute };
    sync();
    host.root.querySelector("[data-social-progress]")?.scrollIntoView({block:"nearest"});
  }
  function supplies(o) {
    const b=bag();
    const newer=b && b.observedAt>o.observed && Date.parse(b.observedAt)>=Math.floor(o.start/1000)*1000;
    const rows=o.rows.map(r=>({...r,got:newer?Math.max(0,Math.min(r.projectedPurchase,count(b,r.itemId)-r.have)):0}));
    const done=rows.every(r=>r.got===r.projectedPurchase);
    const text=rows.map(r=>host.esc(r.name)+" "+r.got+"/"+r.projectedPurchase).join(" · ");
    return '<section class="bf-path team-up"><div><h3>'+host.esc(o.title)+' · '+(done?"Supplies covered":"Material request")+
      '</h3><p>'+text+'</p><small>'+(newer?"Net increase in saved bags from any source.":"Save in WoW with /reload or logout to check your bags.")+
      '</small></div><button data-order-end>'+(done?"Finish":"Stop tracking")+'</button></section>';
  }
  function sync() {
    clearTimeout(timer);
    const now=Date.now(), owner=host.owner(), live=frame(host.profileId());
    if (order && (order.owner!==owner || order.build!==host.character()?.clientBuild || now>=order.until || now<order.start)) order=null;
    if (zone && (zone.owner!==owner || now>=zone.until || now<zone.until-20*minute ||
        (live?.position?.mapId && live.position.mapId!==zone.mapId))) zone=null;
    let html="";
    if (zone || order) timer=setTimeout(sync,5000);
    if (!live?.combat && !live?.dead) {
      if (zone) {
        const here=live?.position?.mapId===zone.mapId;
        if (here && now>=zone.next && !zone.request) void check(zone);
        const row=match(zone,live);
        const title=row ? (row.activity?caption(row):row.purpose==="mentor"?"Mentor available":row.purpose==="learner"?"Help requested":"Quest together") :
          !here?"Waiting for live location":zone.paused?"Meetups offline · retrying":"Watching for shared quests";
        html='<section class="bf-path team-up"><div><h3>'+title+(row?.activity?"":" · "+Math.ceil((zone.until-now)/minute)+" min left")+'</h3>'+
          (row?'<p>'+host.esc(row.title)+' · '+host.esc(row.contact)+'</p></div><button data-zone-copy="'+host.esc(row.id)+'">Copy whisper</button>':'</div>')+
          '<button class="subtle" data-zone-end>Stop watching</button></section>';
      }
      if (order) html+=supplies(order);
    }
    const el=host.root.querySelector("[data-social-progress]");
    if (el && el.dataset.rendered!==html) { el.innerHTML=html; el.dataset.rendered=html; }
  }
  function init(value) {
    host=value;
    window.addEventListener("bf-live-status",sync);
    host.root.addEventListener("click",e=>{
      const button=e.target.closest("[data-zone-end],[data-order-end],[data-zone-copy]");
      if (!button) return;
      if (button.hasAttribute("data-zone-end")) zone=null;
      if (button.hasAttribute("data-order-end")) order=null;
      sync();
      if (!zone || !button.dataset.zoneCopy) return;
      const row=match(zone,frame(zone.profileId));
      if (row?.id!==button.dataset.zoneCopy) return;
      const text=window.SoloHandoffModel.chatText(row.activity?invitation(row):"Hi, want to team up for "+row.title+"?");
      if (text) navigator.clipboard.writeText("/w "+row.contact+" "+text).then(()=>host.notify("Copied. Paste in WoW when ready."),()=>host.notify("Couldn’t copy the whisper."));
    });
  }
  return {init,watch,track,refresh,sync,caption,invitation};
})();
