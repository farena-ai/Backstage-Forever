# Live Adventure Implementation Plan

**Goal**: Let a solo player's actions change a shared expedition across Now, World Map, and Companion, with optional social and goal handoffs.

**Architecture**: Reuse the desktop advisor, expedition checkpoint store, native live evidence, campaign, and map surfaces. Scope transient suggestions to the observed player and preserve the existing explicit route controls.

- [x] Add and test live opportunity transitions, dismissals, and route continuation using complete matching evidence.
- [x] Present the same opportunity and source across Now, World Map, and Companion, preserving view focus, drafts, and reduced motion.
- [x] Connect supported personal campaign goals and watches to the expedition, with clear saved and missing-evidence states.
- [x] Add a solo chat handoff and implement explicit, expiring public quest meetups with the existing community service.
- [x] Test stale and duplicate evidence, route resumption, character switching, and the opt-in social workflow with isolated fixtures.
- [ ] Run Windows suites, then native Forever acceptance. Version, review, merge, and publish the verified build using the existing signed release workflow.
