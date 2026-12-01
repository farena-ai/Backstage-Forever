# Backstage Forever next release roadmap

The next release combines the existing product roadmap with eight new adventure features. Reuse the current views and character store. Every feature should have a clear first action and work without an AI provider wherever its data and rules permit.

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

The core-track release gates remain open for wider verified quest, NPC, travel and lore coverage, native WoW acceptance, guild sharing, visual/accessibility review and installation/update validation. There is no release tag for this checkpoint.
