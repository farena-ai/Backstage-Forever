"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function deferred() {
  let resolve;
  const promise = new Promise((done) => (resolve = done));
  return { promise, resolve };
}
function harness(overrides = {}) {
  const handlers = {}, documentHandlers = {}, timeouts = [];
  const automatic = {
    dataset: { updatePref: "automatic" },
    checked: true,
    matches: () => false,
    closest: () => null,
  };
  const installOnQuit = {
    dataset: { updatePref: "installOnQuit" },
    checked: true,
    matches: () => false,
    closest: () => null,
  };
  const summary = { textContent: "" };
  const label = { textContent: "" };
  const nodes = {
    "[data-update-summary]": summary,
    "[data-update-progress]": {},
    "[data-update-version]": {},
    '[data-command="install-update"]': { dataset: {} },
    '[data-command="check-updates"]': {},
  };
  const dispatchHost = { isConnected: true, append() {}, querySelector: () => ({ addEventListener() {} }) };
  const root = {
    addEventListener: (name, fn) => (handlers[name] ??= []).push(event => {
      // Synthetic elements expose the ordinary DOM surface used by the loaded modules.
      if (event.target && !event.target.hasAttribute) event.target.hasAttribute = () => false;
      return fn(event);
    }),
    querySelector: (selector) => select(selector)[0] || null,
    querySelectorAll: select,
  };
  const polls = [];
  function select(selector) {
    if (selector.includes("data-update-pref")) {
      if (selector.includes("installOnQuit")) return [installOnQuit];
      if (selector.includes("automatic")) return [automatic];
      return [automatic, installOnQuit];
    }
    if (selector === "[data-update-label]") return [label];
    return nodes[selector] ? [nodes[selector]] : [];
  }
  const context = vm.createContext({
    window: {
      addEventListener: () => {},
      backstage: { bootstrap: () => new Promise(() => {}), onLiveLink: () => {}, voiceCancel: async () => ({phase:"idle"}), ...overrides },
    },
    document: {
      addEventListener: (name, fn) => (documentHandlers[name] ??= []).push(fn),
      body: { dataset: {} },
      readyState: "loading",
      documentElement: { lang: "en" },
      hidden: false,
      getElementById: (id) => id === "app" ? root : id === "field-dispatch-host" ? dispatchHost : {},
      createElement: () => ({ setAttribute() {}, addEventListener() {} }),
      querySelector: (selector) => select(selector)[0] || null,
      querySelectorAll: select,
    },
    setInterval: (fn) => {
      polls.push(fn);
      return polls.length;
    },
    setTimeout: fn => {timeouts.push(fn);return timeouts.length;},
    clearTimeout: () => {},
    crypto: {},
    console,
    structuredClone,
    MutationObserver: class { observe() {} },
  });
  dispatchHost.ownerDocument = context.document;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/page-hero.js"), "utf8"), context);
  context.PageHero = context.window.PageHero;
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "../src/renderer/quest-guide.js"), "utf8"),
    context,
  );
  context.QuestGuide = context.window.QuestGuide;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/living-setup.js"), "utf8"), context);
  context.LivingSetup = context.window.LivingSetup;
  for (const file of ["core/desktop-view-presets.cjs", "renderer/desktop-view-presets.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../src", file), "utf8"), context);
  }
  context.DesktopViewPresets = context.window.DesktopViewPresets;
  for (const name of ["interaction", "command-center", "director"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, `../src/renderer/${name}.js`), "utf8"), context);
  }
  context.InteractionGuard = context.window.InteractionGuard;
  context.Director = context.window.Director;
  context.CommandCenter = context.window.CommandCenter;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/company.js"), "utf8"), context);
  context.Company = context.window.Company;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/preparation.js"), "utf8"), context);
  context.Preparation = context.window.Preparation;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/ledger.js"), "utf8"), context);
  context.LedgerView = context.window.LedgerView;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/journey.js"), "utf8"), context);
  context.JourneyView = context.window.JourneyView;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/guild-run.js"), "utf8"), context);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/supply-desk.js"), "utf8"), context);
  context.GuildRun = context.window.GuildRun;
  context.TextEncoder = TextEncoder;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/team-up.js"), "utf8"), context);
  context.TeamUp = context.window.TeamUp;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/social-progress.js"), "utf8"), context);
  context.SocialProgress = context.window.SocialProgress;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/party.js"), "utf8"), context);
  context.Party = context.window.Party;
  for (const [file, name] of [["support", "Support"], ["recovery", "Recovery"], ["character-guidance", "CharacterGuidance"]]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, `../src/renderer/${file}.js`), "utf8"), context);
    context[name] = context.window[name];
  }
  for (const name of ["voice", "memory"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, `../src/renderer/${name}.js`), "utf8"), context);
    context[name === "voice" ? "Voice" : "Memory"] = context.window[name === "voice" ? "Voice" : "Memory"];
  }
  for(const [file,name] of [["adventure-coach","AdventureCoach"],["player-navigation","PlayerNavigation"]]){vm.runInContext(fs.readFileSync(path.join(__dirname,`../src/renderer/${file}.js`),"utf8"),context);context[name]=context.window[name];}
  for (const [file, name] of [["guided-route", "GuidedRouteView"], ["world-map", "WorldMapView"], ["now", "NowView"]]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, `../src/renderer/${file}.js`), "utf8"), context);
    context[name] = context.window[name];
  }
  let recoveryHost;
  const recoveryInit = context.Recovery.init;
  context.Recovery.init = host => { recoveryHost = host; recoveryInit(host); };
  for (const [file, name] of [["field-dispatch", "FieldDispatch"], ["field-dispatch-desktop", "FieldDispatchDesktop"]]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, `../src/renderer/${file}.js`), "utf8"), context);
    context[name] = context.window[name];
  }
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/onboarding.js"), "utf8"), context);
  for (const script of ["academy-tank-pack.js", "academy-healer-pack.js", "practice-lab-model.js"]) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer", script), "utf8"), context);
  }
  context.window.BFPracticeLab = context.BFPracticeLab;
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../src/renderer/practice-lab.js"), "utf8"), context);
  context.PracticeLabView = context.window.PracticeLabView;
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, "../src/renderer/app.js"), "utf8"),
    context,
  );
  vm.runInContext("state = { onboarded: true };", context);
  return {
    context,
    recoveryHost,
    handlers,
    documentHandlers,
    flushEvents: () => timeouts.splice(0).forEach(fn=>fn()),
    polls,
    automatic,
    installOnQuit,
    summary,
    poll: () => polls.forEach((fn) => fn()),
    change: (node, checked) => {
      node.checked = checked;
      return Promise.all(handlers.change.map((fn) => fn({ target: node })));
    },
    info: () =>
      JSON.parse(vm.runInContext("JSON.stringify(updateInfo)", context)),
  };
}

