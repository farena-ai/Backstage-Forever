const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function loadPresetDefaults(c) {
 for(const file of ['core/desktop-view-presets.cjs','renderer/desktop-view-presets.js']) vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../src',file),'utf8'),c);
 return id=>c.window.DesktopViewPresets.defaults(id).preparationSources;
}
function fixture(){
 const events={},storage={},root={addEventListener(t,f){(events[t]??=[]).push(f)},querySelector:()=>null,querySelectorAll:()=>[]};
 const c={window:{},document:{addEventListener(){},activeElement:null},localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]},setTimeout,console};Object.assign(c.localStorage,{});
 vm.createContext(c);
 const sourcesInitiallyOpen=loadPresetDefaults(c);
 for(const [file,name] of [['interaction','InteractionGuard'],['command-center','CommandCenter'],['page-hero','PageHero'],['preparation','Preparation']]){const p=require('node:path').join(__dirname,`../src/renderer/${file}.js`);if(fs.existsSync(p))vm.runInContext(fs.readFileSync(p,'utf8'),c);c[name]=c.window[name];}
 const host={root,esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;'),portrait:()=>'/art.png',active:()=>true,profileId:()=>'a',sourcesInitiallyOpen,epoch:()=>0,api:{professionCoach:async()=>model()},mutate:async()=>({journeyId:'j'}),open(){}};
 return {c,root,storage,events,host};
}
function model(){return {character:{id:'a',name:'Aeralyn',className:'Hunter',faction:'Alliance'},source:{updatedAt:'2026-11-09T12:00:00.000Z',clientBuild:'1.60.1.70862'},coverage:Object.fromEntries(['professions','recipes','materials'].map(k=>[k,{status:'complete',observedAt:'2026-11-09T12:00:00.000Z',itemCount:1}])),professions:[{name:'Alchemy',rank:22,maxRank:75}],recipes:[{id:100,name:'Amber restorative'}],selection:{recipeId:100,crafts:1},selectedRecipe:{id:100,name:'Amber restorative'},planning:{available:true,inventoryExact:false,checklistAvailable:true},shoppingRows:[{itemId:200,name:'Sunleaf',required:3,have:2,missing:null,quantityKind:'lower-bound'}],otherCharacters:[{character:{name:'Vaelric'},coverage:{materials:{status:'complete',observedAt:'2026-11-08T12:00:00.000Z'}},materials:[{itemId:200,name:'Sunleaf',count:99}],professions:[]}],limitations:[]};}
test('actual Preparation helper loads with the existing interaction dependency',()=>{const {c}=fixture();assert.equal(typeof c.Preparation?.init,'function');});
test('a background paint retains the previous Workshop revision until a pending read succeeds', async () => {
 const {c,host}=fixture();
 let source = 1, finish;
 host.sourceSignature = () => source;
 c.Preparation.init(host);
 await c.Preparation.refresh();
 const revision = () => {
  const action = c.Preparation.page().match(/data-preparation-choice="([^"]+)"/)[1].replaceAll('&quot;', '"');
  return JSON.parse(action).sourceRevision;
 };
 const previous = revision();
 source++;
 host.api.professionCoach = () => new Promise(resolve => { finish = resolve; });
 const pending = c.Preparation.refresh();
 assert.equal(revision(), previous);
 finish(model());
 await pending;
 assert.ok(revision() > previous);
});
test('Raid night checklist distinguishes a full bag and known empty carried scan from unobserved durability',()=>{
 const {c,host}=fixture(), now=Date.now(), seenAt=Math.floor(now/1000);
 const p={id:'a',name:'Veteran',level:60,source:{kind:'wow-addon',updatedAt:new Date(now).toISOString()},readiness:{bags:{free:0,total:40},equipment:[{slot:1,itemId:9}]},ledger:{bags:{seenAt,complete:true,items:[]},bank:{seenAt,complete:true,items:[{id:13446,n:99}]}}};
 const before=structuredClone(p);host.character=()=>p;c.Preparation.init(host);
 const packing=()=>c.Preparation.page(model()).split('data-activity-packing')[1]||'';
 assert.match(packing(),/Raid night packing checklist/);
 assert.match(packing(),/0 \/ 40 slots free/);
 assert.match(packing(),/Known empty carried scan · 0 Major Healing Potions/);
 assert.match(packing(),/Durability unknown/);
 assert.doesNotMatch(packing(),/99 Major Healing Potions|ready to raid/i);
 assert.deepEqual(p,before);
});
test('packing treats partial absence, future observations and unavailable character ownership as unknown',()=>{
 const {c,host}=fixture(), now=Date.now(), seenAt=Math.floor(now/1000);
 const p={id:'a',source:{kind:'wow-addon',updatedAt:new Date(now).toISOString()},ledger:{bags:{seenAt,complete:false,items:[{id:7,n:9,name:'Major Healing Potion'}]}}};
 host.character=()=>p;c.Preparation.init(host);
 const packing=()=>c.Preparation.page(model()).split('data-activity-packing')[1]||'';
 assert.match(packing(),/Bag space unknown/);
 assert.match(packing(),/Potion count unknown · partial carried scan/);
 const painted=packing().match(/data-packing-evidence="([^"]*)"/)[1].replaceAll('&quot;','"');
 host.root.querySelector=()=>({dataset:{packingEvidence:painted}});
 assert.equal(c.Preparation.packingChanged(),false);
 p.ledger.bags.items.push({id:13446,n:2});p.ledger.bags.seenAt-=172800;
 assert.equal(c.Preparation.packingChanged(),true,'Ledger-only changes invalidate the packing paint');
 assert.match(packing(),/At least 2 Major Healing Potions/);
 assert.match(packing(),/Older than 24 hours/);
 p.ledger.bags.seenAt=seenAt+120;
 assert.match(packing(),/Potion count unknown · no usable saved carried scan/);
 p.ledger.bags.seenAt=seenAt;p.ledger.bags.complete=true;
 assert.match(packing(),/2 Major Healing Potions in carried bags/);
 host.characterPending=()=>true;
 assert.doesNotMatch(packing(),/2 Major Healing Potions/);
});
test('a newer export clock does not date an undated free-slot observation',()=>{
 const {c,host}=fixture(), now=Date.now();
 host.character=()=>({id:'a',name:'Veteran',source:{kind:'wow-addon',updatedAt:new Date(now).toISOString()},readiness:{bags:{free:3,total:40}}});
 c.Preparation.init(host);
 const packing=c.Preparation.page(model()).split('data-activity-packing')[1];
 assert.match(packing,/3 \/ 40 slots free/);
 assert.match(packing,/Bag-space observation time unknown/);
 assert.doesNotMatch(packing,/<small>Saved /);
});
test('bounded local preferences keep characters separate and exclude evidence',()=>{const {c,host,storage}=fixture();c.Preparation.init(host);c.Preparation.save('a',{recipeId:100,crafts:2,materials:[{count:99}]});assert.deepEqual(JSON.parse(JSON.stringify(c.Preparation.options('a'))),{recipeId:100,crafts:2});assert.deepEqual(JSON.parse(JSON.stringify(c.Preparation.options('b'))),{crafts:1});assert.doesNotMatch(JSON.stringify(storage),/materials|99/);c.Preparation.save('a',{recipeId:-1,crafts:99});assert.deepEqual(JSON.parse(JSON.stringify(c.Preparation.options('a'))),{crafts:1});c.Preparation.remove('a');assert.deepEqual(JSON.parse(JSON.stringify(c.Preparation.options('a'))),{crafts:1});});
test('partial materials retain unknown shortfalls and separate dated alt counts',()=>{const {c,host}=fixture();c.Preparation.init(host);const html=c.Preparation.page(model());assert.match(html,/At least 2/);assert.match(html,/Shortfall unknown/);assert.match(html,/Total required/);assert.match(html,/99/);assert.match(html,/never subtracted/);assert.match(html,/backpack and bags, not the bank or mail/i);assert.doesNotMatch(html,/Ready to craft|guaranteed skill/);});
test('explicit checklist availability governs action, including missing recipe selection',()=>{const {c,host}=fixture();c.Preparation.init(host);const m=model();m.planning.checklistAvailable=false;m.selectedRecipe=null;m.shoppingRows=[];m.planning.reason='Selected recipe is no longer observed.';const html=c.Preparation.page(m);assert.match(html,/data-preparation-add[^>]* disabled/);assert.match(html,/no longer observed/);assert.match(html,/data-nav="company">Plan it yourself in Plans/);});
test('stable source disclosure identity uses profile and recipe rather than row index',()=>{const {c,host}=fixture();c.Preparation.init(host);const html=c.Preparation.page(model());assert.ok(html.includes('&quot;a&quot;,100,&quot;workshop-source&quot;'));});
test('Workshop source disclosure uses only the active character’s desktop preset',()=>{
 const {c,host,storage}=fixture();c.Preparation.init(host);
 const sourcesOpen=()=>/<details class="workshop-details" open><summary data-preparation-control="sources"/.test(c.Preparation.page(model()));
 storage['bf-desktop-view-prefs:b']=JSON.stringify({version:1,preset:'planner',overrides:{}});
 assert.equal(sourcesOpen(),false);
 storage['bf-desktop-view-prefs:a']=storage['bf-desktop-view-prefs:b'];
 assert.equal(sourcesOpen(),true);
});

