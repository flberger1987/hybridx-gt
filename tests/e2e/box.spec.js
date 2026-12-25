// The box: the way through the pages, and what stops when.
import { test, expect, connect, connectDemo, goTo, pageNow, messageOf, waitFrame, lastWrite, touchSession, pointIn, pickModel } from './helpers.js';

const RING = [1, 6, 2, 2, 2, 2, 4, 4, 4, 4, 3, 2], BOX = ['start', 'cars', 'track', 'analysis', 'settings'];
const HASH = { start: '#start', cars: '#autos', track: '#strecke', analysis: '#analyse', settings: '#einstellungen', drive: '#fahrt' };
const driving = (p) => expect(p.locator('.car .state').first()).toHaveText(/Einführungsrunde|Runde/);

test.describe('the way', () => {
  test.use({ begin: 'start' });
  test('begins in the box, five pages and the drive, the back button works', async ({ app: p }) => {
    await expect(p.locator('#rail a')).toHaveText(['Start', 'Autos', 'Strecke', 'Analyse', 'Einstellungen', 'Fahrt']);
    for (const q of [...BOX.slice(1), 'drive']) { await goTo(p, q); expect(new URL(p.url()).hash).toBe(HASH[q]); }
    await expect(p.locator('#rail')).toBeHidden();
    await p.goBack(); await expect(p.locator('body')).toHaveAttribute('data-page', 'settings'); await p.goBack(); await expect(p.locator('body')).toHaveAttribute('data-page', 'analysis');
    await goTo(p, 'drive'); await p.reload(); await expect(p.locator('body')).toHaveAttribute('data-page', 'start');       // a drive needs a car: it never begins there
    await goTo(p, 'track'); await p.reload(); await expect(p.locator('body')).toHaveAttribute('data-page', 'track');
  });
  test('each page has at most one main action, and the start page the next step', async ({ app: p }) => {
    const main = () => p.$$eval('button.primary', (els) => els.filter((e) => e.offsetParent).map((e) => e.textContent.trim()));
    for (const q of BOX) { await goTo(p, q); expect((await main()).length, q).toBeLessThanOrEqual(1); }
    await goTo(p, 'start'); expect(await main()).toEqual(['Auto verbinden']);
    await p.click('#startConnect'); await expect(p.locator('#steps [data-step="car"]')).toHaveClass('done'); expect(await main()).toEqual(['Strecke scannen']);
    await expect(p.locator('#startCar')).toContainText('Welches Modell');
  });
  test('without a track a second car waits, with the way to it', async ({ app: p }) => {
    await goTo(p, 'cars'); await connect(p); await p.click('#connect');
    await expect(messageOf(p, 'notice')).toContainText('Scanne zuerst die Strecke'); await p.click('#messageDo'); expect(await pageNow(p)).toBe('track');
  });
});

test.describe('stopping', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('a car driven by hand stops when the driver leaves the drive, also in realistic mode', async ({ app: p }) => {
    await connect(p); await goTo(p, 'drive');
    const T = await touchSession(p), g = await pointIn(p, '#throttleTrack', 0.5, 0.1);
    await T.start([{ x: g.x, y: g.y, id: 1 }]); await waitFrame(p, (f) => f.thr > 60);
    await p.goBack();                                                                       // with the thumb still down
    await waitFrame(p, (f) => f.thr === 0); await p.waitForTimeout(300); expect((await lastWrite(p)).thr).toBe(0); await T.end();
    // Keys drive only on the page „Fahrt“.
    await p.keyboard.down('ArrowUp'); await p.waitForTimeout(400); expect((await lastWrite(p)).thr).toBe(0); await p.keyboard.up('ArrowUp');
    await goTo(p, 'settings'); await p.selectOption('#mode', 'real'); await goTo(p, 'drive');
    await p.keyboard.down('KeyW'); await waitFrame(p, (f) => f.thr > 15); await p.click('#toBox'); await waitFrame(p, (f) => f.thr === 0, { timeout: 1000 }); await p.keyboard.up('KeyW');
  });
  test('Automodus goes on in the box; „Alle anhalten“ is on every page and stops all', async ({ app: p }) => {
    await connectDemo(p); await goTo(p, 'cars'); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(1);
    await expect(p.locator('#haltAll')).toBeHidden();
    const start = async () => { await goTo(p, 'cars'); await p.selectOption('#driver', 'auto'); await p.click('#raceAll'); await goTo(p, 'cars'); await driving(p); await expect(p.locator('.rival .state')).toHaveText(/fährt|sucht|Runde/); };
    await start();
    for (const q of BOX) { await goTo(p, q); await expect(p.locator('#haltAll'), q).toBeVisible(); }
    await goTo(p, 'cars'); await driving(p);                                                // still going after the walk
    for (const q of ['settings', 'track']) {
      await goTo(p, q); await p.click('#haltAll'); await expect(p.locator('#haltAll')).toBeHidden({ timeout: 4000 });
      await goTo(p, 'cars'); for (const i of [0, 1]) await expect(p.locator('.car .state').nth(i)).toHaveText('steht bereit');
      await start();
    }
    await goTo(p, 'drive'); await p.click('#stopAll'); await goTo(p, 'cars'); for (const i of [0, 1]) await expect(p.locator('.car .state').nth(i)).toHaveText('steht bereit');
  });
  test('a window in the background stops all cars and offers to go on', async ({ app: p }) => {
    await connectDemo(p); await p.click('#startAuto'); await goTo(p, 'cars'); await driving(p);
    await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    await expect(messageOf(p, 'halt')).toContainText('im Hintergrund'); await expect(p.locator('.car .state').first()).toHaveText('steht bereit'); await expect(p.locator('#driver')).toHaveValue('auto');
    await p.click('#messageDo'); await driving(p); await expect(p.locator('#message')).toBeHidden();
  });
  test('a setting that needs a standing car stops', async ({ app: p }) => {
    await connectDemo(p); await p.click('#startAuto'); await goTo(p, 'settings'); await expect(p.locator('#haltAll')).toBeVisible();
    await p.selectOption('#unit', 'mph'); await p.waitForTimeout(900); await expect(p.locator('#haltAll')).toBeVisible();           // this one does not
    await p.selectOption('#mode', 'real'); await expect(p.locator('#haltAll')).toBeHidden({ timeout: 4000 }); await expect(messageOf(p, 'halt')).toContainText('Einstellung');
  });
});

