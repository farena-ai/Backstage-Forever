"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const { buildCampaign, withCampaignReputation } = require("../src/core/campaign.cjs");
const { defaultState } = require("../src/core/validation.cjs");

const now = Date.parse("2026-12-01T12:00:00.000Z");
const updatedAt = "2026-12-01T10:00:00.000Z";
const seenAt = Date.parse(updatedAt) / 1000;
const cover = (items) => ({ observedAt: updatedAt, complete: true, items });
const material = (itemId, name, required) => ({ itemId, name, required });
const brew = {
  id: 100, skillLineId: 171, name: "Test Brew", canSkillUp: true, difficulty: "optimal",
  reagentsKnown: true, reagents: [material(765, "Silverleaf", 2)],
};
function profile(id, overrides = {}) {
  return { id, name: id, realm: "Test Realm", className: "Mage", faction: "Horde", level: 24,
    source: { kind: "wow-addon", id: "PRIVATE_SOURCE_" + id, updatedAt },
    clientBuild: "1.60.1.70862", goals: [{ id: "g", text: "PRIVATE_GOAL", done: false }], notes: "PRIVATE_NOTES", ...overrides };
}
function ledger(count, extra = {}) {
  return { bags: { seenAt, complete: true, items: [{ id: 765, n: count }] }, ...extra };
}
function state(patches = {}, ...alts) {
  return { ...defaultState(), activeProfileId: "Mage", profiles: [profile("Mage", {
    readiness: { workshop: {
      professions: cover([{ skillLineId: 171, professionId: 4, name: "Alchemy", rank: 20, maxRank: 75 }]),
      recipes: cover([structuredClone(brew)]),
      materials: { ...cover([{ itemId: 765, count: 1 }]), scope: "bags-0-4" },
    } }, ...patches,
  }), ...alts] };
}
const campaign = (s, extra = {}) => buildCampaign(s, "Mage", { now, ...extra });

test("connects a saved exact reagent shortfall to one eligible alt without counting its stock as carried", () => {
  const s = state({}, profile("Priest", { ledger: ledger(2, {
    mail: { seenAt, complete: true, items: [{ id: 765, n: 99 }] },
    bank: { seenAt, complete: true, items: [{ id: 765, n: 5 }] },
  }) }),
  profile("Other realm", { realm: "Different", ledger: ledger(200) }),
  profile("Other side", { faction: "Alliance", ledger: ledger(200) }),
  profile("Other build", { clientBuild: "1.61.0.90000", ledger: ledger(200) }),
  profile("Stale", { ledger: { bags: { seenAt: seenAt - 900000, complete: true, items: [{ id: 765, n: 200 }] } } }),
  profile("Future", { ledger: { bags: { seenAt: seenAt + 10, complete: true, items: [{ id: 765, n: 200 }] } } }));
  const plan = campaign(s);
  assert.equal(plan.profileId, "Mage");
  assert.equal(plan.next.kind, "check-stock");
  assert.equal(plan.next.action.page, "preparation");
  assert.equal(plan.next.action.recipeId, 100);
  assert.equal(plan.supplies[0].shortfall, 1);
  assert.deepEqual(plan.supplies[0].leads.map(({ name, place, count, seenAt, complete }) => [name, place, count, seenAt, complete]),
    [["Priest", "bags", 2, updatedAt, true]]);
  assert.match(plan.next.detail, /verify.*transfer/i);
  assert.doesNotMatch(JSON.stringify(plan), /PRIVATE_|Other realm|Other side|Other build/);
  assert.doesNotMatch(JSON.stringify(plan.supplies), /Stale|Future/);
});

test("old, conflicting, and incomplete carried observations never become a new exact recommendation", () => {
  const s = state({}, profile("Priest", { ledger: ledger(2) }));
  const workshop = s.profiles[0].readiness.workshop;
  workshop.materials.complete = false;
  let plan = campaign(s);
  assert.equal(plan.next.kind, "check-supplies");
  assert.equal(plan.supplies[0].shortfall, null);
  workshop.materials.complete = true;
  plan = campaign(s, { now: now + 8 * 86400000 });
  assert.equal(plan.next.kind, "check-supplies");
  assert.equal(plan.supplies[0].shortfall, null);
  assert.equal(plan.supplies[0].leads.length, 0);
});

