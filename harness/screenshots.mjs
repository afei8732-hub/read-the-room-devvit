import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { chromium } from 'playwright';

const ROOT = resolve(process.cwd(), 'dist/harness');
const OUT = resolve(process.cwd(), 'screenshots');
const PORT = Number(process.env.HARNESS_PORT ?? 4173);
const CHROMIUM = process.env.CHROMIUM_PATH ?? '/usr/bin/chromium';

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

const shot = async (page, name, fullPage = false) => {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(260);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage });
  console.log(`captured screenshots/${name}.png`);
};

async function main() {
  const server = await serve();
  const browser = await chromium.launch({
    executablePath: CHROMIUM,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--force-color-profile=srgb'],
  });

  const base = `http://127.0.0.1:${PORT}/harness/index.html`;

  try {
    const inline = await browser.newPage({ viewport: { width: 420, height: 470 }, deviceScaleFactor: 2 });
    await inline.goto(`${base}?variant=inline`, { waitUntil: 'networkidle' });
    await inline.waitForSelector('.hero');
    await shot(inline, '01-inline-start');
    await inline.close();

    const page = await browser.newPage({ viewport: { width: 900, height: 1150 }, deviceScaleFactor: 2 });
    await page.goto(`${base}?variant=expanded`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.hero');
    await shot(page, '02-expanded-start');

    await page.getByRole('button', { name: 'Room leaders' }).click();
    await page.waitForSelector('.sheet .board-list');
    await shot(page, '07-leaderboard');
    await page.getByRole('button', { name: 'Close' }).click();

    await page.getByRole('button', { name: /Enter the room/ }).click();
    await page.waitForSelector('.dilemma-prompt');
    await shot(page, '03-card-prompt');

    await page.locator('.option').first().click();
    await page.waitForSelector('.guess');
    await page.locator('.preset', { hasText: '75%' }).click();
    await shot(page, '04-card-guess');

    await page.getByRole('button', { name: /Lock in my read/ }).click();
    await page.waitForSelector('.split-track');
    await page.waitForTimeout(1100);
    await shot(page, '05-reveal');

    for (let i = 0; i < 4; i += 1) {
      await page.getByRole('button', { name: /Next card|See my result/ }).click();
      await page.waitForSelector('.dilemma-prompt');
      await page.locator('.option').nth(i % 2).click();
      await page.waitForSelector('.guess');
      await page.getByRole('button', { name: /Lock in my read/ }).click();
      await page.waitForSelector('.split-track');
      await page.waitForTimeout(400);
    }

    await page.getByRole('button', { name: /See my result/ }).click();
    await page.waitForSelector('.ring-score');
    await page.waitForTimeout(900);
    await shot(page, '06-result', true);

    await page.getByRole('button', { name: /Pitch tomorrow/ }).click();
    await page.waitForSelector('.suggest-form');
    await page.waitForTimeout(320);
    await shot(page, '08-suggestions');

    await page.close();
  } finally {
    await browser.close();
    await new Promise((done) => server.close(done));
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
