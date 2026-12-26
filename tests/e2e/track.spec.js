import { test, expect, touchSession, pointIn, connect, connectDemo, goTo, pageNow, messageOf, lastWrite, waitFrame, pickModel } from './helpers.js';

const shot = (p, name) => (process.env.SHOTS ? p.screenshot({ path: `${process.env.SHOTS}/${name}.png` }) : null);
const saved = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('hybridx.settings')));
const RING = [1, 6, 2, 2, 2, 2, 4, 4, 4, 4, 3, 2];

test.describe('demo car', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', curveSpeed: 0.7 }, begin: 'start' });
  test('the way over the start page: demo car, scan, then drive from the cockpit', async ({ app: p }) => {
    test.setTimeout(90_000);
    await expect(p.locator('#steps .now h2')).toHaveText('Auto verbinden');
    await goTo(p, 'analysis'); await expect(p.locator('#mapNone')).toBeVisible();                   // no track yet: the page explains
    await connectDemo(p);
    await expect(p.locator('#steps .now h2')).toHaveText('Strecke scannen');
    await p.click('#startScan');
    await expect(p.locator('body')).toHaveAttribute('data-page', 'track'); await expect(p.locator('#trackJob')).toBeVisible();
    await expect(p.locator('#trackMap .road')).toHaveAttribute('d', /L/, { timeout: 15_000 });       // the track grows while it is read
    await expect(p.locator('#trackText')).toContainText('Fertig: 12 Teile', { timeout: 50_000 });
    await expect(p.locator('#trackJob')).toBeHidden(); await expect(p.locator('#trackPieces')).toHaveText('12');
    await waitFor0(p);                                              // the car stops after the scan
    await shot(p, '1-scan');
    expect((await saved(p)).trackCodes ?? null, 'the demo track is not saved').toBe(null);

    await goTo(p, 'start'); await expect(p.locator('#steps .now h2')).toHaveText('Autos und Fahrer'); await p.click('#startNext'); await expect(p.locator('#steps .now h2')).toHaveText('Rennen'); await expect(p.locator('#modes')).toBeHidden(); await p.click('#startDrive');
    await expect(p.locator('#world')).toBeVisible();
    await expect(p.locator('#worldLoad')).toBeHidden({ timeout: 30_000 });
    await shot(p, '2-start');
    const T = await touchSession(p), gas = { ...(await pointIn(p, '#throttleTrack', 0.5, 0.25)), id: 1 };
    const car = () => p.$eval('#miniMapCar', (e) => [Number(e.getAttribute('cx')), Number(e.getAttribute('cy'))]);
    const from = await car();
    await T.start([{ x: gas.x, y: gas.y, id: 1 }]);
    for (const [i, camera] of ['chase', 'front', 'tv', 'cockpit'].entries()) {
      await p.waitForTimeout(500);
      await p.keyboard.press('KeyC');
      expect((await saved(p)).camera).toBe(camera);
      await shot(p, `${i + 3}-${camera}`);
    }
    await expect(p.locator('#gauge')).toBeHidden(); await expect(p.locator('#hud')).toBeHidden();   // the car's own display takes over
    const to = await car();
    expect(Math.hypot(to[0] - from[0], to[1] - from[1])).toBeGreaterThan(5);
    await T.end();
    await expect(messageOf(p, 'place')).toBeHidden();
    await goTo(p, 'settings'); await p.selectOption('#camera', 'none'); await goTo(p, 'drive');
    await expect(p.locator('#world')).toBeHidden(); await expect(p.locator('#gauge')).toBeVisible();
  });
});
const waitFor0 = (p) => expect(p.locator('#haltAll')).toBeHidden({ timeout: 8000 });                // nothing drives any more

test('the brake takes over from the scan, stop ends it, a lost link ends it', async ({ app: p }) => {
  await connect(p);
  await goTo(p, 'track'); await p.click('#scanStart');
  await waitFrame(p, (f) => f.thr === Math.round(0.24 * 127));
  await goTo(p, 'drive');                                          // it goes on by itself, now the driver takes the brake
  await expect(messageOf(p, 'job')).toContainText('Scan');
  const T = await touchSession(p), brake = { ...(await pointIn(p, '#throttleTrack', 0.5, 0.9)), id: 1 };
  await T.start([{ x: brake.x, y: brake.y, id: 1 }]);
  await waitFrame(p, (f) => f.thr < 0);
  await expect(messageOf(p, 'job')).toContainText('du fährst');
  await T.end();
  await waitFrame(p, (f) => f.thr === 0);
  await p.click('#messageDo');
  await expect(p.locator('#trackText')).toHaveText('Abgebrochen.');

  await goTo(p, 'track'); await p.click('#scanStart');
  await waitFrame(p, (f) => f.thr > 0);
  await p.click('#scanStop'); await waitFrame(p, (f) => f.thr === 0); await expect(p.locator('#trackText')).toHaveText('Abgebrochen.');
  await p.click('#scanStart'); await waitFrame(p, (f) => f.thr > 0);
  await p.evaluate(() => window.__bt.drop());
  await expect(p.locator('#trackText')).toContainText('Verbindung verloren');
  await expect(p.locator('#status')).toHaveText('HYBRID-FAKE', { timeout: 5000 });
  await waitFrame(p, (f) => f.thr === 0);
  expect((await lastWrite(p)).thr).toBe(0);
});

