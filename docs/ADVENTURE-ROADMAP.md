# Backstage Forever next release roadmap

## 1.30.0 candidate

| Area | Player workflow |
| --- | --- |
| Live decisions | Now, World Map, and Companion use the same character-scoped evidence to show an alternate set of stops and the current plan. A preview opens numbered stops. Dismissing it keeps the original plan. A short wrap-up reduces the itinerary to one stop. |
| Character campaigns | On the horizon uses observed profession and roster data to explain shortages, intermediate crafts, eligible alt stock, savings and Legacy milestones. Plans can save a dungeon, date, character and role, with preparation visible on Now and Companion. |
| Map and exploration | Focus on my plan filters known stops and matching supplies. Living Atlas keeps private landmarks. Adventure replay groups recorded observations into illustrated chapters. |
| Group plans | Opt-in Party Guide shares aggregate quest-stage progress with the desktop. The outlook can open a verified live objective or hand-in for the current character without replacing their expedition. Guild rallies can use an exact officer-approved map point and highlight changes before mapping a new point. |
| Addon management | Game Connection verifies and updates the official Questie and GatherMate2 packages on supported Windows clients. QuestieDB can clarify a receiver in Compass. GatherMate2 observations remain historical. Explicit native waypoints can use TomTom where installed. |
| Companion and travel | Live-target and detour questions stay local. Answer review prepares a single editable excerpt for support. Repeated observed flights can refine the time shown for the same directed route. |

Post-release live acceptance covers Forever movement and character switching, partner addons in the native client, and a two-client party and guild session. The wider plan still includes calibrated walking and mounted travel, verified floor and entrance routing, more quest-choice and collection evidence, independently published signed reference data, and richer opt-in group replanning. Treat game caveats and publisher compatibility as data to verify before surfacing them to players.

The live expedition and five follow-on workflows shipped in 1.29.13. The 1.29.14 candidate adds Companion guidance that arrives as the player makes progress.

## Proactive Companion

1. **Live quest hand-in cue.** Show a small cue above the chat when a quest moves from in progress to ready in consecutive complete live logs for the selected character. Use the shared advisor for a verified map action. Keep it local, preserve the chat draft, and let the player dismiss it. Suppress cues in Discovery Mode and start fresh when the connection or character changes.
2. **Explain expedition changes.** When a confirmed turn-in advances an expedition, show what just finished and why the next stop was chosen. Use the shared route decision and preserve explicit pins and saved-state labels.
3. **Extend Field Watch with useful opportunities.** Bring opted-in trainer and profession watches into Companion, prioritized by the current zone and the player’s verified or saved skill. Show observation dates for materials and qualify availability.
4. **Broaden Forever evidence.** Build on real questions and repeated gaps in quest hand-ins, NPC locations, and walking routes. Verify new facts against applicable Forever builds and keep source notes available on demand.

For the first milestone, feed the Companion’s existing refresh with the shared leveling advice. Test live progress, initial and reconnect baselines, character switching, unknown destinations, dismissal, and typing through a live cue. Verify the cue and map action with the existing isolated Windows game-bridge fixture.

The candidate includes the turn-in explanation and per-character Nearby Watches. The first evidence expansion adds two directed road itineraries, named Blizzard hotfix answers, and clearer quest hand-in wording for Exploring the Horde. Native WoW checks and wider source coverage continue after this candidate.

### Automatic guidance release plan

| Milestone | Behavior and verification |
| --- | --- |
| Timely suggestion | One shared next step on Now, World Map and Companion. A newly ready quest or a newly nearby verified hand-in can raise the cue. Verify quiet login, multipart logs, combat, character switching, dismissals and the exact map target. |
| Session recovery | Restore an unfinished expedition for its recorded character within its original session. Rebuild directions from current evidence and honor explicit pins. Exercise restart, outdated saves, expiration and profile deletion. |
| Nearby errands | Group other confirmed turn-ins, a relevant trainer and opted-in historical material leads near the shared stop. Keep the group in one zone, cap its length and state evidence and availability. Test mismatched zones and skill limits. |
| Compass in WoW | Use existing supported addon APIs to highlight a current quest action and reveal its evidence or details. Verify combat, visibility, explicit control and unknown destinations in Lua. |
| Forever evidence | Use reviewed Forever records and observed player questions to improve hand-ins, NPC locations and travel. Exercise ambiguity, different builds and gaps in the offline fixtures. |

## Core release scope

