// Run: node phones.test.mjs   (server, app side and car together, on this computer only)
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { connect as tcp } from 'node:net';
import { fileURLToPath } from 'node:url';
import { createPhoneServer, addresses } from './tools/phone-server.mjs';
import { createPhones } from './js/phones.js';
import { createAutoCar } from './js/autocar.js';
import { createDemoCar, DEMO_CODES } from './js/demo-car.js';
import { buildTrack } from './js/track.js';
import { qr } from './js/qr.js';

const wait = (ms) => new Promise((r) => setTimeout(r, ms)), until = async (f, what) => { for (let i = 0; i < 100; i++) { if (f()) return; await wait(10); } assert.fail(`timeout: ${what}`); };
assert.deepEqual(addresses({ utun3: [{ family: 'IPv4', address: '10.8.0.2', internal: false }], en0: [{ family: 'IPv6', address: 'fe80::1', internal: false }, { family: 'IPv4', address: '192.168.1.5', internal: false }], lo0: [{ family: 'IPv4', address: '127.0.0.1', internal: true }], en9: [{ family: 'IPv4', address: '8.8.8.8', internal: false }] }), ['192.168.1.5', '10.8.0.2']);

const server = createPhoneServer({ root: fileURLToPath(new URL('.', import.meta.url)), port: 0, bind: '127.0.0.1' }), main = createServer().on('upgrade', server.connect).listen(0, '127.0.0.1'); await wait(50);
const base = `127.0.0.1:${main.address().port}`, seen = [], left = [], keys = []; let phones;
// Without the page's own origin nobody gets in: another website cannot open the door.
const raw = (port, lines) => new Promise((r) => { const s = tcp(port, '127.0.0.1', () => s.write(`${lines.join('\r\n')}\r\n\r\n`)); let got = ''; s.on('data', (d) => { got += d; }); s.on('close', () => r(got)); s.on('error', () => r(got)); });
const hello = (path, host, origin) => [`GET ${path} HTTP/1.1`, `Host: ${host}`, 'Upgrade: websocket', 'Connection: Upgrade', 'Sec-WebSocket-Version: 13', 'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==', ...(origin ? [`Origin: ${origin}`] : [])];
assert.equal(await raw(main.address().port, hello('/pad/host', base, 'http://evil.example')), ''); assert.equal(await raw(main.address().port, hello('/pad/host', base)), ''); assert.equal(await raw(main.address().port, hello('/pad/host', 'evil.example', 'http://evil.example')), '');

