"use strict";

const crypto = require("node:crypto");
const { BUILD, COMMIT, TOTAL, KnowledgeIndex, hash } = require("./knowledge.cjs");
const { usable } = require("./build-compat.cjs");

const DOMAIN = Buffer.from("Backstage Forever quest reference v1\0");
const MAX_ENVELOPE = 8192;
const BASE64 = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/;
const SHA256 = /^[a-f0-9]{64}$/;
const FIELDS = "build,observedThrough,product,schemaVersion,sequence,sha256,size,sourceCommit";
const utf8 = bytes => new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes);
const invalid = () => { throw Error("Invalid signed Forever quest reference."); };

function decode(value, max) {
  if (typeof value !== "string" || !value.length || value.length > max || !BASE64.test(value)) invalid();
  const bytes = Buffer.from(value, "base64");
  if (bytes.toString("base64") !== value) invalid();
  return bytes;
}

function validateManifest(m, targetBuild) {
  if (!m || Object.keys(m).sort().join(",") !== FIELDS ||
      m.schemaVersion !== 1 || m.product !== "wowf-quests" ||
      typeof m.build !== "string" || !BUILD.test(m.build) || !usable(m.build, targetBuild) ||
      !Number.isSafeInteger(m.sequence) || m.sequence < 1 ||
      typeof m.sourceCommit !== "string" || !COMMIT.test(m.sourceCommit) ||
      typeof m.sha256 !== "string" || !SHA256.test(m.sha256) ||
      !Number.isSafeInteger(m.size) || m.size <= 0 || m.size > TOTAL ||
      typeof m.observedThrough !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(m.observedThrough) ||
      !Number.isFinite(Date.parse(m.observedThrough)) ||
      new Date(m.observedThrough).toISOString().slice(0, 10) !== m.observedThrough) invalid();
  return m;
}

function verifyReferenceManifest(envelope, key, targetBuild) {
  if (!envelope || Object.keys(envelope).sort().join(",") !== "payload,signature") invalid();
  const publicKey = key?.type === "public" ? key : crypto.createPublicKey(key);
  const payload = decode(envelope.payload, 4096);
  const signature = decode(envelope.signature, 88);
  if (publicKey.asymmetricKeyType !== "ed25519" || signature.length !== 64 ||
      !crypto.verify(null, Buffer.concat([DOMAIN, payload]), publicKey, signature)) invalid();
  return validateManifest(JSON.parse(utf8(payload)), targetBuild);
}

function readReferencePack(bytes, manifest) {
  if (!Buffer.isBuffer(bytes) || bytes.length !== manifest.size || hash(bytes) !== manifest.sha256) invalid();
  const payload = utf8(bytes);
  const index = new KnowledgeIndex(JSON.parse(payload));
  const { build, builds, sourceCommit, observedThrough } = index.pack;
  if (build !== manifest.build || sourceCommit !== manifest.sourceCommit || observedThrough !== manifest.observedThrough ||
      builds?.some(entry => !usable(entry.build, build))) invalid();
  return { payload, index };
}

function signReferencePack(bytes, sequence, key) {
  if (!Buffer.isBuffer(bytes) || !bytes.length || bytes.length > TOTAL) invalid();
  const { build, sourceCommit, observedThrough } = JSON.parse(utf8(bytes));
  const manifest = validateManifest({
    schemaVersion: 1, product: "wowf-quests", build, sequence, observedThrough, sourceCommit,
    size: bytes.length, sha256: hash(bytes),
  }, build);
  readReferencePack(bytes, manifest);
  const privateKey = key?.type === "private" ? key : crypto.createPrivateKey(key);
  if (privateKey.asymmetricKeyType !== "ed25519") invalid();
  const payload = Buffer.from(JSON.stringify(manifest));
  const signature = crypto.sign(null, Buffer.concat([DOMAIN, payload]), privateKey);
  return { manifest, envelope: { payload: payload.toString("base64"), signature: signature.toString("base64") } };
}

module.exports = { MAX_ENVELOPE, verifyReferenceManifest, readReferencePack, signReferencePack, utf8 };
