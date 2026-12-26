// Carrera HYBRID BLE protocol (community reverse-engineered, see README for sources).
// Pure functions, no browser APIs, so Node can test them.

export const NUS_SERVICE = '6e400001-b5a3-f393-e0a9-e50e24dcca9e';
export const NUS_RX = '6e400002-b5a3-f393-e0a9-e50e24dcca9e'; // app -> car (write)
export const NUS_TX = '6e400003-b5a3-f393-e0a9-e50e24dcca9e'; // car -> app (notify)
export const DEVICE_NAME_PREFIX = 'HYBRID';

// The car expects a continuous command stream; the official app sends every ~45 ms.
export const SEND_INTERVAL_MS = 45;

// Byte 14 flags
export const LIGHT_BRAKE = 0x01;
export const LIGHT_HEAD = 0x02;
export const LIGHT_BLINK = 0x04;
export const TRACK_RAIL = 0x20;  // read the plastic track codes, car keeps itself in lane
export const TRACK_FREE = 0x80;  // no track (free driving / printed patterns)

// Byte 10: driving assist. Measured on a real car (2026-12): 0x22 keeps the car in its lane even when
// fast; 0x42 and 0x52 assist less; 0x62 and 0x60 (what the official app sent in the capture) barely do anything.
export const DEFAULT_ASSIST = 0x22;
export const ASSIST_LEVELS = [
  { label: 'Stark', value: 0x22 },
  { label: 'Mittel', value: 0x42 },
  { label: 'Schwach', value: 0x52 },
  { label: 'Aus', value: 0x62 },
  { label: 'Original-App (fast aus)', value: 0x60 },
];

// Throttle byte = 0xDF + delta (mod 256). Forward range is wide; reverse beyond
// about -95 wraps into the forward range, and only -64 is confirmed safe on a real car.
// Full throttle for the driver is 127. The byte goes on to 144 and more before it wraps; only the Automodus uses that, and it has to ask for it (boost: true).
const LIMITS = { reverseDelta: -64, maxDelta: 127, boostDelta: 144, steerMax: 127 };
export const MOST_BOOST = LIMITS.boostDelta / LIMITS.maxDelta;
// Reverse limit in normalized units (1 = full forward). The simulation must stay within it.
export const REVERSE_CAP = -LIMITS.reverseDelta / LIMITS.maxDelta;

export function crc8(bytes) {
  let crc = 0xff;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x80 ? ((crc << 1) ^ 0x31) & 0xff : (crc << 1) & 0xff;
    }
  }
  return crc;
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Raw 20-byte frame from byte values. throttleDelta: byte 6 = 0xDF + delta. steer7 / steer9: signed
// -127..127 for bytes 7 and 9 (the app sends the same value in both; diag.html tests whether they differ).
// assist: byte 10. flags: byte 14. Reverse stays clamped at -64 here too: deeper wraps to full forward.
function rawCommand({ throttleDelta = 0, steer7 = 0, steer9 = steer7, assist = DEFAULT_ASSIST, flags = TRACK_RAIL | LIGHT_HEAD, boost = false } = {}) {
  const t = (0xdf + clamp(Math.round(throttleDelta), LIMITS.reverseDelta, boost ? LIMITS.boostDelta : LIMITS.maxDelta)) & 0xff;
  const s7 = clamp(Math.round(steer7), -LIMITS.steerMax, LIMITS.steerMax) & 0xff;
  const s9 = clamp(Math.round(steer9), -LIMITS.steerMax, LIMITS.steerMax) & 0xff;
  const body = [0xaf, 0, 0, 0, 0, 0, t, s7, 0x80, s9, assist & 0xff, 0x00, 0x01, 0x00, flags & 0xff, 0x04, 0, 0, 0];
  body.push(crc8(body));
  return new Uint8Array(body);
}

// The quantized throttle that goes into byte 6 (as a delta). Equal steps mean equal bytes, so the
// app can send a new frame exactly when the step changes.
export const stepOf = (throttle, boost = false) => clamp(Math.round(throttle * LIMITS.maxDelta), LIMITS.reverseDelta, boost ? LIMITS.boostDelta : LIMITS.maxDelta);

