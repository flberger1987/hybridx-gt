// Run: node test.mjs
import assert from 'node:assert/strict';
import { crc8, drive, stepOf, raw, describe, batteryPctOf, tileName, REVERSE_CAP, DEFAULT_ASSIST,
         LIGHT_HEAD, LIGHT_BRAKE, LIGHT_BLINK, TRACK_RAIL, TRACK_FREE, stepFromFrame } from './protocol.js';
import { REVERSE_MAX } from './sim.js';

// Frame bytes for the old buildCommand-style call: flags given as bits.
const bits = (flags) => ({ track: !(flags & TRACK_FREE), head: !!(flags & LIGHT_HEAD), blink: !!(flags & LIGHT_BLINK), brake: !!(flags & LIGHT_BRAKE) });

// Idle packet captured from the official app, with its recorded checksum 0x33.
const idle = [0xaf, 0, 0, 0, 0, 0, 0xdf, 0, 0x80, 0, 0x60, 0, 1, 0, 0x82, 4, 0, 0, 0];
assert.equal(crc8(idle), 0x33);
// Light-state captures: byte 14 = 0x80 / 0x83 with recorded CRCs 0xA4 / 0xE0.
assert.equal(crc8(idle.map((v, i) => (i === 14 ? 0x80 : v))), 0xa4);
assert.equal(crc8(idle.map((v, i) => (i === 14 ? 0x83 : v))), 0xe0);

// Our builder reproduces the captured idle frame byte for byte.
assert.deepEqual(Array.from(drive({ ...bits(TRACK_FREE | LIGHT_HEAD), assist: 0x60 }).bytes), [...idle, 0x33]);

// Throttle/steer encoding.
const full = drive({ steer: 1, throttle: 1 }).bytes;
assert.equal(full[6], (0xdf + 127) & 0xff);
assert.equal(full[7], 127);
assert.equal(full[9], 127);
assert.equal(drive({ steer: -1 }).bytes[7], 0x81);
// Reverse is clamped to the confirmed-safe -64 (0x9F), never the forward-wrapping 0x60.
assert.equal(drive({ throttle: -1 }).bytes[6], 0x9f);

const t = describe(new Uint8Array(20).fill(0).map((_, i) => ({ 10: 155, 12: 0x03 }[i] ?? 0)));
assert.equal(t.batteryPct, 100);
assert.equal(t.tile, 0x03);
assert.equal(t.tileName, 'Linkskurve');

// Driving assist lands in byte 10 and the CRC still covers it.
const hi = drive({ ...bits(TRACK_FREE | LIGHT_HEAD), assist: 0x22 }).bytes;
assert.equal(hi[10], 0x22);
assert.equal(hi[19], crc8(Array.from(hi.slice(0, 19))));

// Raw builder: bytes 7 and 9 independent, reverse clamp kept, CRC valid.
const lab = raw.command({ throttleDelta: 20, steer7: -100, steer9: 50, assist: 0x42, flags: TRACK_FREE });
assert.equal(lab.length, 20);
assert.equal(lab[6], (0xdf + 20) & 0xff);
assert.equal(lab[7], 156);
assert.equal(lab[9], 50);
assert.notEqual(lab[7], lab[9]);
assert.equal(lab[10], 0x42);
assert.equal(lab[14], TRACK_FREE);
assert.equal(lab[19], crc8(Array.from(lab.slice(0, 19))));
assert.equal(raw.command({ throttleDelta: -500 })[6], 0x9f);
assert.equal(raw.command({ throttleDelta: 500 })[6], (0xdf + 127) & 0xff);
// More than full throttle only when asked for, and never so much that the byte wraps into reverse.
assert.equal(raw.command({ throttleDelta: 500, boost: true })[6], (0xdf + 144) & 0xff);
for (const [u, boost, step] of [[1.05, false, 127], [1.05, true, 133], [9, true, 144], [1, true, 127], [-1, true, -64], [0, true, 0]]) assert.equal(stepFromFrame(drive({ throttle: u, boost }).bytes), step, `${u} ${boost}`);
assert.equal(raw.command({ steer7: 300, steer9: -300 })[7], 127);
assert.equal(raw.command({ steer7: 300, steer9: -300 })[9], 0x81);
assert.equal(raw.command({ steer7: 40 })[9], 40);   // steer9 defaults to steer7
// drive() is the raw builder with equal steer bytes.
assert.deepEqual(Array.from(drive({ steer: 0.5, throttle: 0.25, ...bits(TRACK_FREE), assist: 0x52 }).bytes),
  Array.from(raw.command({ throttleDelta: 32, steer7: 64, steer9: 64, assist: 0x52, flags: TRACK_FREE })));