test("the update card waits for readiness, uses matching escaped notes and dismisses per version", () => {
  const h = harness();
  const banner = { dataset: {}, querySelector: () => null }, notes = { dataset: {} };
  const select = h.context.document.querySelector;
  h.context.document.querySelector = (selector) => selector === "[data-update-offer]" ? banner :
    selector === "[data-update-highlights]" ? notes : select(selector);
  const status = (phase, version, readyVersion = version) => {
    h.context.fixtureUpdate = { phase, availableVersion: version, readyVersion, releaseHighlights: { version, items: ["Follow WoW <b>highlight</b>"] } };
    vm.runInContext("updateInfo = fixtureUpdate; paintUpdateOffer();", h.context);
  };
  status("checking", "2.0.0");
  assert.equal(banner.hidden, true);
  status("ready", "2.0.0", "1.99.0");
  assert.match(banner.innerHTML, /1\.99\.0.*ready to install/);
  assert.doesNotMatch(banner.innerHTML, /Follow WoW/);
  status("ready", "2.0.0");
  assert.equal(banner.hidden, false);
  assert.match(banner.innerHTML, /Follow WoW &lt;b&gt;highlight&lt;\/b&gt;/);
  vm.runInContext("dismissedUpdateVersion = updateOffer().target; paintUpdateOffer();", h.context);
  status("ready", "2.0.0");
  assert.equal(banner.hidden, true);
  assert.match(notes.innerHTML, /Follow WoW/);
  status("ready", "2.0.1");
  assert.equal(banner.hidden, false);
});

test("Company render deferral follows the current pointer and native-select lifecycle", () => {
  const h=harness();let rendered=0;
  vm.runInContext("state={onboarded:true,profiles:[]};page='company';setupOpen=false;",h.context);
  const input={dataset:{},tagName:"INPUT",isConnected:true,closest:()=>null,matches:()=>false};
  h.context.document.activeElement=input;
  const down=node=>h.handlers.pointerdown.forEach(fn=>fn({target:node,button:0}));
  const up=()=>h.documentHandlers.pointerup.forEach(fn=>fn({}));
  h.handlers.focusout.forEach(fn=>fn({target:input}));
  let transferred=0;
  assert.equal(h.context.Company.deferRender(()=>transferred++),true,"Keyboard focus transfer must finish before repaint");
  h.flushEvents();assert.equal(transferred,1);
  down(input);
  assert.equal(h.context.Company.deferRender(()=>rendered++),true);
  h.handlers.focusout.forEach(fn=>fn({target:input}));h.flushEvents();
  assert.equal(rendered,0,"Blur must not end an unfinished physical press");
  up();down(input);h.flushEvents();
  assert.equal(rendered,0,"An older pointerup task cannot unlock a newer press");
  assert.equal(h.context.Company.deferRender(()=>rendered++),true);
  up();h.flushEvents();assert.equal(rendered,1,"The latest pending root render flushes once after dispatch");
  const select={...input,tagName:"SELECT",hasAttribute:()=>false,closest:selector=>selector==="select"?select:null};
  h.context.document.activeElement=select;down(select);up();h.flushEvents();
  assert.equal(h.context.Company.deferRender(()=>rendered++),true,"Pointerup must keep an open native menu alive");
  h.handlers.keydown.forEach(fn=>fn({target:select,key:"Escape"}));h.flushEvents();
  assert.equal(rendered,2,"Native cancellation flushes the pending render");
  down(select);up();h.flushEvents();h.context.Company.deferRender(()=>rendered++);
  h.handlers.change.forEach(fn=>fn({target:select}));h.flushEvents();
  assert.equal(rendered,3,"Native selection completion flushes the pending render");
  down(input);h.context.Company.deferRender(()=>rendered++);h.context.Company.invalidate();
  up();h.flushEvents();assert.equal(rendered,3,"View invalidation drops obsolete deferred presentation");
});

