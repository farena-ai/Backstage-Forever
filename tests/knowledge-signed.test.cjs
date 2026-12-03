"use strict";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { KnowledgeService, BRANCH } = require("../src/core/knowledge-cache.cjs");
const { normalizeData } = require("../src/core/knowledge.cjs");
const { signReferencePack, verifyReferenceManifest } = require("../src/core/knowledge-signature.cjs");
const { build, sourceCommit } = require("../data/forever/pack.json");
const { fixture } = require("./fixtures/forever-facts.cjs");

const keypair = crypto.generateKeyPairSync("ed25519");
const patch = build.slice(0, build.lastIndexOf("."));
const feed = `https://raw.githubusercontent.com/farena-ai/Backstage-Forever/refs/heads/forever-reference-data/forever-quests-v1/${patch}`;

function publication(sequence, { selectedBuild = build, through = "2026-12-01", domain = "Backstage Forever quest reference v1\0", omitQuest = null } = {}) {
  const source = fixture();
  if (omitQuest !== null) delete source["quests.enUS.json"].quests[omitQuest];
  for (const dataset of Object.values(source)) {
    dataset.meta.clientBuild = selectedBuild;
    dataset.meta.collectedOn.last = through;
  }
  const pack = normalizeData(source, { commit: "c".repeat(40), build: selectedBuild });
  const bytes = Buffer.from(JSON.stringify(pack));
  const manifest = {
    schemaVersion: 1, product: "wowf-quests", build: selectedBuild, sequence,
    observedThrough: through, sourceCommit: pack.sourceCommit, size: bytes.length,
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  };
  const manifestBytes = Buffer.from(JSON.stringify(manifest));
  const signature = crypto.sign(null, Buffer.concat([Buffer.from(domain), manifestBytes]), keypair.privateKey);
  return { pack, bytes, manifest, envelope: { payload: manifestBytes.toString("base64"), signature: signature.toString("base64") } };
}

function setup(t, fetcher) {
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "bf-sign-knowledge-"));
  t.after(() => fs.rmSync(dataDir, { recursive: true, force: true }));
  const options = { dataDir, signedReference: true, signedReferencePublicKey: keypair.publicKey, fetcher,
    now: () => Date.parse("2026-12-04T12:00:00.000Z") };
  const service = new KnowledgeService(options);
  service.setContext({ clientBuild: build }, false);
  return { service, options };
}

test("signed reference feeds use a fixed patch endpoint and a content-addressed payload", async t => {
  const signed = publication(1, { selectedBuild: `${patch}.99994` });
  const calls = [];
  const { service, options } = setup(t, async url => {
    calls.push(url);
    return url.endsWith("manifest.json") ? Response.json(signed.envelope) : new Response(signed.bytes);
  });
  const status = await service.refresh();
  assert.deepEqual(calls, [`${feed}/manifest.json`, `${feed}/${signed.manifest.sha256}.json`]);
  assert.equal(status.signedReference.sequence, 1);
  assert.equal(status.sourceCommit, signed.pack.sourceCommit);
  assert.ok(status.counts.quests >= service.bundled.pack.counts.quests);

  const offline = new KnowledgeService({ ...options, fetcher: () => { throw Error("No network"); } });
  offline.setContext({ clientBuild: `${patch}.99995` }, false);
  assert.equal(offline.status().signedReference.sequence, 1, "compatible builds can reuse reverified cached signatures");
  assert.equal(offline.status().sourceCommit, signed.pack.sourceCommit);
  assert.equal(offline.routingIndex({ clientBuild: `${patch}.99995` }).pack.sourceCommit, signed.pack.sourceCommit);
  assert.equal(offline.routingIndex({ clientBuild: "0.0.1.99995" }), offline.bundled);
});

