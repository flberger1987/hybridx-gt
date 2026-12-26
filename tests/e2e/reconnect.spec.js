import { test, expect, connect, goTo, messageOf, dropLink, btStats, writeCount, waitFrame, touchSession, pointIn } from './helpers.js';

const status = (p) => p.locator('#status');
const button = (p) => p.locator('#disconnect');

// The backoff steps, cancelling and the pump timing are tested in session.test.mjs; these two run the real page.
test.describe('auto-reconnect', () => {
  test('a dropped link reconnects to the same device without the chooser', async ({ app: p }) => {
    await goTo(p, 'cars'); await connect(p);
    expect(await btStats(p)).toEqual({ connects: 1, requests: 1 });

    await dropLink(p);
    await expect(status(p)).toContainText('verbinde neu… (Versuch 1)');
    await expect(status(p)).toHaveClass(/reconnecting/);
    await expect(button(p)).toHaveText('Abbrechen');

    await expect(status(p)).toHaveText('HYBRID-FAKE');
    await expect(status(p)).not.toHaveClass(/reconnecting/);
    await expect(button(p)).toHaveText('Trennen');
    expect(await btStats(p)).toEqual({ connects: 2, requests: 1 });   // connect() again, no requestDevice()

    const n = await writeCount(p);                                    // the heartbeat is back
    await expect.poll(() => writeCount(p)).toBeGreaterThan(n);
  });

  test('gas lock: a thumb held through the drop gives 0 until lifted and pressed again', async ({ app: p }) => {
    await connect(p);
    const tz = (await pointIn(p, '#throttleTrack')).box;
    const at = (frac) => ({ x: tz.x + tz.width / 2, y: tz.y + tz.height * frac, id: 1 });
    const T = await touchSession(p);
    await T.start([at(0.1)]);
    await waitFrame(p, (f) => f.thr > 0);

    await dropLink(p);
    await waitFrame(p, () => true);
    await expect(status(p)).toContainText('verbinde neu'); await expect(messageOf(p, 'link')).toContainText('Verbindung verloren');
    // A real thumb jitters: keep nudging it all the way through the reconnect.
    for (let i = 0; i < 40 && (await status(p).textContent()) !== 'HYBRID-FAKE'; i++) { await T.move([at(0.1 + (i % 2) * 0.01)]); await p.waitForTimeout(50); }
    await expect(status(p)).toHaveText('HYBRID-FAKE');
    const n = await writeCount(p);
    for (let i = 0; i < 20; i++) { await T.move([at(0.1 + (i % 2) * 0.01)]); await p.waitForTimeout(25); }
    await expect(messageOf(p, 'gas')).toContainText('Gas kurz loslassen');
    const after = await p.evaluate((k) => window.__w.slice(k), n);
    expect(after.length).toBeGreaterThan(3);
    expect(after.every((f) => f.thr === 0)).toBe(true);

    await T.end();                                                           // lift
    await expect(messageOf(p, 'gas')).toBeHidden();
    await T.start([at(0.1)]);                                                // press again
    await waitFrame(p, (f) => f.thr > 0);
    await T.end();
  });

  // The keyboard gas lock is covered in drive.test.mjs; the touch test above is the end-to-end smoke test.
});

// Two tabs could drive the same car at once, and both sent.
test('only one tab drives: the second asks, takes over, and the first lets its car go', async ({ app: p, context }) => {
  await connect(p); await expect(p.locator('#elsewhere')).toBeHidden();
  const q = await context.newPage(); await q.goto('/'); await expect(q.locator('#elsewhere')).toBeVisible(); await q.keyboard.press('Escape'); await expect(q.locator('#elsewhere')).toBeVisible(); expect(await p.evaluate(() => window.__bt.connected)).toBe(true);
  await q.click('#elsewhereTake'); await expect(q.locator('#elsewhere')).toBeHidden(); await expect(p.locator('#elsewhere')).toBeVisible(); await expect.poll(() => p.evaluate(() => window.__bt.connected)).toBe(false);
  // A third one waits in line and is free by itself when the second closes. A reload does not ask.
  const r = await context.newPage(); await r.goto('/'); await expect(r.locator('#elsewhere')).toBeVisible(); await q.reload(); await expect.poll(() => q.evaluate(() => window.__hybridxReady)).toBe(true); await q.close(); await expect(r.locator('#elsewhere')).toBeHidden(); await r.close();
  await p.reload(); await expect.poll(() => p.evaluate(() => window.__hybridxReady)).toBe(true); await expect(p.locator('#elsewhere')).toBeHidden();
});
