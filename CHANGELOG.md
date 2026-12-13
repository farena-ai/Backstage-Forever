# Changelog

## 2.7.1 - Zone banner fix

- Moved the arrival painting above native location text, separated first-visit briefings and fixed repeat arrivals. See [2.7.1](docs/releases/2.7.1.md).

## 2.7.0 - Living Guide

- Added shared live guidance, walking corridors, private in-game reminders, volunteer bounties, illustrated quest chapters and compact navigation. See [2.7.0](docs/releases/2.7.0.md).

## 2.6.0 - Social Intelligence

- Added shared routes, mentor meetups, zone watching, material tracking and private team-up recaps. See [2.6.0](docs/releases/2.6.0.md).

## 2.5.0 - Character Intelligence

- Added personal stop preparation, loadout comparisons, crafting order, reputation priorities and live pace forecasts. See [2.5.0](docs/releases/2.5.0.md).

## 2.4.2 - Every Minute Counts

- Fixed interrupted play learning and expedition defaults. Clarified NPC evidence, offline help and privacy. See [2.4.2](docs/releases/2.4.2.md).

## 2.4.1 - Faction Journals

- Added faction scenery, illustrated navigation, live and saved zone labels, compact layout fixes and addon frame details. See [2.4.1](docs/releases/2.4.1.md).

## 2.4.0 - Personal Companion

- Added optional local play patterns, commentary controls and answer cards. Character sharing requires fresh consent. See [2.4.0](docs/releases/2.4.0.md).

## 2.3.0 - Living World

- Added adaptive map highlights, painted destination previews, directional trails and local visit comparisons. See [2.3.0](docs/releases/2.3.0.md).

## 2.2.0 - Adventure Intelligence

- Added live trip previews, nearby errands, recovery guidance and return points. See [2.2.0](docs/releases/2.2.0.md).

## 2.1.0 - The Living Companion

- Added an illustrated Now scene, activity-aware hand-in reminders, interruption recovery, optional help and shared map priorities. See [2.1.0](docs/releases/2.1.0.md).

## 2.0.1 - Companion reliability

- Fixed roster export consistency, Command Dock actions, health loss reporting, streamed answers and sharing across the overlay and desktop. Added a usable Live Link Doctor. See [2.0.1](docs/releases/2.0.1.md).

## 2.0.0 - Visual Command Dock, Proactive AI Co-Pilot, Explorer/Veteran Modes, and Death Recap

- **Faction-themed visual skin & Command Dock (`/bf dock`).** Replaces memorizing 35+ slash commands with a painted Alliance/Horde-accented visual launcher for Compass, Route, Atlas, Talents, Bags, Trainers, Lockouts, Death Recap, Mode, and Settings.
- **Proactive Ask Overlay 2.0.** Dynamic Smart Action Chips adapt to what you are doing live (questing, targeting an NPC, or inside an instance), AI answers containing `/bf way` or `/bf guide` automatically show one-click **Copy Waypoint** buttons, and an **Explorer / Veteran** pill adjusts AI verbosity right inside the overlay.
- **Post-mortem Death Recap (`/bf recap`) & Zone Entry Briefings (`/bf brief`).** Shows the last 6 incoming lethal hits when you die and a clean painted zone briefing toast when entering a new zone in Explorer mode.
- **1-click Live Link Diagnostic Doctor.** Inspects your WoW Forever connection, saved character freshness, live-link strip health, and AI readiness with actionable fixes.

## 1.40.0 - Live companion streaming, instant hotkey, and addon performance

- **Live-streaming companion replies.** Answers in the in-game overlay now stream token by token as the AI writes instead of waiting for the full reply.
- **Instant overlay hotkey and live status ribbon.** Press `Alt+Shift+A` at any time to open or hide the companion overlay over WoW Forever, with a live zone/coordinates/target bar and a one-click Context toggle built right into the overlay.
- **Faster built-in local AI.** The built-in local AI uses a tighter Forever system prompt for faster responses while keeping every grounding and fair-play rule intact.
- **Smoother in-game performance.** The addon caches serialized JSON for inactive alts and debounces movement-stop captures, while the Windows live-link reader reuses its screen-capture bitmap buffer instead of allocating per tick.

## 1.32.2 - Windows startup recovery

- Restores Windows startup by including the missing ZIP dependency. If 1.32.1 will not open, run the 1.32.2 Windows installer over your existing installation to keep your local journal and settings.
- The production release checks the exact staged installer before offering it to players.

## 1.32.1 - One true next step (withdrawn)

- A fresh install shows the first-save instructions instead of spinning on “Working out your next move…”.
- An unknown position is not shown as Orgrimmar, and a last save says “Last saved here”.
- Setup and repair do not turn a chosen-off live link back on. The welcome tour names **Start my adventure**.
- A finished quest objective does not keep a map pin. A frozen safe-mode strip is not called Live. Mini Now does not draw the previous level’s XP.
- A moved game folder is not still marked connected. **Manage in Guild** opens that character’s guild page.
- Presets change what you see, not what you share. Faster looting and auto-dismount stay off in every preset and say what they do.
- The route scroll hides in combat, while dead, and while AFK, and does not rank stops from the middle of the map when your position is unknown.
- If two game windows are open, the live reader follows the Forever folder you configured and does not read the other one.
- An unknown map says the position is unknown instead of selecting a blank zone. Section descriptions no longer sit above the page. The next step keeps the gold button.

## 1.29.10 - Follow WoW and clearer updates

- Now, World Map and Companion follow your recognized live character together. Pin an alt from the character picker and resume following from the header.
- A visible update card shows the verified version, release highlights, and your update options. See the [release notes](docs/releases/1.29.10.md).

## 1.29.9 - Reliable guild linking

- Guild links survive a WoW reload and work when Forever supplies the realm through the character's name. Guild setup explains how to recover a waiting link and choose a Discord text channel. See the [release notes](docs/releases/1.29.9.md).

## 1.29.8 - Shared next quest guidance

- Now, World Map, and Companion use the same recommendation for your selected character, including the destination and hand-in NPC when recorded. See the [release notes](docs/releases/1.29.8.md).

## 1.29.7 - Clearer buttons in What’s New

- Light buttons in What’s New use crisp labels and softer edge shadows, including on hover. See the [release notes](docs/releases/1.29.7.md).

## 1.29.6 - Live Companion answers and wider Forever coverage

- Companion uses the matching live character for nearby NPCs, walking origins, and quest progress. This update also adds six walking routes and source-backed lore, and refreshes quest and NPC observations. See the [release notes](docs/releases/1.29.6.md).

## 1.29.5 - More reliable Companion answers

- Companion respects walking requests, covers the northern Mulgore road to Stonetalon, and keeps sourced factual answers local even when an AI model is connected. See the [release notes](docs/releases/1.29.5.md).

## 1.29.4 - Nearby quest loops and clearer next steps

- Now explains your highest-priority action, World Map plans nearby quest loops and shows destination evidence, and Mini Now stays focused on the current step. Missing locations can be reported through Desk. See the [release notes](docs/releases/1.29.4.md).

## 1.29.3 - Live Companion quest log

- Companion shows the active character's live quest log when BF has received it and marks the saved fallback. Painted zone rows keep their artwork on hover and keyboard focus. See the [release notes](docs/releases/1.29.3.md).

## 1.29.2 - See where your character data comes from

- See live or saved status by the active character and on Companion answers. Use **Fix connection** to refresh an older save and get the next step if BF still needs help. See the [release notes](docs/releases/1.29.2.md).

## 1.29.1 - Short-session check-ins

- Anonymous statistics check in about a minute after the desktop app opens, once per UTC day when enabled. Privacy & sharing explains the timing. See the [release notes](docs/releases/1.29.1.md).

## 1.29.0 - Backstage Live

- Live guild and party tools: a Guild & Party panel that updates in seconds, guild events shared across the whole guild, a group planner, a realm party board, instant replies to your reports, and everything ready for a guild's Discord. See the [release notes](docs/releases/1.29.0.md).

## 1.28.0 - Guild events, fresher map

- Guild events with sign-ups, a guild page, a lockout calendar, and shared map data that says when each spot was last seen and which spots are yours. See the [release notes](docs/releases/1.28.0.md).

## 1.27.0 - Search everything

- A search box over everything the app knows, live community map layers, a one-window bag view, chat tools and settings profiles. See the [release notes](docs/releases/1.27.0.md).

## 1.26.0 - Report a problem, hear back

- Report a problem from the app and get replies in a My reports inbox, clear privacy switches, quests held back until their prerequisite is done, a hunter pet book, boats and zeppelins in /bf fly, spell text that follows game hotfixes, and a lighter addon. See the [release notes](docs/releases/1.26.0.md).

## 1.25.0 - Your route, more data

- Five route choices, a route editor with a share code, challenge runs, vendor prices and limited stock, flight point names, boats and zeppelins in the travel planner, leveling routes to 60, and corrected reputation amounts. See the [release notes](docs/releases/1.25.0.md).

## 1.24.0 - Recipes, languages and polish

- A recipe book and skill path for every profession, French and Spanish, your current talents in the planner, coin per hour per session, in-game answers, chain steps in tooltips, raid notes, a Linux build, and a polish pass over every new screen. See the [release notes](docs/releases/1.24.0.md).

## 1.23.0 - Gear, groups and stories

- Editable stat weights, a gear plan per slot, a reputation planner, keys and attunements, share pictures, the story so far, a timeline with your screenshots, leveling races, a stream overlay, coach's notes, a quest list by distance, a dungeon run panel, a wish banner, a group finder board, readiness checks, a mentor link, guild sharing and an auction shopping list. See the [release notes](docs/releases/1.23.0.md).

## 1.22.0 - Planner season

- A talent planner, a travel planner, trainer costs, gathering loops, a rare and treasure finder, price history, craft profit, a cooldown calendar, run history, and a set of small in-game helpers (rested, weapon skills, flight times, durability, class kits, ready check, group quests, player notes, mail expiry). See the [release notes](docs/releases/1.22.0.md).

## 1.21.0 - Upgrades in the in-game atlas

- The in-game Instance Atlas marks dungeon drops that are an upgrade for your character in green and counts them per dungeon. See the [release notes](docs/releases/1.21.0.md).

## 1.20.1 - Real icons for hotfix loot

- Items the game delivers as hotfixes now show their real icon, quality, stats and upgrade verdict, read from the game's own hotfix cache on your computer. See the [release notes](docs/releases/1.20.1.md).

## 1.20.0 - Your wish list in the game

- Items you star on the desktop are marked in the in-game Instance Atlas after your next /reload. Fixes fuzzy text on light buttons and unnamed, icon-less dungeon loot. See the [release notes](docs/releases/1.20.0.md).

## 1.19.0 - Quest helper and Instance Atlas

- In game: quest pins on the minimap, where items drop and who sells them on tooltips, `/bf available`, `/bf chain`, and the Instance Atlas (`/bf atlas`) with every dungeon and raid. See the [release notes](docs/releases/1.19.0.md).

## 1.18.1 - Fresh data

- The bundled quest, NPC, vendor, trainer, creature and loot data moves to a newer snapshot covering seven game builds, and the guided routes now reach level 55 or 56 for every race. See the [release notes](docs/releases/1.18.1.md).

## 1.18.0 - A front door in game

- One painted settings window for every in-game helper (`/bf options`, or right-click the owl), a painted welcome card, four key bindings, `/way`, `/bf perf`, and boss tips installed by the desktop app. See the [release notes](docs/releases/1.18.0.md).

## 1.17.1 - Today's game build

- Quest lookups, the Compass quest reference and the in-game helpers work on every build of the patch they were checked on, instead of one exact build. See the [release notes](docs/releases/1.17.1.md).

## 1.17.0 - In-Game Helpers

- Add scoped native quest, gathering, reward and spell-rank helpers, per-character controls, and a manual desktop handoff. See the [release notes](docs/releases/1.17.0.md).

## 1.16.0 - Desktop Field Journal

- Add desktop preparation, local officer review, and saved-evidence improvements. See the [release notes](docs/releases/1.16.0.md).

## 1.15.1 — Local Data Reset

- Delete all local data now removes private staging files left by interrupted writes, and stops before changing the saved journal or credentials if an owned stage is blocked. Unrelated files and exports are left alone.

## 1.15.0 — Guild Run Pack

- Add local Guild Run Packs in Plans > Party: preview, save, export and review manually shared run plans.
- See the [release notes](docs/releases/1.15.0.md) for scope.


## 1.14.0 — Deadmines Fieldbook

