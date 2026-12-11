"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { PartnerAddons, registerPartnerAddons } = require("../src/core/partner-addons.cjs");

function zip(files) {
  const records = [];
  const contents = [];
  let offset = 0;
  for (const [target, value, mode = 0o100644] of files) {
    const name = Buffer.from(target);
    const data = Buffer.from(value);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt32LE(data.length, 18);
    local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x314, 4);
    central.writeUInt32LE(data.length, 20);
    central.writeUInt32LE(data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(mode * 65536, 38);
    central.writeUInt32LE(offset, 42);
    records.push(central, name);
    contents.push(local, name, data);
    offset += local.length + name.length + data.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(records.reduce((size, record) => size + record.length, 0), 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...contents, ...records, end]);
}
const toc = (version, interfaceId = 16001) => `## Interface: ${interfaceId}\n## Version: ${version}\n`;
const questie = () => [[
  "Questie/Questie_Forever.toc", toc("12.17.0"),
], ["Questie/UI.lua", "good"], [
  "QuestieDB/QuestieDB_Forever.toc", toc("1.1.8"),
], ["QuestieTrace/QuestieTrace-Forever.toc", toc("1.15.0")]];
const sha = data => crypto.createHash("sha256").update(data).digest("hex");
const buildInfo = (version, product = "wowf") => "Active!DEC:1|Version!STRING:0|Product!STRING:0\n1|" + version + "|" + product + "\n";

async function fixture(t, options = {}) {
  const parent = await fs.mkdtemp(path.join(await fs.realpath(os.tmpdir()), "bf-partners-"));
  const root = path.join(parent, "_forever_");
  t.after(() => fs.rm(parent, {recursive:true, force:true}));
  const addons = path.join(root, "Interface", "AddOns");
  await fs.mkdir(addons, {recursive:true});
  await fs.mkdir(path.join(root, "WTF"));
  if (!options.noBuild) {
    await fs.writeFile(path.join(options.parentBuild ? parent : root, ".build.info"),
      options.rawBuild || buildInfo(options.clientBuild || "1.60.1.71139"));
  }
  const save = path.join(root, "WTF", "Questie.lua");
  await fs.writeFile(save, "questie settings");
  const unrelated = path.join(addons, "Other");
  await fs.mkdir(unrelated);
  await fs.writeFile(path.join(unrelated, "marker"), "other addon");
  const requests = [];
  const connection = {root, generation: 1, interfaceVersion: 16001};
  const base = "https://github.com/Questie/Questie/releases/download/bundle/v12.17.0%2Bv1.1.8/";
  const filename = "Questie-v12.17.0+v1.1.8.zip";
  const archive = zip(options.files || questie());
  const manifest = JSON.stringify({releases:[{filename,nolib:false,metadata:[{flavor:"forever",interface:options.manifestInterface || 16001}]}],questie:{version:"12.17.0"},questiedb:{version:"1.1.8"}});
  const included = (name, bytes, digest = sha(bytes)) => ({name, browser_download_url: base + encodeURIComponent(name), size: Buffer.byteLength(bytes), state:"uploaded",digest:"sha256:" + digest});
  const gatherBase = "https://github.com/Nevcairiel/GatherMate2/releases/download/1.52.7/";
  const gatherName = "GatherMate2-1.52.7.zip";
  const gatherZip = zip([["GatherMate2/GatherMate2.toc",toc("1.52.7")]]);
  const gatherManifest = JSON.stringify({releases:[{filename:gatherName,nolib:false,version:"1.52.7",metadata:[{flavor:"forever",interface:16001}]}]});
  const gatherAsset = (name, bytes) => ({...included(name, bytes), browser_download_url:gatherBase+encodeURIComponent(name)});
  const fetch = async url => {
    requests.push(url);
    if (url === "https://api.github.com/repos/Nevcairiel/GatherMate2/releases/latest") return Response.json({tag_name:"1.52.7",draft:false,prerelease:false,assets:[gatherAsset(gatherName,gatherZip),gatherAsset("release.json",gatherManifest)]});
    if (url === gatherBase + "release.json") return new Response(gatherManifest);
    if (url === gatherBase + gatherName) return new Response(gatherZip);
    if (url === "https://api.github.com/repos/Questie/Questie/releases/latest") return Response.json({tag_name:"bundle/v12.17.0+v1.1.8", draft:false,prerelease:false,assets:[included(filename,archive,options.hash),included("release.json",manifest)]});
    if (url === base + "release.json") return new Response(manifest);
    if (url === base + encodeURIComponent(filename)) {
      await options.duringDownload?.(connection);
      return new Response(archive);
    }
    return new Response("", {status:503});
  };
  const manager = new PartnerAddons({getConnection:()=>({...connection}), validate:async candidate=>candidate, runtime:async()=>typeof options.runtime === "function" ? options.runtime() : options.runtime || "not-running", fetch, platform:"win32"});
  return {addons, save, unrelated, root, manager, requests};
}

