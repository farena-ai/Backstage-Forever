# Backstage Forever living companion roadmap

This plan builds on the [adventure roadmap](ADVENTURE-ROADMAP.md). Versions after 2.6 are planning targets. See the [Living Guide walkthrough](LIVING-GUIDE.md) for the current development build. Keep every decision usable offline wherever local evidence permits. Never move a character, accept a quest, send chat, spend money, or invoke paid AI on the player's behalf.

## 2.1 · The Living Companion

1. Illustrated Now scene using zone artwork, class and faction identity and existing pinned priorities.
2. Recognize questing, ready hand-ins, travel by mount, capital visits, reported profession milestones, combat, death, rest, AFK, instance entry, level changes and full bags from available signals.
3. Prioritize immediate conditions, imminent commitments, departure, readiness and contextual tips while preserving the player's route.
4. Before you leave requires a ready quest, recorded hand-in, same map and repeated movement away. Map fractions are proximity hints, not path distance.
5. After an interruption, offer the same task if it is still active. The session cue expires after one minute. Existing route checkpoints cover restarts.
6. After five minutes of local movement without a tracked milestone, offer quest help. Incomplete item counts are possible.
7. Emphasize the current destination or departure hand-in on the map. Keep hidden layers and Discovery preferences intact.
8. Local observations for the current character appear without a provider call.
9. Contextual Now shortcuts surface the quest log, zone suggestions and class training.
10. Coalesce overlapping refreshes, discard stale character results and expire short-lived tips. Honor reduced motion.

## 2.2 · Adventure intelligence

- Predict the effect of finishing objectives and chain successors, combine errands, training, repairs, vendor supplies, flight discoveries, profession stops and reputation into one preview.
- Extend departure checks to pickups, stock and training. Offer a saved route back, estimated time and backtracking avoided only when measured. Account for time left, dismissals and explicit pins.
- Recognize sustained gathering from actual gathering evidence, group changes and changing activities. Save a return point for arbitrary diversions, and support a next-login and long-absence briefing.
- Extend stuck hints to repeat deaths, verified prerequisites, creature sources and wrong destinations. Test interrupted logs, mixed goals and no evidence. No automatic route hijacking.

2.2 ships a conditional quest outlook, proximity checks, session return points and an optional stops preview. Travel time and backtracking savings remain deferred until there are measured routes. Shared progress requires the cooperation signal. Saved gathering records cannot confirm live spawns.

## 2.3 · Living World

- Adaptive map layers for leveling bands, quests, class trainers, gathering skill, reputation, crafting, exploration and dungeon prerequisites. Retain manual overrides. Distinguish observed objects, personal history, community reports and reference points.
- Animated route trails and completion, zone transitions, directional connections, zoom-aware labels, illustrated NPC cards and destination previews.
- Personal world memory and ghost trails. Compare previous, most productive and recommended gathering routes. Offer history deletion and explicit retention controls. No spawn promises.

2.3 highlights visible pins without overriding layer choices. Compare the latest visit with the most nearby recorded finds among the last twelve visits in the zone. Suggested connections use saved skill and map coordinates. They cannot establish terrain, yield or current spawns. History stays opt-in and local.

## 2.4 · Personal Companion

- Optional on-device learning of solo and group preferences, pacing, session length, exploration, grinding, detours and preferred professions. Explain, reset and disable per character.
- Quiet, Guide, Adventurer and Veteran commentary settings, with duplicate suppression, combat silence and configurable interruptions. Keep Explorer and Veteran preferences compatible.
- Evidence-first answer cards with NPC portraits and item icons, validated route links and separate live, saved, verified reference, personal, community and predicted facts. Require explicit consent before sending context.

2.4 uses explicit solo selections, shared quest signals and XP samples as clues. Local learning is optional. Saved patterns never go to a model. The desktop commentary setting leaves addon modes unchanged.

## 2.5 · Character intelligence

2.5.0 · Character Intelligence

- Now, World Map and local Companion answers use the same next action and distinguish the source of the position from the source of the quest log. Recheck the current stop before navigating.
- Before you go uses the selected character's stat weights, matching client items, saved bags, quest rewards, profession plan and training outlook. It presents one suggestion first and up to two more on request. No equipment changes or purchases are automatic.
- Use personal herb and mining finds only on the same map within 0.04 normalized map units of a documented stop. A recorded gathering position is approximate. Its distance is a map comparison and says nothing about walkability or spawn status.
- For this panel use saves and bag observations under seven days old for gear, profession observations under seven days old for gathering, and recorded finds under thirty days old. Keep optional errands quiet during wrap-up. Require a fresh observation before declaring a shortage resolved.
- Reproduce the desktop handoff with `node scripts/site-screenshots.cjs work/character25 --shots scripts/character-preparation-shots.cjs --size 1330x870`. The fixture checks a personal find and switches to a different faction.

