"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { _electron: electron } = require("playwright");

function trip(stop) {
  return {
    from: { label: "Saved start" }, to: { label: "Chosen end" }, notes: [`Check service at ${stop}`],
    options: [
      { kind: "flight", exact: true, seconds: 97, cost: 24, notes: [], legs: [{ kind: "fly", timing: "observed", from: stop, to: "Last stop", seconds: 97, cost: 24 }] },
      { kind: "walk", exact: false, seconds: 145, cost: 0, notes: [], legs: [{ kind: "walk", timing: "estimated", from: stop, to: "Last stop", seconds: 145, yards: 1422 }] },
    ],
  };
}

test("Adventure Travel reveals only the current trip and keeps default itinerary behavior per character", { timeout: 25000 }, async t => {
  const dir = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "bf-travel-discovery-"));
  const html = path.join(dir, "travel.html");
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  let app;
  t.after(async () => { try { await app?.close(); } finally { await fs.rm(dir, { recursive: true, force: true }); } });
  await fs.writeFile(html, '<!doctype html><div id="root"></div>');
  app = await electron.launch({ args: [path.join(__dirname, "fixtures/adventure-map-dom.cjs"), dir, html], env });
  const page = await app.firstWindow();
  await page.waitForSelector("#root", { state: "attached" });
  await page.addScriptTag({ path: path.join(__dirname, "../src/renderer/command-center.js") });
  await page.evaluate(() => {
    window.character = { id: "alpha", source: { kind: "wow-addon", updatedAt: "2026-11-11T12:00:00Z" } };
    window.pending = false;
    window.requests = [];
    window.PageHero = { render: () => "<h1>Travel planner</h1>" };
    window.renderTravel = () => {
      document.querySelector("#root").innerHTML = TravelPlannerView.page();
      TravelPlannerView.mounted();
    };
    window.backstage = {};
    backstage.travelPlaces = async () => ({
      available: true, character: { name: character.id, hasPosition: true, hearth: { name: "Hidden inn", placed: true, readyIn: 12 } },
      places: ["One", "Two"].map((label, i) => ({ id: `node:${i + 1}`, kind: "flight", label, sub: "Flight point", search: label.toLowerCase() })),
      counts: { nodes: 2, edges: 2, timedEdges: 1 },
    });
    backstage.travelPlan = input => new Promise(resolve => requests.push({ ...input, resolve }));
  });
  await page.addScriptTag({ path: path.join(__dirname, "../src/renderer/travel-planner.js") });
  await page.evaluate(() => {
    CommandCenter.setDiscovery("alpha", true);
    TravelPlannerView.init({ profile: () => character, selectionPending: () => pending });
    renderTravel();
  });
  const pick = id => page.locator(`[data-tp-to="node:${id}"]`).click();
  const deliver = async (index, stop) => {
    await page.waitForFunction(index => requests.length > index, index);
    await page.evaluate(({ index, result }) => requests[index].resolve(result), { index, result: trip(stop) });
  };
  const shown = page.locator("[data-tp-out]");
  const toggle = page.locator("[data-tp-reveal]");
  await pick(1);
  await deliver(0, "First hidden stop");
  await shown.getByText("Possible travel modes").waitFor();
  assert.match(await shown.innerText(), /On foot, Flight/);
  assert.doesNotMatch(await shown.innerHTML(), /Fastest|First hidden stop|price|1422|tp-leg/);
  assert.doesNotMatch(await page.locator(".tp-facts").innerText(), /Hidden inn/);
  await toggle.focus();
  await page.keyboard.press("Enter");
  await shown.getByText("First hidden stop", { exact: true }).first().waitFor();
  assert.equal(await toggle.getAttribute("aria-expanded"), "true");
  assert.equal(await toggle.evaluate(node => node === document.activeElement), true);
  assert.match(await shown.innerText(), /Fastest|1 min 37 s/);

  await pick(2);
  await pick(1);
  await deliver(2, "Newest hidden stop");
  await shown.getByText("Possible travel modes").waitFor();
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  await deliver(1, "Late route");
  await toggle.click();
  await shown.getByText("Newest hidden stop", { exact: true }).first().waitFor();
  assert.doesNotMatch(await shown.innerHTML(), /First hidden stop|Late route/);
  await page.locator("[data-tp-from]").selectOption("node:2");
  await deliver(3, "New start hidden stop");
  await shown.getByText("Possible travel modes").waitFor();
  assert.equal(await toggle.getAttribute("aria-expanded"), "false");
  await toggle.click();
  await shown.getByText("New start hidden stop", { exact: true }).first().waitFor();

  await pick(2);
  await page.waitForFunction(() => requests.length === 5);
  await page.evaluate(() => { pending = true; TravelPlannerView.invalidate(); });
  await page.getByText("Switching characters…").waitFor();
  await page.evaluate(() => { character = { id: "beta" }; pending = false; renderTravel(); });
  await deliver(5, "Beta default stop");
  await shown.getByText("Beta default stop", { exact: true }).first().waitFor();
  await deliver(4, "Stale alpha stop");
  assert.equal(await toggle.count(), 0);
  assert.doesNotMatch(await shown.innerHTML(), /Stale alpha stop/);
  await page.evaluate(() => { character = { id: "alpha" }; renderTravel(); });
  await deliver(6, "Fresh alpha stop");
  await shown.getByText("Possible travel modes").waitFor();
  assert.doesNotMatch(await shown.innerHTML(), /Fresh alpha stop|Beta default stop/);
});
