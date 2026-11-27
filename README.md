# Read the Room

A daily social-deduction game for Reddit, built with **Devvit Web**.

Every day the subreddit gets one room: five this-or-that dilemmas. You pick your
side, then guess **what share of the subreddit will agree with side A**. The
closer your guess, the higher your score — up to 100 points per card. Five
cards, one minute, one shot each. Come back tomorrow or lose the streak.

<p align="center">
  <img src="screenshots/02-expanded-start.png" width="420" alt="Read the Room start screen: room number, streak, readers today, and the Enter the room button" />
  <img src="screenshots/05-reveal.png" width="420" alt="Reveal screen: animated room split with the player's guess needle and points earned" />
</p>

---

## Why this game

Most daily games test what you know. This one tests what you *notice*: how well
you can predict the room you are standing in. That is the thing a subreddit
actually has — a shared, argumentative personality — and it is invisible until
you have to guess it.

The mechanic is calibration, not trivia:

- There is no correct answer, only a **popular** one, so every dilemma is
  playable by anyone and nobody is excluded for not knowing a fact.
- Guessing `50%` is safe and caps your ceiling. Hedging is punished gently.
- The reveal is the product. You see your pick, the room's split, and where your
  prediction needle landed, all in one animated bar.

## How a round works

1. **Pick a side** on a card (keyboard `1` / `2` works).
2. **Guess the split** — drag to the percentage you think picks side A.
3. **Lock in.** The card reveals the live split, your score, and whether the
   room went with you.
4. Repeat for five cards, then get a daily score (0–100), a rating band, a
   streak update, and your place on the weekly board.

The daily score feeds a **UTC streak** and a **Monday–Sunday weekly
leaderboard**. The result screen builds a ready-to-paste comment so the
subreddit can argue about the splits in the thread, and a live countdown makes
the next room feel like an appointment.

## Features

- **Deterministic daily content** — 66 original dilemmas, five per day, chosen
  by seeded shuffle + rotation so a card cannot repeat until the whole deck has
  cycled.
- **Calibration scoring** — `100 - |guess - actual|`, so both the pick and the
  guess matter.
- **Streaks with grace** — UTC day boundaries, "at risk" state, best-ever
  tracking; one read per day, retries are idempotent.
- **Weekly leaderboard** — sorted set per ISO week, points = sum of daily
  scores, your row highlighted even when you are outside the top five.
- **Community pitches** — players write dilemmas, second each other (one second
  vote per day), and mods schedule the winners into a future room's card 5.
- **Mod tools** — "Post today's room", "Queue a community pitch", "Open the
  latest room", and a status toast, all in the subreddit menu.
- **Automatic daily post** — 00:00 UTC cron plus an hourly catch-up job and an
  install trigger; every path is idempotent per UTC day.
- **Two views, one app** — a compact inline post CTA that opens the full game in
  expanded mode, sharing the same React state hook.
- **Accessible by default** — real buttons, labeled slider with a live value
  text, `aria-live` reveal announcements, visible focus rings, full keyboard
  flow, and `prefers-reduced-motion` support.
- **Original identity** — custom wordmark, spark glyph, amber/teal split
  language, and CSS-only art. No Snoo, no karma icons, no borrowed assets.

## Architecture

```
┌────────────────────────── Reddit post ──────────────────────────┐
│  inline web view (splash.html)        expanded web view (game.html)
│  start screen + CTA  ──requestExpandedMode──▶  full game UI        │
└───────────────┬─────────────────────────────────┬───────────────┘
                │  fetch /api/*                   │
        ┌───────▼─────────────────────────────────▼───────┐
        │  Hono server (src/server)                      │
        │  /api/init · /api/answer · /api/suggest · …    │
        │  /internal/menu · /internal/form · /internal/… │
        └───────┬──────────────────────┬─────────────────┘
                │                      │
        ┌───────▼────────┐   ┌─────────▼──────────┐
        │ Devvit Redis   │   │ Reddit API         │
        │ tallies,       │   │ submitCustomPost,  │
        │ answers,       │   │ menu / form /      │
        │ streaks, board │   │ trigger endpoints  │
        └────────────────┘   └────────────────────┘
                ▲
        scheduler: 00:00 UTC daily-room  +  hourly catch-up
```

Everything the client needs is derived on the server from `{ dayKey }`; the
web view never holds a secret and never receives another player's identity.

