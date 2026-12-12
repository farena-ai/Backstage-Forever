"use strict";
// Isolated test profiles. No game connection, player data or community requests.
const assert=require("node:assert/strict");
module.exports=["now","world-map","assistant"].map((route,i)=>({
  route, who:i===1?"Thessaly":"Aelora", name:"guide-"+route, clip:"[data-guide-example]",
  async steps({page}) {
    await page.evaluate(surface=>{
      const host=document.createElement("div");
      host.dataset.guideExample="";
      document.querySelector(".main").prepend(host);
      const frame={position:{mapId:1413,x:.41,y:.54}};
      const now=Date.now();
      const model={profileId:"sample",key:"quest:102",mapId:1413,expiresAt:now+59000,
        journal:{minutes:24,levels:1,zones:2,ready:2,done:1,entries:[
          {at:now,title:"Ready · The Missing Supplies"},{at:now-90000,title:"Level 17"},{at:now-120000,title:"The Barrens"}]},
        choices:[{title:"Clear my log",source:"Live log · map distance",benefit:"Two hand-ins on this map.",
          stops:["The Missing Supplies · 41.0, 54.0","Across the pass · 39.4, 52.6"],page:"quest-guide"},
          {title:"Stock the workshop",source:"Last saved · verify inventory",benefit:"Check known supplies before making another trip.",
            stops:["Linen Cloth · 8 short · check bank"],page:"preparation"}],
        rows:[{title:"Make this trip count",detail:"Two hand-ins share this area. Check both before leaving the outpost.",kind:"travel",page:"world-map",source:"Nearby stops"},
          {title:"Keep Linen Cloth for crafting",page:"preparation",kind:"supply",source:"Saved bags",detail:"Last saved · 8 short for your planned crafts."}]};
      const guide=window.LivingGuide.create();
      const refresh=()=>guide.paint(host,model,{esc:String,profileId:"sample",context:"sample",live:true,frame,refresh,surface});
      refresh();host.querySelector("details").open=true;
      host.querySelector('[data-lg-fold="'+(surface==="world-map"?"journal":"compare")+'"]').open=true;
    },route);
    const h=page.locator("[data-guide-example]");
    assert.equal(await h.locator("details[open]").count(),2);
    assert.ok(await h.evaluate(node=>[...node.querySelectorAll("img")].every(n=>n.naturalWidth>0)&&node.scrollWidth<=node.clientWidth+1));
    if(route==="assistant"){
      await h.evaluate(n=>n.style.setProperty("width","315px"));
      const problems=await h.evaluate(n=>{
        const out=[],box=n.getBoundingClientRect();
        if(n.scrollWidth>n.clientWidth+1)out.push("host");
        const walk=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);
        for(let text=walk.nextNode();text;text=walk.nextNode()){
          if(!text.nodeValue.trim())continue;
          const range=document.createRange();range.selectNodeContents(text);
          const button=text.parentElement.closest("button");
          const bounds=button?.getBoundingClientRect()||box;
          for(const line of range.getClientRects()){
            if(!line.width || !line.height)continue;
            if(line.left<Math.max(bounds.left,box.left)-1 || line.right>Math.min(bounds.right,box.right)+1)out.push(text.nodeValue);
          }
        }
        return out;
      });
      assert.deepEqual(problems,[]);
    }
    await h.scrollIntoViewIfNeeded();
  },
  async after({page}) {
    const h=page.locator("[data-guide-example]");
    await h.locator("[data-lg-skip]").click();
    assert.match(await h.locator(".lg-panel>summary").innerText(),/Linen Cloth/i);
    await h.locator("[data-lg-mute]").click();
    assert.ok(await h.isHidden());
    await h.evaluate(el=>el.remove());
    const toggle=page.locator("[data-switch-layout]");
    await toggle.click();assert.equal(await page.locator(".primary-navigation button").count(),5);
    if(route==="world-map"){
      assert.equal(await page.locator(".rail-links [data-nav=quest-guide]").count(),1);
      await page.locator(".primary-navigation [data-nav=characters]").press("Enter");
      await page.locator(".rail-links [data-nav=ledger]").waitFor();
      assert.equal(await page.locator(".primary-navigation button").count(),5);
      await page.locator(".primary-navigation [data-nav=company]").click();
      await page.locator(".rail-links [data-nav=party]").waitFor();
    }
    await toggle.click();assert.equal(await page.locator(".primary-navigation button").count(),8);
  }
}));
