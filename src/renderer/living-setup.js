"use strict";
// Display-only companion states. Prepared files and saved data never prove a live load.
window.LivingSetup = (() => {
  const unavailable = status => status?.companionState === "unavailable" || status?.phase === "folder-unavailable";
  const prepared = status => Boolean(status?.connected && status?.addonCurrent && !unavailable(status));
  function signature(status) {
    const { runtime, ...rest } = status || {};
    return JSON.stringify({ ...rest, ...(runtime ? { runtime: { state: runtime.state, launchAvailable: runtime.launchAvailable } } : {}) });
  }
  function coverage(status, esc) {
    const value = status?.coverage;
    return value && (value.partial || value.omittedCharacterCount || value.omittedProfileCount)
      ? `<p class="coverage-note" role="status">${esc(value.message || "Some saved characters could not be imported. Your existing journals are safe.")}</p>` : "";
  }
  function selectionIssue(status) {
    if (status.setupIssue === "wrong-client") return "That folder is not a usable WoW Forever installation. Choose the Forever client folder (_forever_) or its parent, not Retail or another Classic client.";
    if (status.setupIssue === "install-failed") return "The selected folder could not be prepared. Check its permissions and choose it again. Existing journals are preserved.";
    return "";
  }
  function savedRecovery(status, esc) {
    const issue = selectionIssue(status);
    const steps = {
      "needs-reload": "No new save yet. Enable Backstage Forever in the game's AddOns menu, log in to a character, then log out normally. Come back here to see the saved progress.",
      "invalid-export": "Keep playing or log out normally to create a new save. The journal keeps any earlier valid progress.",
      stale: "For newer desktop progress, log out normally after playing. Until then the journal shows your last saved progress.",
      error: "Open Connection checks and tools and choose Refresh saved snapshot to retry reading the existing files.",
    };
    const step = issue || (status.connected && steps[status.phase]);
    return step ? `<p class="corner-note" data-setup-recovery role="status">${esc(step)}</p>` : "";
  }
  function activation(status, esc) {
    if (!prepared(status)) return "";
    const running = status.runtime?.state === "running";
    const received=status.loadedGatheringSchema===1;
    return `<div class="living-activation"><p class="corner-note">${received?"New-format game save received. This confirms the saved format, not live map or gathering capability.":"Companion files prepared. Waiting for a new-format game save; an older save does not confirm the new map modules loaded."}</p><h3>${running ? "Play on your terms." : "Ready for your next login."}</h3><p>${running ? "Your prepared addon loads on the next game launch. If Backstage Forever is already listed in AddOns, you can choose a UI reload when convenient." : "Open Forever and enable Backstage Forever in the character screen’s AddOns menu. Sign in through the game as usual."}</p>${status.companionState === "update-next-launch" ? `<p class="corner-note">${status.loadedCaptureVersion ? `The desktop last saved with a previous companion version (${esc(status.loadedCaptureVersion)}).` : "The desktop has no current-version save yet."} Your current Compass may already work; the desktop catches up on your next logout.</p>` : ""}${status.runtime?.launchAvailable && !running ? '<button class="primary" data-command="game-launch">Open Forever</button>' : !running ? '<p class="corner-note">Use your usual game launcher. Game status may be unavailable; your prepared companion is ready.</p>' : ""}${running ? '<details class="optional-reload" data-living-disclosure="optional-activation"><summary>Optional activation during this session</summary><p>If the addon is already listed, type <code tabindex="0" aria-label="Optional game UI reload command">/reload</code> in game when you choose. Otherwise, use your next game launch. This is only for addon installation or updates; ordinary quest, level and zone changes update the Compass themselves.</p></details>' : ""}</div>`;
  }
  function journey({ status, candidates, busy, brand, checks, esc }) {
    const issue = selectionIssue(status);
    const ready = prepared(status) && !issue;
    const reconnect = Boolean(issue) || unavailable(status);
    const choices = Array.isArray(candidates);
    const primary = ready ? `<button class="primary" data-command="setup-enter" ${busy ? "disabled" : ""}>${busy ? "Opening your adventure…" : "Enter my adventure"}</button>` : reconnect ? `<button class="primary" data-command="setup-folder" ${busy ? "disabled" : ""}>Choose game folder</button>` : choices
      ? candidates.length ? `<div class="setup-candidates" aria-label="Choose your Forever installation">${candidates.map((candidate, i) => `<button class="setup-candidate" data-setup-candidate="${i}" ${busy ? "disabled" : ""}><strong>${esc(candidate.label)}</strong><span>${esc(candidate.path)}</span><small>Prepare this installation →</small></button>`).join("")}</div><button class="subtle" data-command="setup-folder" ${busy ? "disabled" : ""}>Choose another folder</button>` : `<button class="primary" data-command="setup-folder" ${busy ? "disabled" : ""}>Choose game folder</button>`
      : `<button class="primary" data-command="setup-prepare" ${busy ? "disabled" : ""}>${busy ? "Preparing your companion…" : "Start my adventure"}</button>`;
    return `<main class="content setup-screen living-setup"><section class="setup-hero">${brand()}<div class="eyebrow">Your world. Your adventure.</div><h1>${ready ? "Your companion is prepared" : reconnect ? "Reconnect your Forever folder." : choices ? candidates.length ? "Choose your road into Forever." : "Where is your Forever installation?" : "A companion for the road ahead."}</h1><p>${ready ? "Live quest guidance runs inside WoW. Your desktop journal receives saved characters after logout, and works without an AI account." : issue ? esc(issue) : reconnect ? esc(status.message || "The game folder is unavailable. Choose its folder again; your saved characters and private journals are preserved.") : choices ? candidates.length ? "More than one Forever installation was found. Choose the one you play." : "No Forever installation was found. Choose its folder if it is installed elsewhere, or continue without connecting." : "Prepare your in-game Compass in one step. Follow the adventure inside WoW, and keep your saved characters and private journal here."}</p><div class="setup-actions">${primary}${busy && !ready ? '<button class="subtle" data-command="setup-cancel">Cancel setup</button>' : ""}</div><p class="corner-note">No account or AI subscription required. Every game action stays yours.</p></section><section class="setup-panel"><div class="living-promises"><div><span class="eyebrow">01 · PREPARE</span><h3>Your companion, ready.</h3><p>We find your game and install or repair the companion files.</p></div><div><span class="eyebrow">02 · PLAY</span><h3>A Compass in the world.</h3><p>Quest guidance updates as you play, even with this desktop app closed.</p></div><div><span class="eyebrow">03 · REMEMBER</span><h3>A journal at home.</h3><p>Your saved characters arrive after logout. Private notes stay here.</p></div></div>${ready ? activation(status, esc) : ""}${coverage(status, esc)}<details class="setup-diagnostics" data-living-disclosure="setup-checks"><summary>Connection checks</summary>${checks()}</details><div class="setup-footer"><button type="button" class="subtle" data-command="open-setup-how-to">How-To</button><button class="subtle" data-command="setup-company" ${busy ? "disabled" : ""}>Plan without a character</button><button class="subtle" data-command="setup-manual">Use a manual character</button><button class="subtle" data-command="setup-defer">Continue later</button></div></section></main>`;
  }
  function empty(status, esc) {
    const ready = prepared(status);
    return `<div class="prepared-adventure bf-grid"><section class="bf-card lead"><h2>Your adventure starts in the world.</h2><div class="bf-row first"><img src="art/steps/quest.png" alt="" width="52" height="52"><div><h3>${ready ? "Play, then log out to save" : "Connect the game first"}</h3><p>${ready ? "Enable the addon in WoW, play a character, then log out normally to save. The desktop can import the save without the live link." : "Settings → Game connection finds your WoW Forever folder and installs the addon in one click."}</p>${ready ? activation(status, esc) : ""}<div class="bf-actions">${ready ? '<button data-nav="quest-guide">Browse Quests</button>' : '<button class="primary" data-command="setup-open">Set up my companion</button>'}<button class="subtle" data-nav="characters">Add a character by hand</button></div></div></div></section><section class="bf-card"><h2>While you wait</h2><p>Once the addon is enabled in WoW, the in-game Compass (<code>/bf</code>) works with this app closed. <code>/bf next</code> points to your next quest and <code>/bf train</code> to your class trainer.</p>${coverage(status, esc)}<div class="bf-actions"><button class="subtle" data-nav="commands">All commands</button><button class="subtle" data-nav="game">Review Game connection</button></div></section></div>`;
  }
  return { prepared, unavailable, signature, coverage, activation, savedRecovery, journey, empty };
})();