- Add the desktop Dungeon Fieldbook for The Deadmines, with before-run preparation, Classic reference cues, and saved Journal defeats.
- See the [release notes](docs/releases/1.14.0.md) for scope.

## 1.13.0 — Academy

- Add four offline, fictional drills in Adventure → Practice Lab.
- Add a bounded Frost Mage teaching pilot in Characters → Talents, gated on the supported build, level range and player-confirmed spell ranks.
- See the [release notes](docs/releases/1.13.0.md) for scope.

## 1.12.1 — Forever dungeon and raid questions

- Keep recognized instance fact questions local and decline unsupported current facts rather than falling back to another edition.
- Keep an explicit travel origin separate from the destination and label historical encounters with their Forever build and collection window.
- See the [release notes](docs/releases/1.12.1.md) for scope.

## 1.12.0 — Field Dispatch

- Catch up on missed releases with an illustrated recap and search offline history from Settings → Updates → What’s New.
- Keep recognized offline dungeon and raid preparation scoped to supported Forever evidence; Atlas remains a separate reference.
- See the [release notes](docs/releases/1.12.0.md) for scope.

## 1.11.0 — Dungeon preparation, savings goals, and quest-chain progress

- Companion can answer supported dungeon preparation questions offline using matching saved character evidence.
- Review a priced Workshop estimate before setting or replacing a Ledger savings goal; a stale review cannot overwrite the current goal.
- Unfinished quest-chain badges list saved completed and remaining reviewed steps without granting the badge early.
- See the [release notes](docs/releases/1.11.0.md) for scope and qualification limits.

## 1.10.0 — All-in-One, 2026-11-18

- Now and Adventure Compass narrow the next step; desktop presets, addon setup recovery, and Guided Route resume/skip make it easier to get back on track.
- Professions separates carried needs from last-seen storage; Ledger shows saved turn-in materials. Instance Atlas links loot to the exact saved gear comparison, and Journey shows retained personal dungeon defeats.
- Companion answers supported saved recipe-material questions offline without forwarding the exchange. Added reviewed Classic Zul’Gurub references.
- See the [release notes](docs/releases/1.10.0.md) for scope and qualification limits.

## 1.9.0 — Badges and Classic raid tips, 2026-11-18

- Added desktop badges for distinct confirmed dungeon boss wins, three reviewed quest chains, and Revered and Exalted standings with Stormwind, Orgrimmar, and Timbermaw Hold.
- Completed reviewed Classic boss tips for Molten Core and Blackwing Lair in the Instance Atlas and addon.
- Preserved journal rollback compatibility with v1.8.0 and ordered reputation scans captured in the same second.
- See the [release notes](docs/releases/1.9.0.md) for qualification and rollback caveats.

## 1.7.0 — The painted field journal, 2026-11-18

- Repainted the welcome and desktop banners, and added individual Ledger illustrations for bags and bank, gold and prices, reputation, and cooldowns.
- Refreshed Ragefire Chasm, selected in-game notifications, and matching desktop and in-game vistas for Durotar, the Barrens, and Elwynn Forest.
- See the [release notes](docs/releases/1.7.0.md) for the full visual changes.

## 1.6.0 — Show it off, stock up, 2026-11-17

- Characters → Badges: Save a picture. A painted picture of a character's earned badges, saved where you choose, to share.
- Adventure → Professions: the shopping list now says where you already have each material (your bank and mail, and every other character's bags, bank and mail, as last seen) and how many are still to get.

## 1.5.0 — Graphics, part 2, 2026-11-17

- World Map: the line to a target you dialed in now flows toward it and the target pulses; your trail is footprints turned the way you walked. Still pictures when your system asks for less motion.
- Instance Atlas: every dungeon and raid shows a painted silhouette of its final boss (original art, made locally), and boss loot sits on velvet trays.
- Big moments: your own mount, level 40 and 60, Artisan, Exalted, 1000 gold, 500 quests and World explorer get a big centred banner; finishing a zone (90% of its quests) is celebrated once, with a click to Adventure → Zones.
- Ledger: class crests beside each character's gold.
- In game: the Adventure Compass shows the badge you're closest to when there's nothing to prepare, and a little after login the chat reminds you about your other characters (rested XP full, a profession cooldown ready, mail about to expire).
- ROADMAP: phase 1.5 done; J25 (backup) was already in the app; new ideas J26-J31.

## 1.4.0 — Your evenings, planned, 2026-11-17

- Companion: "how do I get Bear Form", "when do I get my Voidwalker", "tips for VanCleef", "fastest way to Honored with Orgrimmar" are answered right away from the class unlocks, boss tips and reputation quests, without an AI service. Nine new benchmark questions cover them; the existing benchmarks score the same as before.
- Plan my evening: tell the Companion how long you have ("I have 90 minutes") and it lays out bags, the next step, a dungeon if there's time, and how many quests of your zone fit, with rough minutes and the levels to expect at your pace.
- This week: Now shows a one-line summary (levels, badges, time played, gold) and Characters → Journey a This week card with your fastest level and every character's progress.
- Reminders on Now: a character whose rested XP is full, a ready profession cooldown, mail about to expire, a gold goal reached.
- Guided route: each quest you accept teaches the app where its giver stands (the addon notes the quest giver and your spot when you accept). Routes stop where the bundled data stops (level 42 today) and now grow past it as your characters play there.
- Fix (addon): a quest giver's id is read correctly from its GUID.

## 1.3.0 — Deeper guidance, 2026-11-17

- Characters → Talents: Class quests and key unlocks for your class (Bear Form, your pet, totems, demons, stances, Redemption, poisons, teleports and more), with past ones dimmed and the next ones highlighted. Shown even before your talent trees are read.
- Now → Your training: what the next training visits cost and whether the gold you carry covers the next one ("you're short by 45s"), from the prices your class trainer showed when you opened its window. Before that, Now says how to get the prices.
- Ledger → Gold & prices: a riding-and-mount goal from prices your characters saw at the riding trainer and a mount vendor, saved with one click.
- Ledger → Reputation: Fastest ways up. For each faction, the quests your character hasn't done that give the most reputation, with where they start and what the next standing brings (Honored: 10% off at that city's vendors; Exalted: its mounts for any race of your side).
- Boss tips: a short plain tip for the bosses of the leveling dungeons (and Onyxia and Ragnaros) on the Instance Atlas, and in game the first time you target one; `/bf boss` repeats it, `/bf boss off` stops the pop-ups. Text only, no timers.
- The addon remembers what your class trainer, the riding trainer and mount vendors charge when you open their windows yourself.

## 1.2.0 — Badges in game, and what was half-built, 2026-11-17

- In game: `/bf badges` says how many badges this character has earned and the three closest to earning; `/bf badges all` lists them by group. A newly earned badge gets a small banner in game. Same 30 badges and rules as the app.
- World Map (M): a Gathering spots layer in the BF Guide shows herbs, ore and chests you gathered before, greyed when the node needs more skill than you have; `/bf nodes` leaves those out and says how many. Classic skill levels for every common node.
- Item tooltips: what you saw the item sell for at auction and what a vendor pays, in green with "Worth more at the Auction House" when auction clearly pays more after its 5% cut; and which quest in your log needs the item ("Needed for Rites of the Earthmother: 3/8"). `/bf prices tips` hides the price line.
- `/bf sell`: what in your bags is worth more at auction than at a vendor, and what a vendor should get. It never sells or posts anything.
- A Gear sets button beside the character window lists your saved sets; one click wears one from your bags. Disabled in combat.
- Quest icons over enemies: a small ! above the nameplate of any enemy a quest in your log still needs. `/bf plates off` hides them. Icons are kept in the addon's own table; nothing is written onto the game's frames.
- Fix: reputation badges read saved reputations correctly, so Honored, Revered and Exalted unlock from real saves.
- Help → Commands and `/bf help` list the new commands and features.

## 1.1.0 — Badges you can look back on, 2026-11-17

- New page: Characters → Badges. Every badge a character has earned, with the date, grouped and filterable (all, earned, still to earn); the latest five; the three closest to earning with progress; a chip per character to switch; who else on your account holds each badge; and account badges earned by all your characters together. The new-badge banner now says "See all your badges" and opens the page on that badge.
- 14 new badges, painted locally: professions (skill 75, 150, 225, 300 in any profession), gold carried (10, 100, 1000), reputation (Honored, Revered, Exalted with any faction), and account badges (2, 5 and 10 characters; a Horde and an Alliance character).
- ROADMAP: Tier J, the plan after 1.0 (owner direction, 2026-11-17).

## 1.0.2 — Checksums that check on a Mac, 2026-11-16

- Release: `SHA256SUMS.txt` uses LF line endings. The Windows release job wrote CRLF, so `shasum -a 256 -c SHA256SUMS.txt` on a Mac (or `sha256sum -c` on Linux) rejected every line but the Mac ones, although the files were fine. Found checking the 1.0.1 download on a real Mac.
- Verified on that Mac: the 1.0.1 Apple silicon download matches its checksum, is signed, opens and shows 1.0.1; in game, the addon saves your character, quests, stats and ledger there.

## 1.0.1 — Found on a real Mac, 2026-11-16

- Tested the 1.0 Mac build on a real Mac (Apple silicon, macOS 27) with WoW Forever installed: it found the game, installed the addon and read the map art from the Mac install by itself.
- Mac: the Updates page now says what a Mac does. The app checks the same signed release feed and tells you when a new version is out (side menu and Settings → Updates, with Download for Mac); it never downloads or installs anything itself. It used to show the Windows auto-install switches and a Restart and update button.
- Mac: the first-run checklist on Now no longer asks for the live link, which Macs don't have yet, so it finishes once your character appears. "This session" says what comes from your saves.
- Mac: README and Getting started give the macOS 15+ way to open an app that isn't notarized (System Settings → Privacy & Security → Open Anyway).
- Companion: with no character shared, a race or city in the question picks the side ("the dwarf hunter trainer" is Alliance) and "nearest" is measured from the place you name; the other side's starting zones count as hostile. "The Undercity zeppelin to Orgrimmar" now leaves from Tirisfal, and drops "near Goldshire" list Eastern Kingdoms creatures (with their zone) before Kalimdor ones.
- Now: with no class trainer in your zone, "Train new skills" sends you to the capital next door (Durotar → Orgrimmar), then your own continent. A level 4 Troll mage in Durotar was sent to Tirisfal Glades. The companion's "nearest" uses the same order.
- Wording: Ledger, Sheet and Journey no longer name old addon versions; the Windows certificate note no longer says "preview".

## 1.0.0 — Backstage Forever 1.0, 2026-11-16

- The first stable release. `releaseChannel` is `stable`: the GitHub release is not marked pre-release, and stable installs only ever update to stable releases. Every 0.x install updates to 1.0.
- Accepted after a hands-on session in the real game (`docs/ACCEPTANCE-1.0.md`). The 1.0 dry run had already passed every release gate.
- The side menu shows just the version; "Desktop preview" was for 0.x.
- Known limits, listed rather than required: party sync with a second player, the Mac app on a real Mac, and German messages in a German game client.

## 0.59.0 — The companion understands more, and the addon heads for the addon sites, 2026-11-16

- Companion: a held-out benchmark of 60 questions written without seeing the code (slang, abbreviations, run-on sentences, roleplay) went from 56.7% covered to 100% (90% correct with no model); the original set stays at 97.9%. New: slang ("zep", "xroads", "uc", "lvl", "hang out"), names found from one distinctive word, trips with a stated start, walking distance inside a zone, the other faction's transports, weapon masters by weapon, quests found by the items you carry, where quest targets were seen, the right quest among same-named ones, recipe skill ranks and gathering spots. Claude subscription answers get the verified facts too. A test keeps both sets from going backwards.
- Addon sites: every release carries `BackstageForever-Addon-<version>.zip`. A new `addon-sites` workflow builds the addon with the BigWigs packager for the WoW Forever flavor on every pull request, and uploads it to CurseForge, Wago and WoWInterface from release tags once their project IDs and tokens are set (`docs/DISTRIBUTION.md`).
- 1.0: the acceptance record is in `docs/ACCEPTANCE-1.0.md`. Page previews show the real version.

## 0.58.0 — A companion that understands, and your character's own portrait, 2026-11-16

