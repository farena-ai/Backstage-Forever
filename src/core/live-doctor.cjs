"use strict";
// Backstage Forever 2.0: 1-click Live Link & Companion Diagnostic Doctor.
// Pure, read-only health checks with plain-English actionable fixes.
function diagnoseLiveLink({ liveStatus = null, gameConnected = false, gamePhase, addonCurrent,
  profile = null, matchesLive, provider = null, providerReady, platform = process.platform } = {}) {
  const checks = [];
  if (gamePhase === "folder-unavailable") {
    checks.push({ id: "game-folder", status: "fix", title: "Game folder unavailable", detail: "Reconnect your drive or choose the current Forever folder.", action: "setup" });
  } else if (gameConnected && addonCurrent === false) {
    checks.push({ id: "game-folder", status: "fix", title: "Addon needs attention", detail: "Check the addon installation and repair missing files.", action: "setup" });
  } else checks.push(gameConnected
    ? { id: "game-folder", status: "ok", title: "WoW Forever connected", detail: "Game folder and addon files are linked." }
    : { id: "game-folder", status: "fix", title: "Game folder not connected", detail: "Open Setup and choose your World of Warcraft: Forever (_forever_) folder.", action: "setup" });

  if (profile && matchesLive === false) {
    checks.push({ id: "character", status: "warn", title: "Live character unconfirmed", detail: "Check the selected character. For a new character, type /reload in WoW once to save it.", action: "characters" });
  } else if (profile) {
    checks.push({ id: "character", status: "ok", title: `Active character: ${profile.name || "Linked"}`, detail: `Level ${profile.level || "?"} ${profile.className || ""} (${profile.realm || "realm"}).` });
  } else {
    checks.push({ id: "character", status: "warn", title: "No saved character yet", detail: "Log into WoW Forever and type /reload once so the addon saves your character.", action: "setup" });
  }

  if (platform !== "win32") {
    checks.push({ id: "live-link", status: "warn", title: "Saved-character mode", detail: "Live screen link is currently Windows-only; saved snapshots and all offline references work normally." });
  } else if (!liveStatus || !liveStatus.enabled) {
    checks.push({ id: "live-link", status: "warn", title: "Live link is turned off", detail: "Switch on Live Link in Settings or type /bf live on in WoW Forever.", action: "settings" });
  } else if (liveStatus.signal === "minimized") {
    checks.push({ id: "live-link", status: "warn", title: "WoW is minimized", detail: "Restore the game window to resume live updates." });
  } else if (liveStatus.signal === "old-addon") {
    checks.push({ id: "live-link", status: "fix", title: "Reload your addon", detail: "Type /reload in WoW to load the updated addon." });
  } else if (liveStatus.signal === "live") {
    checks.push({ id: "live-link", status: "ok", title: "Live link connected", detail: `Reading ${liveStatus.strip?.mode || "hairline"} strip live from WoW Forever.` });
  } else if (liveStatus.signal === "hairline-unreadable" || liveStatus.signal === "compact-unreadable") {
    checks.push({ id: "live-link", status: "fix", title: "Strip unreadable (HDR / color filter)", detail: "Type /bf live safe in WoW Forever to switch to the high-contrast safe strip, or disable Windows Auto-HDR / Night Light." });
  } else {
    checks.push({ id: "live-link", status: "warn", title: `Live link waiting (${liveStatus.signal || "nogame"})`, detail: "Make sure WoW Forever is open (not minimized) in Windowed or Borderless Fullscreen mode and type /bf live on." });
  }

  if (provider?.model && providerReady === false) {
    checks.push({ id: "ai", status: "fix", title: "Finish AI setup", detail: "Check the model installation or sign-in for your selected provider. Offline lookups still work.", action: "assistant" });
  } else if (provider?.model) {
    checks.push({ id: "ai", status: "ok", title: `AI configured (${provider.id})`, detail: `Selected model: ${provider.model}. This check sends no questions.` });
  } else {
    checks.push({ id: "ai", status: "warn", title: "Offline answers only (no AI model)", detail: "Turn on the Free Local AI in one click on the Companion page, or pick a cloud model in Connections.", action: "assistant" });
  }

  const ok = checks.every((c) => c.status === "ok");
  return { ok, checkedAt: Date.now(), checks };
}
module.exports = { diagnoseLiveLink };
