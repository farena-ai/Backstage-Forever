# Backstage Forever adventure roadmap

## Connected automation candidate

The desktop starts an untimed plan when it sees the selected character's matching live location and quest log. The shared decision advances across Now, World Map, and Companion. Each character can pause it, pin their own priority, or start a timed expedition. The local checkpoint keeps progress while the link is unavailable. After reconnecting, BF checks for new live progress and confirmed turn-ins from a newer save. Candidate validation uses isolated Windows fixtures.

| Player workflow | Candidate behavior |
| --- | --- |
| Get unstuck | A connection, quest log or quest-location problem has one specific explanation and, when useful, one action. A missing marker never produces a guessed point. Explicit setup can rediscover a moved Forever folder. |
| Put another goal on the same trip | A verified nearby turn-in, a documented training lead, or a recipe supply lead can accompany the current stop. Preview numbered stops on the map or dismiss the suggestion. |
| Finish something in a short session | A nearby confirmed hand-in can be mapped from the automatic plan without starting a timer. Walking time stays unknown when no applicable evidence supports it. |
| Continue a quest chain | A new confirmed live hand-in can advance to its documented successor when that quest is already in the matching live log and the stop is in the current zone. Pins stay first. |
| Return to a character | A short local recap explains newly ready quests, confirmed turn-ins and a meaningful next-stop change. It is dismissible and scoped to the character. |
| Prepare for a run | A plan scheduled for today or tomorrow surfaces its first evidenced preparation action alongside the route. Another character’s plan stays out of the cue. |
| Make time for the guild | A recent server-confirmed sign-up can put an imminent event ahead of an optional errand. Open Guild to review the latest meeting point. The character’s pinned quest stays in place. |
| Follow a guild rally | The character can explicitly follow a shared map point for the current app session. BF checks the followed event while signed in and asks before using a changed point. |
| Share preparation | Linked guild members with a confirmed role can claim, complete, or release a rally's supply task. The community service shares the assignee and task status. |
| Reuse a route | Copy an ordered outline from a timed expedition. The receiving character reviews current quest eligibility and supported stops before starting. |
| Hear fewer interruptions | Opt-in spoken guidance waits through combat, death or AFK and reads a current step once play resumes. |

Blizzard's December raid announcement adds verified entrance descriptions and access guidance to the Atlas and Companion. Exact entrance coordinates, floor-level markers, live stock, and walking durations still require stronger evidence. The group workflows are covered by simulated clients in Windows and HTTP tests.

## One plan that follows play

BF already shares a quest next step across Now, World Map, and Companion. The desktop currently calculates the expedition before attaching its detour, campaign supplies, and optional party context. Extend the existing expedition and next-action path so an agreed deadline, a verified blocker, or an accepted group goal can affect the choice itself. Keep the existing tools as places to examine facts and act on them. [Desktop planning entry point](../src/main.cjs)

### First milestone

Extend an existing expedition so the player can choose **what to finish** and **when to stop**. Let the player start with a pinned quest or an existing dated guild event. Use one verified interruption at first, such as a newly ready turn-in along the route or an officer moving an accepted rally point. Show why the plan changed and give the player a way to keep a pinned objective or accept the new group destination.

1. **Now** shows the next action, a short reason, and the next commitment. The player can reveal upcoming stops or dismiss an optional suggestion.
2. **World Map** shows the exact verified target for that action and the next relevant stop when available. An approximate area or an unknown entrance is labeled at the point of use.
3. **Companion** answers what changed, why this stop comes next, and what to do if the plan stalls. Use the same recorded decision and evidence. Provide the map or quest action directly when supported.
4. **Party and Guild** keep the shared objective, rally, and voluntary readiness. Each player gets a personal route and preparation steps from their own observations. Group members can preview and accept a changed commitment from the plan.

