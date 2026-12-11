"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");

function lua(input) {
  const result = spawnSync(process.execPath, [require.resolve("./lua-stdin.cjs")], {
    cwd: path.join(__dirname, ".."), input, encoding: "utf8", timeout: 30000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
}

test("final serialization remeasures trimmed inactive tables even if the first pass cached them", () => {
  const source = fs.readFileSync(path.join(__dirname, "../addon/BackstageForever/BackstageForever.lua"), "utf8");
  lua(source + String.raw`
local old={id='old',ledger={prices={100,200}}}
local data={schema=1,activeId='active',observedAt=100,characters={{id='active'},old}}
local first,nodes=encodePayload(data,encodedCharCache)
old.ledger.prices=nil
local trimmed,count=encodePayload(data)
assert(first:find('prices') and not trimmed:find('prices'))
assert(count==nodes-3 and #trimmed<#first)
`);
});

test("inactive lockouts stay private and trimming publishes only the detached, current roster", () => lua(String.raw`
local fire,now= nil,100
CreateFrame=function() return {RegisterEvent=function() end,SetScript=function(_,_,fn) fire=fn end} end
time=function() return now end
InCombatLockdown=function() return false end
UnitGUID=function() return 'active' end
UnitFullName=function() return 'Anna','Realm' end
UnitClass=function() return 'Mage' end
UnitLevel=function() return 10 end
BackstageForeverExport=[[{"schema":1,"characters":[{"id":"old","name":"Old","updatedAt":1,"lockouts":{"rows":[{"n":"Keep"}]},"settingsProfiles":{"profiles":["old-profile"]}}]}]]
dofile('addon/BackstageForever/BackstageForever.lua')
fire(nil,'PLAYER_LOGIN')
local snapshot=BackstageForeverRosterLockouts()
snapshot[1].rows[1].n='Changed'
snapshot[1].rows[2]={n='Added'}
local rows=BackstageForeverRosterLockouts()[1].rows
assert(#rows==1 and rows[1].n=='Keep','a consumer changed the cached roster')
local padding=1048576-#BackstageForeverExport-25
BackstageForeverProfileSnapshot=function() return {profiles={string.rep('X',padding)}} end
now=101 fire(nil,'PLAYER_LEVEL_UP')
assert(#BackstageForeverExport<1048576 and BackstageForeverExport:find('"observedAt":101',1,true))
assert(not BackstageForeverExport:find('old-profile',1,true) and BackstageForeverExport:find('XXXXX',1,true))
assert(BackstageForeverExport:find('Keep',1,true))
BackstageForeverProfileSnapshot=nil
now=102 fire(nil,'PLAYER_ENTERING_WORLD')
assert(BackstageForeverExport:find('"observedAt":102',1,true) and not BackstageForeverExport:find('old-profile',1,true))
`));

test("every dock button invokes the corresponding addon action and honors combat lockdown", () => lua(String.raw`
local buttons,frame,locked,called,arg={},nil,false,nil,nil
for _,module in ipairs({'Coach','Ask','AdvisorMap','Route','Atlas','Talents','Bag','Assist','Lockouts','Recap','Skin','Options'}) do
    dofile('addon/BackstageForever/BackstageForever'..module..'.lua')
end
InCombatLockdown=function() return locked end
CreateFrame=function(kind)
    local f={SetScript=function(self,k,fn) self[k]=fn end,Show=function(self) self.shown=true end,
        Hide=function(self) self.shown=false end,IsShown=function(self) return self.shown end}
    if kind=='Button' then buttons[#buttons+1]=f else frame=f end
    return f
end
local actions={ask={'AskOpen'},next={'Next'},route={'RouteCommand','route guide'},atlas={'AtlasCommand','atlas'},
    talents={'TalentsCommand','talents'},bag={'BagCommand','bag'},train={'AssistCommand','train'},
    lockouts={'LockoutsCommand','lockouts'},recap={'RecapToggle'},mode={'ModeCommand','mode toggle'},options={'OptionsToggle'},close={}}
dofile('addon/BackstageForever/BackstageForeverDock.lua')
for i,tile in ipairs(BackstageForeverDockTiles()) do
    local action=assert(actions[tile.id],tile.id)
    actions[tile.id]=nil
    if action[1] then
        local name='BackstageForever'..action[1]
        assert(type(_G[name])=='function',name)
        _G[name]=function(v) called,arg=tile.id,v end
    end
    if not frame or not frame.shown then assert(BackstageForeverDockToggle()) end
    locked=true called=nil buttons[i]:OnClick()
    assert(not called and frame.shown)
    locked=false buttons[i]:OnClick()
    assert((called==tile.id and arg==action[2]) or (tile.id=='close' and not called),tile.id)
    assert(frame.shown==(tile.id=='mode'))
end
assert(not next(actions))
`));

test("health loss is per-life, recent, bounded and skips unavailable observations", () => lua(String.raw`
local fire,hp,t,locked,shown,body=nil,100,0,false,false,''
local secret={}
issecretvalue=function(v) return v==secret end
UnitName=function() return 'Unrelated Target' end
UnitHealth=function() return hp end
GetTime=function() return t end
InCombatLockdown=function() return locked end
CreateFrame=function()
    return {RegisterEvent=function() end,SetScript=function(_,k,fn) if k=='OnEvent' then fire=fn end end,
        CreateFontString=function() return {SetText=function(_,s) body=s end} end,
        Show=function() shown=true end,Hide=function() shown=false end}
end
dofile('addon/BackstageForever/BackstageForeverRecap.lua')
local function sample(v) hp=v fire(nil,'UNIT_HEALTH','player') end
fire(nil,'PLAYER_ENTERING_WORLD')
fire(nil,'PLAYER_TARGET_CHANGED')
sample(90)
assert(#BackstageForeverRecapHits()==1,'first drop after login')
sample(secret) sample(60) sample(100)
assert(#BackstageForeverRecapHits()==1,'never bridge missing health')
t=30 sample(90)
assert(#BackstageForeverRecapHits()==1,'expire old losses')
for i=1,7 do sample(90-i) end
locked=true hp=0 fire(nil,'PLAYER_DEAD')
assert(not shown)
t=50 locked=false fire(nil,'PLAYER_REGEN_ENABLED')
assert(shown and body:find('83 HP',1,true) and not body:find('Unrelated') and not body:find('overkill'),body)
local hits=BackstageForeverRecapHits()
assert(#hits==6 and hits[6].amount==83 and hits[6].remaining==0 and not hits[6].source)
sample(0) hp=120 fire(nil,'PLAYER_ALIVE')
assert(not shown and #BackstageForeverRecapHits()==0)
sample(110) sample(0) fire(nil,'PLAYER_DEAD')
assert(#BackstageForeverRecapHits()==2 and not body:find('83 HP',1,true))
hp=100 fire(nil,'PLAYER_UNGHOST')
assert(#BackstageForeverRecapHits()==0)
`));