test("accepted Company blur writes drain across view invalidation and cancelled replacements", async () => {
  for (const boundary of ["navigate", "select", "import", "reset", "open-character"]) {
    const held = deferred(), calls = [];
    let savedTitle = "Original";
    const h = harness({
      journeyAction: async input => {
        calls.push(input); savedTitle = input.title;
        return {state:{...vm.runInContext("state",h.context),journeys:[{id:"j",title:savedTitle,steps:[]}]},company:{characters:[],journeys:[],totals:{}}};
      },
      saveState: async edited => edited,
      importData: async () => null,
      resetData: async () => null,
    });
    h.context.heldQueue = held.promise;
    vm.runInContext(`state={onboarded:true,profiles:[{id:'p',name:'One',className:'Mage'},{id:'q',name:'Two',className:'Warrior'}],activeProfileId:'p',journeys:[{id:'j',title:'Original',steps:[]}]};page='company';setupOpen=false;autosaveQueue=heldQueue;render=()=>{};`,h.context);
    const title = {dataset:{companyField:JSON.stringify(["title","j",""]),companyEdit:"title"},value:`Accepted ${boundary}`,isConnected:true,
      closest:selector=>selector==="[data-company-journey]"?{dataset:{companyJourney:"j"}}:null,matches:()=>false};
    for(const fn of h.handlers.input)fn({target:title});
    for(const fn of h.handlers.focusout)fn({target:title});
    const queued = vm.runInContext("autosaveQueue",h.context);
    assert.equal(calls.length,0,"Blur must be accepted behind the held queue");
    let changing;
    if(boundary==="select") {
      const node={dataset:{},id:"active-character",value:"q",closest:()=>null,matches:()=>false};
      changing=Promise.all(h.handlers.change.map(fn=>fn({target:node})));
    } else if(boundary==="open-character") {
      const button={dataset:{companyOpen:"q"},hasAttribute:name=>name==="data-company-open",closest:selector=>selector==="button"?button:selector==="[data-company]"?{}:null};
      h.handlers.click.forEach(fn=>fn({target:button}));
    } else {
      const button={dataset:boundary==="navigate"?{nav:"adventure"}:{command:boundary},hasAttribute:()=>false,closest:selector=>selector==="button"?button:null};
      h.handlers.click.forEach(fn=>fn({target:button}));
    }
    held.resolve();await queued;await changing;
    for(let i=0;i<12;i++)await Promise.resolve();
    assert.equal(calls.length,1,`${boundary}: view lifetime must not cancel an accepted write`);
    assert.equal(savedTitle,`Accepted ${boundary}`);
    if(["select","open-character"].includes(boundary))assert.equal(vm.runInContext("state.activeProfileId",h.context),"q","Late write cannot undo selection");
  }
});

test("Company header responds to same-ID saved character and connection inputs, ignoring checkedAt-only polls", async () => {
  let snapshot;
  const h=harness({gameSnapshot:async()=>snapshot});
  vm.runInContext(`state={onboarded:true,profiles:[{id:'p',name:'One',level:31,className:'Mage',faction:'Alliance',source:{updatedAt:'2026-11-08T12:00:00.000Z'}},{id:'q',name:'Two',level:20}],activeProfileId:'p'};page='company';setupOpen=false;gameStatus={connected:true,runtime:{state:'not-running',checkedAt:'old'}};globalThis.headerRenders=0;render=()=>{headerRenders++};`,h.context);
  snapshot={state:structuredClone(vm.runInContext("state",h.context)),gameStatus:{connected:true,runtime:{state:"not-running",checkedAt:"new"}}};
  await h.polls[1]();assert.equal(vm.runInContext("headerRenders",h.context),0,"A runtime check clock alone stays quiet");
  snapshot=structuredClone(snapshot);
  snapshot.state.profiles[0]={...snapshot.state.profiles[0],name:"New One",level:32,className:"Warrior",faction:"Horde",source:{updatedAt:"2026-11-09T12:00:00.000Z"}};
  await h.polls[1]();assert.equal(vm.runInContext("headerRenders",h.context),1,"Same-ID character facts refresh header/theme");
  snapshot={...snapshot,state:structuredClone(snapshot.state)};snapshot.state.profiles[1].name="New selector option";
  await h.polls[1]();assert.equal(vm.runInContext("headerRenders",h.context),2,"Other selector option labels refresh");
  snapshot={...snapshot,gameStatus:{connected:false,runtime:{state:"not-running",checkedAt:"later"}}};
  await h.polls[1]();assert.equal(vm.runInContext("headerRenders",h.context),3,"Meaningful connection changes refresh");
});