test('Workshop only opens current qualified material observations at their exact map point',async()=>{
 const {c,host,events}=fixture(),opened=[];
 const m=model();let profileId='a',sourceRevision=0;
 host.profileId=()=>profileId;host.sourceSignature=()=>sourceRevision;host.openMap=target=>opened.push(target);
 const observation={referenceName:'Briarthorn',kind:'gathered-object-loot',qualification:'qualified-historical',reason:'Matching-build historical observation.',clientBuild:'1.60.1.70862',observedOn:'2026-11-09',contributingFiles:2,context:[],positions:[{mapId:1413,x:.2,y:.3}]};
 m.shoppingRows[0].acquisition={sources:[observation,{...observation,qualification:'browse-only',positions:[{mapId:1411,x:.4,y:.5}]}]};
 host.api.professionCoach=async()=>m;
 c.Preparation.init(host);c.Preparation.mounted();await new Promise(resolve=>setImmediate(resolve));
 const buttons=[...c.Preparation.page().matchAll(/data-preparation-source-map="([^"]+)"/g)];
 assert.equal(buttons.length,1,'Only the qualified historical point gets a map action');
 const button={dataset:{preparationSourceMap:buttons[0][1]},closest:s=>s==='[data-preparation-source-map]'?button:null};
 const click=()=>events.click.forEach(fn=>fn({target:button}));
 click();assert.equal(opened.length,1);
 const [target]=opened;assert.equal(target.mapId,1413);assert.equal(target.x,.2);assert.equal(target.y,.3);
 assert.match(target.source,/Historical.*2026-11-09/);
 assert.match(target.goal.steps.join(' '),/Approximate/);
 assert.match(target.goal.steps.join(' '),/Matching-build historical observation/);
 sourceRevision++;
 click();assert.equal(opened.length,1,'A newer source retires the painted point');
 profileId='b';
 click();assert.equal(opened.length,1,'The point cannot open for an alt');
});

