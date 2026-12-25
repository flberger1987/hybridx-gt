// The whole sound: the own car (voice.js), up to five others (far.js), tyres and wind, and the place where one hears it.
// Pure and without any memory taken while it runs. worklet.js feeds it in the browser, the tests in Node.
import { ENGINES, MODELS } from './engines.js';
import { BLOCK, buffer, tone, Noise, Modes, Echoes, Room, Limiter, bend, pole, follow } from './dsp.js';
import { Voice } from './voice.js';
import { Far } from './far.js';
import { P, F, FARS, FAR_AT, FAR_SIZE, VIEWS } from './params.js';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
// How loud each part is per view, and the corner of the exhaust and intake tones in Hz. In the car the exhaust comes dull
// through the body, the gearbox and the engine come through the bolts. dry: straight to the ear, wet: the echoes of the place.
const PLACE = {
  cockpit: { ex: 0.95, exHz: 6500, ink: 0.55, inkHz: 5000, gears: 0.3, turbo: 0.7, mech: 1.3, clack: 0.85, hiss: 0.2, roll: 0.3, boom: 0.36, wind: 0.1, squeal: 0.32, dry: 0.6, wet: 0.8, room: 0, far: 0.5, wide: 0.5, in: 1 },
  chase: { ex: 1, exHz: 15000, ink: 0.22, inkHz: 5000, gears: 0.07, turbo: 0.5, mech: 0.12, clack: 0.2, hiss: 0.12, roll: 0.2, boom: 0, wind: 0.14, squeal: 0.5, dry: 0.75, wet: 0.55, room: 0.15, far: 1, wide: 0.34, in: 0 },
  front: { ex: 0.6, exHz: 4200, ink: 0.5, inkHz: 7000, gears: 0.13, turbo: 0.8, mech: 0.3, clack: 0.2, hiss: 0.1, roll: 0.28, boom: 0, wind: 0.2, squeal: 0.5, dry: 0.7, wet: 0.5, room: 0.12, far: 1, wide: 0.3, in: 0 },
  tv: { ex: 1, exHz: 9500, ink: 0.25, inkHz: 5000, gears: 0.1, turbo: 0.5, mech: 0.1, clack: 0.12, hiss: 0.06, roll: 0.26, boom: 0, wind: 0.08, squeal: 0.5, dry: 0.7, wet: 0.45, room: 0.2, far: 1, wide: 0.12, in: 0 },
};
const KEYS = Object.keys(PLACE.cockpit), K = Object.fromEntries(KEYS.map((k, i) => [k, i]));
const SETS = VIEWS.map((v) => Float64Array.from(KEYS, (k) => PLACE[v][k]));
const MASTER = 0.8;                    // room for bangs above the full engine
const TOP = 0.95;                      // where the bend of the whole sum ends
const STALE_S = 2.5;                   // no word from the page for this long: silence. Building the 3D picture may keep it busy for two seconds

export class Synth {
  constructor(fs, seed = 1) {
    this.fs = fs; this.voice = new Voice(fs, seed); this.noise = new Noise(seed + 5); this.fars = Array.from({ length: FARS }, (_, i) => new Far(fs, seed + 11 * (i + 1)));
    this.shells = MODELS.map((m) => new Modes(ENGINES[m].shell, fs)); this.now = Float64Array.from(SETS[0]);
    this.boom = new Modes([[61, 32, 0.07], [98, 28, 0.1], [143, 22, 0.1], [212, 17, 0.09], [318, 12, 0.07]], fs);
    const cabin = { count: 64, length: 62, ms: 15, dull: 2400, start: 0.5 }, open = { count: 48, length: 42, ms: 11, dull: 3600, start: 0.7 };
    this.inL = new Echoes({ ...cabin, seed: 3 }, fs); this.inR = new Echoes({ ...cabin, seed: 4 }, fs); this.outL = new Echoes({ ...open, seed: 5 }, fs); this.outR = new Echoes({ ...open, seed: 6 }, fs);
    this.room = new Room(fs); this.limiter = new Limiter(fs); this.sq = 0; this.lp = new Float64Array(16); for (const name of ['L', 'R', 'send', 'fl', 'fr', 'x', 'y', 'mid', 'push', 'w0', 'w1', 'howl']) this[name] = buffer(); this.phase = new Float64Array(3);
    this.gate = 0; this.model = -1; this.beat = -1; this.quiet = 9; this.view = 0; this.slip = 0; this.speed = 0; this.away = 1; this.pan = 0; this.idle = 0; this.vol = 1; this.wob = 0; this.dc = new Float64Array(2); this.bent = Float64Array.of(0, 1, 0, 1); this.kd = pole(42, fs);      // below that no small speaker moves, it only takes room
    this.c = { engine: 0, rpm: 0, gas: 0, gear: 1, speed: 0, limiter: 0, rate: 1 };
  }
  // p: Float32Array in the order of params.js. Writes n samples to l and r. Returns false while it is silent.
  process(p, l, r, n) { let on = false; for (let i = 0; i < n; i += BLOCK) on = this.block(p, l, r, i, Math.min(BLOCK, n - i)) || on; return on; }