test("a successful replacement generation still cancels obsolete queued Company work", async () => {
  const held=deferred(),calls=[];
  const h=harness({journeyAction:async input=>{calls.push(input);throw Error("Obsolete write reached main");}});
  h.context.heldQueue=held.promise;
  vm.runInContext(`state={onboarded:true,profiles:[],activeProfileId:null,journeys:[]};page='company';setupOpen=false;autosaveQueue=heldQueue;`,h.context);
  const node={dataset:{companyField:JSON.stringify(["title","old",""]),companyEdit:"title"},value:"Old replacement draft",isConnected:true,closest:s=>s==="[data-company-journey]"?{dataset:{companyJourney:"old"}}:null,matches:()=>false};
  h.handlers.input.forEach(fn=>fn({target:node}));h.handlers.focusout.forEach(fn=>fn({target:node}));
  const queued=vm.runInContext("autosaveQueue",h.context);
  vm.runInContext(`autosaveGeneration++;Company.invalidate(true);state={onboarded:true,profiles:[],activeProfileId:null,journeys:[]};`,h.context);
  held.resolve();await queued;
  assert.equal(calls.length,0,"Replacement cancellation is independent of view invalidation");
  assert.equal(vm.runInContext("state.journeys.length",h.context),0);
});

test("overlapping preference changes cannot silently re-enable automatic updates", async () => {
  const requests = [];
  const h = harness({
    setUpdatePreferences: (input) => {
      const wait = deferred();
      requests.push({ input: { ...input }, wait });
      return wait.promise;
    },
  });
  const first = h.change(h.automatic, false);
  const second = h.change(h.installOnQuit, false);
  assert.equal(requests[0].input.automatic, false);
  assert.equal(
    requests.some(({ input }) => input.automatic === true),
    false,
    "a second pending checkbox change must not restore stale automatic:true",
  );
  for (const { input, wait } of requests)
    wait.resolve({ ...input, phase: "disabled" });
  await Promise.all([first, second]);
  assert.equal(h.info().automatic, false);
  assert.equal(h.automatic.checked, h.info().automatic);
  assert.equal(h.installOnQuit.checked, h.info().installOnQuit);
});

test("a stale status poll cannot overwrite an acknowledged opt-out", async () => {
  const poll = deferred();
  let reads = 0;
  const save = deferred();
  const h = harness({
    updateStatus: () => {
      reads++;
      return poll.promise;
    },
    setUpdatePreferences: () => save.promise,
  });
  h.poll();
  assert.equal(reads, 1);
  const saving = h.change(h.automatic, false);
  save.resolve({ automatic: false, installOnQuit: true, phase: "disabled" });
  await saving;
  poll.resolve({ automatic: true, installOnQuit: true, phase: "idle" });
  await Promise.resolve();
  await Promise.resolve();
  assert.equal(h.info().automatic, false);
  assert.equal(h.automatic.checked, false);
});

test("manual update checks report their actual phase when automatic checks are off", () => {
  const h = harness();
  for (const [phase, expected] of [
    ["checking", /checking/i],
    ["downloading", /download/i],
    ["ready", /ready/i],
    ["error", /fixture verification failure/i],
  ]) {
    vm.runInContext(
      `updateInfo = { automatic: false, installOnQuit: false, phase: ${JSON.stringify(phase)}, message: "Fixture verification failure" }; refreshUpdateWidgets();`,
      h.context,
    );
    assert.match(
      h.summary.textContent,
      expected,
      `${phase} feedback should not be masked by automatic opt-out`,
    );
  }
});

test("a failed newer download remains visible beside the older ready installer", () => {
  const h = harness();
  vm.runInContext(
    'updateInfo = { phase: "ready", readyVersion: "0.4.0", availableVersion: "0.5.0", message: "The update download was interrupted. Retry, or use the Releases page." }; refreshUpdateWidgets();',
    h.context,
  );
  assert.match(h.summary.textContent, /interrupted/);
  assert.match(h.summary.textContent, /0\.4\.0.*ready/i);
  assert.equal(
    vm.runInContext(
      "document.querySelector('[data-command=\"check-updates\"]').textContent",
      h.context,
    ),
    "Retry update",
  );
  assert.match(
    vm.runInContext("updatesPage()", h.context),
    /data-link="releases"/,
  );
});


