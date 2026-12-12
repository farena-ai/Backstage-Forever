"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");

const renderer = fs.readFileSync(path.join(__dirname,"../src/renderer/live-guild.js"),"utf8");
const pick = vm.runInNewContext(renderer.slice(renderer.indexOf("  function groupPick("),
  renderer.indexOf("  function groupCard(")) + "groupPick", { ROLES:["tank","healer","damage"] });
const now = Date.now(), realm = "Test Realm", faction = "horde";
const board = { on:true, where:{realm,faction} };
const character = {usable:true,level:32,name:"Priest",realm,faction};
const row = {who:{name:"Leader",realm},kind:"lfm",need:{healer:1},place:"sm",level:36,
  at:new Date(now-1000).toISOString(),expiresAt:now+50000};

test("a party introduction needs a current explicit opening on the selected board",()=>{
  assert.equal(pick([row],character,board,"healer",now),row);
  for (const role of ["tank","unspecified","damage"]) assert.equal(pick([row],character,board,role,now),null);
  for (const change of [{on:false},{error:"offline"},{where:{realm,faction:"alliance"}},
    {mine:{...row,who:character,faction,kind:"lfg",roles:["healer"],place:"mc"}}]) {
    assert.equal(pick([row],character,{...board,...change},"healer",now),null);
  }
  for(const change of [{kind:"lfg"},{level:38},{who:character},{who:{name:"Other",realm:"Elsewhere"}},
    {expiresAt:now},{at:new Date(now+1).toISOString()},{need:null}]){
    assert.equal(pick([{...row,...change}],character,board,"healer",now),null);
  }
});

test("nearest level wins, then the freshest opening, without reordering the board",()=>{
  const older={...row,level:33,expiresAt:now+1000};
  const fresh={...row,level:31,expiresAt:now+2000};
  const rows=[row,older,fresh];
  assert.equal(pick(rows,character,board,"healer",now),fresh);
  assert.deepEqual(rows,[row,older,fresh]);
});
