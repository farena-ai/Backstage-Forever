"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");

function lua(source) {
  const result = spawnSync(process.execPath, [require.resolve("./lua-stdin.cjs")], {
    cwd: path.join(__dirname, ".."), input: source, encoding: "utf8", timeout: 20000,
  });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stderr, "");
}

const runtime = String.raw`
local visible,placed,cleared,fighting,messages=nil,0,0,false,{}
InCombatLockdown=function() return fighting end
DEFAULT_CHAT_FRAME={AddMessage=function(_,text) messages[#messages+1]=text end}
C_Map={
    CanSetUserWaypointOnMap=function() return true end,
    GetUserWaypoint=function() return visible end,
    SetUserWaypoint=function(point) placed=placed+1;visible=point end,
    ClearUserWaypoint=function() cleared=cleared+1;visible=nil end,
}
UiMapPoint={CreateFromCoordinates=function(map,x,y)return {uiMapID=map,x=x,y=y}end}
C_SuperTrack={SetSuperTrackedUserWaypoint=function()end}
dofile('addon/BackstageForever/BackstageForeverLive.lua')
`;

test("native directions are the default; switching only clears a provably owned native marker", () => lua(runtime + String.raw`
    BackstageForeverWay('way 1413 51.5 30.9 Quest objective')
    assert(placed==1 and visible.x==.515 and cleared==0)
    BackstageForeverDirectionsCommand('directions on')
    assert(BackstageForeverOtherDirectionsEnabled() and cleared==1 and visible==nil)
    BackstageForeverDirectionsCommand('directions off')
    BackstageForeverWay('way 1413 51.5 30.9 Quest objective')
    local external={uiMapID=1413,x=.515,y=.309}
    visible=external
    BackstageForeverDirectionsCommand('directions on')
    assert(cleared==1 and visible==external)
    BackstageForeverWay('way 1413 51.5 30.9 Quest objective')
    assert(placed==2 and messages[#messages]:find('51.5, 30.9',1,true))
`));

test("TomTom receives one temporary waypoint only on explicit requests outside combat", () => lua(runtime + String.raw`
    local added,removed={},{}
    TomTom={
        AddWaypoint=function(self,map,x,y,options)
            assert(self==TomTom and map==1413 and x==.515 and y==.309)
            assert(options.crazy==true and options.persistent==false and options.silent==true)
            assert(options.from=='Backstage Forever' and options.title:find('BF',1,true))
            local uid={from=options.from}
            added[#added+1]=uid
            return uid
        end,
        RemoveWaypoint=function(self,uid) assert(self==TomTom);removed[#removed+1]=uid end,
    }
    BackstageForeverDirectionsCommand('directions on')
    assert(BackstageForeverOtherWaypoint(1413,.515,.309,'background gathering tick',false)==false and #added==0)
    fighting=true
    BackstageForeverWay('way 1413 51.5 30.9 No waypoint in combat')
    assert(#added==0 and placed==0)
    fighting=false
    BackstageForeverWay('way 1413 51.5 30.9 Quest objective')
    assert(#added==1 and placed==0)
    BackstageForeverWay('way 1413 51.5 30.9 Quest objective')
    assert(#added==2 and #removed==1 and removed[1]==added[1])
    BackstageForeverDirectionsCommand('directions off')
    assert(#removed==2 and removed[2]==added[2] and not BackstageForeverOtherDirectionsEnabled())
`));