// Node sends no Origin, so the clients here set one.
const make = (url, origin) => new WebSocket(url, { headers: { origin } });
phones = createPhones({ url: `ws://${base}/pad/host`, make: (u) => make(u, `http://${base}`), on: { change(id, key) { if (id !== undefined) keys.push(key); }, pad: (id, m) => seen.push({ id, g: m.g, s: m.s }), auto: (id) => seen.push({ id, auto: true }), stop: (id) => seen.push({ id, stop: true }), take: (id, m) => seen.push({ id, take: m.key }), mark: (id, m) => seen.push({ id, mark: m.key, on: m.on }), race: (id, m) => seen.push({ id, race: m.go }), finish: (id) => seen.push({ id, finish: true }), leave: (id) => left.push(id) } });
phones.open(); let door; await until(() => phones.state === 'open', 'open'); 
{ const link = phones.links[0] ?? null; if (link) { assert.match(link, /^http:\/\/[\d.]+:\d+\/#[A-Z2-9]{6}$/); door = link; } }
if (!door) { console.log('phones tests: no local network, the rest is skipped'); process.exit(); }
const [, port, code] = door.match(/:(\d+)\/#(.+)$/), at = `127.0.0.1:${port}`;
// Only the phone page is served there.
for (const [path, ok] of [['/', 200], ['/js/phone.js', 200], ['/css/phone.css', 200], ['/css/theme.css', 200], ['/assets/font/SairaCondensed-SemiBold.woff2', 200], ['/assets/font/SairaCondensed-ExtraBold.woff2', 200], ['/css/app.css', 404], ['/index.html', 404], ['/js/main.js', 404], ['/live/command', 404], ['/../package.json', 404], ['/STATUS.md', 404]]) assert.equal((await fetch(`http://${at}${path}`)).status, ok, path);
assert.equal(await raw(port, hello('/pad', at, 'http://evil.example')), '');

function phone(c = code, key) { const got = [], ws = make(`ws://${at}/pad`, `http://${at}`); ws.onmessage = (e) => got.push(JSON.parse(e.data)); ws.onopen = () => ws.send(JSON.stringify({ type: 'join', code: c, key })); return { ws, got, say: (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o)) }; }
{ const bad = phone('AAAAAA'); await until(() => bad.ws.readyState === 3, 'closed'); assert.equal(bad.got[0].why, 'code'); assert.equal(phones.list.length, 0); }
const a = phone(); await until(() => phones.list.length === 1, 'join'); assert.equal(phones.list[0].name, 'Handy 1'); const id = phones.list[0].id;
a.say({ type: 'pad', g: 0.5, s: -7, t: 1 }); a.say({ type: 'pad', g: 'x', s: { a: 1 } }); a.say({ type: 'closed', why: 'wrong' }); a.say({ type: 'take', key: '<b>' }); a.say({ type: 'take', key: 'r17' }); a.say({ type: 'auto', id: 99 }); a.say({ type: 'mark', key: 'me', on: 1 }); a.say({ type: 'race', go: 'explode' }); a.say({ type: 'race', go: 'start' }); a.say({ type: 'finish' }); await until(() => seen.length === 7, 'pad'); assert.deepEqual(seen, [{ id, g: 0.5, s: -1 }, { id, g: 0, s: 0 }, { id, take: 'r17' }, { id, auto: true }, { id, mark: 'me', on: false }, { id, race: 'start' }, { id, finish: true }], 'numbers in range, plain keys, own id, nothing else');
phones.send(id, { name: 'Test', v: 1 }); await until(() => a.got.length, 'state'); assert.equal(a.got[0].name, 'Test');
const b = phone(code, 'r17'); await until(() => phones.list.length === 2, 'second'); assert.deepEqual(keys, [undefined, 'r17'], 'the code of a car brings its key'); assert.equal(phones.list[1].name, 'Handy 2'); a.say('no json'); await until(() => phones.list.length === 1, 'thrown out'); assert.deepEqual(left, [id]); assert.equal(phones.list[0].name, 'Handy 2');
phones.close(); await until(() => phones.state === 'off' && b.ws.readyState === 3, 'all closed'); assert.equal(phones.list.length, 0); await assert.rejects(fetch(`http://${at}/`), 'the door is shut');
main.close();

// ---- A phone drives a car ----
let t = 0; const track = buildTrack(DEMO_CODES), clock = { now: () => t * 1000, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {} };
const demo = createDemoCar({ start: 0.1, motion: { k: 150, u0: 0, lengths: {} }, clock }), car = createAutoCar({ transport: demo.transport, track, clock, now: () => t * 1000 }); await car.session.connect();
async function drive(seconds, gas = null, steer = 0) { for (let i = 0; i < seconds / 0.045; i++) { for (let k = 0; k < 3; k++) { t += 0.015; car.tick(0.015, []); } if (gas !== null) car.control(gas, steer); await car.session.pump(); demo.tick(); } }
await drive(1, 0.5); assert.ok(Math.abs(demo.v) < 1, 'no phone has this car');
car.setManual(true); car.setAids('sport', 0.7); await drive(1, 0.5); assert.ok(Math.abs(demo.v) < 1, 'the thumb must come off the gas first'); await drive(0.1, 0); await drive(2, 0.5); assert.ok(demo.v > 30, `${demo.v}`);
await drive(1.5); assert.ok(demo.v < 5 && car.locked, 'the phone is silent: it rolls out'); await drive(1, 0.5); assert.ok(demo.v < 5); await drive(0.1, 0); await drive(1, 0.5); assert.ok(demo.v > 20);
car.halt(); await drive(0.3, 0.5); assert.ok(demo.v > 20, 'it rolls out, no locked wheels'); await drive(2.2, 0.5); assert.ok(demo.v < 1, 'emergency stop holds until the thumb was off');
await drive(0.1, 0); assert.ok(car.start()); await drive(6, 0, 0.5); assert.ok(car.driving && demo.v > 20, 'autopilot, the resting phone does not disturb it'); await drive(0.2, 0.4); assert.equal(car.driving, false, 'gas takes over'); await drive(20, 0.45); assert.ok(car.laps >= 1 && car.trace.laps.last, 'laps count');
car.setManual(false); await drive(1.8, 0.5); assert.ok(demo.v < 5);
// The driver at the computer takes it while it drives by itself: it goes on until gas comes. The resting phone is not in the way.
{ const both = async (seconds, gas) => { for (let i = 0; i < seconds / 0.045; i++) { car.control(gas, 0, 'desk'); await drive(0.045, 0); } };
  assert.ok(car.start()); await drive(5, 0); car.setManual(true, 'desk'); car.setManual(true, 'phone'); await both(1, 0); assert.ok(car.driving && demo.v > 20, 'taking the seat does not stop it');
  await both(1.5, 0.5); assert.ok(!car.driving && car.held && demo.v > 30, 'gas takes over'); await both(0.2, 0); assert.ok(!car.held);
  assert.ok(car.start()); await both(3, 0); car.setManual(false, 'desk'); await drive(1); assert.ok(car.driving, 'leaving the seat does not stop it either'); car.stop(); await drive(3); assert.ok(demo.v < 1); }

// ---- QR code ---- (read by a real reader in the browser test)
{ const m = qr('http://192.168.100.89:8001/#ABC234'); assert.equal(m.length, 29); assert.ok(m.every((r) => r.length === 29 && r.every((v) => v === 0 || v === 1))); assert.throws(() => qr('x'.repeat(54))); }
console.log('phones tests passed');
