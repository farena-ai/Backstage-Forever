"use strict";
// Now page: real main/preload/renderer, synthetic character and live frame.
const { navigate } = require("./player-navigation.cjs");
const { _electron: electron } = require("playwright");
const fs = require("node:fs/promises"), os = require("node:os"), path = require("node:path"), assert = require("node:assert/strict");
const { testWindow, launch: launchElectron } = require("./test-window.cjs");
const { defaultState, validateState } = require("../src/core/validation.cjs");
(async () => {
  const root = await fs.realpath(os.tmpdir()), dir = await fs.mkdtemp(path.join(root, "forever-now-"));
  let app;
  const capture = path.join(__dirname, "..", ".superpowers", "sdd", "now-captures");
  await fs.mkdir(capture, { recursive: true });
  const watchdog = setTimeout(() => { console.error("Now fixture exceeded 150 seconds"); app?.process().kill(); process.exitCode = 1; }, 150000);
  try {
    const profile = { id: "Alpha", name: "Alpha", className: "Hunter", realm: "Synthetic", level: 15, race: "Tauren", faction: "Horde", goals: [], notes: "", location: { zone: "The Barrens", mapId: 1413, x: 0.52, y: 0.29 }, journal: { levels: [{ level: 13, at: 1700000000, played: 30000 }, { level: 14, at: 1700003600, played: 33000 }, { level: 15, at: 1700009000, played: 38400 }], firsts: [{ key: "flight", at: 1700002000 }], zones: [1411, 1413, 1454, 1456, 1412, 1441], played: 39000 },
      quests: [{ id: 96, title: "Call of Water", complete: true, objectives: [] }, { id: 5728, title: "Hidden Enemies", complete: false, objectives: [{ text: "0/1 Bazzalan slain", done: false, type: "monster", required: 1, fulfilled: 0 }, { text: "0/1 Jergosh the Invoker slain", done: false, type: "monster", required: 1, fulfilled: 0 }] }] };
    profile.source = { kind: "wow-addon", id: "synthetic-alpha", updatedAt: new Date().toISOString() };
    profile.clientBuild = require("../data/forever/pack.json").build;
    profile.readiness = { workshop: { professions: { observedAt: profile.source.updatedAt, complete: true,
      items: [{ skillLineId: 182, professionId: 182, name: "Herbalism", rank: 50, maxRank: 75 }] } } };
    const alternate = { ...profile, id: "Beta", name: "Beta", journal: undefined,
      source: { ...profile.source, id: "synthetic-beta" },
      location: { zone: "Mulgore", mapId: 1412, x: 0.36, y: 0.18 },
      quests: [{ id: 96294, title: "A Darker Truth", complete: true, objectives: [] }] };
    const initial = { ...defaultState(), onboarded: true, activeProfileId: "Alpha", profiles: [profile, alternate], provider: { id: "ollama", model: "fixture", endpoint: "http://127.0.0.1:11434" } };
    await fs.writeFile(path.join(dir, "state.json"), JSON.stringify(validateState(initial)));
    const repo = path.resolve(__dirname, "..");
    await fs.writeFile(path.join(dir, "package.json"), JSON.stringify({ name: "backstage-forever-now-fixture", version: "0.15.0", main: "fixture-main.cjs" }));
    await fs.writeFile(path.join(dir, "fixture-main.cjs"), `
      const load=require('node:module').createRequire(${JSON.stringify(path.join(repo, "package.json"))});
      load('./src/core/model-catalog.cjs').listModels=async()=>({models:[],source:'fixture'});
      load('./src/core/claude.cjs').status=async()=>({available:false,connected:false});
      load('./src/core/game-runtime.cjs').GameRuntime.prototype.probe=async()=>({state:'not-running',launchAvailable:false});
      load('./src/core/voice.cjs').VoiceService.prototype.capabilities=async()=>({available:false,recognizers:[],voices:[]});
      const L=load('./src/core/live-bridge.cjs');
      const guid='Player-4373-0000002A';
      L.rememberLiveKey('synthetic-alpha', guid);
      globalThis.fixtureCharacterHash=L.identityHash(guid);
      L.LiveBridge.prototype.readPreference=function(){globalThis.liveFixture={bridge:this};return false;};L.LiveBridge.prototype.start=function(){};
      load('./src/main.cjs');
    `);
    app = await launchElectron(electron, { args: [dir], env: { ...process.env, BF_USER_DATA: dir }, timeout: 20000 });
    const page = await testWindow(app);
    page.setDefaultTimeout(10000);
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1500, 1000));
    await page.evaluate(() => localStorage.setItem("bf-setup-v4", "complete"));
    await page.reload();
    // The app opens on Now.
    await page.locator("[data-now]").waitFor();
    await page.locator("[data-now-body] .now-step").first().waitFor();
    const living = page.locator("[data-living-now]");
    await living.waitFor({timeout:5000});
    assert.ok((await living.locator("[data-living-mode]").innerText()).trim());
    assert.ok(await living.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await page.screenshot({path:path.join(capture,"living-now.png")});
    await living.locator("[data-living-jump=log]").click();
    assert.equal(await page.evaluate(() => document.activeElement.matches(".now-questlog")), true);
    await page.locator("[data-now-title]").scrollIntoViewIfNeeded();
    const a = await page.evaluate(() => NowView._state().advice);
    assert.equal(a.status, "ok");
    assert.equal(a.character.name, "Alpha");
    assert.ok(a.log.ready.some((q) => q.title === "Call of Water"), "finished quest is offered as a hand-in");
    assert.ok(a.next && a.zones.length >= 1, "a zone to level in");
    await page.evaluate(() => {
      const profile = state.profiles.find(row => row.id === state.activeProfileId);
      const pin = {
        id: "smoke-hotfix-pin", profileId: profile.id, sourceId: profile.source.id, build: profile.clientBuild,
        baselineAt: "2026-11-15T00:00:00.000Z", kind: "quest", questId: 5863, title: "The Dunemaul Compound",
      };
      ObjectiveView.init(() => ({ ...state, objectives: [pin] }));
      NowView.repaint();
    });
    const hotfix = page.locator(".objective-hotfix");
    await hotfix.getByText("Something changed", { exact: true }).waitFor();
    assert.match(await hotfix.innerText(), /Gor’marok respawns sooner/);
    await hotfix.getByRole("button", { name: "Mark as read" }).click();
    await hotfix.waitFor({ state: "detached" });
    await page.evaluate(() => NowView.repaint());
    assert.equal(await hotfix.count(), 0, "the matching pin stays marked as read after repaint");
    await page.evaluate(() => { ObjectiveView.init(() => state); NowView.repaint(); });
    const paintedZone = page.locator(".now-zones li[data-zone-art] button:not(:disabled)").first();
    const paint = () => paintedZone.evaluate((button) => {
      const style = getComputedStyle(button);
      return [style.backgroundImage, style.backgroundSize, style.backgroundRepeat];
    });
    const normalPaint = await paint();
    assert.match(normalPaint[0], /map-\d+\.webp/);
    await paintedZone.hover();
    assert.deepEqual(await paint(), normalPaint, "hover preserves the zone artwork and its layout");
    await page.mouse.move(0, 0);
    await paintedZone.focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    assert.equal(await paintedZone.evaluate((button) => button.matches(":focus-visible")), true);
    assert.deepEqual(await paint(), normalPaint, "keyboard focus preserves the zone artwork and its layout");
    const steps = await page.locator(".now-step h3").allTextContents();
    assert.match(steps[0], /Hand in/);
    assert.ok(steps.some((t) => /Continue/.test(t)), "active quest step");
    assert.equal(await page.locator(".now-step:visible").count(), 1);
    await page.locator("[data-now-live]").getByText(/Level 15 Hunter/).waitFor();
    // You are here: the zone card, with every row able to open the map dialed in.
    await page.locator(".now-zonecard h2").getByText("The Barrens").waitFor();
    assert.ok(await page.locator(".now-zonecard .now-zr").count() >= 2, "zone card lists places nearby");
    assert.ok(await page.locator(".now-zonecard [data-now-map]").count() >= 2);
    // Entering a new zone: a painted arrival banner that dismisses itself.
    await page.evaluate(() => NowView._arrive({ mapId: 1413, name: "The Barrens", band: { min: 10, max: 25 }, questsForYou: 54 }));
    await page.locator(".bf-arrive").getByText("The Barrens").waitFor();
    await page.screenshot({ path: path.join(capture, "now-arrival.png") });
    await page.locator(".bf-arrive").click(); await page.locator(".bf-arrive").waitFor({ state: "detached" });
    await page.screenshot({ path: path.join(capture, "now.png") });
    const watch = page.locator("[data-field-watch-panel]");
    await watch.locator("summary").click();
    await watch.getByRole("button", { name: "Tell me when I reach level 16", exact: true }).click();
    await watch.getByText("Watching for class training at level 16.").waitFor();
    assert.equal(await watch.getByText("Level 16 class training", { exact: true }).count(), 0);
    // Live frame in another zone: Now refreshes from it.
    await app.evaluate(() => { const b = liveFixture.bridge; b.enabled = true; b.frame = { version: 2, seq: 1, combat: false, characterHash: fixtureCharacterHash, mounted: false, position: { mapId: 1413, x: 0.51, y: 0.30, facing: 1 }, level: 16, receivedAt: Date.now() }; b.signal = "live"; b.emit(); });
    await page.locator("[data-now-live]").getByText(/Level 16/).waitFor({ timeout: 15000 });
    await watch.getByText("Level 16 class training", { exact: true }).waitFor({ timeout: 15000 });
    await watch.getByRole("button", { name: "Stop watching", exact: true }).click();
    await watch.getByText("Level 16 class training", { exact: true }).waitFor({ state: "detached" });
    // A saved character has finished first-run setup. The card must not come back.
    assert.equal(await page.locator(".now-setup").count(), 0, "A saved character retires the first-run setup card");
    await page.locator(".now-session").waitFor();
    // Playing on: a level-up celebrates, a death puts "run back to your body" first.
    const frame = (o) => app.evaluate((_e, o) => { const b = liveFixture.bridge; b.frame = { version: 3, combat: false, dead: false, characterHash: fixtureCharacterHash, mounted: false, level: 16, xpPercent: 40, position: { mapId: 1413, x: 0.51, y: 0.30, facing: 1 }, ...o, receivedAt: Date.now() }; b.signal = "live"; b.emit(); }, o);
    await frame({ seq: 2, position: { mapId: 1413, x: 0.53, y: 0.31, facing: 1 } });
    await frame({ seq: 3, level: 17, xpPercent: 1, position: { mapId: 1413, x: 0.55, y: 0.33, facing: 1 } });
    await page.locator(".bf-celebrate [data-bf-level]").getByText("17", { exact: true }).waitFor(); await page.locator(".bf-celebrate").getByText("You reached level 17").waitFor(); await page.waitForTimeout(1400);
    await page.screenshot({ path: path.join(capture, "now-level-up.png") });
    await page.locator("[data-celebrate-close]").click(); await page.locator(".bf-celebrate").waitFor({ state: "detached" });
    await frame({ seq: 4, level: 17, dead: true, position: { mapId: 1413, x: 0.56, y: 0.34, facing: 1 } });
    await page.locator(".now-step.now-death").waitFor({ timeout: 15000 });
    assert.match(await page.locator(".now-step h3").first().innerText(), /You died/);
    // Live moments: the death screen opens over the app; "Back to it" closes it.
    await page.locator(".bf-death").waitFor({ timeout: 15000 });
    await page.waitForTimeout(1500); await page.screenshot({ path: path.join(capture, "death-screen.png") });
    await page.locator("[data-death-close]").click(); await page.locator(".bf-death").waitFor({ state: "detached" });
    const s = await page.evaluate(() => NowView._state().session);
    assert.equal(s.deaths, 1); assert.equal(s.level, 17);
    await page.screenshot({ path: path.join(capture, "now-session.png"), fullPage: true });
    await frame({ seq: 5, level: 17, dead: false, position: { mapId: 1413, x: 0.51, y: 0.30, facing: 1 } });
    // Link audit: every "Show on map" on Now dials in on exactly its target, with what to do there.
    const showMore = async () => {
      const summary = page.locator(".now-followups:not([open]) > summary");
      if (await summary.count()) await summary.click();
    };
    await showMore();
    const mapLinks = await page.locator("[data-now-map]:visible").evaluateAll((els) => els.map((e) => JSON.parse(e.dataset.nowMap)));
    assert.ok(mapLinks.length >= 4, `expected several map links, got ${mapLinks.length}`);
    assert.ok(mapLinks.every((l) => l.goal && l.goal.title), "every map link says what to do there");
    for (let i = 0; i < mapLinks.length; i++) {
      const want = mapLinks[i];
      if (i) { await page.locator('[data-nav="now"]').first().click(); await page.locator("[data-now-body] .now-step").first().waitFor(); }
      await showMore();
      // Click the link for this exact target (nearest-first lists may reorder as the position updates).
      const at = await page.locator("[data-now-map]").evaluateAll((els, w) => els.findIndex((e) => e.dataset.nowMap === JSON.stringify(w)), want);
      if (at < 0) continue;
      await page.locator("[data-now-map]").nth(at).click();
      await page.locator("[data-world-map]").waitFor();
      await page.waitForFunction((w) => { const f = WorldMapView._state().focused; return f && f.pin.mapId === w.mapId && (w.npcId ? f.pin.npcId === w.npcId : Math.hypot(f.pin.x - w.x, f.pin.y - w.y) < 1e-6); }, want);
      const got = await page.evaluate(() => ({ selected: WorldMapView._state().selected === WorldMapView._state().focused.pin, title: document.querySelector("[data-wm-goal] h4")?.textContent }));
      assert.ok(got.selected, `link ${i} selects its target`);
      assert.equal(got.title, want.goal.title, `link ${i} shows its goal`);
      if (i === 0) await page.screenshot({ path: path.join(capture, "now-to-map.png") });
    }
    // Leave the audit on a map focused on a Now link (the loop may end on Now).
    await page.locator('[data-nav="now"]').first().click(); await page.locator("[data-now-body] .now-step").first().waitFor();
    await page.locator("[data-now-map]:visible").first().click(); await page.locator("[data-world-map]").waitFor();
    await page.waitForFunction(() => Boolean(WorldMapView._state().focused));
    // "Show the full map" leaves focus mode.
    await page.locator('[data-wm-act="unfocus"]').click();
    assert.equal(await page.evaluate(() => WorldMapView._state().focused), null);
    // Hover any quest: a rich card with how to do it (no click needed).
    await page.locator('[data-nav="now"]').first().click(); await page.locator("[data-now-body] .now-step").first().waitFor();
    const hoverTarget = page.locator("[data-now-body] [data-quest-open]:visible").first();
    await hoverTarget.hover();
    // Now may redraw under the resting pointer on a slow runner: nudge the mouse once more if needed.
    if (!(await page.locator(".hover-card").waitFor({ timeout: 4000 }).then(() => true, () => false))) { await page.mouse.move(5, 5); await hoverTarget.hover({ position: { x: 12, y: 8 } }); }
    await page.locator(".hover-card").waitFor({ timeout: 10000 }).catch(async (e) => { console.log("HOVER DIAG", JSON.stringify(await page.evaluate(() => ({ profile: document.getElementById("active-character")?.value, target: document.querySelector("[data-now-body] [data-quest-open]")?.outerHTML.slice(0, 200) })))); throw e; }); await page.waitForTimeout(300);
    assert.match(await page.locator(".hover-card").innerText(), /Click to open the quest/);
    await page.screenshot({ path: path.join(capture, "hover-card.png") });
    await page.mouse.move(5, 5); await page.mouse.down(); await page.mouse.up();
    // Every "Open quest" on Now opens that exact quest.
    await page.locator('[data-nav="now"]').first().click(); await page.locator("[data-now-body] .now-step").first().waitFor();
    await showMore();
    const questIds = [...new Set(await page.locator("[data-now-body] [data-quest-open]").evaluateAll((els) => els.map((e) => Number(e.dataset.questOpen))))].slice(0, 4);
    assert.ok(questIds.length >= 2);
    // Now can refresh between visits (new advice after a live frame), so read its quests each time.
    for (let i = 0; i < questIds.length; i++) {
      await page.locator('[data-nav="now"]').first().click(); await page.locator("[data-now-body] .now-step").first().waitFor(); await page.waitForTimeout(300);
      await showMore();
      const shown = [...new Set(await page.locator("[data-now-body] [data-quest-open]:visible").evaluateAll((els) => els.map((e) => Number(e.dataset.questOpen))))];
      const id = shown[i] ?? shown[0];
      await page.locator(`[data-now-body] [data-quest-open="${id}"]:visible`).first().click();
      await page.locator(`[data-quest-control="detail:${id}"]`).waitFor();
    }
    // The quest page shows where to go; each place opens the map dialed in with what to do.
    const tile = page.locator(".quest-where .quest-map-btn").first();
    await tile.waitFor();
    await page.screenshot({ path: path.join(capture, "quest-page.png"), fullPage: true });
    const wantTile = JSON.parse(await tile.getAttribute("data-map-focus"));
    await tile.click();
    await page.locator("[data-world-map]").waitFor();
    await page.waitForFunction((w) => WorldMapView._state().focused?.goal?.title === w.goal.title, wantTile);
    // Live quest pages: Call of Water was handed in since the last save, so it moves to "Just completed".
    await page.locator('[data-nav="now"]').first().click();
    await frame({ seq: 6, level: 17, position: { mapId: 1413, x: 0.51, y: 0.30, facing: 1 }, questLog: [{ id: 5728, complete: false }], turnedIn: [96] });
    await page.locator(".now-done").getByText("Call of Water").waitFor({ timeout: 15000 });
    assert.match(await page.locator(".now-questlog h2").innerText(), /Live/);
    assert.ok(!(await page.locator(".now-step h3").allTextContents()).some((t) => /Call of Water/.test(t)), "a handed-in quest is not a step any more");
    // Layout: the action leads at both sizes, with a paired desktop row and a compact stack.
    for (const [width, height, compact] of [[1500, 1000, false], [1000, 700, true]]) {
      await app.evaluate(({ BrowserWindow }, size) => BrowserWindow.getAllWindows()[0].setSize(...size), [width, height]);
      await page.waitForFunction((w) => Math.abs(innerWidth - w) < 50, width);
      await page.locator(".now-overview").evaluate((el) => el.scrollIntoView({ block: "start" }));
      const layout = await page.evaluate(() => {
        const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
        const next = rect(".now-next"), progress = rect(".now-session");
        const region = document.querySelector(".now-page");
        return { sameRow: Math.abs(next.top - progress.top) < 1 && progress.left >= next.right,
          stacked: progress.top >= next.bottom,
          setupGone: !document.querySelector(".now-setup"),
          overflows: region.scrollWidth > region.clientWidth + 8 };
      });
      assert.ok(compact ? layout.stacked : layout.sameRow, JSON.stringify(layout));
      assert.ok(layout.setupGone && !layout.overflows, JSON.stringify(layout));
    }
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1500, 1000));
    // The running game still has an older addon: Now asks for one /reload.
    await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler("backstage:gameStatus"); ipcMain.handle("backstage:gameStatus", () => ({ connected: true, addonCurrent: true, addonVersion: "0.21.0", loadedCaptureVersion: "0.20.0", lastSync: new Date(Date.now() - 60000).toISOString(), addonUpdatedAt: new Date(Date.now() - 33000).toISOString(), runtime: { state: "running" } })); });
    await page.locator('[data-nav="now"]').first().click();
    await page.locator('[data-now-act="refresh"]').click();
    await page.locator(".now-reload").getByText(/last save came from Backstage Forever 0\.20\.0/).waitFor();
    assert.match(await page.locator(".now-reload").innerText(), /27 seconds before the update landed/, "an early reload is named with times");
    // WoW wrote a save after the update landed: one /reload is enough, the banner goes.
    await app.evaluate(({ ipcMain }) => { ipcMain.removeHandler("backstage:gameStatus"); ipcMain.handle("backstage:gameStatus", () => ({ connected: true, addonCurrent: true, addonVersion: "0.21.0", loadedCaptureVersion: "0.20.0", lastSync: new Date(Date.now() - 60000).toISOString(), addonUpdatedAt: new Date(Date.now() - 33000).toISOString(), savedAt: new Date(Date.now() - 10000).toISOString(), runtime: { state: "running" } })); });
    await page.locator('[data-now-act="refresh"]').click();
    await page.waitForFunction(() => !document.querySelector(".now-reload"));
    // Help → Commands explains every command and filters as you type.
    await page.locator('[data-nav="guide"]').first().click();
    await page.locator('[data-nav="commands"]').first().click();
    await page.locator("[data-commands]").waitFor();
    assert.ok(await page.locator(".cmd-row code.cmd-name").count() >= 15);
    await page.screenshot({ path: path.join(capture, "commands.png"), fullPage: true });
    await page.locator("[data-cmd-filter]").fill("trainer");
    const names = await page.locator("[data-cmd-list] .cmd-name").allTextContents();
    assert.ok(names.includes("/bf train") && !names.includes("/bf junk [on|off]"), names.join(","));
    // Help → Data coverage: zone cards per faction.
    await page.locator('[data-nav="coverage"]').first().click();
    await page.locator(".cov-card").first().waitFor();
    assert.ok(await page.locator(".cov-card").count() >= 30);
    await page.locator('[data-cov-faction="Alliance"]').click();
    await page.waitForFunction(() => CoverageView._state().faction === "Alliance");
    await page.screenshot({ path: path.join(capture, "coverage.png"), fullPage: true });
    // Characters → Talents explains itself without game data (no install in this fixture).
    await page.locator('[data-nav="characters"]').first().click();
    await page.locator('[data-nav="talents"]').first().click();
    await page.locator("[data-talents] .tal-empty").first().waitFor();
    assert.match(await page.locator("[data-talents]").innerText(), /Talent trees aren't available yet|Choose a character/);
    // Characters → Journey: painted badge wall, speed splits, rested planner; a new badge celebrates once.
    await page.evaluate(() => localStorage.removeItem("bf-badges-seen"));
    await page.locator('[data-nav="journey"]').first().click();
    await page.locator(".jr-badge.earned").first().waitFor();
    const earned = await page.locator(".jr-badge.earned strong").allTextContents();
    assert.ok(earned.includes("Level 10") && earned.includes("Taking wing") && earned.includes("Wanderer") && earned.includes("Fast learner"), earned.join(","));
    assert.equal(await page.locator(".jr-splits li").count(), 2);
    await page.screenshot({ path: path.join(capture, "journey.png"), fullPage: true });
    await page.evaluate(() => JourneyView._show({ id: "first-dungeon", name: "Into the depths", how: "Enter your first dungeon." }, 1));
    await page.locator(".bf-badge-pop").getByText("Into the depths").waitFor();
    await page.screenshot({ path: path.join(capture, "badge-pop.png") });
    // Adventure link audit (0.31): every painted card and button opens the page its label names.
    const toAdventure = async () => { await page.locator('[data-nav="adventure"]').first().click(); await page.locator(".adventure-page").waitFor(); };
    await toAdventure();
    assert.equal(await page.locator(".adventure-page .page-hero.ph-art-adventure").count(), 1, "Adventure wears the shared banner");
    assert.match(await page.locator(".adventure-page .ph-sub").innerText(), /Level 15 Hunter.*1.*of 2 quests ready/);
    await page.screenshot({ path: path.join(capture, "adventure.png"), fullPage: true });
    for (const [task, dest, ready] of [["dungeon", "dungeons", "[data-atlas]"], ["profession", "preparation", "[data-preparation]"]]) {
      await page.locator(`.situation-cards [data-task="${task}"]`).click();
      await page.waitForFunction((d) => page === d, dest); await page.locator(ready).waitFor();
      await toAdventure();
    }
    const zoneCard = page.locator('.situation-cards [data-task="session"]');
    assert.match(await zoneCard.getAttribute("class"), /zone-savanna/, "the saved zone's card shows that zone's vista");
    await zoneCard.click();
    await page.locator("[data-world-map]").waitFor();
    await page.waitForFunction(() => WorldMapView._state().model?.mapId === 1413, null, { timeout: 15000 });
    await toAdventure();
    // Every visible button that names a page, with the quest-session tool unfolded.
    await page.evaluate(() => PlayerNavigation.reveal(root, "coach-quest-plan"));
    const navs = await page.locator(".adventure-page button[data-nav]").evaluateAll((ns) => ns.filter((n) => n.getClientRects().length).map((n) => ({ nav: n.dataset.nav, text: n.textContent.trim() })));
    for (const required of ["quest-guide", "dungeons", "preparation"]) assert.ok(navs.some(({ nav }) => nav === required), JSON.stringify(navs));
    for (const { nav, text } of navs) {
      await page.locator(`.adventure-page button[data-nav="${nav}"]`, { hasText: text }).filter({ visible: true }).first().click();
      await page.waitForFunction((d) => page === d, nav, { timeout: 5000 }).catch(() => { throw new Error(`Adventure "${text}" did not open ${nav}`); });
      await toAdventure();
    }
    // Field guide and Characters: their buttons land where they say.
    for (const from of ["guide", "characters"]) {
      const open = async () => { await page.locator(`[data-nav="${from}"]`).first().click(); await page.waitForFunction((f) => page === f, from); await page.locator(".page-hero").first().waitFor(); };
      await open();
      const list = await page.locator(".content > :not(.player-section) button[data-nav], .content .bf-page button[data-nav]").evaluateAll((ns) => [...new Set(ns.filter((n) => n.getClientRects().length).map((n) => n.dataset.nav))]);
      for (const nav of list) {
        await open();
        await page.locator(`.content > :not(.player-section) button[data-nav="${nav}"], .content .bf-page button[data-nav="${nav}"]`).filter({ visible: true }).first().click();
        await page.waitForFunction((d) => page === d, nav, { timeout: 5000 });
      }
    }
    await page.locator('[data-nav="now"]').first().click();
    // Emulate an open game refreshing its strip between clicks. The lone synthetic
    // frame would otherwise expire while Now's four-second refresh is throttled.
    await app.evaluate(() => {
      const bridge = liveFixture.bridge;
      bridge.now = () => bridge.frame?.receivedAt ?? Date.now();
    });
    const ready = [{ id: 844, complete: true }, { id: 845, complete: true }];
    await frame({ seq: 7, questLog: [...ready, { id: 5728, complete: false }], turnedIn: [] });
    await page.locator('[data-now-loop-action="start"]').click();
    const stops = page.locator("[data-wm-quest-stop]");
    // The map can repaint between the first pin appearing and the loop settling.
    const loopLabels = await page.waitForFunction(() => {
      const labels = Array.from(document.querySelectorAll("[data-wm-quest-stop]"), row => row.innerText);
      return labels.length === 2 && /Next stop · Verified turn-in/i.test(labels[0]) && labels;
    }).then(handle => handle.jsonValue()).catch(async (error) => {
      const details = await page.evaluate(async () => ({ page, receipt: await backstage.questLoop(), mapId: WorldMapView._state().model?.mapId, now: NowView._state().advice?.canPlanLoop, startError: document.querySelector('[data-now-loop-action="start"]')?.title }));
      throw new Error(`The nearby quest loop did not open: ${JSON.stringify(details)}`, { cause: error });
    });
    assert.equal(loopLabels.length, 2);
    assert.match(loopLabels[0], /Next stop · Verified turn-in/i);
    const shared = await page.evaluate(async () => {
      const now = await backstage.levelingAdvice();
      const map = await backstage.questLoop();
      const companion = await backstage.askCompanion({ provider: "ollama", prompt: "What should I do next?", profileId: "Alpha", shareProfile: true, memoryIds: [] });
      return { now: now.nextAction, map: map.nextAction, companion, nowDecision: now.guidance, mapDecision: map.guidance };
    });
    assert.deepEqual(shared.now, shared.map);
    assert.equal(shared.nowDecision.key, shared.now.key);
    assert.equal(shared.nowDecision.revision, shared.mapDecision.revision);
    assert.equal(shared.nowDecision.location, "Live");
    assert.equal(shared.nowDecision.evidence, shared.mapDecision.evidence);
    assert.ok(shared.nowDecision.evidence && shared.companion.text.includes(shared.nowDecision.evidence));
    assert.equal(shared.now.kind, "turnin");
    assert.equal(shared.companion.characterContext.kind, "live");
    for (const text of [shared.now.title, shared.now.destination, shared.now.where.mapName]) {
      assert.ok(shared.companion.text.includes(text), shared.companion.text);
      await page.locator(".wm-guide").getByText(text, { exact: false }).first().waitFor();
    }
    await page.getByRole("button", { name: "Show next step on map" }).click();
    await page.waitForFunction(({ mapId, x, y }) => {
      const pin = WorldMapView._state().focused?.pin;
      return pin?.advisorPin && pin.mapId === mapId && pin.x === x && pin.y === y;
    }, shared.now.where);
    const pin = await page.evaluate(build => backstage.changeObjective({
      profileId: "Alpha", expectedId: null, sourceId: "synthetic-alpha", build,
      target: { kind: "quest", questId: 5728, title: "Hidden Enemies" },
    }), profile.clientBuild);
    assert.ok(pin);
    await page.locator('[data-nav="now"]').first().click();
    await page.locator(".now-step-priority").getByText(/Hidden Enemies/).waitFor();
    await page.locator("[data-now-loop]").getByText("Paused while your pinned quest is next.", { exact: true }).waitFor();
    const pinnedAdvice = await page.evaluate(async () => ({
      map: await backstage.questLoop(),
      companion: await backstage.askCompanion({ provider: "ollama", prompt: "What should I do next?", profileId: "Alpha", shareProfile: true, memoryIds: [] }),
    }));
    assert.equal(pinnedAdvice.map.nextAction.questId, 5728);
    assert.equal(pinnedAdvice.map.loop.currentIndex, 0);
    assert.match(pinnedAdvice.companion.text, /Hidden Enemies/);
    const firstId = pinnedAdvice.map.loop.stops[0].questId;
    const remaining = ready.filter((q) => q.id !== firstId);
    await frame({ seq: 8, characterHash: 0, questLog: remaining, turnedIn: [firstId] });
    assert.equal(await page.evaluate(async () => (await backstage.questLoop()).loop.currentIndex), 0);
    await frame({ seq: 9, questLog: [...remaining, { id: 5728, complete: false }], turnedIn: [firstId] });
    const held = await page.evaluate(() => backstage.questLoop());
    assert.equal(held.loop.currentIndex, 0);
    assert.equal(held.loop.stops[0].done, true, "the observed turn-in is retained while the loop holds its place");
    assert.equal(held.loop.pauseReason, "pinned-quest");
    await page.getByRole("button", { name: "Clear objective", exact: true }).click();
    await page.locator("[data-now-loop]").getByText("Nearby quest loop · Stop 2 of 2", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Show loop on map", exact: true }).click();
    await stops.first().waitFor();
    await stops.nth(1).locator('small', { hasText: "Next stop" }).waitFor();
    assert.match(await stops.first().innerText(), /Completed/);
    await frame({ seq: 10, questLog: [], turnedIn: [firstId, remaining[0].id] });
    await page.getByText("All stops completed.", { exact: true }).waitFor();
    await page.locator("#active-character").selectOption("Beta");
    await page.locator(".wm-guide").getByText("Hand in A Darker Truth", { exact: true }).waitFor();
    await page.locator(".wm-guide").getByText(/Last saved/).waitFor();
    assert.equal(await page.evaluate(() => Boolean(WorldMapView._state().focused?.pin?.advisorPin)), false);
    await page.locator('[data-nav="now"]').first().click();
    await page.locator(".now-step-priority").getByText(/A Darker Truth/).waitFor();
    await navigate(page, "assistant");
    await page.getByRole("button", { name: "What should I do next?" }).click();
    await page.locator("#share-profile").check();
    await page.getByRole("button", { name: "Send question" }).click();
    const savedReply = page.locator(".message.assistant").last();
    await savedReply.getByText(/Last saved quest log/).waitFor();
    assert.match(await savedReply.innerText(), /A Darker Truth.*Muln Earthfury.*Mulgore/s);
    await page.locator("#active-character").selectOption("Alpha");
    await page.locator('[data-nav="now"]').first().click();
    await page.waitForFunction(() => NowView._state().advice?.character?.name === "Alpha" && NowView._state().advice?.log?.live);
    await frame({ seq: 11, questLogHash: 0 });
    await page.waitForFunction(() => NowView._state().advice?.log?.live === false);
    await frame({ seq: 12, questLogHash: 0, questLog: [] });
    await page.waitForFunction(() => NowView._state().advice?.log?.live === true);

    await frame({ seq: 13, questLog: [{ id: 845, complete: true }, { id: 844, complete: false }] });
    await navigate(page, "assistant");
    await page.waitForFunction(() => companionCueHistory?.active.has(844));
    const cue = page.locator("[data-live-opportunity]");
    assert.equal(await cue.isVisible(), false, "Opening a ready log establishes a quiet baseline");
    const draft = page.locator('#chat-form [name="prompt"]');
    await draft.fill("My question in progress");
    await draft.evaluate(el => el.setSelectionRange(3, 8));
    const oldLog = [{ id: 845, complete: true }, { id: 844, complete: false }];
    const readyHash = ready.reduce((hash, quest) => (hash * 31 + quest.id % 251 + Number(quest.complete)) % 256, 0);
    await frame({ seq: 14, questLog: oldLog, questLogHash: readyHash });
    await page.waitForFunction(() => LiveLink.status().frame?.seq === 14 && !LiveLink.status().questPreview);
    assert.equal(await cue.isVisible(), false, "A partial live log is never announced");
    await frame({ seq: 15, questLog: ready, questLogHash: readyHash });
    await cue.getByText(/Hand in.*Plainstrider Menace/).waitFor();
    assert.equal(await page.locator("[data-companion-cue-body]").isVisible(), false, "A verified opportunity replaces the duplicate cue");
    const cueReceipts = await page.evaluate(async () => [(await backstage.levelingAdvice()).opportunity, (await backstage.questLoop()).opportunity]);
    assert.deepEqual(cueReceipts[0], cueReceipts[1]);
    assert.equal(cueReceipts[0].step.questId, 844);
    await cue.screenshot({ path: path.join(capture, "live-opportunity.png") });
    assert.deepEqual(await draft.evaluate(el => [el.value, el.selectionStart, el.selectionEnd, document.activeElement === el]),
      ["My question in progress", 3, 8, true]);
    await cue.getByRole("button", { name: "Show on map" }).click();
    await page.waitForFunction(() => {
      const target = WorldMapView._state().focused;
      return target?.pin.questId === 844 && Boolean(target.opportunityId);
    });
    const mapPin = page.locator("[data-wm-card] [data-objective-change]");
    assert.deepEqual(JSON.parse(await mapPin.getAttribute("data-objective-change")).target,
      { kind: "quest", questId: 844, title: "Plainstrider Menace" });
    await cue.getByText(/Hand in.*Plainstrider Menace/).waitFor();
    await navigate(page, "now");
    await cue.getByText(/Hand in.*Plainstrider Menace/).waitFor();
    await navigate(page, "assistant");
    await cue.getByText(/Hand in.*Plainstrider Menace/).waitFor();
    assert.equal(await page.locator("[data-companion-live-cue] [role=status]").textContent(), "", "Switching pages does not announce the same quest again");
    await frame({ seq: 16, combat: true });
    await cue.waitFor({ state: "hidden" });
    const pinnedQuest = { id: 5728, complete: false };
    await frame({ seq: 17, questLog: [{ id: 844, complete: false }, { id: 845, complete: false }, pinnedQuest] });
    await page.waitForFunction(() => companionCueHistory?.active.has(845));
    await page.evaluate(async build => {
      state = await mutateStateCall(() => backstage.changeObjective({
        profileId: "Alpha", expectedId: null, sourceId: "synthetic-alpha", build,
        target: { kind: "quest", questId: 5728, title: "Hidden Enemies" },
      }));
    }, profile.clientBuild);
    await navigate(page, "now");
    await page.locator(".now-step-priority").getByText(/Hidden Enemies/).waitFor();
    const prior = await page.evaluate(() => backstage.questLoop());
    assert.equal(prior.nextAction.questId, pinnedQuest.id);
    assert.equal(prior.expedition, null);

    await frame({ seq: 18, questLog: [{ id: 844, complete: false }, ready[1], pinnedQuest] });
    const take = cue.getByRole("button", { name: "Take this stop", exact: true });
    await take.waitFor();
    const offered = await page.evaluate(() => backstage.questLoop());
    assert.equal(offered.opportunity.step.questId, ready[1].id);
    assert.equal(offered.opportunity.canAdd, true);
    await take.click();
    const goBack = page.getByRole("button", { name: "Return to previous route", exact: true });
    await goBack.waitFor();
    const accepted = await page.evaluate(async () => ({ now: await backstage.levelingAdvice(), map: await backstage.questLoop() }));
    assert.equal(accepted.now.nextAction.choice, "accepted-detour");
    assert.equal(accepted.now.nextAction.key, offered.opportunity.step.key);
    assert.deepEqual(accepted.now.nextAction, accepted.map.expedition.next);
    assert.ok((await page.evaluate(() => backstage.gameSnapshot())).state.objectives
      .some(objective => objective.profileId === "Alpha" && objective.questId === pinnedQuest.id),
    "Accepting a detour preserves the original pinned quest in the journal");
    assert.equal(await cue.isVisible(), false);

    await goBack.click();
    await page.locator(".now-step-priority").getByText(/Hidden Enemies/).waitFor();
    const returned = await page.evaluate(() => backstage.questLoop());
    assert.equal(returned.nextAction.key, prior.nextAction.key);
    assert.equal(returned.expedition, null, "undo retires the temporary expedition and restores the original route");
    assert.equal(await page.evaluate(id => backstage.adventureOpportunity(id, "add"), offered.opportunity.id), false);
    await page.getByRole("button", { name: "Clear objective", exact: true }).click();
    await page.waitForFunction(async () => !(await backstage.questLoop()).expedition && state.objectives.length === 0);

    await navigate(page, "assistant");
    await draft.fill("");
    await navigate(page, "now");

    // The expedition shares exactly one live decision across all three views.
    await frame({ seq: 19, questLog: ready, turnedIn: [] });
    await page.waitForFunction(() => NowView._state().advice?.log?.ready?.some(q => q.id === 844));
    const detourCard = page.locator("[data-adventure-outlook], [data-now-double-duty]");
    const openDetour = detourCard.getByRole("button", { name: "Preview stops on map" });
    await openDetour.waitFor();
    assert.equal(await openDetour.count(), 1, "Now presents a single preview action for the detour");
    const beforePreview = await page.evaluate(() => backstage.levelingAdvice());
    assert.equal(beforePreview.detour.status, "opportunity");
    await openDetour.click();
    await page.locator("[data-world-map]").waitFor();
    const detourPreview = page.locator("[data-wm-detour]");
    try { await detourPreview.getByText("Alternate stops", { exact: true }).waitFor(); }
    catch (error) {
      console.error(await page.evaluate(async () => ({
        map: WorldMapView._state().model?.mapId, focus: WorldMapView._state().focused?.pin?.id,
        offer: (await backstage.levelingAdvice()).detour?.key, slot: document.querySelector("[data-wm-detour]")?.outerHTML,
      })));
      throw error;
    }
    assert.ok((await detourPreview.innerText()).includes(beforePreview.detour.original.title));
    assert.deepEqual((await page.evaluate(() => backstage.levelingAdvice())).nextAction, beforePreview.nextAction);
    const mapFocus = page.getByRole("button", { name: "Focus on my plan" });
    const allPins = await page.evaluate(() => WorldMapView._state().visible);
    await mapFocus.click();
    assert.equal(await mapFocus.getAttribute("aria-pressed"), "true");
    assert.ok(await page.evaluate((before) => WorldMapView._state().visible < before, allPins));
    await mapFocus.click();
    await detourCard.getByRole("button", { name: /^(Keep my plan|Not now)$/ }).click();
    await detourPreview.waitFor({ state: "hidden" });
    await navigate(page, "now");
    await openDetour.waitFor({ state: "hidden" });
    await page.getByText("Plan a timed expedition", { exact: true }).click();
    await page.getByLabel("Expedition session length").selectOption("15");
    await page.getByRole("button", { name: "Start expedition", exact: true }).click();
    const expeditionCard = page.locator("[data-now-expedition-card]");
    const currentStop = expeditionCard.locator('[aria-current="step"]');
    await currentStop.waitFor();
    assert.match(await expeditionCard.innerText(), /15 minute session/);
    const expeditionStart = await page.evaluate(async () => (await backstage.levelingAdvice()).expedition);
    assert.equal(expeditionStart.next.kind, "turnin");
    assert.equal(expeditionStart.next.source, "live");
    assert.ok((await currentStop.innerText()).includes(expeditionStart.next.title));
    await expeditionCard.screenshot({ path: path.join(capture, "live-expedition.png") });
    await expeditionCard.getByRole("button", { name: "Show next stop" }).click();
    const mapStop = page.locator(".wm-guide").filter({ hasText: "Expedition next stop" });
    await mapStop.getByText(expeditionStart.next.title, { exact: true }).waitFor();
    const future = expeditionStart.stops[1];
    await mapFocus.click();
    const futureStop = page.locator("[data-wm-expedition-stop]").filter({ hasText: future.title });
    await futureStop.click();
    await page.waitForFunction((questId) => WorldMapView._state().focused?.pin.questId === questId, future.questId);
    await mapStop.getByRole("button", { name: "Show next step on map" }).click();
    await page.waitForFunction((questId) => WorldMapView._state().focused?.pin.questId === questId, expeditionStart.next.questId);
    await mapFocus.click();
    const stillReady = ready.filter(q => q.id !== expeditionStart.next.questId);
    await frame({ seq: 20, questLog: stillReady, turnedIn: [expeditionStart.next.questId] });
    await page.waitForFunction(async (id) => (await backstage.questLoop()).nextAction?.questId === id, stillReady[0].id);
    const expeditionAfter = await page.evaluate(async () => ({
      now: await backstage.levelingAdvice(), map: await backstage.questLoop(),
    }));
    assert.deepEqual(expeditionAfter.now.nextAction, expeditionAfter.map.nextAction);
    assert.deepEqual(expeditionAfter.now.expedition.completed.map(x => x.questId), [expeditionStart.next.questId]);
    const fieldGuide = await page.evaluate(() => backstage.fieldGuide("Alpha", "What is my next expedition stop?"));
    assert.deepEqual(fieldGuide.step, expeditionAfter.now.nextAction);
    await assert.rejects(page.evaluate(() => backstage.fieldGuide("Beta", "What is my next stop?")), /action could not be completed/i);
    await mapStop.getByText(expeditionAfter.map.nextAction.title, { exact: true }).waitFor();
    await page.waitForFunction(({ x, y, questId }) => {
      const pin = WorldMapView._state().focused?.pin;
      return pin?.advisorPin && pin.questId === questId && pin.x === x && pin.y === y;
    }, { ...expeditionAfter.map.nextAction.where, questId: expeditionAfter.map.nextAction.questId });
    await navigate(page, "assistant");
    const nextCard = page.locator("[data-companion-expedition]");
    await nextCard.getByText(expeditionAfter.map.nextAction.title, { exact: true }).waitFor();
    await nextCard.getByText("Turn-in confirmed", { exact: true }).waitFor();
    await nextCard.getByText("Live turn-in", { exact: true }).waitFor();
    await nextCard.getByText("This stop is in the zone used for your route.", { exact: true }).waitFor();
    const watches = page.locator("[data-companion-watches]");
    await watches.getByText("Nearby Watches", { exact: true }).click();
    const gatheringWatch = watches.getByRole("checkbox", { name: "Gathering spots for my saved skills" });
    assert.equal(await gatheringWatch.isChecked(), false);
    await gatheringWatch.check();
    await watches.getByText(/Saved skill 50 meets/).first().waitFor();
    assert.match(await watches.innerText(), /Live zone.*The Barrens.*Current availability is unknown/s);
    await page.getByRole("textbox", { name: "Your question", exact: true }).fill("What is my next stop?");
    await page.getByRole("button", { name: "Send question" }).click();
    const expeditionReply = page.locator(".message.assistant").last();
    await expeditionReply.getByText(/expedition’s next stop/i).waitFor();
    assert.ok((await expeditionReply.innerText()).includes(expeditionAfter.map.nextAction.title));
    await page.locator("#active-character").selectOption("Beta");
    await page.waitForFunction(async () => {
      const receipt = await backstage.questLoop();
      return receipt.profileId === "Beta" && !receipt.expedition && !document.querySelector("[data-companion-expedition]");
    });
    await watches.locator("summary").waitFor();
    assert.equal(await watches.locator('[data-field-watch-category="gathering"]').isChecked(), false, "Nearby Watches follow the selected character’s opt-in");
    await page.locator("#active-character").selectOption("Alpha");
    await navigate(page, "now");
    await expeditionCard.getByRole("button", { name: "End expedition", exact: true }).click();
    await expeditionCard.getByText("Plan a timed expedition", { exact: true }).waitFor();
    console.log("Live expedition passed shared next stop, matched turn-in replanning, actual Companion answer and alt isolation");

    await navigate(page, "characters");
    const legacy = page.locator("[data-legacy-roster]");
    await legacy.getByText("Legacy roster planner", { exact: true }).click();
    await legacy.getByText("Class milestones", { exact: true }).click();
    await legacy.getByLabel("Assign Hunter 25", { exact: true }).selectOption("Beta");
    assert.equal(await legacy.getByLabel("Assign Hunter 25", { exact: true }).inputValue(), "Beta");
    await legacy.screenshot({ path: path.join(capture, "legacy-roster.png") });

    await navigate(page, "world-map");
    const resources = page.locator("[data-wm-resource-atlas]");
    await resources.getByText("Living resource atlas", { exact: true }).click();
    await resources.getByText(/Current availability is unknown/).waitFor();

    await page.evaluate(() => {
      LivingAtlas.enable("Alpha", true);
      LivingAtlas.record("Alpha", 1413, { x: .52, y: .29 }, 1700010000000);
      LivingAtlas.record("Alpha", 1413, { x: .54, y: .31 }, 1700010001000);
    });
    await navigate(page, "journey");
    const replay = page.locator("[data-adventure-replay]");
    await replay.getByRole("heading", { name: "Level 13 recorded" }).waitFor();
    await replay.getByText("Chapters of your adventure", { exact: true }).click();
    await replay.locator("[data-replay-chapter]").getByText(/levels? logged/).first().waitFor();
    for (const milestone of ["First flight", "Level 14 recorded", "Level 15 recorded"]) {
      await replay.getByRole("button", { name: "Next", exact: true }).click();
      await replay.getByRole("heading", { name: milestone }).waitFor();
    }
    await replay.getByRole("button", { name: "Next", exact: true }).click();
    await replay.getByRole("heading", { name: "The Barrens" }).waitFor();
    assert.equal(await replay.getByRole("img", { name: "Recorded path within this zone" }).count(), 1);
    await replay.screenshot({ path: path.join(capture, "adventure-replay.png") });
    await replay.getByRole("button", { name: "Open saved stop on World Map" }).click();
    await page.locator("[data-world-map]").waitFor();
    await page.waitForFunction(() => WorldMapView._state().focused?.pin?.x === .54);
    const replayPin = await page.evaluate(() => WorldMapView._state().focused.pin);
    assert.equal(replayPin.kind, "recorded-trail");
    assert.equal(replayPin.source, "Your saved trail");
    console.log("Roadmap surfaces passed Legacy assignment, field guide owner guard, resource source labels and replay resume");
    await navigate(page, "now");

    // Follow WoW uses a real saved roster and live observations from the fixture bridge.
    const game = path.join(dir, "follow-wow-client");
    const file = path.join(game, "WTF", "Account", "Synthetic", "SavedVariables", "BackstageForever.lua");
    const heroes = [
      { id: "Player-4373-00000031", name: "Rill", mapId: 1413, zone: "The Barrens", className: "Hunter" },
      { id: "Player-4373-00000032", name: "Sable", mapId: 1412, zone: "Mulgore", className: "Mage" },
      { id: "Player-4373-00000033", name: "Tern", mapId: 1411, zone: "Durotar", className: "Shaman" },
    ];
    const saveRoster = async (active, count, observedAt) => fs.writeFile(file, "BackstageForeverExport = " + JSON.stringify(JSON.stringify({
      schema: 1, observedAt, activeId: active.id,
      characters: heroes.slice(0, count).map(({ id, name, mapId, zone, className }) => ({
        id, name, realm: "Synthetic", className, faction: "Horde", level: 19, updatedAt: observedAt, clientBuild: profile.clientBuild,
        location: { mapId, zone, subZone: "", x: 0.51, y: 0.30 }, quests: [],
      })),
    })));
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(path.join(game, ".flavor.info"), "wowf");
    const observedAt = Math.ceil(Date.now() / 1000);
    await saveRoster(heroes[0], 2, observedAt);
    await app.evaluate(() => { liveFixture.bridge.signal = "minimized"; liveFixture.bridge.emit(); });
    const selected = "#active-character option:checked";
    await page.evaluate(async (game) => window.backstage.prepareGame(game), game);
    const pickerShows = (name) => page.locator(selected).filter({ hasText: name }).waitFor({ state: "attached" });
    await pickerShows("Rill");
    const { identityHash } = require("../src/core/live-bridge.cjs");
    const liveHero = (i, seq) => frame({
      seq, characterHash: identityHash(heroes[i].id),
      position: { mapId: heroes[i].mapId, x: 0.51, y: 0.30, facing: 1 },
      questLog: [],
    });
    const initialSave = await fs.readFile(file, "utf8");
    await liveHero(1, 13);
    await pickerShows("Sable");
    await page.waitForFunction(() => NowView._state().advice?.character?.name === "Sable" && NowView._state().advice?.log?.live);
    await navigate(page, "world-map");
    await page.waitForFunction(() => WorldMapView._state().model?.mapId === 1412);
    await liveHero(0, 14);
    await pickerShows("Rill");
    await page.waitForFunction(() => WorldMapView._state().model?.mapId === 1413);
    await navigate(page, "assistant");
    const locationShows = (text) => page.waitForFunction(
      (expected) => document.querySelector("[data-companion-character-location]")?.textContent === expected, text,
    );
    await locationShows("Live location · The Barrens");
    await liveHero(1, 15);
    await pickerShows("Sable");
    await locationShows("Live location · Mulgore");
    assert.equal(await fs.readFile(file, "utf8"), initialSave, "known character switching does not write a new snapshot");

    await page.getByRole("button", { name: "Pin this character", exact: true }).click();
    await page.getByRole("button", { name: "Resume Follow WoW" }).waitFor();
    const alt = await page.locator("#active-character option").filter({ hasText: "Sable" }).getAttribute("value");
    await liveHero(0, 16);
    assert.equal(await page.evaluate(async () => (await backstage.bootstrap()).state.activeProfileId), alt);
    await locationShows("Saved location · Mulgore");
    await navigate(page, "now");
    await page.evaluate(() => {
      const realNow = Date.now;
      Date.now = () => realNow() + 20 * 60 * 1000;
      window.restoreFixtureClock = () => { Date.now = realNow; delete window.restoreFixtureClock; };
    });
    await app.evaluate(() => { liveFixture.bridge.signal = "nogame"; liveFixture.bridge.emit(); });
    await page.locator(".topbar [data-follow-wow-note]").getByText("Open WoW Forever and enter the world on this character.").waitFor();
    await page.evaluate(() => { document.querySelector(".now-moments details").open = true; });
    for (const width of [1400, 900, 620]) {
      await page.setViewportSize({ width, height: 840 });
      const layout = await page.evaluate(() => {
        const bar = document.querySelector(".topbar").getBoundingClientRect();
        const controls = [...document.querySelectorAll(".topbar select, .topbar button, [data-follow-wow-note]")];
        return {
          overflow: controls.filter(node => !node.hidden).some(node => {
            const box = node.getBoundingClientRect();
            return box.top < bar.top + 2 || box.right > bar.right - 2 || box.bottom > bar.bottom - 2 ||
              box.left < bar.left + 2;
          }),
          label: getComputedStyle(document.querySelector(".now-moments .check-label")).color,
        };
      });
      assert.equal(layout.overflow, false, `pinned character controls fit within the header at ${width}px`);
      const rgb = layout.label.match(/\d+/g).slice(0, 3).map(Number);
      assert.ok(Math.max(...rgb) <= 110, `Recent moments uses readable ink on parchment at ${width}px`);
    }
    await page.setViewportSize({ width: 1280, height: 860 });
    await page.evaluate(() => window.restoreFixtureClock());
    await app.evaluate(() => { liveFixture.bridge.signal = "live"; liveFixture.bridge.emit(); });
    await navigate(page, "assistant");
    const pinned = await page.evaluate(async () => ({
      session: await backstage.playSession(),
      map: await backstage.worldMap({}),
      advice: await backstage.levelingAdvice(),
    }));
    assert.equal(pinned.session.active, false, "an alt does not inherit the game character's session");
    assert.equal(pinned.map.player.live, null, "an alt does not inherit the game character's coordinates");
    assert.equal(pinned.advice.profileId, alt);
    assert.equal(pinned.advice.log.live, false, "an alt does not inherit the game character's quest log");
    await page.getByRole("button", { name: "Resume Follow WoW" }).click();
    await pickerShows("Rill");
    await page.locator("#active-character").selectOption(alt);
    await page.getByRole("button", { name: "Resume Follow WoW" }).waitFor();
    await page.getByRole("button", { name: "Resume Follow WoW" }).click();
    await pickerShows("Rill");
    await liveHero(2, 17);
    await page.getByText("Waiting for this character’s first WoW save.").waitFor();
    await pickerShows("Rill");
    await saveRoster(heroes[2], 3, observedAt + 1);
    await page.evaluate(() => backstage.refreshGame());
    await pickerShows("Tern");
    await locationShows("Live location · Durotar");
    await app.evaluate(() => { liveFixture.bridge.signal = "minimized"; liveFixture.bridge.emit(); });
    await locationShows("Saved location · Durotar");
    await saveRoster(heroes[1], 3, observedAt + 2);
    await page.evaluate(() => backstage.refreshGame());
    await pickerShows("Sable");
    await locationShows("Saved location · Mulgore");
    await liveHero(0, 18);
    await pickerShows("Rill");
    await locationShows("Live location · The Barrens");
    console.log("Follow WoW passed live switching, alt pinning, first save, and saved fallback");

    // A connected solo character gets the same untimed route without starting an expedition.
    const rillFrame = (seq, questLog, turnedIn = []) => frame({
      seq, characterHash: identityHash(heroes[0].id), questLog, turnedIn,
    });
    await rillFrame(19, ready);
    await navigate(page, "now");
    const automaticCard = page.locator("[data-now-automatic]");
    await automaticCard.getByText("Automatic plan · Live", { exact: true }).waitFor();
    const sharedAutomatic = () => page.evaluate(async () => {
      const [now, map] = await Promise.all([backstage.levelingAdvice(), backstage.questLoop()]);
      return { now, map };
    });
    const firstAutomatic = await sharedAutomatic();
    assert.equal(firstAutomatic.now.expedition, undefined);
    assert.equal(firstAutomatic.now.automaticPlan.endsAt, null);
    assert.deepEqual(firstAutomatic.now.automaticPlan, firstAutomatic.map.automaticPlan);
    assert.deepEqual(firstAutomatic.now.automaticOptions, firstAutomatic.map.automaticOptions);
    assert.equal(firstAutomatic.now.living.live,true);
    const guide=page.locator("[data-living-guide]");
    assert.equal(firstAutomatic.now.guide.key,firstAutomatic.now.nextAction.key);
    const guideTitle=firstAutomatic.now.guide.rows[0].title;
    await guide.locator(".lg-panel>summary").getByText(guideTitle,{exact:true}).waitFor({timeout:10000});
    assert.deepEqual(firstAutomatic.now.living, firstAutomatic.map.living);
    await page.locator("[data-living-mode]").filter({hasText:firstAutomatic.now.living.mode}).waitFor();
    assert.equal(firstAutomatic.now.living.trip?.questId,firstAutomatic.now.nextAction.questId);
    const preview = page.locator("[data-living-trip]");
    await preview.locator("summary").click({timeout:5000});
    await preview.locator("li").first().waitFor({timeout:5000});
    assert.ok(await preview.evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    await preview.screenshot({path:path.join(capture,"trip.png")});
    await preview.locator("summary").click();
    const firstQuest = firstAutomatic.now.nextAction.questId;
    const nextReady = ready.filter(quest => quest.id !== firstQuest);
    await navigate(page, "assistant");
    const automaticCompanion = page.locator("[data-companion-expedition]");
    await automaticCompanion.getByRole("heading", { name: "Automatic plan", exact: true }).waitFor();
    await automaticCompanion.getByText(firstAutomatic.now.nextAction.title, { exact: true }).waitFor();
    await guide.locator(".lg-panel>summary").getByText(guideTitle,{exact:true}).waitFor({timeout:10000});
    await navigate(page, "now");
    await page.locator(".now-step-priority").getByRole("button", { name: "Show on map" }).click();
    const focusedQuest = id => page.waitForFunction(questId => {
      const focus = WorldMapView._state().focused;
      return focus?.automaticRoute && focus.pin.questId === questId;
    }, id);
    await focusedQuest(firstQuest);
    await guide.locator(".lg-panel>summary").getByText(guideTitle,{exact:true}).waitFor({timeout:10000});
    const routeCamera = await page.evaluate(() => WorldMapView._state().view);
    await rillFrame(20, nextReady, [firstQuest]);
    await focusedQuest(nextReady[0].id);
    assert.deepEqual(await page.evaluate(() => WorldMapView._state().view), routeCamera, "Live retargeting preserves the current map camera");
    await navigate(page, "assistant");
    await automaticCompanion.getByText("Turn-in confirmed", { exact: true }).waitFor();
    const advancedAutomatic = await sharedAutomatic();
    assert.equal(advancedAutomatic.now.guide.journal.done,1);
    assert.equal(advancedAutomatic.now.nextAction.questId, nextReady[0].id);
    assert.deepEqual(advancedAutomatic.now.nextAction, advancedAutomatic.map.nextAction);
    await navigate(page, "now");
    await automaticCard.getByText("Turn-in confirmed", { exact: true }).waitFor();
    await automaticCard.getByRole("button", { name: "Pause automatic planning" }).click();
    await automaticCard.getByText("Automatic planning paused", { exact: true }).waitFor();
    assert.equal((await sharedAutomatic()).map.automaticPlan.status, "held");
    await automaticCard.getByRole("button", { name: "Resume automatic planning" }).click();
    await automaticCard.getByText("Automatic plan · Live", { exact: true }).waitFor();
    await app.evaluate(() => { liveFixture.bridge.signal = "minimized"; liveFixture.bridge.emit(); });
    await automaticCard.getByText("Automatic plan · Last saved", { exact: true }).waitFor();
    const savedAutomatic = await sharedAutomatic();
    assert.equal(savedAutomatic.now.guide,null);
    assert.ok(await guide.isHidden());
    assert.equal(savedAutomatic.map.automaticPlan.status, "saved");
    assert.deepEqual(savedAutomatic.now.automaticPlan.completed.map(stop => stop.questId), [firstQuest]);
    assert.deepEqual(savedAutomatic.now.recovery, savedAutomatic.map.recovery);
    assert.equal(savedAutomatic.now.recovery.kind, "game-minimized");
    assert.equal(savedAutomatic.now.automaticOptions.shortFinish, null);
    await page.locator("[data-now-recovery]").getByText("WoW is minimized", { exact: true }).waitFor();
    console.log("Automatic Now passed untimed live start, shared progress, pause/resume and saved fallback");
    console.log("Now smoke passed, including shared advice, quest loop progression and character switching");
  } catch (e) { console.error(e); process.exitCode = 1; }
  finally { clearTimeout(watchdog); await app?.close().catch(() => {}); await fs.rm(dir, { recursive: true, force: true }).catch(() => {}); }
})();