test('the scan stops when the car reads nothing', async ({ app: p }) => {
  await connect(p);
  await goTo(p, 'track'); await p.click('#scanStart');
  await waitFrame(p, (f) => f.thr > 0);
  await expect(p.locator('#trackText')).toContainText('erkennt kein neues Teil', { timeout: 12_000 });
  await waitFrame(p, (f) => f.thr === 0);
});

test.describe('track page', () => {
  test.use({ settings: { trackCodes: [1, 4, 4, 4, 2, 4, 4, 4] }, begin: 'track' });
  test('a saved track loads; deleting asks first, in the page', async ({ app: p }) => {
    await expect(p.locator('#trackPieces')).toHaveText('8'); await expect(p.locator('#trackLength')).toContainText('m');
    p.on('dialog', () => { throw new Error('no browser dialogs'); });
    await p.click('#trackClear'); await expect(p.locator('#trackSure')).toBeVisible();
    await p.click('#trackKeep'); await expect(p.locator('#trackPieces')).toHaveText('8'); expect((await saved(p)).trackCodes).toHaveLength(8);
    await p.click('#trackClear'); await p.click('#trackGone'); await expect(p.locator('#trackPieces')).toHaveText('–'); expect((await saved(p)).trackCodes).toBe(null);
    await expect(p.locator('#calibrate')).toBeDisabled();
  });
});

test.describe('calibration', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: [1, 4, 4, 4, 2, 4, 4, 4], camera: 'none' }, begin: 'settings' });
  test('drives by itself, the driver can take over, the recording can be saved', async ({ app: p }) => {
    await p.click('#saveLog'); await expect(p.locator('#saved')).toContainText('Noch keine Messdaten');
    await goTo(p, 'track'); await p.click('#calibrate');
    await expect(p.locator('#trackText')).toHaveText('Verbinde zuerst ein Auto.');
    await connectDemo(p); await goTo(p, 'track');
    await p.click('#calibrate');
    await expect(p.locator('#scanText')).toContainText('Runde 1 von 4');
    await goTo(p, 'drive'); await p.waitForTimeout(1500);
    const T = await touchSession(p), brake = await pointIn(p, '#throttleTrack', 0.5, 0.9);
    await T.start([{ x: brake.x, y: brake.y, id: 1 }]); await T.end();
    await expect(messageOf(p, 'result')).toContainText('weil du übernommen hast');
    await goTo(p, 'settings');
    const [file] = await Promise.all([p.waitForEvent('download'), p.click('#saveLog')]);
    expect(file.suggestedFilename()).toBe('carrera-messung.json'); await expect(p.locator('#saved')).toContainText('Pakete gesichert');
  });
});

test('the app asks once which car it is and remembers it', async ({ app: p }) => {
  await goTo(p, 'cars'); await p.click('#connect');
  // The gallery opens by itself and shows every car. Closed without a choice, the list still asks.
  await expect(p.locator('#gallery')).toBeVisible(); await expect(p.locator('#galleryTitle')).toHaveText('Welches Auto ist das?'); await expect(p.locator('#galleryDevice')).toContainText('HYBRID-FAKE'); await expect(p.locator('#gallery .tile')).toHaveCount(29);
  await expect.poll(() => p.$$eval('#gallery .tile img', (l) => l.slice(0, 4).every((i) => i.complete && i.naturalWidth > 100))).toBe(true); await shot(p, 'gallery');
  await p.keyboard.press('Escape'); await expect(p.locator('#gallery')).toBeHidden(); await expect(p.locator('.ask')).toContainText('Welches Auto ist das?');
  await p.click('.ask button'); await pickModel(p, '50051022');
  await expect(p.locator('.ask')).toBeHidden(); await expect(p.locator('#car')).toContainText('BMW M4 BMW M Motorsport Nr. 1');
  await p.click('#disconnect');
  await expect(p.locator('#status')).toHaveText('getrennt');
  await pickModel(p, '50051001');
  await connect(p);
  await expect(p.locator('#car')).toHaveAttribute('value', '50051022');
  await expect(p.locator('.ask')).toBeHidden();
});

