-- Backstage Forever 2.0: Health Loss Timeline & Zone Entry Briefing toast.
-- Strictly read-only, passive display out of combat. No combat decisions or automation.
local function plain(v)
    local check=issecretvalue
    if type(check)=='function' then local ok,secret=pcall(check,v) if not ok or secret then return nil end end
    return v
end
local function call(fn,...)
    fn=plain(fn);if type(fn)~='function' then return nil end
    local r={pcall(fn,...)}
    if not r[1] then return nil end
    for i=2,16 do r[i]=plain(r[i]) end
    return (unpack or table.unpack)(r,2,16)
end
local function field(t,k)
    t=plain(t);if type(t)~='table' and type(t)~='userdata' then return nil end
    local ok,v=pcall(function() return t[k] end);if ok then return plain(v) end
end
local function method(o,k,...) return call(field(o,k),o,...) end
local function combat() return call(InCombatLockdown)==true end

-- UNIT_HEALTH reports net changes between observations, not individual hits.
local MAX_LOSSES,WINDOW=6,8
local losses,lastHealth,deathAt,pending={},nil,nil,false
local function clock()
    local t=call(GetTime) or call(time)
    if type(t)=='number' and t>=0 and t<math.huge then return t end
end
local function prune(now)
    if not now then return end
    while losses[1] and (now-losses[1].at>WINDOW or now<losses[1].at) do table.remove(losses,1) end
end
local function valid(value)
    return type(value)=='number' and value>=0 and value<math.huge
