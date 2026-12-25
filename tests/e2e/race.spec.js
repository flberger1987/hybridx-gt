// A race with the simulated cars, controllers, and the hand-over to a phone. The course of a race: race.test.mjs.
import { test, expect, connectDemo, goTo, messageOf } from './helpers.js';

const RING = [0x01, 0x02, 0x03, 0x04, 0x04, 0x02, 0x02, 0x04, 0x04, 0x02, 0x02, 0x02, 0x02, 0x02, 0x02, 0x03, 0x04, 0x04, 0x02, 0x04, 0x02, 0x04, 0x02, 0x02, 0x02];
const base = { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'none', pilotLevel: 'fast', rivalLevel: 'fast' };
const PADS = `window.__pads = []; navigator.getGamepads = () => window.__pads; window.__pad = (index, id) => ({ id, index, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })) });`;
const cars = (p) => p.evaluate(async () => (await import('/js/rivals.js')).units().map((u) => { const i = u.info(); return i.auto ? 'auto' : i.held ? 'held' : 'free'; }));
const press = (p, pad, button, value) => p.evaluate(([i, b, v]) => { window.__pads[i].buttons[b] = { value: v, pressed: v > 0.1 }; }, [pad, button, value]);
const two = async (p) => { await connectDemo(p); await goTo(p, 'cars'); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(1); };