test('off the track: the app says so and the car is back when it reads a piece again', async ({ app: p }) => {
  await connect(p);
  const send = (tile) => p.evaluate(async (t) => { for (let i = 0; i < 10; i++) { window.__bt.notify(t, 150); await new Promise((r) => setTimeout(r, 40)); } }, tile);
  await send(0x02); await expect(messageOf(p, 'off')).toBeHidden();
  await send(0x00); await expect(messageOf(p, 'off')).toContainText('neben der Strecke');
  await send(0x02); await expect(messageOf(p, 'off')).toBeHidden();
});

test.describe('Automodus', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, pilotLevel: 'fast', camera: 'none' }, begin: 'start' });
  test('drives laps by itself, in the box too; the brake takes over', async ({ app: p }) => {
    await connectDemo(p);
    await p.click('#startAuto'); await expect(p.locator('body')).toHaveAttribute('data-page', 'drive');
    await expect(p.locator('#driveAuto')).toHaveAttribute('aria-pressed', 'true'); await expect(p.locator('#driveSelf')).toHaveAttribute('aria-pressed', 'false');
    await goTo(p, 'cars'); await expect(p.locator('.car .state').first()).toContainText(/Einführungsrunde|Runde/); await expect(p.locator('#haltAll')).toBeVisible();
    await expect(p.locator('.car .state').first()).toContainText('Runde 2', { timeout: 40_000 });
    await expect(messageOf(p, 'off')).toBeHidden();
    await goTo(p, 'drive');
    const T = await touchSession(p), brake = await pointIn(p, '#throttleTrack', 0.5, 0.9);
    await T.start([{ x: brake.x, y: brake.y, id: 1 }]); await T.end();
    await expect(messageOf(p, 'result')).toContainText('Du fährst'); await expect(p.locator('#driveSelf')).toHaveAttribute('aria-pressed', 'true');
  });
  test('P starts and ends it, the bar over the drive too', async ({ app: p }) => {
    await connectDemo(p); await goTo(p, 'drive');
    await p.keyboard.press('KeyP'); await expect(p.locator('#driveAuto')).toHaveAttribute('aria-pressed', 'true'); await expect(p.locator('#stopAll')).toHaveClass(/danger/);
    // The first time it drives its lap to the end, once more stops it right there.
    await p.keyboard.press('KeyP'); await expect(messageOf(p, 'halt')).toContainText('die Runde zu Ende'); await expect(p.locator('#stopAll')).toHaveClass(/danger/); await expect(p.locator('#finishAll')).toBeHidden();
    await p.keyboard.press('KeyP'); await expect(p.locator('#stopAll')).not.toHaveClass(/danger/, { timeout: 8000 });
    await p.click('#driveAuto'); await expect(p.locator('#stopAll')).toHaveClass(/danger/);
    await p.click('#driveSelf'); await p.click('#messageDo'); await expect(p.locator('#driveSelf')).toHaveAttribute('aria-pressed', 'true'); await expect(p.locator('#stopAll')).not.toHaveClass(/danger/, { timeout: 8000 });
  });
  test('„Runde beenden“ drives to start/finish and stands before it', async ({ app: p }) => {
    await connectDemo(p); await goTo(p, 'drive'); await expect(p.locator('#finishAll')).toBeHidden(); await p.click('#driveAuto'); await expect(p.locator('#lapNo')).toHaveText('Runde 1', { timeout: 20_000 }); await p.waitForTimeout(1500);
    await p.click('#finishAll'); await expect(messageOf(p, 'halt')).toHaveText(/steht vor Start\/Ziel/, { timeout: 30_000 }); await expect(p.locator('#stopAll')).not.toHaveClass(/danger/, { timeout: 4000 });
    const at = await p.evaluate(async () => { const { own } = await import('/js/track-panel.js'); return own.track.length - own.pose().s; }); expect(at, 'cm before the line').toBeGreaterThan(5); expect(at).toBeLessThan(35);
    await p.click('#messageDo'); await expect(p.locator('#stopAll')).toHaveClass(/danger/);
  });
});

