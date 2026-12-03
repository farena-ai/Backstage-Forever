"use strict";
const fs = require("node:fs"),
  path = require("node:path");
const {
  FILES,
  BUILD,
  COMMIT,
  LIMIT,
  TOTAL,
  normalizeData,
  mergePacks,
  KnowledgeIndex,
  hash,
  observedBuild,
} = require("./knowledge.cjs");
const buildCompat = require("./build-compat.cjs");
const { MAX_ENVELOPE, verifyReferenceManifest, readReferencePack, utf8 } = require("./knowledge-signature.cjs");
const BRANCH =
  "https://api.github.com/repos/JIVESCORP/eg-link-output-wowf/branches/main";
const SIGNED_FEED =
  "https://raw.githubusercontent.com/farena-ai/Backstage-Forever/refs/heads/forever-reference-data/forever-quests-v1";
const SIGNED_CACHE_LIMIT = 2 * TOTAL + MAX_ENVELOPE + 1024;
const BUNDLED_MESSAGE = "Bundled reference data available offline.";
class KnowledgeService {
  constructor({
    dataDir,
    bundledPath = path.join(__dirname, "../../data/forever/pack.json"),
    fetcher = fetch,
    now = Date.now,
    signedReference = false,
    signedReferencePublicKey,
  } = {}) {
    this.dataDir = path.resolve(dataDir);
    this.cacheDir = path.join(this.dataDir, "knowledge-v1");
    this.fetcher = fetcher;
    this.now = now;
    this.bundled = new KnowledgeIndex(
      JSON.parse(fs.readFileSync(bundledPath, "utf8")),
    );
    this.packs = new Map([[this.bundled.pack.build, this.bundled]]);
    this.loaded = new Set();
    this.signedReference = signedReference === true;
    this.signedReferencePublicKey = signedReferencePublicKey;
    this.signedRoutes = new WeakMap();
    this.signedPacks = new Map();
    this.resolvedSignedPacks = new Map();
    this.checked = {};
    this.automatic = true;
    this.connected = false;
    this.build = null;
    this.pending = null;
    this.controller = null;
    this.epoch = 0;
    this.message = BUNDLED_MESSAGE;
    this.phase = null;
    this.attempted = {};
    this.captureObserved = false;
    try {
      this.safeDir(false);
      const p = this.read("preferences.json", 10000);
      if (
        typeof p.automatic !== "boolean" ||
        !p.checked ||
        typeof p.checked !== "object"
      )
        throw Error();
      this.automatic = p.automatic;
      for (const [b, v] of Object.entries(p.checked))
        if (
          BUILD.test(b) &&
          typeof v === "string" &&
          Number.isFinite(Date.parse(v))
        )
          this.checked[b] = v;
    } catch {}
  }
  safeDir(create = true) {
    let current = this.cacheDir,
      expected;
    while (true) {
      if (fs.existsSync(current)) {
        const s = fs.lstatSync(current);
        // macOS ships /var, /tmp and /etc as links to /private/…; those root-level system links are
        // allowed (4.6, 0.55). Any other link on the way to the cache is still refused.
        const systemLink = s.isSymbolicLink() && process.platform === "darwin" && path.dirname(current) === "/";
        if (!systemLink && (!s.isDirectory() || s.isSymbolicLink()))
          throw Error("Invalid reference directory.");
        // Native realpath expands Windows 8.3 aliases. Anchor the expected child
        // to an existing checked parent before creation, not its lexical spelling.
        if (!expected && current !== this.cacheDir)
          expected = path.join(
            fs.realpathSync.native(current),
            path.relative(current, this.cacheDir),
          );
      }
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
    if (create && !fs.existsSync(this.cacheDir))
      fs.mkdirSync(this.cacheDir, { recursive: true });
    if (fs.existsSync(this.cacheDir)) {
      const canonical = fs.realpathSync.native(this.cacheDir);
      if (
        (process.platform === "win32" ? canonical.toLowerCase() : canonical) !==
        (process.platform === "win32" ? expected.toLowerCase() : expected)
      )
        throw Error("Invalid reference directory.");
    }
  }
  read(name, max) {
    this.safeDir(false);
    const file = path.join(this.cacheDir, name),
      s = fs.lstatSync(file);
    if (!s.isFile() || s.isSymbolicLink() || s.size > max)
      throw Error("Invalid reference cache.");
    return JSON.parse(fs.readFileSync(file, "utf8"));
  }
  write(name, value) {
    this.safeDir();
    const file = path.join(this.cacheDir, name),
      temp = file + ".tmp";
    if (fs.existsSync(file) && fs.lstatSync(file).isSymbolicLink())
      throw Error("Invalid reference cache.");
    if (fs.existsSync(temp)) fs.unlinkSync(temp);
    fs.writeFileSync(temp, JSON.stringify(value), { flag: "wx" });
    fs.renameSync(temp, file);
  }
  preferences() {
    this.write("preferences.json", {
      automatic: this.automatic,
      checked: this.checked,
    });
  }
  load(build) {
    if (!BUILD.test(build) || this.loaded.has(build)) return;
    this.loaded.add(build);
    try {
      // The wrapper stores the pack as an escaped JSON string; the payload itself is
      // bounded by validatePack (TOTAL), escaping can add up to the same again.
      const c = this.read(`${build}.json`, 2 * TOTAL);
      if (
        c.schemaVersion !== 1 ||
        typeof c.payload !== "string" ||
        hash(c.payload) !== c.sha256
      )
        throw Error();
      const index = new KnowledgeIndex(JSON.parse(c.payload));
      if (index.pack.build !== build) throw Error();
      // Both dates have passed strict pack validation. Coverage never shrinks: a saved
      // cache and the bundled pack for the same build are merged. The newer observation
      // date leads (equal dates keep the saved cache first) so its scalar facts win.
      const existing = this.packs.get(build);
      if (!existing) this.packs.set(build, index);
      else {
        const cacheFirst =
          index.pack.observedThrough >= existing.pack.observedThrough;
        this.packs.set(build, this.merged(cacheFirst ? index : existing, cacheFirst ? existing : index));
      }
    } catch {}
  }
  // Newest-first merge of two indexes for one build. Throws rather than dropping either
  // side, so callers keep the last good pack when a merge is invalid or oversized.
  merged(newer, older) {
    return new KnowledgeIndex(mergePacks([newer.pack, older.pack]));
  }
  // The bundled pack serves every build of its own patch (build-compat.cjs): a character on
  // another build of that patch gets it until that build has its own downloaded pack, which
  // is merged onto it. Another patch gets nothing.
  carried(build) {
    return buildCompat.relation(this.bundled.pack.build, build) === "carried"
      ? this.bundled
      : null;
  }
  signedKey() {
    return this.signedReferencePublicKey ??= fs.readFileSync(path.join(__dirname, "../../assets/update-public-key.pem"));
  }
  signedPack(build) {
    const patch = this.signedReference && buildCompat.parts(build)?.patch;
    if (!patch) return null;
    if (!this.signedPacks.has(patch)) {
      let signed = null;
      try {
        const { envelope, payload } = this.read(`${patch}.signed-quests.json`, SIGNED_CACHE_LIMIT);
        const manifest = verifyReferenceManifest(envelope, this.signedKey(), build);
        if (typeof payload !== "string" || Date.parse(manifest.observedThrough) > this.now()) throw Error("Invalid cached reference");
        const { index } = readReferencePack(Buffer.from(payload), manifest);
        signed = { manifest, index };
      } catch { /* The current bundled or legacy cache remains usable. */ }
      this.signedPacks.set(patch, signed);
    }
    return this.signedPacks.get(patch);
  }
  combineSigned(signed, base) {
    if (!base) return signed.index;
    return signed.manifest.observedThrough >= base.pack.observedThrough
      ? this.merged(signed.index, base) : this.merged(base, signed.index);
  }
  resolveSigned(build, base) {
    const signed = this.signedPack(build);
    if (!signed) return base;
    let resolved = this.resolvedSignedPacks.get(build);
    if (resolved?.signed !== signed || resolved.base !== base) {
      let result = null;
      try { result = this.combineSigned(signed, base); }
      catch { /* Preserve a valid local index if combining two packs exceeds their limits. */ }
      resolved = { signed, base, result };
      this.resolvedSignedPacks.set(build, resolved);
    }
    return resolved.result || base;
  }
  index(profile) {
    const build = profile === undefined ? this.build : profile?.clientBuild;
    if (build) {
      this.load(build);
      return this.resolveSigned(build, this.packs.get(build) || this.carried(build));
    }
    return this.resolveSigned(this.bundled.pack.build, this.bundled);
  }
  routingIndex(profile) {
    const signed = this.signedPack(profile?.clientBuild);
    if (!signed) return this.bundled;
    if (!this.signedRoutes.has(signed)) {
      const base = buildCompat.usable(this.bundled.pack.build, profile.clientBuild) ? this.bundled : null;
      let index = this.bundled;
      try { index = this.combineSigned(signed, base); } catch { /* Use the bundled route on an invalid merge. */ }
      this.signedRoutes.set(signed, index);
    }
    return this.signedRoutes.get(signed);
  }
  setContext(profile = {}, connected = false) {
    const next = BUILD.test(profile?.clientBuild) ? profile.clientBuild : null,
      observed = Boolean(observedBuild(profile));
    if (
      this.build !== next ||
      this.connected !== Boolean(connected) ||
      this.captureObserved !== observed
    )
      this.cancel();
    this.build = next;
    this.captureObserved = observed;
    this.connected = Boolean(connected);
    if (next) this.load(next);
    this.maybeRefresh();
  }
  maybeRefresh() {
    const last = Math.max(
      Date.parse(this.checked[this.build]) || 0,
      this.attempted[this.build] || 0,
    );
    if (
      this.automatic &&
      this.connected &&
      this.captureObserved &&
      this.build &&
      (!last || this.now() - last >= 86400000)
    )
      void this.refresh().catch(() => {});
  }
  status(profile) {
    const selected =
        profile === undefined ? this.build : profile?.clientBuild || null,
      index = this.index(profile),
      pack = (index || this.bundled).pack,
      signed = this.resolvedSignedPacks.get(selected || this.bundled.pack.build),
      signedManifest = signed?.result && signed.result === index ? signed.signed.manifest : null,
      observed =
        profile === undefined ? this.captureObserved : observedBuild(profile);
    return {
      phase: this.pending
        ? "refreshing"
        : selected && !index
          ? "mismatch"
          : this.phase || (selected && observed ? "ready" : "reference"),
      build: selected,
      packBuild: pack.build,
      bundledBuild: this.bundled.pack.build,
      sourceCommit: pack.sourceCommit,
      observedThrough: pack.observedThrough,
      lastChecked: this.checked[selected || pack.build] || null,
      automatic: this.automatic,
      counts: { ...pack.counts },
      message:
        selected && !index
          ? `No reference pack matches character build ${selected}; bundled reference build ${this.bundled.pack.build} remains available for manual profiles.`
          : signedManifest && this.message === BUNDLED_MESSAGE
            ? `Signed Forever quest reference ${signedManifest.sequence} available offline.`
            : this.message,
      coverage:
        "Partial live observations; reported links are not proven prerequisites. NPC positions are approximate.",
      attribution: pack.attribution,
      sourceUrl: `https://github.com/JIVESCORP/eg-link-output-wowf/tree/${pack.sourceCommit}/data/wowf/${pack.build}`,
      ...(signedManifest ? { signedReference: {
        sequence: signedManifest.sequence,
        build: signedManifest.build,
        observedThrough: signedManifest.observedThrough,
      } } : {}),
    };
  }
  cancel() {
    this.epoch++;
    this.controller?.abort();
    this.controller = null;
    this.pending = null;
    this.phase = null;
  }
  setAutomatic(value) {
    if (typeof value !== "boolean")
      throw Error("Invalid reference preference.");
    if (!value) this.cancel();
    this.automatic = value;
    this.preferences();
    this.maybeRefresh();
    return this.status();
  }
  async readResponse(url, signal, max, allowNotFound = false) {
    for (let attempt = 0; attempt < 2; attempt++) {
      if (signal.aborted) throw Error("Cancelled");
      try {
        const requestSignal = AbortSignal.any([
          signal,
          AbortSignal.timeout(20000),
        ]);
        const r = await this.fetcher(url, {
          method: "GET",
          redirect: "error",
          credentials: "omit",
          headers: { Accept: "application/json" },
          signal: requestSignal,
        });
        if (requestSignal.aborted) {
          await r.body?.cancel().catch(() => {});
          throw Error("Cancelled");
        }
        if (!r.ok) {
          await r.body?.cancel().catch(() => {});
          if (allowNotFound && r.status === 404) return null;
          if (attempt === 0 && (r.status === 429 || r.status >= 500)) continue;
          throw Error("Unavailable");
        }
        if (Number(r.headers.get("content-length")) > max) {
          await r.body?.cancel().catch(() => {});
          throw Error("Oversized");
        }
        const reader = r.body?.getReader();
        if (!reader) throw Error("Unavailable");
        let size = 0;
        const chunks = [];
        const abort = () => {
          void reader.cancel().catch(() => {});
        };
        requestSignal.addEventListener("abort", abort, { once: true });
        try {
          while (true) {
            if (requestSignal.aborted) throw Error("Cancelled");
            const { value, done } = await reader.read();
            if (requestSignal.aborted) throw Error("Cancelled");
            if (done) break;
            size += value.byteLength;
            if (size > max) throw Error("Oversized");
            chunks.push(Buffer.from(value));
          }
        } finally {
          requestSignal.removeEventListener("abort", abort);
          await reader.cancel().catch(() => {});
          reader.releaseLock();
        }
        return Buffer.concat(chunks);
      } catch (error) {
        if (
          signal.aborted ||
          attempt === 1 ||
          /Oversized|Unavailable/.test(error.message)
        )
          throw error;
      }
    }
  }
  async refreshSigned(build, controller, valid) {
    const patch = this.signedReference && buildCompat.parts(build)?.patch;
    if (!patch) return false;
    const current = this.signedPack(build);
    const root = `${SIGNED_FEED}/${patch}`;
    const bytes = await this.readResponse(`${root}/manifest.json`, controller.signal, MAX_ENVELOPE, true);
    if (!valid()) return true;
    if (!bytes) {
      if (current) throw Error("Signed reference unavailable");
      return false;
    }
    const envelope = JSON.parse(utf8(bytes));
    const manifest = verifyReferenceManifest(envelope, this.signedKey(), build);
    this.load(build);
    const base = this.packs.get(build) || this.carried(build);
    if (Date.parse(manifest.observedThrough) > this.now() ||
        (base && manifest.observedThrough < base.pack.observedThrough) ||
        (current && (manifest.sequence < current.manifest.sequence || manifest.observedThrough < current.manifest.observedThrough)))
      throw Error("Older signed reference");
    if (current && manifest.sequence === current.manifest.sequence) {
      if (Object.keys(manifest).some(key => manifest[key] !== current.manifest[key])) throw Error("Conflicting signed reference");
      return true;
    }
    const packBytes = await this.readResponse(`${root}/${manifest.sha256}.json`, controller.signal, manifest.size);
    if (!valid()) return true;
    const { payload, index } = readReferencePack(packBytes, manifest);
    if (current && ["quests", "npcs", "creatures", "items"].some(collection =>
      Object.keys(current.index.pack[collection]).some(id => !Object.hasOwn(index.pack[collection], id)))) {
      throw Error("Signed reference coverage was reduced");
    }
    const signed = { manifest, index };
    const result = this.combineSigned(signed, base);
    this.write(`${patch}.signed-quests.json`, { envelope, payload });
    this.signedPacks.set(patch, signed);
    this.resolvedSignedPacks.set(build, { signed, base, result });
    return true;
  }
  refresh() {
    if (this.pending) return this.pending;
    const build = this.build || this.bundled.pack.build,
      epoch = this.epoch,
      controller = new AbortController();
    this.controller = controller;
    this.phase = null;
    const valid = () => epoch === this.epoch && !controller.signal.aborted;
    const run = async () => {
      try {
        if (this.signedReference && await this.refreshSigned(build, controller, valid)) {
          if (valid()) {
            this.checked[build] = new Date(this.now()).toISOString();
            this.preferences();
            this.message = `Signed Forever quest reference ${this.signedPack(build).manifest.sequence} checked.`;
          }
          return this.status();
        }
        const branch = JSON.parse(
            (
              await this.readResponse(BRANCH, controller.signal, 64000)
            ).toString("utf8"),
          ),
          commit = branch?.commit?.sha;
        if (!COMMIT.test(commit)) throw Error("Invalid commit");
        if (!valid()) return this.status();
        const existing = this.index({ clientBuild: build });
        if (existing?.pack.sourceCommit !== commit) {
          const inputs = {};
          let total = 0;
          for (const name of FILES) {
            const bytes = await this.readResponse(
              `https://raw.githubusercontent.com/JIVESCORP/eg-link-output-wowf/${commit}/data/wowf/${build}/${name}`,
              controller.signal,
              LIMIT,
            );
            total += bytes.length;
            if (total > TOTAL) throw Error("Oversized");
            inputs[name] = bytes;
            if (!valid()) return this.status();
          }
          // One freshly downloaded build is merged into the current pack for that build
          // (bundled multi-build data or an earlier cache), so coverage never shrinks.
          const fresh = new KnowledgeIndex(normalizeData(inputs, { commit, build })),
            base = this.packs.get(build) || this.carried(build),
            index = base ? this.merged(fresh, base) : fresh,
            payload = JSON.stringify(index.pack);
          if (!valid()) return this.status();
          this.write(`${build}.json`, {
            schemaVersion: 1,
            sha256: hash(payload),
            payload,
          });
          this.packs.set(build, index);
        }
        if (valid()) {
          this.checked[build] = new Date(this.now()).toISOString();
          this.preferences();
          this.message =
            "Reference source checked; collection dates describe the observations.";
        }
      } catch {
        if (valid()) {
          this.attempted[build] = this.now();
          this.phase = "offline";
          this.message =
            "Reference refresh unavailable; last good data preserved.";
        }
      } finally {
        if (valid()) {
          this.pending = null;
          this.controller = null;
        }
      }
      return this.status();
    };
    this.pending = run();
    return this.pending;
  }
  async reset() {
    const pending = this.pending;
    this.cancel();
    this.connected = false;
    this.captureObserved = false;
    this.build = null;
    this.packs = new Map([[this.bundled.pack.build, this.bundled]]);
    this.loaded.clear();
    this.signedPacks.clear();
    this.resolvedSignedPacks.clear();
    this.checked = {};
    this.attempted = {};
    this.automatic = true;
    this.message = BUNDLED_MESSAGE;
    await pending?.catch(() => {});
    if (fs.existsSync(this.cacheDir)) {
      this.safeDir(false);
      fs.rmSync(this.cacheDir, { recursive: true, force: true });
    }
    return this.status();
  }
}
module.exports = { KnowledgeService, BRANCH };