A player has a guild run soon and wants to finish a quest before meeting the group. A verified hand-in near the route earns a suggestion. A newly shared rally point can revise the trip once accepted. Now explains the change, World Map updates its relevant markers, and Companion explains the same sequence. The group sees the agreed destination and voluntary readiness while the player's journal, bags, and position stay local.

### How decisions stay current

- Reuse the quest advisor, expedition, campaign, and party services. A linked checklist can display their existing results together. A shared decision lets those results change the next action on every screen. Start with the shared decision in the desktop main process. Extend the existing group services when two-client acceptance shows how players use shared plans.
- Publish the selected character, plan revision, next action, reason, and evidence timestamps together. Match each fact to its character, source, and applicable build. A fresh position can coexist with a dated quest log or bag record.
- Replan when a material observation changes an eligible stop, a time constraint, or an accepted group goal. Preserve explicit pins, snoozes, and dismissals. Use a new revision for a meaningful change and retire stale map actions. Brief capture interruptions fall back to saved evidence and carry its date into the explanation.
- Model time as a range when reviewed routes or applicable observations support it. Show unknown travel time otherwise. Use explicit player actions for waypoints, group participation, and game commands.
- Begin with the current anonymous Party Guide summaries and officer-approved rallies. Show uncertainty for unshared readiness. Require explicit consent and an expiry for any later per-member readiness or shared plan data. Keep characters' exact positions, inventories, and private notes local by default. Clear group guidance on revocation, unlinking, expiry, or character changes.

### Roadmap additions

| Priority | Player feature | What changes the plan |
| --- | --- | --- |
| 1 | **Get me unstuck** | When guidance stalls, check supported quest prerequisites, eligible receivers, map floors, entrances, and freshness. Offer one verified recovery action or a nearby alternative. Include a setup check that explains whether BF is waiting for addon activation, a first save, or the live link. |
| 2 | **Finish a goal before I log off** | Replan the expedition around a useful result, such as an on-route hand-in or gathering an exact recipe shortfall. Use travel evidence, eligibility, and the player's cutoff to decide what to keep or drop. Start with one personal goal and one time constraint. |
| 3 | **Get ready for my next dungeon or raid** | Use the chosen run, date, character, role, documented access requirements, wishlist, and dated supplies. Show the first verified preparation blocker and hand it into an expedition. A later milestone can plan supply stops and offer an explicitly shared checklist. |
| 4 | **Catch up after a patch or a break** | Expand the existing patch-impact notices for pinned goals, routes and accepted group plans. Add independently published, signed reference packs with applicable-build checks, a preview of affected guidance, and a safe fallback to an older valid pack. |
| 5 | **Find something worth doing together** | Propose a shared objective that fits the party, surface known prerequisite gaps, and suggest a verified meeting point. Keep individual next steps local and share only the mission, accepted rally, and readiness players opt to reveal. |

Ship the first milestone with the recovery and session-goal slice. Next, connect dungeon preparation and opt-in guild-night changes to that same plan. Expand shared missions and signed data coverage after the flow works with two players. Later additions can use the same plan for gathering and crafting, alt catch-up, achievement goals, and player-authored guild routes. Carry advanced controls in the existing tools and keep the default Now view to one next action and one optional suggestion.

- **Meet up after different starts.** Let players join a shared objective at their own quest stage. Offer individual catch-up steps and identify the first verified stop they can do together.
- **Prepare on your own time.** Let a guildmate volunteer for a supplies task and share its completion. The craft or stock check runs locally, and every member can still review their own preparation.
- **Bring an alt or return tomorrow.** Keep an accepted group's plan available through the event. Recheck access and readiness on the newly selected character and suggest a personal route from the latest evidence.

### Make goals carry across tools and sessions

Give quests, rewards, recipes, and guild events the same **Make a plan** action. Each starting point opens an expedition around the player's chosen outcome. A recipe can contribute a component shortage, a quest a prerequisite or reward, and a guild event a deadline or rally. Keep the outcome, completion checks, and next step together so the player can resume the expedition even when the original screen is closed.