test.describe('other cars', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('they connect with the same button, drive by themselves, stop with the emergency stop, and can be removed', async ({ app: p, errors }) => {
    await connectDemo(p); await goTo(p, 'cars'); await expect(p.locator('.mark').first()).toBeHidden();
    await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(1); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(2);
    const state = p.locator('.rival .state'); await expect(state.first()).toHaveText('steht bereit');
    // Every car has a tick: all start together, or only some.
    await expect(p.locator('#raceAll')).toHaveText('3 Autos im Automodus starten'); await p.locator('.mark input').first().uncheck(); await expect(p.locator('#raceAll')).toHaveText('2 Autos im Automodus starten');
    await p.click('#raceAll'); await expect(p.locator('body')).toHaveAttribute('data-page', 'drive'); await expect(p.locator('#order li')).toHaveCount(3);
    await goTo(p, 'cars'); await expect(state.first()).toHaveText(/fährt|Runde|sucht/, { timeout: 20_000 }); await expect(p.locator('.car .state').first()).toHaveText('steht bereit');
    await p.keyboard.press('Space');
    await expect(state.first()).toHaveText('steht bereit'); await expect(state.last()).toHaveText('steht bereit');
    // One tap goes on with those that were driving.
    await expect(messageOf(p, 'halt')).toContainText('Alle Autos halten an.'); await p.click('#messageDo'); await expect(state.last()).toHaveText(/fährt|Runde|sucht/); await p.click('#haltAll'); await expect(state.last()).toHaveText('steht bereit');
    await p.locator('.rival .run').first().click(); await expect(state.first()).toHaveText(/fährt|Runde|sucht/); await expect(state.last()).toHaveText('steht bereit');
    await expect(p.locator('.rival .run').first()).toHaveText('Runde beenden'); await p.locator('.rival .run').first().click(); await expect(state.first()).toHaveText('fährt vor Start/Ziel'); await p.locator('.rival .run').first().click(); await expect(state.first()).toHaveText('steht bereit');
    await p.locator('.rival .drop').first().click(); await expect(p.locator('.rival')).toHaveCount(1);
    expect(errors).toEqual([]);
  });
});

test.describe('tuning', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', pilotLevel: 'fast', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('opens while the car drives, changes values at once and keeps them', async ({ app: p, errors }) => {
    await connectDemo(p); await p.click('#startAuto');
    await p.keyboard.press('KeyT'); await expect(p.locator('#tunePanel')).toBeVisible(); await expect(p.locator('#tuneStrip')).toBeVisible();
    await expect(p.locator('#tuneNow')).toContainText('Tempo 0,', { timeout: 10_000 });
    await p.locator('#tune-grip').evaluate((e) => { e.value = 1.2; e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change')); });
    expect((await saved(p)).tune.grip).toBe(1.2);
    await expect(p.locator('#haltAll')).toBeVisible();                       // still driving
    await p.click('#tuneAuto'); await expect(p.locator('#tuneAuto')).toHaveAttribute('aria-pressed', 'true'); await p.click('#tuneAuto'); await expect(p.locator('#tuneAuto')).toHaveAttribute('aria-pressed', 'false');
    await p.locator('#tune-fall').evaluate((e) => { e.value = 1.5; e.dispatchEvent(new Event('change')); });
    expect((await saved(p)).handTune.fall).toBe(1.5);
    await p.click('#tuneForget'); expect((await saved(p)).tune.grip, 'it asks first').toBe(1.2); await p.click('#tuneGone'); expect((await saved(p)).tune.grip).toBe(1);
    await p.click('#tuneStart'); await expect(p.locator('#haltAll')).toBeHidden({ timeout: 8000 }); await expect(p.locator('#trackText')).toHaveText('Automodus beendet.');
    await p.keyboard.press('KeyT'); await expect(p.locator('body')).toHaveAttribute('data-page', 'drive');      // back to where it came from
    expect(errors).toEqual([]);
  });
});