test('rapid native choice changes preserve the newest recipe while its read is pending',async()=>{
 const {c,host,events}=fixture();host.sourceSignature=()=>'';host.api.professionCoach=async(_id,opts)=>({...model(),selection:{recipeId:opts.recipeId??100,crafts:opts.crafts}});c.Preparation.init(host);c.Preparation.mounted();await new Promise(r=>setImmediate(r));
 host.api.professionCoach=()=>new Promise(()=>{});
 events.change.at(-1)({target:{dataset:{preparationOption:'recipeId'},value:'101'}});
 events.change.at(-1)({target:{dataset:{preparationOption:'crafts'},value:'3'}});
 assert.deepEqual(JSON.parse(JSON.stringify(c.Preparation.options('a'))),{recipeId:101,crafts:3});
});

test('the compact action previews shortfall checks or unknown supply before saving',()=>{const {c,host}=fixture();c.Preparation.init(host);const m=model();assert.match(c.Preparation.page(m),/Supply check needed/);m.planning.inventoryExact=true;m.shoppingRows[0].missing=1;assert.match(c.Preparation.page(m),/1 material shortfall/);m.shoppingRows[0].missing=0;assert.match(c.Preparation.page(m),/Saved supply covers listed quantities/);});
test('out-of-order reads and invalidated replies cannot repaint replaced recipe facts',async()=>{
 const {c,host}=fixture(),reads=[];let source=0;host.sourceSignature=()=>source;host.api.professionCoach=()=>new Promise(r=>reads.push(r));c.Preparation.init(host);c.Preparation.mounted();source++;c.Preparation.refresh();
 const latest=model();latest.selectedRecipe.name='Latest public formula';reads[1](latest);await new Promise(r=>setImmediate(r));reads[0](model());await new Promise(r=>setImmediate(r));assert.match(c.Preparation.page(),/Latest public formula/);
 source++;c.Preparation.refresh();c.Preparation.invalidate();reads[2](latest);await new Promise(r=>setImmediate(r));assert.doesNotMatch(c.Preparation.page(),/Latest public formula/);
});
test('a settled unavailable/read-error paint never leaves a fake loading headline',async()=>{
 const {c,host,root}=fixture();let painted='';const region={set outerHTML(v){painted=v;}};root.querySelector=s=>s==="[data-preparation]"?region:null;host.sourceSignature=()=>'';host.character=()=>({id:'a',name:'Aeralyn',className:'Hunter',source:{kind:'wow-addon'}});host.api.professionCoach=async()=>({...model(),selectedRecipe:null,recipes:[],shoppingRows:[],planning:{checklistAvailable:false,reason:'Known recipes have not been observed.'}});c.Preparation.init(host);c.Preparation.mounted();await new Promise(r=>setImmediate(r));assert.doesNotMatch(painted,/Opening the recipe book/);assert.equal((painted.match(/Known recipes have not been observed\./g)||[]).length,1);
 c.Preparation.save('a',{recipeId:100,crafts:2});c.Preparation.invalidate();host.api.professionCoach=async()=>{throw Error('read unavailable')};c.Preparation.refresh();await new Promise(r=>setImmediate(r));assert.doesNotMatch(painted,/Opening the recipe book/);assert.match(painted,/Aeralyn/);assert.doesNotMatch(painted,/Selected recipe no longer observed/);
});
function actionFixture(){
 const handlers={},docHandlers={},calls=[],requests=[];let source=0,html='',button;
 const root={addEventListener(t,f){(handlers[t]??=[]).push(f)},contains:()=>true,querySelector:s=>s==="[data-preparation]"?region:null,querySelectorAll:s=>s==='[data-preparation-add]'?[button].filter(Boolean):[]};
 const document={activeElement:null,body:{},addEventListener(t,f){(docHandlers[t]??=[]).push(f)}};
 const region={set outerHTML(value){html=value;const raw=value.match(/data-preparation-choice="([^"]*)"/)?.[1];button={tagName:'BUTTON',disabled:/data-preparation-add[^>]*disabled/.test(value),dataset:raw?{preparationChoice:raw.replaceAll('&quot;','"').replaceAll('&amp;','&')}:{},closest:s=>s==='[data-preparation-add]'?button:null};},get outerHTML(){return html}};
 const storage={},c={window:{},document,setTimeout,console,localStorage:{getItem:k=>storage[k]??null,setItem:(k,v)=>storage[k]=v,removeItem:k=>delete storage[k]}};vm.createContext(c);
 for(const [file,name] of [['interaction','InteractionGuard'],['command-center','CommandCenter'],['page-hero','PageHero'],['preparation','Preparation']]){vm.runInContext(fs.readFileSync(require.resolve(`../src/renderer/${file}.js`),'utf8'),c);c[name]=c.window[name];}
 c.Preparation.init({root,esc:v=>String(v??'').replaceAll('&','&amp;').replaceAll('"','&quot;'),portrait:()=>'/art.png',active:()=>true,profileId:()=>'a',sourcesInitiallyOpen:loadPresetDefaults(c),epoch:()=>0,sourceSignature:()=>source,api:{professionCoach:(_id,options)=>new Promise(resolve=>requests.push({options,resolve}))},mutate:async(id,options)=>{calls.push({id,options:JSON.parse(JSON.stringify(options))});return null;},open(){}});
 const emit=(type,event)=>handlers[type]?.forEach(f=>f(event)),doc=(type,event={})=>docHandlers[type]?.forEach(f=>f(event));
 return {c,calls,requests,emit,doc,button:()=>button,html:()=>html,source:()=>source++,settle:()=>new Promise(r=>setImmediate(r))};
}
for(const [field,value] of [['recipeId','101'],['crafts','3']])test(`changed ${field} cannot submit the prior painted action while its brief is pending`,async()=>{
 const f=actionFixture();f.c.Preparation.mounted();f.requests[0].resolve(model());await f.settle();const prior=f.button();
 f.emit('change',{target:{tagName:'SELECT',dataset:{preparationOption:field},value}});
 // A deferred DOM paint must not be the only thing preventing an old button dispatch.
 prior.disabled=false;f.emit('click',{target:prior});await f.settle();assert.deepEqual(f.calls,[],'changed native choices must not send the old model');
 const next=model();next.selection={recipeId:field==='recipeId'?101:100,crafts:field==='crafts'?3:1};next.selectedRecipe={id:next.selection.recipeId,name:'Selected formula'};f.requests[1].resolve(next);await f.settle();f.emit('click',{target:f.button()});await f.settle();assert.deepEqual(f.calls,[{id:'a',options:next.selection}]);
});
test('held painted Add retains its exact recipe and attempts across a source-only default replacement',async()=>{
 const f=actionFixture();f.c.Preparation.mounted();f.requests[0].resolve(model());await f.settle();const pressed=f.button();f.emit('pointerdown',{button:0,target:pressed});
 f.source();f.c.Preparation.refresh();const replacement=model();replacement.selection={recipeId:101,crafts:1};replacement.selectedRecipe={id:101,name:'New default formula'};f.requests[1].resolve(replacement);await f.settle();assert.equal(f.button(),pressed,'shared guard must keep the actual held button');
 f.doc('pointerup');f.emit('click',{target:pressed});await f.settle();assert.deepEqual(f.calls,[{id:'a',options:{recipeId:100,crafts:1}}],'source-only refresh must not redirect the painted action to a new recipe');
});
const {test: supplyTest}=require('node:test');
supplyTest('historical seller cards retain browse-only access uncertainty and source dates without game commands',()=>{const {c,host}=fixture();c.Preparation.init(host);const m=model();m.sellerReference={source:{publisher:'Efficient Games',build:'1.60.1.70862',license:'CC BY 4.0',collectedOn:{first:'2026-10-01',last:'2026-11-01'}},limitation:'Current stock, price and access unverified.'};m.shoppingRows[0].historicalSellers={status:'browse-only',suggestions:[],browse:[{id:7,name:'A travelling merchant',positions:[{mapId:10,x:.2,y:.3},{mapId:20,x:.4,y:.5}],lastSeen:'2026-10-30',sources:2,suggested:false,qualification:'Historical reference only: faction access unknown; no compatible reaction observation.'}]};const html=c.Preparation.page(m);assert.match(html,/Historical seller observations/);assert.match(html,/Browse only/i);assert.match(html,/faction access unknown/);assert.match(html,/Approximate interaction/);assert.match(html,/Efficient Games/);assert.doesNotMatch(html,/bf guide|data-quest-copy|unobtainable stock/);});
supplyTest('explicit supply draft whitelists visible current plan and bounds historical seller omissions honestly',()=>{const {c,host}=fixture();c.Preparation.init(host);const m=model();m.character.id='PRIVATE SOURCE ID';m.character.notes='PRIVATE NOTE';m.equipment=[{name:'PRIVATE GEAR'}];m.goals=['PRIVATE GOAL'];m.otherCharacters[0].character.name='PRIVATE ALT';m.profession=m.professions[0];m.sellerReference={source:{publisher:'Efficient Games',build:'1.60.1.70862',collectedOn:{first:'2026-10-01',last:'2026-11-01'}},limitation:'Historical listings; current stock, price and access unverified.'};m.shoppingRows=Array.from({length:20},(_,i)=>({...m.shoppingRows[0],name:'Visible material '+i,historicalSellers:{suggestions:[],browse:Array.from({length:3},(_,j)=>({name:'Merchant '+('x'.repeat(195))+j,positions:[{mapId:99,x:.2,y:.3}],lastSeen:'2026-10-30',sources:2,qualification:'Faction access unknown '+('q'.repeat(180)),suggested:false}))}}));const draft=c.Preparation.supplyDraft(m);assert.ok(draft.length<=12000);assert.match(draft,/Shortfall unknown/i);assert.match(draft,/bags 0–4/);assert.match(draft,/partial|lower-bound/i);assert.match(draft,/2026-11/);assert.match(draft,/Visible material 19/);assert.match(draft,/omitted/i);assert.doesNotMatch(draft,/PRIVATE|Vaelric|equipment|journeys/);});
supplyTest('long current material names and missing seller observations cannot overflow the editable question',()=>{const {c,host}=fixture();c.Preparation.init(host);const m=model();m.character.name='n'.repeat(200);m.selectedRecipe.name='r'.repeat(200);m.profession={name:'p'.repeat(200),rank:300,maxRank:300};m.shoppingRows=Array.from({length:20},(_,i)=>({itemId:100+i,name:'m'.repeat(200),required:99999,have:99999,missing:null,quantityKind:'lower-bound',historicalSellers:{status:'unobserved',suggestions:[],browse:[]}}));const draft=c.Preparation.supplyDraft(m);assert.ok(draft.length<=12000,`Question overflow: ${draft.length}`);});
supplyTest('source-replaced held supply drafts cannot retarget to an unpainted recipe or include another character',async()=>{const {c,host,events}=fixture();let source=0,current=model();host.sourceSignature=()=>source;host.api.professionCoach=async()=>current;const drafts=[];host.openDraft=(text,valid)=>{if(valid())drafts.push(text);};c.Preparation.init(host);c.Preparation.mounted();await new Promise(r=>setImmediate(r));const html=c.Preparation.page(),decode=v=>v.replaceAll('&quot;','"').replaceAll('&amp;','&').replaceAll('&lt;','<');const button={dataset:{preparationChoice:decode(html.match(/data-preparation-choice="([^"]*)"/)[1]),preparationDraft:decode(html.match(/data-preparation-draft="([^"]*)"/)[1])},closest:s=>s==='[data-preparation-ask]'?button:null};source++;current={...model(),selectedRecipe:{id:101,name:'Unpainted replacement formula'}};c.Preparation.refresh();await new Promise(r=>setImmediate(r));events.click.at(-1)({target:button});assert.deepEqual(drafts,[],'Old displayed source must not become a different recipe draft');});
supplyTest('later read success or read failure cannot erase an unrelated failed checklist action',async()=>{const {c,host,events}=fixture();let source=0,failRead=false;host.sourceSignature=()=>source;host.api.professionCoach=async()=>{if(failRead)throw Error('read failed');return model();};host.mutate=async()=>{throw Error('write failed');};c.Preparation.init(host);c.Preparation.mounted();await new Promise(r=>setImmediate(r));const html=c.Preparation.page(),button={dataset:{preparationChoice:html.match(/data-preparation-choice="([^"]*)"/)[1].replaceAll('&quot;','"')},closest:s=>s==='[data-preparation-add]'?button:null};events.click.at(-1)({target:button});await new Promise(r=>setImmediate(r));assert.match(c.Preparation.page(),/Retry shopping checklist/);failRead=true;source++;await c.Preparation.refresh();assert.match(c.Preparation.page(),/Retry shopping checklist/);assert.doesNotMatch(c.Preparation.page(),/Retry workshop/);failRead=false;source++;await c.Preparation.refresh();assert.match(c.Preparation.page(),/Retry shopping checklist/);});
supplyTest('a source refresh read failure cannot authorize a new AI draft from the older model',async()=>{const {c,host}=fixture();let source=0,fail=false;host.sourceSignature=()=>source;host.api.professionCoach=async()=>{if(fail)throw Error('new source read unavailable');return model();};c.Preparation.init(host);c.Preparation.mounted();await new Promise(r=>setImmediate(r));assert.doesNotMatch(c.Preparation.page(),/data-preparation-ask[^>]* disabled/);source++;fail=true;await c.Preparation.refresh();assert.match(c.Preparation.page(),/data-preparation-ask[^>]* disabled/,'Old visible dated facts remain readable, but a replaced source requires a successful current plan read before another draft');});
supplyTest('painted action ownership uses a bounded local revision rather than serializing hidden source state',async()=>{const {c,host}=fixture();host.sourceSignature=()=>JSON.stringify({otherCharacter:'PRIVATE SOURCE SENTINEL',path:'PRIVATE SOURCE PATH'});c.Preparation.init(host);c.Preparation.mounted();await new Promise(r=>setImmediate(r));const html=c.Preparation.page();assert.doesNotMatch(html,/PRIVATE SOURCE/);assert.ok(html.match(/data-preparation-choice="([^"]*)"/)[1].length<500);});

supplyTest('supply draft retains exact-ID acquisition source uncertainty and observed contexts',()=>{const {c,host}=fixture();c.Preparation.init(host);const m=model();m.shoppingRows[0].acquisition={sources:[{referenceName:'Historical herb',kind:'gathered-object-loot',qualification:'browse-only',reason:'Older build; current availability unknown.',clientBuild:'1.60.1.70862',observedOn:'2026-11-09',positions:[{mapId:1,x:.2,y:.3}],context:['bountifulHarvest:1'],limitedStock:null}]};const draft=c.Preparation.supplyDraft(m);assert.match(draft,/Historical herb/);assert.match(draft,/bountifulHarvest:1/);assert.match(draft,/Older build/);});

test('observed profession progress uses native numeric attributes that survive the self-only style policy',()=>{const {c,host}=fixture();c.Preparation.init(host);const m=model();m.profession={name:'Alchemy',rank:22,maxRank:75};const html=c.Preparation.page(m);assert.match(html,/<progress[^>]*value="22"[^>]*max="75"/);assert.doesNotMatch(html,/style="width:/);});

function shippedThreadModel() {
 const at='2026-11-11T12:00:00.000Z', col=items=>({observedAt:at,complete:true,items});
 const state={...require('../src/core/validation.cjs').defaultState(),activeProfileId:'a',profiles:[{id:'a',name:'Synthetic',realm:'Synthetic',notes:'',goals:[],className:'Mage',level:12,faction:'Horde',source:{kind:'wow-addon',id:'Synthetic',updatedAt:at},clientBuild:'1.60.1.70862',readiness:{workshop:{professions:col([{skillLineId:171,professionId:4,name:'Alchemy',rank:20,maxRank:75}]),recipes:col([{id:100,skillLineId:171,name:'Thread formula',canSkillUp:true,reagentsKnown:true,reagents:[{itemId:2320,name:'Coarse Thread',required:1}]}]),materials:{...col([]),scope:'bags-0-4'}}}}]};
 const m=require('../src/core/profession-coach.cjs').buildProfessionCoach(state,'a',{}, {acquisitionPack:require('../src/core/acquisition-data.cjs').loadAcquisitionPack(),vendorPack:require('../src/core/vendor-facts.cjs').loadVendorPack()});
 // The seller catalog now merges several builds (newest 1.60.1.70888) while the acquisition pin
 // stays on 1.60.1.70862, so shipped Mahu rows no longer share a build. Pin the seller side to the
 // acquisition build with Mahu's single-build points in reversed order to keep exercising the merge.
 const row=m.shoppingRows[0],a=row.acquisition.sources.find(v=>v.entityId===3005),h=row.historicalSellers,t=h.suggestions[0]||h.browse[0];
 const mahu={...t,id:3005,name:'Mahu',positions:a.positions.map(p=>({...p})).reverse(),lastSeen:a.lastSeen,sources:a.contributingFiles,listings:[{key:'item:2320',itemId:2320,name:'Coarse Thread',sources:a.listingContributingFiles}]};
 h.suggestions=[mahu,...h.suggestions.filter(v=>v.id!==3005)].slice(0,3);h.browse=h.browse.filter(v=>v.id!==3005);m.sellerReference.source.build=a.clientBuild;
 return m;
}
async function renderLoaded(m) {const f=fixture();f.host.api.professionCoach=async()=>m;f.c.Preparation.init(f.host);await f.c.Preparation.refresh();return f.c.Preparation.page();}
test('shipped Coarse Thread authorities merge Mahu despite reversed evidence order',async()=>{
 const m=shippedThreadModel(), row=m.shoppingRows[0], a=row.acquisition.sources.find(v=>v.entityId===3005), v=[...row.historicalSellers.suggestions,...row.historicalSellers.browse].find(v=>v.id===3005), before=JSON.stringify(m);
 assert.notDeepEqual(a.positions,v.positions,'Actual shipped authorities have reversed point order');
 assert.deepEqual(a.positions,[...v.positions].reverse());
 const html=await renderLoaded(m);
 assert.equal((html.match(/<h4>Mahu<\/h4>/g)||[]).length,1);
 assert.match(html,/Seller catalog also records/);assert.ok(html.includes(v.qualification));assert.ok(html.includes(v.lastSeen));assert.ok(html.includes(a.observedOn));assert.ok(html.includes(`${v.sources} contributor files`));assert.ok(html.includes(`${a.contributingFiles} contributor files`));assert.match(html,/Stock limit unknown|Listing was not marked limited/);assert.match(html,/Current presence, access, stock and prices: unverified/);assert.equal(JSON.stringify(m),before,'Display must preserve both evidence orders');
 row.historicalSellers={suggestions:[v],browse:[]};
 assert.doesNotMatch(await renderLoaded(m),/No historical seller observation for this material/,'Fully merged is not absent');
});
test('an acquisition observed in any merged seller build is the same seller',async()=>{
 const m=shippedThreadModel();m.sellerReference.source.build='1.60.1.70888';
 assert.ok(m.sellerReference.source.builds.includes(m.shoppingRows[0].acquisition.sources.find(v=>v.entityId===3005).clientBuild),'shipped seller builds include the acquisition build');
 assert.equal(((await renderLoaded(m)).match(/<h4>Mahu<\/h4>/g)||[]).length,1);
});
test('seller identity retains typed coordinates and actual source build boundaries',async()=>{
 for(const change of [m=>{m.sellerReference.source.build='1.60.1.70888';m.sellerReference.source.builds=['1.60.1.70888'];},m=>m.shoppingRows[0].acquisition.sources[0].positions[0].mapId=String(m.shoppingRows[0].acquisition.sources[0].positions[0].mapId),m=>m.shoppingRows[0].acquisition.sources[0].positions[0].x+=0.001]) {
  const m=shippedThreadModel();change(m);assert.equal(((await renderLoaded(m)).match(/<h4>Mahu<\/h4>/g)||[]).length,2);
 }
});
test('new disclosures survive actual paint and root refresh but retire on selection and owner invalidation',async()=>{
 const f=fixture();let revision=0,id='a',m=model(),nodes=[];
 m.acquisitionReference={reference:{attribution:'Reference',clientBuild:'1.60.1.70862',changes:'None'},limitations:[]};
 const parse=html=>{nodes=[...html.matchAll(/<summary([^>]*)>/g)].map(([,attrs])=>({dataset:{preparationControl:attrs.match(/data-preparation-control="([^"]+)"/)?.[1],interactionKey:attrs.match(/data-interaction-key="([^"]+)"/)?.[1]},parentElement:{open:false}}));};
 const region={set outerHTML(html){parse(html);}};
 f.root.querySelector=s=>s==='[data-preparation]'?region:null;
 f.root.querySelectorAll=s=>s.includes('summary[data-interaction-key]')?nodes.filter(n=>n.dataset.interactionKey):[];
 f.host.profileId=()=>id;f.host.sourceSignature=()=>revision;f.host.api.professionCoach=async()=>m;
 f.c.Preparation.init(f.host);await f.c.Preparation.refresh();
 const disclosures=()=>nodes.filter(n=>['other-characters','acquisition-attribution'].includes(n.dataset.preparationControl));
 assert.equal(disclosures().length,2);disclosures().forEach(n=>n.parentElement.open=true);
 revision++;await f.c.Preparation.refresh();assert.ok(disclosures().every(n=>n.parentElement.open),'Source refresh retains expanded details');
 f.c.Preparation.beginRender();parse(f.c.Preparation.page());f.c.Preparation.endRender();f.c.Preparation.mounted();assert.ok(disclosures().every(n=>n.parentElement.open),'Root refresh retains expanded details');
 m={...m,selection:{recipeId:101,skillLineId:171,crafts:1}};revision++;await f.c.Preparation.refresh();assert.ok(disclosures().every(n=>!n.parentElement.open),'Changed selection gets separate disclosure identity');
 disclosures().forEach(n=>n.parentElement.open=true);f.c.Preparation.invalidate();parse(f.c.Preparation.page());id='b';revision++;await f.c.Preparation.refresh();assert.ok(disclosures().every(n=>!n.parentElement.open),'Hard owner invalidation does not transfer expanded state');
 f.c.Preparation.invalidate();parse(f.c.Preparation.page());id='a';revision++;await f.c.Preparation.refresh();assert.ok(disclosures().every(n=>!n.parentElement.open),'Leaving and returning does not resurrect invalidated state');
});