| Order | Feature | Handoff the player can see |
| --- | --- | --- |
| 1 | **Stops that do double duty** | The expedition can prefer a verified stop that advances two outcomes, such as a quest hand-in near a known reagent vendor. Now explains both payoffs, the map shows the relevant pins, and Companion can explain which stop to skip if the player runs out of time. Only count an overlap when the sources, eligibility, and character match. |
| 2 | **Resume with what changed** | At the next login, show the first useful action after checking the latest character evidence and accepted group commitments. A completed objective falls away. A moved rally needs acceptance. An old inventory record gives the player a check to make before retracing a route. Keep a plan tied to its owner through an alt switch. |
| 3 | **Share the work** | A guildmate can claim a preparation task, hand it back, or explicitly share completion. Local evidence can prepare a suggested status for review. Other members see the agreed task and status without receiving bags, bank contents, or location. A quit, decline, or expiry reopens the task for someone else. |
| 4 | **Spot a better window** | When the player is already passing a relevant stop or a guildmate explicitly shares that they can now join, show the option and its effect on the active goal. Keep an accepted commitment or pin unless the player changes it. Surface meaningful changes once and leave ordinary progress on the plan card. |
| 5 | **Run it again with your own character** | Let a player reuse a completed expedition as a route or share its outline with guildmates. A new run checks each character's prerequisites, route access, and verified data again. Keep personal completion and availability out of the shared outline. |

Show one next action, one reason, and the next commitment on Now. Use the existing artwork, route markers, and completion feedback across screens. Put sources, alternatives, and group details behind the same plan. Companion can propose a goal from a question and explain the recorded decision. It previews changes for the player to accept, and confirmed in-game observations can advance the steps they actually satisfy.

Start with a dungeon night journey. Pick an existing event, add a pinned quest, and use one verified shared stop. Complete the hand-in, close and reopen BF, and check that the plan resumes at the next eligible stop. In a two-client follow-up, claim a supply task, move the rally, and verify that both players see the shared change while keeping their own next steps. Test stale bags, an unavailable route, duplicate observations, an expired claim, and opting out mid-plan. Verify that an unrelated event never changes the active plan.

## Solo play on World Map

Open the existing **Focus on my plan** view as a working map of the player's current objective. Show one prominent next stop, the next few actionable stops, and a compact progress strip. Keep ordinary exploration one click away. Use the same illustrated stop card, objective and evidence across World Map, Now, and Companion. A map pin, ledger goal, or Companion request can start or add to the same expedition while the player keeps control of what is pinned.

An always-on layer for every system would favor browsing and obscure the immediate decision. A separate solo planner would split progress and introduce another screen to learn. Reuse the map's quest-loop and next-action surfaces alongside expedition persistence. The desktop planner owns the next action. The map projects it, and opening, filtering, or panning the map leaves that decision intact. Reveal contextual stops and optional layers on demand.

### Put every connected workflow on the map

| Workflow | World Map behavior |
| --- | --- |
| Get unstuck | Show the supported entrance, floor, prerequisite, turn-in, or alternative. For an unmapped blocker, explain what to check in the quest log or game connection without drawing a guessed point. |
| Fit my session | Preview a shorter route and its useful finish. Show which stops fall away and use verified travel estimates as ranges. If travel time is unknown, offer a nearby option with an unknown duration. |
| Get ready for a run | Show the actionable access, repair, trainer, reagent, or rally stops. A checklist item with no location stays on the route strip. This works for a self-selected dungeon goal before a group exists. |
| Show what a patch changed | Highlight a confirmed change that affects a current route, reward, or eligibility check and let the player compare the affected stop. Uncategorized or irrelevant changes stay in the patch view. |
| Share a goal or a task | Display the accepted rally and explicitly shared task status in the route strip. Show a map point only when it is an agreed, supported destination. Reject expired or revoked shares and preserve each player's personal route. |
| Combine stops | Give a stop one pin with multiple payoffs, such as a hand-in and a confirmed supply purchase. Distinguish a shared location from a nearby detour. |
| Resume | Reopen at the first still-eligible stop with a short list of changes. Recheck access and age of evidence before restoring a waypoint. |
| Spot a better window | Offer a subtle optional detour from the current route when a relevant fact changes. Keep the map center, zoom, and pinned objective steady during live updates. |
| Run it again | Preview a saved or voluntarily shared route on the map, check the current character's eligibility and sources, then show which stops are actionable. |

