// The pictures for the README, taken from the app with simulated cars. On a computer with a graphics card:
//   node tools/screenshots.mjs [language, default en] [folder, default docs/img]
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const root = fileURLToPath(new URL('../', import.meta.url)), lang = process.argv[2] ?? 'en', out = process.argv[3] ?? `${root}docs/img`, port = 4950;
const RING = [1, 2, 3, 4, 4, 2, 2, 4, 4, 2, 2, 2, 2, 2, 2, 3, 4, 4, 2, 4, 2, 4, 2, 2, 2];
const server = spawn('node', ['tests/serve.mjs', String(port)], { cwd: root, env: { ...process.env, PHONE_PORT: String(port + 1), PHONE_BIND: '127.0.0.1' } }); await mkdir(out, { recursive: true }); await new Promise((r) => setTimeout(r, 700));
const browser = await chromium.launch({ channel: 'chromium', args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1.5, locale: lang }), p = await context.newPage(), wait = (ms) => p.waitForTimeout(ms);
  const shot = (name, page = p) => page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 82 }), to = (page) => p.evaluate((h) => { if (document.body.dataset.page === 'drive') document.getElementById('toBox').click(); document.querySelector(`#rail a[data-go="${h}"]`).click(); }, page);
  const phase = () => p.evaluate(async () => (await import('/js/race-panel.js')).phase()), until = async (want, seconds) => { for (let i = 0; i < seconds * 20; i++) { if (await phase() === want) return; await wait(50); } throw new Error(`no ${want}`); };
  const set = (o) => p.evaluate(async (x) => { const { settings } = await import('/js/settings.js'); for (const [k, v] of Object.entries(x)) settings.set(k, v); }, o);
  await p.goto(`http://localhost:${port}/`); await p.evaluate((s) => localStorage.setItem('hybridx.settings', JSON.stringify(s)), { ver: 3, lang, mode: 'arcade', aids: 'sport', camera: 'chase', daytime: 'day', pilotLevel: 'fast', rivalLevel: 'fast', raceLaps: 5, trackCodes: RING, car: '50051005' }); await p.reload(); await wait(600);
  await p.click('#demoCar'); await wait(400); await to('cars'); await p.click('#connect'); await wait(500); await p.click('#connect'); await wait(700);
  await p.evaluate(async () => { const r = await import('/js/rivals.js'); r.setModel(r.cars[0], '50051027'); r.setModel(r.cars[1], '50051010'); }); await p.evaluate(() => document.querySelector('.car').dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }))); await wait(6500); await shot('cars');
  await to('start'); await p.click('#startNext'); await wait(1500); await shot('way'); await to('cars'); await wait(500);
  await p.click('#car'); await wait(1800); await p.hover('[data-car="50051052"]'); await wait(1500); await shot('gallery'); await p.keyboard.press('Escape');
  await p.selectOption('#driver', 'auto'); await p.click('#racing'); await until('lights', 100); await p.evaluate(async () => { const r = await import('/js/rivals.js'), g = await import('/js/race-panel.js'); void g; const last = r.grid().sort((a, b) => b.place - a.place)[0]; r.sitIn(last.key); }); await wait(1500); await shot('start');
  await until('race', 10); await wait(2600); await shot('hero'); await wait(5000); await set({ camera: 'cockpit' }); await wait(1800); await shot('cockpit');
  // The phone, driving one of the cars.
  await p.evaluate(() => document.getElementById('phoneBtn').dispatchEvent(new MouseEvent('click', { detail: 0 }))); await wait(700); const link = new URL(await p.locator('#phoneLink').textContent()); link.hostname = '127.0.0.1';
  const q = await (await browser.newContext({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, locale: lang })).newPage(); await q.goto(link.href); await q.waitForTimeout(700); await q.locator('.take').nth(1).click(); await wait(2800);
  await q.evaluate(() => { const g = document.getElementById('gas'), b = g.getBoundingClientRect(), s = document.getElementById('steer'), c = s.getBoundingClientRect(); g.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: b.left + b.width / 2, clientY: b.top + b.height * 0.24 })); s.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 2, clientX: c.left + c.width * 0.62, clientY: c.top + c.height / 2 })); }).catch(() => {}); await q.waitForTimeout(1600); await shot('phone', q);
  await p.keyboard.press('Space'); await wait(1500); await set({ camera: 'none' }); await to('cars'); await p.click('#raceAll'); await wait(26000); await p.keyboard.press('KeyM'); await wait(900); await shot('analysis');
  console.log('pictures in', out);
} finally { await browser.close(); server.kill(); }
