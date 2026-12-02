"use strict";

const fs = require("node:fs/promises");
const { createWriteStream, lstatSync, renameSync } = require("node:fs");
const path = require("node:path");
const { createHash } = require("node:crypto");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const { unpackAddon } = require("./partner-addon-archive.cjs");
const { foreverBuild, directoryIdentity, installedIdentity, statIfPresent } = require("./partner-addon-files.cjs");

const PUBLISHERS = new Map([
  ["questie", {
    name: "Questie + QuestieDB", publisher: "Questie",
    repo: "Questie/Questie", url: "https://github.com/Questie/Questie/releases",
    description: "Quest objectives, starters and turn-ins on your in-game maps. Includes the required QuestieDB.",
    folders: { Questie: ["Questie_Forever.toc", "Questie.toc"], QuestieDB: ["QuestieDB_Forever.toc", "QuestieDB.toc"] },
    asset: /^Questie-v([\d.]+)\+v([\d.]+)\.zip$/,
    versions: (match, doc) => match[1] === doc.questie?.version && match[2] === doc.questiedb?.version ? match.slice(1) : null,
  }],
  ["gathermate2", {
    name: "GatherMate2", publisher: "GatherMate2 team",
    repo: "Nevcairiel/GatherMate2", url: "https://github.com/Nevcairiel/GatherMate2/releases",
    description: "Remember herb, ore and fishing sites. Use /bf nodes partner in WoW for nearby historical notes.",
    folders: { GatherMate2: ["GatherMate2_Forever.toc", "GatherMate2.toc"] },
    asset: /^GatherMate2-([\d.]+)\.zip$/,
    versions: (match, doc, release) => match[1] === release.version ? match.slice(1) : null,
  }],
  ["auctionator", {
    name: "Auctionator", publisher: "Auctionator team",
    url: "https://www.curseforge.com/wow/addons/auctionator",
    description: "Build shopping lists and review observed prices at the auction house.",
    folders: { Auctionator: ["Auctionator_Forever.toc", "Auctionator.toc"] },
  }],
  ["tomtom", {
    name: "TomTom", publisher: "TomTom team",
    url: "https://www.curseforge.com/wow/addons/tomtom",
    description: "Use this arrow for destinations you select in BF. Enable it in the in-game Panels settings.",
    folders: { TomTom: ["TomTom_Forever.toc", "TomTom.toc"] },
  }],
]);
const ZIP_BYTES = 120 * 1024 * 1024;
const JSON_BYTES = 256 * 1024;
const TOC_HEADER_BYTES = 64 * 1024;
const CACHED_MS = 5 * 60 * 1000;
const VERSION = /^\d{1,5}(?:\.\d{1,5}){1,3}$/;
const INSTALLED_VERSION = /^v?(\d{1,5}(?:\.\d{1,5}){0,3})(?:-release)?$/i;
const RESPONSE_ORIGINS = new Set(["https://github.com", "https://release-assets.githubusercontent.com", "https://objects.githubusercontent.com"]);

function interfaces(value) {
  return String(value || "").split(/[,\s]+/).filter(item => /^\d{5,6}$/.test(item)).map(Number);
}

function compatible(values, gameInterface) {
  return gameInterface
    ? values.includes(gameInterface)
    : values.some(value => Number.isSafeInteger(value) && value >= 16000 && value < 17000);
}

function existsDirectory(file) {
  let stat;
  try { stat = lstatSync(file); } catch (error) {
    if (error.code === "ENOENT") return false;
    throw error;
  }
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw Error("Invalid addon directory.");
  return true;
}

function checkChain(file) {
  if (!path.isAbsolute(file)) throw Error("Invalid addon location.");
  const absolute = path.resolve(file), root = path.parse(absolute).root;
  let partial = root;
  for (const part of absolute.slice(root.length).split(path.sep)) {
    partial = path.join(partial, part);
    if (!existsDirectory(partial)) return false;
  }
  return true;
}

async function ensureAddonFolder(root) {
  if (!checkChain(root)) throw Error("Forever folder is unavailable.");
  const parent = path.join(root, "Interface");
  await fs.mkdir(parent).catch(error => { if (error.code !== "EEXIST") throw error; });
  if (!checkChain(parent)) throw Error("Forever interface folder is unavailable.");
  const addons = path.join(parent, "AddOns");
  await fs.mkdir(addons).catch(error => { if (error.code !== "EEXIST") throw error; });
  if (!checkChain(addons)) throw Error("Forever addons folder is unavailable.");
  return addons;
}

