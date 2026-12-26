// Where the car is between two track pieces: a Kalman filter, and the speed model it runs on. Pure.
//
// State  p  distance driven on this piece (cm)      v  speed (cm/s)      c  how fast this car is now against the model
//           (battery, tyres, dust: c drifts slowly and is followed all the time)
// Model  the car goes for the speed  c * k * (|u| - u0)  with the lag TAU. u: the throttle that was sent, 0..1.
//        k and u0 come from the calibration drive (fitMotion), before that from OmegaSim's measurement.
// Fixes  a new piece begins: p is known to about a centimetre, and with the time since the last one also v and c.
//        The speed sensor of the car (protocol.js), in every packet.
export const DEFAULT_MOTION = { k: 151, u0: 0, lengths: {}, fitted: false };
const TAU = 0.17;                  // s: measured 0.13 s dead time and a quick rise after a step of the throttle
const PACKET_S = 0.045, LATENCY_S = 0.03;          // a change is seen up to one packet late, plus radio
const Q = { p: 1, v: 45, c: 0.035 };               // drift per square root of a second
// cm. A piece change says where the car is to about 4 cm: it reads the code now a little sooner, now later.
export const R_EDGE = 4, R_SURE = 1.2;
const R_END = 9;

// The wheels jitter the more the quicker they turn: 3 cm/s at 40, 5 at 80, 9 at 160 cm/s (7 laps of our car, 26.12.2026). With a
// fixed 2.5 the filter followed every jump, and so did the throttle. Neighbouring readings are off together, so it counts more than once.
export const wheelNoise = (wheel) => Math.max(2.5, 0.1 * wheel);

export const steadySpeed = (m, u) => Math.sign(u) * m.k * Math.max(0, Math.abs(u) - m.u0);

export function createFilter(motion = DEFAULT_MOTION) {
  let x = [0, 0, 1], P = [[200, 0, 0], [0, 400, 0], [0, 0, 0.04]];

  // One scalar measurement z = h . x with variance r. Returns the surprise in standard deviations.
  function fix(h, z, r) {
    const Ph = P.map((row) => row[0] * h[0] + row[1] * h[1] + row[2] * h[2]);
    const s = h[0] * Ph[0] + h[1] * Ph[1] + h[2] * Ph[2] + r, y = z - (h[0] * x[0] + h[1] * x[1] + h[2] * x[2]);
    const K = Ph.map((v) => v / s);
    x = x.map((v, i) => v + K[i] * y);
    P = P.map((row, i) => row.map((v, j) => v - K[i] * Ph[j]));
    for (let i = 0; i < 3; i++) for (let j = 0; j < i; j++) P[i][j] = P[j][i] = (P[i][j] + P[j][i]) / 2;
    x[2] = Math.max(0.5, Math.min(1.6, x[2]));
    return Math.abs(y) / Math.sqrt(s);
  }
  return {
    get p() { return x[0]; }, get v() { return x[1]; }, get c() { return x[2]; },
    get sigma() { return Math.sqrt(Math.max(0, P[0][0])); },
    predict(dt, u) {
      if (dt <= 0) return;
      const f = steadySpeed(motion, u), a = 1 - Math.exp(-dt / TAU);
      const A = [[1, dt, 0], [0, 1 - a, a * f], [0, 0, 1]];
      x = [x[0] + x[1] * dt, x[1] * (1 - a) + a * f * x[2], x[2]];
      const AP = A.map((r) => [0, 1, 2].map((j) => r[0] * P[0][j] + r[1] * P[1][j] + r[2] * P[2][j]));
      P = AP.map((r) => A.map((q) => r[0] * q[0] + r[1] * q[1] + r[2] * q[2]));
      // At standstill nothing drifts: the car does not move by itself.
      const move = Math.min(1, Math.abs(x[1]) / 8 + Math.abs(u) * 4);
      P[0][0] += Q.p ** 2 * dt * move; P[1][1] += Q.v ** 2 * dt * move; P[2][2] += Q.c ** 2 * dt * move;
    },
    // The car has just crossed an edge. was: the length of the piece it left, or what to add when it rolls back.
    edge(was, at = 0, sigma = R_EDGE) {
      x[0] -= was;
      const spread = Math.abs(x[1]) * PACKET_S / Math.sqrt(12), late = LATENCY_S + PACKET_S / 2;
      const h = [1, -late, 0], r = sigma ** 2 + spread ** 2;
      const off = Math.abs(at - (x[0] - late * x[1])) / Math.sqrt(P[0][0] + r);
      // Far off: a piece was missed or the car was moved. Take the place, keep what is known about the speed.
      if (off > 5) { P[0] = [900, 0, 0]; P[1][0] = P[2][0] = 0; }
      return fix(h, at, r);
    },
    // Still no new piece: the car cannot be beyond the end of this one.
    within(length) { if (x[0] > length) fix([1, 0, 0], length, R_END ** 2); else if (x[0] < 0) fix([1, 0, 0], 0, R_END ** 2); },
    // sigma: how far a reading is off, cm/s, see wheelNoise.
    speed(v, sigma = 5) { fix([0, 1, 0], v, sigma ** 2); },
    // The place on the piece is unknown (just found by its code): in the first part, most likely.
    place(length) { x[0] = length * 0.15; P[0] = [(length / 4) ** 2, 0, 0]; P[1][0] = P[2][0] = 0; },
  };
}