// The throttle step (-95..160) in a command frame.
export const stepFromFrame = (bytes) => ((bytes[6] - 0xdf + 351) % 256) - 95;

// steer, throttle: -1..1. head, blink, brake, track: booleans; the flag bits stay in here.
// Blink uses the head light bit too (the car blinks the head lights).
export function drive({ steer = 0, throttle = 0, track = true, head = true, blink = false, brake = false, assist = DEFAULT_ASSIST, boost = false } = {}) {
  const step = stepOf(throttle, boost);
  const steerByte = Math.round(steer * LIMITS.steerMax);
  const flags = (track ? TRACK_RAIL : TRACK_FREE) | (head || blink ? LIGHT_HEAD : 0) | (blink ? LIGHT_BLINK : 0) | (brake ? LIGHT_BRAKE : 0);
  return { bytes: rawCommand({ throttleDelta: step, steer7: steerByte, steer9: steerByte, assist, flags, boost }), step };
}

// Diagnostics path (diag.html). The app never uses this.
export const raw = { command: rawCommand, LIMITS, BATTERY: { empty: 129, full: 149 } }; // empty: our car switched motor and sensors off at 129 after 25 min of driving (25.12.2026, once); full: the most that both our cars ever sent, in about 30 recordings (26.12.2026)

const LOW_PCT = 15;
export const batteryPctOf = (rawByte) =>
  clamp(Math.round(((rawByte - raw.BATTERY.empty) / (raw.BATTERY.full - raw.BATTERY.empty)) * 100), 0, 100);

export const TILE_NAMES = {
  0x00: 'neben der Bahn',
  0x01: 'Start/Ziel', 0x02: 'Gerade', 0x03: 'Linkskurve', 0x04: 'Rechtskurve',
  0x05: 'Haarnadel links', 0x06: 'Haarnadel rechts', 0x07: 'Boxengasse / lange Gerade',
  0x08: 'Große Kurve links', 0x09: 'Große Kurve rechts', 0x0a: 'Engstelle',
  0x0b: 'Kleine Kurve links', 0x0c: 'Kleine Kurve rechts',
};
// One text for every tile code, known or not.
export const tileName = (code) => TILE_NAMES[code] ?? `Teil 0x${code.toString(16)}`;

// One throttle step is this speed: 36.8 step seconds on a 43.3 cm straight (59 straights, own car; OmegaSim says 1.19).
export const CM_S_PER_STEP = 1.177;
const ACCEL_STEPS = 99, signed = (v) => (v > 127 ? v - 256 : v);

// Notification decode. Only the fields with community confidence are named.
export function describe(bytes) {
  const b = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const tile = b[12] === 0xff ? null : b[12];
  return {
    batteryRaw: b[10],
    batteryPct: batteryPctOf(b[10]),
    batteryLow: b[10] > 0 && batteryPctOf(b[10]) <= LOW_PCT,      // two to four minutes of driving left
    dead: b[10] === 0,             // motor and sensors are off, only the radio still answers: every other field stands still
    counter: b[9],                 // increments with every notification
    tile,
    count: b[11],                  // steps when the car enters the next track piece (OmegaSim recordings, see locate.js)
    tileName: tile === null ? null : tileName(tile),
    throttleEcho: b[14],           // repeats our throttle byte
    // Measured on our car (25.12.2026): the speed of the wheels in throttle steps. Below about 11 it reads 0, and when
    // the car stops the last value stays for half a second. undefined: this car does not send it.
    speed: b.length > 16 ? b[16] * CM_S_PER_STEP : undefined,
    // Acceleration in g, about 100 steps each: ahead, to the right, and up (1 = standing on the ground). It fits: at rest
    // byte 2 is -99, and in the curves byte 3 follows v^2 / r (correlation 0.98).
    accel: b[1] || b[2] || b[3] ? { ahead: -signed(b[1]) / ACCEL_STEPS, right: -signed(b[3]) / ACCEL_STEPS, up: -signed(b[2]) / ACCEL_STEPS } : null,
    finishFlag: (b[15] & 0x08) !== 0,
    raw: b,
  };
}

export const hex = (bytes) => Array.from(bytes, (x) => x.toString(16).padStart(2, '0')).join(' ');