test("accepted Director work drains across navigation, new-character and replacement lifecycles without stale painting", async () => {
  for (const boundary of ["navigate", "select", "new-character", "import", "reset"]) {
    const held=deferred(),calls=[];
    const replacement={onboarded:true,profiles:[{id:"p",name:"Replacement"}],activeProfileId:"p",journeys:[],provider:{id:"ollama",model:""}};
    const h=harness({
      startDirectorSession:async(id,options)=>{calls.push({id,options});return {state:{...vm.runInContext("state",h.context),journeys:[{id:"saved-session"}]},journeyId:"saved-session",created:true};},
      saveState:async state=>state,importData:async()=>replacement,resetData:async()=>({...replacement,onboarded:false,profiles:[],activeProfileId:null}),
      gameStatus:async()=>({}),subscriptionStatus:async()=>({}),
    });
    h.context.heldQueue=held.promise;
    vm.runInContext(`state={onboarded:true,profiles:[{id:'p',name:'One'},{id:'q',name:'Two'}],activeProfileId:'p',journeys:[],provider:{id:'ollama',model:''}};page='adventure';setupOpen=false;guidanceProfileId='p';guidance={director:{session:{available:true}}};autosaveQueue=heldQueue;render=()=>{};`,h.context);
    const start={dataset:{},hasAttribute:name=>name==="data-director-start",closest:selector=>selector==="[data-director-start]"||selector==="button"?start:null};
    h.handlers.click.forEach(fn=>fn({target:start}));
    const accepted=vm.runInContext("autosaveQueue",h.context);assert.equal(calls.length,0);
    let changing;
    if(boundary==="select"){
      const select={id:"active-character",dataset:{},value:"q",closest:()=>null,matches:()=>false};changing=Promise.all(h.handlers.change.map(fn=>fn({target:select})));
    }else{
      const button={dataset:boundary==="navigate"?{nav:"guide"}:{command:boundary},hasAttribute:()=>false,closest:selector=>selector==="button"?button:null};h.handlers.click.forEach(fn=>fn({target:button}));
    }
    held.resolve();await accepted;await changing;for(let i=0;i<30;i++)await Promise.resolve();
    assert.equal(calls.length,1,`${boundary}: accepted session must reach the owner queue once`);
    assert.notEqual(vm.runInContext("page",h.context),"company",`${boundary}: stale session cannot navigate back`);
    if(boundary==="select")assert.equal(vm.runInContext("state.activeProfileId",h.context),"q");
    if(boundary==="new-character")assert.equal(vm.runInContext("state.activeProfileId",h.context),null);
    if(boundary==="import")assert.equal(vm.runInContext("state.profiles[0].name",h.context),"Replacement");
    if(boundary==="reset")assert.equal(vm.runInContext("state.profiles.length",h.context),0);
  }
});