- Companion: a new understanding layer (`src/core/companion-intents.cjs`) works out what a player means in everyday words (possessives, partial names, jobs like "the gryphon guy", roleplay greetings) and answers from WoW Forever's own data. It covers people, trainers (filtered to your faction, neutral towns for both), vendors, drops, boss loot and quest items, quests and turn-ins, dungeons, and zeppelins, boats and the tram. With a model, the verified facts go into its context first, so it answers in voice from those facts. NPC answers name the town and zone instead of a map number.
- Companion benchmark: 100 real player questions checked against the bundled data (`tests/fixtures/companion-bench`, `node scripts/companion-bench.cjs`). 0.57: 15% covered, 5% correct with no model, 19% understood. 0.58: 96.9%, 93.8%, 99%. A test keeps it from going backwards.
- Companion voice: a seasoned fellow adventurer who answers in character when you write in character and uses your character's name and pronouns. New refusals: gold duping, speed or teleport hacks, AFK farm bots, getting into someone else's account.
- Portraits: the addon records your character's sex, and every character picture (Characters, Adventure, Now, Company, All characters) uses an original portrait matched on race, sex and class. 112 portraits, including High Order and Windshaper Skyborne, made locally with ComfyUI. The Characters page shows it as a framed medallion.
- Dungeons: an original painting for each of the 27 dungeons and raids heads its card.
- Credits: designed by Frank Arena and Jason Babiuch, with a link to backstagecoding.com in the side menu and About.

## 0.57.3 — One /reload after an update, 2026-11-16

- Fix: after an update, the "Type /reload in WoW" banner on Now needed two reloads. On a /reload WoW writes the save from the addon that was running, the old one, so the first save after an update still names the old version. The app now also records when WoW wrote the save file (`savedAt`): a save written after the update landed means the game has reloaded, so the new addon runs and the banner goes after one /reload.

## 0.57.2 — Professions give advice, 2026-11-16

- Fix: with 0.57.1 your recipes reached the app, but Professions still had no advice. Remembered recipes kept the date they were first read, the profession ranks were re-read on every save, and the coach only trusts recipes read after the ranks. The addon now dates remembered recipes with the current ranks when those ranks haven't changed, because a skill-up colour depends only on rank. Where a rank moved, it drops that profession's colours (grey stays grey) until you open the profession again.
- Fix: WoW Forever marks grey recipes as able to skill up; grey now wins, so they show as grey instead of "colour not observed".
- 1.0 readiness: quest waypoints accept saves from 1.0 and later addons. A 1.0 dry run found the check only matched 0.6 to 0.x.

## 0.57.1 — Professions read your recipes, 2026-11-16

- Fix: Professions kept saying "Open a profession in game once" even after you had. The addon asked the game for the profession's spellbook spells, which on WoW Forever are not recipes, so no recipe was ever saved. It now reads the same recipe list as the Professions window while it's open (`C_TradeSkillUI.GetFilteredRecipeIDs`) and keeps each character's recipes from its last save, so closing the window, `/reload` or logging in again forgets nothing. A recipe the game freshly says isn't yours is dropped.
- Each profession showed up twice (Forever has two skill lines per profession with the same name and rank); it's shown once now.
- The 1.0 checklist has a Professions item.

## 0.57.0 — Getting ready for 1.0, 2026-11-16

- German: the app now translates sentences with numbers and names in them ("Gib 3 fertige Quests ab", "Stufe 21: komm um Stufe 29 wieder") through templates in `data/i18n/de.json` (`appTemplates`; `{#n}` takes only numbers, so quest names are never split). About 180 more phrases. On a full German run of every page, the English left is game names (quests, items, zones), which follow the game data.
- `scripts/dev-preview-pages.cjs` lists the English still visible on each page when run in German.
- Updates: an install on the stable channel (1.0 and later) never moves to a pre-release; preview installs take every release, as before.
- Roadmap: every row is marked done (with its version), partly done (with what moves to after 1.0) or after 1.0. A5 boss tips and G6 dungeon art were wrongly listed as shipped in 0.33; they are after 1.0.
- New `docs/ACCEPTANCE-1.0.md`: the hands-on checklist for 1.0, about an hour of normal play.

## 0.56.0 — Ready for the public, 2026-11-15

- README is now a front page: what the app does in game and on your desktop, a screenshot of Now (from an anonymised journal), privacy at a glance and download links.
- Plain-language PRIVACY.md, SECURITY.md (how to report a problem privately), CONTRIBUTING.md, CODE_OF_CONDUCT.md and issue templates for bugs and translations.
- Getting started rewritten for today's app; COMPATIBILITY.md says what is checked in the real game and what isn't yet.
- package.json carries a public description, homepage, issues link and keywords. Old development notes are no longer in the repository.

## 0.55.1 — Mac downloads, 2026-11-15

- 0.55.0's `mac` job was refused before it started ("The configuration 'macos-14-arm64-us-default' is not supported"), so that release has no Mac zips. The job now runs on `macos-latest` (checked: it builds both the arm64 and x64 zips).
- electron-builder with `identity: null` leaves the app with no signature at all, which Apple Silicon will not run. The job now signs each app ad hoc (`codesign --force --deep --sign -`), verifies it (`--verify --deep --strict`) and zips it again with `ditto` before the checksums and upload. Checked on a GitHub Mac: both apps verify, and the arm64 app starts and keeps running. The release contract test covers both steps.

## 0.55.0 — Mac, 2026-11-15

