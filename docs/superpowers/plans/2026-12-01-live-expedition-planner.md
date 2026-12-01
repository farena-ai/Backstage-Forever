# Live Expedition Planner Implementation Plan

**Goal** Give a player one short route to follow and keep its next stop consistent across Now, World Map, and Companion.

**Architecture** Main owns each character's temporary session and projects a route using the existing advice and matching Live Link. The renderers display that projection and reuse the existing explicit map action. Only known quest evidence advances quest stops. Service visits use an explicit completion control.

- [x] Add planner tests for live progress, saved fallback, zone changes, and manual stops. Reuse existing pinned-quest coverage.
- [x] Add the bounded planner and strict main/preload controls. Reuse the trusted quest geometry and vendor evidence rules.
- [x] Render the route card on Now, share the next stop with World Map and Companion, and run the Windows Now, World Map, and Companion smoke tests.
- [x] Record the five follow-on features in the roadmap.
- [ ] Test against the player's live WoW session. Deferred at the player's request while isolated Windows checks run.
