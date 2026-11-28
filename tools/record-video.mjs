/**
 * Records the gameplay video for the Reddit Game of the Day submission.
 *
 * The harness serves the real React client against the mock API, so what you
 * see here is the app that ships — same components, same styles, same copy.
 * Playwright drives the same interactions a player would and records the
 * browser video, so the motion is real rather than a slideshow.
 *
 * The rules cap the demo video at under one minute, so every beat is timed
 * and the script prints the elapsed time per shot.
 */
import { createReadStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve(process.cwd(), 'dist/harness');
const OUT = resolve(process.cwd(), 'dist/video');
const PORT = Number(process.env.HARNESS_PORT ?? 4180);
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';
const WIDTH = 1280;
const HEIGHT = 720;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.map': 'application/json; charset=utf-8',
};

async function fileFor(urlPath) {
  const clean = urlPath.split('?')[0];
  const candidate = clean === '/' ? '/index.html' : clean;
  const filePath = join(ROOT, candidate);
  if (!filePath.startsWith(ROOT)) return null;
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) return join(filePath, 'index.html');
    return filePath;
  } catch {
    return null;
  }
}

async function serve() {
  const server = createServer(async (request, response) => {
    const filePath = await fileFor(request.url ?? '/');
    if (!filePath) {
      response.writeHead(404).end('not found');
      return;
    }
    try {
      const info = await stat(filePath);
      response.writeHead(200, {
        'content-type': MIME[extname(filePath)] ?? 'application/octet-stream',
        'content-length': info.size,
        'cache-control': 'no-store',
      });
      createReadStream(filePath).pipe(response);
    } catch {
      response.writeHead(500).end('error');
    }
  });
  await new Promise((done) => server.listen(PORT, '127.0.0.1', done));
  return server;
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

async function main() {
  await mkdir(OUT, { recursive: true });
  const server = await serve();
  const browser = await chromium.launch({
    executablePath: CHROMIUM,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--force-color-profile=srgb',
      '--autoplay-policy=no-user-gesture-required',
      '--hide-scrollbars',
    ],
  });

  const base = `http://127.0.0.1:${PORT}/harness/index.html`;
  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    recordVideo: {
      dir: OUT,
      size: { width: WIDTH, height: HEIGHT },
    },
    reducedMotion: 'no-preference',
  });
  const page = await context.newPage();

  const started = Date.now();
  const shot = async (name) => {
    console.log(`[${((Date.now() - started) / 1000).toFixed(1)}s] ${name}`);
  };

  try {
    // --- Shot 1: the inline post view, as it appears in a Reddit feed. ---
    await page.goto(`${base}?variant=inline`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.hero');
    await page.evaluate(() => document.fonts.ready);
    await sleep(700);
    await shot('inline view');

    // Slow push-in on the CTA.
    await page.evaluate(() => {
      const el = document.querySelector('.cta-row');
      if (!el) return;
      el.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }],
        { duration: 2200, easing: 'ease-out', fill: 'forwards' }
      );
    });
    await sleep(2200);

    // --- Shot 2: the expanded view opens. ---
    await page.goto(`${base}?variant=expanded`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.hero');
    await page.evaluate(() => document.fonts.ready);
    await sleep(900);
    await shot('expanded start screen');

    // Move from the three-step strip to the CTA.
    await page.locator('.steps .step').first().hover().catch(() => {});
    await sleep(300);
    await page.locator('.btn--primary').first().hover().catch(() => {});
    await sleep(500);

    // --- Shot 3: the weekly leaderboard. ---
    await page.getByRole('button', { name: 'Room leaders' }).click();
    await page.waitForSelector('.sheet .board-list', { timeout: 10000 });
    await sleep(1400);
    await shot('leaderboard');
    await page.getByRole('button', { name: 'Close' }).click();
    await sleep(400);

    // --- Shot 4: community pitches. ---
    await page.getByRole('button', { name: 'Pitch a dilemma' }).click();
    await page.waitForSelector('.sheet', { timeout: 10000 });
    await sleep(1400);
    await shot('community pitches');
    await page.getByRole('button', { name: 'Close' }).click();
    await sleep(400);

    // --- Shot 5: enter the room. ---
    await page.getByRole('button', { name: /Enter the room/ }).click();
    await page.waitForSelector('.dilemma-prompt');
    await sleep(700);
    await shot('card 1 prompt');

    // --- Shot 6: pick a side, slider appears. ---
    await page.locator('.option').first().click();
    await page.waitForSelector('.guess');
    await sleep(400);
    await shot('card 1 pick');

    // --- Shot 7: drag the calibration slider. ---
    const slider = page.locator('.slider').first();
    const box = await slider.boundingBox();
    if (box) {
      await page.mouse.move(box.x + box.width * 0.5, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * 0.78, box.y + box.height / 2, { steps: 14 });
      await page.mouse.up();
    }
    await sleep(600);
    await shot('card 1 guess');

    // --- Shot 8: lock in, then the reveal. ---
    await page.getByRole('button', { name: /Lock in my read/ }).click();
    await page.waitForSelector('.split-track');
    await sleep(1300);
    await shot('card 1 reveal');

    /** Answer one card: pick a side, set a guess, lock in. */
    const answerCard = async (optionIndex, preset) => {
      await page.locator('.option').nth(optionIndex).click();
      await page.waitForSelector('.guess');
      await sleep(250);
      await page.locator('.preset', { hasText: preset }).click();
      await sleep(250);
      await page.getByRole('button', { name: /Lock in my read/ }).click();
      await page.waitForSelector('.split-track');
      await sleep(700);
    };

    // --- Shot 9: cards 2, 3 and 4 answered quickly. ---
    for (const [optionIndex, preset] of [
      [1, '25%'],
      [0, '75%'],
      [1, '25%'],
    ]) {
      await page.getByRole('button', { name: /Next card/ }).click();
      await page.waitForSelector('.dilemma-prompt');
      await sleep(300);
      await answerCard(optionIndex, preset);
    }
    await shot('cards 2-4 answered');

    // --- Shot 10: the fifth card, then the result screen. ---
    await page.getByRole('button', { name: /Next card/ }).click();
    await page.waitForSelector('.dilemma-prompt');
    await sleep(300);
    await answerCard(0, '50%');
    await page.getByRole('button', { name: /See my result/ }).click();
    await page.waitForSelector('.screen--result', { timeout: 10000 });
    await sleep(900);
    await shot('result screen');

    // Slow scroll down the result breakdown.
    await page.evaluate(async () => {
      const step = Math.ceil(window.innerHeight / 12);
      for (let i = 0; i < 8; i += 1) {
        window.scrollBy(0, step);
        await new Promise((done) => setTimeout(done, 90));
      }
    });
    await sleep(700);
    await shot('result breakdown');

    // --- Shot 11: pitch tomorrow's dilemma, straight from the result screen. ---
    await page.getByRole('button', { name: /Pitch tomorrow/ }).click();
    await page.waitForSelector('.sheet', { timeout: 10000 });
    await sleep(1400);
    await shot('community pitches');
    await page.getByRole('button', { name: 'Close' }).click();
    await sleep(700);

    console.log(`recording done in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  } finally {
    await page.close();
    await context.close();
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