test.describe('one lap', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('shows speed, gas and brake against another lap and where it loses time', async ({ app: p, errors }) => {
    await connectDemo(p); await p.keyboard.press('KeyR'); await expect(p.locator('#lapStrip')).toBeVisible(); await expect(p.locator('#lapNone')).toBeVisible(); await expect(p.locator('#pastStrip')).toBeHidden();
    // Three laps: the first is not whole, the last one is slow on the fourth piece.
    await p.evaluate(async () => { const { own } = await import('/js/track-panel.js'), { laps, track } = own.trace; laps.lap(null); for (const slow of [null, 3]) { let t = 0; for (let s = 0; s < track.length; s += 2) { const v = track.starts.findLastIndex((x) => x <= s) === slow ? 40 : 80; t += 2 / v; laps.add({ known: true, s, v }, 0, 0, 0, 0, v < 80 ? -0.5 : 0.6, t); } laps.lap(t); } });
    await expect(p.locator('#lapFacts')).toBeVisible(); await expect(p.locator('#lapDiff')).toContainText('gegen beste Runde'); await expect(p.locator('#lapLost li').first()).toContainText('Teil 4'); await expect(p.locator('#mapKeys')).toBeHidden();
    const box = await p.locator('#lapPedals').boundingBox(); await p.locator('#lapPedals').hover({ position: { x: box.width * 0.9, y: 30 } }); await expect(p.locator('#lapAt')).toContainText('Gas 60 %');
    await p.click('#lapPick [data-lap="best"]'); await expect(p.locator('#lapDiff')).toContainText('gegen letzte Runde'); await expect(p.locator('#lapLostBox')).toBeHidden();
    await p.click('#tabValues'); await expect(p.locator('#lapStrip')).toBeHidden(); await expect(p.locator('#mapKeys')).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe('brake test', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', pilotLevel: 'fast', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('runs on the straight, lap by lap, and sets the brake pressure', async ({ app: p }) => {
    test.setTimeout(100_000);
    await connectDemo(p); await goTo(p, 'analysis');
    await p.click('#tabTune'); await p.click('#tuneBrake'); await expect(p.locator('#haltAll')).toBeVisible();
    await expect.poll(async () => (await saved(p)).tune?.bite ?? 0, { timeout: 85_000 }).toBeGreaterThan(0.3);
  });
});

test.describe('telemetry map', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', pilotLevel: 'fast', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('shows the driven line in colours while the car drives', async ({ app: p, errors }) => {
    await connectDemo(p); await p.click('#startAuto');
    await p.keyboard.press('KeyM'); await expect(p.locator('#mapPanel')).toBeVisible(); await expect(p.locator('#haltAll')).toBeVisible();                       // still driving
    await expect(p.locator('#mapLast')).toContainText(/\d s/, { timeout: 40_000 }); await expect(p.locator('#mapSpeed')).not.toHaveText('0,00');
    // The canvas shows blue for speed, and another colour for the side force.
    const paint = () => p.$eval('#mapCanvas', (c) => { const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let blue = 0, amber = 0; for (let i = 0; i < d.length; i += 4) { if (d[i + 2] > d[i] + 60) blue++; if (d[i] > d[i + 2] + 60 && d[i + 1] > 40) amber++; } return { blue, amber }; });
    expect((await paint()).blue).toBeGreaterThan(300); await p.click('#mapKeys button[data-key="g"]'); await p.waitForTimeout(200); expect((await paint()).amber).toBeGreaterThan(300);
    await shot(p, 'map'); const side = await p.$eval('#mapPanel aside', (e) => e.scrollWidth - e.clientWidth); expect(side).toBeLessThanOrEqual(1);
    await p.keyboard.press('KeyM'); await expect(p.locator('#mapPanel')).toBeHidden(); expect(await pageNow(p)).toBe('drive'); await expect(p.locator('#stopAll')).toHaveClass(/danger/); expect(errors).toEqual([]);
  });
});