test("a learned intermediate with verified output and carried reagents is a useful alternative", () => {
  const s = state();
  const w = s.profiles[0].readiness.workshop;
  w.materials.items.push({ itemId: 2447, count: 1 });
  w.recipes.items.push({ id: 101, skillLineId: 171, name: "Prepare Silverleaf",
    outputItemId: 765, outputMin: 1, outputMax: 1, reagentsKnown: true,
    reagents: [material(2447, "Peacebloom", 1)] });
  const p = campaign(s);
  assert.equal(p.next.kind, "craft-intermediate");
  assert.equal(p.next.action.recipeId, 101);
  assert.match(p.next.detail, /Test Brew/);
  w.recipes.items[1].reagents = [material(765, "Silverleaf", 1)];
  assert.notEqual(campaign(s).next.kind, "craft-intermediate");
});

test("craft dependency path chooses an inventory-backed first recipe and never loops through a cycle", () => {
  const s = state();
  const w = s.profiles[0].readiness.workshop;
  w.materials.items.push({ itemId: 2449, count: 2 });
  w.recipes.items.push(
    { id: 101, skillLineId: 171, name: "Prepare Silverleaf", outputItemId: 765, outputMin: 1,
      reagentsKnown: true, reagents: [material(2447, "Peacebloom", 2)] },
    { id: 102, skillLineId: 171, name: "Prepare Peacebloom", outputItemId: 2447, outputMin: 1,
      reagentsKnown: true, reagents: [material(2449, "Earthroot", 1)] });
  const p = campaign(s);
  assert.equal(p.next.action.recipeId, 102);
  assert.equal(p.next.action.crafts, 2);
  assert.deepEqual(p.supplies[0].craft.map(({ recipeId, attempts }) => [recipeId, attempts]), [[102, 2], [101, 1]]);
  w.recipes.items[2].reagents = [material(765, "Silverleaf", 1)];
  assert.equal(campaign(s).supplies[0].craft.length, 0);
});

test("named supply methods keep acquisition history, eligibility, and saved prices distinct", () => {
  const s = state({ ledger: { prices: [{ id: 765, hist: [[2000, seenAt]] }] } });
  const options = { acquisitionPack: require("../src/core/acquisition-data.cjs").loadAcquisitionPack() };
  assert.deepEqual(campaign(s, options).supplies[0].methods.map(method => method.kind), ["buy"]);
  s.profiles[0].readiness.workshop.professions.items.push({ skillLineId: 182, professionId: 9, name: "Herbalism", rank: 20, maxRank: 75 });
  const row = campaign(s, options).supplies[0];
  assert.deepEqual(row.methods.map(method => method.kind), ["gather", "buy"]);
  assert.match(row.methods[0].detail, /Historical.*currently|Historical.*unknown/i);
  assert.match(row.methods[1].detail, /saved auction/i);
  assert.equal(campaign(s, { ...options, now: now + 8 * 86400000 }).supplies[0].methods.some(m => m.kind === "buy"), false);
});

