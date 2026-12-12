"use strict";

// Session only. Inputs are matched to the selected imported character by the caller.
// Distances are fractions of one map, never yards, path lengths or travel times.
const { distance, errand } = require("./adventure-intelligence.cjs");
const nearTurnIn = (s,log,here) => s?.kind === "turnin" &&
  ["verified-turn-in","game-waypoint"].includes(s.evidence) &&
  log.some(q=>q.id===s.questId && q.complete===true) && distance(here,s.where)<.13;

class LivingNow {
  trip(scene, trip, frame, group, now=Date.now()) {
    const s=this.session;
    if (!s) return;
    if (!trip) { s.returnPoint=null; return; }
    const view={...trip};
    if (s.returnPoint?.questId!==trip.questId || !trip.anchor ||
        distance(s.returnPoint?.anchor,trip.anchor)>.001 || now-s.returnPoint.at>1800000) s.returnPoint=null;
    if (trip.anchor && distance(frame.position,trip.anchor)<.025)
      s.returnPoint={questId:trip.questId,anchor:trip.anchor,where:{...frame.position},at:now};
    if (s.returnPoint && distance(frame.position,trip.anchor)>.08) view.back=s.returnPoint.where;
    const shared = group && [group, ...(group.others || [])].find(row => row.questId === trip.questId);
    if (shared) view.party={ready:shared.ready,active:shared.active};
    if (trip.hint) scene.note=trip.hint;
    if (scene.leaving && !trip.optional && scene.leaving.key!==s.task) {
      scene.leaving=null;scene.focus=trip.anchor;scene.mode="On task";scene.note=trip.outlook;
    }
    scene.trip=view;
  }
  clear() { this.session=null; }
  profession(owner,moment,now=Date.now()) {
    const s=this.session;
    if (!s || owner!==s.owner || !Number.isFinite(moment?.at) || moment.at>now ||
        now-moment.at>=60000 || moment.at<=(s.lastSkillAt??-1)) return;
    s.lastSkillAt=moment.at;
    s.skill={name:moment.skill,rank:moment.rank,until:moment.at+60000};
  }
  read(owner,frame,advice,now=Date.now()) {
    if (!owner || !frame) {
      this.clear();
      return { mode:"Last saved",live:false,quiet:true,note:"Live guidance will resume when this character reconnects." };
    }
    if (this.session?.owner!==owner || now<this.session.last || now-this.session.last>120000)
      this.session={owner,level:frame.level};
    const s=this.session, gap=now-s.last;
    s.last=now;
    const mode=frame.dead?"Recovery":frame.combat?"In combat":frame.afk?"Away":
      frame.inInstance?"In an instance":frame.resting?"Resting":null;
    if (mode) {
      if (!frame.questLog) s.returnPoint=null;
      s.paused ||= s.task;
      s.watch=s.stop=s.resume=null;
      return {mode,quiet:true,live:true,note:frame.dead?"Recover first. Your route will be checked again after revival.":
        frame.combat?"Suggestions are quiet until combat ends.":frame.resting?"A good time to check supplies and class training.":"Your outdoor route can wait."};
    }
    const here=frame.position, log=frame.questLog, task=advice?.nextAction;
    if (!here || !advice?.log?.live || !Array.isArray(log) || advice.automaticPlan?.status==="held" ||
        ["paused","parked"].includes(advice.expedition?.status)) {
      s.watch=s.stop=s.returnPoint=null;
      return {mode:!here?"Location unavailable":!advice?.log?.live || !Array.isArray(log)?"Last saved quest log":"Plan paused",
        live:true,quiet:true,note:"No live route changes until location, quest log and plan are ready."};
    }
    const tracked=task?.questId && log.find(q=>q.id===task.questId);
    const key=tracked && task.key;
    const city=[1453,1454,1455,1456,1457,1458].includes(here.mapId);
    const skill=s.skill?.until>now ? s.skill : null;
    const resource=skill?.name==="Herbalism"?"herb":skill?.name==="Mining"?"ore":null;
    if (skill && !s.skillTask) s.skillTask=key;
    if (!skill && s.skillTask) {
      if (now-s.skill.until<30000) s.paused ||= s.skillTask;
      s.skillTask=null;
    }
    if (s.paused && s.paused===key && !tracked.complete) s.resume={key,until:now+60000};
    s.paused=null;
    s.task=key;
    if (!key || s.resume?.key!==key || tracked.complete || now>=s.resume?.until) s.resume=null;
    if (frame.level>s.level) s.levelAt=now;
    if (frame.level) s.level=frame.level;

    // Require sustained movement in a small area, with the same watched objective.
    const mark=!skill && tracked && !tracked.complete && frame.quest?.id===task.questId && !frame.mounted &&
      JSON.stringify([key,frame.quest.objectivesDone,frame.questLogHash,here.mapId]);
    if (!mark) s.watch=null;
    else if (s.watch?.mark!==mark || gap>30000 || distance(here,s.watch.origin)>.075)
      s.watch={mark,origin:here,at:now,last:here,moves:0};
    else if (distance(here,s.watch.last)>.008) {
      s.watch.last=here; s.watch.moves++;
    }
    const stuck=Boolean(s.watch && s.watch.moves>=6 && now-s.watch.at>=300000);
    const prep=advice.automaticOptions?.preparation;
    const deadline=prep?.page==="guild" || task?.kind==="rally";
    const choices=[task,...(advice.recommendations||[]),...(advice.supplyLeads||[])].filter(a=>
      nearTurnIn(a,log,here) && !frame.turnedIn?.includes(a.questId) ||
      advice.allowErrands && distance(here,a?.where)<.13 && errand(a,frame,advice));
    const previous=choices.find(a=>a.key===s.stop?.key);
    const candidate=previous || choices.sort((a,b)=>distance(here,a.where)-distance(here,b.where))[0];
    if (!candidate) s.stop=null;
    else {
      const d=distance(here,candidate.where);
      if (!previous || distance(candidate.where,s.stop.where)>.001 || gap>30000)
        s.stop={key:candidate.key,where:candidate.where,best:d,last:d,moves:0};
      const stop=s.stop;
      stop.best=Math.min(stop.best,d);
      if (d-stop.last>.006) {stop.moves++;stop.last=d;}
      if (d<stop.last-.006) {stop.moves=0;stop.last=d;stop.until=0;}
      if (stop.best<.025 && d-stop.best>.035 && stop.moves>=2 && !stop.shown && !deadline && !(s.warned?.get(stop.key)>now)) {
        stop.until=now+45000;stop.shown=true;
        s.warned ||= new Map();
        for (const [key,until] of s.warned) if (until<=now) s.warned.delete(key);
        s.warned.set(stop.key,now+600000);
      }
    }
    const leaving=!deadline && s.stop?.until>now ? candidate : null;
    const ready=task?.kind==="turnin" && tracked?.complete;
    const title=deadline?"Group plans":leaving?"Before you leave":ready?"Ready to turn in":
      skill?(resource?"Gathering":"Profession milestone"):stuck?"Need a hint?":s.resume?"Welcome back":now-s.levelAt<90000?"Level up":
      frame.freeBagSlots===0?"Bags full":city?"In town":frame.mounted?"Traveling":tracked?"Questing":"Exploring";
    const note=deadline?(prep?.title||task.title):leaving?
      leaving.kind!=="turnin" ? "Leaving the area? "+leaving.title+". Check availability in game." :
      "Moving away from a ready hand-in on this map. "+leaving.title+" before heading farther?":
      ready?"Your live quest log confirms the hand-in is ready.":
      skill?skill.name+" reached "+skill.rank+". "+(resource?"Nearby map results favor recorded spots. Spawns are unconfirmed.":"Review the next rank in your professions."):
      stuck?"No new tracked milestone in five minutes of local movement. Check the quest for a prerequisite or an item count.":
      s.resume?"Your previous quest is still active. Pick up where you left off.":
      title==="Level up"?"Level "+frame.level+" reached. Check what your class can learn.":
      frame.freeBagSlots===0?"No free bag slots reported. Check supplies before the next pickup.":
      city?"Review class training and supplies while you’re in town.":
      advice.automaticOptions?.trip?"There’s another stop on this trip. Preview it before changing your plan.":
      log.filter(q=>q.complete).length+" of "+log.length+" quests ready to turn in.";
    const expires=leaving?s.stop.until:skill?skill.until:title==="Welcome back"?s.resume.until:title==="Level up"?s.levelAt+90000:null;
    return {live:true,mapId:here.mapId,expires,...(skill ? {milestone:{skill:skill.name,at:s.lastSkillAt}} : {}),resource:title==="Gathering"?resource:null,mode:title,note,quiet:false,stuck:title==="Need a hint?",
      leaving,resume:title==="Welcome back" && s.resume?{questId:task.questId}:null,focus:leaving?.where||task?.where||null};
  }
}
module.exports={LivingNow};
