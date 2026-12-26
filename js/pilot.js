// Drives the car around a scanned track as fast as it can hold. Pure.
//   line    the smoothest way round (least bending) inside the lane that is allowed
//   speed   in every place as fast as the grip allows, and slow enough before it to brake in time
//           The line is only used when the steering of this car was measured (linetest.js); else it stays in the middle.
//   learn   every clean lap a little more grip is tried, piece by piece; where the car slips or leaves the track, less
// The car keeps its lane itself (assist on). It does not report where it is across the lane, so the line is only a
// request: a steering value that moves it to that side.
import { poseAt, bendOf } from './track.js';
import { MOST_BOOST } from '../protocol.js';

// „Zügig“ is what is proven on our track: 60 laps with 11.1 s, at about nine tenths of what the tyres hold (2.5 m/s2, and the
// car is up to a fifth faster in a curve than planned). „Limit“ starts there too and feels its way up in small steps.
// Starting higher does not work: with 1.6 and 2.0 both cars left the track in the first lap (25.12.2026).
// boost: more than full throttle on the straights, only on „Limit“: 0.15 s a lap quicker, but the wheels spin more often there
// and the car misses a piece now and then (25.12.2026, on „Zügig“ in turns with and without).
// Since the filter knows how much the wheels jitter (motion.js) the car holds the planned speed better, so it was quicker in the
// curves than before: grip and max are a twentieth lower for that (tools/twin.mjs).
export const LEVELS = {
  calm:  { grip: 0.8, max: 0.95, learn: 1.03, lane: 0, top: 0.65, pull: 1.1 },
  fast:  { grip: 1.045, max: 1.39, learn: 1.03, lane: 2, top: 0.8, pull: 1.3 },
  limit: { grip: 1.045, max: 1.61, learn: 1.02, lane: 3, top: 0.85, pull: 1.4, boost: MOST_BOOST },
};
// Where the bend changes its side from one piece to the next, the car swings over and holds much less: in 288 passes nobody
// flew off below 76 cm/s, above 82 cm/s everybody did (recordings of 25.12.2026). m/s2, on every level.
const CHANGE = 1.56;
// How hard the car was pushed sideways in a piece, in g: from here on that piece gets no quicker, or slower again. In good
// laps of our car it stays below 0.2, on the way off the track it was 0.2 to 0.33.
const PUSH_HOLD = 0.19, PUSH_LESS = 0.24;
// Braking for others or for the end is gentler than for a curve, and in a curve only what the tyres have left (TYRES, m/s2):
// a hard brake there threw a car off as well.
const CAP_BITE = 0.2, TYRES = 2.6;
// top: throttle on the straights. pull: how far the acceleration may be learned up, as a factor of ACCEL.
const STEP = 3;                       // cm between two points of the plan
const LINE_LEAD = 0.4;                // s: steering takes this long to move the car across
const SLOPE = 0.1;                    // cm across per cm ahead: the car cannot change its lane quicker
const LINE_CARE = 0.88;               // on a new line it starts below the proven grip and feels its way up
const ACCEL = 0.8, BRAKE = 1.6;       // m/s2 along the road. Our car slid off a straight when it sped up with 1.6; it slowed down with 1.7 without a skid
const SLIDE_G = 0.11;                 // a clean lap of our car is above this in 1 % of the packets, the second before it left the track in a quarter
const START_THROTTLE = 0.26, START_PIECES = 2;      // from standstill the car may stand crooked: gently, until it has read two new pieces
// The first laps after a start are driven with this part of the planned speed, and nothing is learned from them: what was learned
// in an earlier drive need not hold any more (full battery, dust, track put together again). With the full pace from yesterday
// our car left the track in the first curve, 88 cm/s where 84 was the most that ever held (26.12.2026). In the grid of a race
// it has driven a lap already. „Ruhig“ is slow enough.
const SETTLE = [0.9, 0.95];
const MIN_V = 32;                     // cm/s: slower the car may stop or read badly
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// What can be tuned while it drives (js/tuning.js). Factors of the level's own values, except lead and slide.
//   lead   s: command, radio and motor need this long; measured on our car: 0.1 s nothing, then a rise with 0.11 s
//   bite   how far the throttle may be below the speed of the wheels, 1 = full throttle. The motor brakes with it; too
//          much and the wheels lock. Our car: 0.28 slows it down with 1.8 m/s2, more does not help (braketest.js)
//   slide  g: pushed sideways more than this, it takes gas away
export const TUNE = { grip: 1, pull: 1, brake: 1, top: 1, lane: 1, lead: 0.2, bite: 0.28, slide: SLIDE_G, boost: 1, learn: true };