- **4.6, macOS:** `npm run dist:mac` (electron-builder zip, arm64 and x64, unsigned: `identity: null`). The release workflow's `mac` job (macos-14, 40-minute ceiling) runs after the Windows job, packages the same tested commit and adds `Backstage-Forever-0.55.0-macOS-arm64.zip` and `-x64.zip` plus their lines in `SHA256SUMS.txt` to the release.
- Game discovery looks in `/Applications` and `~/Applications` on a Mac. Windows-only parts say so instead of failing: the live link (`unsupported`), the built-in free AI, voice, starting the game, and automatic updates (the Updates page points to the releases page).
- Tests: Lua runs through a stdin runner that also works on macOS (fengari's CLI cannot read a pipe there); the knowledge cache accepts macOS's root system links (`/var`, `/tmp`, `/etc` → `/private/…`).

## 0.54.0 — The finished look, 2026-11-15

- **G12, art review:** `docs/STYLE-GUIDE.md` (colours, type, spacing, buttons, motion, art, accessibility); chip colours to WCAG AA; 11px minimum text (`small` included). `scripts/dev-preview-pages.cjs` captures every page from your own saved state in English or German and reports stray end caps, dark-on-dark buttons, tight side padding, spilling or clipped text and small text per element.
- Fixed from the review: Zones tiles (framed-button style outranked `.wt-zone`, dark text on dark); dungeon "Pick these up first" limited to quests within the dungeon's levels (−6/+3) with names on their own line; end caps hidden on all 22 `all: unset` buttons (`!important`, test-enforced); Quest details button padding; gear cards show quality in words and colour and only mention the reference name when it differs; character status badge and messages in plain words (`data-cg-status` keeps the raw state); snapshot dates as local dates; menu compact up to 1080px tall windows; zone card rows on a grid; the ask-panel delay picker no longer full width; 24 new German strings.
- **H8, the Adventure Compass at a glance:** text centred under the crest and kept inside the brass border; the compact Compass (the − button) shows name, level and zone, an XP bar with rested XP, XP per hour and time to the next level, quests in the log and ready to hand in, and the next step (guided route first). New `BackstageForeverRouteNow()` and `BackstageForeverPaceSummary()`. German included.
- CI and release: a 10-minute ceiling on every check and 60/90 minutes per job, after 0.53's release sat in a hung smoke test for 30 minutes.

## 0.53.0 — German, 2026-11-15

- **4.3 part 2, translations:** `data/i18n/de.json` (998 app texts, 73 addon messages, 74 addon message templates), machine-translated with the local model qwen3.8:27b (no cloud) under a German WoW glossary (Ruhestein, Flugmeister, Stufe, Lehrer…), placeholders, colour codes and `/bf` commands checked unchanged, plus hand corrections from a spot check. `scripts/build-locales.cjs` writes `src/renderer/locales/de.js` and `BackstageForeverLocale.lua` (managed file 29, loaded first); `npm run check:locales` in CI.
- App: `i18n.js` swaps whole text pieces and title/label/placeholder attributes as pages render (a MutationObserver; spacing kept; inputs, code and `data-no-translate` left alone). It follows the active character's game locale unless Help → Field guide → Language says otherwise; German shows "maschinell übersetzt" in the menu. Text built from data (quest and NPC names, sentences with numbers inside) stays English.
- Addon: every chat helper and `BackstageForeverToast` pass text through `BackstageForeverTr`.

## 0.52.0 — accessibility, 2026-11-15

- **4.3 part 1, accessibility:** a static audit of every renderer page and window (`tests/accessibility.test.cjs`): images have alt text, buttons have names, fields have labels, windows have a language, a title and live regions where answers and steps change (Mini Now's step is now announced). A global `:focus-visible` ring that pages can't turn off, `prefers-reduced-motion` stops animations everywhere, and `forced-colors` (Windows high-contrast) keeps buttons, cards and bars outlined. The World Map canvas works from the keyboard (arrows pan, + and - zoom, 0 resets) and describes that to screen readers. Item cards name the quality in words ("Uncommon · One-Hand Sword"), not only by colour. Text colours on the newer pages and the in-game step scroll darkened to meet WCAG AA (4.5:1); the test checks the main pairs.

## 0.51.0 — route review, 2026-11-15

- **4.1 part 2, the hand review:** Adventure → Guided route → Start reviewing. Pick any race and page through its whole route (40 steps a page); per step ✓ keep, ✗ leave out, ↑ ↓ move, ↺ undo. Edits are saved on this computer in `route-review.json` (cleared by Delete all local data) and merged over the bundled `data/forever-route/reviews.json` straight away in the app; **Export review** writes the merged file (without the local undo lists) for the next release, whose build puts it into `BackstageForeverGuideData.lua`.
- `guided-route.cjs`: `applyReview` gains ordered moves (`[stepId, afterStepId | null]`) and `keepSkipped`; new `mergeReviews`, `reviewAction` and `exportReview`. IPC `routeReview`, `setRouteReview` (action and step checked against the route) and `exportRouteReview` (save dialog).
- The Guided route page no longer reloads in a loop if the route request answers with nothing.

## 0.50.0 — guided route, 2026-11-15

- **4.1 guided route (part 1):** `src/core/guided-route.cjs` builds one route per race from the bundled quest data: zone by zone in level order (staying on the same continent when there's a choice), each zone in waves of quests at your level, each wave walked nearest-first (pick up, grouped per giver; objectives where the data has an area; hand in). Quests are filtered by side and race mask; class letters and tablets collapse into one optional step. It reports where each route starts, where it ends and every level gap. Real data: Human, Orc, Night Elf, Undead and Troll 1–42; Tauren 1–42 with 4–9 missing; Dwarf and Gnome 10–42 (no Dun Morogh quests in the data).
- `scripts/build-guided-route.cjs` writes `BackstageForeverGuideData.lua` (managed file 28, about 330 KB) with the runtime (`scripts/guide-runtime.lua`); `npm run check:guided-route` in CI. `data/forever-route/reviews.json` holds the hand review (skips and approvals per race; empty for now).
- In game: `/bf route guide`, `/bf route skip`, `/bf route zone`; the step frame shows the guided step, its level and a note when you're behind it, and the arrow goes to the step's own map.
- App: Adventure → Guided route (`guidedRoute` IPC): your race's route, where you are on it from your last save, the next 12 steps with Map buttons, and a coverage table for all eight races.

## 0.49.0 — painted frames, welcome tour and faction themes, 2026-11-14

- **G9 in-game frames:** `Art/Frames/compass.tga` (512×512 nine-slice atlas, 24-bit to stay under the 1 MB install limit), `compass-crest.tga` and `step.tga` (32-bit, transparent edges), cut from the approved ComfyUI paintings. The Compass replaces the stock dialog backdrop with `BackstageForeverPaintNineSlice` plus the crest; the BF Route frame (now 340×104) uses `BackstageForeverPaintScroll`, text inset to the parchment in dark ink (brown instead of grey colour codes), buttons inside the rods. `Art/Frames` added to the installer's art folders and the packaged check.
- **G10 welcome:** `onboarding.js/.css`: a full-window painted splash (slow drift, reduced-motion aware) and three cards (next step and Mini Now; the field journal; Horde and Alliance crests and one-click setup). Shown once, only when there are no saved characters and never under `BF_TEST_INACTIVE` (`onboarding` IPC). Help → Field guide → Replay the welcome tour.
- **G11 faction themes:** the active character's crest beside the brand and as a watermark on every page banner (`.ph-faction`), with `--faction-crest`, `--faction-deep` and `--faction-glow` per side; banner edge and eyebrow take the faction accent. Identical treatment for Horde and Alliance.

## 0.48.0 — past sessions, 2026-11-14

- **3.1 session history:** `src/core/session-history.cjs` keeps past play sessions per character in `sessions.json` in the app's data folder (at most 300, written at most once a minute and on quit; invalid entries dropped; cleared by Delete all local data). Each session: start and end, minutes played, start and end level, levels gained, deaths, zones. Characters → Journey gets a Past sessions card: totals, a 14-day levels-per-day chart and the latest eight sessions.
- A 30-minute break now starts a new play session (pace, trail and history). The session summary includes `startedAt` and `lastAt`.

## 0.47.0 — plan tonight with the companion, 2026-11-14

- **4.4 smarter companion:** six read-only planning tools (`src/core/companion-planner.cjs`), offered only when the character is shared: `plan_tonight` (next step with direction, level and rested XP, this session's pace, the zone to clear, dungeons that fit, gear problems, bag space and other characters worth playing), `get_zone_progress`, `get_gear`, `get_dungeons`, `get_characters` and `get_session`. They reuse the exact page views (main keeps every handler by name in `views`), and the tool instruction tells the model to call `plan_tonight` first for planning questions.
- Quick answers (no model): "what should I do tonight?", "who should I play?" and similar get an ordered plan from `plan_tonight`.

## 0.46.0 — zones, replay and journey picture, 2026-11-14

- **3.2 world tracker:** new Adventure → Zones tab (`worldTracker` IPC, `src/core/world-tracker.cjs`, `LevelingAdvisor.tracker`, `world-tracker.js/.css`). Every zone of the leveling pack for the character's faction (contested zones for both), grouped by continent and sorted by level, coloured by level band (1–10 … 50–60), with a progress ring of quests done out of the zone's quests for your side, quests in your log, a ◆ for zones visited (journal) and a ★ for zones with 90% of at least 5 quests done. Suggests the zone at your level with the most quests left. A tile opens that zone on the World Map.
- **3.3 journey replay and share picture:** World Map ▶ replays this session's path on the shown zone in about 6 s, deaths and level-ups appearing when they happened (trail points now carry their time). 🖼 draws a 1200×800 sepia picture of the path (ink line, start, deaths, level-up stars, zone, levels, minutes, deaths) and saves it through `saveSharePicture` (PNG signature checked, 8 MB cap, save dialog).

## 0.45.0 — spoken steps, 2026-11-14

- **3.5 spoken steps:** Now → Speak steps (`spoken-steps.js`, off by default, remembered in `localStorage` on this computer). While on, it asks the new `nextStep` handler every 4 s (the same step as Mini Now, with its sentence) and reads a changed step aloud through the existing local Windows voice (`voiceSpeak`), at most once every 8 s; English voices are preferred. Say again repeats the current step. Without an installed Windows voice it says so.

## 0.44.0 — mini Now, 2026-11-14

- **3.4 mini Now:** Now → Mini Now opens a 320×210 frameless always-on-top window (`mini-now-window.cjs`, `mini-now-preload.cjs`, `mini-now.html/.js/.css`; own IPC `miniNow:state|close`, accepted only from its own page; shown inactive so it never takes the keyboard). It shows one next step from the leveling advice (`src/core/next-step.cjs`: hand-in first, then the nearest objective, a quest to pick up, then a zone; dead first of all) with compass words from where you stand, the XP and rested bar and this session's pace. Refreshes at most every 2 s from live frames and every 5 s otherwise.
- `nextStep` also writes each step as a spoken sentence, ready for 3.5 spoken steps.

## 0.43.0 — all characters at a glance, 2026-11-14

- **3.7 alt dashboard:** new Characters → All characters tab (`alts` IPC, `src/core/alts.cjs`, `alts.js/.css`). One parchment card per character: class portrait, level, XP bar with rested overlay, gold, free bag slots, professions, zone and days since the last save; "Switch to" uses the shell's own character picker. Rested XP is grown from the saved amount: 5% of a level per 8 hours resting, a quarter of that elsewhere, capped at 150%; without the new flag it shows a range. "Tonight" picks up to three characters with plain reasons (full or high rested XP, one or two levels from 40 or 60, long breaks; nearly full bags are a warning).
- The addon now saves whether you logged out resting (`progress.resting`, from `IsResting()`), validated as a boolean.

## 0.42.0 — party sync, 2026-11-14

- **A13 / 3.6 party sync:** new addon file `BackstageForeverParty.lua` (managed file 28) on the addon-message prefix `BFParty`, `PARTY` channel only (not in raids). Quest IDs with objective counts (`Q|seq|i/n|id:have/need,...;id!`, 40 quests, up to 4 messages of 255 bytes or less, at most every 10 s and only when changed), a request (`R`) when joining, waypoints as `W|x|y|map|label`. Chunks are reassembled per sender and sequence and dropped when someone leaves. `/bf party [way|go|on|off]`; on by default, `BackstageForeverPartySettings`. Help → Commands, `/bf help`, the addon README and the ROADMAP are updated.

## 0.41.0 — quality of life helpers, 2026-11-14

- **A11 QoL pack:** new addon file `BackstageForeverQoL.lua` (managed file 27) with four helpers, each off by default and saved per character in `BackstageForeverQoLSettings`: `coords` (map coordinates under the minimap, 5 updates a second), `loot` (on `LOOT_READY`, only when the game is auto-looting, `LootSlot` on every slot at once), `dismount` (`Dismount()` on `TAXIMAP_OPENED` or the "already mounted" taxi error, never in combat) and `questtext` (the game's `questFadingDisable` setting, restored when switched off). `/bf qol [NAME] [on|off]`. Help → Commands, the in-game `/bf help`, the addon README and the ROADMAP are updated.

## 0.40.0 — enemy player alerts, 2026-11-14

- **A10 enemy player alerts:** new addon file `BackstageForeverEnemy.lua` (managed file 26). On `PLAYER_TARGET_CHANGED`, `UPDATE_MOUSEOVER_UNIT` and `NAME_PLATE_UNIT_ADDED` it reads the unit; an enemy player who can attack you (`UnitIsPlayer`, `UnitCanAttack(unit, "player")`, not your faction, name not secret) gives a five-second banner at the top of the screen ("Alliance level 32 Rogue nearby", level -1 reads "??") and a chat line with name and zone. One alert per player until they have been out of sight 5 minutes, alerts at least 4 s apart, nothing in battlegrounds or arenas. History of 20 per character in `BackstageForeverEnemySettings`; `/bf enemy [on|off|sound on|sound off|clear]`. Read-only: no targeting, marking, chat or addon messages.
- Roadmap: G9 toasts marked done by G13/G14, 4.2 marked shipped by 0.34; the addon README's ask section updated for the one-window panel.

## 0.39.1 — ask and answer in one window, 2026-11-14

- **A15 one window:** the owl button and `/bf ask` send a five-byte open signal (`\1open`, which no cleaned question can be) on the question pages; the bridge reports it as `{ kind: "open" }` and the panel opens with the keyboard (`show` + `focus`) and the cursor in its new question box. Questions typed there go through `askPanel:ask` (cleaned, 1–200 characters) to the same `InGameAsk` path, asked for the character that last opened it. The panel keeps the last 8 exchanges (thinking and answer share an id, so answers replace their own line), never hides while it has the keyboard, and Esc closes it. `/bf ask QUESTION` answers land in the same panel, shown inactive. The in-game question box is removed; `BackstageForeverAskToggle` still opens the panel for old macros. Panel 420×380.

## 0.39.0 — painted message boxes, 2026-11-14

- **G14:** `BackstageForeverToast(title, sub, big, kind)` draws a solid painted box: one original painting per kind (`Art/Messages/<kind>.tga`, 1024×128 24-bit; flight, quest, levelup, death, spirit, revive, gear, hearth, ready, supplies, first, review, victory, profession), a 2px gold frame, the gold title with a shadow and the text on a dark ribbon that hugs it. Long text wraps inside the box, the box grows, and `BackstageForeverMessageCrop` crops the 8:1 painting to the box instead of stretching it. Every caller names its kind; unknown kinds use the ready painting. Same placement, animation, combat queue and `/bf toasts` switch as before.
- **Installer and packaging:** `Art/Messages` installs like `Art/Zones` and `Art/Buttons`; the packaged smoke checks all 14 byte for byte.

## 0.38.1 — talents the companion knows, 2026-11-14

- **Companion talents:** new `src/core/talent-context.cjs`: talent questions send a bounded block of the class's real WoW Forever trees (tier gates, max ranks, prerequisites by name, the game's own descriptions, points at your level, the Talents page plan) with an instruction to answer only from it; offline answers for what a talent does, what to take, the first N talents of a tree and points per level; class from the question, else the active character, else the companion asks. Regression test from a real exchange where the AI invented talents. `game-data.cjs` gains a `cached()` read.
- **Owl:** the answer panel's close button sits outside the drag region and acts on press (a real mouse click on it could start a window drag); the panel is focusable on click but still appears inactive; the request check no longer compares file URLs; a hover hold checks the real cursor every second, so a game that takes the mouse back can't leave the panel stuck open. The in-game box stacks status and recent questions, shortens long questions and grows. Talent detection ignores everyday words, skill levels like 22 / 75, the client build and long pasted plans.
- **Travel:** talent remarks ("Improved renew only goes to 3/3"), ranks, points and counts never start a trip.
- **Live link:** saved safe or compact strips move to the hairline once (chat note); a later `/bf live safe` sticks.
- **Community:** retry waits stop at one hour; turning sharing on retries at once.

## 0.38.0 — ask from the game, a hidden live link, 2026-11-14

- **A15:** `BackstageForeverAsk.lua`: owl minimap button (`Art/Buttons/ask.tga`, draggable around the edge, saved per character), a 200-character question box, `/bf ask [question]|hide|show|cancel`; questions travel as strip page kind 4 (never in combat) and the app answers through the Companion path in an always-on-top, non-focusing panel over the game (Settings → Game connection; auto-hide time). The addon now installs 27 files plus art.
- **H7 hidden live link:** hairline v6 (default): one bit per colour channel (0 or a dark 36), 892×1 physical px along the top edge, 6 calibration cells, main frame + 5 page slots per 165-byte frame with CRC-16; the four-shade v5 failed on the real client (WoW's contrast/vibrance boost and colour bleed) and was replaced before release. The capture worker reads the WoW window with `PrintWindow(…, PW_CLIENTONLY|PW_RENDERFULLCONTENT)` (live while covered), falls back to the screen; minimized / window-not-found show "paused" with the last live state. `BF_LIVE_DUMP=<dir>` saves undecodable top rows. `/bf live hairline|compact|safe`.
- Checked on the real client: hairline decodes, live through a covered window, both owl questions arrived complete.

## 0.37.0 — painted zone banners, 2026-11-14

- **G13:** the in-game zone arrival banner is a solid painted frame (`BackstageForeverZoneBanner`, 560×74, same placement and animation as the toast) with one original painting per zone and capital (46, `Art/Zones/<mapId>.tga`, 1024×128 24-bit, plus `default.tga`), the zone name in gold and the level and quest line on a ribbon. Quiet in combat, first zone skipped, chat echo kept, follows `/bf toasts`.
- **Installer and packaging:** every `.tga` in `Art/Zones` is installed and verified byte for byte; `**/*.tga` packaged; packaged smoke checks them. `.gitattributes` marks `.tga`/`.webp` binary.
- **App:** `zone-art.js` uses `art/zones/map-<id>.webp` for the 46 maps on the Now zone card, Where to level, the in-app arrival banner, the Adventure saved-location card and Data coverage; biome art otherwise.

## 0.36.0 — your character, 2026-11-14

- **G5 character sheet (first part):** Characters → Sheet: equipped gear by slot with quality colours, item cards, average item level (shirt and tabard excluded), empty slots, pieces behind your level, upgrades already in bags or bank, and the addon's new `stats` capture (base stats, armor, attack power, health and power, resistances).
- **A12 gear sets:** new `BackstageForeverSheet.lua` (per-character `BackstageForeverSheetDB`, up to 20 sets); `/bf set save|wear|list|delete`; wearing uses `EquipItemByName` from bags only, refuses in combat or with an item on the cursor; the Sheet shows where each piece is. The addon now installs 26 files.
- **E4 gold goal:** your own target on Gold & prices, progress across characters and days left from a daily gold log (30 days).
- **Roadmap:** G13 painted in-game zone banners, one per zone, opens 0.37. E5 class quest chains and mount costs wait for data.

## 0.35.1 — the ledger, 2026-11-14

- First published 0.35 build: the v0.35.0 tag was cut before the combat-log fix and its installer build failed on a slow-runner NPC smoke; 0.35.1 carries everything below.

## 0.35.0 — the ledger (tagged, not published), 2026-11-14

- **Fix (ADDON_ACTION_FORBIDDEN on login):** found with a diagnostic probe (event + debugstack): registering `COMBAT_LOG_EVENT_UNFILTERED` is forbidden to addons on this client (BackstageForeverCombat.lua and BackstageForeverMoments.lua, once each per load). Kills now come from `UNIT_HEALTH` on a dead, untapped-by-others target after recent combat; the death review from player health loss credited to the hostile target; `/bf stats` from target health loss in solo fights (healing dropped). Waypoints (`SetUserWaypoint`, `SetSuperTrackedUserWaypoint`, `ClearUserWaypoint`) now only run from clicks and commands (BF Route repaint and the corpse arrow set them from events). Map pins no-op the protected `SetPassThroughButtons`. Guard tests keep the combat log and event-driven waypoints out.
- **H6, first part:** new `BackstageForeverLedger.lua` (per-character `BackstageForeverLedgerDB`): money, bags 0–4, bank (container -1 and bags 5–10, last seen), mail items and money (no senders or subjects), reputations, profession cooldowns, and A7 auction price memory from list pages the player opens (lowest buyout per unit, last 5 observations, 1,500 items). Price memory, then the ledger, drop first when the export nears its size budget. The addon now installs 25 files.
- **App:** Ledger section with Bags & bank (cross-character search), Gold & prices, Reputation and Cooldowns pages; remembered prices on item hover cards; `/bf ledger`, `/bf prices`.
- **0.36 next:** E4 mount and gold goals, E5 class quest chains, A12 gear sets, G5 character sheet.

## 0.34.0 — the community map, 2026-11-14

- **H4 community:** self-hosted `community-server/` (Node, zero dependencies, `node:sqlite`; submit, daily pack, report, forget, health), deployed behind bf.backstagecoding.com. Facts publish only when 3+ installs agree; install ids stored hashed; no IPs stored.
- **App:** community sharing service (gathering nodes and NPC positions, rounded and batched, on by default with off switch and forget), community finds on the World Map, NPC cards and the loot browser, Settings → Community with a "Report a problem" preview, Help and Field guide entries. Vendors, recipe sources and boss drops follow once the addon counts loot per creature.
- **CI:** runs the community server's own tests.

## 0.33.0 — live moments, 2026-11-14

- **Includes 0.32.0** (tagged, installer build failed on a slow-runner race in the knowledge smoke, now fixed): compact v4 live strip.
- **H3 live moments:** kind 3 "moments" pages on the strip (a ring of up to 6, de-duplicated by sequence), new `BackstageForeverMoments.lua` (deaths with killer id and tip code, elite/rare/boss kills, profession milestones, first zone visits, flight paths, upgrades); the app adds dungeon cleared and quest chain finished, resolves names from the bundled packs, and shows painted moment cards, a death screen and Recent moments on Now. `/bf moments on|off|status`. The addon now installs 24 files.
- **Tests:** every Lua test now fails on any stderr (the Lua runner exits 0 after a failed assert); this exposed a death-review tip threshold bug (now 2+ levels above you).

## 0.32.0 — a quiet live link, 2026-11-14

- **H2 live strip v4:** 2-pixel cells at exact physical size, four calibration greys per strip so the app decodes 2 bits per channel by nearest measured level (handles gamma and remote colour curves), 84×4 px for both rows (was 456×12). Heartbeat byte keeps an idle strip live; the addon slows to 1 Hz after 5 still seconds.
- **Placement:** `/bf live pos <corner>`; the capture worker accepts region commands and searches corners only when the strip is lost.
- **Safe mode:** `/bf live safe` draws the v3 strip; v2/v3 still decode. Game connection and Now show mode, corner and size.

## 0.31.0 — every page earns its place, 2026-11-14

- **H1 quality pass:** shared `PageHero` banner on every page with twelve new painted heroes; Quests, Professions, Plans, Party, Characters and Dungeons restyled to the parchment system; Adventure rebuilt without Now duplicates; filler and repeated caveats replaced; Field guide rewritten as task help.
- **Links:** Adventure cards open Dungeons, Professions and the World Map on the saved zone; coach buttons follow the advice kind; Company → Plans and Quest Guide → Quests labels; a smoke clicks every Adventure, Help and Characters button.
- **H5 art:** one class-art set (`art/classes`), Companion owl crest, map-pin art for trainers and quest givers on Coverage, loot-sack and sword step icons on Quests.
- **Stability:** hover cards use their own read-only `questCard` IPC; smokes retry once when Electron fails to launch.

## 0.30.1 — no more "blocked action" notice, 2026-11-14

- **Fixed a taint warning:** the journal's quiet `/played` replaced Blizzard's `ChatFrame_DisplayTimePlayed`. It now mutes `TIME_PLAYED_MSG` on the chat windows for one answer (with a 5-second safety unmute) and never replaces Blizzard functions. New test guards every addon file against global function overrides.

## 0.30.0 — loot, crafts and every node you've found, 2026-11-14

- **Dungeon loot browser (A4):** boss drops from a new `forever-boss-loot` pack (Efficient Games, CC BY 4.0; 47 of 181 bosses recorded so far), item icons and stats from the local game install, upgrade badges, a per-character wish list and an upgrade count on each dungeon card.
- **Hover cards for items and NPCs (E11/D7):** new `itemCard` IPC (stats, upgrade verdict, drop sources) and NPC cards from the World Map NPC data.
- **Professions (2.8/E8):** recipe skill-up colours captured by the addon, best next recipe, skill-up countdown (estimate) and a shopping list with vendor locations. New `/bf prof`.
- **Gathering memory (A6):** up to 500 remembered nodes per character, chests recorded, a gathering heat layer with per-zone counts, and `/bf nodes`.

## 0.29.0 — know more, faster, 2026-11-13

- **Hover cards (A14 first part):** rest on any quest anywhere in the app for its level, how-to steps, giver and reward icons.
- **Death review (E7):** a new `BackstageForeverCombat.lua` explains each death from your own combat log (main source, its share of the damage, level and elite status) and gives one tip.
- **Session stats (A8):** `/bf stats` shows damage, healing, average and best damage per second for this session. The addon now installs 23 files.

## 0.28.0 — your journey, 2026-11-13

- **Characters → Journey:** a badge wall (20 original painted badges for levels, quests, exploring, firsts and speed, with progress on locked ones), speed splits from `/played` with your best across characters, and a rested planner.
- **New badge banner:** shown once per badge, and also triggered from Now.
- **Addon journal (`BackstageForeverJournal.lua`):** levels with a quiet `/played`, firsts, and zones visited, exported as an optional, validated `journal` block. The addon now installs 22 files.

## 0.27.0 — free AI for everyone, 2026-11-13

- **Free AI on this PC, one click:** a pinned llama.cpp b11856 build (graphics-card build with a processor fallback) and Qwen3 4B or Qwen2.5 1.5B (both Apache-2.0). Downloads are resumable and SHA-256 checked, and the engine listens on localhost only. Remove frees the space.
- **Free cloud keys:** Google Gemini and Groq through their OpenAI-compatible endpoints, with key links, a paste field and automatic model choice.
- **Trainer planner:** the next three training levels with spell icons from the local game install.
- **Supplies and class helpers in game:** ammo, food and drink, pet happiness, soul shards and poisons. New `/bf supplies` command.
- **Living headers (G1):** a slow drift and rising embers on the Now header, and gentle zone banner pans. Reduced-motion aware.

## 0.26.0 — follow the steps, 2026-11-13

- **`/bf route`:** an in-game step frame for the current zone (pick up, objectives, hand in) in least-walking order, carried quests first. The game's arrow is on the current step, and the guide moves on by itself as you accept and hand in quests. `next`, `back` and `arrow` options.
- **Quest progress in enemy tooltips:** kills are matched by name; drops come from what you've looted from that enemy.
- **You are here:** a zone card on Now with the level fit, quests for your level and the hub, the inn, the flight master, your trainer, repairs, profession trainers and careful ground, each with a map button.
- **Zone arrival banners** in the app and in game.
- **Painted map pins:** original medallions for the main World Map pin kinds, and painted banners for Orgrimmar and Stormwind.

## 0.25.0 — always current, 2026-11-13

- **Live quest log.** A second row on the live strip pages through your quest log (with done flags) and the quests you've turned in this session. Now prefers it over the last save: handed-in quests leave Now at once and show under **Just completed** with a Completed tag. The Quest log card says Live or "from your last save".
- **Now layout.** Two independent columns with no gaps; the seven main links fit at the default window size; save age is shown next to your status.
- **Reload banner timing.** It names when your last save happened and when the update landed, so an early `/reload` is obvious.
- **Quick answers with no AI.** The companion answers quest how-to, "what next" and training questions instantly from local data when no model is chosen.
- **One-click setup.** **Set it all up** on Now finds WoW Forever, installs the addon and turns on the live link.
- Fixed: Now failed for a character with no saved location. Test windows never take keyboard focus.

## 0.24.0 — how to actually do it, 2026-11-13

- **How to do it, on every quest page.** Plain steps built from the best source available, each saying where its knowledge came from:
  - what you've looted yourself
  - community loot observations: "dropped by Young Goretusk (40% of kills)", or "found in 'Bottle' (click them in the world)"
  - creature levels and elite warnings
  - the quest's own text
  - Guesses are marked as guesses.
  - Where to hand it in comes last.
- **The companion answers "how do I do this?"** It now leads with those steps and the quest text instead of only coordinates.
- **Your quest log's text.** The addon saves each quest's description and objectives from your own log, kept locally. Quest pages and the companion use it.
- **Learns where quest items come from.** When you loot a quest item, the addon remembers whether it came from a creature or an object, which one, and where.
- **`/bf how`** in game prints the how-to for your tracked quest.
- **Community loot reference** for 485 quest items (new data/forever-loot).
- **Objective areas on the World Map:**
  - Soft shaded areas where each objective happens, coloured by how dangerous the creatures are for your level (grey, green, yellow, orange, red), with elite markers.
  - Click one for the objective, the creature's levels and the quest.
  - Creature levels, elite and rare flags, and which factions they attack come from a new community creature reference (data/forever-creatures, 3,272 creatures).
  - Quest pages show creature levels and an Elite chip on objectives.
- **Dungeon readiness.** Each dungeon card has a checklist (does your level fit, which quests to pick up first, the group you need) and a "Pick these up first" list with Show on map and Open quest.
- **Gear review on Characters.** Each slot shows your game's icon and stats and how the piece holds up at your level (fresh, aging, replace soon), with an **Upgrade these first** list.
- **Fix:** World Map clicks on the right side of the map land where you click.
- The addon installer now manages nineteen files. Type `/reload` in game after updating.
- App/lock, TOC and capture metadata align at 0.24.0 preview. **1.0 remains held.**

## 0.23.0 — your game, read for you, 2026-11-13

- **Item, spell and talent facts from your own game install.**
  - Stats, damage and DPS, armor, quality, required level, binding and icons for items.
  - Names, icons and descriptions for spells.
  - Your realm's actual talent trees.
  - Read locally from your WoW Forever files and cached on your PC. Nothing is bundled or uploaded.
- **Quest rewards with everything shown.**
  - Each reward card has the game's icon, stats, damage and DPS, armor and binding.
  - A **Best choice for you** box names the pick for your class and level, with the reasons (e.g. "+6 ranged DPS, +3 Agility"). It compares against your saved gear when the addon has seen it.
- **In game: reward picker.** On the quest reward screen, the best choice for you glows gold with a "Best for you" label, and chat says why. You still click.
- **In game: upgrade hints on item tooltips.** "Upgrade for you: +4 Agility, +1.2 DPS", "Not for you: Priests cannot wear mail" or "Not an upgrade". Use `/bf gear on|off` to switch them, along with the reward glow.
- **Talent coach** (Characters → Talents):
  - A leveling path for every class, laid onto your real trees with your game's icons.
  - Shows how many points you should have by now, with the next point glowing and a "Spend next" list.
  - You can preview any class.
  - In game, the level-up banner reminds you to spend your talent point from level 10.
- **Help → Data coverage.** For each zone, how much the app knows per faction (quest givers, objective areas, trainers, vendors, flight masters), with painted zone headers.
- **Class crests.** Nine original painted class emblems; yours sits beside your name on Now and heads the talent coach.
- **Quest log:** quests that no longer give experience say "No XP · safe to drop".
- **Hearthstone advice in game.** When you pick up quests in a zone while your hearth points elsewhere, a tip names the inn to switch to. `/bf hearth` says the same.
- **Settings → Game connection** lists every in-game helper and how to switch it.
- **For development:** test and preview windows open on a secondary monitor when one exists, so they never cover the game.
- The addon installer now manages eighteen files. Type `/reload` in game after updating.
- App/lock, TOC and capture metadata align at 0.23.0 preview. **1.0 remains held.**

## 0.22.1 — level up like you mean it, 2026-11-13

- **A much bigger level-up celebration in the app:**
  - A full-screen golden burst with slowly turning light rays, a shockwave, three firework bursts and heavier confetti.
  - The winged crest drops in and the number ticks up to your new level, under a shining LEVEL UP! title.
  - **New for you:** the new class skills waiting at your trainer, with "Show trainer on map".
  - Milestone notes at levels 10, 20, 30, 40, 50 and 60.
  - A short, quiet fanfare made on the fly (no audio files), with a Sound on/off switch that remembers your choice.
  - Continue, Escape or a click outside closes it. It stays still if your system asks for reduced motion, and it fits short windows.
- **In game,** the level-up banner is larger, gold-edged and stays up for 9 seconds.
- App/lock, TOC and capture metadata align at 0.22.1 preview. **1.0 remains held.**

## 0.22.0 — dialed in, and the whole quest, 2026-11-13

- **Dialed-in "Show on map".** Every map link from Now (hand in, train, continue a quest, quest hubs, zones, your trainer) and from quest pages opens the World Map focused on that one target:
  - Other pins dim.
  - A gold route runs from you to the target, labelled with direction and distance ("southeast · a short ride").
  - A **Your goal here** card says what to do, step by step, with Open quest and Show the full map.
- **Link audit.** An automated check clicks every Show on map and Open quest link on Now and confirms it lands on exactly that target.
- **Quest pages, first pass:**
  - **Where to go** comes first: pick up from, each objective area (named, e.g. "Kill 12 Southsea Brigand", with how many spots players progressed at) and hand in to, each one click from the dialed-in map.
  - **Rewards** as cards:
    - Item names in their quality colours.
    - Money as coins.
    - **XP at your level**, using the rule observed in real turn-ins: full XP up to 5 levels above the quest, then 80%, 60% and 50%.
    - Reputation with faction names, and reward spells.
  - **Comes after / Leads to** links between quests.
  - Places show zone names instead of map numbers.
- **More from the community data:**
  - Reputation on 2,937 quests.
  - XP data on all 4,916, with a derived base XP for 790.
  - Reward spells on 411.
  - Item quality on 399 reward items.
  - Fully named item rewards on 274 → 435 quests.
- **Art pass 2 on Now.** Original painted crests for each kind of step, and a painted vista for every leveling zone. Twelve landscapes cover all 39 zones: meadow, farmland, canyon, savanna, snow, highlands, haunted, enchanted woods, swamp, jungle, desert and volcanic.
- App/lock, TOC and capture metadata align at 0.22.0 preview. **1.0 remains held.**

## 0.21.0 — repairs, flight paths and a fresh coat of paint, 2026-11-13

- **Repair reminder.** In game, a pop-up when your gear drops to a quarter durability, and again if something breaks. It resets after you repair.
- **`/bf repair`** puts the arrow on the nearest vendor who can repair: 85 bundled repair vendors for both factions (from the community data's own repair flag), plus every repair vendor you open.
- **Flight paths.**
  - The addon learns which flight paths you know from the flight map and from the flight masters you talk to.
  - Passing near a flight master you haven't learned gives one reminder.
  - `/bf flights` lists this zone's masters as learned or not.
  - Flight masters now carry their flight-path ids, and Alliance flight masters show on the in-game map.
- **Alliance vendors.** The vendor reference merges four game builds:
  - 91 → 291 vendors, 62 of them friendly to Alliance (was 0).
  - 1,301 → 4,322 listings.
  - Elwynn, Stormwind, Westfall, Teldrassil and Darnassus now have vendors. Ironforge and Dun Morogh have none recorded upstream yet.
- **Reload prompt.** If WoW is still running an older addon than the one installed, Now says "Type /reload in WoW" until you do.
- **The live link explains itself.** When the strip is on screen but can't be read, the app now says why instead of quietly showing your last save:
  - "old addon still running: type /reload", or
  - "colours are being changed (HDR, Night light, a filter or a remote session)".
  - Now also marks XP and level as "from your last save" whenever it isn't live.
- **Art pass 1.** Original hand-painted high-fantasy art, made locally with ComfyUI:
  - a painted vista behind the Now header
  - a scholar's study behind Help → Commands and the Field guide
  - a winged gold crest behind your level in the level-up celebration
  - a crest for each Commands group
- Help → Commands lists `/bf repair`, `/bf flights`, the repair reminder and the flight path reminder.
- **Fixes:**
  - Background repaints no longer steal keyboard focus.
  - Professions shows each seller once again now that sellers span several game builds.
  - Two long-standing flaky checks are fixed: focus during voice tests, and dropdown contrast during repaints.
- App/lock, TOC and capture metadata align at 0.21.0 preview. **1.0 remains held.**

## 0.20.0 — Alliance too, and every command explained, 2026-11-12

- **Alliance coverage.** Reference data is refreshed to the newest community snapshot and now merges four client builds (1.60.1.70888, 70862, 70840, 70790), newest first:
  - Quest givers with positions: Elwynn Forest 0 → 56, Westfall 1 → 32, Redridge 0 → 25, Stormwind 0 → 19, Teldrassil 0 → 38.
  - Class trainers: 34 → 113, including Elwynn and Stormwind trainers.
  - Characters: 616 → 978 NPCs with 1,786 positions.
  - Horde zones grew too (for example Durotar quest givers 11 → 63).
  - Dun Morogh, Ironforge, Loch Modan, Wetlands and Duskwood stay thin until more players contribute observations.
- The app's reference refresh now merges new data into the bundled set instead of replacing it, so coverage never shrinks.
- Now no longer suggests another race's starting area to a new character (a Human in Elwynn isn't sent to Teldrassil).
- Class training borrows spell lists from another trainer of the same class when your faction's trainer has none recorded.
- **Help → Commands:** every `/bf` command and in-game helper in plain English, with search and a Copy button for each. A test keeps the page in step with the addon, so a new command can't ship unexplained. Now and the Field guide link to it.
- NPC lookups understand Stormwind, Ironforge, Darnassus and Undercity as places.
- Character gear review names equipment slots (Main hand, Tabard…) on every 1.60.1 game build, not only 70862.
- New [roadmap](docs/ROADMAP.md): quick wins through long-term programs, with a suggested release order.
- App/lock, TOC and capture metadata align at 0.20.0 preview. **1.0 remains held.**

## 0.19.0 — a coach at your side, 2026-11-12

- **In game, help at the moments new players get lost** (new BackstageForeverAssist.lua):
  - **Danger warnings** above the target frame in plain words: skull, elite, world boss, much higher level, rare, or too low to give XP.
  - **Death help.** A pop-up explains Release Spirit, and an arrow points you back to your body when you're a ghost.
  - **Pop-ups** for level-ups (naming your nearest class trainer) and finished quests ("+450 XP · about 4 more quests like this to level up").
  - A **Sell junk** button on vendor windows that lists your grey items and their value. It sells only when you click it, and never in combat.
  - New commands: `/bf train` (an arrow to your class trainer), `/bf xp` (XP per hour, time to level, rested XP), `/bf hearth`, and a plain `/bf help`. `/bf toasts`, `/bf danger` and `/bf junk` turn each helper on or off.
  - A one-time welcome on each character.
- **Plainer Adventure Compass.** The setup line, the help hint, the focus and time buttons, and the XP line (now with percent and a rested marker) use everyday words.
- **Now gets set-up and session help:**
  - A **Get set up** checklist ticks itself off: connect the game folder, install the addon, `/reload`, then see yourself live.
  - A **This session** card shows your XP bar with the rested bonus, time played, progress, levels an hour, time to the next level, deaths and zones visited. Pace counts only time you're playing.
  - **You died** becomes the first step until you're back on your feet.
- **Level-up celebration** in the app, wherever you are.
- **My path this session** on the World Map: a glowing trail of where you walked, with a star where you levelled and a cross where you died. It's a layer you can turn off.
- **Field guide:** a "New to WoW? Start here" section and a pocket glossary (quest giver, hand in, rested, hearthstone, trainer, flight master, enemy level colours, elite, pulls, corpse runs, durability, vendor trash, dungeons).
- **Fixes:**
  - Quest rows in the World Map NPC card are readable again; they were dark on dark.
  - The XP bar and confetti respect the app's content security policy.
- The addon installer now manages seventeen files. Type `/reload` in game after updating.
- App/lock, TOC and capture metadata align at 0.19.0 preview. **1.0 remains held.**

## 0.18.2 — live link that survives remote access, 2026-11-12

- The live strip is now version 3: every colour channel is fully on or off (one bit per channel) and cells are 6px, calibrated against white and black markers. Colour shifts from remote sessions, HDR, gamma or colour profiles, slight blur and resizing no longer break it. The strip is a little longer (about 456×6 px at the top-left).
- The app measures the strip's cell size from the image and still reads the older strip, so a not-yet-updated addon keeps working.
- App/lock, TOC and capture metadata align at 0.18.2 preview. **1.0 remains held.**

## 0.18.1 — hand-ins you can see in game, 2026-11-12

- BF Guide hand-ins come from WoW's own quest locations first, then the reference, then the quest giver (where quests usually go), so finished quests always get a pin and `/bf next` picks them first. The Now page uses the same giver fallback.
- BF Guide pins draw above WoW's quest markers instead of underneath them.
- The BF Layers panel sits inside the map, so reskinned map frames no longer cover it with their title bar.
- Now says "Next spells at level N" so it can't be read as your level.
- App/lock, TOC and capture metadata align at 0.18.1 preview. **1.0 remains held.**

## 0.18.0 — Now, and a guide on the in-game map, 2026-11-12

- **Now** is the new home page: "Do this next" (hand in finished quests at the nearest NPC, train new class skills, continue your nearest quest, or head to the zone that fits), where to level (zones for your level and faction with how many quests you can pick up and their base town), quests to pick up there, class training now and at your next level, and your quest log. It follows the live link: change zone, level or quest progress and it updates. "Show on map" opens the World Map on the real NPC.
- Leveling advisor: a reviewed 1–60 zone table for both factions (data/forever-leveling) combined with quests observed in play, which override the table where they exist; quest hubs from where your quests start; class training from observed trainer services.
- In game, a **BF Guide** layer on WoW's world map (docked under BF Layers): quests to pick up (level, faction, completed quests and quest log checked live in game), quest hand-ins, your class trainer and weapon masters, profession trainers and flight masters, drawn with WoW's own interface icons. Click a pin for WoW's waypoint arrow; hidden in combat.
- `/bf next` sets WoW's waypoint on the nearest hand-in, or else the nearest quest to pick up.
- The addon installer now manages sixteen files (adds BackstageForeverAdvisorData.lua and BackstageForeverAdvisorMap.lua). Type `/reload` in game after updating.
- App/lock, TOC and capture metadata align at 0.18.0 preview. **1.0 remains held.**

## 0.17.0 — a World Map you can read, and NPCs that tell you something, 2026-11-12

- Every pin kind has its own shape: quest shields (! to pick up, ? to hand in), red crosshair objectives, blue diamond flight masters, hexagon trainers split into class (swords) and profession (hammer), square vendors, leaf herbs, rock ore, starred finds. The legend, search results, "Near you" and the card use the same icons.
- Clicking an NPC shows who they are: roles, faction, the quests they give and take with your status (ready, in your log, available, level too low, done), what a class trainer teaches you now and later (or that they teach another class), full vendor wares, and where else they've been seen. Quests open in Quests.
- Other-faction NPCs are hidden by default behind a toggle, dimmed when shown, and kept off the radar.
- Search ranks exact matches first ("hunter trainer" finds the hunter trainer, not the nearest cook).
- Adventure → Map is removed; the World Map does its job on real terrain.
- App/lock, TOC and capture metadata align at 0.17.0 preview. **1.0 remains held.**

## 0.16.3 — new characters explained, 2026-11-12

- WoW saves addon data only on /reload or logout, so the app can't know a brand-new character until then. The addon now says so once in chat for a new character, and the World Map reads "WoW is on a new character · /reload once in game so the app can link it" instead of a vague "not live". A live frame from another saved character says to switch characters.
- Live frames streamed into an open World Map now respect the character match too (previously only the initial map build checked it).
- App/lock, TOC and capture metadata align at 0.16.3 preview. **1.0 remains held.**

## 0.16.2 — a live arrow you can see on real maps, 2026-11-12

- The live arrow on the World Map and radar is now a bright blue arrow on a dark disc (red in combat), with a blue trail, so it stands out on the game's warm, gold zone art. The old gold arrow blended into it.
- Live frames bind only to a character whose live key was read from the addon's saved data; an unknown key no longer falls back to accepting the frame.
- App/lock, TOC and capture metadata align at 0.16.2 preview. **1.0 remains held.**

## 0.16.1 — live position shows in the app, 2026-11-11

- Fixed: the World Map arrow, "● Live" status and the companion's live context ignored every live frame from a real character. The app stores characters under a private digest of the game id, but compared it with the addon's live key (a hash of the raw id), so they never matched. The live key is now learned while reading the addon's saved data; frames from another character are still dropped.
- App/lock, TOC and capture metadata align at 0.16.1 preview. **1.0 remains held.**

## 0.16.0 — real zone maps from your game, live link on by default, 2026-11-11

- World Map and radar now show each zone's real map art, read from the player's own WoW Forever installation (local storage, DB2 map tables, BLP textures) with every explored-area overlay, composed once per game build into a local cache. Nothing is bundled, uploaded or redistributed; the procedural parchment remains the fallback when the game isn't connected or a zone has no art.
- Radar keeps the map's true proportions so terrain and pins line up.
- The live game link is on by default for new installs and every character (an explicit off is remembered); the addon explains the top-left strip once in chat.
- World Map says why your position is not live (WoW minimized, window covered, link off, game not running), clears a stale live arrow, and puts the "last saved" label on a readable plate.
- App/lock, TOC and capture metadata align at 0.16.0 preview. **1.0 remains held.**

## 0.15.1 — pop-out radar, 2026-11-11

- Always-on-top radar window around the live position with nearby pins and a tracked World Map target (direction, distance band, rim arrow); isolated preload/IPC; combat pauses details.
- App/lock, TOC and capture metadata align at 0.15.1 preview. **1.0 remains held.**

## 0.15.0 — World Map, in-game finder and Instance Atlas, 2026-11-11

- World Map page: original parchment cartography with the live arrow, trail and remembered paths; quest, flight, trainer, vendor, herb, ore and personal-find pins with clustering; "Near you"; cross-zone Find; waypoint copy.
- In-game `/bf find` (compiled offline finder, about 900 places) and `/bf way` native waypoints with super-tracking. Managed addon set is now fourteen files.
- Instance Atlas: classic-era baseline plus observed Forever encounters (bundled, CC BY 4.0), difficulty colours for your level, linked quests, entrance waypoints and a World Map deep link.
- App/lock, TOC and capture metadata align at 0.15.0 preview. **1.0 remains held.**

## 0.14.1 — first published tool-using AI and live game link preview, 2026-11-11

- Live-link UI check verifies the Companion side panel line by content, because narrow CI windows hide that panel. No app change. The unpublished 0.14.0 tag is preserved.
- App/lock, TOC and capture metadata align at 0.14.1 preview.

## 0.14.0 — tool-using AI and live game link, 2026-11-11

- AI questions can call seven bounded, read-only local lookups (NPCs, quests with objective NPC locations, items/vendors, travel, approved character, live state, waypoint command) across every provider transport, with a lookup trail on each answer. Models that reject tools get one plain retry on the same provider and model.
- Optional live game link: `/bf live on` draws a calibrated 40-cell status strip; the desktop reads only that strip (about 2 Hz) to know current position, facing, level, target, tracked quest, XP and bag space. Combat freezes details; protected client values stay unknown. No input, memory reads, screenshots or network.
- Verified in the real Forever client: fixed protected-value arithmetic and quest log return handling found during the hands-on check; added `/bf live status` diagnostics.
- Managed addon set is now thirteen files. New gates `test:companion-tools` and `test:live-link`. App/lock, TOC and capture metadata align at 0.14.0 preview. **1.0 remains held.**

## 0.13.7 — packaged validation shutdown and cleanup, 2026-11-11

- Preserve the unpublished 0.13.6 tag, notes and failed receipt. Its packaged application passed startup/restart, 133 reviewed byte matches, SDK loading and twelve-file addon install/readback/repair, then Windows blocked deletion of the disposable test executable.
- Wait for both application shutdown and the exact launched child process to close before restarting or removing the disposable packaged fixture. Revalidate its resolved TEMP parent and owned basename before copying/removing; no installed application or unrelated process is targeted.
- Retry transient Windows sharing/executable locks within one bounded removal budget, and keep stubborn locks or shutdown errors as test failures. The final packaged PASS line now prints only after successful cleanup; all functional acceptance assertions remain intact.
- Align app/lock, addon TOC, emitted capture and current documentation at 0.13.7 preview. No product behavior, dependency, data, game protocol, provider, audio or updater-trust changes beyond version metadata. **1.0 remains held for Frank's hands-on acceptance**; normal CI/build/publication and installed-updater proof remain separate gates.

## 0.13.6 — saved-character preview compatibility, 2026-11-11

- Restore read-only public context previews for an explicitly named stored character while another character is selected. The 0.13.5 candidate failed this existing Company backend contract during Windows validation and was not published; its tag, notes and failed receipts remain unchanged.
- Keep volatile location reports and the current question's report scoped to the selected character. Other-character previews show only that character's approved saved facts, without changing selection, conversation, memory or provider state. Null/omitted profile IDs still resolve to the selected character.
- Preserve strict current-character requirements for sending questions and using memory, the existing public-field allowlist, sharing opt-out and preview/send parity. Add a real-service regression covering retained and draft reports across both preview scopes.
- Carry forward local sourced NPC guidance, conservative current-location reports, cross-tier NPC identity reconciliation, complete-point city checks and connection timing fixes. No dependency, protocol, authentication, audio or update-trust change.
- App/lock, addon TOC, emitted capture and current documentation align at 0.13.6 preview. Windows CI, publication and authenticated installed-updater evidence remain separate gates; **1.0 remains held for Frank's hands-on acceptance**.

## 0.13.5 — local NPC guidance, current-location context and connection timing, 2026-11-11

- Keep Connection checks, optional activation and setup checks in the player's current open or closed state through status paints of the same screen. Preserve focused disclosure summaries; changing screen, character, setup session, folder or journal replacement retires the old choice.
- Bind setup navigation/Refresh checks to their exact physical renderer actions. Wait for the renamed plan's unique current card, exact new Delete label and natural Tab focus after the guarded paint.
- Answer recognized NPC names/IDs locally with compatible observed-build evidence first and a separately pinned CC BY 4.0 historical reference of 616 NPCs / 758 points. Keep build, per-NPC lastSeen and approximate/non-live qualifications; ambiguity and unavailable evidence never become guessed coordinates.
- Prioritize explicit current first-person player reports over old saved locations for AI planning, with shared preview/provider projection and bounded volatile scope. NPC city premises, quotes and historical memory do not report current location; sharing opt-out and cancellation stay intact.
- Preserve private journals, held-input ownership, write-count assertions and original timeouts. No dependency, game protocol, provider-authentication, audio or updater-trust changes. Existing quest data remains separately pinned.
- App/lock, addon TOC and emitted capture metadata align at 0.13.5 preview. Source preparation is not publication or installed-upgrade proof; **1.0 remains held for Frank's hands-on acceptance**.

## 0.13.4 — remaining preview validation and compact Party correction, 2026-11-11

- The 0.13.3 candidate passed voice validation, then failed before publication because the travel fixture expected assistant-history counts to grow across a deliberate sharing reset. Earlier failed tags, notes and evidence remain unchanged.
- Travel acceptance binds each actual main request and terminal result to its current renderer generation, prompt, profile, sharing choice and new reply/recovery identity. Support acceptance uses the current Adventure / Next step breadcrumb. No privacy, cancellation or ownership assertion was removed.
- Party keeps its first manual action inside the actual 984×635 viewport by compacting only its navigation/setup chrome. Existing artwork, role controls and readable labels remain; narrow native 200% layouts retain unclipped identity and scrollable actions.
- Audited all remaining source workflow commands from travel through character guidance; corrected the two concrete later blockers and retained their full gates. No dependency, data, schema, protocol, provider or updater-trust change.
- Package/lock, TOC and actual emitted capture are 0.13.4 preview. Installed 0.12.3 can update directly once published; 1.0 remains held for hands-on acceptance.

## 0.13.3 — Voice validation acknowledgement, 2026-11-11

- The 0.13.2 candidate passed Map validation, then failed the voice/memory smoke before publication. Its fixture released held readiness after a physical disclosure click before the queued native cancellation handler was acknowledged. All failed tags, historical notes and evidence remain unchanged.
- Voice smoke now observes native disclosure toggles, main cancellation and stopped state before releasing held readiness, then asserts exact speech-request, command and worker counts remain unchanged. Active/error folding, capability rejection and draft disclosure checks retain their privacy/cancellation assertions. Plan reading explicitly opens the existing folded quest-plan and Voice tools.
- The shared test navigation helper acknowledges native toggle delivery; fresh evidence folders preserve prior captures. No product renderer, audio service, dependency, data, schema, protocol or timeout change.
- Package/lock, TOC and emitted capture are aligned at 0.13.3 preview. Installed 0.12.3 can update directly once published; 1.0 remains held for hands-on acceptance.

## 0.13.2 — Map validation acknowledgement, 2026-11-11

- The 0.13.1 candidate passed the full unit suite, then failed the actual Map smoke gate before publication because the fixture read the dossier before its guarded paint completed. The 0.13.0/0.13.1 tags, historical notes and evidence remain unchanged.
- Map acceptance now waits for the exact selected public point ID, pressed controls, dossier title and evidence qualification. Pointer and keyboard actions select different points; the later older-reference click receives the same acknowledgement. Disclosure/profile checks also wait for their expected state. All thirteen gates and original assertions remain.
- Reproduced the old failure and passed the full isolated Map smoke with delayed real InteractionGuard callbacks. No renderer/product behavior, dependency, data, schema, protocol, recovery fixture or timeout changes.
- Aligned package/lock, addon TOC and actual emitted capture at 0.13.2 preview for the existing authenticated updater. Installed 0.12.3 can update directly once published; 1.0 remains held for hands-on acceptance.

## 0.13.1 — preview delivery correction, 2026-11-11

- The 0.13.0 candidate failed CI before publication. Its tag and evidence remain unchanged; this patch prepares the same reviewed features for the normal authenticated preview updater. Installed 0.12.3 can update directly once published.
- Corrected recovery fault-injection fixtures to use native Windows canonical paths, including genuine 8.3 temporary roots, with explicit proof that crash/promotion/cleanup injections execute. Production path guards and rollback/crash assertions remain unchanged.
- Replaced 140 full gathering-fixture replays with validated persisted history derived from an actual collected record plus real cap-crossing interactions. Exact 128 retention, oldest eviction, newest 64 export, deduplication, paused/unavailable login and clear remain checked; the 20-second deadline is unchanged.
- Aligned package/lock, TOC and emitted capture version at 0.13.1 preview. No product feature, dependency, data, schema, protocol or signing-trust change. 1.0 remains held for hands-on acceptance.

## 0.13.0 — installed Proactive Adventure preview, 2026-11-11

- Delivers the reviewed local series through the existing authenticated preview updater: proactive native/last-saved desktop Compass, one Professions workshop, native BF Layers and last-saved desktop Map, five-section sidebar, reliable conversation, sourced travel, diagnostics and recovery. Earlier local-review entries below remain historical evidence.
- Adds separate qualified acquisition/insights/travel references with explicit older-build, faction, partial-coverage and approximate-standing-point limits; no game automation, automatic AI or expanded sharing consent.
- Aligns package/lock, addon TOC and actual emitted capture version at 0.13.0. Setup/repair owns twelve files and preserves foreign files. No dependency, schema, protocol or game-build change.
- Requires acquisition validation plus Compass/Profession/Map acceptance in validation and tagged publication. Existing tests and Ed25519 updater trust remain required.
- 1.0 stays held. Real client rendering/gathering/performance, live providers/audio, clean-machine and actual installed upgrade acceptance remain separate owner checks. Publication and authenticated public-download results are recorded separately from this source preparation.

## Unreleased local review — proactive Compass, 2026-11-11

- Added local native and last-saved desktop recommendations for bags, quests, qualified craft attempts and observed profession rank caps, with independent Adventure/Quests/Professions goals.
- Added quiet signature-based native dismissal, guarded current-character callbacks and optional working quest details. Unknown, partial or stale material supply cannot claim readiness; individually valid learned recipes remain useful in partial observed catalogs.
- Added the sixth owned addon module with install/repair coverage, strict read-only desktop IPC and a graphical Adventure coach using existing art and five-section navigation.
- No capture/reference schema, public data pack, native command, provider or version change. Source remains 0.12.3; 1.0 and owner in-client acceptance are held. No release or installer was run.

## 0.12.3 — combined preview checkpoint, 2026-11-09

- Hardened idle fixture selection preparation against real refreshes replacing a previously resolved element. Original current-field text/focus/caret and intentional held-node checks remain; the 0.12.2 app release was cancelled before publication and its tag is preserved.

- Repaired the Quest Guide test's generic-heading wait so chain assertions follow the selected quest's completed detail. The 0.12.1 production workflow stopped before publication; its tag is also preserved.

- Corrected a Preparation retry test that inspected retained old material cards before the genuine read/paint completed. The focus assertion remains; delayed replies and newer deliberate focus receive explicit coverage.
- The 0.12.0 candidate was not published: its release was cancelled when a tag validation exposed this fixture race. Its tag is preserved. The combined public checkpoint is 0.12.3, with unchanged feature scope and update-signing trust.

- Delivered the Adventure Director, Preparation, optional Windows voice/private memory and Party milestones as one update, with 1.0 held for owner acceptance.
- Added an illustrated class/faction Quest Guide atlas, explicit reported chain links, observed reward and source-qualified destination panels, visible unknowns and readable compact controls.
- Refreshed compatible licensed Forever observations through November 9 and separately compiled historical seller facts with strict build/faction/date/partial-inventory qualifiers. Older same-build caches no longer hide a newer bundle.
- Added guarded map-specific/current quest-area observations, preserving direct points and clear area qualification without map-opening or gameplay input.
- Added deliberate portable plan preview/export/import, new manual unassigned imports and explicit selected-supply AI question drafts; no automatic sharing or inference.
- Preserved keyboard/native-control focus, drafts, queued saves and error ownership across source/character/navigation/reset/import changes. See the release notes and validation evidence for scope and measured limits.

## 0.11.0 — development milestone, 2026-11-09

- Added optional fixed local Windows speech, visible hold/release draft input, explicit reading/Stop and typed fallback with bounded process/protocol ownership.
- Added reviewed main-owned per-character saved exchanges, separate per-question selection/preview parity across providers, and memory exclusion from backups/replacement import.
- Preserved context, privacy and stale-effect boundaries; real microphone/voice quality remains owner-led acceptance. Delivered publicly with 0.12.


## 0.10.0 — development milestone, 2026-11-09

- Added a graphical Preparation workshop using observed owned professions, learned recipes and carried materials, with per-character recipe/batch preferences and source dates.
- Added exact shortfalls only for complete applicable bag observations; partial/unknown quantities remain explicit and other characters are never silently pooled.
- Added deliberate atomic manual shopping checklists in Company, without crafting, purchases, transfer or invented quest proof.
- Added guarded native collectors and dated caches, plus deep snapshot reload and both byte/node export budgeting that preserves collected characters before optional workshop detail.
- Preserved dirty input, held controls, native dropdown readability and compact navigation. Public delivery remains combined into the 0.12.3 checkpoint.


## 0.9.0 — development milestone, 2026-11-09

- Added explained Adventure Director choices and one-click tracked Company sessions, ranking all bounded eligible quests before the visible cap.
- Added native current-map/zone and level-aware ranking with factual reasons, qualified source labels and unknown-objective fallbacks.
- Preserved held mouse/keyboard/native-control actions and disclosure focus across queued updates with a shared renderer interaction guard.
- Private goals remain local; no automatic AI, gameplay actions or new reference data. Combined public delivery is the 0.12.3 checkpoint.


## 0.8.0 — 2026-11-09

- Added Company, a saved-character overview with source-labelled ready turn-ins, private goals and known preparation facts, preserving deliberate selection/follow behavior and class/faction artwork.
- Added local cross-character journeys and editable quest-session/dungeon-preparation checklists, with bounded migration, autosave, backup/restore and orphaned-character handling.
- Linked steps to observed saved quests and retained new compatible completion evidence without treating ready objectives, disappearance, historical repeatable completion or missing data as a new turn-in.
- Preserved private journey contents outside automatic AI context and protected game-owned evidence from ordinary form saves.
- Added a quiet live native bag-space cue from existing supported observations, with unavailable/zero-capacity, combat, character/session and layout guards. No gameplay automation, new data source or AI charge is introduced.

## 0.7.0 — 2026-11-09

- Added a bounded pure native quest planner and offline, source-labelled Lua reference compilation. Current out-of-combat game observations update native guidance without routine reloads or desktop AI.
- Expanded Adventure Compass with per-character focus/session preferences, compact current steps, explicit guarded waypoint action and reserved source/phase labels. Combat hides it; lifecycle generations prevent old timers or actions crossing character sessions.
- Prepared five managed addon files with staging/readback, module-first/loader-last commit and bounded application rollback; unrelated files remain untouched.
- Added runtime-aware setup and explicit validated client launch, safe unknown-status fallback, single-install automatic preparation and clear multiple/no-install choices. No initial desktop snapshot or AI connection is required to enter a prepared companion.
- Combined valid account exports with per-character timestamp guards, stable identity and partial/capacity reporting. Re-enabling following can apply the current connection's known saved active character immediately without a new save; private journals and deliberate selection remain protected.
- Clarified native live guidance versus last-saved desktop/AI context and removed routine level/zone reload nags. See docs/LIVING-COMPANION.md, docs/releases/0.7.0.md and docs/VALIDATION.md for activation, evidence and limits.

## 0.6.1 — 2026-11-09

- Gave native dropdown options explicit dark backgrounds, readable text and a clear selection state across the app.
- Repaired populated rosters with an empty active selection so the dashboard and character selector agree, preserving deliberate choices and follow preferences.
- Prevented pre-login addon events from overwriting a saved roster before restoration. Preserved the latest prepared export during logout and ignored teardown events until login; world entry refreshes observations.
- Added synthetic lifecycle/selection regressions for multi-character capture and complete saved progress. See docs/releases/0.6.1.md for activation and acceptance limits.

## 0.6.0 — 2026-11-09

- Added a bundled, separately licensed live-Forever reference pack with exact-ID/build lookup, reported quest links, NPC/objective observations, listed rewards and source provenance. Coverage is partial; reference-only cache records do not establish playability or every prerequisite.
- Added local Quest Guide and automatic reference enrichment for saved character plans. Supported complete completion-ID observations allow bounded follow-up candidates with explicit availability uncertainty. No AI connection is required for reference browsing or local planning.
- Added optional client build, locale, capture version and objective metadata through guarded public addon APIs. Completed quest ID sets remain local; all provider routes share a bounded approved reference context and matching preview.
- Added player-controlled numeric waypoint commands with build, quest-phase, combat and public-API checks. BF never moves, targets, fights, interacts, opens game maps automatically or forces a reload.
- Added cancellable build-specific public reference checks, offline bundled/last-good fallback, automatic-check controls and data attribution. Whole-build downloads send no character details.
- Fixed update recovery with bounded fresh retries, interrupted-stream handling, sanitized stage diagnostics, safe partial cleanup and Windows cache-path checks. Newer manifest failures no longer appear as up-to-date; verified older installers remain preserved. Retry and official Releases recovery stay available without weakening signature/hash/size checks.
- See docs/releases/0.6.0.md and docs/VALIDATION.md for release gates, measured results and remaining live-client/installed-upgrade limits.

## 0.5.0 — 2026-11-09

- Added deterministic source-backed observed-quest guidance, automatic plans and bounded session/focus selection without AI or invented routes.
- Added optional local equipped-item/bag-capacity snapshots with strict validation and graceful public-API failure handling; private journals and provider boundaries preserved.
- Added a character command center, per-character automatic planning preferences, compact status, expanded evidence, and class/faction visual polish. Removed the repeated successful-setup banner.
- Added fixed native capture diagnostics and real Electron command-center acceptance coverage. See docs/releases/0.5.0.md for scope and verification limits.

## 0.4.1 — 2026-11-08

- Made Adventure Compass use native WoW dialog artwork and close controls, title dragging, a separate collapse button, compact content sizing and visible hide/show instructions. Position/visibility/collapse persist per character after the updated saved-variable declaration loads.

- Fixed character capture aborting when public class/race/faction APIs return multiple values. This left Adventure Compass waiting and the desktop without a snapshot.
- Lua runtime tests now use realistic multi-return player APIs and reject interpreter stderr even when the interpreter reports exit status zero.

## 0.4.0 — 2026-11-08

- Added first-run/migration companion setup, bounded Forever discovery and fallback folder selection, automatic three-file addon preparation/readback/repair, clear phases and next actions.
- Fixed packaged addon resource placement after a shipped-bundle regression escaped source-only tests; packaged installation/readback is now a required release check.
- Added a local quest/objective/ready-turn-in/XP dashboard and optional draggable/collapsible in-game Adventure Compass, hidden during combat. Desktop snapshots still require voluntary reload/logout.
- Added actual public-API waypoints, up to 25 observed recent turn-ins and optional bounded completed-count; no complete historical quest-name or optimal-route claims.
- Expanded bounded approved public AI context with preview/opt-out; private notes/goals/identifiers stay excluded. Public game race/faction are accepted independently without a fixed race whitelist.
- Added automatic settings/model/profile/note saving, encrypted key saving on blur, retryable status, Enter-to-send and Shift+Enter newline with composition handling. No background inference.
- Added sculpted SVG/CSS controls, gems/runes, ambient motion and reduced-motion/hidden-window handling while retaining original artwork.
- Preserved schema-version-1 optional-field compatibility, stable character edit targets and journals across snapshot imports. Added setup/autosave checks to CI. See docs/releases/0.4.0.md and docs/VALIDATION.md for evidence and limits.

## 0.3.0 preview — 2026-11-08

- Added optional Game Connection with guarded one-click addon installation and five-second saved-snapshot checks. WoW saves on `/reload` or logout, not continuously. Imported roster updates preserve notes/goals; only visited characters are known.
- Added last-played following by default; deliberate profile selection pauses following until re-enabled.
- Added provider/auth-specific model discovery and separate Ollama Cloud native chat with its own key. Catalog requests do not run inference or prove every plan entitlement; failures preserve the selection without paid fallback.
- Made the companion a permanent WoW Forever specialist with local off-topic gating, shared provider policy, saved-context preview and persistent opt-out. Public active-character context now defaults on; private notes/goals and source identifiers remain excluded.
- Expanded graphical roster and planning presentation with nine original class portraits and Alliance/Horde environments, with neutral fallback.
- Retained signed automatic update integrity. Windows Authenticode, real-game acceptance and live subscription acceptance remain separate gates. This entry records implementation, not publication.

## 0.2.0 — 2026-11-08

- Original painted fantasy scenery, dimensional companion medallion, bronze/leather frames, parchment journal and bundled Cinzel/Source Sans 3 typography.
- Automatic authenticated Windows release checks/downloads, install-on-exit, restart-now, manual checks and persistent preferences. Source builds never automatically check or execute installers; 0.1.0 requires one manual upgrade.
- Pinned Ed25519 update manifests, SHA256/size and repository/version binding, bounded downloads, cache revalidation, cancellation/reset protection and tag-triggered signed release publication.
- Updater, signing and UI preference tests; existing profile and provider privacy defaults preserved.
- Clarified Grok inference-isolation work and next acceptance/model-discovery/addon milestones.

## 0.1.0 preview — 2026-11-08

- Introduced Backstage Forever from Backstage Coding, designed by Frank Arena.
- Added a Windows desktop foundation for manually maintained characters, goals and notes, optional AI, provider settings and local data controls.
- Added Ollama, OpenAI, Anthropic and xAI adapter protocols with fixture-based verification; no live cloud certification is claimed.
- Added an experimental out-of-combat manual-copy addon prototype with a required verified interface placeholder. No game files were installed or changed.
- Added beginner setup, provider, privacy, compatibility and manual release instructions.

Preview limitations: unsigned installer and clean-machine/upgrade checks pending; Frank confirmed the public MIT repository farena-ai/Backstage-Forever; addon client/API compatibility unverified; no live bridge or automatic updater. See docs/VALIDATION.md for measured results rather than treating this feature list as an acceptance certificate.

- Added explicit ChatGPT browser subscription authentication and an app-private official Claude Code subscription transport with fixture tests. Real consent/inference acceptance remains pending; xAI API is available while Grok subscription tools/hooks isolation is reviewed.