test("bad signatures, wrong domains, same-sequence substitution and older observations preserve the signed cache", async t => {
  let candidate = publication(4);
  const { service, options } = setup(t, async url => url.endsWith("manifest.json")
    ? Response.json(candidate.envelope) : new Response(candidate.bytes));
  assert.equal((await service.refresh()).signedReference.sequence, 4);
  const otherPatchBuild = build.replace(/^1\.60\.\d+\./, "1.60.2.");
  for (const rejected of [
    publication(3),
    publication(4, { through: "2026-12-02" }),
    publication(5, { through: "2026-11-29" }),
    publication(5, { domain: "" }),
    publication(5, { selectedBuild: otherPatchBuild }),
    publication(5, { omitQuest: 1 }),
    { ...publication(5), bytes: Buffer.from("{}") },
    { ...publication(5), envelope: { payload: "A".repeat(20000), signature: "AA==" } },
  ]) {
    candidate = rejected;
    const status = await service.refresh();
    assert.equal(status.signedReference.sequence, 4);
    assert.match(status.message, /last good/i);
  }
  assert.equal((new KnowledgeService(options)).status({ clientBuild: build }).signedReference.sequence, 4);
});

test("an absent independent feed falls back to the current source and unrelated failures do not downgrade", async t => {
  const calls = [];
  let available = false;
  const signed = publication(2);
  const { service } = setup(t, async url => {
    calls.push(url);
    if (url === BRANCH) return Response.json({ commit: { sha: sourceCommit } });
    if (!available) return new Response(null, { status: 404 });
    return url.endsWith("manifest.json") ? Response.json(signed.envelope) : new Response(signed.bytes);
  });
  await service.refresh();
  assert.deepEqual(calls, [`${feed}/manifest.json`, BRANCH]);
  assert.equal(service.status().sourceCommit, sourceCommit);
  available = true;
  assert.equal((await service.refresh()).signedReference.sequence, 2);
  calls.length = 0;
  available = false;
  assert.equal((await service.refresh()).signedReference.sequence, 2);
  assert.deepEqual(calls, [`${feed}/manifest.json`]);
});

test("publication tooling signs the bounded manifest in a domain distinct from installer manifests", () => {
  const signed = publication(2);
  const { manifest, envelope } = signReferencePack(signed.bytes, 2, keypair.privateKey);
  assert.deepEqual(manifest, signed.manifest);
  assert.deepEqual(verifyReferenceManifest(envelope, keypair.publicKey, build), manifest);
  assert.equal(crypto.verify(null, Buffer.from(envelope.payload, "base64"), keypair.publicKey,
    Buffer.from(envelope.signature, "base64")), false);
  assert.throws(() => signReferencePack(signed.bytes, 0, keypair.privateKey), /Invalid signed/);
});

test("a corrupted offline signed cache is discarded without trusting its embedded manifest", async t => {
  const signed = publication(2);
  const { service, options } = setup(t, async url => url.endsWith("manifest.json")
    ? Response.json(signed.envelope) : new Response(signed.bytes));
  assert.equal((await service.refresh()).signedReference.sequence, 2);
  const name = path.join(service.cacheDir, `${patch}.signed-quests.json`);
  const tampered = JSON.parse(fs.readFileSync(name, "utf8"));
  tampered.payload += " ";
  fs.writeFileSync(name, JSON.stringify(tampered));
  const offline = new KnowledgeService(options).status({ clientBuild: build });
  assert.equal(offline.signedReference, undefined);
  assert.equal(offline.sourceCommit, sourceCommit);
});

test("manual publication stages the exact verified bytes under the feed path and refuses overwrites", t => {
  const { stageReference } = require("../scripts/sign-quest-reference.cjs");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "bf-stage-knowledge-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const signed = publication(8), input = path.join(dir, "pack.json"), output = path.join(dir, "staging");
  fs.writeFileSync(input, signed.bytes);
  const opts = { input, output, sequence: 8, ...keypair };
  assert.deepEqual(stageReference(opts), signed.manifest);
  const folder = path.join(output, "forever-quests-v1", patch);
  assert.deepEqual(fs.readFileSync(path.join(folder, `${signed.manifest.sha256}.json`)), signed.bytes);
  const manifest = JSON.parse(fs.readFileSync(path.join(folder, "manifest.json"), "utf8"));
  assert.deepEqual(verifyReferenceManifest(manifest, keypair.publicKey, build), signed.manifest);
  assert.throws(() => stageReference(opts), /empty staging path/);
  const wrong = { ...opts, output: path.join(dir, "other"), publicKey: crypto.generateKeyPairSync("ed25519").publicKey };
  assert.throws(() => stageReference(wrong), /Invalid signed/);
  assert.equal(fs.existsSync(wrong.output), false);
});