test("maps an exact recipe shortfall to a qualified historical vendor", () => {
  const s = state();
  const w = s.profiles[0].readiness.workshop;
  w.recipes.items[0].reagents = [material(2320, "Coarse Thread", 2)];
  w.materials.items = [{ itemId: 2320, count: 1 }];
  const { fixture, build, commit } = require("./fixtures/vendor-facts.cjs");
  const { normalizeVendors } = require("../src/core/vendor-facts.cjs");
  const vendorPack = normalizeVendors(fixture(), { build, commit });
  const result = campaign(s, { vendorPack });
  assert.equal(result.supplyStops.length, 1);
  const [stop] = result.supplyStops;
  assert.equal(stop.key, "supply:10:2320");
  assert.equal(stop.kind, "supply");
  assert.equal(stop.manual, true);
  assert.equal(stop.source, "reference");
  assert.equal(stop.evidence, "reference");
  assert.equal(stop.where.mapId, 1456);
  assert.match(stop.detail, /1 short.*last saved.*stock/i);
  assert.match(stop.reason, /Test Brew/);

  for (const change of [
    profile => { profile.faction = "Alliance"; },
    profile => { profile.clientBuild = "1.61.0.70862"; },
    profile => { profile.readiness.workshop.materials.complete = false; },
    profile => { profile.readiness.workshop.materials.items[0].count = 2; },
  ]) {
    const altered = structuredClone(s);
    change(altered.profiles[0]);
    assert.equal(campaign(altered, { vendorPack }).supplyStops, undefined);
  }
  assert.equal(campaign(s, { vendorPack, now: now + 8 * 86400000 }).supplyStops, undefined);
  const dispersed = structuredClone(vendorPack);
  dispersed.vendors[0].positions.push({ mapId: 1456, x: .9, y: .9 });
  assert.equal(campaign(s, { vendorPack: dispersed }).supplyStops, undefined);
});

test("campaign chooses the observed skill for a matching pinned profession objective", () => {
  const s = state();
  const p = s.profiles[0];
  const w = p.readiness.workshop;
  w.professions.items.push({ skillLineId: 164, professionId: 1, name: "Blacksmithing", rank: 20, maxRank: 75 });
  w.recipes.items.push({ ...structuredClone(brew), id: 101, skillLineId: 164, name: "Test Smithing" });
  assert.equal(campaign(s).next.action.recipeId, 100);
  s.objectives = [{
    id: "smithing", profileId: p.id, sourceId: p.source.id, build: p.clientBuild, baselineAt: updatedAt,
    kind: "profession", title: "Blacksmithing", skillLineId: 164, targetRank: 21,
  }];
  assert.equal(campaign(s).next.action.recipeId, 101);
  s.objectives[0].sourceId = "previous-game-identity";
  assert.equal(campaign(s).next.action.recipeId, 100);
});

test("a verified turn-in can show the documented reward toward a pinned faction without claiming earned progress", () => {
  const p = profile("Mage");
  const s = state({ ledger: { reputations: { seenAt, factions: [
    { id: 76, name: "Orgrimmar", standing: 4, value: 2900, min: 0, max: 3000, observedAt: seenAt, observedBuild: p.clientBuild },
  ] } } });
  s.objectives = [{
    id: "reputation", profileId: p.id, sourceId: p.source.id, build: p.clientBuild, baselineAt: updatedAt,
    kind: "reputation", title: "Orgrimmar", factionId: 76, targetStanding: 5,
  }];
  const view = campaign(s);
  const pack = { build: p.clientBuild, quests: { 228: { rewards: { reputation: [{ factionId: 76, amount: 75 }] } } } };
  const step = { kind: "turnin", questId: 228, source: "live", evidence: "verified-turn-in",
    where: { mapId: 1454, x: .4, y: .3 }, reason: "Ready in WoW." };
  const advice = { profileId: p.id, nextAction: step, recommendations: [step], expedition: { next: step, stops: [step], completed: [] } };
  const updated = withCampaignReputation(advice, view, pack);
  assert.match(updated.nextAction.reason, /lists 75 Orgrimmar reputation.*last saved.*100/i);
  assert.deepEqual(updated.expedition.next, updated.nextAction);
  assert.deepEqual(updated.expedition.stops, updated.recommendations);
  assert.equal(view.reputationGoal.remaining, 100);
  const {recommendSteps} = require("../src/core/next-step.cjs");
  const preference = require("../src/core/campaign.cjs").reputationPreference(s,s.profiles[0],pack,now);
  const log = {ready:[227,228].map(id=>({id,title:String(id),turnIn:step.where}))};
  const options = {reputationPreference:preference};
  assert.equal(recommendSteps({log},options)[0].questId,228);
  assert.equal(recommendSteps({log},{...options,pinnedQuest:227})[0].questId,227);
  assert.equal(recommendSteps({log},{...options,hidden:["hand-in:228"]})[0].questId,227);
  assert.equal(recommendSteps({log,character:{dead:true}},options)[0].kind,"dead");
  assert.equal(advice.nextAction.reason, "Ready in WoW.");
  assert.equal(withCampaignReputation(advice, view, { ...pack, build: "1.61.0.123" }), advice);
  const other = { ...advice, profileId: "another" };
  assert.equal(withCampaignReputation(other, view, pack), other);
  s.objectives[0].completion = { via: "reputation-standing", at: "2026-12-01T11:30:00.000Z" };
  assert.equal(campaign(s).reputationGoal, undefined);
});