### Give solo players a reason to open it every session

| Player need | How the existing tools work together |
| --- | --- |
| **Tell me what is worth doing nearby** | Rank eligible quest hand-ins, level-appropriate chains, profession goals, and reputation unlocks around one active goal. Show the payoff and why the stop fits now. Keep voluntary detours below the main action. Turning in a quest can advance a chain, fill a documented reputation gap, and expose the next leveling step. |
| **Help me finish one little thing** | Use **Only have a few minutes?** to preview a useful stopping point, such as handing in one quest, visiting a trainer, or getting a confirmed missing reagent. Park the bigger plan and resume it later. Let the player choose between quick progress and exploration. |
| **Show me what this trip gets me** | Connect recipe and stock evidence, accessible vendors or gathering areas, and the route. Highlight sources that match the player's skill and the recipe they chose. A recorded gathering area describes where it was seen. Current availability depends on supported live evidence. Unknown bag or bank counts stay unknown. |
| **Show me the next meaningful unlock** | Connect the next documented reputation reward, recipe, talent or class milestone to a concrete eligible action. Show known prerequisites and consequences. Only estimate the remaining work when current progress and a documented gain are available. |
| **Help me get past a solo wall** | If the player says an elite is too hard or reports a blocked objective, offer a verified alternate step, a prep stop, or an optional ask for help. Keep the paused goal ready to resume and mark prerequisites separately from difficulty. |
| **Help me talk to someone** | From a quest, rare, crafting, or event pin, offer an editable chat draft with the verified name and meeting landmark where available. The player picks the channel and copies or sends it themselves. They can paste a reply into Companion to preview a meetup or a change of plan. Replace a routine stop only after the player accepts. No guild, Discord, or chat collection required. |
| **Give me a low-pressure way to meet people** | After the solo loop works, test opt-in, expiring notices tied to a verified public objective or landmark, such as asking for a crafter or inviting someone to join an elite quest. Show the agreed objective and meeting place, keep player movement private, and support dismissal, blocking, and reporting before exposing notices to strangers. Players can continue their solo plan while they wait. |

The first slice should work for a fresh install playing alone. Pin an active quest, set a profession or reputation milestone, and offer one verified side stop that advances the second goal. Show the same action on Now, World Map, and in Companion. Observe the hand-in, update both goals from the evidence they actually receive, and resume from the next useful stop after reconnecting. Add the local, editable chat draft once that loop works. Trial opt-in public notices separately.

### Solo and map acceptance

- Exercise a full first session with no guild or provider configured. The player can go from a map pin to a plan, recognize its next action, and return to their plan after exploring the map.
- Exercise a quest turn-in plus a profession or reputation goal. Show one pin per location, preserve the current map view during progress, and advance only goals with matching evidence. Test stale logs and bags, duplicate observations, character switching, missing map points, and reduced-motion mode.
- Test a player who starts solo, copies a help request, pastes a reply, and previews a supported meeting place. Declining or timing out keeps the solo route usable. If the player accepts, show a clear way back to the original route.

## Signature feature: the plan follows what you actually do

BF should recognize when play opens, changes, or closes a worthwhile option, and show the player the best available response. Extend the existing expedition, live detour, and Moments services with a shared decision about **what changed, why it matters to this character, and what action is available**. Show it in Now, World Map, and Companion from the same plan revision. A player can start with an active quest or pick a personal goal. The core experience works locally for solo players.

