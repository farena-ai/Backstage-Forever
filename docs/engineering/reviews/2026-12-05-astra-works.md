# Backstage Forever 1.32.0 player-experience review

**The first-run blocker is the highest priority.** Setup can successfully prepare the addon, open Now, and leave a new player staring at “Working out your next move…” precisely when the app has instructions for what to do next.

I reviewed commit `2b33841f` read-only. I exercised the empty-character dashboard, location fallback, quest pins, radar cache, live-frame freshness, Mini Now XP, and release-history lookup with in-memory checks. The remaining findings follow the production code paths. I did not run a live WoW or macOS session. The worktree remained clean.

## Findings

### 1. Now discards the first-save instructions on a fresh install

**Player symptom.** After setup opens Now with no characters imported, the page stays on “Working out your next move…” The empty selector option has no explicit value, so its value is the literal text `No characters yet`. The main process correctly returns first-save guidance with `profileId: null`. Now compares those two values and discards the response. I reproduced the stuck message using the dashboard fixture with the production response shape.

**Fix.** Give the empty option `value=""` so Now treats it as an absent character and renders the first-save instructions. **Confidence: High.**  
**Evidence:** `src/renderer/app.js:315`, `src/renderer/app.js:1123`, `src/renderer/now.js:17`, `src/renderer/now.js:522`, `src/main.cjs:1133`, `src/core/automatic-recovery.cjs:35`.

### 2. Now tells a character with no location “You are here” in Orgrimmar

**Player symptom.** I passed an Alliance character with neither a live nor a saved position through the map and zone-briefing code. It returned **Orgrimmar**, with both player positions `null`. The map defaults to map 1454 for browsing, and Now presents that browse default under “You are here,” complete with local advice. A genuinely saved location also gets the present-tense heading without a last-saved label.

**Fix.** Carry the location source into the briefing, show “Last saved in” for a saved position, and withhold character-local advice when the position is unknown. **Confidence: High.**  
**Evidence:** `src/core/world-map.cjs:469`, `src/main.cjs:1377`, `src/core/zone-briefing.cjs:27`, `src/core/zone-briefing.cjs:60`, `src/renderer/now.js:315`.

### 3. “Manage in Guild” can open the previous character’s guild and sign-ups

**Player symptom.** Browse character A in Guild’s local picker, switch the header to character B, then use **Manage in Guild** from B’s Now rally. The button passes only the page name. Guild still requests A by ID, and the main process honors that ID. The page has its own character label, but the event and RSVP buttons act on A’s displayed membership while the application header says B.

**Fix.** Pass the rally owner into the Guild handoff and select that character before rendering actionable events. **Confidence: High.**  
**Evidence:** `src/renderer/now.js:124`, `src/renderer/guild.js:139`, `src/renderer/guild.js:153`, `src/core/guild-events-ipc.cjs:43`, `src/renderer/live-guild.js:777`.

### 4. Radar can combine one character’s position with another’s quest pins

**Player symptom.** Radar takes its arrow from the raw game frame, builds quest pins for the desktop-selected character, and caches those pins by map ID alone. Its tracked target also has no character owner. In a same-zone switch from A to B, an in-memory check still returned A’s hand-in pin and target. With an alt pinned in the desktop, the distance and direction can therefore describe a trip for the character actually in WoW using the alt’s destination.

**Fix.** Match the radar frame to the destination owner, invalidate character-specific pins when that owner or quest state changes, and retire the old owner’s target. **Confidence: High.**  
**Evidence:** `src/core/radar-window.cjs:15`, `src/core/radar-window.cjs:22`, `src/core/radar-window.cjs:60`, `src/core/world-map.cjs:475`, `src/renderer/radar.js:71`.

### 5. World Map can send a player back to an objective they already finished

**Player symptom.** A partially complete quest keeps its recorded objective-location pins even for objectives marked done. I checked the bundled quest **The People’s Militia** (`12`) with its first objective complete and its second outstanding. The map still produced a first-objective pin at **41.82, 41.89 in Westfall**. That pin is also eligible for “Near you.” The shaded-area code already skips the same completed objective, so the two map layers disagree.

**Fix.** Apply the saved per-objective completion check before creating each objective-location pin. **Confidence: High.**  
**Evidence:** `src/core/world-map.cjs:124`, `src/core/world-map.cjs:210`, `src/renderer/world-map.js:1155`, `src/renderer/world-map.js:1160`.

### 6. The Windows live reader can watch the wrong WoW window

**Player symptom.** With two visible `Wow.exe` clients open, setup can correctly recognize the configured Forever installation as running while the live reader samples the other client. Setup compares executable paths. The capture worker takes the first matching process with a window, and production starts it without a process ID. If that first client has no BF strip, the player can follow `/bf live on` instructions in the correct window indefinitely.

**Fix.** Bind capture to a window whose executable belongs to the configured Forever installation and surface a choice when multiple matching windows remain. **Confidence: High for the selection defect.**  
**Evidence:** `src/core/game-runtime.cjs:68`, `src/core/live-bridge.cjs:695`, `src/core/live-bridge.cjs:710`, `src/main.cjs:781`, `src/renderer/live-link.js:17`.

### 7. A frozen safe-mode strip can keep reporting “Live”

