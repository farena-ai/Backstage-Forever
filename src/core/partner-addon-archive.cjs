"use strict";

const fs = require("node:fs/promises");
const { createWriteStream } = require("node:fs");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");
const yauzl = require("yauzl");

const MAX_FILES = 5000;
const MAX_ITEM = 64 * 1024 * 1024;
const MAX_UNPACKED = 280 * 1024 * 1024;
const RESERVED = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])(?:\.|$)/i;
const ADDON_FILE = /(?:\.(?:lua|xml|toc|blp|tga|dds|png|jpg|ogg|mp3|wav|ttf|txt|md|textile|json)$|^(?:LICENSE|COPYING|README)$)/i;

function entryPath(entry) {
  const mode = (entry.externalFileAttributes >>> 16) & 0o170000;
  const directory = entry.fileName.endsWith("/");
  const name = directory ? entry.fileName.slice(0, -1) : entry.fileName;
  const parts = name.split("/");
  if (name.length > 240 || parts.some(part =>
    !part || part === "." || part === ".." || /[<>:"\\|?*\x00-\x1f]/.test(part) || /[. ]$/.test(part) || RESERVED.test(part)) ||
    (mode && mode !== (directory ? 0o040000 : 0o100000)) || (entry.externalFileAttributes & 0x400) ||
    (entry.generalPurposeBitFlag & 1)) throw Error("Invalid partner archive entry.");
  return { parts, directory };
}

async function unpackAddon(file, stage, directories) {
  const archive = await yauzl.openPromise(file, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true });
  const allowed = new Map(directories.map(name => [name.toLowerCase(), name]));
  const seen = new Map();
  let unpacked = 0;
  try {
    if (archive.entryCount > MAX_FILES) throw Error("Partner archive has too many entries.");
    for await (const entry of archive.eachEntry()) {
      const { parts, directory } = entryPath(entry);
      const addon = allowed.get(parts[0].toLowerCase());
      if (!addon) continue;
      if (parts[0] !== addon || (parts.length === 1 && !directory)) throw Error("Unexpected partner addon directory.");
      if (!directory) {
        unpacked += entry.uncompressedSize;
        if (!ADDON_FILE.test(parts.at(-1)) || entry.uncompressedSize > MAX_ITEM || unpacked > MAX_UNPACKED)
          throw Error("Unsupported file in partner archive.");
      }
      for (let count = 1; count <= parts.length; count++) {
        const relative = parts.slice(0, count).join("/");
        const key = relative.normalize("NFC").toLowerCase();
        const last = count === parts.length;
        const folder = !last || directory;
        const previous = seen.get(key);
        if (previous && (previous.relative !== relative || previous.folder !== folder || (last && previous.explicit)))
          throw Error("Conflicting names in partner archive.");
        if (!previous || last) seen.set(key, { relative, folder, explicit: last });
      }
      const to = path.join(stage, ...parts);
      if (directory) await fs.mkdir(to, { recursive: true });
      else {
        await fs.mkdir(path.dirname(to), { recursive: true });
        await pipeline(await archive.openReadStreamPromise(entry), createWriteStream(to, { flags: "wx" }));
      }
    }
  } finally { archive.close(); }
}

module.exports = { unpackAddon };