  block(p, l, r, at, n) {
    const { fs, voice, c } = this, dt = n / fs;
    if (p[P.beat] !== this.beat) { this.beat = p[P.beat]; this.quiet = 0; } else this.quiet += dt;
    const model = clamp(Math.round(p[P.model]), 0, MODELS.length - 1), other = model !== this.model, open = p[P.open] > 0.5 && this.quiet < STALE_S && !other, g0 = this.gate;
    // Opens softly, closes at once, without a click.
    this.gate += ((open ? 1 : 0) - this.gate) * follow(dt, open ? 0.03 : 0.008); if (!open && this.gate < 1e-3) this.gate = 0;
    if (other && this.gate === 0) { const on = voice.mode === 2, started = voice.started; this.model = model; voice.setEngine(ENGINES[MODELS[model]], this.shells[model]); if (on) { voice.mode = 2; voice.started = started; voice.t = 9; voice.rev = voice.revA = voice.e.idle; } }
    if (!open && this.gate === 0 && g0 === 0) { for (let i = 0; i < n; i++) l[at + i] = r[at + i] = 0; if (!this.asleep) { this.asleep = true; this.hush(); } return false; }
    this.asleep = false;
    c.engine = p[P.engine]; c.rpm = p[P.rpm]; c.gas = clamp(p[P.gas]); c.gear = p[P.gear]; c.speed = clamp(Math.abs(p[P.speed])); c.limiter = p[P.limiter]; c.rate = clamp(p[P.rate], 0.7, 1.4);
    voice.process(n, c);
    const now = this.now, set = SETS[clamp(Math.round(p[P.view]), 0, SETS.length - 1)], ks = follow(dt, 0.05); for (let i = 0; i < now.length; i++) now[i] += (set[i] - now[i]) * ks;
    this.speed += (c.speed - this.speed) * follow(dt, 0.05); this.slip += (clamp(p[P.slip]) - this.slip) * follow(dt, 0.04); this.away += (p[P.away] - this.away) * follow(dt, 0.05); this.pan += (clamp(p[P.pan], -1, 1) - this.pan) * follow(dt, 0.05); this.vol += (clamp(p[P.volume], 0, 1.5) - this.vol) * follow(dt, 0.03);
    this.mix(n, now, voice.e);
    // The others go past the own car's room into the open one.
    const { L, R, send, fl, fr, room } = this, inside = now[K.in], farL = now[K.far], away = this.away; send.fill(0, 0, n); fl.fill(0, 0, n); fr.fill(0, 0, n); let any = false;
    for (let i = 0; i < FARS; i++) any = this.fars[i].process(n, p, FAR_AT + i * FAR_SIZE, F, inside, fl, fr, send) || any;
    const wet = now[K.room] * away, v0 = g0 * this.vol * MASTER, dv = (this.gate - g0) * this.vol * MASTER / n, { kd, dc } = this;
    if (wet > 0.004 || any) { const { x, y } = this; for (let i = 0; i < n; i++) { const q = send[i] * 0.16 * farL; x[i] = L[i] * wet + q; y[i] = R[i] * wet + q; } room.run(x, y, fl, fr, n, 0.5); }
    let a = dc[0], b = dc[1];
    for (let i = 0; i < n; i++) { const x = L[i] * away + fl[i] * farL, y = R[i] * away + fr[i] * farL, v = v0 + dv * i; a += (x - a) * kd; b += (y - b) * kd; L[i] = (x - a) * v; R[i] = (y - b) * v; }
    dc[0] = a; dc[1] = b;
    // Everything goes through one microphone that is a little too close: bangs come out dense instead of pushing the engine down.
    bend(L, n, 1 / TOP, 1 / TOP, 0, TOP, this.bent, 0); bend(R, n, 1 / TOP, 1 / TOP, 0, TOP, this.bent, 2); this.limiter.run(L, R, l, r, at, n); return true;
  }
  hush() { for (const o of [this.inL, this.inR, this.outL, this.outR, this.room, this.boom]) o.clear(); this.lp.fill(0); }

