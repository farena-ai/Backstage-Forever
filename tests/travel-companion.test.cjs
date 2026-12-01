'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const {CompanionService}=require('../src/core/companion-service.cjs');
const {CompanionContext}=require('../src/core/companion-context.cjs');
const {CompanionRequest}=require('../src/core/companion-request.cjs');
const {MemoryService}=require('../src/core/memory.cjs');
const providers=require('../src/core/providers.cjs');
let TravelCompanion;try{({TravelCompanion}=require('../src/core/travel-companion.cjs'));}catch{}
function fixture(){
 const state={activeProfileId:'Alpha',profiles:[{id:'Alpha',faction:'Horde',clientBuild:'1.60.1.70862',location:{zone:'Orgrimmar'},source:{kind:'wow-addon',id:'PRIVATE_SOURCE',updatedAt:'2026-11-10T00:00:00.000Z'},notes:'PRIVATE_NOTE'}],provider:{id:'ollama',model:'',endpoint:'http://localhost:11434',authMode:'api'},memories:[],journeys:[]};
 let calls=0,keys=0,saves=0;const opened=[],copied=[];
 const store={state,getKey(){keys++;return '';},saveState(next){saves++;store.state=next;return next;}};
 const context=new CompanionContext(()=>store.state),requests=new CompanionRequest(context),memory=new MemoryService({store,context});
 const travel=TravelCompanion?new TravelCompanion({store,context,reference:JSON.parse(fs.readFileSync('data/forever-travel/pack.json')),openExternal:async url=>opened.push(url),writeClipboard:text=>copied.push(text)}):undefined;
 let transport=async()=>{calls++;return 'Ordinary answer';};
 const service=new CompanionService({store,context,requests,memory,travel,ai:{...providers,ask:i=>transport(i)},chatgpt:{},claude:{},knowledge:{index:()=>undefined}});
 const ask=(prompt='what is the fastest way from org to tb',extra={})=>service.ask({provider:'ollama',prompt,profileId:'Alpha',shareProfile:true,...extra});
 return {store,context,requests,memory,travel,service,ask,opened,copied,counts:()=>({calls,keys,saves}),transport:fn=>transport=fn};
}
test('recognized original trip and Forever correction are local with no model, key or provider call',async()=>{const f=fixture();const r=await f.ask();assert.equal(r.kind,'travel');assert.deepEqual(r.travel.options.map(o=>o.mode),['flight','road']);assert.match(r.text,/zeppelin/i);assert.match(r.text,/unknown/);assert.deepEqual(f.counts(),{calls:0,keys:0,saves:0});assert.equal(f.memory.draft('Alpha').question,'what is the fastest way from org to tb');assert.equal((await f.ask('This is for wow forever, not retail')).kind,'travel');assert.equal((await f.ask('which is fastest?')).kind,'travel');assert.equal((await f.ask('can I walk instead?')).kind,'travel');assert.equal(f.service.session.status().turns,4);assert.doesNotMatch(JSON.stringify(r),/PRIVATE_/);assert.deepEqual(Object.keys(r.travel).sort(),['status','headline','origin','destination','options','cautions','claims','sources','coverage','choiceToken'].sort());});
test('the reported Thunder Bluff question gives sourced Forever walking directions with or without character sharing', async () => {
  for (const shareProfile of [true, false]) {
    const f = fixture();
    f.store.state.provider.model = 'fixture';
    const r = await f.ask('from thunder bluff on foot how do you get to stonetalon mountains in wow forever', { shareProfile });
    assert.equal(r.kind, 'travel');
    assert.equal(r.travel.status, 'route');
    assert.equal(r.travel.origin.label, 'Thunder Bluff');
    assert.equal(r.travel.destination.label, 'Stonetalon Mountains');
    assert.deepEqual(r.travel.options.map(option => option.mode), ['road']);
    assert.match(r.travel.options[0].steps.join(' '), /lifts?.*Mulgore.*37\.5, 14\.3.*Gloomrise/);
    assert.ok(r.travel.sources.some(source => source.url.includes('6PXvjnhyKgU')));
    assert.equal(f.counts().calls, 0);
  }
});
test('returning from Thunder Bluff to Orgrimmar on foot uses the sourced eastbound landmarks', async () => {
  const f = fixture();
  const answer = await f.ask('How do I walk from Thunder Bluff to Orgrimmar?');
  assert.equal(answer.travel.status, 'route');
  assert.deepEqual(answer.travel.options.map(option => option.mode), ['road']);
  assert.match(answer.travel.options[0].steps.join(' '), /Bloodhoof Village.*Camp Taurajo.*Crossroads.*Razor Hill/);
  assert.ok(answer.travel.sources.some(source => source.url.includes('dailyrespawn.com')));
  const shorter = await f.ask('How do I walk from Mulgore to the Crossroads?');
  assert.equal(shorter.travel.status, 'route');
  assert.deepEqual(shorter.travel.options.map(option => option.mode), ['road']);
  assert.match(shorter.travel.options[0].steps.join(' '), /Camp Taurajo.*Gold Road.*Crossroads/);
  assert.equal(f.counts().calls, 0);
});
test('named boat and zeppelin questions keep the requested transport mode', async () => {
  const f = fixture();
  const boat = await f.ask('How do I take the boat from Booty Bay to Ratchet in WoW Forever?', { shareProfile: false });
  assert.equal(boat.travel.status, 'route');
  assert.deepEqual(boat.travel.options.map(option => option.mode), ['boat']);
  assert.ok(boat.travel.sources.length);
  for (const question of ['Ship to Ratchet', 'Is there a boat to Ratchet?', 'Is there a boat from here to Ratchet?']) {
    const originMissing = await fixture().ask(question, { shareProfile: false });
    assert.equal(originMissing.travel.status, 'clarify');
    assert.equal(originMissing.travel.origin, null);
    assert.equal(originMissing.travel.destination.label, 'Ratchet');
  }
  const boarding = await fixture().ask('Where do I catch the boat to Ratchet?');
  assert.match(boarding.text, /from Booty Bay docks to Ratchet docks/);
  const powderfuse = await fixture().ask('Where do I take the boat to Powderfuse Port?', { shareProfile: false });
  assert.match(powderfuse.text, /from Steamwheedle Port dock to Powderfuse Port dock/);
  assert.deepEqual((await f.ask('Is there a flight from Orgrimmar to Thunder Bluff?')).travel.options.map(option => option.mode), ['flight']);
  for (const [mode, word] of [['zeppelin', 'zeppelin'], ['boat', 'ship']]) {
    const question = `Is there a ${word} from Orgrimmar to Thunder Bluff?`;
    const other = await f.ask(question);
    assert.equal(other.travel.status, 'uncovered');
    assert.equal(other.travel.options.length, 0);
    assert.match(other.travel.headline, new RegExp(`sourced ${mode} route`, 'i'));
    assert.equal(other.travel.claims.length, mode === 'zeppelin' ? 1 : 0);
  }
  assert.deepEqual(f.counts(), { calls: 0, keys: 0, saves: 0 });
});
test('an on-foot follow-up filters flights and sticks to that mode for the current trip', async () => {
  const f = fixture();
  assert.deepEqual((await f.ask()).travel.options.map(o => o.mode), ['flight', 'road']);
  for (const q of ['Can I walk instead?', 'What are my options?']) {
    assert.deepEqual((await f.ask(q)).travel.options.map(o => o.mode), ['road']);
  }
  assert.deepEqual((await f.ask('This is for WoW Forever, not Retail')).travel.options.map(o => o.mode), ['road']);
  assert.deepEqual((await f.ask()).travel.options.map(o => o.mode), ['flight','road']);
});
test('sharing off omits observed build; pending faction report gives only a general road',async()=>{const f=fixture();let r=await f.ask(undefined,{shareProfile:false});assert.equal(r.travel.status,'clarify');r=await f.ask('Horde',{shareProfile:false});assert.deepEqual(r.travel.options.map(o=>o.mode),['road']);assert.match(r.text,/user.reported/i);assert.doesNotMatch(r.text,/PRIVATE_/);});
test('pending starting city and destination use only current USER trip; unrelated class correction stays AI',async()=>{const f=fixture();f.store.state.profiles[0].location={};let r=await f.ask('How do I get to TB?');assert.equal(r.travel.status,'clarify');r=await f.ask('Orgrimmar');assert.equal(r.travel.status,'route');f.store.state.provider.model='fixture';await f.ask('How do I get to TB?');await f.ask('Which pet should my hunter use?');assert.equal((await f.ask('This is for wow forever, not retail')).kind,'ai');});
test('ordinary AI needs model; unavailable and uncovered local travel never dispatch',async()=>{const f=fixture();await assert.rejects(f.ask('Which pet should I use?'),/model/i);assert.equal(f.counts().keys,0);assert.equal((await f.ask('org to booty bay')).kind,'travel');f.travel.reference=null;assert.equal((await f.ask()).travel.status,'unavailable');assert.equal(f.counts().calls,0);});
test('manual trip uses opaque current token, exact keys, atomic one-save and actual-plan reuse',async()=>{const f=fixture();const r=await f.ask();assert.match(r.travel.choiceToken,/^[a-f\d-]{36}$/);const input={profileId:'Alpha',token:r.travel.choiceToken,optionId:r.travel.options[0].id};const saved=f.travel.createPlan(input);assert.equal(saved.reused,false);assert.equal(f.counts().saves,1);assert.ok(saved.state.journeys[0].steps.every(s=>s.profileId==='Alpha'&&!s.quest&&!s.observed&&!s.done));assert.equal(f.travel.createPlan(input).reused,true);assert.equal(f.counts().saves,1);assert.throws(()=>f.travel.createPlan({...input,url:'https://evil.test'}));assert.throws(()=>f.travel.createPlan(input,{}));assert.throws(()=>f.travel.createPlan({...input,optionId:'forged'}));assert.throws(()=>f.travel.createPlan({...input,profileId:'Beta'}));});
test('soft navigation and memory-save retain choices; every hard boundary and Stop retire them',async()=>{for(const reason of ['renderer-context','memory-save','source-root','restore','import','reset','clear','response-stop','state-context']){const f=fixture(),r=await f.ask(),input={profileId:'Alpha',token:r.travel.choiceToken,optionId:r.travel.options[0].id};f.context.invalidate(reason);if(['renderer-context','memory-save'].includes(reason))assert.ok(f.travel.createPlan(input));else assert.throws(()=>f.travel.createPlan(input));}});
test('scope/fingerprint changes retire choices, current save failures/capacity never partially write',async()=>{for(const variant of ['scope','location','build','source','capacity','write']){const f=fixture(),r=await f.ask(),input={profileId:'Alpha',token:r.travel.choiceToken,optionId:r.travel.options[0].id},p=f.store.state.profiles[0];if(variant==='scope')await f.ask(undefined,{shareProfile:false});if(variant==='location')p.location.zone='Durotar';if(variant==='build')p.clientBuild='other';if(variant==='source')p.source.id='other';if(variant==='capacity')f.store.state.journeys=Array.from({length:20},(_,i)=>({id:String(i),title:'Full',createdAt:'2026-11-10T00:00:00.000Z',steps:[]}));if(variant==='write')f.store.saveState=()=>{throw Error('disk full');};const before=structuredClone(f.store.state);assert.throws(()=>f.travel.createPlan(input));assert.deepEqual(f.store.state,before);}});
test('static source opener rejects URL, extras and forged IDs',async()=>{const f=fixture(),r=await f.ask();await f.travel.openSource(r.travel.sources[0].id);assert.equal(f.opened.length,1);await assert.rejects(f.travel.openSource('https://evil.test'));await assert.rejects(f.travel.openSource(r.travel.sources[0].id,'extra'));});
test('rejected concurrent request cannot mutate active choice/pending and canceled late reply cannot commit',async()=>{const f=fixture();f.store.state.provider.model='fixture';const r=await f.ask();let release;f.transport(()=>new Promise(resolve=>release=resolve));const pending=f.ask('Which pet?'),rejected=assert.rejects(pending,/stopped/);await assert.rejects(f.ask('org to tb',{shareProfile:false}),/in progress/);f.requests.cancel();f.context.invalidate('response-stop');release('Late');await rejected;assert.equal(f.service.session.status().turns,1);assert.throws(()=>f.travel.createPlan({profileId:'Alpha',token:r.travel.choiceToken,optionId:r.travel.options[0].id}));});
test('reported faction persists for current-trip options without qualifying observed flight',async()=>{const f=fixture();await f.ask(undefined,{shareProfile:false});await f.ask('Horde',{shareProfile:false});const r=await f.ask('can I walk instead?',{shareProfile:false});assert.deepEqual(r.travel.options.map(o=>o.mode),['road']);assert.match(r.text,/user-reported/);});
test('pending endpoint never absorbs an unrelated short class question',async()=>{const f=fixture();f.store.state.provider.model='fixture';f.store.state.profiles[0].location={};await f.ask('How do I get to TB?');assert.equal((await f.ask('Which pet')).kind,'ai');assert.equal((await f.ask('This is for wow forever, not retail')).kind,'ai');});
test('destination-only clarification can follow an explicit starting city',async()=>{const f=fixture();const r=await f.ask('Travel from Orgrimmar');assert.equal(r.travel.status,'clarify');const next=await f.ask('Thunder Bluff');assert.equal(next.travel.status,'route');});
test('explicit starting city survives missing destination with character sharing off',async()=>{const f=fixture();let r=await f.ask('Travel from Orgrimmar',{shareProfile:false});assert.equal(r.travel.origin?.label,'Orgrimmar');r=await f.ask('Thunder Bluff',{shareProfile:false});assert.equal(r.travel.destination?.label,'Thunder Bluff');r=await f.ask('Horde',{shareProfile:false});assert.equal(r.travel.status,'route');});
test('local whitelist contains no private profile or source identity fields',()=>{const {localProfile}=require('../src/core/travel-companion.cjs');const f=fixture();assert.deepEqual(Object.keys(localProfile(f.store.state.profiles[0])).sort(),['clientBuild','faction','location','source']);assert.deepEqual(Object.keys(localProfile(f.store.state.profiles[0]).source).sort(),['kind','updatedAt']);assert.equal(localProfile(undefined),undefined);});
test('manual step overflow is rejected off-store before any save',async()=>{const f=fixture(),r=await f.ask();f.travel.choice.dto.options[0].steps=Array.from({length:51},(_,i)=>'Manual step '+i);const before=structuredClone(f.store.state);assert.throws(()=>f.travel.createPlan({profileId:'Alpha',token:r.travel.choiceToken,optionId:r.travel.options[0].id}));assert.equal(f.counts().saves,0);assert.deepEqual(f.store.state,before);});
test('failed ordinary request cannot mutate the completed choice or pending USER trip',async()=>{const f=fixture();f.store.state.provider.model='fixture';const r=await f.ask();f.transport(async()=>{throw Error('failed');});await assert.rejects(f.ask('Which pet?'));assert.ok(f.travel.createPlan({profileId:'Alpha',token:r.travel.choiceToken,optionId:r.travel.options[0].id}));await f.ask(undefined,{shareProfile:false});await assert.rejects(f.ask('Which pet?',{shareProfile:false}));assert.equal((await f.ask('Horde',{shareProfile:false})).travel.status,'route');});
test('generic quest-route planning remains ordinary AI with its current quest context',async()=>{const f=fixture();f.store.state.provider.model='fixture';for(const q of ['Explain the quest route','What questing route should I use?'])assert.equal((await f.ask(q)).kind,'ai');assert.equal((await f.ask('quest route from org to tb')).kind,'travel');assert.equal((await f.ask('travel from unknownville to TB')).kind,'travel');});

test('copy uses only current main-owned qualified guidance and rejects stale/forged/extra input',async()=>{const f=fixture(),r=await f.ask();assert.equal(typeof f.travel.copyGuidance,'function');assert.deepEqual(f.travel.copyGuidance(r.travel.choiceToken),{copied:true});assert.deepEqual(f.copied,[r.text]);assert.match(f.copied[0],/Sources:/);assert.throws(()=>f.travel.copyGuidance('forged'));assert.throws(()=>f.travel.copyGuidance(r.travel.choiceToken,'forged text'));f.context.invalidate('response-stop');assert.throws(()=>f.travel.copyGuidance(r.travel.choiceToken));assert.equal(f.copied.length,1);});
test('changed saved origin cannot silently retarget a completed trip follow-up',async()=>{const f=fixture();f.store.state.provider.model='fixture';await f.ask('How do I get to TB?');f.store.state.profiles[0].location.zone='Stormwind';assert.equal((await f.ask('can I walk instead?')).kind,'ai');});