// Flag bits come from booleans; blink also lights the head lights.
assert.equal(drive({}).bytes[14], TRACK_RAIL | LIGHT_HEAD);
assert.equal(drive({ track: false, head: false, brake: true }).bytes[14], TRACK_FREE | LIGHT_BRAKE);
assert.equal(drive({ head: false, blink: true }).bytes[14], TRACK_RAIL | LIGHT_HEAD | LIGHT_BLINK);
assert.equal(drive({}).bytes[10], DEFAULT_ASSIST);

// drive() equals raw.command() for equal steer bytes, over a grid of inputs.
const grid = [-1.2, -1, -0.5, -0.3, -0.004, 0, 0.004, 0.25, 0.5, 0.999, 1, 1.2];
for (const steer of grid) for (const throttle of grid) {
  const { bytes, step } = drive({ steer, throttle, track: false, head: false, assist: 0x42 });
  const s = Math.round(steer * raw.LIMITS.steerMax);
  assert.deepEqual(Array.from(bytes),
    Array.from(raw.command({ throttleDelta: step, steer7: s, steer9: s, assist: 0x42, flags: TRACK_FREE })));
}

// stepOf(a) === stepOf(b) exactly when the throttle bytes are equal.
const thrs = Array.from({ length: 2001 }, (_, i) => -1.2 + i * 0.0012);
for (let i = 1; i < thrs.length; i++) {
  const a = thrs[i - 1], b = thrs[i];
  assert.equal(stepOf(a) === stepOf(b), drive({ throttle: a }).bytes[6] === drive({ throttle: b }).bytes[6]);
}

// Byte 6 never wraps past the reverse clamp, whatever the throttle.
for (const x of thrs) {
  const delta = (((drive({ throttle: x }).bytes[6] - 0xdf + 384) % 256) - 128);
  assert.ok(delta >= raw.LIMITS.reverseDelta && delta <= raw.LIMITS.maxDelta, `throttle ${x} gave delta ${delta}`);
}
assert.equal(stepOf(-REVERSE_CAP), raw.LIMITS.reverseDelta);

// The simulation's reverse limit stays inside the protocol's.
assert.ok(REVERSE_MAX <= REVERSE_CAP);
assert.ok(stepOf(-REVERSE_MAX) >= raw.LIMITS.reverseDelta);

// One fallback text for an unknown tile, with its hex code.
assert.equal(tileName(0x0d), 'Teil 0xd');
const tileFrame = (code) => Uint8Array.from({ length: 20 }, (_, i) => (i === 12 ? code : 0));
assert.equal(describe(tileFrame(0x0d)).tileName, 'Teil 0xd');
assert.equal(describe(tileFrame(0x7f)).tileName, 'Teil 0x7f');
assert.equal(describe(tileFrame(0xff)).tile, null);
assert.equal(describe(tileFrame(0xff)).tileName, null);

// Battery percentage: empty at 129, where our car switched off (25.12.2026), full at 149, the most our cars ever sent.
assert.equal(batteryPctOf(0), 0);
assert.equal(batteryPctOf(129), 0);
assert.equal(batteryPctOf(139), 50);
assert.equal(batteryPctOf(149), 100);
assert.deepEqual([133, 132].map((v) => describe(Uint8Array.from({ length: 20 }, (_, i) => (i === 10 ? v : 0))).batteryLow), [false, true]);
assert.equal(batteryPctOf(255), 100);

console.log('all protocol tests passed');

// Notifications: the counter is byte 9 (byte 11 stays constant). Captured from a real car.
{ const n = describe([0xaf, 0x01, 0x9c, 0, 0, 0, 0, 0, 0, 0x1b, 0x92, 0xa0, 0x04, 0, 0xdf, 0, 0, 0, 0x47]);
  assert.equal(n.counter, 0x1b); assert.equal(n.batteryRaw, 0x92); assert.equal(n.tile, 0x04); }
assert.equal(DEFAULT_ASSIST, 0x22);   // High: the level that keeps the car in its lane (real-car test)