test("publisher check is read-only and a verified Questie update preserves SavedVariables and unrelated addons", async t => {
  const f = await fixture(t);
  assert.equal((await f.manager.status()).addons[0].status,"not-installed");
  assert.deepEqual(f.requests,[]);
  await fs.mkdir(path.join(f.addons,"Questie"));
  await fs.writeFile(path.join(f.addons,"Questie","Questie_Forever.toc"), toc("12.16.0"));
  const checked = await f.manager.check();
  assert.equal(checked.addons[0].status,"update");
  assert.equal(checked.addons[0].latest,"12.17.0");
  const installed = await f.manager.install("questie");
  assert.equal(installed.status,"installed");
  assert.match(await fs.readFile(path.join(f.addons,"Questie","Questie_Forever.toc"),"utf8"), /12\.17\.0/);
  assert.match(await fs.readFile(path.join(f.addons,"QuestieDB","QuestieDB_Forever.toc"),"utf8"), /1\.1\.8/);
  await assert.rejects(fs.stat(path.join(f.addons,"QuestieTrace")), {code:"ENOENT"});
  assert.equal(await fs.readFile(f.save,"utf8"),"questie settings");
  assert.equal(await fs.readFile(path.join(f.unrelated,"marker"),"utf8"),"other addon");
  assert.equal((await f.manager.status()).addons[0].status,"current");
});

for (const [label, options] of [
  ["unverified downloaded bytes", {hash:"f".repeat(64)}],
  ["wrong release flavor", {manifestInterface:120107}],
  ["wrong staged interface", {files:questie().map(([name,data])=>[name,name.endsWith(".toc") ? toc("12.17.0",120107) : data])}],
  ["traversal", {files:[...questie(),["Questie/../../SavedVariables.lua","hostile"]]}],
  ["symlink", {files:[...questie(),["Questie/fake.lua","../../WTF",0o120777]]}],
  ["alternate data stream", {files:[...questie(),["Questie/UI.lua:extra","hostile"]]}],
  ["case collision", {files:[...questie(),["QUESTIE/ui.lua","hostile"]]}],
  ["running game", {runtime:"running"}],
  ["changed game selection", {duringDownload:connection=>{connection.generation++;}}],
]) test(`refuses ${label} and keeps previous installed files`, async t => {
  const f = await fixture(t,options);
  await fs.mkdir(path.join(f.addons,"Questie"));
  const installed = path.join(f.addons,"Questie","Questie_Forever.toc");
  await fs.writeFile(installed,toc("12.16.0"));
  assert.notEqual((await f.manager.install("questie")).status,"installed");
  assert.equal(await fs.readFile(installed,"utf8"),toc("12.16.0"));
  assert.equal(await fs.readFile(f.save,"utf8"),"questie settings");
});