test.describe('several cars', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('all drive by themselves, a phone takes one of them', async ({ app: p, context, errors }) => {
    test.setTimeout(90_000);
    await connectDemo(p); await goTo(p, 'cars'); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(1); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(2);
    await p.click('#raceAll'); await expect(p.locator('#driveAuto')).toHaveAttribute('aria-pressed', 'true');
    await goTo(p, 'cars'); const state = p.locator('.rival .state');
    for (const i of [0, 1]) await expect(state.nth(i)).toHaveText(/fährt|sucht|Runde/, { timeout: 20_000 });

    // The door for phones, and a phone that comes in. Its page must not take the focus: the cars would stop.
    await p.click('#phoneOpen');
    await expect(p.locator('#phoneOpen')).toHaveText('Zugang schließen'); await expect(p.locator('#phoneQr')).toBeVisible(); await shot(p, 'phone-door');
    const link = new URL(await p.locator('#phoneLink').textContent()); link.hostname = '127.0.0.1';
    const q = await context.browser().newPage({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }), broken = []; q.on('pageerror', (e) => broken.push(e.message)); await q.goto(link.href);
    // The phone asks which car: the own one and both others.
    await expect(p.locator('#phoneText')).toContainText('Handy 1: wählt'); await expect(q.locator('.take')).toHaveCount(3); await expect(q.locator('.take').nth(1)).toContainText('Automodus'); await shot(q, 'phone-pick');
    // Taking it does not stop it: it drives by itself until the phone gives gas.
    await q.locator('.take').nth(1).click(); await expect(q.locator('#pick')).toBeHidden(); await expect(q.locator('#state')).toHaveText('Automodus'); await expect(state.first()).toHaveText(/fährt|sucht|[Rr]unde/);
    await expect(state.last()).toHaveText(/fährt|sucht|[Rr]unde/); await expect(p.locator('.rival select[title="Fahrer"]').first()).not.toHaveValue('auto');

    await q.waitForTimeout(500);                                     // a new driver has the thumb off the gas first
    const T = await touchSession(q), gas = { ...(await pointIn(q, '#gas', 0.5, 0.22)), id: 1 }, speed = async () => parseFloat((await q.locator('#speed').textContent()).replace(',', '.'));
    await T.start([{ x: gas.x, y: gas.y, id: 1 }]); await expect(state.first()).toHaveText('Handy 1 fährt'); await expect.poll(speed, { timeout: 8_000 }).toBeGreaterThan(0.2); await shot(q, 'phone');
    await T.end(); await expect.poll(speed, { timeout: 8_000 }).toBe(0);
    await q.locator('#auto').click(); await expect.poll(speed, { timeout: 8_000 }).toBeGreaterThan(0.2);
    await p.keyboard.press('Space'); await expect.poll(speed, { timeout: 8_000 }).toBe(0);              // the emergency stop is for all
    // Now the own car: the other one is free again. It keeps driving when the page at the computer leaves the drive.
    await q.click('#name'); await expect(q.locator('#pick')).toBeVisible(); await q.locator('.take').first().click(); await expect(p.locator('.rival select[title="Fahrer"]').first()).toHaveValue('auto'); await expect(p.locator('.car .state').first()).toHaveText('Handy 1 fährt');
    await expect(q.locator('#speed')).toHaveText('0,0'); await q.waitForTimeout(500); await T.start([{ x: gas.x, y: gas.y, id: 1 }]); await expect.poll(speed, { timeout: 8_000 }).toBeGreaterThan(0.2);
    await goTo(p, 'drive'); await p.click('#toBox'); await p.waitForTimeout(400); expect(await speed()).toBeGreaterThan(0.2); await T.end(); await expect.poll(speed, { timeout: 8_000 }).toBe(0);
    // The phone starts all marked ones, ends their lap, and stops them.
    await goTo(p, 'cars'); await q.click('#name'); await expect(q.locator('#raceGo')).toHaveText('3 Autos im Automodus starten'); await q.locator('.mark').last().click(); await expect(q.locator('#raceGo')).toHaveText('2 Autos im Automodus starten'); await expect(p.locator('.mark input').last()).not.toBeChecked();
    await q.locator('.mark').last().click(); await q.click('#raceGo'); for (const i of [0, 1, 2]) await expect(p.locator('.car .state').nth(i)).toHaveText(/fährt|sucht|[Rr]unde/); await expect(q.locator('#raceGo')).toHaveText('Runde beenden'); await q.click('#raceGo'); await expect(p.locator('.car .state').first()).toHaveText('fährt vor Start/Ziel');
    await q.click('#raceStop'); for (const i of [0, 1, 2]) await expect(p.locator('.car .state').nth(i)).toHaveText(/steht bereit|Handy 1/, { timeout: 8000 }); await expect(q.locator('#raceGo')).toHaveText('3 Autos im Automodus starten'); await q.click('#raceGo'); await q.click('#closePick');
    await expect.poll(speed, { timeout: 8_000 }).toBeGreaterThan(0.2); await q.locator('#stop').click(); await expect.poll(speed, { timeout: 8_000 }).toBe(0);
    await q.close(); await expect(p.locator('#phoneText')).not.toContainText('Handy 1'); await p.click('#phoneOpen'); await expect(p.locator('#phoneOpen')).toHaveText('Handy verbinden'); await expect(p.locator('#phoneQr')).toBeHidden();
    expect([...errors, ...broken]).toEqual([]);
  });
});