// Offsets (cm, right = positive) from the centre line with the least bending inside +-lane.
export function racingLine(track, lane) {
  const n = Math.round(track.length / STEP), c = Array.from({ length: n }, (_, i) => { const p = poseAt(track, i * track.length / n); return { x: p.x, y: p.y, nx: Math.cos(p.h), ny: -Math.sin(p.h) }; });
  const e = new Array(n).fill(0), X = c.map((p) => p.x), Y = c.map((p) => p.y);
  // Least bending where it bends most (weights grow with the bend): that is where the time is lost.
  const w8 = new Array(n).fill(1), dx = (i) => X[(i + n - 1) % n] - 2 * X[i] + X[(i + 1) % n], dy = (i) => Y[(i + n - 1) % n] - 2 * Y[i] + Y[(i + 1) % n];
  if (lane > 0) for (let round = 0; round < 3000; round++) {
    if (round && round % 250 === 0) { const d = X.map((_, i) => Math.hypot(dx(i), dy(i))), m = Math.max(...d); d.forEach((v, i) => { w8[i] = w8[i] * 0.5 + 0.5 * ((v / m) ** 2 + 0.03); }); }
    for (let j = 0; j < n; j++) {
      const i = round % 2 ? n - 1 - j : j, b = (i + n - 1) % n, d = (i + 1) % n;
      const gx = w8[b] * dx(b) - 2 * w8[i] * dx(i) + w8[d] * dx(d), gy = w8[b] * dy(b) - 2 * w8[i] * dy(i) + w8[d] * dy(d);
      const step = SLOPE * track.length / n, lo = Math.max(-lane, e[b] - step, e[d] - step), hi = Math.min(lane, e[b] + step, e[d] + step);
      e[i] = Math.max(lo, Math.min(hi, e[i] - 1.4 * (gx * c[i].nx + gy * c[i].ny) / (w8[b] + 4 * w8[i] + w8[d]))); X[i] = c[i].x + c[i].nx * e[i]; Y[i] = c[i].y + c[i].ny * e[i];
    }
  }
  // Bending of that line in 1/cm, over a car length.
  const w = 3, h = X.map((_, i) => { const a = (i + n - 1) % n, b = (i + 1) % n; return Math.atan2(X[b] - X[a], Y[b] - Y[a]); });
  const len = X.map((_, i) => Math.hypot(X[(i + 1) % n] - X[i], Y[(i + 1) % n] - Y[i]));
  const bend = X.map((_, i) => { let s = 0; for (let k = -w; k < w; k++) s += len[(i + k + n) % n]; return wrap(h[(i + w) % n] - h[(i - w + n) % n]) / s; });
  return { n, offset: e, bend, len };
}