Windows candidate scope below. Verify live character switching, trainer observations and bag changes in WoW before public release.

- Forecast XP from the current session and chosen play time. Favor documented hand-ins for a recent unfinished reputation goal when stops are comparable.

- Explain gear and loadout comparisons with player weights, class goals, quest rewards, crafting and upcoming options.
- Connect profession trees, inventory, vendor supplies, recipe progression, trainer timing and shopping lists. Only decrement needs from new observations. Show reputation opportunities alongside existing goals.
- Opt-in alt inventory and profession comparisons with owner and save age. Build illustrated class sheets and crafting views.

## 2.6 · Social intelligence

2.6.0 baseline

- Plans → Party offers a private invitation for 15, 30, 45 or 60 minutes. The player chooses an activity or explicitly selects an unfinished quest from the live preview. The quest drops out on loss of the current character’s live log. Copying never sends chat.
- The existing opt-in board suggests one group requesting the player’s chosen role within five player levels. It favors the closest level, then the freshest opening. This compares players and does not verify dungeon access. Review the whisper before copying it.
- The existing opt-in Party Guide can share up to three overlapping quests with the desktop using only quest IDs, completion flags and counts. Now and World Map recheck each stop against the live log. A member who is ready waits for the others before group turn-in guidance appears.
- Start team-up keeps an agreed activity, timer and personal checklist in memory across Party, Now and World Map. Mentor and learner prompts differ. Each player controls their own checklist. Leaving the character ends the reminder.
- Workshop can draft a request for exact shortfalls after planned crafts. Each line fits 240 UTF-8 bytes. No request goes to the board or another player automatically.
- Keep discovery within existing consent boundaries. No new network calls or public profiles for local matching.

- The party leader can share an ordered route of up to three locally verifiable quests with /bf party route on. Followers must opt in. Membership changes, stale reports and personal pins take precedence.
- Mentor offers and requests use the moderated 20-minute board. Optional zone watching compares results against the active live log locally. Material tracking compares complete saved counts for 30 minutes. The private recap counts observed progress only.
- Deploy the backward-compatible community-server update before distributing the desktop. Test a two-client party, leader transfer, mixed addon versions and a real trade before claiming field verification.

Future extensions

- Opt-in matching by quest, approximate area, level, activity and available time. Temporary partnerships for new players, mentors, dungeon runs, exploration and gathering.
- Shared objective intersections, cooperative crafting requests and voluntary shared routes. Include expiration, revocation, blocking and reporting before discovery opens. Keep precise location private by default.

## Living Guide development build

- The local guide ranks time-sensitive decisions from the current plan, live quest evidence, shared progress, materials, class preparation, reputation and saved account goals. Now, World Map and Companion use the same receipt. Mini Now uses the same decision logic.
- Added the in-game reminder, progressive exact-quest help, documented approaches, nearby hand-in checks and reserved-material hints. Live objective completions retire a stale saved marker. Confirmed prerequisites can remove unsuitable pickup suggestions.
- Session features include a local chronicle, challenges, personal bests with learning enabled, a counts-only recap, optional trail comparison, alternate plans and a five-section sidebar.
- Outstanding field validation covers the installed addon and multiple players, physical controllers and display changes. Larger extensions include multi-zone route planning, opt-in public bounty matching and moderation, broader verified observations between builds, and persistent illustrated quest chapters. No new public service is deployed by this build.

## 2.7 · Living overlay

- Compact contextual route and objective cards, automatic quiet periods, illustrated in-game guidance and accessible keyboard shortcuts. Keep instructions visible without obscuring combat.
- Test multi-monitor scaling, controller and keyboard focus, overlay recovery and reduced motion. Respect supported addon APIs and never automate game input.

## 2.8 · Adventure Chronicle

- Illustrated quest chapters and branching chains, discoveries, session highlights, personal achievements, medal displays, collectible milestones and optional animated unlocks.
- Local replay and a preview of any export. Exclude private notes and identifiers unless deliberately selected.

## 3.0 · Unified experience

- One character-scoped activity history, evidence and attention policy across every screen. Evaluate usefulness with representative players, time to first helpful suggestion, repeated advice and recovery from link loss.
- Finish contextual sidebar grouping and beginner settings, optional ambient particles, light and fog, faction and class frames, high-resolution art, readable menus, loading and hover transitions.
- Require small-window, high-DPI, translated UI, keyboard, contrast, reduced-motion and idle CPU checks. Suspend decorative work when minimized. Retain the signed installer and stable updater checks for each Windows release.
