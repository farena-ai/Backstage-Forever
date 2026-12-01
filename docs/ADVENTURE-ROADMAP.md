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
| Adventure Director | Uses a matching complete live quest log, including logs up to 60 entries. Prioritizes the shared next quest when it belongs to the session choices and identifies saved objective details. Tracking requires matching saved choices. | Verify native turn-ins, zone changes and switching on actual Forever characters. Exercise session intents across questing, professions and travel. |
| Field Watch | Local opt-in watches for ready quests, class trainers and Workshop materials. Material matches show dated historical observations. | Validate actual trainer and material results on both factions and extend coverage where reviewed data supports it. |
| Living Atlas | Per-character opt-in World Map history, visited-zone picker, saved replay and clear action. Time gaps, interrupted observations and zone hops divide the trace into segments. | Verify native capture on a real session and finish the broader journal and discovery timeline integration. |
| Discovery Mode | Director quest cards reveal the hint, same-map bearing and qualified target separately. Changing the target requires a fresh reveal. | Expand curated routes and verify spoiler settings across travel, Map and Companion. |
| What-if planning | Compares two Director quest choices using observed phase, map evidence and reviewed prerequisites. | Add verified route, profession and session trade-offs beyond the Director's quest choices. |
| Guild Expeditions | Received run packs support a role, filtered duties, private checklist and voluntary local readiness. Revised packs require reconfirmation. | Add explicitly shared readiness and participant recaps on the live guild board. Verify two-member visibility and unlinking. |
| Rehearse this run | Instance Atlas opens an offline role drill. Reviewed Classic cues carry their source label and unreviewed encounters show their coverage status. The official Atlas briefings cover the nine new Forever dungeons independently of encounter sightings. | Add reviewed Forever encounter material for more dungeon and role combinations. |
| Something changed | Pinned quest notices match an exact quest ID, character and date. The first set uses thirteen changes in Blizzard's [November Forever hotfix notes](https://news.blizzard.com/en-us/article/24315281/wow-forever-hotfixes-november-25-2026). | Expand reviewed goal coverage to profession, reputation and route changes and verify the affected workflows on supported game builds. |

The core-track release gates remain open for wider verified quest, NPC, travel and lore coverage, native WoW acceptance, guild sharing, visual/accessibility review and installation/update validation. There is no release tag for this checkpoint.
