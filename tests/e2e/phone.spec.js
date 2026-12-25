// The remote control on the phone alone: the computer is played here. With the real app: track.spec.js, "several cars".
import { test as base, expect } from '@playwright/test';
import { touchSession, pointIn } from './helpers.js';

const CARS = [['me', '911 Red Devil', 'dein Auto', true], ['r1', 'Porsche 911 Absolute Racing', 'fährt selbst', true], ['r2', 'BMW M4 GT3', 'Handy 2', false]].map(([key, name, who, free]) => ({ key, name, who, free, colour: '#2b9be0' }));
const CAR = { type: 'car', cars: CARS, key: 'me', name: '911 Red Devil', colour: '#e2001a', v: 0, lap: 1, last: null, best: null, off: '', auto: false, locked: false, link: true, t: 0 };

const test = base.extend({
  // pc: what the computer says (set pc.car), what it heard (pc.got), and whether it is there at all (pc.up).
  pc: async ({ page }, use) => {
    const pc = { car: CAR, up: true, no: null, got: [], pad: () => pc.got.filter((m) => m.type === 'pad').at(-1), said: (t) => pc.got.filter((m) => m.type === t).length }, open = new Set(), errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.routeWebSocket('**/pad', (ws) => {
      if (!pc.up) return ws.close();
      open.add(ws); ws.onClose(() => open.delete(ws)); ws.onMessage((d) => { const m = JSON.parse(d); pc.got.push(m); if (m.type === 'join' && pc.no) { ws.send(JSON.stringify({ type: 'no', why: pc.no })); ws.close(); } });
    });
    const timer = setInterval(() => { if (pc.car) for (const ws of open) ws.send(JSON.stringify(pc.car)); }, 60);
    pc.gone = async () => { pc.up = false; for (const ws of open) await ws.close(); open.clear(); };
    await page.goto('/phone.html#ABC234'); await use(pc); clearInterval(timer); expect(errors).toEqual([]);
  },
});
const thumb = async (p, sel, fx, fy, id) => { const { x, y } = await pointIn(p, sel, fx, fy); return { x, y, id }; };
const shift = (p, sel) => p.$eval(`${sel} .cap`, (e) => { const m = new DOMMatrix(getComputedStyle(e).transform); return m.e + m.f; });

test('two thumbs: gas, brake and steering at the same time, the knob follows at once', async ({ page: p, pc }) => {
  await expect(p.locator('#state')).toHaveText('Bereit'); await expect(p.locator('#gate')).toBeHidden();
  const T = await touchSession(p), gas = await thumb(p, '#gas', 0.5, 0.02, 1), steer = await thumb(p, '#steer', 0.98, 0.4, 2), box = await p.locator('#gas').boundingBox();
  await T.start([gas]); expect(await shift(p, '#gas')).toBeCloseTo(-(box.height / 2 - 43), 0); await T.start([gas, steer]);
  await expect.poll(() => [pc.pad().g, pc.pad().s]).toEqual([1, 1]); await expect(p.locator('#state')).toHaveText('Du fährst');
  await T.move([{ ...gas, y: box.y + box.height * 0.9 }, steer]); await expect.poll(() => pc.pad()?.g).toBeLessThan(-0.8);
  // Off the gas: the value is gone at once, the knob takes its time. The other thumb holds.
  await T.end([gas]); await expect.poll(() => [pc.pad().g, pc.pad().s]).toEqual([0, 1]); await expect.poll(() => shift(p, '#gas')).toBe(0);
  await T.end([steer]); await expect.poll(() => pc.pad()?.s).toBe(0);
  // In the middle nothing happens.
  await T.start([await thumb(p, '#gas', 0.5, 0.52, 1)]); await p.waitForTimeout(120); expect(pc.pad().g).toBe(0); await T.end();
});