async function tocHeader(file) {
  let handle;
  try {
    const stat = await fs.lstat(file);
    if (stat.isSymbolicLink() || !stat.isFile()) throw Error("Invalid addon loader.");
    handle = await fs.open(file, "r");
    const buffer = Buffer.alloc(TOC_HEADER_BYTES);
    const { bytesRead } = await handle.read(buffer, 0, buffer.length, 0);
    const toc = buffer.toString("utf8", 0, bytesRead).replace(/^\uFEFF/, "");
    const version = toc.match(/^##\s*Version:\s*([^\r\n]+)/mi)?.[1].trim();
    return {version: version?.match(INSTALLED_VERSION)?.[1] || null, interfaces: interfaces(toc.match(/^##\s*Interface:\s*([^\r\n]+)/mi)?.[1])};
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  } finally { await handle?.close(); }
}

async function installedAddons(addons, publisher) {
  return Promise.all(Object.entries(publisher.folders).map(async ([name, loaders]) => {
    if (!addons) return {name, folder: false, version: null, interfaces: []};
    const dir = path.join(addons, name);
    if (!existsDirectory(dir)) return {name, folder: false, version: null, interfaces: []};
    for (const filename of loaders) {
      const result = await tocHeader(path.join(dir, filename));
      if (result) return {name, folder: true, ...result};
    }
    return {name, folder: true, version: null, interfaces: []};
  }));
}

function compareVersions(left, right) {
  const a = left.split(".").map(Number), b = right.split(".").map(Number);
  for (let index = 0; index < Math.max(a.length, b.length); index++) {
    const difference = (a[index] || 0) - (b[index] || 0);
    if (difference) return difference;
  }
  return 0;
}

function verifiedAsset(assets, publisher, tag, filename, max) {
  const matches = assets.filter(asset => asset?.name === filename);
  if (matches.length !== 1) throw Error("Official release file unavailable.");
  const {browser_download_url: url, size, state, digest} = matches[0];
  const parsed = new URL(url);
  const prefix = "/" + publisher.repo + "/releases/download/";
  const last = parsed.pathname.lastIndexOf("/");
  if (state !== "uploaded" || !Number.isSafeInteger(size) || size < 1 || size > max || !/^sha256:[a-f0-9]{64}$/.test(digest || "") ||
      parsed.origin !== "https://github.com" || parsed.username || parsed.password || parsed.search || parsed.hash ||
      !parsed.pathname.startsWith(prefix) || decodeURIComponent(parsed.pathname.slice(prefix.length, last)) !== tag ||
      decodeURIComponent(parsed.pathname.slice(last + 1)) !== filename) throw Error("The publisher could not verify this download.");
  return {url: parsed.href, size, digest: digest.slice(7)};
}

async function request(fetch, initial, allowed, signal) {
  let url = new URL(initial);
  for (let redirects = 0; redirects <= 3; redirects++) {
    if (!allowed.has(url.origin) || url.username || url.password) throw Error("Unrecognized release download host.");
    const response = await fetch(url.href, { redirect: "manual", signal, headers: { "User-Agent": "Backstage-Forever-addon-manager" } });
    if (response.status >= 300 && response.status < 400 && response.headers.has("location")) {
      url = new URL(response.headers.get("location"), url);
      await response.body?.cancel();
      continue;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      throw Error("The publisher is unavailable right now.");
    }
    return response.body;
  }
  throw Error("Could not verify the publisher redirect.");
}

async function jsonResponse(body, asset) {
  const hash = createHash("sha256");
  const chunks = [];
  let size = 0;
  for await (const part of body) {
    size += part.byteLength;
    if (size > (asset?.size ?? JSON_BYTES)) throw Error("Release information exceeds its limit.");
    chunks.push(Buffer.from(part));
    hash.update(part);
  }
  if (asset && (size !== asset.size || hash.digest("hex") !== asset.digest)) throw Error("Release information failed verification.");
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

async function publisherRelease(fetch, publisher) {
  const api = "https://api.github.com/repos/" + publisher.repo + "/releases/latest";
  const signal = AbortSignal.timeout(12000);
  const meta = await jsonResponse(await request(fetch, api, new Set(["https://api.github.com"]), signal));
  if (meta.draft !== false || meta.prerelease !== false || typeof meta.tag_name !== "string" ||
      !Array.isArray(meta.assets) || meta.assets.length > 100) throw Error("No official stable release was found.");
  const manifest = verifiedAsset(meta.assets, publisher, meta.tag_name, "release.json", JSON_BYTES);
  const doc = await jsonResponse(await request(fetch, manifest.url, RESPONSE_ORIGINS, signal), manifest);
  const releases = Array.isArray(doc.releases) ? doc.releases : [];
  const forever = releases.filter(release => release?.nolib === false && typeof release.filename === "string" &&
    publisher.asset.test(release.filename) && Array.isArray(release.metadata) && release.metadata.some(item =>
      item?.flavor === "forever" && compatible([item.interface], null)));
  if (forever.length !== 1) throw Error("No official Forever release was found.");
  const [release] = forever;
  const archive = verifiedAsset(meta.assets, publisher, meta.tag_name, release.filename, ZIP_BYTES);
  const versions = publisher.versions(release.filename.match(publisher.asset), doc, release);
  if (!versions || versions.length !== Object.keys(publisher.folders).length || !versions.every(version => VERSION.test(version)))
    throw Error("The publisher's version information is incomplete.");
  return {
    archive, versions,
    interfaces: release.metadata.filter(item => item?.flavor === "forever").map(item => item.interface),
  };
}

async function verifiedDownload(fetch, asset, destination) {
  const body = await request(fetch, asset.url, RESPONSE_ORIGINS, AbortSignal.timeout(95000));
  const digest = createHash("sha256");
  let size = 0;
  await pipeline(Readable.fromWeb(body), new Transform({
    transform(chunk, _encoding, callback) {
      size += chunk.length;
      if (size > asset.size) return callback(Error("Partner download exceeds the publisher size."));
      digest.update(chunk);
      callback(null, chunk);
    },
  }), createWriteStream(destination, {flags: "wx"}));
  if (size !== asset.size || digest.digest("hex") !== asset.digest) throw Error("Partner download failed verification.");
}

function swapDirectories(addons, stage, folders, retainBackups) {
  if (!checkChain(addons) || !checkChain(stage)) throw Error("Addon folder changed.");
  const changed = [];
  try {
    folders.forEach((name, index) => {
      const destination = path.join(addons, name), payload = path.join(stage, name);
      if (!existsDirectory(payload)) throw Error("Partner files are missing.");
      const backup = existsDirectory(destination) ? path.join(stage, "previous-" + index) : null;
      if (backup) renameSync(destination, backup);
      const entry = {destination, payload, backup, published: false};
      changed.push(entry);
      renameSync(payload, destination);
      entry.published = true;
    });
  } catch (error) {
    for (const item of changed.reverse()) {
      try {
        if (item.published) renameSync(item.destination, item.payload);
        if (item.backup) renameSync(item.backup, item.destination);
      } catch { retainBackups(); }
    }
    throw error;
  }
}

function rowStatus(found, remote, gameInterface) {
  if (found.some(item => item.folder && !item.version)) return "unrecognized";
  if (remote && !compatible(remote.interfaces, gameInterface)) return "unsupported-build";
  if (remote && found.some((item, i) => item.version && compareVersions(item.version, remote.versions[i]) > 0)) return "newer";
  if (!found.some(item => item.version)) return "not-installed";
  if (remote && found.some((item, i) => !item.version || compareVersions(item.version, remote.versions[i]) < 0 ||
    !compatible(item.interfaces, gameInterface))) return "update";
  return remote ? "current" : "installed";
}

function sameConnection(expected, actual) {
  return expected.root === actual.root && expected.generation === actual.generation;
}

class PartnerAddons {
  constructor({getConnection, validate, runtime, fetch = globalThis.fetch, platform = process.platform, now = Date.now}) {
    Object.assign(this, {getConnection, validate, runtime, fetch, platform, now});
    this.releases = new Map();
    this.operation = null;
  }

  async release(id) {
    const publisher = PUBLISHERS.get(id);
    if (!publisher.repo) return null;
    const cached = this.releases.get(id);
    if (cached && this.now() - cached.at < CACHED_MS) return cached.pending;
    const pending = publisherRelease(this.fetch, publisher).catch(error => {
      this.releases.delete(id);
      throw error;
    });
    this.releases.set(id, {at: this.now(), pending});
    return pending;
  }

  async status() {
    return this.inspect(false);
  }

  async check() {
    return this.inspect(true);
  }

  async inspect(load) {
    const {root} = this.getConnection();
    const enabled = this.platform === "win32";
    const folder = root && path.join(root, "Interface", "AddOns");
    const build = enabled ? foreverBuild(root) : null;
    const addons = await Promise.all([...PUBLISHERS].map(async ([id, publisher]) => {
      const details = {id, name: publisher.name, publisher: publisher.publisher, description: publisher.description, direct: Boolean(publisher.repo && enabled)};
      let remote = null, offline = false;
      if (build && publisher.repo) {
        try { remote = await (load ? this.release(id) : this.releases.get(id)?.pending); }
        catch { offline = true; }
      }
      let found;
      try { found = await installedAddons(folder && checkChain(folder) ? folder : null, publisher); }
      catch { return {...details, status: "unrecognized", installed: null, latest: null, offline, canInstall: false}; }
      const status = !root ? "disconnected" : (publisher.repo && enabled && !build) ? "unknown-build" :
        rowStatus(found, remote, build?.interfaceVersion);
      return {
        ...details, status, installed: found[0].version, dependency: found[1]?.version,
        latest: remote?.versions[0] || null, offline,
        canInstall: Boolean(remote && details.direct && ["update", "not-installed"].includes(status)),
      };
    }));
    return {connected: Boolean(root), supported: enabled, addons};
  }

  async install(id) {
    const publisher = knownPublisher(id);
    if (!publisher.repo || this.platform !== "win32") return {status: "source", message: "Open the publisher to install this addon."};
    return this.exclusive(() => this.installOne(id, publisher));
  }

  async updateInstalled() {
    if (this.platform !== "win32") return {status: "source", message: "Open the publishers to update addons on this platform."};
    return this.exclusive(async () => {
      const selected = this.getConnection();
      if (!selected.root) return {status: "disconnected", message: "Connect your WoW Forever folder first."};
      const build = foreverBuild(selected.root);
      if (!build) return {status: "unsupported-build", message: "BF could not verify the selected Forever build."};
      const current = () => sameConnection(selected, this.getConnection()) &&
        JSON.stringify(foreverBuild(selected.root)) === JSON.stringify(build);
      const brief = await this.check();
      const updates = brief.addons.filter(addon => addon.installed && addon.status === "update" && addon.canInstall);
      const unavailable = brief.addons.some(addon => addon.installed && addon.offline);
      let updated = 0, failed = 0;
      const progress = () => updated ? updated + (updated === 1 ? " addon updated. " : " addons updated. ") : "";
      const changed = () => ({status: "connection-changed", updated, message: progress() + "Updates stopped because the game connection changed."});
      if (!current()) return changed();
      for (const addon of updates) {
        const result = await this.installOne(addon.id, knownPublisher(addon.id), true);
        if (result.status === "installed") updated++;
        if (!current()) return changed();
        if (result.status === "game-open") return {status: "game-open", updated, message: progress() + "Close WoW to continue updating."};
        if (!["installed", "current"].includes(result.status)) failed++;
      }
      if (failed || unavailable) return {status: "incomplete", updated, message: progress() + "Some addons could not be updated. Check the publisher or try again."};
      if (!updated) return {status: "current", updated, message: "No installed addons have verified updates available."};
      return {status: "updated", updated, message: progress().trim() + " They’re ready for your next WoW login."};
    });
  }

  async exclusive(task) {
    if (this.operation) return {status: "busy", message: "An addon install is already in progress."};
    this.operation = task();
    try { return await this.operation; } finally { this.operation = null; }
  }

  async installOne(id, publisher, existingOnly = false) {
    const selected = this.getConnection();
    const {root} = selected;
    if (!root) return {status: "disconnected", message: "Connect your WoW Forever folder first."};
    const build = foreverBuild(root);
    if (!build) return {status: "unsupported-build", message: "BF could not verify the selected Forever build."};
    const {interfaceVersion} = build;
    const unchanged = () => sameConnection(selected, this.getConnection());
    const closed = async () => (await this.runtime(root)) === "not-running";
    let stage, stageId, retain = false;
    try {
      if (await this.validate(root) !== root || !unchanged()) throw Error("The connected Forever folder changed.");
      const rootId = directoryIdentity(statIfPresent(root));
      if (!rootId) throw Error("The connected Forever folder changed.");
      if (!await closed()) return {status: "game-open", message: "Close WoW Forever, then try the install again."};
      const candidate = await this.release(id);
      if (!compatible(candidate.interfaces, interfaceVersion)) return {status: "unsupported-build", message: "The publisher has no verified release for this Forever build."};
      const addons = await ensureAddonFolder(root);
      const folders = Object.keys(publisher.folders);
      const installed = installedIdentity(addons, folders);
      const previous = await installedAddons(addons, publisher);
      if (existingOnly && !previous[0].version) return {status: "not-installed", message: "This addon is no longer installed."};
      const state = rowStatus(previous, candidate, interfaceVersion);
      if (state === "newer" || state === "unrecognized") return {status: state, message: "BF left the existing addon in place. Review it at the publisher before replacing it."};
      if (state === "current") return {status: "current", message: "This addon is already up to date."};
      stage = await fs.mkdtemp(path.join(path.dirname(addons), ".bf-partner-"));
      stageId = directoryIdentity(statIfPresent(stage));
      if (!stageId) throw Error("The staging folder changed.");
      const archive = path.join(stage, "release.zip");
      await verifiedDownload(this.fetch, candidate.archive, archive);
      if (!unchanged()) throw Error("The connected Forever folder changed.");
      await unpackAddon(archive, stage, folders);
      const staged = installedIdentity(stage, folders);
      const prepared = await installedAddons(stage, publisher);
      if (!prepared.every((item, index) => item.version === candidate.versions[index] && compatible(item.interfaces, interfaceVersion)))
        throw Error("The publisher package does not match its Forever release information.");
      if (!await closed()) return {status: "game-open", message: "Close WoW Forever, then try the install again."};
      if (!unchanged() || directoryIdentity(statIfPresent(root)) !== rootId ||
          directoryIdentity(statIfPresent(stage)) !== stageId || !checkChain(addons) ||
          JSON.stringify(foreverBuild(root)) !== JSON.stringify(build) ||
          installedIdentity(stage, folders) !== staged ||
          installedIdentity(addons, folders) !== installed)
        throw Error("The selected folder or addon changed during the install.");
      swapDirectories(addons, stage, folders, () => {retain = true;});
      return {status: "installed", message: publisher.name + " is ready for your next WoW login."};
    } catch {
      return {status: "failed", message: retain
        ? "Install stopped during rollback. Previous addon files are in the BF staging folder under Interface."
        : "BF could not verify or apply this release. Existing addon files were kept. Check the publisher and try again."};
    } finally {
      if (stage && !retain) {
        try {
          if (stageId && checkChain(stage) && directoryIdentity(statIfPresent(stage)) === stageId)
            await fs.rm(stage, {recursive: true, force: true, maxRetries: 3});
        } catch {}
      }
    }
  }
}

function knownPublisher(id) {
  if (typeof id !== "string" || !PUBLISHERS.has(id)) throw Error("Unknown partner addon.");
  return PUBLISHERS.get(id);
}

function registerPartnerAddons({handle, manager, open}) {
  const register = (name, arity, run) => handle(name, (...args) => {
    if (args.length !== arity) throw Error("Invalid partner addon action.");
    return run(...args);
  }, {privateOnly: true});
  register("partnerAddonsStatus", 0, () => manager.status());
  register("partnerAddonsCheck", 0, () => manager.check());
  register("partnerAddonsUpdateInstalled", 0, () => manager.updateInstalled());
  register("partnerAddonInstall", 1, id => manager.install(id));
  register("partnerAddonSource", 1, id => open(knownPublisher(id).url));
}

module.exports = {PartnerAddons, registerPartnerAddons};
