-- Public player snapshots only. No networking, input automation, or protected-value access.
local captureIssue=false
local function public(value)
    if type(issecretvalue) == "function" then
        local ok, secret = pcall(issecretvalue, value)
        if not ok or secret then captureIssue=true;return nil end
    end
    return value
end
local function call(fn, ...)
    if type(fn) ~= "function" then return nil end
    local ok, a, b, c, d = pcall(fn, ...)
    if not ok then captureIssue=true;return nil end
    return public(a), public(b), public(c), public(d)
end
-- Public map vectors may be native userdata or property-backed tables.
local function vectorField(value,key)
    value=public(value)
    if type(value)~='table' and type(value)~='userdata' then return nil end
    local ok,result=pcall(function()return value[key]end)
    if not ok then return nil end
    return public(result)
end
local function coordinate(value)
    return type(value)=='number' and value==value and value>=0 and value<=1
end
local function clean(value, limit)
    value = public(value)
    if type(value) ~= "string" or #value > (limit or 100) or value:find("[%z\1-\31\127]") then return nil end
    return value
end
local function quote(s)
    return '"' .. s:gsub('[%z\1-\31\\"]', function(c)
        local names = {['"']='\\"', ['\\']='\\\\'}
        return names[c] or string.format('\\u%04x', string.byte(c))
    end) .. '"'