test.describe('race', () => {
  test.use({ settings: { ...base, raceLaps: 3, raceStart: 'flying' }, begin: 'start', viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test('warm-up, flying start with a count, laps, and it can be called off', async ({ app: p, errors }) => {
    test.setTimeout(120_000); await two(p); await expect(p.locator('#raceStart')).toHaveValue('flying'); await p.click('#racing');
    await expect(p.locator('body')).toHaveAttribute('data-page', 'drive'); await expect(messageOf(p, 'race')).toContainText('Aufwärmrunde'); expect(await cars(p)).toEqual(['auto', 'auto']); await expect(p.locator('#raceDrive')).toBeHidden();
    await p.keyboard.down('ArrowUp'); await p.waitForTimeout(500); expect(await cars(p), 'no hand counts yet').toEqual(['auto', 'auto']);
    await expect(p.locator('#startLights')).toBeVisible({ timeout: 90_000 }); await expect(p.locator('#lightsText')).toHaveText('Los!', { timeout: 8000 }); await expect.poll(() => cars(p)).toEqual(['held', 'auto']); await expect(p.locator('#lapNo')).toHaveText('Runde 1/3'); await expect(p.locator('#startLights')).toBeHidden();
    await p.keyboard.press('Space'); await p.keyboard.up('ArrowUp'); await expect.poll(() => cars(p)).toEqual(['free', 'free']); await expect(p.locator('#raceDrive')).toBeVisible(); await expect(p.locator('#lapNo')).not.toContainText('/3'); expect(errors).toEqual([]);
  });
});

test.describe('controllers', () => {
  test.use({ settings: base, begin: 'start', viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test('the first has the seat, the second a car of its own; buttons for Automodus, camera, car and stop', async ({ context, app: p, errors }) => {
    void context; await p.evaluate(PADS); await two(p);
    await p.evaluate(() => { window.__pads = [window.__pad(0, 'Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)'), window.__pad(1, 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)')]; });
    const drivers = p.locator('select[title="Fahrer"]'); await expect(drivers.first()).toHaveValue('me'); await expect(drivers.nth(1)).toHaveValue('g1'); await expect(drivers.nth(1).locator('option:checked')).toHaveText('DualSense-Controller 2');
    await goTo(p, 'drive'); await press(p, 1, 7, 0.6); await expect.poll(() => cars(p)).toEqual(['free', 'held']); await press(p, 0, 7, 0.4); await expect.poll(() => cars(p)).toEqual(['held', 'held']); await press(p, 0, 7, 0); await press(p, 1, 7, 0); await expect.poll(() => cars(p)).toEqual(['free', 'free']);
    await press(p, 1, 9, 1); await expect.poll(() => cars(p)).toEqual(['free', 'auto']); await press(p, 1, 9, 0); await press(p, 0, 8, 1); await expect.poll(() => cars(p)).toEqual(['free', 'free']); await press(p, 0, 8, 0);
    // Without the second controller its car is free, and the first can change over to it.
    await p.evaluate(() => { window.__pads = [window.__pads[0]]; }); await expect(messageOf(p, 'rival')).toContainText('DualSense-Controller 2 ist weg'); await press(p, 0, 15, 1); await expect(p.locator('#order .seat').nth(1)).toHaveAttribute('aria-pressed', 'true'); await press(p, 0, 15, 0); await press(p, 0, 7, 0.5); await expect.poll(() => cars(p)).toEqual(['free', 'held']); await press(p, 0, 7, 0); expect(errors).toEqual([]);
  });
});

test.describe('hand-over', () => {
  test.use({ settings: base, begin: 'start' });
  test('a phone that takes a driving car counts down first, the gas counts from zero on', async ({ app: p, context, errors }) => {
    await connectDemo(p); await goTo(p, 'drive'); await p.click('#driveAuto'); await p.click('#phoneBtn'); await expect(p.locator('#phoneQr')).toBeVisible();
    const link = new URL(await p.locator('#phoneLink').textContent()); link.hostname = '127.0.0.1'; const q = await context.browser().newPage({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }); await q.goto(link.href); await expect(q.locator('#state')).toHaveText('Automodus');
    await q.locator('#self').click(); await expect(q.locator('#count')).toBeVisible(); await expect(q.locator('#count b')).toHaveText(/[123]/); expect(await cars(p)).toEqual(['auto']); await expect(q.locator('#count')).toBeHidden({ timeout: 5000 }); await expect.poll(() => cars(p)).toEqual(['free']); await expect(q.locator('#self')).toHaveAttribute('aria-pressed', 'true'); await q.close(); expect(errors).toEqual([]);
  });
});

test.describe('the way to a race', () => {
  test.use({ settings: { ...base, raceLaps: 3 }, begin: 'start', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });
  test('cars, a phone paired at its car, who against whom, start', async ({ app: p, context, errors }) => {
    await p.click('#demoCar'); await expect(p.locator('#steps .now h2')).toHaveText('Autos und Fahrer'); await p.click('#startMore'); await expect(p.locator('.who')).toHaveCount(2); await p.click('#startMore'); await expect(p.locator('.who')).toHaveCount(3);
    // The code of a car: who scans it has this car, without asking.
    await p.locator('.who .pair').nth(1).click(); await expect(p.locator('#pairQr')).toBeVisible(); const link = new URL(await p.locator('#pairLink').textContent()); expect(link.hash).toMatch(/^#[A-Z2-9]{6}-r\d+$/); link.hostname = '127.0.0.1';
    const q = await context.browser().newPage({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }); await q.goto(link.href); await expect(p.locator('#pair')).toBeHidden(); await expect(q.locator('#pick')).toBeHidden(); await expect(q.locator('#car')).toHaveText('Absolute Racing'); await expect(p.locator('.who select').nth(1).locator('option:checked')).toHaveText('Handy 1'); await expect(p.locator('.who .pair').nth(1)).toBeHidden();
    await p.click('#startNext'); const mode = (m) => p.locator(`#modes [data-mode="${m}"]`); await expect(mode('mixed')).toHaveAttribute('aria-pressed', 'true'); await expect(p.locator('#modeText')).toContainText('Walkenhorst Motorsport Nr. 34: Automodus');
    await mode('people').click(); await expect(p.locator('#modeText')).toContainText('Walkenhorst Motorsport Nr. 34: fährt nicht mit'); await p.click('#startRace'); await expect(messageOf(p, 'race')).toContainText('Aufwärmrunde'); await expect.poll(() => cars(p)).toEqual(['auto', 'auto', 'free']); await p.keyboard.press('Space'); await expect.poll(() => cars(p)).toEqual(['free', 'free', 'free']);
    // All by themselves: the phone keeps its car, but the car drives.
    await goTo(p, 'start'); await mode('auto').click(); await p.click('#startRace'); await expect.poll(() => cars(p)).toEqual(['auto', 'auto', 'auto']); await p.keyboard.press('Space'); await q.close(); expect(errors).toEqual([]);
  });
  test('with one driver people against people is not offered', async ({ app: p }) => {
    await p.click('#demoCar'); await p.click('#startMore'); await expect(p.locator('.who')).toHaveCount(2); await p.click('#startNext'); await expect(p.locator('#modes [data-mode="people"]')).toBeDisabled(); await expect(p.locator('#modeText')).toContainText('kopple noch ein Handy'); await p.click('#startBack'); await expect(p.locator('#steps .now h2')).toHaveText('Autos und Fahrer');
  });
});