**Player symptom.** `/bf live safe` is the recovery offered for difficult capture conditions. The current addon emits a heartbeat in that mode, but the desktop’s frozen-heartbeat check covers only compact and hairline frames. With a recently recaptured picture whose heartbeat had been frozen for 60 seconds, the status check returned `live` for safe mode and `stale` for both other modes. Repeatedly reading the same frozen picture can keep an old position looking current.

**Fix.** Expire current safe-mode frames when their heartbeat stops advancing, while handling older strips that lack a heartbeat explicitly. **Confidence: High.**  
**Evidence:** `addon/BackstageForever/BackstageForeverLive.lua:526`, `addon/BackstageForever/BackstageForeverLive.lua:528`, `src/core/live-bridge.cjs:802`, `src/core/live-bridge.cjs:948`, `src/core/live-bridge.cjs:976`.

### 8. Game Connection can certify a folder it has just failed to open

**Player symptom.** Move or unmount a previously prepared installation. Refresh correctly sets `folder-unavailable`, and the setup journey offers reconnection. But the old `connected` and `addonCurrent` flags survive. Settings can still lead with “Connected · addon up to date,” and Connection checks can tick “Forever folder connected” and “All owned companion files match this app.” The player gets a green check and a reconnect instruction for the same folder.

**Fix.** Make the Settings heading and both checks honor `folder-unavailable`, showing the last known installation state only as historical information. **Confidence: High.**  
**Evidence:** `src/core/game-sync.cjs:509`, `src/core/game-sync.cjs:519`, `src/core/game-sync.cjs:806`, `src/renderer/living-setup.js:39`, `src/renderer/app.js:1287`.

### 9. macOS onboarding promises live tracking, and Radar confirms it

**Player symptom.** The first-run tour says setup turns on the live link and the app will follow the game. On macOS the reader always returns `unsupported`. Settings explains saved-only operation, but World Map still offers **Track on radar** and changes the button to “Tracking on radar” when the window opens. The radar then says “live link off,” sending the player looking for a switch that Settings correctly hides.

**Fix.** Use the platform capability in the tour and Map controls, explain the Mac save workflow, and offer the existing copy-waypoint action for a destination. **Confidence: High.**  
**Evidence:** `src/renderer/onboarding.js:11`, `src/core/live-bridge.cjs:963`, `src/renderer/live-link.js:21`, `src/renderer/world-map.js:1089`, `src/renderer/world-map.js:1655`, `src/renderer/radar.js:66`.

### 10. Mini Now can show the previous level’s XP bar under the new level

**Player symptom.** Mini Now falls back to saved XP whenever the live percentage is unavailable, without checking which level the save belongs to. A level-21 readout with no live XP and a level-20 save at 99% produced a **level-21 panel with a 99% bar**. It can carry the old rested bonus forward too. Full-size Now already checks the saved level and labels the XP source.

**Fix.** Apply Now’s same-level validation to Mini Now’s XP and rested values, label saved XP, and omit the bar when no valid reading exists. **Confidence: High.**  
**Evidence:** `src/core/leveling.cjs:205`, `src/core/mini-now-window.cjs:13`, `src/renderer/mini-now.js:38`, `src/renderer/now.js:246`.

### 11. The update banner gives an exact time for a `/reload` it never observed

**Player symptom.** If an older save predates an addon update by less than 15 minutes, Now can say “Your last `/reload` was at…” and tell the player the game is still running the old addon. That clock comes from the snapshot’s `observedAt`. It does not record a reload event. A player who logged out, updated, and launched the game again can be told to interrupt a session that already loaded the new files.

**Fix.** Label the timestamp as the last saved observation and reserve a definite reload instruction for direct evidence that an old addon is running. **Confidence: High.**  
**Evidence:** `addon/BackstageForever/BackstageForever.lua:1117`, `src/core/game-sync.cjs:905`, `src/renderer/now.js:296`, `src/renderer/now.js:303`.

### 12. The download page gives new players three different release stories

**Player symptom.** On the repository landing page, the Download link sits above a “What’s new” section led by **1.7**. Its Changelog link opens at **1.29.10**. The package is **1.32.0**. I checked the lookup used by the installed app’s **What’s New** screen: its first stable entry is correctly **Backstage Forever 1.32.0 — Automatic Now**, with all ten changes. The stale story is on the path a player sees before installing.

**Fix.** Point the README’s current-release summary and the changelog’s first entry to the shipped 1.32.0 notes. **Confidence: High.**  
**Evidence:** `README.md:8`, `README.md:14`, `CHANGELOG.md:3`, `package.json:4`, `src/core/field-dispatch-desktop.cjs:79`, `data/whats-new-catalog.json:9223`.

## Five fixes to do first

1. **Unstick Now on first launch (#1).** A player who successfully installs the addon should immediately see how to get their first character into the journal.
2. **Stop presenting the default map as the player’s location (#2).** An unknown position should never produce “You are here” or send a new Alliance character looking for services in Orgrimmar.
3. **Carry the character into Guild actions (#3).** Opening a rally from B’s plan should always open B’s event and RSVP.
4. **Keep Radar’s position, pins, and target on the same character (#4).** A precise arrow makes a wrong-character destination especially convincing.
5. **Bind the live reader to the configured game window (#6).** This removes a setup failure that repeated reloads and strip-mode changes in the correct game cannot fix.

