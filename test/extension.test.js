'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { chromium } = require('playwright');

const EXT = path.resolve(__dirname, '..', 'src');
const FIXTURES = path.join(__dirname, 'fixtures');

// Chrome derives an unpacked extension's ID from the SHA-256 of its absolute path.
const EXT_ID = [...crypto.createHash('sha256').update(fs.realpathSync(EXT)).digest('hex').slice(0, 32)]
  .map((c) => String.fromCharCode(97 + parseInt(c, 16)))
  .join('');

async function launch() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tubeskip-'));
  const context = await chromium.launchPersistentContext(userDataDir, {
    channel: 'chromium',
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`, '--autoplay-policy=no-user-gesture-required'],
  });
  const clip = fs.readFileSync(path.join(FIXTURES, 'clip.webm'));
  await context.route('https://www.youtube.com/**', (route) => {
    if (new URL(route.request().url()).pathname !== '/clip.webm') {
      return route.fulfill({ path: path.join(FIXTURES, 'watch.html'), contentType: 'text/html' });
    }
    // Range support so the video is seekable, as it is on YouTube.
    const m = /bytes=(\d+)-(\d*)/.exec(route.request().headers().range || '');
    const start = m ? Number(m[1]) : 0;
    const end = m && m[2] ? Number(m[2]) : clip.length - 1;
    return route.fulfill({
      status: m ? 206 : 200,
      contentType: 'video/webm',
      headers: { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes ${start}-${end}/${clip.length}` },
      body: clip.subarray(start, end + 1),
    });
  });
  const close = async () => {
    await context.close();
    fs.rmSync(userDataDir, { recursive: true, force: true });
  };
  return { context, close };
}

async function openWatch(context) {
  const page = await context.newPage();
  await page.goto('https://www.youtube.com/watch?v=test');
  await page.waitForFunction(() => document.querySelector('video').readyState >= 1);
  return page;
}

const visible = (page, sel) => page.$eval(sel, (el) => getComputedStyle(el).display !== 'none');

test('mutes and speeds up an ad without seeking, clicks Skip with a trusted click, hides ad slots, restores the user video', async () => {
  const { context, close } = await launch();
  try {
    const page = await openWatch(context);

    assert.equal(await visible(page, '#masthead-ad'), false);
    assert.equal(await visible(page, '#feed-ad'), false);
    assert.equal(await visible(page, '.ytp-ad-overlay-container'), false);
    assert.equal(await visible(page, '#feed-video'), true);

    // An ad starts (pre-roll or mid-roll, with a Skip button): the player gets .ad-showing.
    await page.evaluate(() => {
      const v = document.querySelector('video');
      window.seeks = 0;
      v.addEventListener('seeking', () => { window.seeks += 1; });
      v.playbackRate = 1.25;
      const b = document.createElement('button');
      b.className = 'ytp-skip-ad-button';
      b.textContent = 'Skip';
      window.skipClicks = [];
      b.onclick = (e) => { window.skipClicks.push(e.isTrusted); };
      const player = document.getElementById('movie_player');
      player.append(b);
      player.classList.add('ad-showing');
    });
    await page.waitForFunction(() => {
      const v = document.querySelector('video');
      return v.muted && v.playbackRate === 16;
    }, null, { timeout: 3000 });

    // YouTube ignores untrusted Skip clicks, so the only click allowed is a real (trusted) one, exactly once.
    // Untrusted seeks are an ad blocker signal and could jump the user's own video to its end: none allowed.
    await page.waitForFunction(() => window.skipClicks.length > 0, null, { timeout: 5000 });
    await page.waitForTimeout(800);
    assert.deepEqual(await page.evaluate(() => window.skipClicks), [true]);
    assert.equal(await page.evaluate(() => window.seeks), 0);

    // Ad ends: the user's own mute state and speed come back.
    await page.evaluate(() => document.getElementById('movie_player').classList.remove('ad-showing'));
    await page.waitForFunction(() => {
      const v = document.querySelector('video');
      return !v.muted && v.playbackRate === 1.25;
    }, null, { timeout: 3000 });

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${EXT_ID}/popup.html`);
    await popup.waitForFunction(() => Number(document.getElementById('skipped').textContent) >= 1);
  } finally {
    await close();
  }
});

test('popup toggle disables skipping and hiding', async () => {
  const { context, close } = await launch();
  try {
    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${EXT_ID}/popup.html`);
    await popup.waitForFunction(() => document.getElementById('enabled').checked);
    await popup.uncheck('#enabled');

    const page = await openWatch(context);
    await page.waitForFunction(() => document.documentElement.classList.contains('tubeskip-off'));
    assert.equal(await visible(page, '#masthead-ad'), true);

    await page.evaluate(() => document.getElementById('movie_player').classList.add('ad-showing'));
    await page.waitForTimeout(800);
    const state = await page.$eval('video', (v) => ({ muted: v.muted, rate: v.playbackRate }));
    assert.deepEqual(state, { muted: false, rate: 1 });
  } finally {
    await close();
  }
});
