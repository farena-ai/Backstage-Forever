"use strict";
// Render the real outlook component with fictional party observations and no network or game connection.
const assert = require("node:assert/strict");
module.exports = ["now","world-map"].map((route,index)=>({
  name:"shared-"+route,route,who:index?"Thessaly":"Aelora",clip:"[data-social-demo]",
  async steps({page}){
    await page.evaluate(surface=>{
      const host=document.createElement("div");
      host.dataset.socialDemo="";
      document.querySelector(".main").prepend(host);
      const expiresAt=Date.now()+60000;
      const make=(questId,title,ready,active,ownReady,mapped)=>({
        questId,title,titleKnown:true,ready,active,ownReady,expiresAt,
        stop:mapped?{questId,key:"test-"+questId}:null,
      });
      const cooperative={...make(101,"The Mountain Pass",1,2,true,false),
        others:[make(102,"Bring Back the Supplies",2,0,true,true),make(103,"Road to the Coast",0,2,false,true)]};
      const view=window.AdventureOutlook.selection({profileId:"demo",status:"ok",cooperative},{profileId:"demo",live:true});
      window.AdventureOutlook.paint(host,view,{esc:String,surface,onPartyMap:stop=>{host.dataset.picked=stop.questId;}});
      host.querySelector("details").open=true;
      host.scrollIntoView({block:"center"});
    },route);
    const card=page.locator("[data-social-demo]");
    assert.equal(await card.locator("[data-outlook-party-map]").count(),2);
    for(const id of [1,2]){
      await card.locator('[data-outlook-party-map="'+id+'"]').click();
      assert.equal(await card.getAttribute("data-picked"),String(101+id));
    }
  },
  async after({page}){await page.locator("[data-social-demo]").evaluate(e=>e.remove());}
}));
