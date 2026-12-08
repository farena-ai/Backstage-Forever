-- Backstage Forever 2.0: Post-mortem Death Recap card & Zone Entry Briefing toast.
-- Strictly read-only, passive display out of combat. No combat decisions or automation.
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
    for i=2,16 do r[i]=plain(r[i]) end
    return (unpack or table.unpack)(r,2,16)
end
local function field(t,k)
    t=plain(t);if type(t)~='table' and type(t)~='userdata' then return nil end
    local ok,v=pcall(function() return t[k] end);if ok then return plain(v) end
end
local function method(o,k,...) return call(field(o,k),o,...) end
local function combat() return call(InCombatLockdown)==true end

-- Pure bounded ring buffer for last 6 incoming lethal hits (post-mortem recap only).
local MAX_HITS=6
local hits={}
function BackstageForeverRecapRecord(source,spell,amount,overkill,ts)
    if type(amount)~='number' or amount<=0 or amount~=amount then return false end
    source=type(source)=='string' and source~='' and source:sub(1,48) or 'Unknown'
    spell=type(spell)=='string' and spell~='' and spell:sub(1,48) or 'Melee'
    overkill=type(overkill)=='number' and overkill>0 and math.floor(overkill) or 0
    hits[#hits+1]={source=source,spell=spell,amount=math.floor(amount),overkill=overkill,at=tonumber(ts) or 0}
    while #hits>MAX_HITS do table.remove(hits,1) end
    return true
end
function BackstageForeverRecapHits() return hits end
function BackstageForeverRecapClear() hits={} end

function BackstageForeverRecapSummary(list)
    list=type(list)=='table' and list or hits
    if #list==0 then return {'No recent incoming damage recorded yet.'} end
    local lines={}
    for i=#list,1,-1 do
        local h=list[i]
        local ok=h.overkill>0 and (' (overkill '..h.overkill..')') or ''
        lines[#lines+1]=('%s · %s — %d dmg%s'):format(h.source,h.spell,h.amount,ok)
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
    local f=buildRecap()
    if not f then return false end
    if recapBody then method(recapBody,'SetText',table.concat(BackstageForeverRecapSummary(hits),'\n')) end
    method(f,'Show')
    return true
end

function BackstageForeverRecapToggle()
    local f=buildRecap()
    if not f then return false end
    if method(f,'IsShown') then method(f,'Hide') return false end
    return BackstageForeverRecapShow()
end

-- Zone Entry Briefing toast (Explorer mode default; toggleable with /bf brief on|off).
local seenZones={}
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
    method(briefFrame,'SetPoint','TOP',UIParent,'TOP',0,-64)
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
    if briefTitle then method(briefTitle,'SetText',zone) end
    local sub=(type(subZone)=='string' and subZone~='' and subZone~=zone) and (subZone..' · ') or ''
    local lvl=type(level)=='number' and level>0 and ('Lv '..level..' · ') or ''
    if briefText then
        method(briefText,'SetText',sub..lvl..'Click the owl or press Alt+Shift+A for live zone quests, trainers and tips. (Click to dismiss)')
    end
    method(f,'Show')
    local after=field(plain(C_Timer),'After')
    if type(after)=='function' then pcall(after,6,function() if briefFrame then method(briefFrame,'Hide') end end) end
    return true
end

function BackstageForeverBriefCommand(message)
    local arg=type(message)=='string' and message:lower():match('^%s*brief%s*(%a*)') or ''
    if type(BackstageForeverHUDSettings)~='table' then BackstageForeverHUDSettings={} end
    if arg=='off' then BackstageForeverHUDSettings.zoneBrief=false if briefFrame then method(briefFrame,'Hide') end return false end
    if arg=='on' then BackstageForeverHUDSettings.zoneBrief=true return true end
    return BackstageForeverZoneBriefShow(call(GetZoneText) or 'Current Zone',call(GetSubZoneText),call(UnitLevel,'player'))
end

local lastTargetName,lastTargetLevel,lastHealth=nil,nil,nil
if type(CreateFrame)=='function' then
    local ev=CreateFrame('Frame')
    if ev then
        for _,e in ipairs({'PLAYER_DEAD','PLAYER_ALIVE','ZONE_CHANGED_NEW_AREA','PLAYER_TARGET_CHANGED','UNIT_HEALTH'}) do pcall(ev.RegisterEvent,ev,e) end
        if type(BackstageForeverPerfFrame)=='function' then pcall(BackstageForeverPerfFrame,'Recap',ev) end
        pcall(ev.SetScript,ev,'OnEvent',function(_,event,unit)
            if event=='PLAYER_TARGET_CHANGED' then
                local n=call(UnitName,'target')
                if type(n)=='string' and n~='' then
                    lastTargetName=n
                    lastTargetLevel=call(UnitLevel,'target')
                end
            elseif event=='UNIT_HEALTH' and unit=='player' then
                local hp=call(UnitHealth,'player')
                if type(hp)=='number' and hp>=0 then
                    if type(lastHealth)=='number' and hp<lastHealth then
                        local drop=lastHealth-hp
                        local src=lastTargetName or (call(GetSubZoneText) or call(GetZoneText) or 'World')
                        local lbl=type(lastTargetLevel)=='number' and lastTargetLevel>0 and ('Lv '..lastTargetLevel..' encounter') or 'Incoming hit'
                        BackstageForeverRecapRecord(src,lbl,drop,hp==0 and drop or 0,call(time) or 0)
                    end
                    lastHealth=hp
                end
            elseif event=='PLAYER_DEAD' then
                pcall(BackstageForeverRecapShow)
            elseif event=='PLAYER_ALIVE' then
                lastHealth=call(UnitHealth,'player')
                if recapFrame then method(recapFrame,'Hide') end
            elseif event=='ZONE_CHANGED_NEW_AREA' then
                if not briefEnabled() or combat() then return end
                local z=call(GetZoneText)
                if type(z)=='string' and z~='' and not seenZones[z] then
                    seenZones[z]=true
                    pcall(BackstageForeverZoneBriefShow,z,call(GetSubZoneText),call(UnitLevel,'player'))
                end
            end
        end)
    end
end
