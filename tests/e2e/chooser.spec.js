import { test, expect, messageOf } from './helpers.js';

test.use({ begin: 'cars' });

const cancelAfter = (p, ms) => p.evaluate((wait) => {
  navigator.bluetooth.requestDevice = async () => {
    await new Promise((r) => setTimeout(r, wait));
    throw new DOMException('User cancelled the requestDevice() chooser.', 'NotFoundError');
  };
}, ms);

test('a browser without a device chooser is named, a real cancel stays silent', async ({ app: p }) => {
  await cancelAfter(p, 400);
  await p.click('#connect');
  await p.waitForTimeout(700);
  await expect(p.locator('#message')).toBeHidden();
  await cancelAfter(p, 0);
  await p.click('#connect');
  await expect(messageOf(p, 'notice')).toContainText('Öffne die Seite in Chrome oder Edge');
});
