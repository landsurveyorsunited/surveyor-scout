// Phone and tablet layout guard: the main lists must not scroll sideways, and on a phone the first
// card (or the empty-state notice) must be on screen without scrolling.
// Runs against a served copy of the app (SCOUT_URL, default http://localhost:8081) in headless Chromium.
// Skips itself when no browser or server is available, so the server-only suites still run anywhere.
import { test } from 'node:test';
import assert from 'node:assert/strict';

const BASE = (process.env.SCOUT_URL || 'http://localhost:8081').replace(/\/$/, '');
const CHROME = process.env.CHROME_PATH || '/usr/bin/chromium';
const PUPPETEER = process.env.PUPPETEER_PATH || '/opt/screenshot/node_modules/puppeteer-core/lib/esm/puppeteer/puppeteer-core.js';

const ROUTES = ['/#/jobs', '/#/directory', '/#/events'];
const SIZES = [{ name: 'phone', width: 390, height: 844 }, { name: 'tablet', width: 768, height: 1024 }];
const BOTTOM_NAV = 64;

async function setup() {
  let puppeteer;
  try { puppeteer = (await import(PUPPETEER)).default; } catch { return { skip: 'puppeteer-core not found (set PUPPETEER_PATH)' }; }
  try { const r = await fetch(BASE + '/'); if (!r.ok) return { skip: `server at ${BASE} returned ${r.status}` }; }
  catch { return { skip: `no server at ${BASE} (set SCOUT_URL)` }; }
  try {
    const browser = await puppeteer.launch({ executablePath: CHROME, pipe: true, args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    return { browser };
  } catch (e) { return { skip: `could not start Chromium: ${e.message}` }; }
}

const env = await setup();

for (const size of SIZES) {
  for (const route of ROUTES) {
    test(`${size.name} ${size.width}px ${route}: no sideways scroll${size.name === 'phone' ? ', first card above the fold' : ''}`, { skip: env.skip || false, timeout: 90_000 }, async () => {
      const page = await env.browser.newPage();
      try {
        await page.setViewport({ width: size.width, height: size.height, isMobile: size.name === 'phone', hasTouch: size.name === 'phone' });
        await page.evaluateOnNewDocument(() => { try { localStorage.setItem('scoutSplashSeen', '1'); } catch {} });
        await page.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 60_000 });
        await page.waitForSelector('[data-scout-card]', { visible: true, timeout: 45_000 });
        await new Promise((r) => setTimeout(r, 800)); // let enter animations settle

        const m = await page.evaluate(() => {
          const card = document.querySelector('[data-scout-card]');
          const r = card ? card.getBoundingClientRect() : null;
          return {
            innerWidth: window.innerWidth, innerHeight: window.innerHeight,
            docWidth: document.documentElement.scrollWidth, bodyWidth: document.body.scrollWidth,
            card: r && { top: r.top, height: r.height },
          };
        });

        assert.ok(m.docWidth <= m.innerWidth + 1, `page is ${m.docWidth}px wide in a ${m.innerWidth}px viewport`);
        assert.ok(m.bodyWidth <= m.innerWidth + 1, `body is ${m.bodyWidth}px wide in a ${m.innerWidth}px viewport`);
        if (size.name === 'phone') {
          assert.ok(m.card, 'no card found');
          const needed = Math.min(m.card.height, 120);
          const visibleBottom = m.innerHeight - BOTTOM_NAV;
          assert.ok(m.card.top + needed <= visibleBottom,
            `first card starts at ${Math.round(m.card.top)}px; ${needed}px of it must fit above ${visibleBottom}px`);
        }
      } finally {
        await page.close();
      }
    });
  }
}

// Landing page: the search box and the globe band both start inside the first screen, nothing scrolls sideways.
for (const size of SIZES) {
  test(`${size.name} ${size.width}px landing: search and globe in the first screen`, { skip: env.skip || false, timeout: 90_000 }, async () => {
    const page = await env.browser.newPage();
    try {
      await page.setViewport({ width: size.width, height: size.height, isMobile: size.name === 'phone', hasTouch: size.name === 'phone' });
      await page.evaluateOnNewDocument(() => { try { localStorage.setItem('scoutSplashSeen', '1'); } catch {} });
      await page.goto(BASE + '/#/', { waitUntil: 'domcontentloaded', timeout: 60_000 });
      await page.waitForSelector('#where', { visible: true, timeout: 45_000 });
      await page.waitForSelector('.half-globe', { timeout: 20_000 });
      const m = await page.evaluate(() => {
        const g = document.querySelector('.half-globe').getBoundingClientRect();
        const w = document.querySelector('#where').getBoundingClientRect();
        return { innerWidth, innerHeight, docWidth: document.documentElement.scrollWidth, globe: { top: g.top, height: g.height, width: g.width }, whereBottom: w.bottom };
      });
      assert.ok(m.docWidth <= m.innerWidth + 1, `page is ${m.docWidth}px wide in a ${m.innerWidth}px viewport`);
      assert.ok(m.whereBottom < m.innerHeight / 2, 'search box should be in the top half of the screen');
      assert.ok(m.globe.height >= 150, `globe band is only ${m.globe.height}px tall`);
      assert.ok(m.globe.top + m.globe.height * 0.5 <= m.innerHeight - (size.name === 'phone' ? BOTTOM_NAV : 0),
        `globe band starts at ${Math.round(m.globe.top)}px; at least half of it must be in the first screen`);
      assert.ok(m.globe.width <= m.innerWidth + 1, 'globe band is wider than the screen');
    } finally {
      await page.close();
    }
  });
}

test('close browser', { skip: env.skip || false }, async () => { await env.browser?.close(); });
