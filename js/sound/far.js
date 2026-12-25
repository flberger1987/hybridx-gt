// Another car, heard from some way off: only the pushes of its engine per bank, one pipe, the distance. Cheap, five of them
// must run at once. Pure.
import { buffer, PUSH, SHOCK, PK, PN, SINE, SN, Noise, pole, follow } from './dsp.js';
import { ENGINES, MODELS } from './engines.js';

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x), LM = 1023;
const NEAR = 7;                        // m: from here on it gets quieter

export class Far {
  constructor(fs, seed) { this.fs = fs; this.noise = new Noise(seed); this.white = buffer(); this.line = new Float64Array(2048); this.last = new Float64Array(8); this.amp = new Float64Array(8); this.lp = new Float64Array(6); this.w = 0; this.theta = seed * 0.37 % 1; this.rev = 0; this.vol = 0; this.gl = this.gr = 0; this.cut = 1; this.model = -1; this.gear = 1; this.t = 9; this.up = false; this.load = 0; this.wn = 0; this.bang = 0; this.whine = 0; }
  // c: Float32Array with the values of params.js from o on (F: their places). inside: 0..1, the listener sits in a car. Adds to L and R. Returns false when nothing is to be heard.
  process(n, c, o, F, inside, L, R, send) {
    const { fs, noise, line, last, amp, lp } = this, want = clamp(c[o + F.level]);
    if (want === 0 && this.vol < 1e-4) { this.vol = 0; return false; }
    const m = clamp(Math.round(c[o + F.model]), 0, MODELS.length - 1), e = ENGINES[MODELS[m]], dt = n / fs;
    if (m !== this.model) { this.model = m; this.rev = e.idle; line.fill(0); }
    const gear = c[o + F.gear], gas = clamp(c[o + F.gas]), dist = Math.max(1.5, c[o + F.dist]), side = clamp(c[o + F.side], -1, 1); this.t += dt;
    if (gear !== this.gear) { this.up = gear > this.gear; this.gear = gear; this.t = 0; }
    const cut = this.up && this.t < 0.06, to = Math.max(e.idle, clamp(c[o + F.rpm]) * e.limit); this.rev += (to - this.rev) * follow(dt, 0.03); this.load += ((cut ? 0 : gas) - this.load) * follow(dt, 0.012);
    if (this.up && this.t >= 0.045 && this.t - dt < 0.045 && gas > 0.4) this.bang = e.bang * 0.9;
    const reach = NEAR / (NEAR + dist), half = Math.sqrt(0.5) * reach * 4, r = this.rev / e.limit, l0 = this.gl, r0 = this.gr, v0 = this.vol;
    this.gl = half * Math.sqrt(1 - side * 0.85); this.gr = half * Math.sqrt(1 + side * 0.85); this.vol += (want - this.vol) * follow(dt, want > this.vol ? 0.08 : 0.03);
    // Air and other cars swallow the high tones first.
    const k1 = pole((e.turbo ? 2200 + e.turbo.cut * 0.9 : 7000) / (1 + dist / 45) * (1 - 0.72 * inside), fs), k2 = pole(9000 / (1 + dist / 60), fs), kl = pole(16000 * (side > 0 ? 1 - 0.75 * side : 1), fs), kr = pole(16000 * (side < 0 ? 1 + 0.75 * side : 1), fs);
    const step = this.rev * clamp(c[o + F.pitch], 0.7, 1.4) / (120 * fs), inv = e.sharp / (26 + 14 * r), len = Math.min(1000, 2 * (e.second + e.main) / 600 * fs | 0), cyl = e.fires.length, level = Math.pow(r, -0.35) * 1.15, mesh = this.rev / 60 * e.teeth[Math.min(5, Math.max(1, gear) - 1)] / fs, sing = 0.05 * e.whine * r, hard = e.edge * this.load * (0.5 + 0.5 * r), drive = 1.2 + 1.8 * this.load;
    const { white: nw } = this; noise.fill(nw, n); let { theta, w, wn, bang, whine } = this;
    for (let i = 0; i < n; i++) {
      theta += step; if (theta >= 1) theta -= 1; wn += (nw[i] - wn) * 0.55; let a = 0, b = 0;
      for (let k = 0; k < cyl; k++) {
        const f = e.fires[k]; let ph = theta - f.deg / 720; if (ph < 0) ph += 1;
        if (ph < last[k]) { const off = gas < 0.04 && r > 0.4; amp[k] = cut ? 0.03 : off ? (noise.unit() < 0.3 * e.pops ? 0.45 * noise.unit() : 0.05) : (0.12 + 0.88 * this.load) * (1 + 0.05 * noise.next()); } last[k] = ph;
        const q = ph * 720 * inv * PK; if (q < PN) { const j = q | 0, x = amp[k] * (PUSH[j] + (SHOCK[j] - PUSH[j]) * hard); if (f.bank) b += x; else a += x; }
      }
      w = (w + 1) & LM; bang *= 0.9945; const x = (a + b * (0.72 + 0.56 * e.cross)) * level * (1 + 0.16 * wn) + bang * wn * 2;
      lp[0] += (line[(w - len) & LM] - lp[0]) * 0.3; const y = (line[w] = x - 0.55 * lp[0]);
      lp[1] += (y - lp[1]) * 0.2; whine += mesh; if (whine >= 1) whine -= 1; const h = (y - lp[1]) * drive + 0.3, z = (h / Math.sqrt(1 + h * h) - 0.287) * 0.5 + sing * SINE[(whine * SN) | 0]; lp[2] += (z - lp[2]) * k1; lp[3] += (lp[2] - lp[3]) * k2;
      const g = i / n, v = v0 + (this.vol - v0) * g, s = lp[3] * v; lp[4] += (s * (l0 + (this.gl - l0) * g) - lp[4]) * kl; lp[5] += (s * (r0 + (this.gr - r0) * g) - lp[5]) * kr;
      L[i] += lp[4]; R[i] += lp[5]; send[i] += s * reach;
    }
    this.theta = theta; this.w = w; this.wn = wn; this.bang = bang; this.whine = whine; return true;
  }
}