for (const [name, leave] of [
  ['the page is covered', (p) => p.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); })],
  ['the page loses the focus', (p) => p.evaluate(() => dispatchEvent(new Event('blur')))], ['the page is left', (p) => p.evaluate(() => dispatchEvent(new Event('pagehide')))],
  ['the touch is broken off', async (p, T) => { await T.cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); }],
  ['the finger is on stop', async (p, T, held) => { const s = await thumb(p, '#stop', 0.5, 0.5, 3); await T.start([held, s]); }],
  ['the choice of cars opens', (p) => p.locator('#name').dispatchEvent('click', { detail: 0 })],
]) test(`gas goes off when ${name}, and stays off under the resting thumb`, async ({ page: p, pc }) => {
  await expect(p.locator('#state')).toHaveText('Bereit'); const T = await touchSession(p), gas = await thumb(p, '#gas', 0.5, 0.1, 1);
  await T.start([gas]); await expect.poll(() => pc.pad()?.g).toBeGreaterThan(0.8);
  await leave(p, T, gas); await expect.poll(() => pc.pad()?.g).toBe(0);
  if (!name.includes('broken')) { await T.move([{ ...gas, y: gas.y + 6 }]); await p.waitForTimeout(150); expect(pc.pad().g).toBe(0); }
  expect(pc.said('stop')).toBe(name.includes('stop') ? 1 : 0);
});

test('drives by itself, says why not, and stops', async ({ page: p, pc }) => {
  await expect(p.locator('#self')).toHaveAttribute('aria-pressed', 'true'); await p.locator('#auto').click(); await expect.poll(() => pc.said('auto')).toBe(1);
  await expect(p.locator('#note')).toHaveText('Der Automodus startet nicht. Sieh am Rechner nach.', { timeout: 4000 });
  pc.car = { ...CAR, auto: true, v: 1.234, lap: 3, last: 12.04, best: 71.5 }; await expect(p.locator('#note')).toHaveText('Fährt selbst. Gas übernimmt.'); await expect(p.locator('#auto')).toHaveAttribute('aria-pressed', 'true');
  await expect(p.locator('#speed')).toHaveText('1,2'); await expect(p.locator('#lap')).toHaveText('3'); await expect(p.locator('#last')).toHaveText('12,04'); await expect(p.locator('#best')).toHaveText('1:11,50');
  await p.locator('#self').click(); await expect.poll(() => pc.said('handover')).toBe(1); pc.car = { ...pc.car, count: 2 }; await expect(p.locator('#count b')).toHaveText('2'); pc.car = { ...pc.car, count: 0, ending: true }; await expect(p.locator('#count')).toBeHidden(); await expect(p.locator('#state')).toHaveText('Zum Start'); await p.locator('#stop').click(); await expect.poll(() => pc.said('stop')).toBe(1); pc.car = CAR; await expect(p.locator('#state')).toHaveText('Angehalten'); await expect(p.locator('#note')).toHaveText('');
  // Stopped from the computer: the same picture.
  pc.car = { ...CAR, auto: true }; await expect(p.locator('#state')).toHaveText('Automodus'); pc.car = CAR; await expect(p.locator('#state')).toHaveText('Angehalten');
  for (const [say, state, note] of [[{ off: 'neben der Strecke' }, 'Neben der Strecke', 'Stelle das Auto zurück auf die Strecke.'], [{ off: 'hängt fest' }, 'Hängt fest', 'Schau nach, was im Weg ist.'], [{ link: false }, 'Nicht verbunden', 'Das Auto antwortet nicht. Der Rechner verbindet neu.']]) { pc.car = { ...CAR, ...say }; await expect(p.locator('#state')).toHaveText(state); await expect(p.locator('#note')).toHaveText(note); }
  pc.car = { ...CAR, locked: true }; const T = await touchSession(p); await T.start([await thumb(p, '#gas', 0.5, 0.2, 1)]); await expect(p.locator('#note')).toHaveText('Gas kurz loslassen.');
});

