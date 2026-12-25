// The languages: from the browser, from the settings, on the phone page.
import { test, expect, connectDemo, goTo, messageOf } from './helpers.js';

const RING = [0x01, 0x02, 0x03, 0x04, 0x04, 0x02, 0x02, 0x04, 0x04, 0x02, 0x02, 0x02, 0x02, 0x02, 0x02, 0x03, 0x04, 0x04, 0x02, 0x04, 0x02, 0x04, 0x02, 0x02, 0x02];
const WAYS = { en: ['Cars', 'Settings'], es: ['Coches', 'Ajustes'], fr: ['Voitures', 'Réglages'], it: ['Auto', 'Impostazioni'], nl: ["Auto's", 'Instellingen'], pl: ['Auta', 'Ustawienia'], pt: ['Carros', 'Definições'] };
for (const [l] of Object.entries(WAYS)) test.describe(`language ${l}`, () => {
  test.use({ locale: l, settings: { trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('every page in this language, nothing sticks out', async ({ app: p }) => {
    await expect(p.locator('html')).toHaveAttribute('lang', l); await connectDemo(p); const wide = [];
    for (const q of ['start', 'cars', 'track', 'analysis', 'settings', 'drive']) {
      await goTo(p, q); await p.waitForTimeout(80); const out = await p.evaluate(() => { const box = document.getElementById('pages'), bar = document.querySelector('#drive .bar'); return [document.documentElement.scrollWidth - innerWidth, box.scrollWidth - box.clientWidth, bar.scrollWidth - bar.clientWidth, ...[...document.querySelectorAll('button')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).overflow !== 'hidden').map((e) => `${e.id || e.className}: ${e.textContent.trim()}`)]; });
      if (out[0] > 0 || out[1] > 0 || out[2] > 0 || out.length > 3) wide.push(`${q}: ${JSON.stringify(out)}`);
    }
    expect(wide).toEqual([]); const text = await p.evaluate(() => document.body.innerText); expect(text).not.toMatch(/Einstellungen|Strecke scannen|Ich fahre/);
  });
});
test.describe('choice of the language', () => {
  test.use({ begin: 'settings' });
  test('without a car it changes at once, with a car the app asks first', async ({ app: p }) => {
    await expect(p.locator('#title')).toHaveText('Einstellungen'); await p.selectOption('#lang', 'en'); await expect(p.locator('html')).toHaveAttribute('lang', 'en'); await goTo(p, 'settings'); await expect(p.locator('#title')).toHaveText('Settings');
    await connectDemo(p); await goTo(p, 'settings'); await p.selectOption('#lang', 'fr'); await expect(messageOf(p, 'notice')).toBeVisible(); await expect(p.locator('html')).toHaveAttribute('lang', 'en'); await p.click('#messageDo'); await expect(p.locator('html')).toHaveAttribute('lang', 'fr');
  });
});