**Daily selection** is pure and reproducible: `buildDeck()` sorts the bank by id
and shuffles it with a fixed FNV-1a seed, then `selectDailyCards(dayKey)` walks
the deck in steps of five from `dayIndex(dayKey)`. The same day always yields
the same five cards on every client and in the scheduler.

**Scoring** happens once, server-side, from the stored tally:
`scoreCard(prediction, actualA) = 100 - |prediction - actualA|`.

## Files and functions

| Path | What lives there |
| --- | --- |
| `src/shared/day.ts` | `dayKeyFrom`, `addDays`, `daysBetween`, `isoWeekKey`, `nextUtcMidnight`, `formatDayLabel`, `countdownParts`, `dayIndex` — all UTC, no locale surprises |
| `src/shared/dilemmas.ts` | `DILEMMA_BANK` (66 entries), `Dilemma` type, `findDilemmaById`, `CARDS_PER_DAY` |
| `src/shared/game.ts` | `hashString`, `mulberry32`, `shuffleWithSeed`, `buildDeck`, `selectDailyCards`, `scoreCard`, `summarizeDay`, `ratingFor`, `applyPlay` (streak state machine), `buildLeaderboard`, `validateSuggestion`, `suggestionToDilemma` |
| `src/shared/types.ts` | The HTTP contract shared by client and server: `InitResponse`, `AnswerRequest`, `RevealedCard`, `LeaderboardRow`, `SuggestionView`, `RoomApi` |
| `src/shared/keys.ts` | Every Redis key, prefixed `rt:`, in one place |
| `src/server/index.ts` | Mounts `/api` and `/internal/{menu,form,triggers,scheduler}`, serves with `createServer`/`getServerPort` |
| `src/server/routes/api.ts` | `GET /init`, `POST /answer`, `POST /suggest`, `POST /second`, `GET /health` |
| `src/server/routes/menu.ts` | Mod menu handlers: post-create, queue-pitch form, open-latest, status |
| `src/server/routes/forms.ts` | `queuePitch` submit: validates, normalises, stores, reserves a day |
| `src/server/routes/scheduler.ts` | `daily-room` (00:00 UTC) and `daily-room-catchup` (hourly) |
| `src/server/routes/triggers.ts` | `onAppInstall` — posts the first room immediately |
| `src/server/core/store.ts` | Redis layer: `loadDayContent`, `castVote`, `saveAnswer`, `completeDay`, `leaderboardFor`, `createSuggestion`, `secondSuggestion`, `queueSuggestion`, `recordPost` |
| `src/server/core/post.ts` | `createDailyPost` — idempotent via a per-day lock field, `hasPostFor` |
| `src/server/core/identity.ts` | `currentPlayer()` — Reddit user id, falling back to `loid` |
| `src/client/app/useRoom.ts` | One state hook: load, resume, choose, lock in, next, submit pitch, second |
| `src/client/app/StartScreen.tsx` | Landing view; inline variant turns the CTA into expanded mode |
| `src/client/app/CardScreen.tsx` | Dilemma, side buttons, calibration slider, reveal |
| `src/client/app/ResultScreen.tsx` | Score ring, rating, per-card breakdown, board, share text, countdown |
| `src/client/app/SuggestionsPanel.tsx` | Pitch form, pitch list, second votes |
| `src/client/app/components.tsx` | `Wordmark`, `Stat`, `ProgressDots`, `SplitBar`, `ScoreRing`, `Leaderboard`, `Countdown`, `Sheet` |
| `harness/` | Deterministic mock API + Playwright screenshot driver |

## Redis keys

| Key | Type | Contents |
| --- | --- | --- |
| `rt:tally:<day>:<index>` | hash | `a` / `b` vote counters for one card |
| `rt:answers:<day>` | hash | `userId -> RevealedCard[]` (JSON) |
| `rt:players:<day>` | hash | `userId -> '1'`; `hLen` is the "readers today" count |
| `rt:scores:<day>` | hash | `userId -> daily score` (written once, on completion) |
| `rt:streaks` | hash | `userId -> {count,best,lastDay}` |
| `rt:names` | hash | `userId -> username`, so the board needs no Reddit calls |
| `rt:lb:<iso-week>` | zset | weekly points, member = userId |
| `rt:lb:<iso-week>:days` | hash | days played in that week (shown on the board) |
| `rt:suggestions` | hash | `id -> StoredSuggestion` |
| `rt:suggestions:votes` | zset | pitch id -> second votes |
| `rt:suggestions:voters` | hash | `<id>:<userId>` -> day key (one second per pitch) |
| `rt:suggestions:budget` | hash | `userId -> day key` of the last second vote |
| `rt:suggestions:seq` | string | counter for readable pitch ids |
| `rt:queue` | hash | `dayKey -> pitch id` (card 5 reservation) |
| `rt:daily-posts` | hash | `dayKey -> postId` (`pending` while creating) |
| `rt:post-meta` | hash | last created post id/url/day |

