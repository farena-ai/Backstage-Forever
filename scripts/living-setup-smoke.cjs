"use strict";
const { navigate } = require("./player-navigation.cjs");
// All characters, installs and runtime observations here are fictional fixtures.
const { _electron: electron } = require("playwright");
const assert = require("node:assert/strict"), fs = require("node:fs/promises"), os = require("node:os"), path = require("node:path");
const { testWindow, launch: launchElectron } = require("./test-window.cjs");
const { assertSelectContrast } = require("./select-contrast.cjs");
const { beginRendererAction, finishRendererAction } = require("./renderer-action-fixture.cjs");
let refreshAction;
async function openConnectionChecks(page) {
  const summary = page.getByText("Connection checks and tools", { exact: true });
  if (!await summary.evaluate(node => node.parentElement.open)) await summary.click();
  assert.equal(await summary.evaluate(node => node.parentElement.open), true, "Current connection checks are disclosed before their action");
}
// A physical click dispatches an async listener; acknowledge that exact action.
async function beginRefresh(page) {
  refreshAction = await beginRendererAction(page,
    page.getByRole("button", { name: "Refresh saved snapshot", exact: true }),
    { attribute: "data-command", value: "game-refresh" });
  await page.evaluate(token => { window.livingRefreshFixture = window.rendererActionFixtures.get(token); }, refreshAction);
}
async function finishRefresh(page) {
  await finishRendererAction(page, refreshAction);
}
(async () => {
  const tempRoot = await fs.realpath(os.tmpdir());
  const dir = await fs.mkdtemp(path.join(tempRoot, "bf-living-ui-"));
  let app;
  try {
    const roots = [path.join(dir, "Fictional Alliance client"), path.join(dir, "Fictional Horde client")];
    for (const root of roots) {
      await fs.mkdir(path.join(root, "WTF"), { recursive: true });
      await fs.writeFile(path.join(root, ".flavor.info"), "wowf");
    }
    const profile = path.join(dir, "data");
    await fs.mkdir(profile);
    await fs.writeFile(path.join(profile, "live-link.json"), '{"enabled":false}');
    app = await launchElectron(electron, { args: [path.join(__dirname, "..")], env: { ...process.env, BF_USER_DATA: profile } });
    await app.evaluate(({ app, dialog, BrowserWindow }) => {
      const p = process.getBuiltinModule("node:path");
      const load = process.getBuiltinModule("node:module").createRequire(p.join(app.getAppPath(), "package.json"));
      globalThis.fixture = { candidates: [], runtime: "not-running", launches: 0, pickers: 0, launchState: "requested", checked: 0 };
      load("./src/core/game-sync.cjs").GameSync.prototype.discover = async () => {
        if (fixture.waitDiscovery) await new Promise(resolve => fixture.releaseDiscovery = resolve);
        return fixture.candidates;
      };
      load("./src/core/game-runtime.cjs").GameRuntime.prototype.probe = async () => ({ state: fixture.runtime, checkedAt: new Date(1794182400000 + fixture.checked++ * 1000).toISOString(), launchAvailable: fixture.launchAvailable !== false });
      load("./src/core/game-runtime.cjs").GameRuntime.prototype.launch = async (_root, cancelled) => {
        if (fixture.waitLaunch) await new Promise(resolve => fixture.releaseLaunch = resolve);
        if (cancelled()) return { state: "cancelled", message: "Cancelled" };
        if (fixture.launchError) throw Error("Fictional launch failure. Use your usual launcher.");
        fixture.launches++;
        return { state: fixture.launchState, message: fixture.launchState === "requested" ? "Launch requested. Sign in through the game as usual." : "Use your usual launcher." };
      };
      dialog.showOpenDialog = async () => { fixture.pickers++; return { canceled: !fixture.pickerPath, filePaths: fixture.pickerPath ? [fixture.pickerPath] : [] }; };
      dialog.showMessageBox = async () => ({ response: 1 });
    });
    const page = await testWindow(app);
    const evidence = path.join(__dirname, "../work/v07-ui-evidence");
    await fs.mkdir(evidence, { recursive: true });
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1000, 700));
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const start = page.getByRole("button", { name: "Start my adventure", exact: true });
    await start.waitFor({ timeout: 5000 });
    const bounds = await start.boundingBox();
    assert.ok(bounds.y + bounds.height <= await page.evaluate(() => innerHeight), "Primary action fits at 1000x700");
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await start.focus();
    assert.ok(await start.evaluate(node => getComputedStyle(node).outlineStyle !== "none"));
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.screenshot({ path: path.join(evidence, "fictional-first-run-1000x700.png") });
    await start.click();
    await page.getByRole("button", { name: "Choose game folder", exact: true }).waitFor();
    assert.equal(await app.evaluate(() => fixture.pickers), 0, "Discovery never opens a picker");
    await page.getByRole("button", { name: "Choose game folder", exact: true }).click();
    assert.equal(await app.evaluate(() => fixture.pickers), 1);
    const wrong = path.join(dir, "Fictional non-Forever client");
    await fs.mkdir(path.join(wrong, "WTF"), { recursive: true });
    await fs.writeFile(path.join(wrong, ".flavor.info"), "wow");
    await app.evaluate((_electron, root) => { fixture.pickerPath = root; }, wrong);
    await page.getByRole("button", { name: "Choose game folder", exact: true }).click();
    await page.getByText(/That folder is not a usable WoW Forever installation/).waitFor({ timeout: 3000 });
    await assert.rejects(fs.stat(path.join(wrong, "Interface")), { code: "ENOENT" });
    await page.evaluate(() => window.backstage.disconnectGame());
    await app.evaluate(() => { fixture.pickerPath = null; });
    await app.evaluate((_electron, roots) => { fixture.candidates = roots.map((root, i) => ({ id: String(i), label: "Fictional Forever " + (i + 1), path: root })); }, roots);
    await page.reload();
    await page.getByRole("button", { name: "Start my adventure", exact: true }).click();
    await page.getByRole("button", { name: /Fictional Forever 1/ }).waitFor();
    await page.screenshot({ path: path.join(evidence, "fictional-install-choices-1000x700.png") });
    assert.equal(await app.evaluate(() => fixture.pickers), 2);
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).gameStatus.connected, false);
    await app.evaluate(({ ipcMain }) => {
      const original = ipcMain._invokeHandlers.get("backstage:saveState");
      ipcMain.removeHandler("backstage:saveState");
      ipcMain.handle("backstage:saveState", async (...args) => {
        const result = await original(...args);
        if (fixture.waitOnboarded && args[1]?.onboarded) {
          fixture.waitOnboarded = false;
          await new Promise(resolve => fixture.releaseOnboarded = resolve);
        }
        return result;
      });
      fixture.waitOnboarded = true;
    });
    await page.getByRole("button", { name: /Fictional Forever 2/ }).click();
    await app.evaluate(async () => { while (!fixture.releaseOnboarded) await new Promise(resolve => setTimeout(resolve, 10)); });
    assert.equal(await page.locator('[data-command="setup-enter"]').isEnabled(), false, "Automatic entry must not expose a second enabled step while it saves");
    await app.evaluate(() => fixture.releaseOnboarded());
    await page.locator("[data-now]").waitFor();
    await navigate(page, "adventure");
    await page.getByRole("heading", { name: "Your adventure starts in the world.", exact: true }).waitFor();
    let snapshot = await page.evaluate(() => window.backstage.bootstrap());
    assert.equal(snapshot.gameStatus.addonCurrent, true);
    assert.equal(snapshot.state.onboarded, true);
    assert.equal(snapshot.state.profiles.length, 0);
    assert.equal(snapshot.gameStatus.lastSync, null);
    assert.doesNotMatch(await page.locator(".content").innerText(), /Level 1|Faction.*unknown|Building a plan|Create a character to begin/);
    await page.screenshot({ path: path.join(evidence, "fictional-prepared-no-character-1000x700.png") });
    await page.getByRole("button", { name: "Open Forever", exact: true }).click();
    await page.getByText(/Launch requested/).first().waitFor();
    assert.equal(await app.evaluate(() => fixture.launches), 1);
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).gameStatus.loadedCaptureVersion, null);
    await navigate(page, "quest-guide");
    assert.equal(await page.locator(".companion-dock").count(), 0);
    await navigate(page, "game");
    assert.equal(await page.locator("#live-link-toggle").isChecked(), false);
    assert.equal(await fs.readFile(path.join(profile, "live-link.json"), "utf8"), '{"enabled":false}');
    await page.locator("[data-setup-recovery]").getByText(/No new save yet/).waitFor();
    await page.getByRole("button", { name: "Set up my companion", exact: true }).click();
    await page.getByRole("heading", { name: "Your companion is prepared", exact: true }).waitFor();
    await page.getByRole("button", { name: "Enter my adventure", exact: true }).click();
    // Unknown process metadata cannot gate preparation or normal play.
    await app.evaluate(() => { fixture.runtime = "unknown"; fixture.launchAvailable = false; });
    await navigate(page, "game");
    await page.getByText(/Use your usual game launcher/).waitFor();
    assert.equal(await page.getByRole("button", { name: "Open Forever", exact: true }).count(), 0);
    // A previous-version save is evidence about disk, not proof of what is loaded now.
    const file = path.join(roots[1], "WTF/Account/Fictional/SavedVariables/BackstageForever.lua");
    await fs.mkdir(path.dirname(file), { recursive: true });
    const now = Date.now() / 1000;
    const characters = [
      { id: "Fictional-Alliance", name: "Aeralyn", className: "Hunter", faction: "Alliance", realm: "Fictional Realm", race: "Fictional", level: 18, captureVersion: "0.6.1", updatedAt: now, progress: { current: 250, max: 1000 }, location: { zone: "Fictional Forest", subZone: "Camp", mapId: 1 }, quests: [{ id: 123, title: "Fictional rescue", complete: false, objectives: [{ text: "Find the fictional scout", done: false }] }] },
      { id: "Fictional-Horde", name: "Vaelric", className: "Mage", faction: "Horde", realm: "Fictional Realm", race: "Fictional", level: 24, captureVersion: "0.6.1", updatedAt: now - 10, quests: [] },
    ];
    await fs.writeFile(file, "BackstageForeverExport = " + JSON.stringify(JSON.stringify({ schema: 1, activeId: characters[0].id, observedAt: now, characters })));
    // WoW wrote this save before the files landed: the game still runs the old addon.
    const before = new Date(Date.now() - 3600000); await fs.utimes(file, before, before);
    await app.evaluate(() => { fixture.runtime = "running"; fixture.launchAvailable = true; });
    await openConnectionChecks(page);
    await beginRefresh(page);
    await finishRefresh(page);
    await page.getByText(/Your current Compass may already work/).waitFor();
    await page.getByText("Optional activation during this session", { exact: true }).click();
    const optionalReload = page.getByLabel("Optional game UI reload command", { exact: true });
    assert.equal(await optionalReload.textContent(), "/reload");
    assert.equal(await page.getByRole("button", { name: "Open Forever", exact: true }).count(), 0, "Running game stays quiet");
    await page.getByRole("button", { name: "Adventure", exact: true }).click();
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).state.profiles.length, 2, "Both fictional saved characters import");
    await page.getByRole("heading", { name: "Aeralyn", exact: true }).waitFor();
    assert.equal(await page.locator("body").getAttribute("data-faction"), "alliance");
    await assertSelectContrast(page, "living adventure controls");
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(evidence, "fictional-alliance-1000x700.png") });
    // checkedAt-only probes must leave keyboard focus and the actual button intact.
    const questButton = page.locator('.situation-cards [data-task="dungeon"]');
    await questButton.focus();
    await questButton.evaluate(node => { window.focusFixture = node; });
    await page.waitForTimeout(5500);
    assert.ok(await page.evaluate(() => document.activeElement === window.focusFixture && window.focusFixture.isConnected));
    await navigate(page, "game");
    await page.getByRole("checkbox", { name: "Follow WoW", exact: true }).uncheck();
    const options = await page.getByLabel("Active character", { exact: true }).locator("option").evaluateAll(nodes => nodes.map(n => ({ value: n.value, text: n.textContent })));
    const horde = options.find(option => option.text.includes("Vaelric")).value;
    await page.getByLabel("Active character", { exact: true }).selectOption(horde);
    await page.getByRole("button", { name: "Characters", exact: true }).click();
    await page.getByLabel("Private notes", { exact: true }).fill("Fictional private Horde journal — never share");
    await page.getByRole("button", { name: "Adventure", exact: true }).click();
    await page.getByRole("heading", { name: "Vaelric", exact: true }).waitFor();
    assert.equal(await page.locator("body").getAttribute("data-faction"), "horde");
    await page.locator(".active-character-status").getByText("Character pinned", { exact: true }).waitFor();
    await page.evaluate(() => scrollTo(0, 0));
    await page.screenshot({ path: path.join(evidence, "fictional-horde-follow-paused-1000x700.png") });
    await page.getByRole("button", { name: "Resume Follow WoW", exact: true }).click();
    await page.getByRole("heading", { name: "Aeralyn", exact: true }).waitFor();
    snapshot = await page.evaluate(() => window.backstage.bootstrap());
    assert.equal(snapshot.state.followGameCharacter, true);
    assert.equal(snapshot.state.profiles.find(p => p.id === horde).notes, "Fictional private Horde journal — never share");
    // A real previously prepared folder disappears while its saved journals stay local.
    await app.evaluate(({ app }) => {
      const p = process.getBuiltinModule("node:path");
      const load = process.getBuiltinModule("node:module").createRequire(p.join(app.getAppPath(), "package.json"));
      const prototype = load("./src/core/game-sync.cjs").GameSync.prototype;
      const original = prototype.refresh;
      fixture.restoreRefresh = () => { prototype.refresh = original; };
      fixture.refreshEntered = new Promise(resolve => { fixture.markRefreshEntered = resolve; });
      fixture.refreshGate = new Promise(resolve => { fixture.releaseRefresh = resolve; });
      prototype.refresh = async function (...args) {
        fixture.markRefreshEntered();
        await fixture.refreshGate;
        return original.apply(this, args);
      };
    });
    const offlineRoot = roots[1] + ".offline";
    await navigate(page, "game");
    await openConnectionChecks(page);
    await beginRefresh(page);
    await app.evaluate(async () => {
      let timer;
      try {
        await Promise.race([fixture.refreshEntered, new Promise((_, reject) => { timer = setTimeout(() => reject(Error("Refresh did not reach the held filesystem boundary")), 10000); })]);
      } finally { clearTimeout(timer); }
    });
    assert.equal(await page.evaluate(() => window.livingRefreshFixture.settled), false, "Physical click returns while the actual Refresh action is held");
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).gameStatus.phase, "synced", "A bootstrap read before Refresh completion still contains the previous status");
    await fs.rename(roots[1], offlineRoot);
    await app.evaluate(() => fixture.releaseRefresh());
    await finishRefresh(page);
    await app.evaluate(() => { fixture.restoreRefresh(); delete fixture.restoreRefresh; delete fixture.releaseRefresh; });
    snapshot = await page.evaluate(() => window.backstage.bootstrap());
    assert.equal(snapshot.gameStatus.connected, true, "Reproduce the preserved connection flag");
    assert.equal(snapshot.gameStatus.addonCurrent, true, "Reproduce the preserved prepared-file flag");
    assert.equal(snapshot.gameStatus.phase, "folder-unavailable");
    assert.equal(snapshot.gameStatus.companionState, "unavailable");
    assert.doesNotMatch(await page.locator(".game-status-chip").innerText(), /Compass prepared/, "Unavailable folder must not be labelled prepared");
    assert.equal(await page.locator(".living-activation").count(), 0);
    await page.locator(".companion-dock").filter({ hasText: /folder.*unavailable/i }).waitFor();
    assert.match(await page.locator(".setup-status").innerText(), /folder.*unavailable/i);
    const gameRecovery = page.locator(".panel > .actions").getByRole("button", { name: "Choose game folder", exact: true });
    await gameRecovery.waitFor();
    const pickersBeforeGameRecovery = await app.evaluate(() => fixture.pickers);
    await gameRecovery.click();
    assert.equal(await app.evaluate(() => fixture.pickers), pickersBeforeGameRecovery + 1, "Game Connection offers direct explicit picker recovery");
    assert.equal(await page.evaluate(status => window.LivingSetup.prepared({ ...status, phase: "waiting" }), snapshot.gameStatus), false, "Unavailable companion state independently rejects readiness");
    assert.equal(await page.evaluate(status => window.LivingSetup.prepared({ ...status, companionState: "prepared" }), snapshot.gameStatus), false, "Unavailable folder phase independently rejects readiness");
    await page.getByRole("button", { name: "Set up my companion", exact: true }).click();
    assert.equal(await page.getByRole("button", { name: "Enter my adventure", exact: true }).count(), 0);
    assert.match(await page.locator(".setup-hero").innerText(), /folder.*unavailable/i);
    const pickersBeforeRecovery = await app.evaluate(() => fixture.pickers);
    await page.getByRole("button", { name: "Choose game folder", exact: true }).click();
    assert.equal(await app.evaluate(() => fixture.pickers), pickersBeforeRecovery + 1, "Recovery uses the existing explicit native folder picker");
    assert.equal(await page.getByRole("button", { name: "Enter my adventure", exact: true }).count(), 0, "Cancelled recovery cannot auto-enter unavailable setup");
    await fs.rename(offlineRoot, roots[1]);
    await app.evaluate((_electron, root) => { fixture.pickerPath = root; fixture.runtime = "unknown"; fixture.launchAvailable = false; }, roots[1]);
    await page.getByRole("button", { name: "Choose game folder", exact: true }).click();
    await page.getByRole("heading", { name: "Aeralyn", exact: true }).waitFor();
    snapshot = await page.evaluate(() => window.backstage.bootstrap());
    assert.equal(snapshot.gameStatus.runtime.state, "unknown");
    assert.notEqual(snapshot.gameStatus.companionState, "unavailable");
    assert.match(await page.locator(".game-status-chip").innerText(), /Compass prepared/);
    assert.equal(await page.locator(".companion-dock").count(), 0);
    assert.equal(snapshot.state.profiles.length, 2);
    assert.equal(snapshot.state.profiles.find(p => p.id === horde).notes, "Fictional private Horde journal — never share");
    await navigate(page, "game");
    await page.getByRole("button", { name: "Set up my companion", exact: true }).click();
    await page.getByRole("heading", { name: "Your companion is prepared", exact: true }).waitFor();
    await page.getByRole("button", { name: "Enter my adventure", exact: true }).click();
    await app.evaluate(() => { delete fixture.pickerPath; fixture.runtime = "running"; fixture.launchAvailable = true; });
    // A malformed second account surfaces honest partial coverage without deleting good data.
    const bad = path.join(roots[1], "WTF/Account/FictionalUnreadable/SavedVariables/BackstageForever.lua");
    await fs.mkdir(path.dirname(bad), { recursive: true });
    await fs.writeFile(bad, "This is not a saved export");
    await navigate(page, "game");
    await openConnectionChecks(page);
    await beginRefresh(page);
    await finishRefresh(page);
    await page.locator(".coverage-note").waitFor();
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).state.profiles.length, 2);
    // One-candidate start repairs automatically. No second snapshot/account gate appears.
    await openConnectionChecks(page);
    const disconnect = await beginRendererAction(page, page.getByRole("button", { name: "Disconnect game", exact: true }),
      { attribute: "data-command", value: "game-disconnect" });
    await finishRendererAction(page, disconnect);
    await app.evaluate((_electron, root) => { fixture.candidates = [{ id: "one", label: "Fictional single", path: root }]; fixture.runtime = "not-running"; }, roots[0]);
    await page.getByRole("button", { name: "Set up my companion", exact: true }).click();
    const prepare = await beginRendererAction(page, page.getByRole("button", { name: "Start my adventure", exact: true }),
      { attribute: "data-command", value: "setup-prepare" });
    await finishRendererAction(page, prepare);
    await page.getByRole("heading", { name: "Aeralyn", exact: true }).waitFor();
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).gameStatus.addonCurrent, true);
    // Unavailable/error/already-running outcomes never turn a launch request into a load claim.
    await navigate(page, "game");
    await app.evaluate(() => { fixture.launchState = "unavailable"; });
    await page.getByRole("button", { name: "Open Forever", exact: true }).click();
    await page.locator("#toast").filter({ hasText: "Use your usual launcher" }).waitFor();
    await app.evaluate(() => { fixture.launchError = true; });
    await page.getByRole("button", { name: "Open Forever", exact: true }).click();
    await page.locator("#toast").filter({ hasText: "Forever could not be opened here. Use your usual game launcher" }).waitFor();
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).gameStatus.addonCurrent, true);
    await app.evaluate(() => { fixture.launchError = false; fixture.launchState = "already-running"; });
    await page.evaluate(() => { document.getElementById("toast").textContent = ""; });
    await page.getByRole("button", { name: "Open Forever", exact: true }).click();
    await page.waitForFunction(() => !document.querySelector('[data-command="game-launch"]')?.disabled);
    assert.equal(await page.locator("#toast").textContent(), "", "Already-running stays quiet");
    await app.evaluate(() => { fixture.waitLaunch = true; fixture.launchState = "requested"; });
    await page.getByRole("button", { name: "Open Forever", exact: true }).click();
    await app.evaluate(async () => { while (!fixture.releaseLaunch) await new Promise(resolve => setTimeout(resolve, 10)); });
    await openConnectionChecks(page);
    await page.getByRole("button", { name: "Disconnect game", exact: true }).click();
    const launchesBeforeCancel = await app.evaluate(() => fixture.launches);
    await app.evaluate(() => fixture.releaseLaunch());
    await page.waitForTimeout(100);
    assert.equal(await app.evaluate(() => fixture.launches), launchesBeforeCancel);
    assert.equal((await page.evaluate(() => window.backstage.bootstrap())).gameStatus.connected, false);
    // Closing setup invalidates a delayed start; reset also cancels the backend operation.
    await app.evaluate(() => { fixture.waitDiscovery = true; });
    await page.getByRole("button", { name: "Set up my companion", exact: true }).click();
    await page.getByRole("button", { name: "Start my adventure", exact: true }).click();
    await app.evaluate(async () => { while (!fixture.releaseDiscovery) await new Promise(resolve => setTimeout(resolve, 10)); });
    await page.getByRole("button", { name: "Continue later", exact: true }).click();
    await navigate(page, "guide");
    await page.getByRole("button", { name: "Delete all local data", exact: true }).click();
    await page.getByRole("button", { name: "Start my adventure", exact: true }).waitFor();
    await app.evaluate(() => fixture.releaseDiscovery());
    await page.waitForTimeout(200);
    snapshot = await page.evaluate(() => window.backstage.bootstrap());
    assert.equal(snapshot.gameStatus.connected, false);
    assert.equal(snapshot.state.profiles.length, 0);
    assert.equal(snapshot.state.onboarded, false);
    await page.getByRole("button", { name: "Start my adventure", exact: true }).waitFor();
    // A late successful onboarding response cannot resurrect a reset journal.
    await app.evaluate(() => { fixture.waitDiscovery = false; fixture.waitOnboarded = true; delete fixture.releaseOnboarded; });
    await page.getByRole("button", { name: "Start my adventure", exact: true }).click();
    await app.evaluate(async () => { while (!fixture.releaseOnboarded) await new Promise(resolve => setTimeout(resolve, 10)); });
    await page.getByRole("button", { name: "Continue later", exact: true }).click();
    await page.getByLabel("Character name", { exact: true }).fill("Fictional interim journal");
    await page.getByRole("button", { name: "Begin my adventure", exact: true }).click();
    await page.getByRole("heading", { name: "Fictional interim journal", exact: true }).waitFor();
    await navigate(page, "guide");
    await page.getByRole("button", { name: "Delete all local data", exact: true }).click();
    await page.getByRole("button", { name: "Start my adventure", exact: true }).waitFor();
    await app.evaluate(() => fixture.releaseOnboarded());
    await page.waitForTimeout(100);
    snapshot = await page.evaluate(() => window.backstage.bootstrap());
    assert.equal(snapshot.state.onboarded, false);
    assert.equal(snapshot.state.profiles.length, 0);
    assert.equal(snapshot.gameStatus.connected, false);
    await page.getByRole("button", { name: "Start my adventure", exact: true }).waitFor();
    // Continue later alone must retire a candidate held before preparation.
    await app.evaluate(({ app }, roots) => {
      const p = process.getBuiltinModule("node:path");
      const load = process.getBuiltinModule("node:module").createRequire(p.join(app.getAppPath(), "package.json"));
      const prototype = load("./src/core/game-sync.cjs").GameSync.prototype;
      const original = prototype.prepare;
      fixture.attempts = 0;
      prototype.prepare = async function (...args) {
        const attempt = ++fixture.attempts;
        if (attempt <= 2) await new Promise(resolve => fixture.releaseCandidate = resolve);
        try { return await original.apply(this, args); }
        finally { fixture.finishedCandidate = attempt; }
      };
      fixture.candidates = roots.map((root, i) => ({ id: String(i), label: "Fictional delayed " + i, path: root }));
    }, roots);
    await page.getByRole("button", { name: "Start my adventure", exact: true }).click();
    await page.getByRole("button", { name: /Fictional delayed 1/ }).click();
    await app.evaluate(async () => { while (!fixture.releaseCandidate) await new Promise(resolve => setTimeout(resolve, 10)); });
    await page.getByRole("button", { name: "Continue later", exact: true }).click();
    await app.evaluate(() => fixture.releaseCandidate());
    await app.evaluate(async () => { while (fixture.finishedCandidate !== 1) await new Promise(resolve => setTimeout(resolve, 10)); });
    snapshot = await page.evaluate(() => window.backstage.bootstrap());
    assert.equal(snapshot.gameStatus.connected, false);
    assert.equal(snapshot.state.onboarded, false);
    assert.equal(await page.getByRole("heading", { name: "Every adventure starts somewhere.", exact: true }).count(), 1);
    // Retry before the cancelled attempt settles. Only the explicitly retried root commits.
    await page.reload();
    await page.evaluate(() => localStorage.removeItem("bf-setup-v4"));
    await page.reload();
    await page.getByRole("button", { name: "Start my adventure", exact: true }).click();
    await page.getByRole("button", { name: /Fictional delayed 0/ }).click();
    await app.evaluate(async () => { while (fixture.attempts !== 2) await new Promise(resolve => setTimeout(resolve, 10)); });
    await page.getByRole("button", { name: "Cancel setup", exact: true }).press("Enter");
    await page.getByRole("button", { name: /Fictional delayed 1/ }).click();
    await page.locator("[data-now]").waitFor();
    await app.evaluate(() => fixture.releaseCandidate());
    await app.evaluate(async () => { while (fixture.finishedCandidate !== 2) await new Promise(resolve => setTimeout(resolve, 10)); });
    assert.equal(JSON.parse(await fs.readFile(path.join(profile, "game-connection.private.json"), "utf8")).root, await fs.realpath(roots[1]));
    // An explicit automatic setup retry rediscovers a moved installation once.
    const beforeMove = await page.evaluate(() => window.backstage.bootstrap());
    await fs.rename(roots[1], offlineRoot);
    const unavailable = await page.evaluate(() => window.backstage.refreshGame());
    assert.equal(unavailable.gameStatus.phase, "folder-unavailable");
    await app.evaluate((_electron, root) => { fixture.candidates = [{ id: "moved", label: "Moved Forever", path: root }]; }, offlineRoot);
    const repaired = await page.evaluate(() => window.backstage.startCompanion());
    assert.notEqual(repaired.gameStatus.phase, "folder-unavailable");
    assert.equal(repaired.gameStatus.addonCurrent, true);
    assert.deepEqual(repaired.state.profiles.map(p => p.id).sort(), beforeMove.state.profiles.map(p => p.id).sort());
    assert.deepEqual(errors, []);
    console.log("PASS: living UI no/one/multiple installs, explicit picker, prepared no-snapshot entry, closed/running/unknown, unavailable-folder loss/restoration/recovery with preserved journals, launch-request semantics, optional activation, cached follow/private journal, partial coverage, timestamp focus preservation, reset/close cancellation, compact keyboard/reduced-motion, fictional faction evidence.");
  } finally {
    try {
      if (app) await app.evaluate(() => { fixture.releaseRefresh?.(); fixture.restoreRefresh?.(); }).catch(() => {});
    } finally {
      try { await app?.close(); }
      finally { await fs.rm(dir, { recursive: true, force: true }); }
    }
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
