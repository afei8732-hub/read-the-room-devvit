# Human-only steps

Everything below needs **your** Reddit account, browser session, or Devpost
login. Nothing in this file was executed by the build agent, and no credentials
are stored anywhere in this repository.

Order matters: deploy → verify on Reddit → record video → submit.

---

## 0. Pre-flight (2 minutes)

```bash
cd /root/hackathons/redditgameofday2026
export PATH=/opt/node24/bin:$PATH
git pull --ff-only
npm ci
npm run type-check && npm test && npm run build
```

Expect: `tsc --build` silent, **40 tests passing**, `dist/client/` with
`splash.html` + `game.html`, `dist/server/index.cjs`.

Check `devvit.json` still says `"name": "read-the-room"`. If that slug is taken
on your account, change it here (and nowhere else) before uploading.

## 1. Log in to Devvit

```bash
npx devvit login
```

This opens a browser and stores a token in your own home directory — do not
commit it, do not paste it into chat, do not put it in `.env` inside this repo.

Confirm:

```bash
npx devvit whoami
```

## 2. Upload the app

```bash
npm run build
npx devvit upload
```

Accept the version bump it suggests. Note the app URL it prints
(`https://developers.reddit.com/apps/read-the-room`).

If upload complains about the build output, re-run `npm run build` and check
that `dist/client/splash.html`, `dist/client/game.html`, and
`dist/server/index.cjs` all exist.

## 3. Install on a test subreddit

Use a subreddit you moderate (a private test sub made for this is ideal).

1. Open the app page → **Install** → choose the subreddit.
2. The `onAppInstall` trigger should create today's room immediately.
3. If no post appears: subreddit mod menu → **Read the Room → Post today's
   room**. The toast tells you whether it was created or already existed.

## 4. Verify the full loop on Reddit (5 minutes)

- [ ] The post opens inline with the streak pill, reader count, and one CTA.
- [ ] **Enter the room** opens expanded mode (not a new tab).
- [ ] Card 1: side buttons work with mouse **and** `1` / `2` keys.
- [ ] Slider drags, presets set 25/50/75, hint text changes.
- [ ] **Lock in my read** reveals the split; the score matches
      `100 - |prediction - actual|`.
- [ ] Five cards → result screen: ring, rating, per-card breakdown, board row.
- [ ] **Copy my read** puts the share text on the clipboard; **Open the comments**
      lands on the post's comment section.
- [ ] Countdown to midnight UTC counts down and matches wall-clock UTC.
- [ ] Reload the post mid-round → answers are restored, no double scoring.
- [ ] Open the post in a second account → its answers are separate, and the
      same day's five cards are identical.
- [ ] Pitch a dilemma; it appears in the list with your name.
- [ ] Second someone else's pitch; a second vote is refused the same day.
- [ ] Mod menu → **Queue a community pitch** → paste a pitch id → tomorrow's
      date → the toast confirms, and the pitch shows as queued.
- [ ] Mod menu → **Today's room status** → shows today's card 5 source.
- [ ] Mod menu → **Open the latest room** → jumps to the newest post.
- [ ] Old Reddit shows the `textFallback` text, not a blank embed.

## 5. Scheduler sanity check (next morning)

- [ ] At 00:00 UTC a new post exists without anyone pressing anything.
- [ ] The previous day's post still shows its own results.
- [ ] Post titles are `Read the Room · <date>` and increase by one day.
- [ ] `daily-room-catchup` (hourly, minute 20) did not create duplicates —
      confirm exactly one post per UTC day in the subreddit listing.

## 6. Regenerate screenshots (optional but cheap)

```bash
npm run screenshots
```

Writes 8 PNGs into `screenshots/`. Commit them if anything changed visually.

## 7. Record the video

Follow `VIDEO_SCRIPT.md` shot by shot (55s max). Upload to YouTube (unlisted is
fine, public is safer) and keep the URL for step 9.

## 8. Devpost submission

Open `https://redditgameoftheday.devpost.com` → **Submit project** and paste
from `SUBMISSION.md`:

- Project name: **Read the Room**
- Tagline: the 152-character line from `SUBMISSION.md`
- Thumbnail: `screenshots/05-reveal.png`
- Video: the URL from step 7
- Repository: `https://github.com/afei8732-hub/read-the-room-devvit`
- "Try it out": the app URL from step 2 **and** the test subreddit post URL
- Built with: `devvit`, `react`, `typescript`, `vite`, `hono`, `redis`,
  `vitest`, `playwright`, `css`
- Sections: Inspiration / What it does / How we built it / Challenges /
  Accomplishments / What we learned / What's next — all pre-written in
  `SUBMISSION.md`
- Add the screenshots as image gallery entries (inline post view first, reveal
  second).

Deadline: **December 8, 2026, 6:00 pm PST**. Submit a draft early; edits are
allowed until the deadline.

## 9. After submitting

- [ ] Confirm the Devpost page shows the video and repository links publicly.
- [ ] Confirm the GitHub repo is public and shows the Apache-2.0 license.
- [ ] Tag the submitted commit: `git tag -a v1.0.0 -m "Devpost submission" &&
      git push --tags`.
- [ ] Keep the test subreddit installed so judges can play the live app.

## What was already done for you

- Repo created, public, Apache-2.0, description + topics set, all milestones
  pushed.
- Clean `npm run build`, 40 passing tests, 8 generated screenshots.
- `devvit.json`, Redis keys, API routes, scheduler, mod menu, and install
  trigger implemented and type-checked.

## Do not

- Do not run `devvit login`, `devvit upload`, or `devvit publish` from an
  automated session — they need your browser and your account.
- Do not commit `.env` files, tokens, or anything from `~/.devvit`.
- Do not enable payments or any paid permission to make a feature work; the
  hackathon is free-tier only.