test("installer only registers private fixed-ID actions and never accepts a URL or folder from the renderer",async t => {
  const f = await fixture(t);
  const links = [];
  const handlers = new Map();
  registerPartnerAddons({
    manager:f.manager, open:url=>links.push(url),
    handle:(name,fn,options)=>{assert.deepEqual(options,{privateOnly:true});handlers.set(name,fn);},
  });
  await assert.rejects(async()=>handlers.get("partnerAddonInstall")("https://wrong.example/unsafe.zip"));
  await assert.rejects(async()=>handlers.get("partnerAddonsCheck")(f.root));
  await assert.rejects(async()=>handlers.get("partnerAddonsUpdateInstalled")(true));
  await handlers.get("partnerAddonSource")("questie");
  assert.deepEqual(links,["https://github.com/Questie/Questie/releases"]);
});

test("recognizes publisher-managed TomTom and Auctionator without offering a BF install", async t => {
  const f = await fixture(t);
  for (const [name, version] of [["TomTom","v4.4.1-release"],["Auctionator","358"]]) {
    await fs.mkdir(path.join(f.addons,name));
    await fs.writeFile(path.join(f.addons,name,name+".toc"),toc(version));
  }
  const partners = (await f.manager.status()).addons.filter(x=>["tomtom","auctionator"].includes(x.id));
  assert.deepEqual(partners.map(x=>[x.id,x.status,x.installed,x.canInstall]),[
    ["auctionator","installed","358",false], ["tomtom","installed","4.4.1",false],
  ]);
  assert.deepEqual(f.requests,[]);
});

async function prepareExisting(f, gather = false) {
  await fs.mkdir(path.join(f.addons,"Questie"));
  await fs.writeFile(path.join(f.addons,"Questie","Questie_Forever.toc"),toc("12.16.0"));
  if (gather) {
    await fs.mkdir(path.join(f.addons,"GatherMate2"));
    await fs.writeFile(path.join(f.addons,"GatherMate2","GatherMate2.toc"),toc("1.52.6"));
  }
}

test("update installed skips optional uninstalled add-ons and repairs a requested dependency",async t => {
  const f = await fixture(t);
  await prepareExisting(f);
  const result = await f.manager.updateInstalled();
  assert.equal(result.status,"updated");
  assert.equal(result.updated,1);
  assert.match(await fs.readFile(path.join(f.addons,"QuestieDB","QuestieDB_Forever.toc"),"utf8"),/1\.1\.8/);
  await assert.rejects(fs.stat(path.join(f.addons,"GatherMate2")), {code:"ENOENT"});
  assert.doesNotMatch(f.requests.join("\n"), /GatherMate2-1\.52\.7\.zip/);
});

test("update installed applies both verified updates when the game stays closed", async t => {
  const f = await fixture(t);
  await prepareExisting(f,true);
  const result = await f.manager.updateInstalled();
  assert.equal(result.status,"updated");
  assert.equal(result.updated,2);
  assert.match(await fs.readFile(path.join(f.addons,"GatherMate2","GatherMate2.toc"),"utf8"),/1\.52\.7/);
});

test("opening WoW stops the remaining batch without downloading the next package", async t => {
  let probes = 0;
  const f = await fixture(t, {runtime:()=>++probes <= 2 ? "not-running" : "running"});
  await prepareExisting(f,true);
  const result = await f.manager.updateInstalled();
  assert.equal(result.status,"game-open");
  assert.equal(result.updated,1);
  assert.match(await fs.readFile(path.join(f.addons,"GatherMate2","GatherMate2.toc"),"utf8"),/1\.52\.6/);
  assert.doesNotMatch(f.requests.join("\n"), /GatherMate2-1\.52\.7\.zip/);
});

test("changing the selected game connection aborts the entire remaining update batch", async t => {
  const f = await fixture(t,{duringDownload:connection=>{connection.generation++;}});
  await prepareExisting(f,true);
  const result = await f.manager.updateInstalled();
  assert.equal(result.status,"connection-changed");
  assert.equal(result.updated,0);
  assert.doesNotMatch(f.requests.join("\n"), /GatherMate2-1\.52\.7\.zip/);
});