end
local arrays=setmetatable({}, {__mode="k"})
local function array(t) arrays[t]=true;return t end
local function encode(v)
    if type(v) == "string" then return quote(v),1 end
    if type(v) == "number" then return tostring(v),1 end
    if type(v) == "boolean" then return v and "true" or "false",1 end
    if type(v) ~= "table" then return "null",1 end
    -- Match decode's parsed-value accounting: one node per value/container,
    -- including empty containers, without counting object property keys.
    local parts,nodes = {},1
    if arrays[v] or v[1] then
        for i=1,#v do
            local text,count=encode(v[i]);parts[#parts+1]=text;nodes=nodes+count
        end
        return '['..table.concat(parts,',')..']',nodes
    end
    for k,x in pairs(v) do
        local text,count=encode(x);parts[#parts+1]=quote(k)..':'..text;nodes=nodes+count
    end
    return '{'..table.concat(parts,',')..'}',nodes
end
-- Decode only our bounded JSON data; never compile or evaluate saved text as Lua.
local function decode(s)
    if type(s) ~= "string" or #s > 1048576 then return nil end
    local i, count = 1, 0
    local parse
    local function space() local _,j=s:find('^%s*',i); i=(j or i-1)+1 end
    local function stringValue()
        if s:sub(i,i) ~= '"' then error('string') end
        i=i+1; local out={}
        while i<=#s do
            local c=s:sub(i,i); i=i+1
            if c=='"' then return table.concat(out) end
            if c=='\\' then
                c=s:sub(i,i);i=i+1
                local map={['"']='"',['\\']='\\',['/']='/',n='\n',r='\r',t='\t',b='\b',f='\f'}
                if not map[c] then error('escape') end
                c=map[c]
            end
            out[#out+1]=c
        end
        error('unfinished')
    end
    parse=function(depth)
        count=count+1;if count>200000 or depth>12 then error('limit') end
        space(); local c=s:sub(i,i)
        if c=='"' then return stringValue() end
        if c=='{' or c=='[' then
            local object=c=='{';local close=object and '}' or ']';local t={};if not object then array(t) end;i=i+1;space()
            if s:sub(i,i)==close then i=i+1;return t end
            while true do
                local key
                if object then space();key=stringValue();space();if s:sub(i,i)~=':' then error('colon') end;i=i+1 end
                local v=parse(depth+1);if object then t[key]=v else t[#t+1]=v end
                space();c=s:sub(i,i);i=i+1;if c==close then return t end;if c~=',' then error('separator') end
            end
        end
        local n=s:match('^-?%d+%.?%d*',i)
        if n then i=i+#n;return tonumber(n) end
        if s:sub(i,i+3)=='true' then i=i+4;return true end
        if s:sub(i,i+4)=='false' then i=i+5;return false end
        if s:sub(i,i+3)=='null' then i=i+4;return nil end
        error('value')
    end
    local ok,result=pcall(parse,0);space();if ok and i>#s then return result end
end
-- Guard containers before indexing and each field before comparing or formatting.
local function field(value,key)
    value=public(value);if type(value)~='table' then return nil end
    local ok,result=pcall(function() return value[key] end)
    if ok then return public(result) end
    captureIssue=true
end
local function integer(value,low,high)
    value=public(value)
    if type(value)=='number' and value==value and value>=low and value<=high and value%1==0 then return value end
end
local function gamePoint(map,x,y)
    map=integer(map,1,2147483647);x=public(x);y=public(y)
    if map and type(x)=='number' and type(y)=='number' and x==x and y==y and x>=0 and x<=1 and y>=0 and y<=1 then
        return {mapId=map,x=x,y=y}
    end
end
local function mapStatus(context,map)
    if context.maps[map] then return context.maps[map] end
    local status='unavailable'
    local fn=field(public(C_Map),'GetMapInfo')
    if type(fn)=='function' then
        -- Distinguish unsupported/thrown optional metadata from a successful
        -- contradictory or restricted response. Only the former preserves an
        -- otherwise valid direct waypoint from the original API.
        local ok,raw=pcall(fn,map)
        if ok then
            local prior=captureIssue;captureIssue=false
            local info=public(raw)
            if captureIssue or info~=nil then
                status=integer(field(info,'mapID'),1,2147483647)==map and 'valid' or 'invalid'
            end
            captureIssue=prior or captureIssue
        else captureIssue=true end
    end
    context.maps[map]=status
    return status
end
local function questAreas(api,context,map)
    if context.areas[map]~=nil then return context.areas[map] end
    local prior=captureIssue;captureIssue=false
    local rows=call(field(api,'GetQuestsOnMap'),map)
    local failed=captureIssue;captureIssue=prior or failed
    local found={};local count,highest=0,0
    local ok=type(rows)=='table' and pcall(function()
        for key,row in pairs(rows) do
            count=count+1
            key=integer(public(key),1,1000)
            if count>1000 or not key then error('bound') end
            highest=math.max(highest,key)
            local id=integer(field(row,'questID'),1,2147483647)
            if not id then error('unavailable') end
            local p=gamePoint(field(row,'mapID'),field(row,'x'),field(row,'y'))
            if not p or p.mapId~=map or field(row,'inProgress')~=true
                or field(row,'isQuestStart')~=false or field(row,'isMapIndicatorQuest')~=false then
                found[id]=false
            elseif found[id]==nil then found[id]=p
            elseif found[id] and (found[id].x~=p.x or found[id].y~=p.y) then found[id]=false end
        end
        if count~=highest then error('sparse') end
    end)
    -- A malformed list must not be truncated into a seemingly unique result.
    if ok then context.areas[map]=found
    elseif rows==nil and not failed then context.areas[map]=false
    else context.areas[map]='invalid';captureIssue=true end
    return context.areas[map]
end
local function destination(api,quest,context)
    local id=quest.id
    local map,x,y=call(field(api,'GetNextWaypoint'),id)
    map=integer(map,1,2147483647)
    local direct=gamePoint(map,x,y)
    if direct then
        if mapStatus(context,map)=='invalid' then return nil end
        direct.text=clean(call(field(api,'GetNextWaypointText'),id),200)
        return direct
    end
    local maps,seen={},{}
    local function add(candidate)
        candidate=integer(candidate,1,2147483647)
        if candidate and not seen[candidate] and #maps<3 then
            seen[candidate]=true
            if mapStatus(context,candidate)=='valid' then maps[#maps+1]=candidate end
        end
    end
    add(context.currentMap);add(map)
    if not context.poiRead then
        context.poiRead=true;context.poiMap=call(field(api,'GetMapForQuestPOIs'))
    end
    add(context.poiMap)
    local function currentPhase(point)
        if point and call(field(api,'IsComplete'),id)==quest.complete then return point end
    end
    for _,candidate in ipairs(maps) do
        -- This API returns x,y, not the mapID,x,y tuple of GetNextWaypoint.
        local px,py=call(field(api,'GetNextWaypointForMap'),id,candidate)
        local point=gamePoint(candidate,px,py)
        if point then
            point.text=clean(call(field(api,'GetNextWaypointText'),id),200)
            return currentPhase(point)
        end
    end
    if quest.complete then return nil end
    local unfinished=false
    for _,objective in ipairs(quest.objectives) do if objective.done==false then unfinished=true;break end end
    if not unfinished then return nil end
    local area
    for _,candidate in ipairs(maps) do
        local entries=questAreas(api,context,candidate)
        if entries=='invalid' then return nil end
        local point
        if entries then point=entries[id] end
        if point==false then return nil end
        if point then
            if area and (area.mapId~=point.mapId or area.x~=point.x or area.y~=point.y) then return nil end
            area={mapId=point.mapId,x=point.x,y=point.y,text='Quest area reported by the game; not an exact NPC or spawn location'}
        end
    end
    return currentPhase(area)
end
local function completedIds()
    local ids=call(field(public(C_QuestLog),'GetAllCompletedQuestIDs'))
    if type(ids)~='table' then return nil end
    local count=0;local result=array({});local seen={};local highest=0
    local ok=pcall(function()
        for k,v in pairs(ids) do
            k=public(k);v=public(v)
            if not integer(k,1,20000) or not integer(v,1,2147483647) then error('unavailable') end
            if seen[v] then error('duplicate') end;seen[v]=true
            count=count+1;if count>20000 then error('bound') end
            highest=math.max(highest,k);result[#result+1]=v
        end
    end)
    if ok and highest==count then table.sort(result);return result end
end
local function clientBuild()
    local version,build=call(GetBuildInfo)
    version=clean(version,30);build=clean(build,12)
    if version and build and version:match('^%d+%.%d+%.%d+$') and build:match('^%d+$') then return version..'.'..build end
end
-- Quest text from the player's own quest log, kept only in their local export
-- (the app never bundles quest text). Escape codes and $ tokens are removed;
-- whitespace collapses to single spaces and long text is cut at a word.
local function plainQuestText(value,limit)
    value=public(value)
    if type(value)~='string' or value=='' or #value>20000 then return nil end
    value=value:gsub('|c%x%x%x%x%x%x%x%x',''):gsub('|r',''):gsub('|T.-|t',''):gsub('|H.-|h(.-)|h','%1'):gsub('||','|')
    value=value:gsub('%$[Gg]([^:;]*):[^;]*;','%1'):gsub('%$[Bb]',' '):gsub('%$[NnCcRr]','adventurer')
    value=value:gsub('[%z\1-\31\127]',' '):gsub('%s+',' '):gsub('^ ',''):gsub(' $','')
    if value=='' then return nil end
    if #value>limit then
        local cut=value:sub(1,limit-3)
        cut=cut:match('^(.*%S) ') or cut:gsub('[\192-\255][\128-\191]*$','')
        value=cut..'...'
    end
    return value
end
BackstageForeverPlainQuestText=plainQuestText
-- Quest text never changes, so each quest is read once per session: select the
-- log entry, read it, and restore the player's own selection straight away.
local questTextCache,questTextCount,questTextTried={},0,{}
local function questText(index,id)
    local cached=questTextCache[id]
    if cached then return {description=cached.description,objectives=cached.objectives} end
    -- Text the client has not loaded yet is retried at most every 30 seconds, so a
    -- selection change can never keep re-triggering captures.
    local tick=call(GetTime)
    if type(tick)~='number' then return nil end
    if questTextTried[id] and tick-questTextTried[id]<30 and tick>=questTextTried[id] then return nil end
    questTextTried[id]=tick
    local get,choose,selection=public(GetQuestLogQuestText),public(SelectQuestLogEntry),public(GetQuestLogSelection)
    if type(get)~='function' or type(choose)~='function' or type(selection)~='function' then return nil end
    local previous=integer(call(selection),0,1000)
    if not previous or not integer(index,1,1000) then return nil end
    local ok,description,objectives=pcall(function()choose(index);return get(index)end)
    pcall(choose,previous)
    if not ok then return nil end
    description=plainQuestText(description,1200);objectives=plainQuestText(objectives,400)
    if not description and not objectives then return nil end
    -- Only complete reads are cached; text the client has not loaded yet is retried.
    if questTextCount>=100 then questTextCache,questTextCount,questTextTried={},0,{} end
    questTextCache[id]={description=description,objectives=objectives};questTextCount=questTextCount+1
    return {description=description,objectives=objectives}
end
function BackstageForeverQuestLogText(index,id)
    index=integer(index,1,1000);id=integer(id,1,2147483647)
    if index and id then return questText(index,id) end
end
local function quests(currentMap)
    local api=public(C_QuestLog)
    local rawCount,rawTotal=call(field(api,'GetNumQuestLogEntries'))
    local count=integer(rawCount,0,1000)
    local total=integer(rawTotal,0,1000)
    if not count or type(field(api,'GetInfo'))~='function' or type(field(api,'IsComplete'))~='function' or type(field(api,'GetQuestObjectives'))~='function' then return nil end
    -- At most 25 quest maps plus the current/POI maps; no cache survives this
    -- capture, character, build, phase, or session. POI lists are read once/map.
    local context={currentMap=currentMap,maps={},areas={}}
    local result=array({});local zone;local seen={}
    for i=1,count do
        local info=call(field(api,'GetInfo'),i)
        if type(info)~='table' then return nil end
        local header=field(info,'isHeader')
        if header==true then zone=clean(field(info,'title'),200)
        elseif header==false then
            local id=integer(field(info,'questID'),1,2147483647)
            local title=clean(field(info,'title'),200)
            local complete=id and call(field(api,'IsComplete'),id)
            local raw=id and call(field(api,'GetQuestObjectives'),id)
            if not id or not title or title=='' or type(complete)~='boolean' or type(raw)~='table' then return nil end
            local objectives=array({})
            for j=1,5 do
                local objective=field(raw,j);if objective==nil then break end
                local text=clean(field(objective,'text'),200);local done=field(objective,'finished')
                if not text or type(done)~='boolean' then return nil end
                local captured={text=text,done=done}
                captured.type=clean(field(objective,'type'),40)
                captured.required=integer(field(objective,'numRequired'),0,100000)
                captured.fulfilled=integer(field(objective,'numFulfilled'),0,100000)
                if captured.required and captured.fulfilled and captured.fulfilled>captured.required then captured.fulfilled=nil end
                objectives[#objectives+1]=captured
            end
            if not seen[id] then
                seen[id]=true
                local q={id=id,title=title,complete=complete,objectives=objectives,zone=zone}
                q.level=integer(field(info,'level'),0,1000)
                q.destination=destination(api,q,context)
                local ok,text=pcall(questText,i,id);if ok and type(text)=='table' then q.text=text end
                result[#result+1]=q
                if #result>=25 then break end
            end
        else return nil end
    end
    if total and #result<math.min(total,25) then return nil end
    return result
end
local function progress()
    local current=integer(call(UnitXP,'player'),0,2147483647)
    local max=integer(call(UnitXPMax,'player'),0,2147483647)
    if not current or not max or current>max then return nil end
    return {current=current,max=max,rested=integer(call(GetXPExhaustion),0,2147483647),resting=call(IsResting)==true}
end
-- Equipment IDs only. Carried materials below read bags 0-4; no links, money or account storage.
local function equipment()
    if type(public(GetInventoryItemID))~='function' then return nil end
    local result=array({})
    for slot=1,19 do
        local raw=call(GetInventoryItemID,'player',slot)
        if captureIssue then return nil end
        if raw~=nil and raw~=0 then
            local id=integer(raw,1,9007199254740991)
            if not id then return nil end
            local item={slot=slot,itemId=id}
            local name,_,quality,level=call(field(public(C_Item),'GetItemInfo'),id)
            item.name=clean(name,200);item.quality=integer(quality,0,8);item.itemLevel=integer(level,0,10000)
            result[#result+1]=item
        end
    end
    return result
end
local function bags()
    local api=public(C_Container)
    if type(field(api,'GetContainerNumFreeSlots'))~='function' or type(field(api,'GetContainerNumSlots'))~='function' then return nil end
    local indices=field(public(Enum),'BagIndex')
    local free,total=0,0;local seen={}
    for _,key in ipairs({'Backpack','Bag_1','Bag_2','Bag_3','Bag_4'}) do
        local index=integer(field(indices,key),0,100)
        if not index or seen[index] then return nil end
        seen[index]=true
        local count=integer(call(field(api,'GetContainerNumSlots'),index),0,1000)
        local available=integer(call(field(api,'GetContainerNumFreeSlots'),index),0,1000)
        if not count or not available or available>count then return nil end
        free=free+available;total=total+count
    end
    if free<=1000 and total<=1000 then return {free=free,total=total} end
end
local function optional(fn)
    local prior=captureIssue;captureIssue=false
    local ok,value=pcall(fn)
    local failed=captureIssue or not ok
    captureIssue=prior or failed
    if ok then return value end
end
-- A nil item slot is empty only after a successful public API read.
local function observed(fn,...)
    local prior=captureIssue;captureIssue=false
    local value=call(fn,...)
    local valid=type(fn)=='function' and not captureIssue
    captureIssue=prior or captureIssue
    return value,valid
end
local function feature(api,key)
    local prior=captureIssue;captureIssue=false
    local fn=field(api,key)
    local valid=not captureIssue and (fn==nil or type(fn)=='function')
    captureIssue=prior or not valid
    return fn,valid
end
local function label(value)
    local text=clean(value,200)
    if text and text:find('%S') then return text end
end
local function clock()
    return integer(call(time),0,253402300799)
end
-- Bound both table traversal and indexed reads; sparse/oversized lists stay partial.
local function sequence(raw,limit)
    if type(public(raw))~='table' then return nil,false end
    local count,highest=0,0;local complete=true
    for k in pairs(raw) do
        count=count+1
        if count>limit then complete=false;break end
        k=integer(k,1,limit)
        if not k then complete=false else highest=math.max(highest,k) end
    end
    if count~=highest then complete=false end
    local result=array({})
    for i=1,math.min(highest,limit) do
        local value=field(raw,i)
        if value==nil then complete=false else result[#result+1]=value end
    end
    return result,complete
end
local ownedLines=setmetatable({},{__mode='k'})
local readIds=setmetatable({},{__mode='k'})
local function professions()
    local skills=public(C_SkillInfo);local trade=public(C_TradeSkillUI)
    local count=integer(call(field(skills,'GetNumSkillLines')),0,2147483647)
    if not count or type(field(skills,'GetSkillLineInfo'))~='function' or type(field(trade,'GetProfessionInfoBySkillLineID'))~='function' then return nil end
    local result={items=array({}),complete=count<=100};local seenSkill,seenProfession={},{}
    for index=1,math.min(count,100) do
        local info=call(field(skills,'GetSkillLineInfo'),index)
        local header=field(info,'isHeader')
        if header==true then
            if field(info,'isCollapsed')~=false then result.complete=false end
        elseif header==false then
            local id=integer(field(info,'skillID'),1,2147483647)
            local meta,ok
            if id then meta,ok=observed(field(trade,'GetProfessionInfoBySkillLineID'),id) end
            local profession=integer(field(meta,'professionID'),1,2147483647)
            if profession then
                local name=label(field(info,'name'));local rank=integer(field(info,'rank'),0,10000);local max=integer(field(info,'maxRank'),0,10000)
                if not name or not rank or not max or rank>max or seenSkill[id] or seenProfession[profession] or #result.items>=20 then result.complete=false
                else
                    seenSkill[id]=true;seenProfession[profession]=true
                    result.items[#result.items+1]={skillLineId=id,professionId=profession,name=name,rank=rank,maxRank=max}
                end
            elseif not ok or integer(field(meta,'professionID'),0,2147483647)~=0 then result.complete=false end
        else result.complete=false end
    end
    -- Forever lists each profession twice (the classic skill line and a newer child
    -- line with the same name and rank). Show one; recipes from either line map to it.
    local lines,keep,byName={}, array({}),{}
    for _,item in ipairs(result.items) do
        local key=item.name..'|'..item.rank..'|'..item.maxRank
        local first=byName[key]
        if first and item.skillLineId<first.skillLineId then
            for _,line in ipairs(lines) do if line.canonical==first.skillLineId then line.canonical=item.skillLineId end end
            first.skillLineId=item.skillLineId;first.professionId=item.professionId
        elseif not first then byName[key]=item;keep[#keep+1]=item end
        lines[#lines+1]={skillLineId=item.skillLineId,professionId=item.professionId,canonical=(byName[key] or item).skillLineId}
    end
    result.items=keep;ownedLines[result]=lines
    result.observedAt=clock()
    if result.observedAt then return result end
end
local function recipeRequirements(trade,id,recipe)
    local schematic=call(field(trade,'GetRecipeSchematic'),id,false)
    if integer(field(schematic,'recipeID'),1,2147483647)~=id or field(schematic,'isRecraft')~=false then return end
    recipe.outputItemId=integer(field(schematic,'outputItemID'),1,2147483647)
    local min=integer(field(schematic,'quantityMin'),1,10000);local max=integer(field(schematic,'quantityMax'),1,10000)
    if not min or not max or min<=max then recipe.outputMin=min;recipe.outputMax=max end
    local slots,complete=sequence(field(schematic,'reagentSlotSchematics'),20)
    if not slots or not complete then return end
    local basic=integer(field(field(public(Enum),'CraftingReagentType'),'Basic'),0,2147483647)
    local itemType=integer(field(field(public(Enum),'TradeskillSlotDataType'),'Reagent'),0,2147483647)
    local reagents=array({});local byId={}
    for _,slot in ipairs(slots) do
        local required=field(slot,'required')
        if required~=false then
            if required~=true or not basic or not itemType or field(slot,'reagentType')~=basic or field(slot,'dataSlotType')~=itemType then return end
            local variables,variablesComplete=sequence(field(slot,'variableQuantities'),1)
            local alternatives,alternativesComplete=sequence(field(slot,'reagents'),1)
            local quantity=integer(field(slot,'quantityRequired'),1,100000)
            if not variables or not variablesComplete or #variables~=0 or not alternatives or not alternativesComplete or #alternatives~=1 or not quantity then return end
            local item=alternatives[1];local itemId=integer(field(item,'itemID'),1,2147483647)
            if not itemId or field(item,'currencyID')~=nil then return end
            if byId[itemId] then
                local total=byId[itemId].required+quantity
                if total>100000 then return end
                byId[itemId].required=total
            else
                local reagent={itemId=itemId,required=quantity,name=label(call(field(public(C_Item),'GetItemNameByID'),itemId))}
                reagents[#reagents+1]=reagent;byId[itemId]=reagent
            end
        end
    end
    recipe.reagentsKnown=true;recipe.reagents=reagents
end
-- The trade skill API's own skill-up colour: orange optimal, yellow medium, green easy,
-- grey trivial. String forms are used as-is; a numeric relativeDifficulty is mapped
-- through the client's Enum names when present, never guessed past 0-3.
local difficultyNames={optimal='optimal',medium='medium',easy='easy',trivial='trivial'}
local function recipeDifficulty(info)
    for _,key in ipairs({'difficulty','skillType'}) do
        local value=field(info,key)
        if type(value)=='string' and difficultyNames[value] then return value end
    end
    local value=integer(field(info,'relativeDifficulty'),0,3)
    if value==nil then return nil end
    local enum=field(public(Enum),'TradeskillRelativeDifficulty')
    if type(enum)=='table' then
        for name,key in pairs({Optimal='optimal',Medium='medium',Easy='easy',Trivial='trivial'}) do
            if integer(field(enum,name),0,3)==value then return key end
        end
        return nil
    end
    return ({[0]='optimal','medium','easy','trivial'})[value]
end
-- One GetRecipeInfo read per recipe while a workshop refresh runs (recipes and the id list share it).
local infoMemo
local function recipeInfo(trade,id)
    local memo=infoMemo and infoMemo[id]
    if memo then return memo[1],memo[2] end
    local info,read=observed(field(trade,'GetRecipeInfo'),id)
    if infoMemo then infoMemo[id]={info,read} end
    return info,read
end
-- The same for a list read (a profession's spells, the window's recipe list): asked once per refresh.
local function listRead(key,fn,...)
    local memo=infoMemo and infoMemo[key]
    if memo then return memo[1],memo[2] end
    local raw,ok=observed(fn,...)
    if infoMemo then infoMemo[key]={raw,ok} end
    return raw,ok
end
local function recipes(owned)
    if not owned then return nil end
    local trade=public(C_TradeSkillUI)
    if type(field(trade,'GetRecipeInfo'))~='function' or (type(field(trade,'GetProfessionSpells'))~='function' and type(field(trade,'GetFilteredRecipeIDs'))~='function' and type(field(trade,'GetAllRecipeIDs'))~='function') then return nil end
    local result={items=array({}),complete=owned.complete};local blocked=false
    -- These view indicators vary between clients. Never confuse guild-system
    -- availability with viewing another player's or guild's recipe source.
    for _,key in ipairs({'IsTradeSkillLinked','IsTradeSkillGuild','IsNPCCrafting'}) do
        local prior=captureIssue;captureIssue=false
        local fn=field(trade,key)
        if fn==nil then
            if key=='IsTradeSkillLinked' then fn=public(IsTradeSkillLinked)
            elseif key=='IsTradeSkillGuild' then fn=public(IsTradeSkillGuild) end
        end
        if captureIssue or (fn~=nil and type(fn)~='function') then blocked=true;result.complete=false end
        captureIssue=prior or captureIssue
        if type(fn)=='function' then
            local value,ok=observed(fn)
            if not ok or value~=false then blocked=true;result.complete=false end
        end
    end
    -- No assumption about the numeric meaning of a source-filter enum. Without
    -- a verified unfiltered state, positive owned facts may be retained, not full coverage.
    local filter,filterKnown=feature(trade,'GetSourceTypeFilter')
    if not filterKnown or filter~=nil then result.complete=false end
    local seen,queried={},0
    readIds[result]=seen
    local lines=ownedLines[owned]
    if not lines then lines={};for _,p in ipairs(owned.items) do lines[#lines+1]={skillLineId=p.skillLineId,professionId=p.professionId,canonical=p.skillLineId} end end
    -- One learned recipe of this character, read from the trade skill API. The
    -- recipe belongs to the first candidate line the client confirms it is in.
    local function consider(id,candidates)
        if not id or seen[id] then result.complete=false;return end
        seen[id]=true
        local info,read=recipeInfo(trade,id)
        if not read then result.complete=false;return end
        if info==nil then return end
        local learned=field(info,'learned')
        if learned~=true then if learned~=false then result.complete=false end;return end
        local name=label(field(info,'name'))
        local matches=integer(field(info,'recipeID'),1,2147483647)==id
        local inLine,lineKnown=feature(trade,'IsRecipeInSkillLine')
        local owner
        if lineKnown and inLine~=nil then
            for _,line in ipairs(candidates) do if call(inLine,id,line.skillLineId)==true then owner=line;break end end
        elseif lineKnown and #candidates==1 then owner=candidates[1] end
        if not owner then matches=false end
        local professionLearned,professionKnown=feature(trade,'IsRecipeProfessionLearned')
        if not professionKnown or (professionLearned~=nil and call(professionLearned,id)~=true) then matches=false end
        if not matches or not name then result.complete=false;return end
        if #result.items>=100 then result.complete=false;return end
        local recipe={id=id,skillLineId=owner.canonical,name=name,reagentsKnown=false,reagents=array({})}
        local skillUp=field(info,'canSkillUp');if type(skillUp)=='boolean' then recipe.canSkillUp=skillUp end
        -- Skill-up colour only when it agrees with canSkillUp (grey alone cannot skill up).
        -- Forever reports canSkillUp=true on grey recipes too; grey is the current
        -- colour, so it wins and the recipe cannot skill up now.
        local difficulty=recipeDifficulty(info)
        if difficulty=='trivial' then recipe.canSkillUp=false end
        if difficulty and (recipe.canSkillUp==nil or recipe.canSkillUp==(difficulty~='trivial')) then recipe.difficulty=difficulty end
        optional(function()recipeRequirements(trade,id,recipe)end)
        result.items[#result.items+1]=recipe
    end
    if not blocked and type(field(trade,'GetProfessionSpells'))=='function' then for _,line in ipairs(lines) do
        local spells,ok=listRead('spells:'..line.professionId..':'..line.skillLineId,field(trade,'GetProfessionSpells'),line.professionId,line.skillLineId)
        local ids,complete=sequence(spells,100-queried)
        if not ok or not ids or not complete then result.complete=false end
        if ids then for _,raw in ipairs(ids) do
            queried=queried+1
            consider(integer(raw,1,2147483647),{line})
        end end
    end end
    -- The Professions window's own list (Forever): readable while the window is or
    -- was open this session. Filters may hide some, so it never claims full coverage.
    local list=feature(trade,'GetFilteredRecipeIDs')
    if type(list)~='function' then list=feature(trade,'GetAllRecipeIDs') end
    if not blocked and type(list)=='function' and #lines>0 then
        local raw,ok=listRead('window',list)
        local ids=sequence(raw,300)
        if not ok then result.complete=false end
        if ids and #ids>0 then
            result.complete=false
            for _,value in ipairs(ids) do
                local id=integer(value,1,2147483647)
                if id and not seen[id] then consider(id,lines) end
                if #result.items>=100 then break end
            end
        end
    end
    result.observedAt=clock()
    if result.observedAt then return result end
end
-- Every recipe this character knows, as numbers only (an optional block of its own): the list
-- above stops at 100 recipes with their details, this one holds up to 600 ids per profession.
-- Read from the same trade skill API, only while it shows this character's own professions.
-- A profession's list counts as whole (c) only when the client handed over its full spell list.
-- Ids the last save already had are kept while the profession is still there at the same or a
-- higher skill, so closing the window or /reload never forgets them.
local KNOWN_PER_LINE,KNOWN_READS=600,2400
local function knownRecipeIds(owned,previous)
    if not owned then return nil end
    local trade=public(C_TradeSkillUI)
    if type(field(trade,'GetRecipeInfo'))~='function' then return nil end
    local lines=ownedLines[owned]
    if not lines then lines={};for _,p in ipairs(owned.items) do lines[#lines+1]={skillLineId=p.skillLineId,professionId=p.professionId,canonical=p.skillLineId} end end
    local rows,order={},{}
    for _,p in ipairs(owned.items) do
        local row={l=p.skillLineId,r=p.rank,c=false,ids=array({})}
        rows[p.skillLineId]={row=row,has={},whole=true,read=false};order[#order+1]=row
    end
    local blocked=false
    for _,key in ipairs({'IsTradeSkillLinked','IsTradeSkillGuild','IsNPCCrafting'}) do
        local fn=field(trade,key)
        if fn==nil then
            if key=='IsTradeSkillLinked' then fn=public(IsTradeSkillLinked)
            elseif key=='IsTradeSkillGuild' then fn=public(IsTradeSkillGuild) end
        end
        if fn~=nil and type(fn)~='function' then blocked=true end
        if type(fn)=='function' then
            local value,ok=observed(fn)
            if not ok or value~=false then blocked=true end
        end
    end
    local asked,reads={},0
    local function consider(id,candidates)
        if not id then return false end
        if asked[id] then return true end
        if reads>=KNOWN_READS then return false end
        asked[id]=true;reads=reads+1
        local info,read=recipeInfo(trade,id)
        if not read then return false end
        if info==nil then return true end
        local learned=field(info,'learned')
        if learned~=true then return learned==false end
        local inLine,lineKnown=feature(trade,'IsRecipeInSkillLine')
        local owner
        if lineKnown and inLine~=nil then
            for _,line in ipairs(candidates) do if call(inLine,id,line.skillLineId)==true then owner=line;break end end
        elseif lineKnown and #candidates==1 then owner=candidates[1] end
        local entry=owner and rows[owner.canonical]
        if not entry then return false end
        if #entry.row.ids>=KNOWN_PER_LINE then return false end
        entry.row.ids[#entry.row.ids+1]=id;entry.has[id]=true
        return true
    end
    if not blocked then
        if type(field(trade,'GetProfessionSpells'))=='function' then for _,line in ipairs(lines) do
            local entry=rows[line.canonical]
            local spells,ok=listRead('spells:'..line.professionId..':'..line.skillLineId,field(trade,'GetProfessionSpells'),line.professionId,line.skillLineId)
            local ids,complete=sequence(spells,KNOWN_PER_LINE)
            if entry then
                entry.read=true
                if not ok or not ids or not complete then entry.whole=false end
                if ids then for _,raw in ipairs(ids) do
                    if not consider(integer(raw,1,2147483647),{line}) then entry.whole=false end
                end end
            end
        end end
        local list=feature(trade,'GetFilteredRecipeIDs')
        if type(list)~='function' then list=feature(trade,'GetAllRecipeIDs') end
        if type(list)=='function' and #lines>0 then
            local ids=sequence((listRead('window',list)),1200)
            if ids then for _,value in ipairs(ids) do consider(integer(value,1,2147483647),lines) end end
        end
    end
    local out=array({})
    for _,row in ipairs(order) do
        local entry=rows[row.l]
        row.c=entry.read and entry.whole
        if not row.c and type(previous)=='table' and type(previous.lines)=='table' then
            for i,old in ipairs(previous.lines) do
                if i>20 then break end
                if type(old)=='table' and old.l==row.l and integer(old.r,0,row.r) and type(old.ids)=='table' then
                    for j,raw in ipairs(old.ids) do
                        local id=integer(raw,1,2147483647)
                        if j>KNOWN_PER_LINE or #row.ids>=KNOWN_PER_LINE then break end
                        if id and not entry.has[id] then entry.has[id]=true;row.ids[#row.ids+1]=id end
                    end
                end
            end
        end
        table.sort(row.ids)
        if row.c or #row.ids>0 then out[#out+1]=row end
    end
    local at=clock()
    if #out>0 and at then return {at=at,lines=out} end
end
local function materials()
    local api=public(C_Container)
    if type(field(api,'GetContainerNumSlots'))~='function' or type(field(api,'GetContainerItemInfo'))~='function' then return nil end
    local result={complete=true,scope='bags-0-4',items=array({})};local slots,total=0,0;local byId={}
    for bag=0,4 do
        local count=integer(call(field(api,'GetContainerNumSlots'),bag),0,2147483647)
        if not count then result.complete=false
        else
            total=total+count
            if count>256-slots then result.complete=false end
            for slot=1,math.min(count,256-slots) do
                slots=slots+1
                local info,ok=observed(field(api,'GetContainerItemInfo'),bag,slot)
                if not ok then result.complete=false
                elseif info~=nil then
                    local id=integer(field(info,'itemID'),1,2147483647);local n=integer(field(info,'stackCount'),1,1000000)
                    if not id or not n then result.complete=false
                    elseif byId[id] then
                        if byId[id].count+n>1000000 then result.complete=false else byId[id].count=byId[id].count+n end
                    elseif #result.items>=256 then result.complete=false
                    else
                        local item={itemId=id,count=n,name=label(field(info,'itemName'))}
                        byId[id]=item;result.items[#result.items+1]=item
                    end
                end
            end
        end
    end
    if total==0 then result.complete=false end
    table.sort(result.items,function(a,b)return a.itemId<b.itemId end)
    result.observedAt=clock()
    if result.observedAt then return result end
end
local workshopCache
local roster={}
-- Recipes are only listed while the Professions window is (or was) open. Keep the
-- ones this character's last save already had, re-checked, so closing the window,
-- /reload or logging in again never forgets them. Fresh reads win.
local function sanitizedRecipe(raw,owned)
    if type(raw)~='table' then return nil end
    local id=integer(raw.id,1,2147483647);local line=integer(raw.skillLineId,1,2147483647);local name=label(raw.name)
    if not id or not line or not owned[line] or not name or type(raw.reagentsKnown)~='boolean' or type(raw.reagents)~='table' then return nil end
    local recipe={id=id,skillLineId=line,name=name,reagentsKnown=raw.reagentsKnown,reagents=array({})}
    for i,r in ipairs(raw.reagents) do
        local itemId=type(r)=='table' and integer(r.itemId,1,2147483647);local required=type(r)=='table' and integer(r.required,1,100000)
        if i>20 or not itemId or not required then return nil end
        recipe.reagents[i]={itemId=itemId,required=required,name=label(r.name)}
    end
    recipe.outputItemId=integer(raw.outputItemId,1,2147483647)
    local min,max=integer(raw.outputMin,1,10000),integer(raw.outputMax,1,10000)
    if min and max and min<=max then recipe.outputMin=min;recipe.outputMax=max end
    if type(raw.canSkillUp)=='boolean' then recipe.canSkillUp=raw.canSkillUp end
    if difficultyNames[raw.difficulty] and (recipe.canSkillUp==nil or recipe.canSkillUp==(raw.difficulty~='trivial')) then recipe.difficulty=raw.difficulty end
    return recipe
end
local function remembered(guid,owned,fresh)
    local saved=field(field(roster[guid],'readiness'),'workshop')
    local previous=field(saved,'recipes')
    local at=integer(field(previous,'observedAt'),0,253402300799)
    if not owned or type(field(previous,'items'))~='table' or not at then return fresh end
    local lines={};for _,p in ipairs(owned.items) do lines[p.skillLineId]=p.rank end
    -- Skill-up colours depend only on rank. Where the rank is what the last save saw,
    -- the remembered colours are current; where it moved, only grey is still certain.
    local before={}
    local oldItems=field(field(saved,'professions'),'items')
    if type(oldItems)=='table' then for i,p in ipairs(oldItems) do
        if i>20 then break end
        local id,rank=integer(field(p,'skillLineId'),1,2147483647),integer(field(p,'rank'),0,10000)
        if id and rank then before[id]=rank end
    end end
    local result=fresh or {items=array({}),complete=false,observedAt=at}
    -- A recipe the client was just asked about and did not confirm stays out.
    local have={};for id in pairs(fresh and readIds[fresh] or {}) do have[id]=true end
    local added=false
    for i,raw in ipairs(previous.items) do
        if i>100 or #result.items>=100 then break end
        local recipe=sanitizedRecipe(raw,lines)
        if recipe and not have[recipe.id] then
            if before[recipe.skillLineId]~=lines[recipe.skillLineId] and recipe.difficulty~='trivial' then recipe.difficulty=nil end
            have[recipe.id]=true;result.items[#result.items+1]=recipe;added=true
        end
    end
    if not added then return fresh end
    result.complete=false
    -- Checked against this capture's ranks, so dated with them (never after the save).
    local checked=owned.observedAt or at
    if not result.observedAt or result.observedAt<checked then result.observedAt=checked end
    return result
end
local function readiness(guid,build)
    local gear=optional(equipment)
    local space=optional(bags)
    if not workshopCache or workshopCache.guid~=guid or workshopCache.build~=build then
        local owned=optional(professions)
        infoMemo={}
        local fresh=optional(function()return recipes(owned)end)
        -- The id list is an extra: a failure in it must not mark the capture as partial.
        local prior=captureIssue
        local okKnown,known=pcall(knownRecipeIds,owned,field(field(roster[guid],'extras'),'recipes'))
        captureIssue=prior
        infoMemo=nil
        workshopCache={guid=guid,build=build,professions=owned,known=okKnown and known or nil,recipes=optional(function()return remembered(guid,owned,fresh)end) or fresh}
    end
    local carried=optional(materials)
    local workshop
    if workshopCache.professions or workshopCache.recipes or carried then workshop={professions=workshopCache.professions,recipes=workshopCache.recipes,materials=carried} end
    if gear~=nil or space~=nil or workshop then return {equipment=gear,bags=space,workshop=workshop} end
end
-- /bf ledger: names and last saved gold of the characters this account's export knows.
function BackstageForeverLedgerRoster()
    local out={}
    for _,c in pairs(roster) do
        if type(c)=='table' then out[#out+1]={name=c.name,realm=c.realm,faction=c.faction,money=type(c.ledger)=='table' and c.ledger.money or nil} end
    end
    return out
end
-- Badges in game (1.1.1): what the last save of this character knows that the game doesn't say
-- at a glance (quests completed, best profession skill, best reputation standing).
function BackstageForeverSavedFacts()
    local guid=clean(call(UnitGUID,'player'),200);local c=guid and roster[guid]
    if type(c)~='table' then return {} end
    local out={level=c.level,quests=type(c.history)=='table' and c.history.completedCount or nil}
    local ledger=type(c.ledger)=='table' and c.ledger or {}
    out.money=ledger.money
    local items=type(c.readiness)=='table' and type(c.readiness.workshop)=='table' and type(c.readiness.workshop.professions)=='table' and c.readiness.workshop.professions.items
    for _,p in ipairs(type(items)=='table' and items or {}) do if type(p)=='table' and type(p.rank)=='number' and p.rank>(out.profession or 0) then out.profession=p.rank end end
    local reps=type(ledger.reputations)=='table' and ledger.reputations.factions
    for _,f in ipairs(type(reps)=='table' and reps or {}) do if type(f)=='table' and type(f.standing)=='number' and f.standing>(out.standing or 0) then out.standing=f.standing end end
    return out
end
-- J29 (1.5): reminders about your other characters at login, from their last saves: rested XP
-- full (counting inn time since then), a profession cooldown ready, mail about to expire.
local COOLDOWN_NAMES={transmute='Transmute',mooncloth='Mooncloth',['salt-shaker']='Salt Shaker'}
function BackstageForeverReminderLines(now,me)
    local out={};now=type(now)=='number' and now or call(time)
    if type(now)~='number' then return out end
    for _,c in pairs(roster) do
        if type(c)=='table' and c.id~=me and type(c.name)=='string' then
            local p=type(c.progress)=='table' and c.progress
            if p and type(p.max)=='number' and p.max>0 and type(c.level)=='number' and c.level<60 and type(c.updatedAt)=='number' then
                local rate=p.resting==false and 0.05/32 or 0.05/8
                local rested=math.min(p.max*1.5,(tonumber(p.rested) or 0)+rate*p.max*math.max(0,now-c.updatedAt)/3600)
                if rested>=p.max*1.5 then out[#out+1]=c.name.."'s rested XP is full." end
            end
            local l=type(c.ledger)=='table' and c.ledger or {}
            for _,cd in ipairs(type(l.cooldowns)=='table' and l.cooldowns or {}) do
                if type(cd)=='table' and type(cd.readyAt)=='number' and cd.readyAt<=now then out[#out+1]=c.name..': '..(COOLDOWN_NAMES[cd.key] or 'a cooldown')..' is ready.' end
            end
            local mail=type(l.mail)=='table' and l.mail
            if mail and type(mail.expiresAt)=='number' and mail.expiresAt>now and mail.expiresAt-now<=3*86400 then local days=math.max(1,math.ceil((mail.expiresAt-now)/86400));out[#out+1]=c.name..': mail expires in '..days..(days==1 and ' day.' or ' days.') end
        end
    end
    table.sort(out)
    while #out>4 do table.remove(out) end
    return out
end
local newCharacterHinted=false
local prepared,encounterPending,reputationPending
local function exportFits(length,nodes) return length<1048576 and nodes<=200000 end
local function copy(t)
    local out={};for k,v in pairs(t) do out[k]=v end;return out
end

-- Only add detached evidence to a capture prepared for this session. Never
-- poll live APIs during logout, or stamp old observations with logout time.
local encodedCharCache=setmetatable({},{__mode="k"})
local function encodePayload(payload,cache)
    local chars=payload.characters
    local activeId=payload.activeId
    local charParts,charNodes={},1
    for i=1,#chars do
        local c=chars[i]
        local cached=cache and c.id~=activeId and cache[c]
        if cached then
            charParts[i]=cached[1];charNodes=charNodes+cached[2]
        else
            local text,nodes=encode(c)
            if cache and c.id~=activeId then cache[c]={text,nodes} end
            charParts[i]=text;charNodes=charNodes+nodes
        end
    end
    local parts={
        '"schema":'..tostring(payload.schema),
        '"characters":['..table.concat(charParts,',')..']',
        '"activeId":'..quote(activeId),
        '"observedAt":'..tostring(payload.observedAt),
    }
    return '{'..table.concat(parts,',')..'}',1+1+charNodes+1+1
end
local function flushEvidence()
    if not prepared then return end
    local reputation=reputationPending and reputationPending.guid==prepared.activeId and reputationPending.snapshot
    if not encounterPending and not reputation then return end
    local payload=copy(prepared)
    local chars=array(copy(prepared.characters));payload.characters=chars
    for i,c in ipairs(chars) do
        if c.id==payload.activeId then
            local character=copy(c);chars[i]=character
            if encounterPending then
                local journal=c.journal and copy(c.journal) or {}
                journal.encounters=array(encounterPending.rows);character.journal=journal
                character.updatedAt=math.max(character.updatedAt,encounterPending.at)
            end
            if reputation then
                local ledger=c.ledger and copy(c.ledger) or {schemaVersion=1}
                ledger.reputations=reputation;character.ledger=ledger
                character.updatedAt=math.max(character.updatedAt,reputation.seenAt)
            end
            payload.observedAt=math.max(payload.observedAt,character.updatedAt)
            local encoded,nodes=encode(payload)
            if exportFits(#encoded,nodes) then BackstageForeverExport=encoded end
            return
        end
    end
end

local function capture(event,eventId)
    if type(InCombatLockdown) ~= "function" or call(InCombatLockdown) ~= false then return end
    local guid=clean(call(UnitGUID,'player'),200)
    local name,realm=call(UnitFullName,'player')
    name=clean(name);realm=clean(realm) or clean((call(GetRealmName)))
    local class=clean((call(UnitClass,'player')))
    local level=call(UnitLevel,'player');local now=call(time)
    if not guid or not name or not realm or not class or type(level)~='number' or level<1 or level>1000 or type(now)~='number' then return end
    local location={zone=clean((call(GetZoneText))) or '',subZone=clean((call(GetSubZoneText))) or ''}
    if type(public(C_Map))=='table' then
        local map=integer(call(field(C_Map,'GetBestMapForUnit'),'player'),0,1000000)
        if map then
            location.mapId=map
            local pos=call(field(C_Map,'GetPlayerMapPosition'),map,'player')
            if pos then
                local x,y=vectorField(pos,'x'),vectorField(pos,'y')
                if not coordinate(x) or not coordinate(y) then x,y=call(vectorField(pos,'GetXY'),pos)end
                if coordinate(x) and coordinate(y) then location.x=x;location.y=y end
            end
        end
    end
    local character={id=guid,name=name,realm=realm,className=class,level=level,location=location,updatedAt=now}
    character.clientBuild=clientBuild();character.locale=clean(call(GetLocale),4);character.captureVersion='2.3.0'
    character.race=clean((call(UnitRace,'player')));
    -- UnitSex: 2 male, 3 female; 1 (unknown) and anything else is left out.
    local sex=integer(call(UnitSex,'player'),1,3);if sex==2 then character.sex='male' elseif sex==3 then character.sex='female' end
    character.faction=clean((call(UnitFactionGroup,'player')))
    local previous=roster[guid]
    -- WoW writes saved data only on /reload or logout, so a brand-new character is unknown to the app until then.
    if not previous and not newCharacterHinted and type(DEFAULT_CHAT_FRAME)=='table' and type(DEFAULT_CHAT_FRAME.AddMessage)=='function' then
        newCharacterHinted=true
        pcall(DEFAULT_CHAT_FRAME.AddMessage,DEFAULT_CHAT_FRAME,'Backstage Forever: new character. Type /reload once (or log out) so the desktop app can link it; WoW only saves addon data then.')
    end
    local history={recent=array({})}
    if previous and type(previous.history)=='table' and type(previous.history.recent)=='table' then
        for i,h in ipairs(previous.history.recent) do
            if i>25 then break end
            if type(h)=='table' and integer(h.id,1,2147483647) and clean(h.title,200) and integer(h.completedAt,0,253402300799) then history.recent[#history.recent+1]={id=h.id,title=h.title,completedAt=h.completedAt} end
        end
    end
    if event=='QUEST_TURNED_IN' then
        local id=integer(eventId,1,2147483647)
        local title
        if id and previous and type(previous.quests)=='table' then
            for _,q in ipairs(previous.quests) do if q.id==id then title=clean(q.title,200);break end end
        end
        if id and not title then title=clean(call(field(public(C_QuestLog),'GetTitleForQuestID'),id),200) end
        if id and title and title~='' and integer(now,0,253402300799) then
            table.insert(history.recent,1,{id=id,title=title,completedAt=now})
            while #history.recent>25 do table.remove(history.recent) end
        end
    end
    local completed=completedIds()
    history.completedIdsKnown=completed~=nil
    if completed then history.completedCount=#completed;history.completedIds=completed end
    character.history=history
    character.quests=optional(function()return quests(location.mapId)end);character.progress=optional(progress)
    character.readiness=optional(function()return readiness(guid,character.clientBuild)end)
    -- Collection may cross a clock second. Cached recipes keep their own date.
    now=math.max(now,clock() or now)
    if character.readiness and character.readiness.workshop then
        for _,collection in pairs(character.readiness.workshop) do now=math.max(now,collection.observedAt) end
    end
    character.updatedAt=now
    if type(BackstageForeverGatheringSnapshot)=='function' then
        character.gathering=optional(function()return BackstageForeverGatheringSnapshot(character)end)
        if character.gathering then
            array(character.gathering.records)
            for _,record in ipairs(character.gathering.records)do array(record.itemIds)end
        end
    end
    if type(BackstageForeverLootSourcesSnapshot)=='function' then
        local ok,sources=pcall(BackstageForeverLootSourcesSnapshot,guid)
        if ok and type(sources)=='table' and type(sources.items)=='table' and #sources.items>0 then
            array(sources.items)
            for _,item in ipairs(sources.items) do
                array(item.questIds);array(item.sources)
                for _,source in ipairs(item.sources) do if source.positions then array(source.positions) end end
            end
            character.lootSources=sources
        end
    end
    if type(BackstageForeverJournalSnapshot)=='function' then
        local ok,journal=pcall(BackstageForeverJournalSnapshot)
        if ok and type(journal)=='table' then array(journal.levels);array(journal.firsts);array(journal.zones);array(journal.givers or {})
            if type(journal.runs)=='table' then array(journal.runs);for _,run in ipairs(journal.runs) do if type(run)=='table' and type(run.loot)=='table' then array(run.loot) end end end
            character.journal=journal
        end
    end
    -- Vendor wares (1.27): an optional block of its own; older desktop apps ignore it.
    if type(BackstageForeverWaresSnapshot)=='function' then
        local ok,wares=pcall(BackstageForeverWaresSnapshot)
        if ok and type(wares)=='table' and type(wares.vendors)=='table' and #wares.vendors>0 then
            array(wares.vendors);for _,v in ipairs(wares.vendors) do array(v.items) end
            character.wares=wares
        end
    end
    -- Scout mode (1.26): an optional block of its own; older desktop apps ignore it.
    if type(BackstageForeverScoutSnapshot)=='function' then
        local ok,scout=pcall(BackstageForeverScoutSnapshot)
        if ok and type(scout)=='table' and type(scout.records)=='table' and #scout.records>0 then array(scout.records);character.scout=scout end
    end
    -- Guild events, sign-ups and what sharing members told you, and this character's lockouts:
    -- two optional blocks of their own; older desktop apps ignore them.
    if type(BackstageForeverEventsSnapshot)=='function' then
        local ok,guild,lists=pcall(BackstageForeverEventsSnapshot)
        if ok and type(guild)=='table' then
            for _,list in ipairs(type(lists)=='table' and lists or {}) do array(list) end
            character.guild=guild
        end
    end
    -- Backstage Live: the guild link, your own answers, your party and your board listing, so the
    -- desktop app learns them from the saved file while the live link is off. An optional block of
    -- its own; older desktop apps ignore it.
    if type(BackstageForeverLiveGuildSnapshot)=='function' then
        local ok,live,lists=pcall(BackstageForeverLiveGuildSnapshot)
        if ok and type(live)=='table' then
            for _,list in ipairs(type(lists)=='table' and lists or {}) do array(list) end
            character.live=live
        end
    end
    if type(BackstageForeverLockoutSnapshot)=='function' then
        local ok,lockouts=pcall(BackstageForeverLockoutSnapshot)
        if ok and type(lockouts)=='table' and type(lockouts.rows)=='table' then array(lockouts.rows);character.lockouts=lockouts
        elseif type(field(previous,'lockouts'))=='table' then character.lockouts=previous.lockouts end
    end
    -- Kept profiles: an optional block, present only when the player switched on sharing them with the desktop app.
    if type(BackstageForeverProfileSnapshot)=='function' then
        local ok,block=pcall(BackstageForeverProfileSnapshot)
        if ok and type(block)=='table' and type(block.profiles)=='table' then array(block.profiles);character.settingsProfiles=block end
    end
    if type(BackstageForeverLedgerSnapshot)=='function' then
        local ok,ledger=pcall(BackstageForeverLedgerSnapshot)
        if ok and type(ledger)=='table' then
            for _,key in ipairs({'bags','bank','mail'}) do if type(ledger[key])=='table' then array(ledger[key].items) end end
            if type(ledger.reputations)=='table' then array(ledger.reputations.factions) end
            array(ledger.cooldowns or {});array(ledger.prices or {});array(ledger.moneyLog or {})
            if type(ledger.training)=='table' then array(ledger.training.services or {}) end
            if type(ledger.riding)=='table' then array(ledger.riding.services or {}) end
            if type(ledger.mounts)=='table' then array(ledger.mounts.items or {}) end
            if type(ledger.vendor)=='table' then array(ledger.vendor) end
            for _,price in ipairs(ledger.prices or {}) do array(price.hist) end
            character.ledger=ledger
        end
    end
    -- Extras: spent talents, every known recipe id, the key ring and play sessions. One
    -- optional block older desktop apps ignore; each part is read on its own and left out when
    -- the game does not answer. A part that cannot be read now keeps what the last save had.
    do
        local extras={v=1};local any=false
        local before=field(previous,'extras')
        local function part(key,fn,mark)
            local value
            if type(fn)=='function' then local ok,result=pcall(fn);if ok and type(result)=='table' then value=result end end
            if value then value.at=value.at or now;pcall(mark,value)
            elseif type(field(before,key))=='table' then value=before[key] end
            if value then extras[key]=value;any=true end
        end
        part('talents',BackstageForeverTalentSnapshot,function(v) array(v.tabs);for _,tab in ipairs(v.tabs) do array(tab.t);for _,row in ipairs(tab.t) do array(row) end end end)
        part('recipes',function() return workshopCache and workshopCache.guid==guid and workshopCache.known or nil end,function() end)
        part('keyring',BackstageForeverKeyringSnapshot,function(v) array(v.ids) end)
        if type(BackstageForeverSessionsSnapshot)=='function' then
            local ok,sessions=pcall(BackstageForeverSessionsSnapshot)
            if ok and type(sessions)=='table' and #sessions>0 then
                array(sessions);for _,row in ipairs(sessions) do array(row) end
                extras.sessions=sessions;any=true
            end
        end
        if any then character.extras=extras end
    end
    -- Character sheet (0.36): base stats and saved gear sets.
    if type(BackstageForeverSheetStats)=='function' then
        local ok,stats=pcall(BackstageForeverSheetStats)
        if ok and type(stats)=='table' then character.stats=stats end
    end
    if type(BackstageForeverSheetSets)=='function' then
        local ok,sets=pcall(BackstageForeverSheetSets)
        if ok and type(sets)=='table' and type(sets.sets)=='table' then
            array(sets.sets)
            for _,set in ipairs(sets.sets) do array(set.items) end
            character.gearSets=sets
        end
    end
    -- Travel: learned flight points with their names, and where the Hearthstone goes.
    if type(BackstageForeverTravelSnapshot)=='function' then
        local ok,travel=pcall(BackstageForeverTravelSnapshot)
        if ok and type(travel)=='table' and type(travel.nodes)=='table' then array(travel.nodes);character.travel=travel end
    end
    if type(BackstageForeverMapUpdate)=='function' then pcall(BackstageForeverMapUpdate,character)end
    if type(BackstageForeverHUDUpdate)=="function" then pcall(BackstageForeverHUDUpdate,character,event=='QUEST_TURNED_IN' and integer(eventId,1,2147483647) or nil) end
    -- The quest list by distance and the dungeon run panel read the same capture; they change nothing in it.
    if type(BackstageForeverPanelsUpdate)=="function" then pcall(BackstageForeverPanelsUpdate,character) end
    -- The readiness check, guild sharing and the auction shopping list read the same capture too.
    if type(BackstageForeverCrewUpdate)=="function" then pcall(BackstageForeverCrewUpdate,character) end
    if type(BackstageForeverGuildUpdate)=="function" then pcall(BackstageForeverGuildUpdate,character) end
    if type(BackstageForeverShopUpdate)=="function" then pcall(BackstageForeverShopUpdate,character) end
    if type(BackstageForeverBagUpdate)=="function" then pcall(BackstageForeverBagUpdate,character) end
    local chars=array({character});for id,c in pairs(roster) do if id~=guid then chars[#chars+1]=c end end
    table.sort(chars,function(a,b) return a.updatedAt>b.updatedAt end)
    while #chars>100 do table.remove(chars) end
    local payload={schema=1,characters=chars,activeId=guid,observedAt=now}
    -- Only the initial pass can reuse the immutable inactive roster.
    local encoded,encodedNodes=encodePayload(payload,encodedCharCache)
    local encodedLength=#encoded
    local changed=false
    local function fits()return exportFits(encodedLength,encodedNodes) end
    local function discard(parent,key)
        if type(parent)~='table' or parent[key]==nil then return end
        -- Measure only the removed subtree, not the entire character twice.
        local detail,nodes=encode(parent[key]);parent[key]=nil;changed=true
        encodedLength=encodedLength-#quote(key)-1-#detail-(next(parent) and 1 or 0)
        encodedNodes=encodedNodes-nodes
    end
    if not fits() then
        -- Budget trimming must not mutate the last successfully prepared export.
        for i,c in ipairs(chars) do
            local detached=copy(c);chars[i]=detached
            for _,key in ipairs({'gathering','ledger','readiness','travel'}) do
                if type(c[key])=='table' then detached[key]=copy(c[key]) end
            end
            if type(c.quests)=='table' then
                detached.quests=array({})
                for j,q in ipairs(c.quests) do detached.quests[j]=type(q)=='table' and copy(q) or q end
            end
        end
    end
    -- Kept profiles and scout records are the newest optional blocks and the first to go; what is saved in game stays.
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i],'settingsProfiles')
    end
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i],'scout')
    end
    -- The Backstage Live block is small and the live link carries the same facts.
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i],'live')
    end
    -- Then guild events and lockouts: both are optional and the addon keeps its own copy.
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i],'guild');discard(chars[i],'lockouts')
    end
    -- Vendor wares go next: the vendor shows them again the next time its window opens.
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i],'wares')
    end
    -- Then the extras (talents, recipe ids, key ring, sessions): the game still knows them.
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i],'extras')
    end
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i].travel,'timings')
    end
    -- Personal history is the first optional export detail to shed. The private
    -- native store is detached; trimming never deletes retained observations.
    for i=#chars,1,-1 do
        if fits() then break end
        local gathering=chars[i].gathering
        if gathering and type(gathering.records)=='table' and #gathering.records>0 then
            local old,nodes=encode(gathering)
            gathering.records=array({});gathering.limited=gathering.totalRecords>0
            local small,smallNodes=encode(gathering)
            encodedLength=encodedLength-#old+#small;encodedNodes=encodedNodes-nodes+smallNodes;changed=true
        end
    end
    -- Ledger detail is optional too: auction price memory first, then the whole ledger.
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i].ledger,'prices')
    end
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i],'ledger')
    end
    -- Captured quest text and learned item sources are large: shed them, oldest first.
    for i=#chars,1,-1 do
        if fits() then break end
        if type(chars[i].quests)=='table' then for _,q in ipairs(chars[i].quests) do discard(q,'text') end end
        discard(chars[i],'lootSources')
        if not fits() then discard(chars[i],'journal') end
    end
    -- Workshop is optional: shed it across the roster before older quest/XP/history.
    for i=#chars,1,-1 do
        if fits() then break end
        discard(chars[i].readiness,'workshop')
    end
    -- Retain identities while shedding the oldest remaining optional detail first.
    for i=#chars,1,-1 do
        if fits() then break end
        for _,key in ipairs({'travel','gearSets','stats','quests','progress','history','readiness'}) do discard(chars[i],key) end
    end
    if changed then encoded,encodedNodes=encodePayload(payload) end
    if exportFits(#encoded,encodedNodes) then
        roster={}
        for _,c in ipairs(chars) do
            roster[c.id]=c
            if c.id==guid then
                if c.journal and c.journal.encounters then encounterPending=nil end
                local reps=c.ledger and c.ledger.reputations
                if reputationPending and reputationPending.guid==guid and reps and reps.seenAt>=reputationPending.snapshot.seenAt then reputationPending=nil end
            end
        end
        BackstageForeverExport=encoded;prepared=payload;return true
    end
end
-- /bf lockouts: the saved instances of your other characters, as each was last saved.
function BackstageForeverRosterLockouts()
    local out={}
    local guid=clean(call(UnitGUID,'player'),200)
    for id,c in pairs(roster) do
        local block=type(c)=='table' and id~=guid and c.lockouts
        if type(block)=='table' and type(block.rows)=='table' and type(c.name)=='string' and #out<20 then
            -- Consumers must not mutate rows behind the inactive character cache.
            local rows={}
            for i,row in ipairs(block.rows) do rows[i]=type(row)=='table' and copy(row) or row end
            out[#out+1]={name=c.name,at=block.at,rows=rows}
        end
    end
    table.sort(out,function(a,b) return a.name<b.name end)
    return out
end
function BackstageForeverCompassQuestContext()
    if call(InCombatLockdown)~=false then return nil end
    local owner=clean(call(UnitGUID,'player'),200)
    local build=clientBuild()
    local map=integer(call(field(public(C_Map),'GetBestMapForUnit'),'player'),1,2147483647)
    if owner and build then return {owner=owner,build=build,map=map} end
end

function BackstageForeverDetourCurrent(owner,build,quest,map,x,y)
    if call(InCombatLockdown)~=false or clean(call(UnitGUID,'player'),200)~=owner or clientBuild()~=build
        or call(field(public(C_Map),'GetBestMapForUnit'),'player')~=map then return false end
    local api=public(C_QuestLog)
    if not integer(call(field(api,'GetLogIndexForQuestID'),quest),1,1000)
        or call(field(api,'IsComplete'),quest)~=true then return false end
    local point=destination(api,{id=quest,complete=true},{currentMap=map,maps={},areas={}})
    return point and point.mapId==map and math.floor(point.x*10000+.5)/10000==x and math.floor(point.y*10000+.5)/10000==y
end
-- Explicit player command only. No map panels, movement, targeting or game input.
local function guideMessage(message)
    local chat=public(DEFAULT_CHAT_FRAME)
    call(field(chat,'AddMessage'),chat,'Backstage Forever: '..(BackstageForeverTr or tostring)(message))
end
function BackstageForeverGuide(message)
    local help='Use /bf guide QuestID t/o/r MapID X Y Build (coordinates 0 to 1).'
    if type(message)~='string' or #message>150 then guideMessage(help);return end
    local parts={};for part in message:gmatch('%S+') do parts[#parts+1]=part end
    if #parts~=7 or parts[1]~='guide' or not parts[2]:match('^%d+$') or not parts[4]:match('^%d+$') or not parts[5]:match('^%d*%.?%d+$') or not parts[6]:match('^%d*%.?%d+$') or not parts[7]:match('^%d+%.%d+%.%d+%.%d+$') then guideMessage(help);return end
    local quest=integer(tonumber(parts[2]),1,2147483647);local map=integer(tonumber(parts[4]),1,2147483647)
    local phase=parts[3];local x,y=tonumber(parts[5]),tonumber(parts[6])
    if not quest or not map or (phase~='t' and phase~='o' and phase~='r') or not x or not y or x<0 or x>1 or y<0 or y>1 then guideMessage(help);return end
    if call(InCombatLockdown)~=false then guideMessage('Waypoint unavailable in combat or restricted state.');return end
    -- A command made from data checked on another build of the same patch is accepted (BackstageForeverBuildUsable).
    local sameBuild=clientBuild()==parts[7]
    if not sameBuild and type(BackstageForeverBuildUsable)=='function' then sameBuild=call(BackstageForeverBuildUsable,parts[7],clientBuild())==true end
    if not sameBuild then guideMessage('Waypoint build mismatch; use a current Compass step or a command from a matching saved build.');return end
    if phase~='r' then
        local api=public(C_QuestLog)
        local logIndex=integer(call(field(api,'GetLogIndexForQuestID'),quest),1,1000)
        local complete=call(field(api,'IsComplete'),quest)
        if not logIndex or type(complete)~='boolean' or (phase=='t')~=complete then guideMessage('Quest state changed; use a current Compass step or a newly saved desktop command.');return end
    end
    local mapApi=public(C_Map);local info=call(field(mapApi,'GetMapInfo'),map)
    local name=clean(field(info,'name'),100) or ('Map #'..map)
    local coordinates=name..string.format(' %.2f, %.2f',x*100,y*100)
    local description=(phase=='r' and 'Reference marker (check availability): ' or 'Quest waypoint: ')..coordinates
    local other=call(BackstageForeverOtherWaypoint,map,x,y,name,true)
    if other~=nil then
        guideMessage((other and 'TomTom · ' or 'Other arrow selected. Use the coordinates. ')..description)
        return
    end
    local allowed=call(field(mapApi,'CanSetUserWaypointOnMap'),map)
    if allowed~=true or type(field(mapApi,'SetUserWaypoint'))~='function' then guideMessage('Waypoint API unavailable; coordinates: '..coordinates);return end
    local point=call(field(public(UiMapPoint),'CreateFromCoordinates'),map,x,y)
    if not point then guideMessage('Waypoint API unavailable; coordinates: '..coordinates);return end
    local setter=field(mapApi,'SetUserWaypoint')
    local ok=pcall(setter,point)
    if ok then
        call(BackstageForeverRememberNativeWaypoint,point)
        guideMessage(description)
    else guideMessage('Waypoint restricted; coordinates: '..coordinates) end
end
if type(CreateFrame)=='function' then
    local frame=CreateFrame('Frame')
    local loggedIn,generation,pending=false,0,nil
    local immediate={PLAYER_LOGIN=true,PLAYER_ENTERING_WORLD=true,PLAYER_LEVEL_UP=true,QUEST_TURNED_IN=true,PLAYER_REGEN_ENABLED=true}
    local workshopDirty={SKILL_LINES_CHANGED=true,NEW_RECIPE_LEARNED=true,TRADE_SKILL_LIST_UPDATE=true,TRADE_SKILL_DETAILS_UPDATE=true,TRADE_SKILL_DATA_SOURCE_CHANGED=true,TRADE_SKILL_DATA_SOURCE_CHANGING=true,TRADE_SKILL_SHOW=true,TRADE_SKILL_CLOSE=true}
    local function refresh(event,eventId)
        if not loggedIn then return end
        captureIssue=false
        local ok,captured=pcall(capture,event,eventId)
        if (not ok or not captured) and type(BackstageForeverMapUpdate)=='function' then pcall(BackstageForeverMapUpdate,nil)end
        if type(BackstageForeverHUDCaptureStatus)=='function' then
            pcall(BackstageForeverHUDCaptureStatus,(not ok or not captured) and 'unavailable' or captureIssue and 'partial' or 'ready')
        end
    end
    local function queue(event,eventId,delay)
        if not loggedIn then return end
        local after=field(public(C_Timer),'After')
        if type(after)~='function' then refresh(event,eventId);return end
        if pending then return end
        local token={generation=generation};pending=token
        local ok=pcall(after,delay or .25,function()
            if not loggedIn or token.generation~=generation or pending~=token then return end
            pending=nil;refresh('COALESCED')
        end)
        if not ok then
            pending=nil;refresh(event,eventId)
        end
    end
    -- Focused signal: no character injection, disk write or recursive capture.
    BackstageForeverRequestCapture=function()queue('GATHERING')end
    BackstageForeverRequestEncounterCapture=function(rows,at)
        if not loggedIn then return end
        encounterPending={rows=rows,at=at}
        queue('ENCOUNTER_END')
    end
    BackstageForeverRequestReputationCapture=function(snapshot)
        if not loggedIn then return end
        local guid=clean(call(UnitGUID,'player'),200)
        if guid and snapshot and integer(snapshot.seenAt,1,253402300799) then
            array(snapshot.factions)
            reputationPending={guid=guid,snapshot=snapshot}
        end
        queue('UPDATE_FACTION')
    end
    for _,event in ipairs({'PLAYER_LOGIN','PLAYER_ENTERING_WORLD','PLAYER_LEVEL_UP','ZONE_CHANGED','ZONE_CHANGED_INDOORS','ZONE_CHANGED_NEW_AREA','PLAYER_REGEN_ENABLED','PLAYER_LOGOUT','QUEST_LOG_UPDATE','QUEST_ACCEPTED','QUEST_TURNED_IN','UNIT_QUEST_LOG_CHANGED','PLAYER_XP_UPDATE','UPDATE_EXHAUSTION','PLAYER_EQUIPMENT_CHANGED','BAG_UPDATE_DELAYED','GET_ITEM_INFO_RECEIVED','PLAYER_STOPPED_MOVING'}) do pcall(frame.RegisterEvent,frame,event) end
    for event in pairs(workshopDirty) do pcall(frame.RegisterEvent,frame,event) end
    if type(BackstageForeverPerfFrame)=='function' then pcall(BackstageForeverPerfFrame,'Capture',frame) end
    frame:SetScript('OnEvent',function(_,event,eventId)
        -- Logout APIs may already be torn down; only flush already recorded evidence.
        if event=='PLAYER_LOGOUT' or event=='PLAYER_LOGIN' then
            generation=generation+1;pending=nil;loggedIn=false
            if event=='PLAYER_LOGOUT' then flushEvidence() end
            prepared,encounterPending,reputationPending=nil,nil,nil
            workshopCache=nil
            if type(BackstageForeverHUDSession)=='function' then pcall(BackstageForeverHUDSession,event) end
            if type(BackstageForeverGatheringSession)=='function' then pcall(BackstageForeverGatheringSession,event)end
        end
        if event=='PLAYER_LOGOUT' then return end
        if event=='PLAYER_LOGIN' then
            local saved=decode(BackstageForeverExport)
            if type(saved)=='table' and saved.schema==1 and type(saved.characters)=='table' then
                for i,c in ipairs(saved.characters) do
                    if i<=100 and type(c)=='table' and clean(c.id,200) and type(c.updatedAt)=='number' then roster[c.id]=c end
                end
            end
            loggedIn=true
        end
        -- Startup events must not replace the saved roster before it is restored.
        if not loggedIn then return end
        if workshopDirty[event] then workshopCache=nil end
        if (event=='QUEST_LOG_UPDATE' or event=='QUEST_ACCEPTED' or (event=='UNIT_QUEST_LOG_CHANGED' and public(eventId)=='player'))
            and type(BackstageForeverHUDQuestChanged)=='function' then pcall(BackstageForeverHUDQuestChanged) end
        if (event=='ZONE_CHANGED' or event=='ZONE_CHANGED_INDOORS' or event=='ZONE_CHANGED_NEW_AREA')
            and type(BackstageForeverHUDMapChanged)=='function' and call(BackstageForeverHUDNeedsDetourMap)==true then
            pcall(BackstageForeverHUDMapChanged,call(field(public(C_Map),'GetBestMapForUnit'),'player'))
        end
        if immediate[event] then pending=nil;refresh(event,public(eventId));return end
        queue(event,public(eventId),event=='PLAYER_STOPPED_MOVING' and 2 or .25)
    end)
end