test("a changed saved active character clears the previous Director pending presentation", async()=>{
  const held=deferred(),h=harness({startDirectorSession:()=>held.promise});
  vm.runInContext(`state={onboarded:true,profiles:[{id:'p'},{id:'q'}],activeProfileId:'p'};page='adventure';setupOpen=false;guidanceProfileId='p';guidance={director:{session:{available:true}}};render=()=>{};`,h.context);
  const start={dataset:{},hasAttribute:name=>name==="data-director-start",closest:selector=>selector==="[data-director-start]"||selector==="button"?start:null};
  h.handlers.click.forEach(fn=>fn({target:start}));await Promise.resolve();
  vm.runInContext(`state.activeProfileId='q';acceptBrief({briefProfileId:'q',brief:{guidance:{steps:[]},director:{session:{available:true}}}});`,h.context);
  const html=vm.runInContext("Director.panel(guidance.director)",h.context);
  assert.doesNotMatch(html,/Saving quest session/);
  held.resolve({state:{profiles:[{id:'p'}],activeProfileId:'p'},journeyId:'obsolete',created:true});
  await vm.runInContext("autosaveQueue",h.context);assert.equal(vm.runInContext("state.activeProfileId",h.context),'q');
});
test('a saved active-character replacement clears queued Preparation pending presentation',async()=>{
 const queue=deferred(),snapshot={onboarded:true,profiles:[{id:'p',name:'One'},{id:'q',name:'Two'}],activeProfileId:'q',provider:{id:'ollama',model:''}},m={character:{id:'p',name:'One'},selection:{recipeId:100,crafts:1},selectedRecipe:{id:100,name:'Formula'},planning:{checklistAvailable:true},recipes:[],shoppingRows:[],otherCharacters:[]};
 const h=harness({gameSnapshot:async()=>({state:snapshot}),preparationBrief:async id=>({...m,character:{id,name:id}}),createPreparationJourney:async()=>({state:snapshot,journeyId:'saved'})});h.context.heldQueue=queue.promise;
 vm.runInContext(`state={onboarded:true,profiles:[{id:'p',name:'One'},{id:'q',name:'Two'}],activeProfileId:'p',provider:{id:'ollama',model:''}};page='preparation';setupOpen=false;render=()=>{};autosaveQueue=heldQueue;Preparation.refresh();`,h.context);for(let i=0;i<5;i++)await Promise.resolve();
 const choice=vm.runInContext('Preparation.page()',h.context).match(/data-preparation-choice="([^"]*)"/)[1].replaceAll('&quot;','"');
 const button={dataset:{preparationChoice:choice},hasAttribute:name=>name==='data-preparation-add',closest:selector=>selector==='[data-preparation-add]'||selector==='button'?button:null};h.handlers.click.forEach(fn=>fn({target:button}));assert.match(vm.runInContext('Preparation.page()',h.context),/Saving shopping checklist/);
 await h.polls.at(-1)();assert.doesNotMatch(vm.runInContext('Preparation.page()',h.context),/Saving shopping checklist/);queue.resolve();await vm.runInContext('autosaveQueue',h.context);assert.equal(vm.runInContext('state.activeProfileId',h.context),'q');
});
test('editable question bridge refuses queued drafts after newer typing, replacement, or lost current-plan ownership',async()=>{
 for(const boundary of ['typing','replacement','ownership']){
  const held=deferred(),h=harness();h.context.held=held.promise;
  vm.runInContext("state={onboarded:true,profiles:[],provider:{id:'ollama',model:'fixture'}};page='preparation';setupOpen=false;autosaveQueue=held;render=()=>{};globalThis.stillOwned=true;",h.context);
  const queued=vm.runInContext("openQuestionDraft('OLD SUPPLY DRAFT',()=>stillOwned)",h.context);
  vm.runInContext(boundary==='typing'?"questionRevision++":boundary==='replacement'?"autosaveGeneration++":"stillOwned=false",h.context);
  held.resolve();await queued;assert.equal(vm.runInContext('page',h.context),'preparation',boundary+' cannot open/overwrite a newer question');
 }
});
test('late navigation status cannot cross leaving Quest Guide or a same-character source replacement',async()=>{
 for(const boundary of ['navigate','source']){
  const held=deferred(),h=harness({knowledgeStatus:()=>held.promise});const accepted=[];h.context.QuestGuide.sync=(_p,status)=>accepted.push(status);
  vm.runInContext("state={onboarded:true,profiles:[{id:'p',name:'One',clientBuild:'old'}],activeProfileId:'p',provider:{id:'ollama',model:''}};page='adventure';setupOpen=false;render=()=>{};",h.context);
  const click=nav=>{const n={dataset:{nav},hasAttribute:()=>false,closest:s=>s==='button'?n:null};h.handlers.click.forEach(f=>f({target:n}));};
  click('quest-guide');for(let i=0;i<8;i++)await Promise.resolve();
  if(boundary==='navigate')click('guide');else vm.runInContext("state.profiles[0].clientBuild='new'",h.context);
  for(let i=0;i<8;i++)await Promise.resolve();held.resolve({message:'STALE NAV STATUS'});for(let i=0;i<15;i++)await Promise.resolve();
  assert.equal(accepted.length,0,boundary+' must retire the old status request');
 }
});
test('Preparation refresh ownership includes an exact saved build change even when its collection clocks are unchanged',async()=>{let calls=0;const h=harness({professionCoach:async()=>{calls++;return {character:{id:'p'},selection:{crafts:1},planning:{},recipes:[],shoppingRows:[],otherCharacters:[]};}});vm.runInContext("state={onboarded:true,profiles:[{id:'p',name:'One',clientBuild:'1.60.1.70862',source:{kind:'wow-addon',updatedAt:'2026-11-09T12:00:00Z'}}],activeProfileId:'p',provider:{id:'ollama',model:''}};page='preparation';setupOpen=false;render=()=>{};",h.context);await h.context.Preparation.refresh();vm.runInContext("state.profiles[0].clientBuild='1.60.1.99999'",h.context);await h.context.Preparation.refresh();assert.equal(calls,2,'Changed build must invalidate old seller/draft qualification without depending on a different clock');});
test('two Guide clicks behind one held save cannot roll NEWER status back to OLDER',async()=>{
 const save=deferred(),reads=[],accepted=[],h=harness({knowledgeStatus:()=>{const r=deferred();reads.push(r);return r.promise;}});h.context.heldSave=save.promise;h.context.QuestGuide.sync=(p,status)=>accepted.push({message:status.message,build:p.clientBuild});
 vm.runInContext("state={onboarded:true,profiles:[{id:'p',name:'One',clientBuild:'before-save'}],activeProfileId:'p',provider:{id:'ollama',model:''}};page='adventure';setupOpen=false;render=()=>{};autosaveQueue=heldSave;",h.context);
 const click=()=>{const n={dataset:{nav:'quest-guide'},hasAttribute:()=>false,closest:s=>s==='button'?n:null};h.handlers.click.forEach(f=>f({target:n}));};
 click();click();assert.equal(reads.length,0);vm.runInContext("state.profiles[0].clientBuild='accepted-after-save'",h.context);save.resolve();for(let i=0;i<12;i++)await Promise.resolve();
 // The broken implementation dispatches two reads. Retiring the obsolete queued click may dispatch only the latest one.
 if(reads.length===2){reads[1].resolve({message:'NEWER'});for(let i=0;i<12;i++)await Promise.resolve();reads[0].resolve({message:'OLDER'});}else{assert.equal(reads.length,1);reads[0].resolve({message:'NEWER'});}
 for(let i=0;i<20;i++)await Promise.resolve();assert.deepEqual(accepted,[{message:'NEWER',build:'accepted-after-save'}]);assert.equal(vm.runInContext('knowledgeStatus.message',h.context),'NEWER');
});
test('an older queued Guide navigation is retired by a newer other-page navigation',async()=>{
 const save=deferred(),reads=[],h=harness({knowledgeStatus:()=>{reads.push('read');return Promise.resolve({message:'obsolete'});}});h.context.heldSave=save.promise;
 vm.runInContext("state={onboarded:true,profiles:[{id:'p',name:'One'}],activeProfileId:'p',provider:{id:'ollama',model:''}};page='adventure';setupOpen=false;render=()=>{};autosaveQueue=heldSave;",h.context);
 const click=nav=>{const n={dataset:{nav},hasAttribute:()=>false,closest:s=>s==='button'?n:null};h.handlers.click.forEach(f=>f({target:n}));};click('quest-guide');click('guide');save.resolve();for(let i=0;i<20;i++)await Promise.resolve();assert.deepEqual(reads,[]);assert.equal(vm.runInContext('page',h.context),'guide');
});
test('separate dispatched Guide status reads retain unique owners through reversed replies',async()=>{
 const reads=[],accepted=[],h=harness({knowledgeStatus:()=>{const r=deferred();reads.push(r);return r.promise;}});h.context.QuestGuide.sync=(_p,status)=>accepted.push(status.message);
 vm.runInContext("state={onboarded:true,profiles:[{id:'p',name:'One'}],activeProfileId:'p',provider:{id:'ollama',model:''}};page='adventure';setupOpen=false;render=()=>{};",h.context);
 const click=()=>{const n={dataset:{nav:'quest-guide'},hasAttribute:()=>false,closest:s=>s==='button'?n:null};h.handlers.click.forEach(f=>f({target:n}));};click();for(let i=0;i<8;i++)await Promise.resolve();click();for(let i=0;i<8;i++)await Promise.resolve();assert.equal(reads.length,2);reads[1].resolve({message:'NEWER'});for(let i=0;i<12;i++)await Promise.resolve();reads[0].resolve({message:'OLDER'});for(let i=0;i<12;i++)await Promise.resolve();assert.deepEqual(accepted,['NEWER']);assert.equal(vm.runInContext('knowledgeStatus.message',h.context),'NEWER');
});

