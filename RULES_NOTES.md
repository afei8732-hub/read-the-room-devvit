# Rules notes — verified, not assumed

Working notes for the **Reddit "Game of the Day" Hackathon** (Devvit Web).
Everything below was checked directly (curl / published docs) on **2026-11-27**.
Where a claim is my reading rather than a published sentence, it is marked
_(inferred)_.

## 1. The deadline and the shape of the contest

- Rules page: `https://redditgameoftheday.devpost.com/rules`
- Deadline: **December 8, 2026, 6:00 pm PST**. Any Devvit app that is uploaded
  and submitted to the Devpost page before that timestamp counts.
- The contest wants *one small daily game* built with **Devvit Web**, playable
  inside a Reddit post on a subreddit where the app is installed.

## 2. Judging criteria (four, equal weight)

Pulled verbatim from the rules page — these four top-level criteria are the
whole scorecard, so the build is aimed squarely at them:

| Criterion | What it means for this build |
| --- | --- |
| **Delightful UX** | One clear verb per screen, no dead ends, satisfying reveal animation, playable in under a minute. |
| **Polish** | Typography, spacing, contrast, loading/error/empty states, keyboard support, reduced-motion support, no layout jumps. |
| **Reddity** | Native to a subreddit: one shared daily split, comments prompt, upvote-driven community pitches, mod scheduling, streaks. Original art only — no Snoo, no karma icons, no fake Reddit chrome. |
| **Daily Content** | A new deterministic room every UTC day from a curated bank (66 dilemmas), plus a live countdown and a "come back tomorrow" loop. |

## 3. Platform facts that shaped the architecture

Checked against `https://developers.reddit.com/docs` and the official
`reddit/devvit-template-react` template (cloned locally to compare structure):

- **Devvit Web** = a normal web app hosted by Reddit. `devvit.json` declares
  `post.entrypoints` (web view HTML files), `server.dir`/`server.entry`
  (a self-contained JS server bundle), plus `permissions`, `menu`, `forms`,
  `triggers`, `scheduler`, and `scripts`.
- **Server** is Node + Hono; the web view can only call `/api/*` on that
  server. `@devvit/web/server` exposes `context` (subreddit, post, user),
  `redis`, `createServer`, `getServerPort`.
- **Redis is per-installation** and namespaced by Devvit; there is no key
  scanning (`keys`) — every read needs a known key. Scores can be kept in
  sorted sets (`zAdd`, `zIncrBy`, `zRange ... by: 'score'`, `zRank`).
- **Post creation** from the server: `submitCustomPost({ subredditName, title,
  entry: 'default', postData, textFallback })`. `postData` is capped at 2 KB,
  so the post only carries `{ dayKey }`; the game state lives in Redis.
- **Scheduler**: cron tasks declared in `devvit.json`
  (`scheduler.tasks.<name>.cron` + `endpoint`), invoked as `POST` with a
  `TaskRequest` body to an `/internal/...` route. Daily room = `0 0 * * *`.
- **Moderator actions**: `menu.items[]` entries point at `/internal/menu/<x>`
  routes that answer with `UiResponse` (`showToast`, `showForm`,
  `navigateTo`); form submissions come back to `/internal/form/<x>`.
- **Expanded mode**: the client calls `requestExpandedMode(event, entry)` from
  `@devvit/web/client` with a trusted click event, so the inline post view can
  stay tiny and the full game opens in the modal.

## 4. Platform rules that constrain the design

- The hackathon is **free-only**: no billing API, no paid tiers, no purchases.
  `permissions.payments` is deliberately absent from `devvit.json`.
- No new public ports, no external hosting: the game is 100% inside the
  installed app (Redis + server routes + web view).
- No account registration, no personal data collection beyond the Reddit user
  id already provided by `context` (used only as a Redis member key).
- Asset rules: original work; no Snoo, no third-party trademarks, no licensed
  music. All copy, art (CSS/SVG), and dilemmas here are written for this entry.

## 5. What I deliberately did **not** do

- Did not run `devvit login`, `devvit upload`, or `devvit publish` — those
  require the owner's Reddit credentials and are listed in `HUMAN_STEPS.md`.
- Did not enable any paid/permission scope that costs money.
- Did not copy the template's demo UI; only its TypeScript project layout and
  build conventions were reused (Apache-2.0 / template license respected).
