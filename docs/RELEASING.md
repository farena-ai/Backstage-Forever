# Building and publishing releases

## 0.13.7 NPC/reference validation

The candidate combines connection timing fixes with local NPC lookup and bounded user-reported location context. The existing quest reference remains separately pinned; the new historical NPC bundle is checked offline and ships with its own attribution.

The unpublished 0.13.5 and 0.13.6 tags remain preserved. The candidate retains the restored read-only public preview of another stored character and selected-character ownership for current reports, sending and memory. Keep the original Company, Director and Preparation backend fixtures; their explicit other-character preview calls are valid compatibility checks.

Version 0.13.7 fixes disposable packaged-test teardown after the 0.13.6 functional packaged checks passed but TEMP executable removal failed with EBUSY. Packaged acceptance must await both application shutdown and the exact launched child process close, validate the owned resolved TEMP root, and complete bounded cleanup before printing PASS. A stubborn lock or shutdown failure must still fail the gate. No installed app path or unrelated process may be used for test cleanup.

If Playwright shutdown fails, final teardown still removes the disposable folder once the launched process has closed. If that process is still active, the recovery request checks the executable and profile paths inside the connected Electron process before asking it to exit. If recovery cannot verify or close the fixture, the folder is preserved for diagnosis. The original shutdown error still fails the test.

Run the existing gates plus:

```powershell
npm run check:forever-npc-locations
npm run test:npc-companion
```

The native NPC check uses fictional isolated saved profiles and fake external surfaces. It verifies original Cairne-in-Org lookup, explicit current-report preview/send, sharing/owner boundaries, ambiguity, unavailable/corrupt reference, zero local provider/key requests, compact rendering and caret preservation. It does not prove live game locations, real provider entitlement/audio, installation or public delivery. Both commands are required by Windows validation and tagged release workflows. **1.0 remains held.**


Public MIT application repository: farena-ai/Backstage-Forever. Backstage Coding, designed by Frank Arena. Version 1.0.0 (2026-11-16) is the first stable release: `releaseChannel` is `stable`, so the release is not marked pre-release and stable installs never move to a pre-release. Reference data retains separate CC BY 4.0 notices. Current Windows release installers carry a timestamped Frank Arena Authenticode signature; Ed25519 app-update signatures separately authenticate the update feed. See UPDATES.md for trust, key management and rotation.

## Local validation

Use Node.js 24 LTS and locked dependencies:

```powershell
npm ci
npm run check:addon-reference
npm run check:forever-vendors
npm run check:forever-insights
npm run check:forever-travel
npm run check:forever-acquisition
npm test
npm run test:ui
npm run test:integration
npm run test:living-backend
npm run test:living-setup
npm run test:company-backend
npm run test:company
npm run test:adventure-coach
npm run test:profession-coach
npm run test:setup
npm run test:autosave
npm run test:command-center
npm run test:knowledge
npm run dist
npm run test:packaged
```

The complete required gate list is maintained in `.github/workflows/ci.yml` and `.github/workflows/release.yml`; the commands above are a local entry point, not a replacement for those full gates. `npm test` already includes native Compass/Profession/Map tests, so a duplicate native-suite step is unnecessary.

The per-user x64 NSIS installer is written to dist. User records, provider credentials, CLI homes, signing private keys and scratch files must never be included. Include LICENSE, font notices and artwork provenance. Official Claude/Grok tools are not bundled or relicensed.

The bundled `data/forever` pack, source lock, CC BY license and change notice must be present in the ASAR. Packaged acceptance checks source/data byte hashes as well as actual automatic twelve-file addon installation and repair in a synthetic client. The tracked `BackstageForeverReference.lua` is an offline, safely escaped compilation of the validated bundled pack; `npm run check:addon-reference` must reproduce its exact LF bytes without writing. The installer does not generate Lua from runtime public downloads. Reference inputs stay out of the shipped app and source archive. If changing the original pack or compiler, separately reproduce the full pack from the six hash-locked inputs with the command in FOREVER-DATA.md. Ordinary unit tests remain offline and use tracked fixtures. Unit files run serially to avoid competing Lua VM CPU deadlines; the test deadlines and assertions remain unchanged.