// across: cm that full steering moves this car to the side (linetest.js), null = not measured. straight: it stands well and knows its place, no careful first metres. motion: the speed model of this car (motion.js). grip: learned factors per piece, from an earlier drive.
export function createPilot(track, { level = 'fast', motion, grip = null, tune = null, straight = false, across = null } = {}) {
  const base = LEVELS[level] ?? LEVELS.fast;
  let T = { ...TUNE, ...tune }, L = base;
  const pieces = track.codes.length;
  let line = racingLine(track, 0); const { n } = line;
  const pieceOf = Array.from({ length: n }, (_, i) => poseAt(track, (i + 0.5) * track.length / n).piece);
  const g = grip?.length === pieces ? [...grip] : new Array(pieces).fill(1), ceiling = new Array(pieces).fill(Infinity), pushed = new Array(pieces).fill(0);
  let top = 0;
  function adopt() {
    L = { ...base, grip: base.grip * T.grip, max: base.max * Math.max(1, T.grip), lane: across ? Math.min(4, base.lane * T.lane, across * 0.9) : 0, top: Math.min(1, base.top * T.top) * Math.max(T.boost, base.boost ?? 1) };
    top = motion.k * (1 - motion.u0) * L.top;
  }
  adopt();
  // The most that a piece may be learned up to.
  const side = (k) => Math.sign(Math.round(bendOf(track, k) * 1e6)), swings = track.codes.map((_, k) => side(k) && [k - 1, k + 1].some((o) => side((o + pieces) % pieces) === -side(k)));
  const most = (k) => Math.min(L.max, swings[k] ? CHANGE : Infinity) / L.grip;
  if (L.lane && !grip) g.fill(LINE_CARE);
  g.forEach((x, k) => { g[k] = Math.min(x, most(k)); });
  let v = [], hurt = new Set(), laps = 0, best = null, lapAt = null, spoiled = false, warm = straight ? START_PIECES : 0;       // straight: it stands in the grid of a race
  let settled = level === 'calm' ? SETTLE.length : straight ? 1 : 0, since = 0;       // laps since the start, pieces since the last lap began
  let pull = 1, pullMax = L.pull, slid = false;       // acceleration out of the curves and on the straights, learned as well

  function plan() {
    // Where the bend changes its side it is nothing for a moment, but the car must not speed up there.
    const worst = new Array(pieces).fill(0); line.bend.forEach((b, i) => { const k = pieceOf[i]; if (swings[k]) worst[k] = Math.max(worst[k], Math.abs(b)); });
    v = line.bend.map((b, i) => Math.min(top, 100 * Math.sqrt(Math.min(L.max, L.grip * g[pieceOf[i]]) / Math.max(1e-6, Math.abs(b) * 100, worst[pieceOf[i]] * 100))));
    v = v.map((x) => Math.max(MIN_V, x * (SETTLE[settled] ?? 1)));
    // What the tyres give along the road is less where they already hold the curve.
    const left = (i) => Math.sqrt(Math.max(0.12, 1 - (v[i] / 100) ** 4 * (Math.abs(line.bend[i]) * 100) ** 2 / Math.min(L.max, L.grip * g[pieceOf[i]]) ** 2 * 0.9));
    for (let round = 0; round < 2; round++) {
      for (let k = 2 * n - 1; k >= 0; k--) { const i = k % n, d = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[d] ** 2 + 2 * BRAKE * T.brake * left(d) * 100 * line.len[i])); }
      for (let k = 0; k < 2 * n; k++) { const i = k % n, d = (i + 1) % n; v[d] = Math.min(v[d], Math.sqrt(v[i] ** 2 + 2 * ACCEL * T.pull * pull * left(i) * 100 * line.len[i])); }
    }
  }
  plan();
  // The wide line is only taken where it is quicker: on a tight track it may not be.
  const time = () => v.reduce((t, x, i) => t + line.len[i] / x, 0);
  function choose() {
    line = racingLine(track, 0); plan(); if (!L.lane) return;
    let quick = line, least = time(); for (const lane of [L.lane / 2, L.lane]) { line = racingLine(track, lane); plan(); if (time() < least) { least = time(); quick = line; } } line = quick; plan();
  }
  choose();
  const at = (s) => Math.floor((((s / track.length) % 1) + 1) % 1 * n) % n;
  const throttleFor = (cmS, c) => Math.min(L.top, motion.u0 + cmS / (motion.k * c));

  // Past the start line. It may have started just before it: that was no lap. Returns whether that lap was driven with care.
  function nextLap() { const careful = settled < SETTLE.length; if (careful && since > pieces / 2) { settled++; plan(); } since = 0; return careful; }

  return {
    get laps() { return laps; }, get best() { return best; }, get grip() { return g.map((x) => +x.toFixed(3)); },
    // Mean grip against the start, in percent.
    get percent() { return Math.round(100 * g.reduce((a, b) => a + b, 0) / pieces); },
    // The plan for the picture: { offset, v, rate } every STEP cm. rate: speeding up (+) or braking (-), m/s2.
    get plan() { return v.map((x, i) => { const d = (i + 1) % n; return { offset: line.offset[i], v: x, rate: (v[d] ** 2 - x ** 2) / (2 * line.len[i] * 100) }; }); },
    // How quickly the throttle may rise, 1/s: as fast as the car can follow.
    get up() { return ACCEL * T.pull * pull * 100 / motion.k * 1.1; },
    get down() { return 9; }, get pull() { return pull; }, get tune() { return T; },
    // New values take effect at once.
    retune(t) { const lane = T.lane; T = { ...T, ...t }; adopt(); if (T.lane !== lane) choose(); else plan(); },
    // Planned speed at a place, cm/s.
    speedAt: (s) => v[at(s)],
    // Expected lap time in seconds.
    get lapTime() { return time(); },
    // pose: from the locator. Returns { throttle, steer }.
    // push: how much harder the car is pushed sideways than the curve explains, in g (smoothed).
    // cap: the speed the traffic allows, cm/s.
    drive(pose, push = 0, cap = Infinity) {
      const side = (Math.max(0, pose.v) / 100) ** 2 * Math.abs(line.bend[at(pose.s ?? 0)] ?? 0) * 100 / TYRES, soft = pose.v / motion.k - Math.min(T.bite, CAP_BITE) * Math.sqrt(Math.max(0.1, 1 - side ** 2));
      const held = (u) => Math.min(u, Math.max(pose.known ? soft : 0, cap < 15 ? 0 : throttleFor(cap, pose.scale ?? 1)));
      if (pose.known && warm >= START_PIECES) pushed[pose.piece ?? pieceOf[at(pose.s)]] = Math.max(pushed[pose.piece ?? pieceOf[at(pose.s)]], push);
      // Look for the place first, slowly. Lost at full speed: brake as for a curve, a sudden 0.24 locked the wheels and threw our
      // car off (25.12.2026).
      if (!pose.known) return { throttle: Math.max(held(0.24), pose.sensor && pose.v > 60 ? pose.v / motion.k - T.bite : 0), steer: 0 };
      if (warm < START_PIECES) return { throttle: held(START_THROTTLE), steer: 0 };
      // ahead: it may be farther on than it reads (locate.js). Then the slowest place on that way counts: braking one piece late
      // threw our car off twice (25.12.2026).
      const lead = pose.s + Math.max(0, pose.v) * T.lead, far = pose.ahead ?? 0, slowest = (s) => { let x = v[at(s)]; for (let d = STEP; d <= far; d += STEP) x = Math.min(x, v[at(s + d)]); return x; };
      const here = Math.max(MIN_V, slowest(lead));
      // Faster than planned: less gas than the plan, but never a hard stop.
      const over = pose.v - slowest(pose.s), u = throttleFor(here - Math.max(-12, Math.min(45, over * 0.8)), pose.scale);
      // It starts to slide: less gas, right now.
      const ease = push > T.slide ? Math.max(0.55, 1 - (push - T.slide) * 4) : 1;
      if (push > T.slide && Math.abs(line.bend[at(pose.s)]) < 0.008) slid = true;
      const floor = pose.v / motion.k - T.bite;
      return { throttle: held(Math.max(floor, 0.16, u * ease)), steer: L.lane ? Math.max(-1, Math.min(1, line.offset[at(pose.s + far + Math.max(0, pose.v) * LINE_LEAD)] / across)) : 0 };
    },
    // A new piece began. took: how long the last one took, in s. slipped: what the wheels turned against the length of
    // the piece did not fit (locate.js). Without a speed sensor slipping shows as lost time only.
    // skipped: pieces it did not read (locate.js), unsure: it may have read one late. The lap does not count, and nothing is
    // learned from the time.
    piece(index, took, t, slipped = false, skipped = [], unsure = false) {
      since += 1 + skipped.length;
      if (skipped.length || unsure) { slipped = false; took = null; spoiled = true; if (skipped.some((k) => track.codes[k] === 0x01)) { nextLap(); lapAt = null; hurt.clear(); pushed.fill(0); } }
      if (warm < START_PIECES) { warm++; slipped = false; took = null; spoiled = true; }
      const last = (index + pieces - 1) % pieces, from = track.starts[last] / track.length * n, to = (track.starts[last] + track.lengths[last]) / track.length * n;
      let want = 0; for (let k = Math.round(from); k < Math.round(to); k++) want += line.len[k % n] / v[k % n];
      if (slipped || (took !== null && took > want * 1.7 + 0.12)) hurt.add(last);
      if (track.codes[index] !== 0x01) return null;
      const lap = lapAt === null || spoiled ? null : t - lapAt, learn = T.learn && !nextLap(); lapAt = t; spoiled = false;
      if (lap === null) { hurt.clear(); pushed.fill(0); return null; }
      laps++; best = Math.min(best ?? Infinity, lap);
      for (let k = 0; k < pieces; k++) { if (hurt.has(k)) this.slip(k, 0.93); else if (pushed[k] > PUSH_LESS) g[k] = Math.max(0.7, g[k] * 0.96); else if (learn && pushed[k] < PUSH_HOLD) g[k] = Math.min(ceiling[k], most(k), g[k] * L.learn); }
      // Slid while speeding up on a straight: pull less, and not that much again.
      if (slid) { pullMax = Math.max(1, pull * 0.95); pull = Math.max(0.6, pull * 0.85); } else if (learn) pull = Math.min(pullMax, pull * 1.08);
      slid = false; hurt.clear(); pushed.fill(0); plan();
      return { time: lap, laps, pull };
    },
    forget() { g.fill(1); ceiling.fill(Infinity); pull = 1; pullMax = base.pull; plan(); },
    // The car slipped on this piece, or left the track there.
    slip(index, factor = 0.8) {
      for (const [k, f] of [[index, factor], [(index + pieces - 1) % pieces, 1 - (1 - factor) / 2]]) { ceiling[k] = Math.min(ceiling[k], g[k] * (1 + f) / 2); g[k] = Math.max(0.35, g[k] * f); }
      spoiled = true; plan();
    },
  };
}
