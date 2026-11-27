# Progress

Living log for the **Read the Room** hackathon build. Newest milestone at the
bottom. Every milestone is committed and pushed to
`github.com/afei8732-hub/read-the-room-devvit`.

## Status board

| Milestone | State | Notes |
| --- | --- | --- |
| M1 — Research, scaffold, license | done | Rules curl-verified, template structure studied, Apache-2.0 |
| M2 — Pure game logic + tests | done | 40 Vitest tests across day math and game math |
| M3 — Server routes, Redis, scheduler, mod menu | done | `/api/*`, `/internal/*`, daily cron + hourly catch-up |
| M4 — Client UI + harness screenshots | done | Inline + expanded views, reveal animation, 8 PNGs |
| M5 — Docs, submission pack, content review | done | README, SUBMISSION, VIDEO_SCRIPT, HUMAN_STEPS, lint config |

## What exists, in one screen

- 66 hand-written dilemmas, deterministic 5-card daily selection with a full
  rotation before any repeat.
- Scoring that rewards calibration: each card is worth 100 minus the distance
  between the guessed split and the real split.
- Redis-backed tallies, per-player answers, streaks (UTC), weekly leaderboard
  (ISO week), community pitches with a daily second-vote budget, and a mod
  queue that reserves a pitch for a future day's card 5.
- A 00:00 UTC scheduler job plus an hourly catch-up job, both idempotent, and
  an on-install trigger so a new subreddit gets a room immediately.
- Two web views from one React app: a compact inline post and the expanded
  game, sharing the same state hook.

## Decisions worth remembering

- **Redis keys are prefixed `rt:`** and all defined in `src/shared/keys.ts` so
  server and docs cannot drift (`README.md` has the full table).
- **The post carries only `{ dayKey }`.** Everything else is derived, which
  keeps post creation cheap and lets a mid-day reload rebuild the room.
- **Community card is always slot 5.** A queued pitch replaces the last card
  only, so the rest of the daily rotation stays predictable.
- **No client-side secrets.** The web view only talks to `/api/*`; scoring is
  computed on the server from stored tallies.
- **Screenshots are generated, not staged.** `harness/` mounts the real app
  against a deterministic in-memory API, and `harness/screenshots.mjs` drives
  a real Chromium through start → card → reveal → result → suggestions.

## Things that bit, and the fix

- Vitest + the Devvit Vite plugin fight over the plugin's app-directory scan;
  `vitest.config.ts` deliberately does **not** load the Devvit plugin, so unit
  tests run against plain TypeScript.
- `exactOptionalPropertyTypes` is on in the shared TS config: optional props
  are typed `T | undefined` explicitly rather than being passed as `undefined`.
- Playwright's bundled browser is not installed in this environment; the
  screenshot harness launches `/usr/bin/chromium` explicitly.

## Final state

- `npm run type-check` clean, `npm run lint` clean (0 errors, 0 warnings),
  `npm test` 40/40, `npm run build` produces both bundles.
- `npm run screenshots` regenerates all 8 PNGs from a real Chromium session.
- `devvit.json` validated against the published config schema
  (`developers.reddit.com/schema/config-file.v1.json`, draft 2020-12) with Ajv
  in a scratch directory — not a dependency of this repo.
- `RULES_NOTES.md`, `README.md`, `SUBMISSION.md`, `VIDEO_SCRIPT.md`, and
  `HUMAN_STEPS.md` are written; `HUMAN_STEPS.md` holds the only owner-only
  work left (login, upload, install, record, submit).

## Next (owner)

1. `devvit login` → `devvit upload` → install on a test subreddit.
2. Walk the verification checklist in `HUMAN_STEPS.md`.
3. Record the 55s video from `VIDEO_SCRIPT.md`, then submit on Devpost.