end
function BackstageForeverRecapRecord(amount,remaining,ts)
    amount,remaining,ts=plain(amount),plain(remaining),plain(ts)
    if deathAt or not valid(amount) or amount<1 or not valid(remaining) or not valid(ts) then return false end
    prune(ts)
    losses[#losses+1]={amount=math.floor(amount),remaining=math.floor(remaining),at=ts}
    if #losses>MAX_LOSSES then table.remove(losses,1) end
    return true
end
function BackstageForeverRecapHits()
    prune(deathAt or clock())
    return losses
end
function BackstageForeverRecapClear()
    losses,lastHealth,deathAt,pending={},nil,nil,false
end

function BackstageForeverRecapSummary(list)
    list=type(list)=='table' and list or BackstageForeverRecapHits()
    if #list==0 then return {'No health loss observed in the last 8 seconds.'} end
    local lines={}
    local now=deathAt or clock() or list[#list].at
    for i=#list,1,-1 do
        local h=list[i]
        local when=deathAt and 'before death' or 'ago'
        lines[#lines+1]=('%.1fs %s � -%d HP � %d left'):format(now-h.at,when,h.amount,h.remaining)
    end
    return lines
end

local recapFrame,recapBody
local function buildRecap()
    if recapFrame or type(CreateFrame)~='function' then return recapFrame end
    recapFrame=CreateFrame('Frame','BackstageForeverDeathRecapFrame',UIParent)
    if not recapFrame then return nil end
    method(recapFrame,'SetSize',340,196)
    method(recapFrame,'SetPoint','TOP',UIParent,'TOP',0,-110)
    method(recapFrame,'SetFrameStrata','DIALOG')
    method(recapFrame,'SetMovable',true)
    method(recapFrame,'EnableMouse',true)
    method(recapFrame,'RegisterForDrag','LeftButton')
    method(recapFrame,'SetScript','OnDragStart',function(self) method(self,'StartMoving') end)
    method(recapFrame,'SetScript','OnDragStop',function(self) method(self,'StopMovingOrSizing') end)
    if type(BackstageForeverSkinFrame)=='function' then
        BackstageForeverSkinFrame(recapFrame,'Backstage Forever · Death Recap')
    end
    recapBody=method(recapFrame,'CreateFontString',nil,'OVERLAY','GameFontHighlightSmall')
    if recapBody then
        method(recapBody,'SetPoint','TOPLEFT',recapFrame,'TOPLEFT',12,-38)
        method(recapBody,'SetPoint','BOTTOMRIGHT',recapFrame,'BOTTOMRIGHT',-12,38)
        method(recapBody,'SetJustifyH','LEFT')
        method(recapBody,'SetJustifyV','TOP')
    end
    local closeBtn=CreateFrame('Button',nil,recapFrame)
    if closeBtn then
        method(closeBtn,'SetSize',96,24)
        method(closeBtn,'SetPoint','BOTTOMRIGHT',recapFrame,'BOTTOMRIGHT',-10,8)
        if type(BackstageForeverSkinButton)=='function' then BackstageForeverSkinButton(closeBtn,'Dismiss') end
        method(closeBtn,'SetScript','OnClick',function() method(recapFrame,'Hide') end)
    end
    method(recapFrame,'Hide')
    return recapFrame
end

function BackstageForeverRecapShow()
    if combat() then return false end
    local f=buildRecap()
    if not f then return false end
    if recapBody then method(recapBody,'SetText',table.concat(BackstageForeverRecapSummary(),'\n')) end
    method(f,'Show')
    return true
end

function BackstageForeverRecapToggle()
    if combat() then return false end
    local f=buildRecap()
    if not f then return false end
    if method(f,'IsShown') then method(f,'Hide') return false end
    return BackstageForeverRecapShow()
end

-- Zone Entry Briefing toast (Explorer mode default; toggleable with /bf brief on|off).
local seenZones={}
local briefRevision=0
local briefFrame,briefTitle,briefText
local function briefEnabled()
    local s=plain(BackstageForeverHUDSettings)
    if type(s)=='table' and s.zoneBrief==false then return false end
    if type(BackstageForeverPlayMode)=='function' and BackstageForeverPlayMode()=='veteran' and not (type(s)=='table' and s.zoneBrief==true) then
        return false
    end
    return true
end

local function buildBrief()
    if briefFrame or type(CreateFrame)~='function' then return briefFrame end
    briefFrame=CreateFrame('Frame','BackstageForeverZoneBriefFrame',UIParent)
    if not briefFrame then return nil end
    method(briefFrame,'SetSize',320,86)
    method(briefFrame,'SetPoint','TOP',UIParent,'TOP',0,-32)
    method(briefFrame,'SetFrameStrata','HIGH')
    if type(BackstageForeverSkinFrame)=='function' then
        local skin=BackstageForeverSkinFrame(briefFrame,'Zone Briefing')
        briefTitle=skin and skin.title
    end
    briefText=method(briefFrame,'CreateFontString',nil,'OVERLAY','GameFontHighlightSmall')
    if briefText then
        method(briefText,'SetPoint','TOPLEFT',briefFrame,'TOPLEFT',12,-36)
        method(briefText,'SetPoint','BOTTOMRIGHT',briefFrame,'BOTTOMRIGHT',-12,10)
        method(briefText,'SetJustifyH','LEFT')
        method(briefText,'SetJustifyV','TOP')
    end
    method(briefFrame,'EnableMouse',true)
    method(briefFrame,'SetScript','OnMouseUp',function(self) method(self,'Hide') end)
    method(briefFrame,'Hide')
    return briefFrame
end

function BackstageForeverZoneBriefShow(zone,subZone,level)
    if combat() or type(zone)~='string' or zone=='' then return false end
    local f=buildBrief()
    if not f then return false end
    briefRevision=briefRevision+1
    local revision=briefRevision
    -- A manual /bf brief takes the shared slot immediately.
    if BackstageForeverZoneBannerFrame then method(BackstageForeverZoneBannerFrame,'Hide') end
    if briefTitle then method(briefTitle,'SetText',zone) end
    local sub=(type(subZone)=='string' and subZone~='' and subZone~=zone) and (subZone..' · ') or ''
    local lvl=type(level)=='number' and level>0 and ('Lv '..level..' · ') or ''
    if briefText then
        method(briefText,'SetText',sub..lvl..'Click the owl or press Alt+Shift+A for live zone quests, trainers and tips. (Click to dismiss)')
    end
    method(f,'Show')
    local after=field(plain(C_Timer),'After')
    if type(after)=='function' then pcall(after,6,function() if revision==briefRevision then method(f,'Hide') end end) end
    return true
end

local function zoneArrival()
    briefRevision=briefRevision+1
    local revision=briefRevision
    if briefFrame then method(briefFrame,'Hide') end
    if not briefEnabled() or combat() then return end
    local zone=call(GetZoneText)
    if type(zone)~='string' or zone=='' or seenZones[zone] then return end
    local after=field(plain(C_Timer),'After')
    local function show()
        if revision~=briefRevision or zone~=call(GetZoneText) or not briefEnabled() or combat() then return end
        if BackstageForeverZoneBriefShow(zone,call(GetSubZoneText),call(UnitLevel,'player')) then seenZones[zone]=true end
    end
    local function queue()
        if revision~=briefRevision then return end
        local remaining=call(BackstageForeverZoneBannerRemaining) or 0
        if remaining>0 and type(after)=='function' then pcall(after,remaining+.05,show) else show() end
    end
    -- Both modules receive the zone event. Let the banner start regardless of handler order.
    if type(after)=='function' then pcall(after,0,queue) else queue() end
end

function BackstageForeverBriefCommand(message)
    local arg=type(message)=='string' and message:lower():match('^%s*brief%s*(%a*)') or ''
    if type(BackstageForeverHUDSettings)~='table' then BackstageForeverHUDSettings={} end
    if arg=='off' then briefRevision=briefRevision+1 BackstageForeverHUDSettings.zoneBrief=false if briefFrame then method(briefFrame,'Hide') end return false end
    if arg=='on' then BackstageForeverHUDSettings.zoneBrief=true return true end
    return BackstageForeverZoneBriefShow(call(GetZoneText) or 'Current Zone',call(GetSubZoneText),call(UnitLevel,'player'))
end

local function observe(now)
    if deathAt then return end
    local hp=call(UnitHealth,'player')
    if not now or not valid(hp) then lastHealth=nil return end
    if lastHealth and hp<lastHealth then BackstageForeverRecapRecord(lastHealth-hp,hp,now) end
    lastHealth=hp
end

if type(CreateFrame)=='function' then
    local ev=CreateFrame('Frame')
    if ev then
        for _,e in ipairs({'PLAYER_DEAD','PLAYER_ALIVE','PLAYER_UNGHOST','PLAYER_ENTERING_WORLD','ZONE_CHANGED_NEW_AREA','UNIT_HEALTH','PLAYER_REGEN_ENABLED'}) do pcall(ev.RegisterEvent,ev,e) end
        if type(BackstageForeverPerfFrame)=='function' then pcall(BackstageForeverPerfFrame,'Recap',ev) end
        pcall(ev.SetScript,ev,'OnEvent',function(_,event,unit)
            if event=='UNIT_HEALTH' and plain(unit)=='player' then
                observe(clock())
            elseif event=='PLAYER_DEAD' and not deathAt then
                briefRevision=briefRevision+1
                if briefFrame then method(briefFrame,'Hide') end
                -- PLAYER_DEAD can precede the final UNIT_HEALTH notification.
                local now=clock()
                observe(now)
                deathAt=now or 0
                prune(deathAt)
                pending=combat()
                if not pending then pcall(BackstageForeverRecapShow) end
            elseif event=='PLAYER_REGEN_ENABLED' and pending then
                pending=false
                pcall(BackstageForeverRecapShow)
            elseif event=='PLAYER_ALIVE' or event=='PLAYER_UNGHOST' then
                BackstageForeverRecapClear()
                observe(clock())
                if recapFrame then method(recapFrame,'Hide') end
            elseif event=='PLAYER_ENTERING_WORLD' then
                -- A loading screen can interrupt sampling without starting a new life.
                lastHealth=nil
                observe(clock())
            elseif event=='ZONE_CHANGED_NEW_AREA' then
                zoneArrival()
            end
        end)
    end
end