| Track | Deliverables and acceptance |
| --- | --- |
| Live character session | Follow WoW through login, character changes, zoning and reconnects. Preserve explicit alt pins. Now, World Map and Companion must agree on identity and action. Label the freshness of location, quest log and other fields independently. Test a newly seen character, disconnect and mismatched saved records. |
| Forever evidence | Expand verified routes, NPCs, quest chains, lore, trainers, gathering and rewards for both factions. Record source, date and applicable build. Test changed builds, unknown destinations, conflicting evidence and unsupported character eligibility. |
| Companion | Resolve everyday questions locally where possible, carry conversation context within the active character, and link answers to the exact map or quest subject. Use provider output to explain qualified facts. Run real player question fixtures, including ambiguous city and NPC names and unavailable travel routes. |
| Now, quests and map | One shared next step, focused map targets, clear route progress, useful nearby objectives and quieter in-game guidance. Test combat restrictions, saved data fallback and precise deep links. |
| Professions, dungeons and guild | Improve material sourcing, recipe and trainer plans, dungeon preparation, loot and group readiness. Keep observed gathering sites distinct from current availability. Validate opt-in guild linking and events with two players. |
| Interface and accessibility | Keep the main navigation tidy. Improve zone/faction/class presentation, readable menus, map layers and responsive layout. Exercise keyboard focus, dark and parchment contrast, reduced motion and long translated labels. |
| Setup, updates and support | Streamline detection, direct the player to the appropriate recovery action and keep update notices prominent with readable release highlights. Verify the signed upgrade from the preceding installed release, addon repair and redacted diagnostics. |
| Platform and privacy | Test Windows and verify each claimed macOS or Linux capability on its native platform. Verify offline and saved-only workflows, privacy switches, bounded storage and cleanup. |

The [expansion backlog](FOREVER-EXPANSION-BACKLOG.md), [leading addon roadmap](LEADING-ADDON-ROADMAP.md), and [All-in-One roadmap](ALL-IN-ONE-ROADMAP.md) retain the detailed work and regression cases for these tracks.

## Adventure features

| Feature | Implementation | Acceptance |
| --- | --- | --- |
| Adventure Director | Extend session intent and ranking using the same actions as Now. Replan on observed progress, character changes or a relevant zone move. Keep a chosen objective visible and explain what changed. | Turning in a quest or switching characters updates the plan. A stale or unrelated observation cannot change the active recommendation. |
| Field Watch | Offer quiet, per-character watches for quest turn-ins, trainers and materials. Evaluate qualified game or source facts locally. | Opt-in only, scoped to the active character and deduplicated. Historical gathering sites never appear as live nodes. |
| Living Atlas | Extend the existing journal and map with personal trails and discoveries. Keep history bounded, private and removable. | Replay shows the character's observed visits. Gaps stay visible and character histories stay separate. |
| Discovery Mode | Offer a hint, a direction and an exact target when data supports each level. Reveal the detail on request. | The first hint hides exact coordinates and named spoilers. A missing location never produces an invented pin. |
| What-if planning | Compare two meaningful session choices using route, eligibility and known prerequisites. | Show one grounded tradeoff for each option and identify unknowns. No fabricated completion times, odds or travel methods. |
| Guild Expeditions | Extend guild events with voluntary roles, readiness, participant checklists and session recap. | Verify two members in different roles, restricted visibility and unlinking. Keep private character data local unless shared. |
| Rehearse this run | Open the offline Practice Lab from a chosen dungeon and role with reviewed encounter material. | Use matching evidence and label unsupported encounters. A rehearsal cannot control the game. |
| Something changed | Check pinned objectives against reviewed build changes and link to the affected goal. | Notify once for a relevant change. A newer build alone does not establish a change to an individual objective. |

## Integration order

1. Give every feature the same character identity, freshness rules and qualified source records. Integrate the Workshop observation map with its historical evidence labels.
2. Build Field Watch, Director comparisons and Discovery Mode on existing quest and route surfaces. Extend the journal, group board and Practice Lab for the other workflows.
3. Expand Forever coverage, finish the interface integration, test the eight features alongside the core tracks, and fix failures before the release candidate.
4. Run the full Windows checks, native smoke tests for supported capabilities, and the [live acceptance checklist](LIVE-T01-ACCEPTANCE.md). Verify the signed installer and preceding updater against the actual candidate before publishing under the [release process](RELEASING.md).

The candidate uses public game APIs and player-controlled game actions. Record planned, implemented, fixture-tested and live-verified work separately. Fixture results cannot establish a native install, live game state, or two-player behavior.

## Implementation checkpoint

