"use strict";
const { navigate } = require("./player-navigation.cjs");
// Real trusted Electron handlers; dialogs and all side effects use synthetic fixtures.
const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises"), syncFs = require("node:fs"), path = require("node:path"), os = require("node:os"), assert = require("node:assert/strict");
const { assertSelectContrast } = require("./select-contrast.cjs");
const { testWindow, launch: launchElectron } = require("./test-window.cjs");
const {selectCurrentText,currentControlState}=require("./selection-fixture.cjs");
const { defaultState } = require("../src/core/validation.cjs");
const { serializePartyPlan } = require("../src/core/party.cjs");
function shortPath(target) {
  const script = `Add-Type -TypeDefinition 'using System; using System.Text; using System.Runtime.InteropServices; public static class BfPartyShortPath { [DllImport("kernel32.dll", CharSet=CharSet.Unicode)] public static extern uint GetShortPathName(string path, StringBuilder result, uint length); }'; $buffer = New-Object System.Text.StringBuilder 4096; $length = [BfPartyShortPath]::GetShortPathName($env:BF_PARTY_ALIAS_PATH,$buffer,4096); if ($length -eq 0 -or $length -ge 4096) { throw 'Short path unavailable' }; $buffer.ToString()`;
  const alias = require("node:child_process").execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", script], { env: { ...process.env, BF_PARTY_ALIAS_PATH: target }, encoding: "utf8", timeout: 15000 }).trim();
  assert.notEqual(alias.toLowerCase(), target.toLowerCase()); assert.match(alias, /~\d/); assert.equal(syncFs.statSync(alias).ino, syncFs.statSync(target).ino); return alias;
}
(async () => {
  const tempRoot = await fs.realpath(os.tmpdir()), dir = await fs.mkdtemp(path.join(tempRoot, "forever-party-ui-")); let app;
  const watchdog = setTimeout(() => { console.error("Party fixture exceeded 100 seconds"); process.exitCode = 1; app?.process().kill(); }, 180000);
  try {
    const normalData = path.join(dir, "synthetic-user-data"); await fs.mkdir(normalData); const data = process.argv.includes("--short-path") ? shortPath(normalData) : normalData;
    const shared = path.join(dir, "shared.json"), backup = path.join(dir, "backup.json");
    const p = id => ({ id, name: id==="Alpha"?"Aeralyn":"Vaelric", realm: "PRIVATE_REALM", className: id==="Alpha"?"Hunter":"Mage", faction:id==="Alpha"?"Alliance":"Horde", level: 12, notes: "PRIVATE_NOTE", goals: [{ id: "g", text: "PRIVATE_GOAL", done: false }], source: { kind: "wow-addon", id: `PRIVATE_SOURCE_${id}`, updatedAt: "2026-11-09T00:00:00.000Z" }, readiness: { equipment: [], bags: { free: 2, total: 20 } } });
    const initial = { ...defaultState(), onboarded: true, profiles: [p("Alpha"), p("Beta")], activeProfileId: "Alpha", followGameCharacter: false };
    await fs.writeFile(path.join(data, "state.json"), JSON.stringify(initial));
    async function launch() {
      app = await launchElectron(electron, { args: [path.join(__dirname, "..")], env: { ...process.env, BF_USER_DATA: data }, timeout: 20000 });
      await app.evaluate(({ app, dialog }, { shared, backup }) => {
        const load = process.getBuiltinModule("node:module").createRequire(process.getBuiltinModule("node:path").join(app.getAppPath(), "package.json"));
        globalThis.partyFixture = { shared, backup, open: shared, save: shared, launches: 0, inference: 0, canceled: false, hold: false };
        const { GameRuntime } = load("./src/core/game-runtime.cjs"); GameRuntime.prototype.probe = async () => ({ state: "not-running", checkedAt: null, launchAvailable: false }); GameRuntime.prototype.launch = async () => { partyFixture.launches++; throw Error("Fixture blocks launch"); };
        load("./src/core/providers.cjs").ask = async () => { partyFixture.inference++; throw Error("Fixture blocks inference"); };
        load("./src/core/claude.cjs").status = async () => ({ installed: false, loggedIn: false });
        dialog.showMessageBox = async () => ({ response: 1 });
        const respond = save => ({ canceled: partyFixture.canceled, ...(save ? { filePath: partyFixture.save } : { filePaths: [partyFixture.open] }) });
        dialog.showSaveDialog = async () => partyFixture.hold ? new Promise(resolve => partyFixture.release = () => resolve(respond(true))) : respond(true);
        dialog.showOpenDialog = async () => partyFixture.hold ? new Promise(resolve => partyFixture.release = () => resolve(respond(false))) : respond(false);
      }, { shared, backup });
      const page = await testWindow(app); page.setDefaultTimeout(10000); return page;
    }
    let page = await launch();
    const call = (method, ...args) => page.evaluate(({ method, args }) => window.backstage[method](...args), { method, args });
    await page.evaluate(()=>localStorage.setItem("bf-setup-v4","complete"));await page.reload();
    const evidence=path.resolve("work/party-ui",new Date().toISOString().replace(/[:.]/g,"-"));await fs.mkdir(evidence,{recursive:true});
    const capture=async name=>{await page.evaluate(()=>{scrollTo(0,0);document.querySelector('.main')?.scrollTo(0,0);document.getElementById('toast').className='';});await page.screenshot({path:path.join(evidence,`${process.argv.includes('--short-path')?'short-':''}${name}.png`),fullPage:true});};
    const current=async()=>(await call("bootstrap")).state;
    const until=condition=>app.evaluate(async(_e,condition)=>{const end=Date.now()+6000;while(!Function(`return (${condition})`)()){if(Date.now()>end)throw Error("Fixture wait: "+condition);await new Promise(r=>setTimeout(r,10));}},condition);
    const party=async()=>{await navigate(page, "party");await page.waitForFunction(()=>document.querySelector('[data-party-create]')?.disabled===false);};
    const company=async()=>{await navigate(page, "company");await page.locator('[data-company]').waitFor();};
    const share=async(index=0)=>{await company();await page.locator('[data-company-share]').nth(index).click();await page.getByLabel('Portable plan title',{exact:true}).waitFor();};
    const refreshFacts=async(id='Alpha')=>{
      await app.evaluate(()=>partyFixture.freshFacts=true);
      await page.evaluate(async id=>{const p=state.profiles.find(p=>p.id===id);p.source={...p.source,updatedAt:new Date(Date.parse(p.source.updatedAt)+1000).toISOString()};p.readiness={...p.readiness,bags:{free:7,total:20}};await Party.refresh();},id);
    };
    await app.evaluate(({ipcMain})=>{
      partyFixture.counts={};partyFixture.requests=[];partyFixture.readers=[];
      for(const kind of ['partyBrief','partyPreview','createPartyJourney','commitPartyPlan','exportPartyPlan','importPartyPlan']){
        const original=ipcMain._invokeHandlers.get('backstage:'+kind);ipcMain.removeHandler('backstage:'+kind);ipcMain.handle('backstage:'+kind,async(...args)=>{
          partyFixture.counts[kind]=(partyFixture.counts[kind]||0)+1;partyFixture.requests.push({kind,input:args[1]});
          if(partyFixture.fail===kind){partyFixture.fail=null;throw Error('Synthetic failure');}
          const rejectPreview=kind==='partyPreview'&&partyFixture.rejectPreview,rejectFacts=kind==='partyBrief'&&partyFixture.rejectFacts;
          const result=await original(...args);
          if(kind==='partyBrief'&&partyFixture.freshFacts){result.bags={known:true,free:7,total:20};result.source.savedAt='2026-11-09T00:00:01.000Z';}
          if(partyFixture.holdKind===kind)await new Promise(r=>partyFixture.releaseKind=r);
          if(rejectPreview)throw Error('Synthetic held preview rejection');
          if(kind==='partyBrief'&&partyFixture.holdRead)await new Promise(r=>partyFixture.readers.push(r));
          if(kind==='partyBrief')partyFixture.factsSettled=(partyFixture.factsSettled||0)+1;
          if(rejectFacts)throw Error('Synthetic held facts rejection');
          return result;
        });
      }
    });
    await navigate(page,'party');assert.equal(await page.getByRole('button',{name:'Party',exact:true}).count(),1,'Party navigation exists');await party();
    const invite = page.locator("[data-party-invite]");
    await invite.locator("summary").click();
    await invite.locator("[data-invite-activity]").selectOption("1");
    await invite.locator("[data-invite-time]").selectOption("15");
    assert.equal(await invite.locator("[data-invite-preview]").innerText(),"Anyone up for gathering? I have about 15 minutes.");
    await page.evaluate(()=>{
      window.beforeInviteLink=window.LiveLink;
      window.LiveLink={...window.LiveLink,status:()=>({signal:"live",liveProfileId:state.activeProfileId,
        frame:{combat:false,dead:false},questPreview:{entries:[
          {title:"Ready to hand in",complete:true},{title:"The <Long> Road",complete:false}
        ]}})};
      window.dispatchEvent(new Event("bf-live-status"));
    });
    await invite.locator("[data-invite-activity]").selectOption("quest",{timeout:6000});
    assert.equal(await invite.locator("[data-invite-preview]").innerText(),"Anyone up for the quest “The <Long> Road”? I have about 15 minutes.");
    assert.equal(await invite.locator("long").count(),0);
    await invite.evaluate(el=>el.scrollIntoView({block:"center"}));
    assert.equal(await invite.locator("summary").evaluate(n=>getComputedStyle(n).color),"rgb(82, 52, 20)");
    await invite.screenshot({path:path.join(evidence,"partner-invitation.png")});
    await page.evaluate(()=>{
      window.LiveLink=window.beforeInviteLink;
      delete window.beforeInviteLink;
      window.dispatchEvent(new Event("bf-live-status"));
    });
    assert.doesNotMatch(await invite.innerText(),/Long|Ready to hand in/);
    await invite.locator("[data-team-start]").click();
    const session=page.locator("[data-team-up]");
    assert.match(await session.innerText(),/15 min left/);
    await session.locator("[data-team-next]").click();
    assert.match(await session.innerText(),/materials/);
    for(const route of ["now","world-map"]){
      await navigate(page,route);
      assert.match(await session.innerText(),/materials/);
    }
    await session.screenshot({path:path.join(evidence,"team-up.png")});
    await session.locator("[data-team-end]").click();
    assert.equal(await session.innerText(),"");
    const recap=page.locator("[data-team-recap]");
    assert.match(await recap.innerText(),/Team-up recap/);
    await recap.locator("[data-dismiss-recap]").click();
    assert.equal(await recap.innerText(),"");
    await party();
    if(await invite.evaluate(el=>el.open))await invite.locator("summary").click();
    await page.evaluate(()=>document.querySelector('.main').scrollTo(0,0));
    assert.equal(await page.locator('.party-role-art svg').count(),4,'Each role has its own illustrated insignia');assert.match(await page.locator('[data-party]').innerText(),/Equipment.*Known empty/s);assert.match(await page.locator('.party-source').innerText(),/saved|addon/i);
    assert.equal(await page.getByLabel('Your chosen role',{exact:true}).inputValue(),'unspecified');await capture('alliance-full');
    const helpInk = await page.locator(".party-cooperation-help summary").evaluate(node =>
      getComputedStyle(node).color.match(/\d+/g).slice(0, 3).map(Number));
    assert.ok(Math.max(...helpInk) <= 110, "Quest together has dark ink on parchment");
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1000,700));await page.evaluate(()=>document.querySelector('.main').scrollTo(0,0));
    await capture('alliance-compact');assert.ok(await page.locator('[data-party] .ph-sub').evaluate(n=>n.getBoundingClientRect().height>0&&n.getBoundingClientRect().bottom<=n.closest('.page-hero').getBoundingClientRect().bottom),'Hero character identity remains visible');let box=await page.locator('[data-party-create]').boundingBox();console.log('compact action',box);assert.ok(box.y>=0&&box.y+box.height<=700,'Compact primary action is visible');await assertSelectContrast(page);await capture('alliance-compact');
    const layoutEvidence=[];
    const measureLayout=async(name,firstAction)=>{
      const metrics=await page.evaluate(()=>{const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom};};return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,action:rect(document.querySelector('[data-party-create]')),hero:rect(document.querySelector('[data-party] .page-hero')),identity:rect(document.querySelector('[data-party] .ph-sub')),title:rect(document.querySelector('[data-party] .page-hero h1'))};});
      assert.ok(metrics.scrollWidth<=metrics.width,`${name}: no horizontal overflow`);
      for(const text of [metrics.identity,metrics.title])assert.ok(text.y>=metrics.hero.y&&text.bottom<=metrics.hero.bottom&&text.x>=metrics.hero.x&&text.right<=metrics.hero.right,`${name}: hero title/identity are not clipped`);
      if(firstAction)assert.ok(metrics.action.y>=0&&metrics.action.bottom<=metrics.height,`${name}: primary action fits the actual viewport`);
      await assertSelectContrast(page,name);layoutEvidence.push({name,...metrics});
      await fs.writeFile(path.join(evidence,`${name}.png`),Buffer.from(await app.evaluate(async({BrowserWindow})=>(await BrowserWindow.getAllWindows()[0].webContents.capturePage()).toPNG().toString('base64')),'base64'));
    };
    await measureLayout('party-compact-native',true);
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(1440,960));await page.waitForFunction(()=>innerWidth===1440&&innerHeight===960);await page.evaluate(()=>document.querySelector('.main').scrollTo(0,0));await measureLayout('party-full-native',false);await page.locator('[data-party-create]').scrollIntoViewIfNeeded();await measureLayout('party-full-action-native',true);
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setContentSize(984,635));await page.waitForFunction(()=>innerWidth===984&&innerHeight===635);
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(2));await page.waitForFunction(()=>innerWidth===492);
    await measureLayout('party-200-native',false);await page.locator('[data-party-create]').scrollIntoViewIfNeeded();await measureLayout('party-200-action-native',true);
    await fs.writeFile(path.join(evidence,'party-layout-metrics.json'),JSON.stringify(layoutEvidence,null,2));console.log('Party native layout metrics',JSON.stringify(layoutEvidence));
    await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].webContents.setZoomFactor(1));await page.waitForFunction(()=>innerWidth===984);await page.evaluate(()=>document.querySelector('.main').scrollTo(0,0));
    // R1: real keyboard defaults retain semantic focus through root/region paints and held role reads.
    if(!process.argv.includes('--review-preview-only')){
      await app.evaluate(()=>partyFixture.holdRead=true);const tank=page.locator('[data-party-role="tank"]');await tank.focus();await page.keyboard.down('Space');await page.evaluate(()=>render());await page.keyboard.up('Space');await until('partyFixture.readers.length===1');
      await page.waitForFunction(()=>document.querySelector('[data-party-role="tank"]')?.getAttribute('aria-pressed')==='true');
      assert.equal((await currentControlState(page,"[data-party] [data-party-role=\"tank\"]")).focused,true,'Space role activation keeps focus on Tank after paint');
      await page.keyboard.press('Tab');assert.equal((await currentControlState(page,"[data-party] [data-party-role=\"healer\"]")).focused,true,'Tab naturally continues to Healer');
      await page.keyboard.down('Enter');await page.evaluate(()=>render());await page.keyboard.up('Enter');await until('partyFixture.readers.length===2');await page.waitForFunction(()=>document.querySelector('[data-party-role="healer"]')?.getAttribute('aria-pressed')==='true');assert.equal((await currentControlState(page,"[data-party] [data-party-role=\"healer\"]")).focused,true,'Enter role activation keeps focus on Healer');
      await page.keyboard.press('Tab');assert.equal((await currentControlState(page,"[data-party] [data-party-role=\"damage\"]")).focused,true);await app.evaluate(()=>{partyFixture.holdRead=false;partyFixture.readers.splice(0).forEach(r=>r());});await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);assert.equal((await currentControlState(page,"[data-party] [data-party-role=\"damage\"]")).focused,true,'Settled read never steals newer role focus');
      await page.getByLabel('Your chosen role',{exact:true}).selectOption('unspecified');await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);
    }
    // Native select waits for the matching role brief; stale DOM clicks cannot submit old intent.
    await app.evaluate(()=>partyFixture.holdRead=true);const select=page.getByLabel('Your chosen role',{exact:true});await select.click();await page.keyboard.press('ArrowDown');await page.keyboard.press('Enter');await until('partyFixture.readers.length>0');
    assert.equal(await select.inputValue(),'tank');assert.equal(await page.locator('[data-party-create]').isDisabled(),true);
    await page.locator('[data-party-create]').evaluate(n=>n.dispatchEvent(new MouseEvent('click',{bubbles:true})));assert.equal((await current()).journeys.length,0);
    await app.evaluate(()=>{partyFixture.holdRead=false;partyFixture.readers.splice(0).forEach(r=>r());});await page.waitForFunction(()=>document.querySelector('[data-party-create]')?.disabled===false);
    // Shared guard preserves a physical held button across an acknowledged root paint.
    await app.evaluate(({ipcMain})=>{const save=ipcMain._invokeHandlers.get('backstage:saveState');ipcMain.removeHandler('backstage:saveState');ipcMain.handle('backstage:saveState',async(...args)=>{const result=await save(...args);if(partyFixture.holdSave)await new Promise(r=>partyFixture.releaseSave=r);return result;});partyFixture.holdSave=true;});
    await page.evaluate(()=>{autosaveQueue=autosaveQueue.then(()=>persist(editedState(n=>{n.profiles[0].notes='PRIVATE QUEUED NOTE';})));});await until('Boolean(partyFixture.releaseSave)');
    let add=page.locator('[data-party-create]');await add.scrollIntoViewIfNeeded();box=await add.boundingBox();await add.evaluate(n=>window.heldPartyButton=n);await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();
    await app.evaluate(()=>{partyFixture.holdSave=false;partyFixture.releaseSave();});await page.evaluate(()=>autosaveQueue);await page.evaluate(()=>render());assert.ok(await add.evaluate(n=>n===window.heldPartyButton));await page.mouse.up();
    await page.locator('[data-company-journey]').waitFor();let savedNow=await current();assert.equal(savedNow.journeys.length,1);assert.equal(savedNow.followGameCharacter,false);assert.match(savedNow.journeys[0].steps[0].text,/tank/i);assert.ok(savedNow.journeys[0].steps.every(s=>s.profileId==='Alpha'&&!s.done&&!s.quest&&!s.observed));
    assert.equal(await app.evaluate(()=>partyFixture.counts.createPartyJourney),1);
    // R2: terminal current preview failure clears Loading and supports deliberate retry.
    if(!process.argv.includes('--review-focus-only')){
      for(const rejectFacts of [false,true]){
        await app.evaluate((_e,rejectFacts)=>{partyFixture.fail='partyPreview';partyFixture.holdRead=true;partyFixture.rejectFacts=rejectFacts;},rejectFacts);await company();await page.locator('[data-company-share]').first().click();await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('heading',{name:'Opening your portable preview…',exact:true}).count(),0,'Rejected preview leaves no permanent Opening panel');
        await page.waitForFunction(()=>document.activeElement===document.querySelector('[data-party-preview-retry]'));await until('partyFixture.readers.length>0');const settled=await app.evaluate(()=>partyFixture.factsSettled||0);await app.evaluate(()=>{partyFixture.holdRead=false;partyFixture.readers.splice(0).forEach(r=>r());});await until('partyFixture.factsSettled>'+settled);if(!rejectFacts)await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);else await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
        assert.equal(await page.getByRole('alert').count(),1,'Late facts completion preserves the newer preview failure');assert.equal(await page.locator('[data-party-preview-retry]').count(),1,'Late facts completion preserves explicit preview recovery');assert.equal((await currentControlState(page,"[data-party] [data-party-preview-retry]")).focused,true,'Late facts completion preserves focused preview Retry');assert.doesNotMatch(await page.getByRole('alert').innerText(),/expedition facts/);
      }
      await app.evaluate(()=>partyFixture.rejectFacts=false);await page.keyboard.down('Enter');await page.evaluate(()=>render());await page.keyboard.up('Enter');await page.getByLabel('Portable plan title',{exact:true}).waitFor();await page.getByRole('button',{name:'Close preview',exact:true}).click();
      // A rejected obsolete request cannot clear a newer import's pending/editor state.
      await app.evaluate(()=>{partyFixture.holdKind='partyPreview';partyFixture.rejectPreview=true;partyFixture.releaseKind=null;});await company();await page.locator('[data-company-share]').first().click();await until('Boolean(partyFixture.releaseKind)');await page.getByRole('button',{name:'Cancel preview',exact:true}).click();
      await app.evaluate(()=>{partyFixture.hold=true;partyFixture.release=null;partyFixture.holdKind=null;partyFixture.rejectPreview=false;});await page.getByRole('button',{name:'Import plan',exact:true}).click();await until('Boolean(partyFixture.release)');await app.evaluate(()=>partyFixture.releaseKind());await page.evaluate(()=>new Promise(r=>setTimeout(r,30)));assert.equal(await page.getByRole('heading',{name:'Opening your portable preview…',exact:true}).count(),1);assert.equal(await page.locator('[data-party-import]').isDisabled(),true,'Old rejection does not settle a new pending editor');await app.evaluate(()=>{partyFixture.hold=false;partyFixture.release();});
      // The fixture has not exported a file yet, so the deliberate import fails normally.
      await page.getByRole('alert').waitFor();assert.equal(await page.getByRole('heading',{name:'Opening your portable preview…',exact:true}).count(),0);
    }
    // An ordinary facts update must not retire a still-current preview response.
    await app.evaluate(()=>{partyFixture.holdKind='partyPreview';partyFixture.releaseKind=null;});
    await company();await page.locator('[data-company-share]').first().click();await until('Boolean(partyFixture.releaseKind)');
    await refreshFacts();assert.equal(await page.locator('[data-party-import]').isDisabled(),true,'A facts read preserves preview operation ownership');
    await app.evaluate(()=>{partyFixture.holdKind=null;partyFixture.releaseKind();});await page.getByLabel('Portable plan title',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Close preview',exact:true}).click();
    await app.evaluate(()=>partyFixture.holdRead=true);await share();await until('partyFixture.readers.length>0');await page.waitForFunction(()=>document.activeElement===document.querySelector('[data-party-field="title"]'));assert.equal(await page.getByLabel('Portable plan title',{exact:true}).inputValue(),'Shared adventure plan');assert.match(await page.locator('[data-party-editor]').innerText(),/personal information/i);assert.equal(await page.locator('[data-party-editor] textarea').count(),5);
    // A facts read also cannot erase a newer editor validation error or its focused recovery.
    await page.getByLabel('Portable plan title',{exact:true}).fill('');await page.getByRole('button',{name:'Save reviewed plan file',exact:true}).focus();await page.keyboard.press('Space');await page.getByRole('alert').filter({hasText:'nonblank'}).waitFor();await app.evaluate(()=>{partyFixture.holdRead=false;partyFixture.readers.splice(0).forEach(r=>r());});await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);assert.equal(await page.getByRole('alert').filter({hasText:'nonblank'}).count(),1);assert.equal(await page.getByLabel('Portable plan title',{exact:true}).inputValue(),'');assert.equal((await currentControlState(page,"[data-party-editor] [data-party-save]")).focused,true);
    const inert='<img src=x onerror="window.PARTY_EXECUTED=true"> $() https://example.invalid';await page.getByLabel('Portable step 1',{exact:true}).fill(inert);await page.getByLabel('Portable plan title',{exact:true}).fill('Reviewed expedition');
    const step=page.getByLabel('Portable step 1',{exact:true});await selectCurrentText(page,{selector:'[data-party-field="0"]',value:inert,start:2,end:9,focus:true,capture:'heldPartyDraft'});await page.evaluate(()=>render());assert.equal(await step.inputValue(),inert);assert.deepEqual(await page.evaluate(()=>{const n=document.querySelector('[data-party-field="0"]');return [n.value,n===document.activeElement,n.selectionStart,n.selectionEnd];}),[inert,true,2,9]);assert.equal(await page.evaluate(()=>window.PARTY_EXECUTED),undefined);assert.equal(await page.locator('[data-party-editor] img').count(),0);await capture('review-preview');
    for(const id of ['Alpha','Beta']){
      await refreshFacts(id);
      assert.equal(await page.locator('[data-party-editor]').count(),1,'Ordinary facts must keep the reviewed portable editor');
      assert.equal(await step.inputValue(),inert);assert.equal(await page.getByLabel('Portable plan title',{exact:true}).inputValue(),'Reviewed expedition');
      assert.deepEqual(await page.evaluate(()=>{const n=document.querySelector('[data-party-field="0"]');return [n.value,n===document.activeElement,n.selectionStart,n.selectionEnd];}),[inert,true,2,9]);
      assert.match(await page.locator('.party-facts').innerText(),/7 \/ 20 slots free/,'Fresh facts still paint beside the retained editor');
    }
    console.log('Final R1: ordinary selected/unrelated facts preserve dirty portable title/step, exact focus/range and editor; current held preview survives with fresh facts PASS');
    await page.getByRole('button',{name:'Remove portable step 5',exact:true}).focus();await page.keyboard.down('Space');await page.evaluate(()=>render());await page.keyboard.up('Space');await page.waitForFunction(()=>document.querySelectorAll('[data-party-editor] textarea').length===4);await page.waitForFunction(()=>document.activeElement===document.querySelector('[data-party-field="3"]'));await page.keyboard.press('Tab');assert.equal((await currentControlState(page,"[data-party-editor] [data-party-remove=\"3\"][aria-label=\"Remove portable step 4\"]")).focused,true,'Removed last line focuses the neighboring text; Tab continues naturally');await page.evaluate(()=>render());
    // Hold a real facts reply across resolving the idle action. Its completed
    // paint legitimately replaces that handle; current semantic focus must win.
    await app.evaluate(()=>{if(partyFixture.readers.length)throw Error('Earlier Party read is still held');partyFixture.holdRead=true;});
    await page.evaluate(()=>{const p=state.profiles.find(p=>p.id===state.activeProfileId);p.source={...p.source,updatedAt:new Date(Date.parse(p.source.updatedAt)+1000).toISOString()};window.partyCurrentFocusRead=Party.refresh();});
    await until('partyFixture.readers.length===1');
    const resolvedNeighbor=await page.getByRole('button',{name:'Remove portable step 4',exact:true}).elementHandle();
    assert.ok(resolvedNeighbor,'The exact neighboring remove action exists before the held reply');
    await app.evaluate(()=>{partyFixture.holdRead=false;partyFixture.readers.splice(0).forEach(r=>r());});
    await page.evaluate(()=>window.partyCurrentFocusRead);
    assert.equal(await resolvedNeighbor.evaluate(n=>n.isConnected),false,'The held real facts reply replaced the resolved idle action');
    assert.equal(await resolvedNeighbor.evaluate(n=>document.activeElement===n),false,'An obsolete resolved action cannot describe current semantic focus');
    assert.equal((await currentControlState(page,'[data-party-editor] [data-party-remove="3"][aria-label="Remove portable step 4"]')).focused,true,'Root paint restores the neighboring remove action');
    await resolvedNeighbor.dispose();
    console.log('PASS: real held Party facts reply replaces the obsolete neighboring action; exact current semantic focus remains owned.');
    if(process.argv.includes('--current-focus-only'))return;
    // Canceled save keeps reviewed content. Actual fake-dialog save contains title/text only.
    await app.evaluate(()=>partyFixture.canceled=true);await page.getByRole('button',{name:'Save reviewed plan file',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-party-save]')?.disabled);assert.equal(await step.inputValue(),inert);await page.waitForFunction(()=>document.activeElement===document.querySelector('[data-party-save]'));await app.evaluate(()=>{partyFixture.hold=true;partyFixture.release=null;});await page.getByRole('button',{name:'Save reviewed plan file',exact:true}).focus();await page.keyboard.down('Space');await page.evaluate(()=>render());await page.keyboard.up('Space');await until('Boolean(partyFixture.release)');await step.focus();await refreshFacts();await page.evaluate(()=>render());await app.evaluate(()=>{partyFixture.hold=false;partyFixture.release();});await page.waitForFunction(()=>!document.querySelector('[data-party-save]')?.disabled);assert.equal((await currentControlState(page,"[data-party-editor] [data-party-field=\"0\"]")).focused,true,'Settled disabled action never steals newer editor focus');await app.evaluate(()=>partyFixture.canceled=false);
    await page.getByRole('button',{name:'Save reviewed plan file',exact:true}).focus();await page.keyboard.press('Space');await page.waitForFunction(()=>!document.querySelector('[data-party-save]')?.disabled);await page.waitForFunction(()=>document.activeElement===document.querySelector('[data-party-save]'));await page.keyboard.press('Tab');assert.equal((await currentControlState(page,"[data-party] .party-details summary")).focused,true,'Settled Save retains focus and Tab reaches the next disclosure');const portable=JSON.parse(await fs.readFile(shared,'utf8'));assert.deepEqual(Object.keys(portable).sort(),['format','steps','title','version']);assert.equal(portable.title,'Reviewed expedition');assert.equal(portable.steps[0].text,inert);assert.ok(portable.steps.every(s=>Object.keys(s).join()==='text'));assert.doesNotMatch(JSON.stringify(portable),/PRIVATE_|observed|profileId|quest|done/);
    // Closing explicitly retires an in-flight save dialog continuation.
    await app.evaluate(()=>{partyFixture.hold=true;partyFixture.release=null;});await page.getByRole('button',{name:'Save reviewed plan file',exact:true}).click();await until('Boolean(partyFixture.release)');await page.getByRole('button',{name:'Close preview',exact:true}).focus();await page.keyboard.down('Enter');await page.evaluate(()=>render());await page.keyboard.up('Enter');await page.waitForFunction(()=>!document.querySelector('[data-party-editor]'));await page.waitForFunction(()=>document.activeElement===document.querySelector('[data-party-import]'));await app.evaluate(()=>{partyFixture.hold=false;partyFixture.release();});await page.evaluate(()=>new Promise(r=>setTimeout(r,30)));assert.equal(await page.locator('[data-party-editor]').count(),0);
    // Import is preview-only, with explicit edited commit and fresh unassigned manual IDs.
    await page.getByRole('button',{name:'Import plan',exact:true}).click();await page.getByRole('button',{name:'Add reviewed plan to Plans',exact:true}).waitFor();assert.equal((await current()).journeys.length,1);await page.getByLabel('Portable plan title',{exact:true}).fill('Opened and reviewed');await page.getByRole('button',{name:'Add reviewed plan to Plans',exact:true}).click();await page.locator('[data-company-journey]').nth(1).waitFor();savedNow=await current();assert.equal(savedNow.journeys.length,2);const imported=savedNow.journeys[1];assert.equal(imported.title,'Opened and reviewed');assert.ok(imported.steps.every(s=>s.profileId===null&&!s.done&&!s.quest&&!s.observed&&!savedNow.journeys[0].steps.some(o=>o.id===s.id)));
    console.log('Party physical click/key/native role, held ack, exact share, dirty editor/selection, inert prose, save/cancel/read-only import/manual commit PASS');
    // Read and write failures retain drafts and offer deliberate retry.
    await party();await app.evaluate(()=>partyFixture.fail='createPartyJourney');await add.click();await page.getByRole('alert').waitFor();await capture('write-error');await add.click();await page.locator('[data-company-journey]').nth(2).waitFor();
    await party();await app.evaluate(()=>partyFixture.fail='partyBrief');await page.evaluate(()=>{Party.invalidate();render();});await page.getByRole('alert').waitFor();await capture('read-error');await app.evaluate(()=>partyFixture.fail='partyBrief');await page.getByRole('button',{name:'Retry expedition facts',exact:true}).focus();await page.keyboard.down('Enter');await page.evaluate(()=>render());await page.keyboard.up('Enter');await page.getByRole('alert').waitFor();await page.evaluate(()=>new Promise(r=>setTimeout(r,30)));assert.equal((await currentControlState(page,"[data-party] [data-party-retry]")).focused,true,'A failed facts retry retains its own keyboard focus');await page.getByRole('button',{name:'Retry expedition facts',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);assert.equal(await page.getByRole('alert').count(),0,'Successful facts Retry clears its own facts error');
    const disclosure=page.getByText('What you are wearing',{exact:true});await disclosure.scrollIntoViewIfNeeded();await disclosure.focus();await page.keyboard.down('Space');await page.evaluate(()=>render());await page.keyboard.up('Space');await page.waitForFunction(()=>document.querySelector('.party-details')?.open===true&&document.activeElement===document.querySelector('.party-details summary'));
    // Explicit Cancel retires a still-loading preview, including its delayed reply.
    await app.evaluate(()=>{partyFixture.holdKind='partyPreview';partyFixture.releaseKind=null;});await company();await page.locator('[data-company-share]').first().click();await until('Boolean(partyFixture.releaseKind)');await page.getByRole('button',{name:'Cancel preview',exact:true}).click();await app.evaluate(()=>{partyFixture.holdKind=null;partyFixture.releaseKind();});await page.waitForFunction(()=>!document.querySelector('[data-party-editor]'));await page.evaluate(()=>new Promise(r=>setTimeout(r,30)));assert.equal(await page.locator('[data-party-editor]').count(),0);
    // Late preview and native dialog do not reopen another page/character/editor.
    await app.evaluate(()=>{partyFixture.holdKind='partyPreview';partyFixture.releaseKind=null;});await company();await page.locator('[data-company-share]').first().click();await until('Boolean(partyFixture.releaseKind)');await navigate(page, "guide");await app.evaluate(()=>{partyFixture.holdKind=null;partyFixture.releaseKind();});await page.evaluate(()=>new Promise(r=>setTimeout(r,30)));assert.equal(await page.locator('[data-party-editor]').count(),0);assert.equal(await page.locator('.rail [aria-current="page"]').getAttribute('data-nav'),'guide');
    await party();await app.evaluate(()=>{partyFixture.hold=true;partyFixture.release=null;});await page.getByRole('button',{name:'Import plan',exact:true}).click();await until('Boolean(partyFixture.release)');await page.getByLabel('Active character',{exact:true}).selectOption('Beta');await app.evaluate(()=>{partyFixture.hold=false;partyFixture.release();});await page.waitForFunction(()=>document.querySelector('[data-party] .ph-sub')?.textContent.includes('Vaelric'));assert.equal(await page.locator('[data-party-editor]').count(),0);assert.equal(await page.getByLabel('Your chosen role',{exact:true}).inputValue(),'unspecified');await capture('horde-compact');await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(1440,1000));await capture('horde-full');
    // A held role action keeps its painted choice; a newer role read cannot retarget it.
    await page.getByLabel('Active character',{exact:true}).selectOption('Alpha');await page.waitForFunction(()=>document.querySelector('[data-party] .ph-sub')?.textContent.includes('Aeralyn'));await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);
    await page.locator('[data-party-create]').scrollIntoViewIfNeeded();const heldBox=await page.locator('[data-party-create]').boundingBox();await page.mouse.move(heldBox.x+heldBox.width/2,heldBox.y+heldBox.height/2);await page.mouse.down();
    const beforeHeldRole=(await current()).journeys.length;await page.evaluate(()=>{const n=document.querySelector('[data-party-role-select]');n.value='healer';n.dispatchEvent(new Event('change',{bubbles:true}));});await page.mouse.up();await page.waitForFunction(()=>document.querySelector('[data-party-create]')?.dataset.partyIntent.includes('healer')&&!document.querySelector('[data-party-create]').disabled);assert.equal((await current()).journeys.length,beforeHeldRole,'Held old role action cannot create the newly selected checklist');
    await page.getByLabel('Your chosen role',{exact:true}).selectOption('tank');await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);
    await page.getByLabel('Active character',{exact:true}).selectOption('Beta');await page.waitForFunction(()=>document.querySelector('[data-party] .ph-sub')?.textContent.includes('Vaelric'));await page.waitForFunction(()=>!document.querySelector('[data-party-create]')?.disabled);
    // Accepted backend write completes, but its held reply cannot navigate after selection.
    await app.evaluate(()=>{partyFixture.holdKind='createPartyJourney';partyFixture.releaseKind=null;});await add.click();await until('Boolean(partyFixture.releaseKind)');await page.getByLabel('Active character',{exact:true}).selectOption('Alpha',{noWaitAfter:true}).catch(()=>{});await app.evaluate(()=>{partyFixture.holdKind=null;partyFixture.releaseKind();});await page.waitForFunction(()=>document.querySelector('[data-party] .ph-sub')?.textContent.includes('Aeralyn'));assert.equal((await current()).journeys.length,4);assert.equal(await page.locator('[data-company]').count(),0);
    // A commit queued behind an accepted save is retired on navigation before dispatch.
    await party();await page.getByRole('button',{name:'Import plan',exact:true}).click();await page.getByRole('button',{name:'Add reviewed plan to Plans',exact:true}).waitFor();await app.evaluate(()=>partyFixture.holdSave=true);await page.evaluate(()=>{autosaveQueue=autosaveQueue.then(()=>persist(editedState(n=>{n.profiles[0].notes='PRIVATE SECOND NOTE';})));});await until('Boolean(partyFixture.releaseSave)');const beforeCommit=await app.evaluate(()=>partyFixture.counts.commitPartyPlan);await page.getByRole('button',{name:'Add reviewed plan to Plans',exact:true}).click();await page.getByRole('button',{name:'Help',exact:true}).click({noWaitAfter:true});await app.evaluate(()=>{partyFixture.holdSave=false;partyFixture.releaseSave();});await page.evaluate(()=>autosaveQueue);assert.equal(await app.evaluate(()=>partyFixture.counts.commitPartyPlan),beforeCommit);assert.equal((await current()).journeys.length,4);
    // A late import picker cannot reopen after leaving and returning to the Party page.
    await party();await app.evaluate(()=>{partyFixture.hold=true;partyFixture.release=null;});await page.getByRole('button',{name:'Import plan',exact:true}).click();await until('Boolean(partyFixture.release)');await navigate(page, "guide");
    // Navigate back while the picker waits: its originating editor generation stays retired.
    await party();await app.evaluate(()=>{partyFixture.hold=false;partyFixture.release();});await page.evaluate(()=>new Promise(r=>setTimeout(r,30)));assert.equal(await page.locator('[data-party-editor]').count(),0);
    // Restart retains chosen role while no portable editor or proof travels with it.
    await app.close();app=null;page=await launch();add=page.locator('[data-party-create]');await page.evaluate(()=>localStorage.setItem('bf-setup-v4','complete'));await page.reload();await party();assert.equal(await page.getByLabel('Your chosen role',{exact:true}).inputValue(),'tank');assert.equal(await page.locator('[data-party-editor]').count(),0);
    // Real backup replacement with same IDs clears preferences/editor and public sources.
    const replacement=await current();replacement.profiles.forEach(p=>{delete p.source;delete p.readiness;});await fs.writeFile(backup,JSON.stringify(replacement));await app.evaluate(()=>partyFixture.open=partyFixture.backup);await navigate(page, "guide");await page.getByRole('button',{name:'Import backup',exact:true}).click();await page.getByRole('status').filter({hasText:'Backup imported.'}).waitFor();await party();assert.equal(await page.getByLabel('Your chosen role',{exact:true}).inputValue(),'unspecified');assert.match(await page.locator('[data-party]').innerText(),/Unknown · no saved equipment/);await capture('manual-empty');
    // Latest capacity failure is readable and leaves imported preview/editable prose intact.
    const full=await current();while(full.journeys.length<20)full.journeys.push({id:'full'+full.journeys.length,title:'Full',createdAt:'2026-11-09T00:00:00.000Z',steps:[]});await fs.writeFile(backup,JSON.stringify(full));await navigate(page, "guide");await page.getByRole('button',{name:'Import backup',exact:true}).click();await page.getByRole('status').filter({hasText:'Backup imported.'}).waitFor();await app.evaluate(()=>partyFixture.open=partyFixture.shared);await party();await page.getByRole('button',{name:'Import plan',exact:true}).click();await page.getByRole('button',{name:'Add reviewed plan to Plans',exact:true}).waitFor();await page.getByRole('button',{name:'Add reviewed plan to Plans',exact:true}).click();await page.getByRole('alert').filter({hasText:'20 plans'}).waitFor();assert.equal((await current()).journeys.length,20);assert.equal(await page.getByLabel('Portable plan title',{exact:true}).inputValue(),'Reviewed expedition');await capture('capacity-error');
    await navigate(page, "guide");await page.getByRole('button',{name:'Delete all local data',exact:true}).click();await page.getByRole('status').filter({hasText:'Local data and saved keys deleted.'}).waitFor();await page.getByRole('button',{name:'Plan without a character',exact:true}).click();await party();assert.match(await page.locator('[data-party]').innerText(),/Unknown · no saved equipment/);await capture('no-character');await add.click();await page.locator('[data-company-journey]').waitFor();assert.ok((await current()).journeys[0].steps.every(s=>s.profileId===null));
    assert.deepEqual(await app.evaluate(()=>({inference:partyFixture.inference,launches:partyFixture.launches})),{inference:0,launches:0});assert.equal(await page.evaluate(()=>window.PARTY_EXECUTED),undefined);
    console.log(`Party UI source Electron ${process.argv.includes('--short-path')?'genuine 8.3':'normal'}: graphical facts/roles, compact primary, physical click/key/native select/disclosure/held ack, dirty editor, inert prose, deliberate file save/import/commit, error retry/capacity, late preview/dialog/write, queued commit retirement, independent characters, follow-off, restart/backup/reset and zero game/inference PASS`);
  } finally {
    clearTimeout(watchdog); await app?.close().catch(() => {}); const real = await fs.realpath(dir); assert.equal(path.dirname(real).toLowerCase(), tempRoot.toLowerCase()); assert.ok(path.basename(real).startsWith("forever-party-ui-")); await fs.rm(real, { recursive: true, force: true });
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