## HTTP surface

| Route | Purpose |
| --- | --- |
| `GET /api/init` | Today's cards (without splits), your answers, streak, board, pitches |
| `POST /api/answer` | `{index, cardId, pick, prediction}` → reveal, score, streak, board |
| `POST /api/suggest` | `{prompt, a, b}` → validated pitch (rate-limited by duplicates) |
| `POST /api/second` | `{id}` → second vote, one per player per day |
| `GET /api/health` | Small JSON health probe |
| `POST /internal/menu/*` | Mod menu handlers (`UiResponse`) |
| `POST /internal/form/queue-pitch` | Schedules a pitch into a future day |
| `POST /internal/triggers/on-app-install` | First room on install |
| `POST /internal/scheduler/daily-room` | Cron `0 0 * * *` |
| `POST /internal/scheduler/daily-room-catchup` | Cron `20 * * * *` |

## Build, run, test

```bash
export PATH=/opt/node24/bin:$PATH   # Node 24 in this environment
npm install

npm run type-check   # tsc --build (shared → client → server)
npm test             # 40 Vitest tests, pure logic, no network
npm run build        # dist/client (two HTML views) + dist/server/index.cjs
npm run screenshots  # harness build + headless Chromium → screenshots/
```

`npm run build` produces exactly what the Devvit runtime expects:

```
dist/client/splash.html   dist/client/game.html   dist/client/assets/*
dist/server/index.cjs
```

Deploying (owner-only, see `HUMAN_STEPS.md`): `devvit login`, then
`devvit upload`, install on a test subreddit, and `devvit playtest`. This
repository never contains credentials and the app requests no paid
permissions.

## Testing it as a judge

Fast path — no Reddit account needed:

```bash
npm install && npm run build && npm run harness:build && npm run harness:serve
# open http://127.0.0.1:4173/harness/index.html?variant=expanded
```

The harness mounts the **real client** against a deterministic in-memory API
(same scoring and selection code as production), so you can play a full room
in a browser: start → five cards → reveal → result → pitch a dilemma.

On Reddit, after the owner installs the app on a test subreddit:

1. The install trigger posts today's room automatically (or use the mod menu →
   **Post today's room**).
2. In the inline post, press **Enter the room** — it opens the expanded game.
3. Play five cards. Watch the split bar animate and the guess needle land.
4. Check the result screen: score ring, per-card breakdown, weekly board,
   copyable comment, countdown.
5. Open **Pitch tomorrow’s dilemma**, submit one, second another.
6. As a mod: subreddit menu → **Queue a community pitch**, paste a pitch id,
   pick a date. That dilemma becomes card 5 of that day.

## Screenshots

| File | What it shows |
| --- | --- |
| `screenshots/01-inline-start.png` | The inline post view (420×470 CSS px) |
| `screenshots/02-expanded-start.png` | Expanded start screen |
| `screenshots/03-card-prompt.png` | A dilemma card before the pick |
| `screenshots/04-card-guess.png` | Calibration slider at 75% |
| `screenshots/05-reveal.png` | Animated room split + points |
| `screenshots/06-result.png` | Daily score, breakdown, board, share block |
| `screenshots/07-leaderboard.png` | Weekly leaderboard sheet |
| `screenshots/08-suggestions.png` | Community pitch sheet |

All captures come from `harness/screenshots.mjs` driving Chromium against the
real app — no mockups, no edited images.

## Content and originality

All 66 dilemmas, all copy, and the visual system were written for this entry.
Dilemmas are low-stakes, binary, and defensible from both sides; the bank
deliberately avoids politics, religion, personal attacks, and NSFW topics.
Suggestions from players go through length, URL, and blocklist validation
before they can be scheduled by a moderator.

## License

Apache-2.0. See `LICENSE` and `NOTICE`.
