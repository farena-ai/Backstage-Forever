"use strict";
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const assert = require("node:assert/strict");
const test = require("node:test");

test("partner page labels managed and publisher-only addons and exposes only valid install buttons", async () => {
  const calls = [];
  const brief = {connected:true,supported:true,addons:[
    {id:"questie",name:"Questie + QuestieDB",description:"Quest helper",installed:"12.16.0",latest:"12.17.0",status:"update",canInstall:true,direct:true},
    {id:"gathermate2",name:"GatherMate2",description:"Map <nodes>",latest:"1.52.7",status:"not-installed",canInstall:true,direct:true},
    {id:"auctionator",name:"Auctionator",description:"Shopping",installed:"1.0.0",status:"installed",canInstall:false,direct:false},
  ]};
  const output = {innerHTML:"",querySelectorAll:()=>[]};
  const status = {textContent:""};
  const check = {};
  const update = {disabled:true};
  const section = {open:true,isConnected:true,querySelector: selector => ({"[data-partner-output]":output,"[data-partner-status]":status,"[data-partner-check]":check,"[data-partner-update-all]":update})[selector]};
  const handlers = {};
  const root = {querySelector:() => section,addEventListener:(name,fn)=>{handlers[name]=fn;}};
  const context = {window:{},document:{activeElement:null}};
  runInNewContext(readFileSync(require.resolve("../src/renderer/partner-addons.js"), "utf8"),context);
  const view = context.window.PartnerAddons;
  view.init({
    root, active:()=>true, esc:value=>String(value).replaceAll("<","&lt;").replaceAll(">","&gt;"),
    api:{
      partnerAddonsStatus:async()=>brief,
      partnerAddonsCheck:async()=>brief,
      partnerAddonInstall:async id=>{calls.push(id);return {status:"installed",message:"Ready for next login"};},
      partnerAddonsUpdateInstalled:async()=>{calls.push("installed-only");return {status:"updated",message:"1 addon updated."};},
    },
  });
  assert.match(view.markup(), /data-living-disclosure="partner-addons"/);
  assert.match(view.markup(), /data-partner-update-all disabled>Update installed addons/);
  await view.refresh();
  assert.equal(update.disabled,false);
  assert.match(output.innerHTML, /data-partner-install="questie"[^>]*>Update/);
  assert.match(output.innerHTML, /data-partner-install="gathermate2"[^>]*>Install/);
  assert.doesNotMatch(output.innerHTML, /data-partner-install="auctionator"/);
  assert.match(output.innerHTML, /data-partner-source="auctionator"/);
  assert.match(output.innerHTML, /Map &lt;nodes&gt;/);
  await handlers.click({target:{closest:()=>({dataset:{partnerInstall:"questie"}})}});
  assert.deepEqual(calls,["questie"]);
  assert.equal(status.textContent,"Ready for next login");
  await handlers.click({target:{closest:()=>({dataset:{partnerUpdateAll:""}})}});
  assert.deepEqual(calls,["questie","installed-only"]);
  assert.equal(status.textContent,"1 addon updated.");
});