| Milestone | Moment that earns a player's attention | What changes on screen |
| --- | --- | --- |
| 1. **Catch it before you leave** | A quest becomes ready while the player is near a verified receiver, or an observed threshold makes a documented reward or training stop newly actionable. | Give the verified stop a subtle highlight and show its immediate payoff and effect on the active route. Offer one action to add or defer it. When reliable coordinates or route evidence are missing, offer the information in context without implying it is nearby. |
| 2. **Follow the detour I actually took** | The player completes an eligible later objective first or leaves the zone. | Mark the confirmed completion and preserve the active goal. Preview the best supported continuation from the new position with **Keep my route** available. Walk-bys and temporary position jitter never complete a stop or rewrite the route. |
| 3. **Tell me when this becomes worth it** | The player bookmarks a prerequisite, recipe, reward, or NPC, and a later observation makes it actionable. | Offer **Tell me when I can do this** on the existing item or objective. Set the watch from the documented prerequisite. Show a single opportunity when that prerequisite and the relevant context are confirmed. Recheck it if the player opens the map later. |
| 4. **Help me recover mid-adventure** | The player reports being stuck or an accepted stop becomes ineligible. | Explain the blocker and draw the verified prerequisite, alternate stop, or route back when available. Suspend that step and offer a useful solo alternative if the evidence supports one. Restore the original goal when its blocker clears. |
| 5. **Switch gears without losing your place** | The player asks for a short finish, a quieter session, or a change from questing to professions. | Preview a new objective using the current location and available facts. Park the existing expedition at the last confirmed step so the player can resume it in one action. Show options as an optional branch on the map. |
| 6. **Make progress feel visible** | One observed action advances multiple goals or unlocks a new chapter. | Update each verified progress measure, animate the stop settling into completion, and reveal the next useful stop. Add the meaningful result to Adventure Replay. Respect reduced motion and keep map pan, zoom, focus, and the Companion draft stable. |

Use local character-scoped evidence, match it to the current session and applicable Forever reference, and distinguish live from last saved at the point of action. A saved or partial observation can preserve progress for review. Require a matching fresh observation to fire a cue that claims a new live opportunity. Compare against the current plan so a cue has a concrete payoff, such as a new unlock, a completed blocker, or a verified detour that improves the plan. Combine simultaneous changes into one suggestion. Baseline imports and reconnects silently, deduplicate repeated frames, suppress cues while the player is busy when the game exposes that state, and honor dismissals, Discovery Mode, and pinned choices. Accepted route changes stay explicit and reversible.

**First playable test.** In a live Forever solo session, pick a quest and a second objective that gives the player a reason to pass the receiver. Confirm the quest becomes ready and BF surfaces one actionable opportunity before the player leaves. Verify the exact same receiver and reason in Now, World Map, and Companion. Then complete a later stop first, lose and restore the live link, and switch characters. Confirm the route explains the completion, offers a viable continuation where evidence supports it, keeps the original pin, and generates no duplicate or cross-character cues. Repeat with an unknown receiver, a stale log, and the cue dismissed.

### Acceptance for the connected experience

- One player changes zone, finishes a quest, temporarily loses the live link, reconnects, and changes character. Now, World Map, and Companion agree on the active plan revision, target, freshness, and reason. A stale map action retires cleanly. Keep a pinned objective and a typed Companion draft through ordinary live updates.
- Two independently installed players opt in, accept a rally, see it move, and replan without mixing their character state. Verify delayed messages, one missing or unknown prerequisite, a player declining, expiry, revocation, and an offline player rejoining. A missing report stays unknown.
- Exercise a short leveling session, a profession errand, and a dungeon deadline using the same plan path. In trials, observe whether a player reaches the next verified action without help, understands why it changed, and can resume after a disruption. Record native WoW results separately from Windows fixtures.

## 1.30.0 foundation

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
