"use strict";
const test=require('node:test'),assert=require('node:assert/strict');
const {CompanionContext}=require('../src/core/companion-context.cjs');
const {CompanionRequest}=require('../src/core/companion-request.cjs');
const {MemoryService}=require('../src/core/memory.cjs');
const providers=require('../src/core/providers.cjs');
let CompanionService;try{({CompanionService}=require('../src/core/companion-service.cjs'));}catch(e){if(e.code!=='MODULE_NOT_FOUND')throw e;}
const mid='12345678-1234-4234-8234-123456789abc';
function fixture(id='ollama',authMode='api'){
 const state={activeProfileId:'Alpha',profiles:[{id:'Alpha',name:'Alpha',notes:'PRIVATE_NOTE_CANARY',goals:[{text:'PRIVATE_GOAL_CANARY'}],source:{kind:'wow-addon',id:'opaque'}}],provider:{id,model:'fixture',endpoint:'http://localhost:11434',authMode},memories:[{profileId:'Alpha',exchanges:[{id:mid,question:'SAVED_QUESTION',answer:'SAVED_CANARY'}]}]};
 const store={state,getKey:()=> 'SECRET_CANARY'},context=new CompanionContext(()=>state),requests=new CompanionRequest(context),memory=new MemoryService({store,context}),seen=[],resets=[];
 let transport=async i=>{seen.push(i);return 'Unverified suggestion';};
 const ai={...providers,ask:i=>transport(i)},chatgpt={ask:i=>transport(i)},claude={ask:i=>transport(i)};
 const service=new CompanionService({store,context,requests,memory,ai,chatgpt,claude,knowledge:{index:()=>undefined},onReset:r=>resets.push(r)});
 const ask=(prompt='Where should I level?',extra={})=>service.ask({provider:id,prompt,profileId:state.activeProfileId,shareProfile:true,memoryIds:[],...extra});
 return {state,store,context,requests,memory,service,seen,resets,ask,transport(fn){transport=fn;}};
}
test('shared service interface exists',()=>assert.equal(typeof CompanionService,'function'));

test('personalized next steps stay offline and out of later provider history',async()=>{
 const f=fixture();
 f.service.advise=()=>({status:'ok',character:{name:'Alpha',level:16},log:{live:false},nextAction:{
   kind:'objective',title:'LOCAL_PIN_CANARY',detail:'LOCAL_LOOP_CANARY',reason:'You pinned this quest.'
 }});
 await f.ask('Help me understand hunter pet choices');
 const next=await f.ask('What should I do next?');
 assert.match(next.text,/LOCAL_PIN_CANARY.*LOCAL_LOOP_CANARY/s);
 assert.equal(f.seen.length,1);
 assert.equal(f.memory.draft('Alpha'),null);
 assert.equal(f.service.session.status().turns,1);
 await f.ask('Help me compare hunter pet roles');
 assert.match(f.seen[1].prompt,/hunter pet choices/i);
 assert.doesNotMatch(f.seen[1].prompt,/LOCAL_PIN_CANARY|LOCAL_LOOP_CANARY|You pinned this quest/);
});

test('detour questions stay local with a model configured and honor disabled character sharing',async()=>{
 const f=fixture();
 let reads=0;
 f.service.advise=()=>{
   reads++;
   return {detour:{status:'opportunity',why:'Two nearby goals from the live plan.'}};
 };
 assert.match((await f.ask('Is it worth a detour?')).text,/Two nearby goals/);
 assert.match((await f.ask('Any detours?', {shareProfile:false})).text,/Use my active character/);
 assert.equal(reads,1);
 assert.equal(f.seen.length,0);
 assert.equal(f.memory.draft('Alpha'),null);
});

test('a short solo finish uses live evidence locally and leaves the plan alone',async()=>{
 const f=fixture();
 f.service.advise=()=>({status:'ok',character:{name:'Alpha',level:16,live:true,position:{mapId:1454,x:.5,y:.5}},
   log:{live:true},nextAction:{key:'quest:10',title:'Original pinned quest'},
   recommendations:[{key:'hand-in:11',title:'Hand in Nearby Quest',kind:'turnin',source:'live',evidence:'verified-turn-in',
     where:{mapId:1454,mapName:'Orgrimmar',x:.51,y:.5}}]});
 const q='Help me do one worthwhile thing before I log off';
 const result=await f.ask(q);
 assert.match(result.text,/Hand in Nearby Quest.*Orgrimmar/s);
 assert.match(result.text,/keep your.*plan/i);
 assert.match((await f.ask(q,{shareProfile:false})).text,/Use my active character/);
 assert.equal(f.seen.length,0);
 await f.ask('How do I redeem this recipe before I log off?');
 assert.equal(f.seen.length,1);
});