test('Characters actual snapshot poll refreshes idle roster/identity and flushes changes after search editing',async()=>{
  let snapshot;
  const h=harness({gameSnapshot:async()=>snapshot});
  vm.runInContext("state={onboarded:true,profiles:[{id:'p',name:'Original',level:20,className:'Mage',source:{updatedAt:'old'}}],activeProfileId:'p'};page='characters';setupOpen=false;gameStatus={};globalThis.fullRenders=0;globalThis.guideUpdates=0;globalThis.editingCharacterSearch=false;isEditing=()=>editingCharacterSearch;render=()=>{fullRenders++};CharacterGuidance.refresh=()=>{guideUpdates++};",h.context);
  snapshot={state:structuredClone(vm.runInContext('state',h.context)),gameStatus:{}};
  snapshot.state.profiles[0]={...snapshot.state.profiles[0],name:'Fresh identity',level:21,source:{updatedAt:'new'}};
  snapshot.state.profiles.push({id:'q',name:'Newly saved alt',level:8});
  await h.polls.at(-1)();
  assert.equal(vm.runInContext('fullRenders',h.context),1,'Idle poll must repaint roster, selector and readonly saved identity');
  assert.equal(vm.runInContext('state.profiles.length',h.context),2);
  vm.runInContext('editingCharacterSearch=true',h.context);snapshot.state=structuredClone(snapshot.state);snapshot.state.profiles[0].level=22;
  await h.polls.at(-1)();assert.equal(vm.runInContext('fullRenders',h.context),1,'Editing search keeps the current physical input');
  assert.equal(vm.runInContext('state.profiles[0].level',h.context),22,'Guidance receives the newest public facts during an edit');
  vm.runInContext('editingCharacterSearch=false',h.context);await h.polls.at(-1)();
  assert.equal(vm.runInContext('fullRenders',h.context),2,'The retained full refresh flushes when idle, even without another source change');
  assert.equal(vm.runInContext('guideUpdates',h.context),3);
});

