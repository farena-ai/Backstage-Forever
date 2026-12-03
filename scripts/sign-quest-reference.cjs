"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { TOTAL } = require("../src/core/knowledge.cjs");
const { parts } = require("../src/core/build-compat.cjs");
const { signReferencePack, verifyReferenceManifest } = require("../src/core/knowledge-signature.cjs");

function stageReference({ input, output, sequence, privateKey, publicKey }) {
  const stat = fs.statSync(input);
  if (!stat.isFile() || !stat.size || stat.size > TOTAL) throw Error("Invalid quest reference file or size.");
  const bytes = fs.readFileSync(input);
  const { manifest, envelope } = signReferencePack(bytes, sequence, privateKey);
  verifyReferenceManifest(envelope, publicKey, manifest.build);

  const directory = path.join(output, "forever-quests-v1", parts(manifest.build).patch);
  if (fs.existsSync(directory)) throw Error("Choose an empty staging path for this patch.");
  fs.mkdirSync(path.dirname(directory), { recursive: true });
  fs.mkdirSync(directory);
  fs.writeFileSync(path.join(directory, `${manifest.sha256}.json`), bytes, { flag: "wx" });
  fs.writeFileSync(path.join(directory, "manifest.json"), `${JSON.stringify(envelope, null, 2)}\n`, { flag: "wx" });
  return manifest;
}

function main([input, sequence, output, ...extra] = process.argv.slice(2)) {
  if (!input || !output || !/^[1-9]\d*$/.test(sequence) || extra.length) {
    throw Error("Usage: node scripts/sign-quest-reference.cjs <pack.json> <sequence> <staging directory>");
  }
  const privateKey = process.env.BF_UPDATE_SIGNING_KEY;
  if (!privateKey) throw Error("The existing protected BF update signing key is required.");
  const publicKey = fs.readFileSync(path.join(__dirname, "../assets/update-public-key.pem"));
  const manifest = stageReference({ input, output, sequence: Number(sequence), privateKey, publicKey });
  console.log(`Staged verified quest reference ${manifest.sequence} for ${manifest.build} (${manifest.sha256}).`);
}

if (require.main === module) {
  try { main(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}

module.exports = { stageReference };