// ---- Calibration ----
// runs: [{ code, length (cm), time (s), u }], pieces driven with a steady throttle. Fits the speed model and how long
// each kind of piece is for this car (it may cut the curves). Returns { motion, error, speeds } or { reason }.
const STRAIGHT = new Set([0x01, 0x02]);
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const median = (a) => { const s = [...a].sort((p, q) => p - q); return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2; };

export function fitMotion(runs) {
  const ok = runs.filter((r) => r.time > 0.05 && r.u > 0.05);
  if (new Set(ok.map((r) => r.u.toFixed(2))).size < 2 || ok.length < 8) return { reason: 'few' };
  let lengths = {}, k = 151, u0 = 0, use = ok;
  for (let round = 0; round < 12; round++) {
    const v = use.map((r) => r.length * (lengths[r.code] ?? 1) / r.time), u = use.map((r) => r.u), mu = mean(u), mv = mean(v);
    const sxx = u.reduce((s, a) => s + (a - mu) ** 2, 0);
    k = u.reduce((s, a, i) => s + (a - mu) * (v[i] - mv), 0) / sxx; u0 = mu - mv / k;
    if (!(k > 40 && k < 400)) return { reason: 'odd' };
    if (u0 < 0) { u0 = 0; k = u.reduce((s, a, i) => s + a * v[i], 0) / u.reduce((s, a) => s + a * a, 0); }
    u0 = Math.min(u0, 0.15);
    const time = (r) => r.length * (lengths[r.code] ?? 1) / (k * (r.u - u0));
    const next = {};
    for (const code of new Set(ok.map((r) => r.code))) next[code] = Math.max(0.75, Math.min(1.25, median(ok.filter((r) => r.code === code).map((r) => r.time * k * (r.u - u0) / r.length))));
    // Straights keep their true length: they are the yardstick.
    const ruler = median(Object.keys(next).filter((c) => STRAIGHT.has(+c)).map((c) => next[c]).concat(Object.keys(next).some((c) => STRAIGHT.has(+c)) ? [] : [1]));
    for (const c of Object.keys(next)) next[c] = STRAIGHT.has(+c) ? 1 : Math.max(0.75, Math.min(1.25, next[c] / ruler));
    lengths = next;
    const good = ok.filter((r) => Math.abs(r.time / time(r) - 1) < 0.3); if (good.length >= 8 && new Set(good.map((r) => r.u.toFixed(2))).size >= 2) use = good;
  }
  const error = median(use.map((r) => Math.abs(r.length * (lengths[r.code] ?? 1) / r.time / (k * (r.u - u0)) - 1)));
  const round = (v, n) => +v.toFixed(n);
  return { motion: { k: round(k, 1), u0: round(u0, 3), lengths: Object.fromEntries(Object.entries(lengths).map(([c, v]) => [c, round(v, 3)])), fitted: true }, error, used: use.length };
}

// Times the pieces while the car drives. edge(t, code): a new piece begins, code is the one that ended.
export function createStopwatch() {
  let start = null, sum = 0, n = 0, lo = 1, hi = 0, before = null;
  return {
    throttle(u) { sum += u; n++; lo = Math.min(lo, u); hi = Math.max(hi, u); },
    // Returns { time, u } when the piece was driven with a steady throttle and the one before ended with the same.
    edge(t) {
      const u = n ? sum / n : 0, steady = start !== null && n > 2 && hi - lo < 0.012 && before !== null && Math.abs(before - u) < 0.012;
      const run = steady ? { time: t - start, u } : null;
      before = n ? hi : null; start = t; sum = n = 0; lo = 1; hi = 0;
      return run;
    },
    reset() { start = before = null; sum = n = 0; lo = 1; hi = 0; },
  };
}