### Bundled How-To library

Review the bundled **Help → How-To** instructions when a release adds a workflow or changes a control, sign-in method, platform limit, or troubleshooting step. Edit the topic and search phrases in `src/renderer/how-to-content.js` in the same change. Give every new player destination at least one topic with a working screen handoff. The ordinary unit suite checks destination coverage, and `npm run test:player-shell` exercises the native menu, search, keyboard controls and destination handoff.

### Offline What’s New catalog

Write player-facing copy once in `docs/releases/<version>.md`. After the title, set `<!-- whats-new: stable -->` (or `preview`) to match `package.json`. Immediately before each change bullet or reviewed limits paragraph, add `<!-- change: stable-change-id | improved | desktop,addon | none -->`. Categories are `new`, `improved`, `fixed` and `compatibility`; platforms are `desktop`, `windows`, `macos` and `addon`. Use `none` or one of the internal action IDs in `scripts/build-whats-new.cjs`, never a URL. Keep a correction or removal under a new ID. Treat the output as text, not HTML or Markdown; source paths are provenance only. Older notes retain their historical copy and do not have inferred platform or action tags. Superseded candidates stay in the source archive and do not appear in player ranges.

Run `npm run build:whats-new` and commit `data/whats-new-catalog.json` with the notes. `npm run check:whats-new` rejects missing current notes and stale bundle bytes. The existing `npm test` gate independently checks that the bundled catalog equals the projection of the reviewed sources. Catalog membership documents a historical version, not availability on an update feed.

## Signed publication

**Living Journal Windows release gate:** Sign the final Windows build with the owner's Azure Artifact Signing Public Trust profile. Verify the timestamped Authenticode signature and expected publisher on the final installer before generating its SHA-256 or signed updater manifest. For a local x64 NSIS candidate, set `BF_SIGN_DIR` to the existing local Azure signing directory and run `npm run dist:signed`; it writes to `dist/signed` and never publishes. This path requires signed app, uninstaller, and installer binaries, and stops on signing or timestamp verification failure. The existing update-feed signature is separate from Windows publisher signing. An unsigned or unverifiable installer does not pass this gate. Signing configuration and credentials stay outside the package and repository; the existing published v1.7.0 assets are not changed by this gate.

Keep the package, lockfile, addon TOC and capture versions aligned; set `releaseChannel` explicitly. Test and sign from a clean release-branch commit. Record the commit, tree, installer length and SHA-256, publisher, timestamp and packaged acceptance before opening the release PR. Require the hosted checks on that exact head and verify that the merged tree matches it before staging anything.

For signed acceptance, install 7-Zip in its default Windows location and run `npm run test:packaged -- "dist/signed/Backstage-Forever-<version>-Windows-x64-Setup.exe"`. This extracts the exact installer into a disposable folder and opens BF with a fresh test profile. It also verifies the packaged ZIP dependencies. The currently installed copy and its profile are left alone.

The production workflow uses the verified Windows installer staged in a draft for the exact release commit. Only after verifying the staged bytes should the publisher push the corresponding `vMAJOR.MINOR.PATCH` tag. Before signing the update manifest, the workflow verifies the installer signature and repeats packaged acceptance on the staged installer's payload. Do not manually publish or upload competing builds; verify the public downloads and updater after the workflow finishes. Keep private keys out of command lines, logs and source.

App checks run only while open. No watcher service, scheduled task, cron, chat automation or recurring polling job is created. Tag-triggered CI produces releases only when deliberately triggered.

## Acceptance evidence

Record actual results in VALIDATION.md. Fixtures do not certify live consent, entitlements, billing or game APIs. Clean-machine install/upgrade/uninstall, real self-update, accessibility, Windows publisher signing and in-client addon tests remain separate gates until performed. Never spend provider credits just for a badge. No beta/testing store track is used by this workflow.