| Feature | Available in the development branch | Remaining release work |
| --- | --- | --- |
| Companion dungeon guidance | Exact-title questions about Blizzard’s nine new Forever dungeons use the same reviewed briefing as Instance Atlas. Offline answers cite the preview and include published level ranges and approximate areas. City of Dalaran includes the published attunement starts for both factions. | Verify entrance coordinates, access requirements by build and character eligibility in the client before using the briefings for map pins or personalized preparation. |
| Companion race and lore guidance | Answers Skyborne class eligibility and faction questions from Blizzard’s race preview. Lore lookup lets travel, trainer and leveling questions reach their dedicated flows. | Expand reviewed race and story references as source coverage allows. |
| Adventure Director | Uses a matching complete live quest log, including logs up to 60 entries. Prioritizes the shared next quest when it belongs to the session choices and identifies saved objective details. Tracking requires matching saved choices. | Verify native turn-ins, zone changes and switching on actual Forever characters. Exercise session intents across questing, professions and travel. |
| Field Watch | Local opt-in watches for ready quests, class trainers and Workshop materials. Material matches show dated historical observations. | Validate actual trainer and material results on both factions and extend coverage where reviewed data supports it. |
| Living Atlas | Per-character opt-in World Map history, visited-zone picker, saved replay and clear action. Journey shows recent segments and gaps and opens the corresponding map. | Verify native capture on a real session and expand the journal to other verified discoveries. |
| Discovery Mode | The per-character setting starts Adventure with hints, hides passive quest destinations in World Map, shows travel modes before itineraries and folds the Companion quest preview titles. Direct questions and explicit quest selections still work. | Play through the reveal controls in a native session and extend the underlying source coverage. |
| What-if planning | Director compares two quests. Adventure Coach compares a saved quest with a profession option and shows reviewed, directed travel where available. Discovery Mode hides route details. | Expand reviewed route coverage and verify comparisons against live character sessions. |
| Guild Expeditions | Run packs support role-specific duties and private checklists. Linked members can share or clear event readiness. Officers can separately share counts-only recaps for finished events. | Verify two-member visibility and unlinking with independently installed clients and validate the production service migration. |
| Rehearse this run | Instance Atlas opens an offline role drill. Practice Lab labels reviewed Classic cues and cites dated Blizzard hotfixes for Sneed, Princess Theradras and Shade of the Archmage. Encounter references accompany the simulated drill. | Expand coverage using exact encounter matches and verify applicability in the client. |
| Something changed | Notices match the pinned quest, profession or reputation ID, character, supported patch and date. Travel shows a dated note only on the affected Camp Taurajo to Thunder Bluff flight leg. These records come from Blizzard's [November Forever hotfix notes](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-november-25-2026). | Add more reviewed changes when exact subjects are known and verify affected workflows on supported game builds. |

[v1.29.12](https://github.com/farena-ai/Backstage-Forever/releases/tag/v1.29.12) shipped the earlier adventure features. This branch adds the workflows below. Wider verified quest, NPC, travel and lore coverage and hands-on Forever checks remain active work.

## Live expedition and follow-on features

| Feature | Player experience | Qualification |
| --- | --- | --- |
| Live expedition planner | Start a short route on Now. Follow the same mapped next stop from Now, World Map, and Companion. Quest evidence advances the route as you play. | Match the active character. Label saved fallback and historical repair guidance. Verify objective completion, turn-in, zoning, link loss and recovery, and character switching in Forever. |
| Legacy planner across the roster | Open **Characters → Legacy roster planner**. BF ranks class and crafting candidates from saved evidence and lists all 65 published launch challenges. Assign candidates, confirm unlocks against the game, and compare the published perks per character. | Account-wide earned points and per-character spending are separate local entries. Verify assignment and confirmation in the desktop and check rules against the in-game panel before using spending guidance. |
| Guild rally points and camps | Open a linked guild event’s **Expedition readiness**. Officers can share a meeting point and supplies. Signed-up members can share or clear their own arrival. Saved camp recipe materials appear locally when captured. | Requires the schema 6 guild service. Verify permission, event and rally revisions, two independently installed members and unlinking. Game placement and arrival use player actions. |
| Living resource atlas | Open **World Map → Living resource atlas**. Find historical gathering by saved rank or choose a saved recipe to see known material observations in the zone. | Approximate positions show date and build when the observation supplies them. Unknown eligibility and current availability stay visible. |
| Hands-free field guide | Open **Companion → Voice** and hold **Hold for field guide**. Ask about the shared next stop, a quest hand-in, or a supported route. Open the map from the response. | Requires a supported local Windows recognizer to dictate and a local reading voice for spoken output. The receipt and map action stay in the desktop. |
| Cinematic adventure replay | Open **Characters → Journey → Adventure replay**. Step through recorded trail segments, recent turn-ins, group encounter wins and other milestones. Open an exact saved trail stop on World Map. | Playback preserves observation gaps and uses manual stepping with reduced motion. It reads existing local history. |

## Candidate verification

- The isolated Windows desktop exercised one shared expedition stop and its turn-in transition, a Legacy roster assignment, the historical material labels, the field guide owner check, and reopening a replay’s exact saved point. The community HTTP fixture exercised two linked members, an outsider, an accepted sign-up replacement, a changed rally, an unlink and migration from existing data.
- The unpacked Windows candidate passed outside-checkout startup, restart, offline quest lookup, packaging integrity and addon installation and repair. The hosted guild service and a signed public installer are separate release gates.
- A read-only Windows capture matched an actual saved character and returned a live Silverpine Forest location with 11 quest entries while its saved location still reported Undercity. The isolated desktop compared the shared stop from saved data after the native signal dropped. Native in-game replanning, two installed guild clients on the deployed service, and the signed preceding-version upgrade remain acceptance work.