test("dated mount savings and a saved attunement inform outlook without predicting unlocks", () => {
  const s = state({ ledger: { money: 25000, moneyAt: seenAt, prices: [{ id: 765, hist: [[2000, seenAt]] }] } },
    profile("Priest", { ledger: { money: 1000000, moneyAt: seenAt } }));
  s.goldGoal = { copper: 30000, label: "First mount", setAt: seenAt };
  const a = { profileId: "Mage", chains: [
    { name: "Test Vault", status: "started", current: { type: "quest", title: "Test Key", state: "in-log", confirmed: true } },
    { name: "Unverified", status: "started", current: { type: "quest", title: "Wrong", state: "in-log", confirmed: false } },
  ] };
  const p = campaign(s, { attunements: a });
  assert.equal(p.next.kind, "review-supplies");
  assert.equal(p.outlook.find(r => r.kind === "savings").remaining, 5000);
  assert.equal(p.outlook.find(r => r.kind === "savings").afterBatch, 7000);
  assert.equal(p.outlook.find(r => r.kind === "attunement").title, "Test Vault");
  assert.doesNotMatch(JSON.stringify(p), /Unverified/);
  assert.equal(campaign(s, { attunements: { ...a, profileId: "Priest" } }).outlook.some(r => r.kind === "attunement"), false);
});

test("one local allied roster candidate can advance the next Legacy milestone without promising a point", () => {
  const s = state({}, profile("Priest", { className: "Priest", level: 25 }),
    profile("Old", { className: "Rogue", level: 60, source: { kind: "wow-addon", id: "old", updatedAt: "2025-01-01T00:00:00.000Z" } }));
  const p = campaign(s);
  const legacy = p.outlook.find(r => r.kind === "legacy");
  assert.equal(legacy.title, "Priest level 25");
  assert.match(legacy.detail, /confirm in WoW/i);
  s.activeProfileId = "Priest";
  assert.deepEqual(campaign(s), { profileId: "Mage", next: null, outlook: [], supplies: [] });
});

test("campaign presentation escapes captured names and exposes one primary handoff", () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve("../src/renderer/campaign.js"), "utf8"), context);
  const model = campaign(state({}, profile("<Priest>", { ledger: ledger(2) })));
  const markup = context.window.CampaignView.render(model, { esc: v => String(v).replaceAll("<", "&lt;").replaceAll(">", "&gt;") });
  assert.equal((markup.match(/data-campaign-primary/g) || []).length, 1);
  assert.match(markup, /data-nav="preparation".*data-campaign-recipe="100"/s);
  assert.match(markup, /&lt;Priest&gt;/);
  assert.doesNotMatch(markup, /<Priest>/);
});

test("campaign handoff only sets a recipe on the owning character and keeps its craft count", () => {
  const context = { window: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve("../src/renderer/campaign.js"), "utf8"), context);
  const model = { dataset: { campaignOwner: "Mage" } };
  const button = { dataset: { nav: "preparation", campaignRecipe: "102", campaignSkill: "171", campaignCrafts: "2" }, closest: () => model };
  const selections = [];
  const preparation = { save: (owner, options) => selections.push([owner, options.recipeId, options.skillLineId, options.crafts]) };
  assert.equal(context.window.CampaignView.handleHandoff(button, "Priest", preparation), false);
  assert.deepEqual(selections, []);
  assert.equal(context.window.CampaignView.handleHandoff(button, "Mage", preparation), true);
  assert.deepEqual(selections, [["Mage", 102, 171, 2]]);
  button.dataset.campaignCrafts = "30";
  assert.equal(context.window.CampaignView.handleHandoff(button, "Mage", preparation), false);
});

