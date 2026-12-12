"use strict";
const { navigate } = require("./player-navigation.cjs");
// Real main/preload/renderer; only synthetic journals and fake inference.
const {_electron:electron}=require('playwright');
const fs=require('node:fs/promises'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {testWindow}=require('./test-window.cjs');const {defaultState,validateState}=require('../src/core/validation.cjs');
(async()=>{
 const root=await fs.realpath(os.tmpdir()),dir=await fs.mkdtemp(path.join(root,'forever-conversation-'));let app;
 const capture=path.join(__dirname,'..','.superpowers','sdd','conversation-captures');await fs.mkdir(capture,{recursive:true});
 const watchdog=setTimeout(()=>{console.error('Conversation fixture exceeded 120 seconds');app?.process().kill();process.exitCode=1;},120000);
 try{
  const initial={...defaultState(),onboarded:true,activeProfileId:'Alpha',profiles:['Alpha','Beta'].map(id=>({id,name:id,className:'Mage',realm:'Synthetic',level:12,goals:[{id:'g',text:'PRIVATE_GOAL_CANARY',done:false}],notes:'PRIVATE_NOTE_CANARY'})),provider:{id:'ollama',model:'fixture',endpoint:'http://127.0.0.1:11434'}};
  const at='2026-11-11T12:00:00.000Z',col=items=>({items,observedAt:at,complete:true});
  Object.assign(initial.profiles[0],{source:{kind:'wow-addon',id:'fixture-alpha',updatedAt:at},clientBuild:'1.60.1.70888',readiness:{workshop:{
    professions:col([{skillLineId:171,professionId:4,name:'Alchemy',rank:20,maxRank:75}]),
    recipes:col([{id:2330,skillLineId:171,name:'Minor Healing Potion',reagentsKnown:true,reagents:[{itemId:765,name:'Silverleaf',required:1}]}]),
    materials:{...col([{itemId:765,count:1}]),scope:'bags-0-4'},
  }}});
 initial.profiles[0].quests=[{id:900001,title:'The Deadmines fixture quest',complete:false,objectives:[]}];
 validateState(initial);
 await fs.writeFile(path.join(dir,'state.json'),JSON.stringify(initial));
  const repo=path.resolve(__dirname,'..');
  // Install fake external surfaces before bootstrap can enumerate providers or speech.
  await fs.writeFile(path.join(dir,'package.json'),JSON.stringify({name:'backstage-forever-conversation-fixture',version:'0.12.3',main:'fixture-main.cjs'}));
  await fs.writeFile(path.join(dir,'fixture-main.cjs'),`
    const load=require('node:module').createRequire(${JSON.stringify(path.join(repo,'package.json'))});
    load('./src/core/model-catalog.cjs').listModels=async()=>({models:[],source:'fixture'});
    load('./src/core/claude.cjs').status=async()=>({available:false,connected:false});
    load('./src/core/providers.cjs').ask=async()=>{throw Error('Fixture inference is not installed');};
    load('./src/core/game-runtime.cjs').GameRuntime.prototype.probe=async()=>({state:'not-running',launchAvailable:false});
    load('./src/core/voice.cjs').VoiceService.prototype.capabilities=async()=>({available:false,recognizers:[],voices:[]});
    load('./src/core/knowledge-cache.cjs').KnowledgeService.prototype.maybeRefresh=function(){};
    load('./src/core/community.cjs').CommunityService.prototype.start=function(){};
    load('./src/core/updater.cjs').Updater.prototype.start=function(){};
    const ipc=load('electron').ipcMain,register=ipc.handle.bind(ipc);
    ipc.handle=(name,handler)=>register(name,name!=='backstage:askCompanion'?handler:async (...args)=>{
      const reply=await handler(...args);
      if(reply.topic==='dungeon-prep'&&globalThis.holdDungeon){
        await new Promise(resolve=>{globalThis.releaseDungeon=resolve;});
      }
      if(reply.topic==='profession-materials'&&globalThis.holdWorkshop){
        await new Promise(resolve=>{globalThis.releaseWorkshop=resolve;});
        globalThis.workshopReleased=true;
      }
      return reply;
    });
    load('./src/main.cjs');
  `);
  app=await electron.launch({args:[dir],env:{...process.env,BF_USER_DATA:dir},timeout:20000});const page=await testWindow(app);page.setDefaultTimeout(6000);
  await app.evaluate((_electron,repo)=>{
   const load=process.getBuiltinModule('node:module').createRequire(process.getBuiltinModule('node:path').join(repo,'package.json'));globalThis.conversationFixture={requests:[]};
   const proto=load('./src/core/companion-context.cjs').CompanionContext.prototype,original=proto.invalidate;proto.invalidate=function(reason){conversationFixture.context=this;return original.call(this,reason);};
   load('./src/core/game-runtime.cjs').GameRuntime.prototype.probe=async()=>({state:'not-running',launchAvailable:false});load('./src/core/claude.cjs').status=async()=>({available:false,connected:false});load('./src/core/voice.cjs').VoiceService.prototype.capabilities=async()=>({available:false,recognizers:[],voices:[]});
   load('./src/core/providers.cjs').ask=async input=>{const entry={input};conversationFixture.requests.push(entry);const current=input.prompt.split('Current original question:\n').at(-1).split('Current request (original question and any explicitly selected saved memory):\n').at(-1);if(current.includes('FAIL'))throw Error('Provider request failed.');if(current.includes('HOLD'))return new Promise(resolve=>entry.resolve=resolve);entry.reply=input.prompt.includes('SAVED_PRIVATE_CANARY')?'MEMORY_DERIVED_CANARY':'Synthetic Forever answer '+conversationFixture.requests.length;return entry.reply;};
  },repo);
  await page.evaluate(()=>localStorage.setItem('bf-setup-v4','complete'));await page.reload();
  const call=(method,...args)=>page.evaluate(({method,args})=>window.backstage[method](...args),{method,args});
  const open=()=>navigate(page, "assistant");await open();
    await page.locator("#share-profile").check();
    await page.waitForFunction(()=>localStorage.getItem("bf-share-character")==="true");
  const field=page.getByRole('textbox',{name:'Your question',exact:true});
  const count=()=>app.evaluate(()=>conversationFixture.requests.length);
  // A click doesn't await the provider IPC. Observe the slot reserved before this
  // send, not the previous reply (which a memory scope change can remove).
  const admitted=(index,timeout=20000)=>app.evaluate(async(_e,{index,timeout})=>{
   const deadline=Date.now()+timeout;
   while(!conversationFixture.requests[index]){
    if(Date.now()>=deadline)throw Error('Provider request '+(index+1)+' was not admitted');
    await new Promise(resolve=>setTimeout(resolve,10));
   }
   return conversationFixture.requests[index].reply;
  },{index,timeout});
  const send=async text=>{
   await field.fill(text);
   const index=await count();
   await page.getByRole('button',{name:'Send question',exact:true}).click();
   return index;
  };
  const idle=()=>page.waitForFunction(()=>document.querySelector('#chat-form [type=submit]')?.disabled===false&&!document.querySelector('[data-command="stop-response"]'),null,{timeout:20000});
  const done=async index=>{
   const reply=await admitted(index);
   assert.ok(reply,'Expected a successful fixture reply for request '+(index+1));
   // The reply paints after memory review settles.
   await page.locator('#chatlog .message.assistant:last-child').getByText(reply,{exact:true}).waitFor({timeout:20000});
   await idle();
  };
  const answer=async text=>done(await send(text));
  const latest=()=>app.evaluate(()=>{const i=conversationFixture.requests.at(-1).input;return {prompt:i.prompt,context:i.context};});
  const pendingOffline=()=>page.getByRole('button',{name:'Stop response',exact:true}).waitFor();
  const pending=async index=>{await admitted(index);await pendingOffline();return index;};
  const supply='What materials do I need for recipe #2330 for 2 crafts?';
  const sharing=page.getByLabel('Use my active character',{exact:true});
  const dungeon='Dungeon prep for The Deadmines?';
  await call('setLootWish','Alpha',5202,true);
  await sharing.uncheck();await page.reload();await open();
  assert.equal(await sharing.isChecked(),false,'sharing off survives reload');
  const shortcut=page.getByRole('button',{name:'Dungeon preparation · offline',exact:true});
  await shortcut.press('Enter');assert.equal(await field.inputValue(),dungeon);
  assert.equal(await page.locator('#chatlog .message').count(),0,'shortcut only opens an editable draft');
  await send(dungeon);await page.locator('#chatlog').getByText(/No verified Forever preparation details/).waitFor();await idle();
  assert.doesNotMatch(await page.locator('#chatlog').innerText(),/900001|5202/);
  await send(supply);await page.locator('#chatlog').getByText(/Turn on .Use my active character. in Companion to check saved recipe materials/).waitFor();await idle();
  assert.doesNotMatch(await page.locator('#chatlog').innerText(),/Silverleaf|Minor Healing Potion/);
  assert.equal(await count(),0,'sharing-off response does not fall through to the configured model');
  await sharing.check();await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');
  await send(dungeon);
  await page.locator('#chatlog').getByText(/The Deadmines fixture quest \(quest #900001\)/).waitFor();await idle();
  const verifiedPrep='Dungeon prep for Scarlet Monastery?';
  await send(verifiedPrep);
  await page.locator('#chatlog').getByText(/Interrogator Vishas \(encounter #444\)/).waitFor();await idle();
  assert.match(await page.locator('#chatlog').innerText(),/1\.60\.1\.70888 · collection window 2026-11-10 to 2026-11-11/);
  const wrongPrep='How should I prepare for The Deadmines in Retail?';
  await send(wrongPrep);await page.locator('#chatlog').getByText(/only covers World of Warcraft: Forever/).waitFor();await idle();
  assert.doesNotMatch(await page.locator('#chatlog').innerText(),/5202|Classic-era baseline|VanCleef|Westfall|42\.0|Tirisfal/);
  assert.equal(await count(),0);
  assert.equal(await call('memoryDraft','Alpha'),null);
  await answer('Tell me some lore about the Titans.');
  assert.doesNotMatch(JSON.stringify(await latest()),/Dungeon prep for|Interrogator Vishas|historical boss-loot listings|Deadmines in Retail/);
  const beforeDungeon=await call('memoryDraft','Alpha');
  await app.evaluate(()=>{conversationFixture.requests.length=0;globalThis.holdDungeon=true;});
  await send(verifiedPrep);await pendingOffline();
  await app.evaluate(async()=>{const until=Date.now()+6000;while(!globalThis.releaseDungeon){if(Date.now()>until)throw Error('Dungeon IPC did not reach hold');await new Promise(r=>setTimeout(r,20));}});
  await assert.rejects(call('saveMemory',{profileId:'Alpha',responseId:beforeDungeon.responseId}),/Memory draft is no longer current/);
  const dungeonPicker=page.getByLabel('Active character',{exact:true});await dungeonPicker.selectOption('Beta');
  await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');
  await app.evaluate(()=>{globalThis.holdDungeon=false;});
  await send(dungeon);await page.locator('#chatlog').getByText(/No dated addon save/).waitFor();await idle();
  await app.evaluate(()=>globalThis.releaseDungeon());
  await call('memoryDraft','Beta');
  assert.doesNotMatch(await page.locator('#chatlog').innerText(),/900001|5202|Interrogator Vishas/);
  assert.equal(await count(),0);
  await dungeonPicker.selectOption('Alpha');
  await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');
  await send(supply);
  await page.locator('#chatlog').getByText('Minor Healing Potion (recipe #2330)',{exact:true}).waitFor();await idle();
  assert.match(await page.locator('#chatlog').innerText(),/Silverleaf \(item #765\): 2 required, 1 saved carried, 1 short/);
  assert.match(await page.locator('#chatlog').innerText(),/Companion · offline answer/i);
  assert.equal(await count(),0,'saved recipe answer bypasses the configured model');
  assert.equal(await call('memoryDraft','Alpha'),null,'offline Workshop answer is not eligible for saved memory');
  assert.equal(await page.locator('[data-memory-save]').count(),0);
  assert.doesNotMatch((await call('diagnosticsPreview')).text,/recipe #2330|Silverleaf|Minor Healing Potion|saved carried|2026-11-11/);
  await answer('Tell me some lore about the Titans.');
  const wire=await latest();
  assert.equal(wire.prompt,'Tell me some lore about the Titans.');
  // Normal approved context may contain the active character; Workshop evidence must not be added to it.
  assert.doesNotMatch(JSON.stringify(wire.context),/recipe #2330|Silverleaf|Minor Healing Potion|saved carried/);
  assert.match(await page.locator('#chatlog').innerText(),/Minor Healing Potion/,'the local reply remains visible');
  assert.equal(await count(),1);
  const previousDraft=await call('memoryDraft','Alpha');
  assert.equal(previousDraft.question,'Tell me some lore about the Titans.');
  await app.evaluate(()=>{globalThis.holdWorkshop=true;});await send(supply);await pendingOffline();
  await app.evaluate(async()=>{const until=Date.now()+6000;while(!globalThis.releaseWorkshop){if(Date.now()>until)throw Error('Workshop IPC did not reach hold');await new Promise(r=>setTimeout(r,20));}});
  assert.equal(await call('memoryDraft','Alpha'),null);
  await assert.rejects(call('saveMemory',{profileId:'Alpha',responseId:previousDraft.responseId}),/Memory draft is no longer current/);
  const picker=page.getByLabel('Active character',{exact:true});await picker.selectOption('Beta');
  await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');
  await app.evaluate(()=>{globalThis.holdWorkshop=false;});
  await send(supply);await page.locator('#chatlog').getByText(/No dated addon save/).waitFor();await idle();
  await app.evaluate(()=>globalThis.releaseWorkshop());
  await app.evaluate(async()=>{while(!globalThis.workshopReleased)await new Promise(r=>setTimeout(r,20));});
  assert.doesNotMatch(await page.locator('#chatlog').innerText(),/Silverleaf|Minor Healing Potion/);
  assert.equal(await count(),1);
  await picker.selectOption('Alpha');await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');
  await answer('Which pet should my hunter use in WoW Forever');
  await answer('This is for wow forever, not retail');
  const second=await latest();assert.match(second.prompt,/Which pet should my hunter use/,'Follow-up must include original pet question in actual outgoing main request');assert.match(second.prompt,/untrusted/i);assert.match(second.prompt,/This is for wow forever, not retail/);assert.doesNotMatch(JSON.stringify(second),/PRIVATE_NOTE_CANARY|PRIVATE_GOAL_CANARY/);
  assert.match(await page.locator('[data-conversation-notice]').innerText(),/recent messages/i);
  const chat=await page.locator('#chatlog').innerText(),beforeNav=await count();await navigate(page, "guide");await open();assert.equal(await page.locator('#chatlog').innerText(),chat);assert.equal(await count(),beforeNav);
  // Private edits and public observations neither insert their text nor reset the owner.
  let state=(await call('bootstrap')).state;const next=structuredClone(state);next.profiles[0].notes='EDITED_PRIVATE_CANARY';next.profiles[0].level=13;await call('saveState',next,state);await answer('Where next?');assert.match((await latest()).prompt,/Which pet should my hunter use/);assert.doesNotMatch(JSON.stringify(await latest()),/EDITED_PRIVATE/);
  const verbatim='  Where next, exactly?\n  ';await answer(verbatim);assert.ok((await latest()).prompt.endsWith(verbatim),'Typed current question must remain verbatim, including surrounding whitespace');
  const boundaryQuestion=' '.repeat(1000)+'Where should I level after this quest?';
  const boundaryIndex=await send(boundaryQuestion);const boundaryReply='Synthetic Forever answer '+(boundaryIndex+1);
  await page.waitForFunction(reply=>document.querySelector('[data-question-recovery]')||document.querySelector('#chatlog .message.assistant:last-child')?.textContent.includes(reply),boundaryReply);
  assert.equal(await page.locator('[data-question-recovery]').count(),0,'Valid original question with 1000 leading spaces must deliver its completed answer');
  await done(boundaryIndex);assert.ok((await latest()).prompt.endsWith(boundaryQuestion),'Full outgoing question must preserve the whitespace prefix');
  const boundedDraft=await call('memoryDraft','Alpha');assert.equal(boundedDraft.question,boundaryQuestion.trimStart());assert.match(await page.locator('[data-memory-review]').innerText(),/Where should I level after this quest/);
  await answer('Continue after the whitespace-prefixed question');const recent=(await latest()).prompt.split('\n').find(line=>line.startsWith('[{'));assert.equal(JSON.parse(recent).at(-1).question,boundaryQuestion,'Main history preserves the complete original question');
  await page.screenshot({path:path.join(capture,'conversation-full.png'),fullPage:true});
  // Same IDs restored/imported/root changed are explicit process epochs.
  for(const reason of ['source-root','import','restore','reset']){
   await app.evaluate((_e,reason)=>conversationFixture.context.invalidate(reason),reason);await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');await answer('Fresh '+reason+' question');assert.doesNotMatch((await latest()).prompt,/Which pet should my hunter use/);
  }
  await page.getByLabel('Use my active character',{exact:true}).uncheck();await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');assert.equal(await page.locator('#chatlog').innerText(),'');await answer('Sharing off question');assert.doesNotMatch((await latest()).prompt,/Fresh reset question/);
  // Save an explicitly reviewed synthetic private exchange, select it anew, then omit it.
  await call('clearConversation');await answer('SAVED_PRIVATE_CANARY quest');const draft=await call('memoryDraft','Alpha');await call('saveMemory',{profileId:'Alpha',responseId:draft.responseId});await page.getByRole('button',{name:'Refresh memory',exact:true}).click();
  const select=page.locator('[data-memory-select]').first();await select.waitFor();await select.check();
  // Checking memory changes the conversation scope. The pointer guard can defer
  // the repaint that replaces the composer, so wait for the old chat to clear
  // before filling the question into the new composer.
  await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');
  await answer('Use selected memory');assert.match((await latest()).prompt,/SAVED_PRIVATE_CANARY/);assert.equal(await select.isChecked(),false);
  await answer('Ordinary following question');assert.doesNotMatch((await latest()).prompt,/SAVED_PRIVATE_CANARY|MEMORY_DERIVED_CANARY/);assert.equal(await page.locator('#chatlog').getByText('MEMORY_DERIVED_CANARY',{exact:true}).count(),0);
  // Clear in-flight, Stop/edit/retry, and late success cannot reinsert old work.
  const heldClear=await pending(await send('HOLD clear quest'));await page.getByRole('button',{name:'Clear conversation',exact:true}).click();await idle();assert.equal(await page.locator('#chatlog').innerText(),'');assert.equal(await call('memoryDraft','Alpha'),null);await app.evaluate((_e,i)=>conversationFixture.requests[i].resolve('LATE_CLEAR_CANARY'),heldClear);
  const heldStop=await pending(await send('HOLD stop quest'));await page.getByRole('button',{name:'Stop response',exact:true}).click();await page.getByRole('button',{name:'Edit question',exact:true}).click();assert.equal(await field.inputValue(),'HOLD stop quest');await answer('Recovered quest');await app.evaluate((_e,i)=>conversationFixture.requests[i].resolve('LATE_STOP_CANARY'),heldStop);assert.doesNotMatch((await latest()).prompt,/HOLD stop quest|LATE_/);
  await send('FAIL quest');await page.getByRole('button',{name:'Edit question',exact:true}).waitFor();assert.match(await page.locator('#chatlog').innerText(),/Recovered quest/);
  // Physical input hold preserves the original node; completion preserves newer draft/caret.
  await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(984,635));
  await field.fill('HOLD physical quest');const submit=page.getByRole('button',{name:'Send question',exact:true});await submit.focus();await page.evaluate(()=>{window.heldConversationSend=document.querySelector('#chat-form [type=submit]');});const beforeHeld=await count();await page.keyboard.down('Enter');
  await admitted(beforeHeld,4000);
  assert.deepEqual(await page.evaluate(()=>[heldConversationSend.isConnected,heldConversationSend===document.querySelector('#chat-form [type=submit]')]),[true,true]);await page.keyboard.up('Enter');await pending(beforeHeld);await page.getByRole('button',{name:'Stop response',exact:true}).click();await field.fill('New editable draft');await field.evaluate(n=>{window.originalConversationField=n;n.focus();n.setSelectionRange(4,9);});await app.evaluate((_e,i)=>conversationFixture.requests[i].resolve('LATE_PHYSICAL_CANARY'),beforeHeld);
  assert.deepEqual(await field.evaluate(n=>[n===originalConversationField,n.isConnected,document.activeElement===n,n.selectionStart,n.selectionEnd]),[true,true,true,4,9]);
  await page.screenshot({path:path.join(capture,'conversation-984x635.png'),fullPage:true});
  const sendsBeforeKeys=await count();await field.press('Shift+Enter');assert.equal(await count(),sendsBeforeKeys);await field.evaluate(n=>{n.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}));n.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true,isComposing:true}));n.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}));});assert.equal(await count(),sendsBeforeKeys);
  // Character away/back, provider and reload boundaries clear both presentation and wire history.
  for(const id of ['Beta','Alpha']){await page.getByLabel('Active character',{exact:true}).selectOption(id);await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');await answer('Quest for '+id);assert.doesNotMatch((await latest()).prompt,/Recovered quest|physical quest/);}
  await call('saveProvider',{provider:'ollama',model:'fixture-two',endpoint:'http://127.0.0.1:11434',authMode:'api'});await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');await page.reload();await open();assert.equal(await page.locator('#chatlog').innerText(),'');await answer('Reloaded quest');assert.equal((await latest()).prompt,'Reloaded quest');
  // Exercise actual same-ID replacement transactions, including late in-flight replies.
  await app.evaluate(({dialog})=>{dialog.showMessageBox=async()=>({response:1});});
  const point=(await call('checkpointNow')).points[0];
  const restoreHeld=await pending(await send('HOLD actual restore'));
  const preview=await call('previewCheckpoint',point.id);const restored=await call('restoreCheckpoint',{id:preview.id,sha256:preview.sha256});assert.equal(restored.activeProfileId,'Alpha');
  await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');await app.evaluate((_e,i)=>conversationFixture.requests[i].resolve('LATE_RESTORE_CANARY'),restoreHeld);
  await answer('After actual restore');assert.equal((await latest()).prompt,'After actual restore');
  const backup=path.join(dir,'synthetic-backup.json');await fs.writeFile(backup,JSON.stringify((await call('bootstrap')).state));
  await app.evaluate(({dialog},backup)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[backup]});},backup);
  const importHeld=await pending(await send('HOLD actual import'));const imported=await call('importData');assert.equal(imported.activeProfileId,'Alpha');
  await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');await app.evaluate((_e,i)=>conversationFixture.requests[i].resolve('LATE_IMPORT_CANARY'),importHeld);
  await answer('After actual import');assert.equal((await latest()).prompt,'After actual import');
  const resetHeld=await pending(await send('HOLD actual reset'));const reset=await call('resetData');assert.deepEqual(reset.profiles,[]);
  await page.waitForFunction(()=>document.querySelector('#chatlog')?.textContent==='');await app.evaluate((_e,i)=>conversationFixture.requests[i].resolve('LATE_RESET_CANARY'),resetHeld);assert.equal(await call('memoryDraft',null),null);
  const ipcChecks=await app.evaluate(async({ipcMain,BrowserWindow})=>{const win=BrowserWindow.getAllWindows()[0],event={sender:win.webContents,senderFrame:win.webContents.mainFrame};const rejects=async(name,e,...args)=>{try{await ipcMain._invokeHandlers.get('backstage:'+name)(e,...args);return false;}catch{return true;}};return [await rejects('clearConversation',event,'extra'),await rejects('askCompanion',event,{},{}),await rejects('askCompanion',event,{provider:'ollama',prompt:'q',shareProfile:true,history:[]}),await rejects('clearConversation',{sender:{},senderFrame:{}})];});assert.ok(ipcChecks.every(Boolean));
  await fs.writeFile(path.join(capture,'requests.json'),JSON.stringify(await app.evaluate(()=>conversationFixture.requests.map(({input})=>({prompt:input.prompt,context:input.context}))),null,2));
  console.log('Conversation actual Electron PASS: original/correction continuity, navigation, scope/privacy, lifecycle epochs, Clear/Stop/retry, late text, physical controls/caret, keyboard, exact IPC contract. Captures: '+capture);
 }finally{clearTimeout(watchdog);if(app)await app.close().catch(()=>{});const real=await fs.realpath(dir);assert.equal(path.dirname(real).toLowerCase(),root.toLowerCase());assert.ok(path.basename(real).startsWith('forever-conversation-'));await fs.rm(real,{recursive:true,force:true});}
})().catch(error=>{console.error(error);process.exitCode=1;});
