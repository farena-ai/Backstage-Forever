# Automatic Now implementation plan

**Goal** — Give a matched live character an actionable route without starting a timed expedition.

Use the existing next-action ranking and shared IPC payload. Keep an untimed local checkpoint per character, independent of manual expeditions. Complete stops only from matching live evidence. On signal loss, show saved guidance and hold that character's progress. Prefer the pinned quest, keep a viable next stop steady within a zone, and offer route changes without game inputs.

- Write regression tests for automatic start, out-of-order progress, isolation, saved fallback, and pause across a restart.
- Add the untimed planner and integrate it after explicit expeditions and quest loops in `src/main.cjs`.
- Render the shared next stop, progress, and upcoming map pins. Keep pause and resume beside the next action and preserve the timed controls.
- Run the targeted Windows tests and an isolated live-link fixture. Review other automation ideas before release.
