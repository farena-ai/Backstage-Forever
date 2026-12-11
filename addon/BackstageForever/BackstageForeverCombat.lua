-- Solo fight estimates from observed target health changes.
-- A selected target does not identify the source of a player's health loss.
local floor,min,max=math.floor,math.min,math.max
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
    for i=2,20 do r[i]=plain(r[i]) end
    return (unpack or table.unpack)(r,2,20)
end
local function say(m)
    local chat=plain(DEFAULT_CHAT_FRAME)
    if type(chat)=='table' and type(chat.AddMessage)=='function' then pcall(chat.AddMessage,chat,'Backstage Forever: '..(BackstageForeverTr or tostring)(m)) end
end
local WINDOW=8 -- seconds of damage taken that explain a death

-- Pure: recent hits -> a short review. hits: {{t,source,amount,spell,level,elite,npc}}, now: time of death.
-- tipCode (for the desktop app's death screen): 1 several enemies, 2 elite, 3 higher level, 4 a spell, 5 basics.
function BackstageForeverDeathReview(hits,now,myLevel)
    local by={}
    for _,h in ipairs(type(hits)=='table' and hits or {}) do
        if type(h)=='table' and h.t and now-h.t<=WINDOW and (h.amount or 0)>0 then
            local k=h.source or 'Something'
            local e=by[k] or {source=k,amount=0,hits=0,level=h.level,elite=h.elite,spell=nil,npc=h.npc}
            e.amount=e.amount+h.amount;e.hits=e.hits+1;e.spell=e.spell or h.spell;e.level=e.level or h.level;e.elite=e.elite or h.elite;e.npc=e.npc or h.npc
            by[k]=e
        end
    end
    local list={}
    for _,e in pairs(by) do list[#list+1]=e end
    table.sort(list,function(a,b) return a.amount>b.amount end)
    if #list==0 then return nil end
    local top,total=list[1],0
    for _,e in ipairs(list) do total=total+e.amount end
    local tip,code
    if #list>=3 then tip,code='Several enemies at once: pull one at a time, and back away from groups.',1
    elseif top.elite then tip,code='That was an elite: much tougher than normal. Bring a group or come back a few levels higher.',2
    elseif top.level and myLevel and top.level>=myLevel+2 then tip,code='It was '..(top.level-myLevel)..' levels above you. Quest somewhere closer to your level first.',3
    elseif top.spell then tip,code='Most damage came from '..top.spell..'. Interrupt or move out of it next time.',4
    else tip,code='Eat or drink to full health between fights, and use your strongest abilities early.',5 end
    return {killer=top.source,share=floor(top.amount/max(1,total)*100+.5),others=#list-1,level=top.level,elite=top.elite,spell=top.spell,tip=tip,tipCode=code,npc=top.npc}
end
-- Pure: one fight summary from totals.
function BackstageForeverFightSummary(damage,healing,seconds)
    seconds=max(1,seconds or 1)
    return {damage=damage or 0,healing=healing or 0,seconds=seconds,dps=floor((damage or 0)/seconds+.5),hps=floor((healing or 0)/seconds+.5)}
end

local fight,fights,best=nil,{},nil
local target
local function onHealth(unit)
    if unit~='target' then return end
    local hp,guid=call(UnitHealth,unit),call(UnitGUID,unit)
    local prev=target
    if type(hp)~='number' or not guid then target=nil return end
    target={guid=guid,hp=hp}
    if not prev or prev.guid~=guid then return end
    local lost=prev.hp-hp
    if lost>0 and fight and call(IsInGroup)~=true and call(UnitCanAttack,'player','target')==true then
        fight.damage=fight.damage+lost
    end
end
local function startFight() fight={start=call(GetTime) or 0,damage=0,healing=0} end
local function endFight()
    if not fight then return end
    local s=BackstageForeverFightSummary(fight.damage,fight.healing,(call(GetTime) or 0)-fight.start)
    fight=nil
    if s.damage<=0 and s.healing<=0 then return end
    fights[#fights+1]=s;while #fights>50 do table.remove(fights,1) end
    if s.seconds>=5 and (not best or s.dps>best.dps) then best=s end
end
local function onDeath()
    -- Preserve the desktop death marker without attributing losses to a target.
    if type(BackstageForeverMomentsDeath)=='function' then pcall(BackstageForeverMomentsDeath,nil) end
end
function BackstageForeverStatsCommand()
    if #fights==0 then return say('No fights yet this session.') end
    local d,h,t=0,0,0
    for _,f in ipairs(fights) do d=d+f.damage;h=h+f.healing;t=t+f.seconds end
    say(('This session: %d fights, %d damage, %d damage per second on average (solo fights).'):format(#fights,d,floor(d/max(1,t)+.5)))
    if best then say(('Best fight: %d damage per second over %d seconds.'):format(best.dps,best.seconds)) end
    local last=fights[#fights];say(('Last fight: %d damage per second, %d seconds.'):format(last.dps,last.seconds))
end
if type(CreateFrame)=='function' then
    local events=CreateFrame('Frame')
    if events then
        for _,e in ipairs({'UNIT_HEALTH','PLAYER_DEAD','PLAYER_REGEN_DISABLED','PLAYER_REGEN_ENABLED','PLAYER_TARGET_CHANGED'}) do pcall(events.RegisterEvent,events,e) end
        if type(BackstageForeverPerfFrame)=='function' then pcall(BackstageForeverPerfFrame,'Combat',events) end
        pcall(events.SetScript,events,'OnEvent',function(_,event,unit)
            if event=='UNIT_HEALTH' then pcall(onHealth,plain(unit))
            elseif event=='PLAYER_DEAD' then endFight();pcall(onDeath)
            elseif event=='PLAYER_REGEN_DISABLED' then startFight()
            elseif event=='PLAYER_REGEN_ENABLED' then endFight()
            elseif event=='PLAYER_TARGET_CHANGED' then target=nil pcall(onHealth,'target') end
        end)
    end
end
