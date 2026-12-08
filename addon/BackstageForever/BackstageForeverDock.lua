-- Backstage Forever 2.0: Painted Visual Command Dock (/bf dock).
-- Replaces memorizing 35+ slash commands with one clean faction-themed visual launcher.
-- Never opens or acts in combat; own frames and art only.
local function plain(v)
    if v==nil then return nil end
    local check=issecretvalue
    if type(check)=='function' then local ok,secret=pcall(check,v) if not ok or secret then return nil end end
    return v
end
local function call(fn,...)
    fn=plain(fn);if type(fn)~='function' then return nil end
    local r={pcall(fn,...)}
    if not r[1] then return nil end
    for i=2,6 do r[i]=plain(r[i]) end
    return (unpack or table.unpack)(r,2,6)
end
local function field(t,k)
    t=plain(t);if type(t)~='table' and type(t)~='userdata' then return nil end
    local ok,v=pcall(function() return t[k] end);if ok then return plain(v) end
end
local function method(o,k,...) return call(field(o,k),o,...) end
local function combat() return call(InCombatLockdown)==true end
local function say(m)
    local chat=plain(DEFAULT_CHAT_FRAME)
    if type(chat)=='table' and type(chat.AddMessage)=='function' then pcall(chat.AddMessage,chat,'Backstage Forever: '..(BackstageForeverTr or tostring)(m)) end
end

local TILES={
    {id='ask',label='Ask AI Companion',fn=function() if type(BackstageForeverAskOpen)=='function' then BackstageForeverAskOpen() end end},
    {id='next',label='Next Step Arrow',fn=function() if type(BackstageForeverNextCommand)=='function' then BackstageForeverNextCommand('next') end end},
    {id='route',label='Guided Route',fn=function() if type(BackstageForeverRouteCommand)=='function' then BackstageForeverRouteCommand('route guide') end end},
    {id='atlas',label='Instance Atlas',fn=function() if type(BackstageForeverAtlasCommand)=='function' then BackstageForeverAtlasCommand('atlas') end end},
    {id='talents',label='Talent Guide',fn=function() if type(BackstageForeverTalentsCommand)=='function' then BackstageForeverTalentsCommand('talents') end end},
    {id='bag',label='Unified Bags',fn=function() if type(BackstageForeverBagCommand)=='function' then BackstageForeverBagCommand('bag') end end},
    {id='train',label='Nearest Trainer',fn=function() if type(BackstageForeverTrainCommand)=='function' then BackstageForeverTrainCommand('train') end end},
    {id='lockouts',label='Alts & Lockouts',fn=function() if type(BackstageForeverLockoutsCommand)=='function' then BackstageForeverLockoutsCommand('lockouts') end end},
    {id='recap',label='Death Recap',fn=function() if type(BackstageForeverRecapToggle)=='function' then BackstageForeverRecapToggle() end end},
    {id='mode',label='Mode: Explorer',dynamic=true,fn=function() if type(BackstageForeverModeCommand)=='function' then BackstageForeverModeCommand('mode toggle') end end},
    {id='options',label='All Settings',fn=function() if type(BackstageForeverOptionsToggle)=='function' then BackstageForeverOptionsToggle() end end},
    {id='close',label='Close Dock',fn=function() end},
}

function BackstageForeverDockTiles() return TILES end

local dock,modeLabel
local function refreshModeLabel()
    if not modeLabel then return end
    local m=type(BackstageForeverPlayMode)=='function' and BackstageForeverPlayMode() or 'explorer'
    method(modeLabel,'SetText',m=='veteran' and 'Mode: Veteran' or 'Mode: Explorer')
end

local function buildDock()
    if dock or type(CreateFrame)~='function' then return dock end
    dock=CreateFrame('Frame','BackstageForeverCommandDock',UIParent)
    if not dock then return nil end
    method(dock,'SetSize',316,256)
    method(dock,'SetPoint','CENTER',UIParent,'CENTER',0,40)
    method(dock,'SetFrameStrata','DIALOG')
    method(dock,'SetMovable',true)
    method(dock,'EnableMouse',true)
    method(dock,'RegisterForDrag','LeftButton')
    method(dock,'SetScript','OnDragStart',function(self) method(self,'StartMoving') end)
    method(dock,'SetScript','OnDragStop',function(self) method(self,'StopMovingOrSizing') end)
    if type(BackstageForeverSkinFrame)=='function' then
        BackstageForeverSkinFrame(dock,'Backstage Forever · Command Dock')
    end
    for i,tile in ipairs(TILES) do
        local col=(i-1)%2
        local row=math.floor((i-1)/2)
        local btn=CreateFrame('Button',nil,dock)
        if btn then
            method(btn,'SetSize',144,28)
            method(btn,'SetPoint','TOPLEFT',dock,'TOPLEFT',10+col*152,-38-row*34)
            local fs=type(BackstageForeverSkinButton)=='function' and BackstageForeverSkinButton(btn,tile.label) or nil
            if tile.id=='mode' then modeLabel=fs end
            method(btn,'SetScript','OnClick',function()
                if combat() then say('Command Dock waits until combat ends.') return end
                if tile.id=='mode' then
                    pcall(tile.fn)
                    refreshModeLabel()
                    return
                end
                method(dock,'Hide')
                pcall(tile.fn)
            end)
        end
    end
    method(dock,'Hide')
    return dock
end

function BackstageForeverDockToggle()
    if combat() then say('Command Dock waits until combat ends.') return false end
    local f=buildDock()
    if not f then return false end
    if method(f,'IsShown') then method(f,'Hide') return false end
    refreshModeLabel()
    method(f,'Show')
    return true
end

function BackstageForeverDockCommand(message)
    local arg=type(message)=='string' and message:lower():match('^%s*dock%s*(%a*)') or ''
    if arg=='hide' or arg=='close' then
        if dock then method(dock,'Hide') end
        return false
    end
    return BackstageForeverDockToggle()
end