test('the current target answer stays offline and pauses when the game withholds it',async()=>{
 const f=fixture();
 const {identityHash, rememberLiveKey}=require('../src/core/live-bridge.cjs');
 const guid='Player-4373-00000088';
 rememberLiveKey(f.state.profiles[0].source.id,guid);
 const live={characterHash:identityHash(guid),target:{npcId:774}};
 f.service.live={status:()=>({enabled:true,signal:'live',frame:live})};
 assert.match((await f.ask('What am I looking at?')).text,/NPC #774.*identity is not verified/);
 live.combat=true;
 assert.match((await f.ask('What is my target?')).text,/wait until combat ends/i);
 assert.match((await f.ask('What am I looking at?',{shareProfile:false})).text,/Use my active character/);
 assert.equal(f.seen.length,0);
});

test('player questions use the selected live quest and walking origin without sending character data',async()=>{
 const f=fixture(),p=f.state.profiles[0];
 const {KnowledgeIndex}=require('../src/core/knowledge.cjs');
 const index=new KnowledgeIndex(require('../data/forever/pack.json'));
 const {identityHash,rememberLiveKey}=require('../src/core/live-bridge.cjs');
 const {TravelCompanion}=require('../src/core/travel-companion.cjs');
 const guid='Player-4373-00000057';
 Object.assign(p,{clientBuild:index.pack.build,location:{mapId:1454,zone:'Orgrimmar',x:.5,y:.5},quests:[{id:96294,title:'A Darker Truth',complete:false,objectives:[]}]});
 p.source={kind:'wow-addon',id:'companion-live-fixture',updatedAt:'2026-11-28T12:00:00.000Z'};
 rememberLiveKey(p.source.id,guid);
 f.service.knowledge={index:()=>index,bundled:index};
 f.service.travel=new TravelCompanion({store:f.store,context:f.context,reference:require('../data/forever-travel/pack.json')});
 const frame={characterHash:identityHash(guid),position:{mapId:1412,x:.36,y:.18},quest:{id:96294},questLog:[{id:96294,complete:true}],turnedIn:[]};
 let active=frame;
 f.service.live={status:()=>({enabled:true,signal:active?'live':'stale',frame:active})};
 f.transport(()=>assert.fail('verified questions should stay local'));
 let answer=await f.ask('How do I get to Stonetalon from here on foot?');
 assert.equal(answer.travel.origin.id,'mulgore');
 assert.equal(answer.characterContext.kind,'live');
 answer=await f.ask('Where is Muln Earthfury near me?');
 assert.equal(answer.npc.status,'found');
 assert.match(answer.text,/Area checked: Mulgore · live character location/);
 assert.equal(answer.characterContext.kind,'live');
 answer=await f.ask('Where do I turn this quest in?');
 assert.match(answer.text,/Live quest log.*Ready to turn in.*Muln Earthfury/s);
 assert.doesNotMatch(answer.text,/How to do it:/);
 assert.equal(answer.characterContext.kind,'live');
 active={...frame,questLogHash:((96294 % 251)+2)%256};
 answer=await f.ask('Is my tracked quest complete?');
 assert.match(answer.text,/Last saved quest log.*In progress/s);
 assert.doesNotMatch(answer.text,/Ready to turn in/);
 active={...frame,quest:{id:222222},questLog:[{id:222222,complete:true}]};
 answer=await f.ask('Where do I turn this quest in?');
 assert.match(answer.text,/Live quest log.*Ready to turn in.*turn-in NPC is missing/s);
 assert.equal(answer.characterContext.kind,'live');
 active={...frame,questLog:[],turnedIn:[96294]};
 answer=await f.ask('Can I turn in A Darker Truth yet?');
 assert.match(answer.text,/turned in/i);
 assert.doesNotMatch(answer.text,/Pick it up|How to do it:/i);
 active={...frame,characterHash:0};
 answer=await f.ask('Can I turn in A Darker Truth yet?');
 assert.match(answer.text,/Last saved quest log/);
 assert.doesNotMatch(answer.text,/Ready to turn in|already turned in/i);
 assert.equal(answer.characterContext.kind,'saved');
 answer=await f.ask('Where is Muln Earthfury near me?');
 assert.match(answer.text,/Area checked: Orgrimmar · last saved character location/);
 assert.equal(answer.characterContext.kind,'saved');
 p.history={completedIdsKnown:true,completedIds:[96294]};
 active={...frame,questLog:[],turnedIn:[]};
 answer=await f.ask('Did I already turn A Darker Truth in?');
 assert.match(answer.text,/Last saved.*Already turned in/);
 assert.equal(answer.characterContext.kind,'saved');
 active=frame;
 answer=await f.ask('Where do I turn this quest in?',{shareProfile:false});
 assert.match(answer.text,/quest name|quest title/i);
 assert.doesNotMatch(answer.text,/Muln|Mulgore|96294/);
 assert.equal(answer.characterContext.kind,'none');
});

test('public Forever lore questions get dated Blizzard sources without inference',async()=>{
 const f=fixture();
 f.transport(()=>assert.fail('reviewed lore went to a provider'));
 for(const [question,expected] of [
  ['Who are the Skyborne?',/Zephras Isle.*Windshaper.*Horde.*High Order.*Alliance/s],
  ['Who are the Windshapers?',/Windshaper.*Horde/s],
  ['What classes can Skyborne play?',/Both factions.*Druid.*Hunter.*Rogue.*Warrior.*Horde.*Shaman.*Alliance.*Mage/s],
  ['Can a Windshaper be a Mage in WoW Forever?',/Mage.*High Order.*Alliance.*Windshaper.*Shaman/s],
  ["What's the story behind Shen'dralas?",/centaur.*Dire Maul|Dire Maul.*centaur/s],
  ['What is the story of the Riverglades?',/waterways.*trade roads/s],
  ['Tell me about Mount Hyjal',/Archimonde.*Darkwhisper Gorge/s],
  ['Who are the Forsaken?',/Sylvanas.*Lich King.*Undercity/s],
  ['Who is Varimathras and why is he in the Undercity?',/dreadlord.*Sylvanas/s],
 ]){
  const r=await f.ask(question,{shareProfile:false});
  assert.equal(r.topic,'lore',question);
  assert.match(r.text,expected);
  assert.match(r.text,/Blizzard Entertainment/);
 }
});

test('named Forever forge and quest hotfix questions stay offline and cite Blizzard', async () => {
  const f = fixture();
  f.transport(() => assert.fail('reviewed Forever guidance went to a provider'));
  for (const [question, expected] of [
    ['Where is Toron Rockhoof’s forge?', /Summit of Eternity.*blacksmithing.*smelting/s],
    ['Where is Toron Rockhoof?', /current position is unverified.*forge and anvil in Summit of Eternity/s],
    ['What changed in Dunston Checks Out?', /Riverglades.*runs near the end/s],
  ]) {
    const reply = await f.ask(question, { shareProfile: false });
    assert.equal(reply.topic, 'forever-field-note');
    assert.match(reply.text, expected);
    assert.match(reply.text, /news\.blizzard\.com/);
  }
});

test('quest pickup uses pinned Forever observations for both factions with or without a model', async () => {
 const f = fixture();
 const { KnowledgeIndex } = require('../src/core/knowledge.cjs');
 const index = new KnowledgeIndex(require('../data/forever/pack.json'));
 f.service.knowledge = { index: () => index, bundled: index };
 f.transport(() => assert.fail('quest pickup went to a provider'));
 for (const model of ['fixture', '']) {
  f.state.provider.model = model;
  const horde = await f.ask('Where do I pick up Plainstrider Menace?', {shareProfile:false});
  assert.equal(horde.topic, 'quest-start');
  assert.match(horde.text, /Sergra Darkthorn.*Crossroads.*52\.2, 31\.0/);
  assert.match(horde.text, /Efficient Games.*Forever.*builds.*2026-11-28/s);
  const alliance = await f.ask('Where do I start quest #12?', {shareProfile:false});
  assert.match(alliance.text, /Gryan Stoutmantle.*Sentinel Hill/);
  assert.match(alliance.text, /github\.com\/JIVESCORP\/eg-link-output-wowf\/tree\/62b0bbc6/);
 }
});

test('quest pickup keeps duplicate, missing, incompatible, and conflicting quest evidence explicit', async () => {
 const f = fixture(), player = f.state.profiles[0];
 const { KnowledgeIndex } = require('../src/core/knowledge.cjs');
 const index = new KnowledgeIndex(require('../data/forever/pack.json'));
 f.service.knowledge = { index: () => index, bundled: index };
 f.transport(() => assert.fail('unresolved quest pickup went to a provider'));
 let reply = await f.ask('Who gives The People’s Militia?', {shareProfile:false});
 assert.equal(reply.topic, 'quest-choices');
 assert.match(reply.text, /#12\b.*#13\b/s);
 assert.doesNotMatch(reply.text, /Gryan Stoutmantle/);
 reply = await f.ask('Where do I pick up quest #854?', {shareProfile:false});
 assert.match(reply.text, /recorded giver.*unknown/i);
 assert.doesNotMatch(reply.text, /Thork/);
 reply = await f.ask('Where do I pick up quest #222222?', {shareProfile:false});
 assert.match(reply.text, /no.*quest.*222222/i);
 Object.assign(player, { faction: 'Alliance', clientBuild: index.pack.build });
 reply = await f.ask('Where do I pick up Plainstrider Menace?');
 assert.match(reply.text, /Horde.*Alliance/s);
 assert.doesNotMatch(reply.text, /Sergra Darkthorn/);
 player.clientBuild = '1.60.1.9999999';
 reply = await f.ask('Where do I start quest #12?');
 assert.match(reply.text, /Gryan Stoutmantle.*Sentinel Hill/);
 assert.match(reply.text, /unsampled build of the same patch/);
 player.clientBuild = '2.0.0.80000';
 reply = await f.ask('Where do I start quest #12?');
 assert.match(reply.text, /don't have.*2\.0\.0\.80000/s);
 assert.doesNotMatch(reply.text, /Gryan Stoutmantle/);
 Object.assign(player, { clientBuild: index.pack.build, quests: [{id:12,title:'A Different Quest',objectives:[]}] });
 reply = await f.ask('Who gives quest #12?');
 assert.match(reply.text, /title.*differs/i);
 assert.doesNotMatch(reply.text, /Gryan Stoutmantle/);
});

test('class mount riding recovery uses official Forever quest and faction cases', async () => {
 const f = fixture();
 f.transport(() => assert.fail('official riding guidance went to a provider'));
 for (const [question, expected, excluded] of [
  ['I finished Dreadsteed of Xoroth and still need Journeyman Riding. What do I do?', /Dreadsteed of Xoroth.*Horde Warlocks.*Zevrost.*Orgrimmar.*Alliance Warlocks.*Ursula Deline.*Stormwind/s, /Danitha Morr/],
  ['Does Judgment and Redemption give Journeyman Riding?', /Judgment and Redemption.*Human and Dwarf.*Lord Grayson Shadowbreaker.*Stormwind Cathedral/s, /Ursula Deline|Danitha Morr/],
  ['Does Justice and Retribution give Journeyman Riding?', /Justice and Retribution.*Forsaken.*Danitha Morr.*Bandarion Keep/s, /Ursula Deline|Grayson Shadowbreaker/],
 ]) {
  const reply = await f.ask(question, {shareProfile:false});
  assert.equal(reply.topic, 'forever-field-note');
  assert.match(reply.text, expected);
  assert.doesNotMatch(reply.text, excluded);
  assert.match(reply.text, /November 25, 2026.*news\.blizzard\.com/s);
 }
});

test('asking for the hand-in for Exploring the Horde identifies Thrall from the Forever quest record', () => {
  const { questAnswer } = require('../src/core/quick-answers.cjs');
  const pack = require('../data/forever/pack.json');
  const record = pack.quests[93739];
  const receiver = pack.npcs[`npc:${record.turnIns[0].id}`];
  const tools = { lookup(name, input) {
    if (name === 'search_quests') return { quests: input.query === 'exploring the horde' ? [{ id: 93739, title: record.title }] : [] };
    return { status: 'found', title: record.title, turnIns: [{ id: receiver.id, name: receiver.name, locations: [{ place: 'Orgrimmar', x: '32.1', y: '37.9' }] }] };
  } };
  const answer = questAnswer('Where is the hand-in for Exploring the Horde in WoW Forever?', { tools });
  assert.equal(answer?.questId, 93739);
  assert.match(answer.text, /Thrall.*Orgrimmar.*32\.1, 37\.9/);
  assert.match(answer.text, /Cairne.*objective/);
});

test('lore matching leaves travel, location and leveling questions to their own paths',()=>{
 const {loreAnswer}=require('../src/core/forever-lore.cjs');
 for(const question of [
  'What is the fastest way from Orgrimmar to Zephras Isle?',
  'What is the location of the Skyborne riding trainer?',
  'What is the recommended level for the Riverglades?',
  'Tell me about where to get reputation in the Riverglades',
  'What is the best Skyborne class for PvP?',
  'What is the best class for leveling a Skyborne?',
 ])assert.equal(loreAnswer(question),null,question);
});

test('explicit dungeon preparation answers offline with no character, model, or credentials',async()=>{
 const f=fixture();f.state.activeProfileId=null;f.state.profiles=[];f.state.provider.model='';
 f.store.getKey=()=>assert.fail('offline answer read a credential');
 const r=await f.ask('Dungeon prep for #dm?',{shareProfile:false});
 assert.equal(r.kind,'quick');assert.equal(r.topic,'dungeon-prep');
 assert.match(r.text,/The Deadmines.*#dm/);assert.match(r.text,/No verified Forever preparation details/);
 assert.doesNotMatch(r.text,/Westfall|42\.0|Classic-era baseline|Repair gear/);
 assert.match(r.text,/Use my active character/);assert.equal(f.seen.length,0);
});

test('official Forever dungeon briefings answer offline using the reviewed preview and exact titles',async(t)=>{
 const f=fixture();f.state.activeProfileId=null;f.state.profiles=[];f.state.provider.model='';
 f.store.getKey=()=>assert.fail('official briefing read credentials');
 f.service.dungeonEvidence={encounters:()=>assert.fail('official briefing read encounter observations')};
 const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('official briefing accessed the network'));
 for(const [prompt,expected] of [
  ['Where is the Hall of Thanes?',/13–18.*Below Ironforge.*Horde groups must cross Alliance territory/s],
  ['Dungeon prep for Ruins of Lordaeron',/15–20.*Undercity.*Alliance groups must cross Horde territory/s],
  ['Where is the Excavation Site dungeon?',/24–29.*Thelgen Rock and Dun Algaz/s],
  ['What is the attunement for the City of Dalaran?',/28–33.*Alterac Mountains.*An Alarming Request.*Emissary Jacques.*Southshore.*Key to the City.*Prison Break-In.*Magus Wordeen Voidglare.*Tarren Mill/s],
  ['How do I get to the Drowned City in WoW Forever?',/35–40.*Stranglethorn Vale.*west of Grom’gol.*underwater/s],
  ["What level is Krol'dok Stronghold?",/40–45.*Riverglades/s],
  ['What is the story behind Alcaz Prison?',/48–53.*Dustwallow Marsh.*Defias Brotherhood.*naga/s],
  ['Can I run Blackmaw Hold at level 50?',/55–60.*Azshara.*eligibility/s],
  ['Tell me about Shaper’s Terrace',/58–60.*Un’Goro Crater.*Power crystals/s],
 ]){
  const r=await f.ask(prompt,{shareProfile:false});
  assert.equal(r.kind,'quick',prompt);assert.equal(r.topic,'official-dungeon',prompt);
  assert.match(r.text,expected,prompt);
  assert.match(r.text,/Blizzard Entertainment.*reviewed 2026-12-01.*\nhttps:\/\/news\.blizzard\.com\/en-us\/article\/24301455\//i);
  assert.doesNotMatch(r.text,/build \d|map #\d|encounter #\d|ready to enter|minimum level/i);
 }
 assert.equal(fetch.mock.callCount(),0);assert.equal(f.seen.length,0);
 assert.equal(f.service.session.status().turns,0);
});

test('official Forever raid answers use the upcoming release and verified entrance descriptions',async()=>{
 const f=fixture();f.state.provider.model='';
 for(const [prompt,pattern] of [
  ['Where is the entrance to Barrow Deeps?',/10 players.*Mount Hyjal.*Winterspring.*Blackmaw Hold/s],
  ['Tell me about Hyjal Summit',/20 players.*Nordrassil/s],
  ['What is the attunement for Onyxia’s Lair?',/40 players.*Dustwallow Marsh.*Drakefire Amulet.*bags/s],
 ]){
  const r=await f.ask(prompt,{shareProfile:false});
  assert.equal(r.topic,'official-dungeon');assert.match(r.text,pattern);assert.match(r.text,/December 9, 2026.*\/24320506\//s);
  assert.doesNotMatch(r.text,/map #|coordinates? \d|ready to enter/i);
 }
 assert.equal(f.seen.length,0);
});

test('official briefing only answers the named instance and keeps evidence out of Memory and providers',async()=>{
 const f=fixture();
 const preview=await f.ask('How do I unlock City of Dalaran?');
 assert.equal(preview.topic,'official-dungeon');assert.match(preview.text,/Attunement is required/);
 const attunement=await f.ask('How do I get attuned to City of Dalaran?');
 assert.equal(attunement.topic,'official-dungeon');assert.match(attunement.text,/Attunement is required/);
 assert.equal(f.memory.draft('Alpha'),null);assert.equal(f.service.session.status().turns,0);
 const wrongEdition=await f.ask('Where is the Hall of Thanes in Retail?');
 assert.equal(wrongEdition.topic,'official-dungeon');assert.match(wrongEdition.text,/only covers World of Warcraft: Forever/);
 assert.doesNotMatch(wrongEdition.text,/Ironforge|Blizzard Entertainment/);
 const roster=await f.ask('What bosses are in the City of Dalaran?');
 assert.equal(roster.topic,'official-dungeon');assert.match(roster.text,/boss roster.*unverified/i);
 assert.equal(f.seen.length,0);
 for(const prompt of ['Where is the Excavation Site?', 'Where is Dalaran?', 'Where is Krol’dok Stronghold Annex?', 'Where is the bank in Hall of Thanes?', 'Where is Hall of Thanes and Alcaz Prison?', 'Where is Hall of Thanes from Ironforge by tram?', 'Where do I turn in An Alarming Request for City of Dalaran?']){
  const r=await f.ask(prompt);
  assert.notEqual(r.topic,'official-dungeon',prompt);
  assert.doesNotMatch(r.text,/Blizzard Entertainment.*Dungeon preview/i,prompt);
 }
 await f.ask('Tell me some lore about the Titans.');
 assert.doesNotMatch(f.seen.at(-1).prompt,/How do I unlock City of Dalaran|Attunement is required|reviewed 2026-12-01/);
});

test('dungeon prep never guesses a partial name or turns a clarification into a provider request',async()=>{
 const f=fixture();
 for(const prompt of ['Dungeon preparation','Dungeon prep for DM?','Dungeon prep for #dm-extra?','Dungeon prep for Blackrock Spire?']){
  const r=await f.ask(prompt);
  assert.equal(r.topic,'dungeon-prep');assert.match(r.text,/Which instance/);assert.doesNotMatch(r.text,/approximate entrance/);
 }
 const raid=await f.ask('How should I prepare for Onyxia’s Lair?');
 assert.equal(raid.topic,'official-dungeon');assert.match(raid.text,/Onyxia’s Lair.*Drakefire Amulet/s);
 assert.equal(f.seen.length,0);
});

test('only Forever encounters from the same patch can supplement local preparation',async()=>{
 const f=fixture(),at='2026-11-10T00:00:00.000Z',reads=[];
 const pack=require('../src/core/boss-loot-data.cjs').loadBossLootPack();
 const alpha=f.state.profiles[0];
 Object.assign(alpha,{clientBuild:pack.builds[0],quests:[{id:900001,title:'Scarlet Monastery Alpha quest',complete:false,objectives:[]},{id:900003,title:'Herod',complete:false,objectives:[]},{id:900004,title:'Scarlet Monasteryyard',complete:false,objectives:[]}],journal:{encounters:[{name:'Personal defeat canary',encounterId:444,instanceMap:189,instanceType:'party',difficultyId:1,at:Date.parse('2026-11-09')/1000}]}});alpha.source.updatedAt=at;
 f.state.profiles.push({...alpha,id:'Beta',name:'Beta',clientBuild:'1.60.2.99999',quests:[{id:900002,title:'The Deadmines Beta quest',complete:false,objectives:[]}]});
 f.service.dungeonEvidence={lootPack:()=>pack,wishes:id=>{reads.push(id);return [5202];}};
 const prompt='Dungeon prep for #sm?';
 const local=await f.ask(prompt);
 assert.match(local.text,/Interrogator Vishas \(encounter #444\)/);
 assert.match(local.text,/1\.60\.1\.70888.*2026-11-10.*2026-11-11/);
 assert.match(local.text,/From your saved quest log.*2026-11-10/);
 assert.match(local.text,/Scarlet Monastery Alpha quest \(quest #900001\)/);
 assert.doesNotMatch(local.text,/900003|900004|Personal defeat canary|5202|Beta|PRIVATE_|opaque|Tirisfal|85\.0|Roogug/);assert.equal(f.seen.length,0);
 assert.equal(f.memory.draft('Alpha'),null);
 await f.ask('Tell me some lore about the Titans.');
 assert.doesNotMatch(f.seen[0].prompt,/Dungeon prep|Interrogator Vishas|900001/);
 assert.doesNotMatch(JSON.stringify(f.seen[0].context),/Interrogator Vishas|historical boss-loot listings/);
 assert.doesNotMatch((await f.ask(prompt,{shareProfile:false})).text,/Alpha|900001|5202|Interrogator Vishas/);
 await assert.rejects(f.ask(prompt,{profileId:'Beta'}),/Choose the current character/);
 f.state.activeProfileId='Beta';
 const mixed=await f.ask(prompt);
 assert.match(mixed.text,/No verified Forever encounter observations match this instance and saved build/);
 assert.doesNotMatch(mixed.text,/900001|900002|5202|Alpha|Interrogator Vishas/);assert.deepEqual(reads,[]);
 f.state.profiles[1].source={kind:'wow-addon',id:'future',updatedAt:'2999-01-01T00:00:00.000Z'};
 assert.match((await f.ask(prompt)).text,/No dated addon save/);
 assert.equal(f.seen.length,1);
});
test('a same-build pack with an unreviewed source URL is not Forever encounter evidence',async()=>{
 const f=fixture(), pack=require('../src/core/dungeon-atlas.cjs').loadEncounters();
 Object.assign(f.state.profiles[0],{clientBuild:pack.build});
 f.state.profiles[0].source.updatedAt='2026-11-09T00:00:00.000Z';
 assert.match((await f.ask('Dungeon prep for #sm')).text,/collection window 2026-11-10 to 2026-11-11/);
 f.service.dungeonEvidence={encounters:()=>({...pack,source:{...pack.source,url:`https://example.invalid/data/wowf/${pack.build}/encounters.json`}})};
 const answer=await f.ask('Dungeon prep for #sm');
 assert.match(answer.text,/No verified Forever encounter observations/);
 assert.doesNotMatch(answer.text,/Interrogator Vishas|collection window/);
 assert.equal(f.seen.length,0);
});
test('recognized preparation never reaches local, API or subscription providers, even for the wrong edition',async()=>{
 for(const [id,mode] of [['local','api'],['ollama','api'],['ollama-cloud','api'],['openai','api'],['anthropic','api'],['xai','api'],['openai','subscription'],['anthropic','subscription']]){
  for(const lookups of [true,false]){
   const f=fixture(id,mode);f.service.lookups=lookups;
   f.service.localAi={start:()=>assert.fail('offline preparation started the local model')};
   f.transport(async()=>assert.fail('offline preparation reached inference'));
   for(const prompt of ['How do I prepare for the Deadmines?','What should I do to prepare for The Deadmines in Retail?','Dungeon prep for Classic Deadmines','How should I prepare for the Rookery dungeon?','How do I prep for the Deadmines and where is the entrance?','How should I prepare for the Rookery in Retail?','How do I prep for SM?','How do I prep for SM and where is the entrance?','How do I prep for SM (Retail)?','How to prepare for Shadowfang?','Dungeon prep: Deadmines','What do I need before entering it?','How do I prep for it?','How do I prepare for Retail Rookery?']){
    const r=await f.ask(prompt);assert.equal(r.topic,'dungeon-prep',prompt);
    assert.doesNotMatch(r.text,/Westfall|42\.0|VanCleef/);
    if(/Retail|Classic/.test(prompt))assert.match(r.text,/only covers World of Warcraft: Forever/);
   }
   assert.equal(f.service.session.status().turns,0);
  }
 }
});
test('unrelated natural preparation is not made a dungeon question by a non-game use of midnight',async()=>{
 const f=fixture();
 assert.equal((await f.ask('How do I prepare for a midnight fishing trip?')).kind,'ai');
});
test('general instance facts stay local, including edition mismatches and unsupported current facts',async()=>{
 for(const [id,mode] of [['local','api'],['ollama','api'],['ollama-cloud','api'],['openai','api'],['anthropic','api'],['xai','api'],['openai','subscription'],['anthropic','subscription']]){
  for(const model of ['', 'fixture']){
   const f=fixture(id,mode);f.state.provider.model=model;f.service.lookups=false;
   f.store.getKey=()=>assert.fail('instance answer read credentials');
   f.transport(()=>assert.fail('instance answer reached inference'));
   f.service.localAi={start:()=>assert.fail('instance answer started the local model')};
   for(const [prompt,expected] of [
    ['Where is Wailing Caverns?',/Wailing Caverns.*#wc/s],
    ['What bosses are in #sm?',/Scarlet Monastery.*#sm/s],
    ['How do I get to The Deadmines?',/The Deadmines.*#dm/s],
    ['Can I do Scarlet Monastery at level 30?',/No verified current Forever/],
    ['Where is the entrance to the Rookery dungeon?',/Which instance/],
    ['Where is the Rookery dungeon?',/Which instance/],
    ['Where is The Deadmines in Retail?',/only covers World of Warcraft: Forever/],
    ['What bosses are in Classic #sm?',/only covers World of Warcraft: Forever/],
    ['Where is #dm-extra?',/Which instance/],
    ['Where is #dm.extra?',/Which instance/],
    ['What bosses are in DM?',/Which instance/],
    ['Compare bosses in Scarlet Monastery and Razorfen Kraul',/Which instance/],
   ]){
    const r=await f.ask(prompt);assert.equal(r.topic,'dungeon-facts',prompt);
    assert.match(r.text,expected,prompt);
    assert.doesNotMatch(r.text,/Barrens|Westfall|Tirisfal|VanCleef|Interrogator Vishas|17–24|46\.0/);
   }
   assert.equal(f.memory.draft('Alpha'),null);assert.equal(f.service.session.status().turns,0);
  }
 }
});
test('only an explicit historical instance question can show bounded public encounter observations',async(t)=>{
 const f=fixture(), pack=require('../src/core/dungeon-atlas.cjs').loadEncounters();
 const fetch=t.mock.method(globalThis,'fetch',()=>assert.fail('instance answer accessed the network'));
 const prompt='Historical encounters for #sm?';
 const r=await f.ask(prompt,{shareProfile:false});
 assert.equal(r.topic,'dungeon-facts');
 assert.match(r.text,/Interrogator Vishas \(encounter #444\)/);
 assert.match(r.text,/Efficient Games.*1\.60\.1\.70888.*2026-11-10 to 2026-11-11/);
 assert.match(r.text,/Not a full roster/);assert.doesNotMatch(r.text,/Alpha|Tirisfal|85\.0|PRIVATE_/);
 const rfk=await f.ask('Historical encounters for #rfk on build 1.60.1.70888?',{shareProfile:false});
 assert.match(rfk.text,/Roogug \(encounter #2773\)/);assert.doesNotMatch(rfk.text,/Interrogator Vishas|Charlga Razorflank/);
 assert.equal(rfk.text.match(/\(encounter #\d+\)/g).length,4);
 for(const q of ['Historical encounters for #sm on build 1.60.1.77777?', 'Historical encounters for #dm?', 'Historical encounters for #sm on build 1.60.1.70888-extra?']){
  assert.doesNotMatch((await f.ask(q)).text,/Interrogator Vishas|VanCleef/);
 }
 for(const invalid of [null,{...pack,product:'wow'},{...pack,source:{...pack.source,url:'https://example.invalid/wowf/encounters.json'}}]){
  f.service.dungeonEvidence={encounters:()=>invalid};
  const answer=await f.ask(prompt);assert.match(answer.text,/No verified historical Forever/);assert.doesNotMatch(answer.text,/Interrogator Vishas/);
 }
 assert.equal(fetch.mock.callCount(),0);assert.equal(f.seen.length,0);
 assert.equal(f.memory.draft('Alpha'),null);assert.equal(f.service.session.status().turns,0);
 await f.ask('Tell me some lore about the Titans.');
 assert.doesNotMatch(f.seen[0].prompt,/Historical encounters|Interrogator Vishas/);
});
test('a dungeon name or token alone does not override unrelated Companion intents',async()=>{
 const f=fixture();
 for(const prompt of ["Where does Cobrahn's Grasp drop?", 'Where is the bank in Scarlet Monastery?', 'Where is the level 30 trainer in The Deadmines?', 'What level do I need to learn Alchemy for a raid?', 'What is quest #166 about?', 'How do I get to Thunder Bluff?']){
  const r=await f.ask(prompt);assert.notEqual(r.topic,'dungeon-facts',prompt);
 }
});
test('exact instance location and requirements questions stay out of providers, history and Memory',async(t)=>{
 for(const prompt of ['Where can I find #dme?','What are the requirements for #dme?'])await t.test(prompt,async()=>{
  const f=fixture();
  await f.ask('Tell me some lore about the Titans.');
  assert.ok(f.memory.draft('Alpha'));
  f.store.getKey=()=>assert.fail('instance answer read provider credentials');
  assert.match((await f.ask(prompt)).text,/Dire Maul.*#dme.*No verified current Forever/s);
  assert.equal(f.seen.length,1);assert.equal(f.memory.draft('Alpha'),null);assert.equal(f.service.session.status().turns,1);
  f.store.getKey=()=>'';
  await f.ask('Tell me some lore about the bronze dragonflight.');
  assert.equal(f.seen.length,2);assert.ok(!f.seen[1].prompt.includes(prompt));
  assert.doesNotMatch(f.seen[1].prompt,/No verified current Forever/);
 });
});
test('dungeon fact edition and build qualifiers do not infer or repair evidence',async(t)=>{
 for(const [prompt, expected] of [
  ['Where is the entrance to Scarlet Monastery at midnight?',/Scarlet Monastery.*No verified current Forever/s],
  ['Where is the entrance to Scarlet Monastery in Midnight?',/only covers World of Warcraft: Forever/],
  ['Where is the entrance to Scarlet Monastery (Midnight expansion)?',/only covers World of Warcraft: Forever/],
  ['Where is the entrance to the Rookery in Retail?',/only covers World of Warcraft: Forever/],
  ['Historical encounters for #sm on build 1.60.1.70888.?',/No verified historical Forever/],
 ])await t.test(prompt,async()=>{
  const f=fixture();f.transport(()=>assert.fail('instance answer reached inference'));
  const r=await f.ask(prompt);assert.equal(r.topic,'dungeon-facts');assert.match(r.text,expected);
  assert.doesNotMatch(r.text,/Interrogator Vishas/);
 });
});
test('all seven transports receive identical composed main prompt and original draft question',async()=>{
 let expected;
 for(const [id,mode] of [['ollama','api'],['ollama-cloud','api'],['openai','api'],['anthropic','api'],['xai','api'],['openai','subscription'],['anthropic','subscription']]){
  const f=fixture(id,mode);await f.ask('what is the fastest way from org to tb');const result=await f.ask('This is for wow forever, not retail');
  assert.equal(result.kind,'ai');assert.equal(result.conversation.usedTurns,1);assert.match(f.seen[1].prompt,/fastest way from org to tb/);assert.doesNotMatch(f.seen[1].prompt,/PRIVATE_|SAVED_CANARY|SECRET_CANARY/);
  expected??=f.seen[1].prompt;assert.equal(f.seen[1].prompt,expected);assert.equal(f.memory.draft('Alpha').question,'This is for wow forever, not retail');
 }
});
test('memory scope is per question: deselection never resends a private memory-bearing answer',async()=>{
 const f=fixture();f.transport(async i=>{f.seen.push(i);return i.prompt.includes('SAVED_CANARY')?'PRIVATE_DERIVED_ANSWER':'Ordinary answer';});
 await f.ask('Quest?',{memoryIds:[mid]});await f.ask('Follow up?',{memoryIds:[mid]});assert.match(f.seen[1].prompt,/PRIVATE_DERIVED_ANSWER/);
 const r=await f.ask('New question');assert.doesNotMatch(f.seen[2].prompt,/PRIVATE_DERIVED|SAVED_CANARY/);assert.equal(r.conversation.resetReason,'scope-change');
});
test('navigation, public snapshots and private edits retain completed text; hard ownership and replacement boundaries clear',async()=>{
 const f=fixture();await f.ask('Original quest');f.context.notify({profileId:'Alpha',view:'other'});f.context.notify({profileId:'Alpha',view:'ai'});f.state.profiles[0].notes='EDITED_PRIVATE';f.state.profiles[0].level=22;f.context.sync();assert.equal((await f.ask()).conversation.usedTurns,1);
 for(const reason of ['source-root','source-disconnect','provider-save','authentication-key-delete','import','reset','restore','renderer-navigation','renderer-destroyed','renderer-gone']){
  f.context.invalidate(reason);assert.equal((await f.ask('Fresh '+reason)).conversation.usedTurns,0);
 }
 f.state.activeProfileId=null;f.context.sync();f.state.activeProfileId='Alpha';f.context.sync();assert.equal((await f.ask()).conversation.usedTurns,0);
});
test('concurrent rejection preserves active history; Stop/Clear/identical restore prevent late commit and native settlement stays serialized',async()=>{
 for(const boundary of ['stop','clear','restore','renderer-context']){
  const f=fixture();await f.ask('Completed quest');let release;f.transport(i=>{f.seen.push(i);return new Promise(r=>release=r);});
  const pending=f.ask('Pending quest');const rejected=assert.rejects(pending,/stopped|no longer current/);
  await assert.rejects(f.ask('Forged competing question',{shareProfile:false}),/in progress/);assert.equal(f.service.session.status().turns,1);
  if(boundary==='stop')f.requests.cancel();else if(boundary==='clear')f.service.clear();else f.context.invalidate(boundary);
  await rejected;release('LATE_CANARY');await new Promise(r=>setImmediate(r));assert.equal(f.memory.draft('Alpha'),null);
  assert.equal(f.service.session.status().turns,['stop','renderer-context'].includes(boundary)?1:0);
 }
 const f=fixture('anthropic','subscription');let release;f.transport(()=>new Promise(r=>release=r));const pending=f.ask();const rejected=assert.rejects(pending,/no longer current/);f.service.clear();await rejected;await assert.rejects(f.ask(),/still stopping/);release('Late');await new Promise(r=>setImmediate(r));f.transport(async()=> 'New');assert.equal((await f.ask()).text,'New');
});
test('failure/refusal/invalid arguments never become history; exact keys and arity apply to both endpoints',async()=>{
 const f=fixture();await f.ask('Successful quest');f.transport(async()=>{throw Error('failed');});await assert.rejects(f.ask('Failed quest'));assert.equal(f.service.session.status().turns,1);assert.equal(f.memory.draft('Alpha'),null);
 assert.equal((await f.ask('Write a cake recipe')).kind,'scope');assert.equal(f.service.session.status().turns,1);
 await assert.rejects(f.service.ask({provider:'ollama',prompt:'q',shareProfile:true,history:[]}));await assert.rejects(f.service.ask());await assert.rejects(f.service.ask({},{}));assert.throws(()=>f.service.clear('extra'));
 f.transport(async()=> 'Legacy text');assert.equal(await f.service.legacy({provider:'ollama',prompt:'Legacy quest',shareProfile:true}),'Legacy text');assert.equal(f.service.session.status().turns,2);
});

for(const boundary of ['question','answer'])test(`valid ${boundary} whitespace prefix cannot discard a successful answer or full conversation history`,async()=>{
 const f=fixture(),question=(boundary==='question'?' '.repeat(1000):'')+'Where should I level?',answer=(boundary==='answer'?' '.repeat(2000):'')+'Check the saved quest log.';
 f.transport(async input=>{f.seen.push(input);return answer;});
 const result=await f.ask(question);assert.equal(f.seen[0].prompt,question);assert.equal(result.text,answer);assert.equal(f.service.session.status().turns,1);
 const draft=f.memory.draft('Alpha');assert.equal(draft.question,question.trimStart());assert.equal(draft.answer,answer.trimStart());
 await f.ask('Which quest next?');const quoted=f.seen[1].prompt.split('\n').find(line=>line.startsWith('[{'));
 assert.deepEqual(JSON.parse(quoted),[{question,answer}],'Full original question and successful reply remain unchanged in recent history');
 let release;f.transport(()=>new Promise(resolve=>release=resolve));const pending=f.ask(question),rejected=assert.rejects(pending,/no longer current/);f.context.invalidate('restore');release(answer);await rejected;assert.equal(f.memory.draft('Alpha'),null);assert.equal(f.service.session.status().turns,0);
});

test("session and what-if questions stay local, share-aware and out of later model history",async()=>{
 const f=fixture();
 const {identityHash,rememberLiveKey}=require("../src/core/live-bridge.cjs");
 const guid="Player-4373-00000172";
 rememberLiveKey(f.state.profiles[0].source.id,guid);
 const live={characterHash:identityHash(guid),position:{mapId:1454,x:.2,y:.3}};
 f.service.live={status:()=>({enabled:true,signal:"live",frame:live})};
 let calls=0;
 f.service.advise=()=>{calls++;return {guide:{profileId:"Alpha",mapId:1454,expiresAt:Date.now()+10000,
  journal:{minutes:8,zones:1,levels:0,done:1,entries:[{title:"SESSION_PRIVATE"}]},
  choices:[{title:"What if",source:"Live",stops:["CHOICE_PRIVATE"]}]}};};
 assert.match((await f.ask("Recap my session")).text,/SESSION_PRIVATE/);
 assert.match((await f.ask("Compare my options")).text,/CHOICE_PRIVATE/);
 assert.match((await f.ask("Recap my session",{shareProfile:false})).text,/Use my active character/);
 live.combat=true;
 assert.match((await f.ask("Recap my session")).text,/outside combat/);
 assert.equal(calls,2);assert.equal(f.seen.length,0);assert.equal(f.memory.draft("Alpha"),null);
 live.combat=false;await f.ask("Help me understand hunter pet choices");
 assert.equal(f.seen.length,1);assert.doesNotMatch(f.seen[0].prompt,/SESSION_PRIVATE|CHOICE_PRIVATE/);
});