  mix(n, now, e) {
    const { fs, voice: v, lp, noise, L, R, x, y, mid, push, w0, w1, howl } = this, { ex0, ex1, intake, gears: vg, turbo: vt, mech: vm, clack: vc, hiss: vh } = v, inside = now[K.in], ex = now[K.ex] * e.trim, ink = now[K.ink] * e.trim, kx = pole(now[K.exHz], fs), ki = pole(now[K.inkHz], fs);
    const wide = Math.min(0.9, now[K.wide] * e.split), fit = 1 / Math.sqrt(1 + wide * wide), a = (0.5 + wide * 0.5) * fit, b = fit - a,      // two pipes far apart are not louder than two side by side
      dry = now[K.dry], wet = now[K.wet], gears = now[K.gears], turbo = now[K.turbo], mech = now[K.mech], clack = now[K.clack], hiss = now[K.hiss], s = this.speed;
    const roll = now[K.roll] * 0.55 * Math.pow(s, 1.4), wind = now[K.wind] * 2.7 * s * s, pl = Math.sqrt(1 - this.pan * 0.8), pr = Math.sqrt(1 + this.pan * 0.8);
    noise.fill(w0, n); noise.fill(w1, n); L.fill(0, 0, n); R.fill(0, 0, n); mid.fill(0, 0, n);
    for (let i = 0; i < n; i++) push[i] = (ex0[i] + ex1[i]) * 0.5; v.can.run(push, mid, n, 1 - 0.75 * inside);       // the thin sheet of the exhaust rings along
    let l0 = lp[0], l1 = lp[1], l2 = lp[2], l3 = lp[3], l4 = lp[4], l5 = lp[5], l6 = lp[6], l7 = lp[7], l8 = lp[8];
    for (let i = 0; i < n; i++) {
      l0 += (ex1[i] * a + ex0[i] * b + mid[i] - l0) * kx; l1 += (ex0[i] * a + ex1[i] * b + mid[i] - l1) * kx; l2 += (l0 - l2) * kx; l3 += (l1 - l3) * kx; l4 += (intake[i] - l4) * ki;
      // Tyres on the road and the air along the body.
      l5 += (w0[i] - l5) * 0.11; l6 += (l5 - l6) * 0.025; l7 += (w1[i] - l7) * 0.045; l8 += (l7 - l8) * 0.045; const road = l5 - l6, air = l8 * wind, m = l4 * ink + vg[i] * gears + vt[i] * turbo + vm[i] * mech + vc[i] * clack + vh[i] * hiss;
      push[i] = (l2 + l3) * 0.045 + vc[i] * 0.07; w0[i] = road; x[i] = l2 * ex + m + road * roll + air; y[i] = l3 * ex + m + road * roll * 0.8 + air * 0.8;
    }
    lp[0] = l0; lp[1] = l1; lp[2] = l2; lp[3] = l3; lp[4] = l4; lp[5] = l5; lp[6] = l6; lp[7] = l7; lp[8] = l8;
    if (now[K.boom] > 0.003) { mid.fill(0, 0, n); this.boom.run(push, mid, n, now[K.boom]); for (let i = 0; i < n; i++) { x[i] += mid[i]; y[i] += mid[i]; } }
    // Slicks howl rather than squeal: two rough tones that wander.
    const sq = now[K.squeal] * this.slip; if (sq > 0.002) {
      const w = (this.wob += (noise.next() - this.wob) * 0.25), f = (520 + 260 * s + 160 * this.slip) / fs, h = this.phase; howl.fill(0, 0, n);
      tone(howl, n, h, 0, f * (1 + w * 0.07), 0.16, 0.16); tone(howl, n, h, 1, f * 1.37 * (1 - w * 0.06), 0.11, 0.11); tone(howl, n, h, 2, f * 2 * (1 + w * 0.07), 0.05, 0.05); const was = this.sq, up = (sq * (1 + 0.5 * w) - was) / n; this.sq = was + up * n;
      for (let i = 0; i < n; i++) { const q = (howl[i] + 0.3 * w0[i]) * (was + up * i); x[i] += q; y[i] += q; }
    } else this.sq = 0;
    for (let i = 0; i < n; i++) { L[i] += x[i] * dry; R[i] += y[i] * dry; }
    if (inside > 0.003) { this.inL.run(x, L, n, wet * inside); this.inR.run(y, R, n, wet * inside); }
    if (inside < 0.997) { this.outL.run(x, L, n, wet * (1 - inside)); this.outR.run(y, R, n, wet * (1 - inside)); }
    if (this.pan !== 0) for (let i = 0; i < n; i++) { L[i] *= pl; R[i] *= pr; }
  }
}
