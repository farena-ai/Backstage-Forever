"use strict";
const fs = require("node:fs");
const path = require("node:path");

// Migrate the desktop preference once. A reloading renderer may have a stale local copy.
function createShareChoice(dataDir, changed = () => {}) {
  const file = path.join(dataDir, "ask-share.json");
  let value;
  try { value = JSON.parse(fs.readFileSync(file, "utf8")) === true; }
  catch (error) { if (error.code !== "ENOENT") value = false; }

  function set(next) {
    if (typeof next !== "boolean") throw Error("Invalid sharing choice.");
    try {
      fs.writeFileSync(file + ".tmp", JSON.stringify(next));
      fs.renameSync(file + ".tmp", file);
    } catch {
      value = false;
      changed(false);
      throw Error("Sharing disabled for this session. Could not save your choice.");
    }
    value = next;
    changed(value);
    return value;
  }

  return {
    enabled: () => value === true,
    initialize: legacy => value === undefined ? set(legacy) : value,
    set,
  };
}

function liveOrigin(status) {
  const hash = status?.frame?.characterHash;
  return status?.signal === "live" && Number.isInteger(hash) && hash > 0 && hash <= 0xffff ? hash : null;
}

function matchesOrigin(profile, status, hash, ownsLiveKey) {
  const source = profile?.source;
  return !!hash && liveOrigin(status) === hash && source?.kind === "wow-addon" && ownsLiveKey(source.id, hash);
}

module.exports = { createShareChoice, liveOrigin, matchesOrigin };
