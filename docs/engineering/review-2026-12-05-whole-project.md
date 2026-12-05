# Backstage Forever player-clarity roadmap

Written 2026-12-05 from the live 1.32.0 tree (`a3362b37`, the merge of `codex/automatic-now`). The November evidence folders under `F:/Build/Backstage Forever` are not this product.

Reviewed by three read-only Sol 6.2 passes (everyday desktop, look, in-game addon) and one Astra 6.2 pass (wrong advice and stuck setup). Headline claims were checked in source before they were kept. Claude Opus was not available: the Claude login on this machine is expired. Full reviewer notes sit beside this file.

This is a repair roadmap, not a new catalog. The painted journal look stays. No new sidebar item, planner, or “today” page.

## Acceptance

A player who has never used the app can finish setup, see one true next step, and open that step on the map and in Guild without the app inventing a place, another character, or a live link they turned off.

Non-goals: a visual reskin, more guild or profession features, gameplay automation, a signed public release, and any GitHub Actions change.

## A. Verified defects

| # | Layer | What the player sees | Fix |
|---|---|---|---|
| 1 | Desktop Now | After first setup, Now stays on “Working out your next move…” | The empty character choice must have an empty value, and a no-character answer must still paint. |
| 2 | Map / Now | “You are here” in Orgrimmar when the position is unknown | Do not default the map to 1454. Say the position is unknown. Do not list nearby services. |
| 3 | Setup | Repair or “Set it all up” turns a chosen-off live link back on | Prepare the addon without changing the live-link switch. |
| 4 | Welcome tour | The tour names “Set it all up” and promises a live link | Name the real button. Do not promise a live link on a Mac. |
| 5 | Now → Guild | RSVP can belong to the previously viewed character | Pass the advised character into Guild and select it before painting actions. |
| 6 | Map | A finished objective stays pinned | Drop pins for objectives the live log already marks complete. |
| 7 | Live link | Two WoW windows: the reader can watch the wrong `Wow.exe` | Prefer the process whose path is the configured Forever folder. |
| 8 | Live link | Safe mode can stay “Live” after the picture freezes | Expire a frozen safe-mode strip the same way as the compact strips. |
| 9 | Mini Now | The XP bar can belong to the previous level | Use saved XP only when the saved level is the current level. |
| 10 | Game connection | A moved folder can still show connected and addon-up-to-date | Clearing the folder clears those flags. |
| 11 | Now | “No XP · safe to drop” overclaims | Say there is no XP. Do not tell them to abandon the quest. |
| 12 | Companion | The plan card can omit the step Now is showing | Draw the shared next action, not only the expedition’s next stop. |
| 13 | Addon presets | Applying Quiet, Leveling, or Veteran can turn sharing back on | Presets change presentation only. Consent, capture, and party/guild sharing stay as the player set them. |
| 14 | Addon route | The route scroll can stay up in combat, while dead, or while AFK | One compass. Quiet in those states. |
| 15 | Addon guide | A zone guide with no position ranks stops from the map center | Say the position is unknown. Do not invent a start. |
| 16 | Addon dungeon | An unobserved boss can be called “still left” | Missing history is unknown, not remaining. |
| 17 | Addon Ask | The owl can look sent when the desktop app is closed | Say Ask needs the desktop app and the live link. |

## B. Look and everyday use

The v1.7 screenshots already show the pattern, and the current CSS still does it: a connect strip and a 210px painted hero sit above the job.

- Keep the header **Connect game** chip. Do not repeat a full-width connect banner on every page.
- Everyday pages use the shorter hero. First-run and What’s New keep the full painting.
- Now shows one gold next action and one optional suggestion. Automatic controls, recaps, short-session, and nearby plans sit under that action.
- Once a character save exists, the four-step setup card retires. Live link stays in Game connection.
- Opening the map from the next action focuses that stop, including when it is in another zone. **Focus on my plan** looks pressed when it is on.
- Pin counts on the map are at least 11px.
- Adventure’s first tab is the journal and goals, and it points at the same step as Now. It is not a second “next step.”

## C. Refactors worth doing only if a slice already touches the file

- The empty character value is one selector contract, used by Now, Map, Companion, and Radar. Do not add a second “no character” flag.
- Setup, repair, and Game connection must call one prepare function that does not touch the live-link switch.
- Do not split `app.js` or `now.js` in this pass.

## D. Build order

1. Truth bugs 1–10, with a failing test before each fix.
2. Wording and the shared next step (11–12), plus the Now and map hierarchy in section B.
3. Addon presentation and quietness (13–17). Faster looting and auto-dismount stay optional, off in every preset, and say what they do.
4. Local tests for the touched files. No installer, no tag, no workflow change.

Human checks, not claimed by this branch: a real Forever login, two WoW windows on the machine, and whether the quieter first hour feels right in game.

## Built on `fix/player-clarity`

Implemented and covered by `tests/player-clarity.test.cjs` plus the addon ask, options, route, panels, and compass tests: defects 1–6 and 8–17, the shorter page banner, map focus from the next action, and the shared Companion step.

Not in this branch: choosing the configured `Wow.exe` when two game windows are open. The capture worker can still read the first windowed `Wow.exe`. That needs a process id from the configured folder, then a worker restart. It is not safe to guess in the same change as the freshness fix.

## Reviewer notes

- `docs/engineering/reviews/2026-12-05-sol-ux.md`
- `docs/engineering/reviews/2026-12-05-sol-look.md`
- `docs/engineering/reviews/2026-12-05-sol-addon.md`
- `docs/engineering/reviews/2026-12-05-astra-works.md`