test.describe('sitting in another car', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'none' }, begin: 'start', viewport: { width: 1280, height: 720 }, isMobile: false, hasTouch: false });
  test('Automodus starts all marked cars, a click changes the car, gas takes over only this one', async ({ app: p, errors }) => {
    const cars = () => p.evaluate(async () => (await import('/js/rivals.js')).units().map((u) => u.info().auto));
    await connectDemo(p); await goTo(p, 'cars'); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(1); await goTo(p, 'drive');
    await p.click('#driveAuto'); await expect.poll(cars).toEqual([true, true]); await expect(messageOf(p, 'result')).toContainText('2 Autos fahren'); await p.waitForTimeout(6000);
    const seats = p.locator('#order .seat'); await expect(seats.first()).toHaveAttribute('aria-pressed', 'true'); await seats.nth(1).click(); await expect(seats.nth(1)).toHaveAttribute('aria-pressed', 'true'); expect(await cars()).toEqual([true, true]);
    await p.keyboard.down('ArrowUp'); await expect.poll(cars).toEqual([true, false]); await expect(p.locator('#driveSelf')).toHaveAttribute('aria-pressed', 'true'); await expect.poll(async () => Number(await p.locator('#speedText').textContent())).toBeGreaterThan(80);
    // The gas is still down in the next car: it counts only after a new press.
    await seats.first().click(); await p.waitForTimeout(300); expect((await cars())[0]).toBe(true); await expect(messageOf(p, 'gas')).toContainText('Gas kurz loslassen'); await p.keyboard.up('ArrowUp'); await seats.nth(1).click(); await p.keyboard.down('ArrowUp'); await expect.poll(cars).toEqual([true, false]);
    // Leaving the page: nobody has it in the hand, so it stops. The other one goes on.
    await p.click('#toBox'); await p.keyboard.up('ArrowUp'); await goTo(p, 'cars'); await expect(p.locator('.rival .state')).toHaveText('steht bereit'); await expect(p.locator('.rival select[title="Fahrer"]')).toHaveValue('me'); expect((await cars())[0]).toBe(true);
    await goTo(p, 'drive'); await p.click('#raceGo'); await expect.poll(cars).toEqual([true, true]); await p.click('#stopAll'); await expect.poll(cars).toEqual([false, false]); expect(errors).toEqual([]);
  });
  test('the phone box opens over the drive, the cars go on, and it closes when the phone has a car', async ({ app: p, context, errors }) => {
    await connectDemo(p); await goTo(p, 'drive'); await p.click('#driveAuto'); await p.click('#phoneBtn'); await expect(p.locator('#phoneSheet #phoneQr')).toBeVisible(); await expect(p.locator('#stopAll')).toHaveClass(/danger/); await shot(p, 'phone-sheet');
    const link = new URL(await p.locator('#phoneLink').textContent()); link.hostname = '127.0.0.1'; const q = await context.browser().newPage({ viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true }); await q.goto(link.href);
    await expect(messageOf(p, 'result')).toContainText('Handy 1 fährt'); await expect(p.locator('#phoneSheet')).toBeHidden(); await expect(p.locator('#stopAll')).toHaveClass(/danger/); await expect(q.locator('#state')).toHaveText('Automodus');
    await q.locator('#stop').click(); await expect(p.locator('#stopAll')).not.toHaveClass(/danger/, { timeout: 8000 });
    await goTo(p, 'cars'); await expect(p.locator('.beside #phoneOpen')).toHaveText('Zugang schließen'); await q.close(); await p.click('#phoneOpen'); expect(errors).toEqual([]);
  });
});

test.describe('a second car over Bluetooth', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING }, viewport: { width: 1280, height: 720 }, begin: 'cars' });
  test('one button for both, the first keeps its link, the same car is not taken twice', async ({ app: p, errors }) => {
    // Two cars in the chooser: the fake one, and another that only counts what it gets.
    await p.evaluate(() => {
      const first = navigator.bluetooth.requestDevice, other = Object.assign(new EventTarget(), { name: 'HYBRID-ZWEI', id: 'zwei' }), got = window.__two = { writes: 0, closed: 0 };
      const ch = () => Object.assign(new EventTarget(), { startNotifications: async () => {}, writeValue: async () => { got.writes++; } });
      other.gatt = { connected: false, connect: async () => { other.gatt.connected = true; return { getPrimaryService: async () => ({ getCharacteristic: async () => ch() }) }; }, disconnect() { got.closed++; other.gatt.connected = false; other.dispatchEvent(new Event('gattserverdisconnected')); } };
      window.__pick = 1; navigator.bluetooth.requestDevice = async () => { const d = window.__pick === 1 ? await first() : other; if (window.__pick === 1) Object.defineProperty(d.gatt, 'connected', { get: () => window.__bt.connected, configurable: true }); return d; };
    });
    await connect(p); await expect(p.locator('.car')).toHaveCount(1);
    await p.click('#connect'); await expect(messageOf(p, 'notice')).toContainText('schon verbunden'); await expect(p.locator('.rival')).toHaveCount(0); await expect(p.locator('#status')).toHaveText('HYBRID-FAKE');
    await p.evaluate(() => { window.__pick = 2; }); await p.click('#connect'); await expect(p.locator('.rival')).toHaveCount(1); await expect(messageOf(p, 'result')).toContainText('2 Autos verbunden');
    // The second one is unknown as well: the gallery asks.
    await expect(p.locator('#galleryDevice')).toContainText('HYBRID-ZWEI'); await pickModel(p, '50051025'); await expect(p.locator('.rival .ask')).toBeHidden(); expect(Object.keys((await saved(p)).garage)).toContain('zwei');
    const n = await p.evaluate(() => [window.__w.length, window.__two.writes]); await p.waitForTimeout(1500); const m = await p.evaluate(() => [window.__w.length, window.__two.writes]);
    expect(m[0] - n[0], 'the first is still driven').toBeGreaterThan(20); expect(m[1] - n[1]).toBeGreaterThan(20); expect(await p.evaluate(() => [window.__bt.connected, window.__two.closed])).toEqual([true, 0]);
    await p.locator('.rival .drop').click(); await expect(p.locator('.rival')).toHaveCount(0); await expect(p.locator('#status')).toHaveText('HYBRID-FAKE'); expect(await p.evaluate(() => [window.__bt.connected, window.__two.closed])).toEqual([true, 1]); expect(errors).toEqual([]);
  });
});