test('choosing a car: opens by itself, a taken one cannot be chosen', async ({ page: p, pc }) => {
  pc.car = { type: 'car', none: true, name: 'Handy 1', cars: [] }; await expect(p.locator('#gate h1')).toHaveText('Noch kein Auto verbunden');
  pc.car = { ...pc.car, cars: CARS }; await expect(p.locator('#pick')).toBeVisible(); await expect(p.locator('#closePick')).toBeHidden(); await expect(p.locator('.take')).toHaveCount(3); await expect(p.locator('.take').last()).toBeDisabled(); await expect(p.locator('.take').last()).toContainText('Handy 2 fährt');
  await p.locator('.take').nth(1).click(); await expect.poll(() => pc.got.find((m) => m.type === 'take')?.key).toBe('r1');
  pc.car = { ...CAR, key: 'r1', name: CARS[1].name }; await expect(p.locator('#pick')).toBeHidden(); await expect(p.locator('#name')).toContainText('Absolute Racing');
  await p.locator('#name').click(); await expect(p.locator('#cars [aria-pressed="true"]')).toContainText('Absolute Racing');
  await p.locator('.mark').first().click(); await expect.poll(() => pc.got.find((m) => m.type === 'mark')).toMatchObject({ key: 'me', on: true }); await expect(p.locator('.mark').first()).toHaveAttribute('aria-checked', 'true');
  pc.car = { ...pc.car, race: { n: 2, run: 0, ending: 0 } }; await expect(p.locator('#raceGo')).toHaveText('2 Autos im Automodus starten'); await p.click('#raceGo'); await expect.poll(() => pc.got.find((m) => m.type === 'race')?.go).toBe('start'); await p.locator('#closePick').click(); await expect(p.locator('#pick')).toBeHidden(); expect(pc.said('take')).toBe(1);
});

test('without a connection there are no controls, and it comes back by itself', async ({ page: p, pc }) => {
  await expect(p.locator('#state')).toHaveText('Bereit'); const T = await touchSession(p); await T.start([await thumb(p, '#gas', 0.5, 0.1, 1)]); await expect.poll(() => pc.pad()?.g).toBeGreaterThan(0.8);
  await pc.gone(); await expect(p.locator('#gate h1')).toHaveText('Verbindung weg'); await expect(p.locator('#gate h1')).toHaveText('Der Rechner antwortet nicht', { timeout: 8000 });
  pc.got.length = 0; pc.up = true; await expect(p.locator('#gate')).toBeHidden({ timeout: 4000 }); await p.waitForTimeout(150); expect(pc.pad().g, 'the old thumb does not drive').toBe(0);
  pc.car = null; await expect(p.locator('#gate h1')).toHaveText('Warte auf die App am Rechner', { timeout: 4000 });
});

test('a code that is not valid, no code, and no place left', async ({ page: p, pc }) => {
  await expect(p.locator('#state')).toHaveText('Bereit'); pc.no = 'code'; await p.evaluate(() => { location.hash = 'FALSCH'; }); await expect(p.locator('#gate h1')).toHaveText('Der Code gilt nicht mehr');
  await p.evaluate(() => { location.hash = ''; }); await expect(p.locator('#gate h1')).toHaveText('Scanne den Code am Rechner');
  pc.no = 'full'; await p.evaluate(() => { location.hash = 'ABC234'; }); await expect(p.locator('#gate h1')).toHaveText('Alle Plätze sind belegt', { timeout: 4000 }); pc.no = null; await p.locator('#retry').click(); await expect(p.locator('#gate')).toBeHidden({ timeout: 4000 });
});

test('nothing sticks out, on every size', async ({ page: p, pc }) => {
  pc.car = { ...CAR, name: 'BMW M4 Walkenhorst Motorsport', link: false, lap: 128, last: 71.23, best: 11.11 };
  for (const [width, height] of [[667, 375], [667, 325], [844, 390], [932, 430], [390, 844], [320, 568]]) {
    await p.setViewportSize({ width, height }); await expect(p.locator('#note')).not.toHaveText('');
    expect(await p.evaluate(() => [...document.querySelectorAll('header > *, main > *, #tempo, #note, .segments button')].filter((e) => { const r = e.getBoundingClientRect(); return r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5 || !e.matches('.pad') && e.scrollWidth > e.clientWidth + 1; }).map((e) => e.id || e.textContent)), `${width}x${height}`).toEqual([]);
    for (const sel of ['#stop', '#auto', '#name']) expect((await p.locator(sel).boundingBox()).height, sel).toBeGreaterThanOrEqual(38);
  }
});