test("one batch cannot promise the same Earthroot to two different recipes", () => {
  const { workshopPlan } = require("../src/core/campaign.cjs");
  const p = state().profiles[0], w = p.readiness.workshop;
  w.materials.items.push({ itemId: 2449, count: 1 });
  const rows = [20, 21].map(itemId => {
    w.recipes.items.push({ id: itemId, name: "Mix", skillLineId: 171, outputMin: 1, outputItemId: itemId,
      reagentsKnown: true, reagents: [material(2449, "Earthroot", 1)] });
    return { itemId, required: 1, projectedPurchase: 1, altStock: [{profileId:"alt", seenAt}] };
  });
  const alt = {...p, id:"alt", name:"Alt"};
  const model = { planning:{inventoryExact:true}, selectedRecipe:brew, shoppingList:{ rows } };
  const project = (on, time = now) => workshopPlan(structuredClone(model),p,[p,alt],on,time).shoppingList.rows;
  const local = project(false);
  assert.deepEqual(local.map(r=>r.steps.length),[1,0]);
  assert.deepEqual(local.map(r=>[r.altStock.length,r.crafters.length]),[[0,0],[0,0]]);
  assert.equal(project(true)[1].crafters[0].name,"Alt");
  assert.equal(project(true)[0].altStock.length,1);
  assert.deepEqual(project(true,now+8*86400000).map(r=>[r.steps.length,r.altStock.length,r.crafters.length]),[[0,0,0],[0,0,0]]);
});

test("saved set compares changed slots with custom weights and withholds partial totals",()=>{
  const {compareSet}=require("../src/core/sheet.cjs");
  const item = amount => ({classId:4,subclassId:0,inventoryType:11,requiredLevel:1,classes:null,stats:[{stat:"Intellect",amount}]});
  const ctx = {className:"Mage",level:20,weights:{Intellect:2}};
  const facts = new Map([[1,item(2)],[2,item(7)]]);
  const worn = new Map([[11,{itemId:1}],[12,{itemId:2}]]);
  const swap = [{slot:11,itemId:2},{slot:12,itemId:1}];
  assert.equal(compareSet(swap,worn,facts,ctx).delta,0);
  assert.equal(compareSet(swap.slice(0,1),worn,facts,ctx).delta,10);
  facts.get(2).requiredLevel=30;
  assert.equal(compareSet(swap,worn,facts,ctx).delta,null);
  facts.delete(2);
  assert.equal(compareSet(swap,worn,facts,ctx).delta,null);
  assert.equal(compareSet(swap,worn,facts,null),null);
});

test("pace preview follows remaining time, ignores stale data and stops at level-up",()=>{
  const source = fs.readFileSync("src/renderer/now.js","utf8");
  const forecast = vm.runInNewContext(source.slice(source.indexOf("  function forecast("),source.indexOf("  function sessionCard("))+"forecast",
    {Date:{now:()=>now},esc:s=>s});
  const a={character:{level:16,xpPercent:80},expedition:{endsAt:now+15*60000},training:{nextAt:17,nextSpells:[{name:"Test skill"}]}};
  const s={level:16,active:true,lastAt:now,levelsPerHour:.4};
  assert.match(forecast(a,s),/90%/);
  assert.match(forecast(a,{...s,levelsPerHour:2}),/Level 17 in reach.*[\s\S]*Test skill/);
  assert.equal(forecast(a,{...s,lastAt:now-100000}),"");
  assert.equal(forecast(a,{...s,level:15}),"");
  assert.equal(forecast({...a,character:{level:16}},s),"");
});