// The first 3D picture keeps the page busy for a moment, and a busy page does not steer.
test.describe('loading the 3D picture', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', trackCodes: RING, camera: 'chase' }, begin: 'start' });
  const SLOW = `export async function createWorld() { await new Promise((r) => setTimeout(r, 900)); window.__loaded = performance.now(); const f = () => {}; return { prepare: async () => {}, setTrack: f, setLine: f, setRivals: f, setView: f, setCar: f, setDaytime: f, render() { window.__drawn = (window.__drawn ?? 0) + 1; } }; }`;
  test.beforeEach(async ({ context }) => { await context.route('**/js/world.js', (r) => r.fulfill({ contentType: 'text/javascript', body: SLOW })); });
  test('cars that are about to start wait for it, a stop meanwhile calls it off', async ({ app: p }) => {
    await connect(p); await p.click('#startAuto'); await expect(p.locator('#worldLoad')).toBeVisible();
    await waitFrame(p, (f) => f.thr > 0); expect(await p.evaluate(() => window.__w.find((f) => f.thr > 0).t > window.__loaded), 'first the picture, then the car').toBe(true);
    await p.click('#stopAll'); await waitFrame(p, (f) => f.thr === 0);
    await p.reload(); await connect(p); await p.click('#startAuto'); await expect(p.locator('#worldLoad')).toBeVisible(); await p.keyboard.press('Space');
    await expect(p.locator('#worldLoad')).toBeHidden(); await p.waitForTimeout(400); expect(await p.evaluate(() => window.__w.every((f) => f.thr === 0))).toBe(true);
  });
  test('while a car drives it waits until all stand', async ({ app: p }) => {
    await connectDemo(p); await goTo(p, 'cars'); await p.selectOption('#driver', 'auto'); await p.locator('.run').first().click(); await expect(p.locator('#haltAll')).toBeVisible();
    await goTo(p, 'drive'); await expect(messageOf(p, 'picture')).toContainText('sobald alle Autos stehen'); await expect(p.locator('#gauge')).toBeVisible(); expect(await p.evaluate(() => window.__loaded)).toBeUndefined();
    await p.click('#messageDo'); await expect(p.locator('#world')).toBeVisible(); await expect.poll(() => p.evaluate(() => window.__drawn ?? 0)).toBeGreaterThan(2);
    await expect(messageOf(p, 'halt')).toContainText('Alle Autos halten an'); await p.click('#messageDo'); await expect(p.locator('#stopAll')).toHaveClass(/danger/);
  });
});

test.describe('steering test', () => {
  test.use({ settings: { mode: 'arcade', aids: 'sport', pilotLevel: 'fast', trackCodes: RING, camera: 'none' }, begin: 'start' });
  test('drives calm laps with a little steering, says how far it is, and can be ended', async ({ app: p, errors }) => {
    await connectDemo(p); await goTo(p, 'analysis'); await p.click('#tabTune'); await expect(p.locator('#tuneAcross')).toHaveText('Für dieses Auto noch nicht gemessen.');
    await p.click('#tuneLine'); await expect(messageOf(p, 'job')).toContainText('Messfahrt Lenkung: Runde 1 von 12'); await expect(p.locator('#haltAll')).toBeVisible(); await expect(messageOf(p, 'job')).toContainText('Runde 2 von 12', { timeout: 50_000 });
    expect(await p.evaluate(async () => Math.abs((await import('/js/state.js')).drive.frame().sentSteer))).toBeGreaterThan(0.2); await p.click('#messageDo'); await expect(p.locator('#haltAll')).toBeHidden({ timeout: 8000 }); expect((await saved(p)).across ?? {}).toEqual({}); expect(errors).toEqual([]);
  });
});