test.describe('keyboard', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'none' }, begin: 'start', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test('Tab reaches everything with a visible focus, Enter works it', async ({ app: p }) => {
    await p.locator('#rail a').first().focus();
    const seen = [];
    for (let i = 0; i < 9; i++) {
      const at = await p.evaluate(() => { const e = document.activeElement, s = getComputedStyle(e); return { what: e.id || e.dataset.go || e.tagName, ring: s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) >= 2 }; });
      seen.push(at.what); if (i) expect(at.ring, at.what).toBe(true); await p.keyboard.press('Tab');
    }
    expect(seen.slice(0, 9)).toEqual(['start', 'cars', 'track', 'analysis', 'settings', 'drive', 'startConnect', 'demoCar', 'track']);
    await p.locator('#rail a[data-go="settings"]').focus(); await p.keyboard.press('Enter'); expect(await pageNow(p)).toBe('settings');
    await p.locator('#sound').focus(); await p.keyboard.press('Space'); await expect(p.locator('#sound')).toHaveAttribute('aria-checked', 'false');       // nothing drives: Space presses the button
  });
  test('Space stops from everywhere and never starts', async ({ app: p }) => {
    await connectDemo(p); await goTo(p, 'cars'); await p.selectOption('#driver', 'auto');
    await p.locator('#raceAll').focus(); await p.keyboard.press('Enter'); await goTo(p, 'cars'); await driving(p);
    await p.locator('.run').first().focus(); await p.keyboard.press('Space'); const state = p.locator('.car .state').first(); await expect(state).toHaveText('steht bereit');
    await p.locator('.run').first().focus(); await p.keyboard.press('Space'); await p.waitForTimeout(500); await expect(state).toHaveText('steht bereit');       // the second Space
    await goTo(p, 'drive'); await p.locator('#driveAuto').focus(); await p.keyboard.press('Space'); await p.waitForTimeout(300); await expect(p.locator('#stopAll')).not.toHaveClass(/danger/);
    // A letter typed into a list is no shortcut.
    await goTo(p, 'cars'); await p.locator('#driver').focus(); await p.keyboard.press('KeyM'); expect(await pageNow(p)).toBe('cars'); await p.keyboard.press('KeyP'); await expect(state).toHaveText('steht bereit');
  });
});

// Without the 3D car the place beside the list goes away, the list stays.
test.describe('the car in 3D', () => {
  test.use({ begin: 'cars', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test('a missing showroom leaves the list alone', async ({ context, page }) => {
    await context.route('**/js/showroom.js', (r) => r.fulfill({ status: 404, body: '' })); await page.goto('/#autos');
    await expect(page.locator('body')).toHaveClass(/nostage/); await expect(page.locator('#showroom')).toBeHidden(); await expect(page.locator('#car')).toBeVisible(); await expect(page.locator('#stageName')).toBeHidden();
  });
  test('it shows the chosen car, starts and stops with the page', async ({ context, page }) => {
    await context.route('**/js/showroom.js', (r) => r.fulfill({ contentType: 'text/javascript', body: 'export async function createShowroom(c, { carId }) { const log = window.__room = [carId]; return { setCar: (i) => log.push(i), start: () => log.push("start"), stop: () => log.push("stop"), resize() {}, dispose() {} }; }' }));
    await page.goto('/#autos'); await expect.poll(() => page.evaluate(() => window.__room?.at(-1))).toBe('start');
    await pickModel(page, '50051022'); expect(await page.evaluate(() => window.__room.at(-1))).toBe('50051022');
    await page.click('#stageNext'); await expect(page.locator('#car')).toHaveAttribute('value', '50051023');
    await goTo(page, 'settings'); expect(await page.evaluate(() => window.__room.at(-1))).toBe('stop');
  });
});
