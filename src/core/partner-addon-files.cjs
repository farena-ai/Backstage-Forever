"use strict";

const fs = require("node:fs");
const { createHash } = require("node:crypto");
const path = require("node:path");

const BUILD_LIMIT = 128 * 1024;
const FILE_LIMIT = 5000;
const TREE_BYTES = 280n * 1024n * 1024n;
const DEPTH_LIMIT = 20;
const BUILD = /^1\.(6\d)\.(\d{1,2})\.\d{4,9}$/;

function statIfPresent(file) {
  try { return fs.lstatSync(file, {bigint: true}); }
  catch (error) { if (error.code === "ENOENT") return null; throw error; }
}

function directoryIdentity(stat) {
  if (!stat?.isDirectory() || stat.isSymbolicLink()) return null;
  return [stat.dev, stat.ino, stat.birthtimeNs].join(":");
}

function timeIdentity(stat) {
  return [stat.dev, stat.ino, stat.birthtimeNs, stat.mtimeNs, stat.ctimeNs, stat.mode, stat.size].join(":");
}

function safeBuildFile(file) {
  const stat = statIfPresent(file);
  if (!stat) return null;
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1n || stat.size > BigInt(BUILD_LIMIT))
    throw Error("The Forever build file is not safe to read.");
  const fd = fs.openSync(file, "r");
  try {
    const id = timeIdentity(stat);
    if (timeIdentity(fs.fstatSync(fd, {bigint: true})) !== id)
      throw Error("The Forever build file changed.");
    const content = Buffer.alloc(Number(stat.size));
    const n = fs.readSync(fd, content, 0, content.length, 0);
    if (n !== content.length || timeIdentity(fs.fstatSync(fd, {bigint: true})) !== id)
      throw Error("The Forever build file changed.");
    return {id, text: content.toString("utf8"), file};
  } finally { fs.closeSync(fd); }
}

function foreverBuild(root) {
  if (!root) return null;
  try {
    let metadata = safeBuildFile(path.join(root, ".build.info"));
    if (!metadata && path.basename(root).toLowerCase() === "_forever_")
      metadata = safeBuildFile(path.join(path.dirname(root), ".build.info"));
    if (!metadata) return null;
    const [heading, ...rows] = metadata.text.replace(/^\uFEFF/, "").split(/\r?\n/);
    const headers = heading.split("|").map(field => field.split("!", 1)[0].trim().toLowerCase());
    const index = name => headers.indexOf(name) === headers.lastIndexOf(name) ? headers.indexOf(name) : -1;
    const product = index("product"), active = index("active"), version = index("version");
    if ([product, active, version].includes(-1)) return null;
    const candidates = rows.map(row => row.split("|"))
      .filter(fields => fields[product]?.trim().toLowerCase() === "wowf" && fields[active]?.trim() === "1");
    if (candidates.length !== 1) return null;
    const build = candidates[0][version]?.trim();
    const match = build?.match(BUILD);
    if (!match) return null;
    return {build, interfaceVersion: 10000 + Number(match[1]) * 100 + Number(match[2]), id: metadata.id, file: metadata.file};
  } catch { return null; }
}

// Same-size edits can share a timestamp on Windows. Compare the bytes too.
function contentIdentity(file, stat, buffer) {
  const fd = fs.openSync(file, "r");
  try {
    const expected = timeIdentity(stat);
    const verify = () => {
      if (timeIdentity(fs.fstatSync(fd, {bigint: true})) !== expected)
        throw Error("An addon file changed during verification.");
    };
    verify();
    const hash = createHash("sha256");
    let remaining = Number(stat.size);
    while (remaining > 0) {
      const count = fs.readSync(fd, buffer, 0, Math.min(buffer.length, remaining), null);
      if (!count) throw Error("An addon file was truncated during verification.");
      hash.update(buffer.subarray(0, count));
      remaining -= count;
    }
    verify();
    return hash.digest("hex");
  } finally { fs.closeSync(fd); }
}

function installedIdentity(addons, folders) {
  const addonFolder = statIfPresent(addons);
  if (!directoryIdentity(addonFolder)) throw Error("The AddOns directory changed.");
  const files = [[".", timeIdentity(addonFolder)]];
  const buffer = Buffer.allocUnsafe(128 * 1024);
  let remaining = TREE_BYTES;
  function visit(relative, depth, canBeMissing = false) {
    if (depth > DEPTH_LIMIT || files.length > FILE_LIMIT)
      throw Error("An existing addon directory exceeds the verification limit.");
    const target = path.join(addons, relative);
    const stat = statIfPresent(target);
    if (!stat && canBeMissing) {
      files.push([relative, null]);
      return;
    }
    if (!stat || stat.isSymbolicLink() || (!stat.isDirectory() && (!stat.isFile() || canBeMissing)))
      throw Error("An installed addon contains an unsupported file.");
    if (stat.isFile()) {
      remaining -= stat.size;
      if (remaining < 0n) throw Error("An addon exceeds the verification limit.");
      files.push([relative, timeIdentity(stat), contentIdentity(target, stat, buffer)]);
    } else {
      files.push([relative, timeIdentity(stat)]);
      for (const name of fs.readdirSync(target).sort()) visit(path.join(relative, name), depth + 1);
    }
  }
  for (const folder of folders) visit(folder, 0, true);
  return JSON.stringify(files);
}

module.exports = {foreverBuild, directoryIdentity, installedIdentity, statIfPresent};
