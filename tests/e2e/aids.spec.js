import { test, expect, connect, configure, lastWrite, waitFrame, pushTile, touchSession, pointIn } from './helpers.js';

test('app defaults: driving aids on', async ({ app: p }) => {
  await p.evaluate(() => localStorage.clear()); await p.reload();
  expect(await p.locator('#aids').inputValue()).toBe('sport');
  expect(await p.locator('#curveSpeed').inputValue()).toBe('0.7');
});

test('gas ramps up, a curve caps it, a straight frees it, letting go stops', async ({ app: p, errors }) => {
  await connect(p);
  await configure(p, { aids: 'sport', curveSpeed: '0.6' });
  const T = await touchSession(p);
  const top = { ...(await pointIn(p, '#throttleTrack', 0.5, 0.02)), id: 1 };
  const from = await p.evaluate(() => window.__w.length);
  await T.start([{ x: top.x, y: top.y, id: 1 }]);
  await waitFrame(p, (f) => f.thr > 120);
  const thr = await p.evaluate((n) => window.__w.slice(n).map((w) => w.thr), from);
  expect(thr.filter((v) => v > 5 && v < 115).length, 'a ramp, not a step').toBeGreaterThan(1);

  await pushTile(p, 0x03);
  await waitFrame(p, (x) => x.thr === Math.round(0.6 * 127));
  await expect(p.locator('#curveHint')).toBeVisible();
  await pushTile(p, 0x02);
  await waitFrame(p, (x) => x.thr > 120);
  await expect(p.locator('#curveHint')).toBeHidden();

  const lift = await p.evaluate(() => window.__w.length);
  await T.end();
  await waitFrame(p, (x) => x.thr === 0);
  const fall = await p.evaluate((n) => window.__w.slice(n).map((w) => w.thr), lift);
  expect(fall.filter((v) => v > 5 && v < 115).length, 'rolls out, the wheels do not lock').toBeGreaterThan(4);
  expect((await lastWrite(p)).thr).toBe(0);
  expect(errors).toEqual([]);
});
