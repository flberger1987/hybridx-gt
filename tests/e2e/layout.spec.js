import { devices } from '@playwright/test';
import { test, expect, touchSession, pointIn, goTo, connectDemo, configure, pageNow } from './helpers.js';

const knobs = (p) => p.evaluate(() => ({
  throttle: document.getElementById('throttleKnob').style.top,
  steer: document.getElementById('steerKnob').style.left,
}));
const RING = [1, 6, 2, 2, 2, 2, 4, 4, 4, 4, 3, 2], PAGES = ['start', 'cars', 'track', 'analysis', 'settings', 'drive'];

test.describe('landscape layout and two-thumb input', () => {
  test('fits the viewport without scrolling and shows no rotate hint', async ({ app: p }) => {
    const lay = await p.evaluate(() => ({
      vw: innerWidth, vh: innerHeight,
      sh: document.documentElement.scrollHeight, sw: document.documentElement.scrollWidth,
      rotate: getComputedStyle(document.getElementById('rotate')).display,
      barH: document.querySelector('.bar').offsetHeight,
    }));
    expect(lay.sh).toBeLessThanOrEqual(lay.vh);
    expect(lay.sw).toBeLessThanOrEqual(lay.vw);
    expect(lay.rotate).toBe('none');
    expect(lay.barH).toBeLessThanOrEqual(40);
  });

  test('throttle and steering work at the same time, independently', async ({ app: p }) => {
    const tz = (await pointIn(p, '#throttleTrack')).box;
    const sz = (await pointIn(p, '#steerTrack')).box;
    const T = await touchSession(p);
    const gas = { x: tz.x + tz.width / 2, y: tz.y + tz.height * 0.1, id: 1 };       // near the top: full gas
    const steer = { x: sz.x + sz.width * 0.3, y: sz.y + sz.height / 2, id: 2 };     // left of centre

    await T.start([gas]);
    await T.start([gas, steer]);
    expect(await knobs(p)).toEqual({ throttle: '10%', steer: '30%' });

    await T.move([gas, { ...steer, x: sz.x + sz.width * 0.9 }]);
    expect(await knobs(p)).toEqual({ throttle: '10%', steer: '90%' });

    // lift the gas finger only: throttle returns to centre, the steering finger keeps its grip
    await T.end([gas]);
    expect(await knobs(p)).toEqual({ throttle: '50%', steer: '90%' });

    await T.end();
    expect(await knobs(p)).toEqual({ throttle: '50%', steer: '50%' });
  });
});

// No page scrolls sideways, nothing sticks out, and the buttons over the drive do not cover each other.
const { defaultBrowserType: _, ...phone } = devices['iPhone 13 landscape'];
const SIZES = [['640x300', { ...phone, viewport: { width: 640, height: 300 } }], ['844x390', { ...phone, viewport: { width: 844, height: 390 } }], ['iPhone SE landscape', null], ['Pixel 7 landscape', null],
  ...[[1024, 768], [1440, 860], [1920, 1080]].map(([width, height]) => [`${width}x${height}`, { viewport: { width, height }, isMobile: false, hasTouch: false }])];
for (const [name, custom] of SIZES) {
  const { defaultBrowserType, ...dev } = custom ?? devices[name];
  test.describe(`size ${name}`, () => {
    test.use({ ...dev, settings: { mode: 'real', gearbox: 'manual', shifter: 'swipe', trackCodes: RING, camera: 'none' }, begin: 'start' });
    test('every page fits, empty and with three cars', async ({ app: p }) => {
      const wide = [];
      const check = async (label) => {
        for (const q of PAGES) {
          await goTo(p, q); await p.waitForTimeout(60);
          const out = await p.evaluate(() => {
            const box = document.getElementById('pages'), all = [...document.querySelectorAll('button, select, a, h1, h2, p, canvas, dl, .car, .panel')].filter((e) => e.offsetParent && e.getClientRects().length);
            return { page: document.documentElement.scrollWidth - innerWidth, box: box.scrollWidth - box.clientWidth, sticks: all.filter((e) => { const r = e.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).map((e) => e.id || e.className || e.tagName) };
          });
          if (out.page > 0 || out.box > 0 || out.sticks.length) wide.push(`${label} ${q}: ${JSON.stringify(out)}`);
        }
      };
      await check('empty');
      await connectDemo(p); await goTo(p, 'cars'); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(1); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(2);
      await check('three cars');
      expect(wide).toEqual([]);
      const boxes = await p.$$eval('.bar > button, .bar > .segments, #laps, #grid, #miniMap', (els) => els.filter((e) => e.getClientRects().length).map((e) => { const r = e.getBoundingClientRect(); return { n: e.id || 'segments', l: r.left, r: r.right, t: r.top, b: r.bottom }; }));
      const over = boxes.flatMap((a, i) => boxes.slice(i + 1).filter((b) => a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1).map((b) => `${a.n} over ${b.n}`));
      expect(over).toEqual([]);
    });
  });
}

test.describe('controls on the screen', () => {
  test.use({ viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test('at the computer they are off, a hint names the keys; the setting turns them on', async ({ app: p }) => {
    await expect(p.locator('#throttleZone')).toBeHidden(); await expect(p.locator('#steerZone')).toBeHidden(); await expect(p.locator('#keysHint')).toBeVisible();
    await configure(p, { pads: 'on' });
    await expect(p.locator('#throttleTrack')).toBeVisible(); await expect(p.locator('#steerTrack')).toBeVisible(); await expect(p.locator('#keysHint')).toBeHidden();
  });
});

test.describe('settings', () => {
  for (const [mode, controls] of [['arcade', 'sliders'], ['real', 'tilt']]) test.describe(`${mode}, ${controls}`, () => {
    test.use({ settings: { mode, controls }, begin: 'settings' });
    test('every entry says what it does', async ({ app: p }) => {
      const rows = await p.$$eval('#settingsList .entry', (els) => els.filter((e) => e.offsetParent).map((e) => ({ name: e.querySelector('label, b').textContent, text: e.querySelector('p').textContent })));
      expect(rows.length).toBeGreaterThanOrEqual(mode === 'real' ? 22 : 17);
      for (const r of rows) expect(r.text.length, r.name).toBeGreaterThan(15);
      const names = rows.map((r) => r.name); expect(names.includes('Neigung')).toBe(controls === 'tilt'); expect(names.includes('Getriebe')).toBe(mode === 'real');
    });
  });
  test('link to the source on GitHub opens in a new tab', async ({ app: p }) => {
    await goTo(p, 'settings');
    const a = p.locator('#settingsList a[href="https://github.com/l4ci/HybridX"]');
    await expect(a).toBeVisible();
    await expect(a).toHaveAttribute('target', '_blank');
  });
});

test('start watchdog: a broken module shows the error and a reload button', async ({ page }) => {
  await page.route('**/js/gauge.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export const nothing = 1;' }));  // stale module: missing exports
  await page.goto('/');
  await expect(page.locator('#bootError')).toBeVisible();
  await expect(page.locator('#bootError pre')).not.toBeEmpty(); await expect(page.locator('#bootError button')).toBeVisible();
});

test('start watchdog stays hidden when the app starts', async ({ page }) => {
  await page.goto('/');
  await page.waitForTimeout(900);
  await expect(page.locator('#bootError')).toBeHidden(); expect(await pageNow(page)).toBe('start');
});