test("an active Forever build row in the installation parent proves the interface",async t => {
  const f = await fixture(t,{
    parentBuild:true,rawBuild:buildInfo("12.1.7.99999","wow")+"0|1.60.2.70000|wowf\n1|1.60.1.71139|wowf\n",
  });
  assert.equal((await f.manager.install("questie")).status,"installed");
});

for (const [what, options] of [
  ["unknown build", {noBuild:true}],
  ["unsupported Forever patch", {clientBuild:"1.60.2.71139"}],
  ["multiple active builds", {rawBuild:buildInfo("1.60.1.71139")+"1|1.60.1.71141|wowf\n"}],
  ["another Warcraft product", {rawBuild:buildInfo("1.60.1.71139","wow")}],
]) test("does not install for " + what, async t => {
  const f = await fixture(t, options);
  const status = await f.manager.check();
  assert.equal(status.addons[0].canInstall,false);
  assert.equal((await f.manager.install("questie")).status,"unsupported-build");
  assert.doesNotMatch(f.requests.join("\n"), /Questie-v12\.17\.0/);
});

for (const [what, change] of [
  ["a TOC edit with the same supported version", async (root, addon) => {
    await fs.appendFile(path.join(addon,"Questie_Forever.toc"),"## Notes: Locally changed\n");
  }],
  ["a nested user file edit", async (root, addon) => {
    await fs.writeFile(path.join(addon,"Subfolder","settings.lua"),"new contents");
  }],
  ["a replaced folder with a matching loader", async (root, addon) => {
    await fs.rename(addon,path.join(root,"PreviousFixture"));
    await fs.mkdir(addon);
    await fs.writeFile(path.join(addon,"Questie_Forever.toc"),toc("12.16.0"));
  }],
  ["the selected Forever build changed with the same interface", async root => {
    await fs.writeFile(path.join(root,".build.info"),buildInfo("1.60.1.71141"));
  }],
]) test("keeps existing files if " + what + " occurs during download",async t => {
  const f = await fixture(t,{duringDownload:({root})=>change(root,path.join(root,"Interface","AddOns","Questie"))});
  await prepareExisting(f);
  const addon = path.join(f.addons,"Questie");
  await fs.mkdir(path.join(addon,"Subfolder"));
  await fs.writeFile(path.join(addon,"Subfolder","settings.lua"),"old contents");
  const result = await f.manager.install("questie");
  assert.equal(result.status,"failed");
  assert.match(await fs.readFile(path.join(addon,"Questie_Forever.toc"),"utf8"), /12\.16\.0/);
  await assert.rejects(fs.stat(path.join(f.addons,"QuestieDB")), {code:"ENOENT"});
});

test("same-size edits within one filesystem clock tick preserve the player's file", async t => {
  const native = require("node:fs");
  const f = await fixture(t, { duringDownload: () => fs.writeFile(file, "new contents") });
  await prepareExisting(f);
  const file = path.join(f.addons, "Questie", "settings.lua");
  await fs.writeFile(file, "old contents");
  const original = native.lstatSync(file, {bigint: true});
  for (const method of ["lstatSync", "fstatSync"]) {
    const read = native[method];
    t.mock.method(native, method, (...args) => {
      const stat = read(...args);
      return stat?.ino === original.ino && stat.dev === original.dev ? original : stat;
    });
  }
  assert.equal((await f.manager.install("questie")).status, "failed");
  assert.equal(await fs.readFile(file, "utf8"), "new contents");
});

test("checks staged program files again after its final game runtime probe", async t => {
  let f, probes = 0;
  f = await fixture(t, {
    runtime: async () => {
      if (++probes === 2) {
        const base = path.join(f.root,"Interface");
        const staged = (await fs.readdir(base)).find(name=>name.startsWith(".bf-partner-"));
        await fs.writeFile(path.join(base,staged,"Questie","UI.lua"),"modified after extraction");
      }
      return "not-running";
    },
  });
  await prepareExisting(f);
  assert.equal((await f.manager.install("questie")).status,"failed");
  assert.match(await fs.readFile(path.join(f.addons,"Questie","Questie_Forever.toc"),"utf8"), /12\.16\.0/);
});