test('owned character search draft stops blocking idle refresh after blur without losing its text',()=>{
  const h=harness();
  vm.runInContext("state={onboarded:true,profiles:[{id:'p'}],activeProfileId:'p'};page='characters';setupOpen=false;",h.context);
  const field={tagName:'INPUT',dataset:{cgControl:'search'},value:'Mage draft',defaultValue:'',matches:selector=>selector==='[data-cg-search]'||selector==='input,textarea,select:not([data-plan-option])'};
  h.context.document.querySelectorAll=()=>[field];h.context.document.activeElement=field;
  h.handlers.input.forEach(fn=>fn({target:field}));
  assert.equal(vm.runInContext('isEditing()',h.context),true,'Focused input still owns editing');
  h.context.document.activeElement=null;
  assert.equal(vm.runInContext('isEditing()',h.context),false,'Locally accepted search draft must not hold the entire roster refresh forever');
  assert.equal(field.value,'Mage draft');
});

for (const failure of ["brief", "gameStatus"]) test(`committed Recovery host restore survives rejected ${failure} and retries only display reads`, async () => {
  let restores = 0, fail = true, briefs = 0, statuses = 0;
  const restored = {onboarded:true,profiles:[{id:"restored",name:"Restored"}],activeProfileId:"restored",provider:{id:"ollama",authMode:"api"},memories:[]};
  const h = harness({
    restoreCheckpoint: async () => { restores++; return restored; },
    adventureBrief: async () => { briefs++; if(fail && failure === "brief") throw Error("private detail error"); return {freshness:{status:"manual"}}; },
    knowledgeStatus: async () => ({}),
    gameStatus: async () => { statuses++; if(fail && failure === "gameStatus") throw Error("private source error"); return {connected:false}; }
  });
  vm.runInContext("state={onboarded:true,profiles:[{id:'old'}],activeProfileId:'old',provider:{id:'old'}};page='guide';setupOpen=false;formDrafts.set('old','stale');messages=[{text:'OLD_PRIVATE'}];gameStatus={connected:true};globalThis.renders=0;render=()=>{renders++};",h.context);
  let result;
  await assert.doesNotReject(async () => { result = await h.recoveryHost.restore({id:"point",sha256:"hash"}); });
  assert.equal(result.detailsUnavailable,true);
  assert.equal(vm.runInContext("state.activeProfileId",h.context),"restored");
  assert.equal(vm.runInContext("formDrafts.size + messages.length",h.context),0);
  assert.equal(vm.runInContext("gameStatus.connected",h.context),false);
  assert.equal(vm.runInContext("connection",h.context),"ollama");
  assert.ok(vm.runInContext("renders",h.context)>0);
  fail=false;
  assert.equal(await h.recoveryHost.refreshDetails(),true);
  assert.equal(restores,1,"Display retry must never repeat journal replacement");
  assert.equal(briefs,2); assert.equal(statuses,2);
});

test("Recovery host never converts a rejected post-commit display paint into replacement failure",async()=>{
  const restored={onboarded:true,profiles:[],activeProfileId:null,provider:{id:"ollama"},memories:[]};
  const h=harness({restoreCheckpoint:async()=>restored,gameStatus:async()=>({connected:false})});
  vm.runInContext("state={onboarded:true,profiles:[],provider:{id:'old'}};page='guide';setupOpen=false;render=()=>{throw Error('PRIVATE_PAINT')};",h.context);
  const result=await h.recoveryHost.restore({id:"point",sha256:"hash"});
  assert.equal(result.detailsUnavailable,true);assert.equal(vm.runInContext("state.provider.id",h.context),"ollama");
});

test('ordinary same-character profession snapshot does not retire its held control owner',async()=>{const snapshot={onboarded:true,profiles:[{id:'p',name:'One'}],activeProfileId:'p',provider:{id:'ollama',model:''}},h=harness({gameSnapshot:async()=>({state:structuredClone(snapshot)})});let retired=0;h.context.Preparation.invalidate=()=>retired++;h.context.Preparation.refresh=()=>{};vm.runInContext("state={onboarded:true,profiles:[{id:'p',name:'One'}],activeProfileId:'p',provider:{id:'ollama',model:''}};page='preparation';setupOpen=false;render=()=>{};",h.context);await h.polls.at(-1)();assert.equal(retired,0);snapshot.activeProfileId='q';snapshot.profiles.push({id:'q',name:'Two'});await h.polls.at(-1)();assert.equal(retired,1);});
