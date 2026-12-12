-- Backstage Forever 2.0: Unified faction-themed visual skin & Explorer/Veteran play mode.
-- Own frames and own art only; no Blizzard templates, no hooks, no protected calls.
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

local PALETTES={
    Alliance={bg={0.07,0.09,0.14,0.95},header={0.11,0.17,0.30,0.98},border={0.78,0.65,0.32,1},accent={0.36,0.65,1.0,1},btn={0.14,0.22,0.38,0.95},btnHi={0.22,0.34,0.56,1}},
    Horde={bg={0.12,0.06,0.06,0.95},header={0.28,0.09,0.08,0.98},border={0.80,0.60,0.26,1},accent={0.95,0.35,0.28,1},btn={0.32,0.12,0.10,0.95},btnHi={0.48,0.18,0.14,1}},
    Neutral={bg={0.09,0.07,0.05,0.95},header={0.20,0.14,0.08,0.98},border={0.79,0.64,0.29,1},accent={0.96,0.86,0.58,1},btn={0.24,0.17,0.09,0.95},btnHi={0.36,0.25,0.13,1}},
}

function BackstageForeverFactionPalette(faction)
    local f=faction or call(UnitFactionGroup,'player')
    if f=='Alliance' then return PALETTES.Alliance,'Alliance' end
    if f=='Horde' then return PALETTES.Horde,'Horde' end
    return PALETTES.Neutral,'Neutral'
end

-- Use the frame's existing faction colors and keep decoration below interactive controls.
local function trim(parent,anchor,x,y,width,height,color)
    local t=method(parent,'CreateTexture',nil,'BORDER')
    if not t then return end
    method(t,'SetPoint',anchor,parent,anchor,x,y)
    method(t,'SetWidth',width)
    method(t,'SetHeight',height)
    method(t,'SetColorTexture',color[1],color[2],color[3],0.9)
end

-- Applies a crisp 2.0 obsidian-parchment + faction-accented skin to a frame.
function BackstageForeverSkinFrame(frame,titleText)
    if not frame then return nil end
    local pal=BackstageForeverFactionPalette()
    local bg=method(frame,'CreateTexture',nil,'BACKGROUND')
    if bg then method(bg,'SetAllPoints',frame);method(bg,'SetColorTexture',pal.bg[1],pal.bg[2],pal.bg[3],pal.bg[4]) end
    local head=method(frame,'CreateTexture',nil,'BORDER')
    if head then
        method(head,'SetPoint','TOPLEFT',frame,'TOPLEFT',2,-2)
        method(head,'SetPoint','TOPRIGHT',frame,'TOPRIGHT',-2,-2)
        method(head,'SetHeight',28)
        method(head,'SetColorTexture',pal.header[1],pal.header[2],pal.header[3],pal.header[4])
    end
    local function edge(p1,p2,w,h)
        local t=method(frame,'CreateTexture',nil,'OVERLAY')
        if not t then return end
        method(t,'SetColorTexture',pal.border[1],pal.border[2],pal.border[3],pal.border[4])
        method(t,'SetPoint',p1,frame,p1,0,0)
        method(t,'SetPoint',p2,frame,p2,0,0)
        if w then method(t,'SetWidth',w) end
        if h then method(t,'SetHeight',h) end
    end
    edge('TOPLEFT','TOPRIGHT',nil,2)
    edge('BOTTOMLEFT','BOTTOMRIGHT',nil,2)
    edge('TOPLEFT','BOTTOMLEFT',2,nil)
    edge('TOPRIGHT','BOTTOMRIGHT',2,nil)
    for _,edgeName in ipairs({'TOPLEFT','TOPRIGHT','BOTTOMLEFT','BOTTOMRIGHT'}) do
        local x=edgeName:find('LEFT') and 3 or -3
        local y=edgeName:find('TOP') and -3 or 3
        trim(frame,edgeName,x,y,12,1,pal.border)
        trim(frame,edgeName,x,y,1,12,pal.border)
        trim(frame,edgeName,x*2,y*2,3,3,pal.accent)
    end
    local title
    if type(titleText)=='string' then
        title=method(frame,'CreateFontString',nil,'OVERLAY','GameFontNormal')
        if title then
            method(title,'SetPoint','TOPLEFT',frame,'TOPLEFT',10,-8)
            method(title,'SetTextColor',0.97,0.88,0.62)
            method(title,'SetText',titleText)
        end
    end
    return {bg=bg,header=head,title=title,palette=pal}
end

function BackstageForeverSkinButton(btn,labelText)
    if not btn then return nil end
    local pal=BackstageForeverFactionPalette()
    local bg=method(btn,'CreateTexture',nil,'BACKGROUND')
    if bg then method(bg,'SetAllPoints',btn);method(bg,'SetColorTexture',pal.btn[1],pal.btn[2],pal.btn[3],pal.btn[4]) end
    trim(btn,'TOPLEFT',1,-1,2,8,pal.accent)
    trim(btn,'BOTTOMRIGHT',-1,1,2,8,pal.border)
    local hi=method(btn,'CreateTexture',nil,'HIGHLIGHT')
    if hi then method(hi,'SetAllPoints',btn);method(hi,'SetColorTexture',pal.btnHi[1],pal.btnHi[2],pal.btnHi[3],0.45) end
    local fs=method(btn,'CreateFontString',nil,'OVERLAY','GameFontNormalSmall')
    if fs then
        method(fs,'SetPoint','CENTER',btn,'CENTER',0,0)
        method(fs,'SetTextColor',0.97,0.91,0.74)
        if type(labelText)=='string' then method(fs,'SetText',labelText) end
    end
    return fs
end

-- Explorer (novice-friendly, fuller tips) vs Veteran (compact, numbers-first).
function BackstageForeverPlayMode()
    local s=plain(BackstageForeverHUDSettings)
    if type(s)=='table' and s.playMode=='veteran' then return 'veteran' end
    return 'explorer'
end

function BackstageForeverSetPlayMode(mode)
    if mode~='explorer' and mode~='veteran' then return BackstageForeverPlayMode() end
    if type(BackstageForeverHUDSettings)~='table' then BackstageForeverHUDSettings={} end
    BackstageForeverHUDSettings.playMode=mode
    return mode
end

function BackstageForeverModeCommand(message)
    local arg=type(message)=='string' and message:lower():match('^%s*mode%s*(%a*)') or ''
    local nextMode=arg=='veteran' and 'veteran' or arg=='explorer' and 'explorer'
        or (arg=='toggle' or arg=='') and (BackstageForeverPlayMode()=='explorer' and 'veteran' or 'explorer')
        or nil
    local chat=plain(DEFAULT_CHAT_FRAME)
    local function say(m)
        if type(chat)=='table' and type(chat.AddMessage)=='function' then pcall(chat.AddMessage,chat,'Backstage Forever: '..(BackstageForeverTr or tostring)(m)) end
    end
    if not nextMode then return say('Use /bf mode explorer or /bf mode veteran.') end
    BackstageForeverSetPlayMode(nextMode)
    say(nextMode=='veteran'
        and 'Veteran mode on: compact HUD, terse numbers-first tips and minimal banners.'
        or 'Explorer mode on: visual zone briefings, fuller guidance and friendly tooltips.')
    return nextMode
end
