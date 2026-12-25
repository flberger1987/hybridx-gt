// Small building blocks for the sound. Pure. All memory is taken in the constructors, and everything works on whole blocks
// with its state in typed arrays: a single number handed over per sample would leave garbage in the audio thread.
export const BLOCK = 128;
export const buffer = () => new Float64Array(BLOCK);

// Sine by table: index 0..SN is one turn.
export const SN = 4096, SINE = new Float64Array(SN + 2);
for (let i = 0; i < SN + 2; i++) SINE[i] = Math.sin(2 * Math.PI * i / SN);
export const sin1 = (x) => SINE[((x - Math.floor(x)) * SN) | 0];
// Adds a tone to out: phase[i] runs on by step turns per sample, the level goes from a0 to a1.
export function tone(out, n, phase, i, step, a0, a1) {
  let p = phase[i]; const da = (a1 - a0) / n;
  for (let k = 0; k < n; k++) { p += step; if (p >= 1) p -= 1; const q = p * SN, j = q | 0; out[k] += (a0 + da * k) * (SINE[j] + (SINE[j + 1] - SINE[j]) * (q - j)); }
  phase[i] = p;
}

// A pressure push: quick up, slower down, 1 at x = 1, nothing beyond x = 9. A table of (x e^(1 - x))^1.7, PUSH[x * PK].
export const PN = 2048, PK = PN / 9, PUSH = new Float64Array(PN + 2);
for (let i = 0; i < PN; i++) { const x = i / PK; PUSH[i] = Math.pow(x * Math.exp(1 - x), 1.7) * (1 - i / PN); }
// The same push as a shock: under load the gas leaves faster than sound, and the front stands up like a wall within a tenth
// of the time (three or four samples at full revs, no quicker, or it would fold back at half the sampling rate). All tones
// above 1 kHz come from this edge.
export const SHOCK = new Float64Array(PN + 2), FRONT = 0.12;
for (let i = 0; i < PN; i++) { const x = i / PK, q = Math.min(1, x / FRONT); SHOCK[i] = q * q * (3 - 2 * q) * Math.exp(-0.95 * Math.max(0, x - FRONT)) * (1 - i / PN); }

// Bends a loud signal: x / sqrt(1 + x x), pushed off its middle by bias, so that even multiples come too. The mean of the
// curve between two samples (Parker, Esqueda) instead of its value keeps the new tones from folding back, for one root per
// sample. keep: two numbers per channel, the last x and its root. The drive goes from d0 to d1 within the block.
export function bend(x, n, d0, d1, bias, gain, keep, at) {
  let x0 = keep[at], s0 = keep[at + 1]; const mid = bias / Math.sqrt(1 + bias * bias), dd = (d1 - d0) / n;
  for (let i = 0; i < n; i++) { const x1 = x[i] * (d0 + dd * i) + bias, s1 = Math.sqrt(1 + x1 * x1); x[i] = ((x0 + x1) / (s0 + s1) - mid) * gain; x0 = x1; s0 = s1; }
  keep[at] = x0; keep[at + 1] = s0;
}

// White noise -1..1, the same row for the same seed.
export class Noise {
  constructor(seed = 1) { this.s = new Int32Array([(seed * 2654435761) | 0 || 1]); }
  next() { let s = this.s[0]; s ^= s << 13; s ^= s >>> 17; s ^= s << 5; this.s[0] = s; return s * 4.656612873077393e-10; }
  unit() { return this.next() * 0.5 + 0.5; }
  bell() { return (this.next() + this.next() + this.next()) * 0.58; }      // round about the middle, sigma 0.58
  fill(out, n) { let s = this.s[0]; for (let i = 0; i < n; i++) { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; out[i] = s * 4.656612873077393e-10; } this.s[0] = s; }
}

// How far something gets in dt seconds that needs tau seconds for most of its way.
export const follow = (dt, tau) => 1 - Math.exp(-dt / tau);
export const pole = (hz, fs) => 1 - Math.exp(-2 * Math.PI * Math.min(hz, fs * 0.45) / fs);

// Things that ring: list of [Hz, ms until 1/e, level].
export class Modes {
  constructor(list, fs) {
    const n = (this.n = list.length); this.a = new Float64Array(n); this.b = new Float64Array(n); this.g = new Float64Array(n); this.y1 = new Float64Array(n); this.y2 = new Float64Array(n);
    this.fs = fs; this.list = list; this.tune(1);
  }
  tune(k) { for (let i = 0; i < this.n; i++) { const m = this.list[i], w = 2 * Math.PI * Math.min(m[0] * k, this.fs * 0.45) / this.fs, r = Math.exp(-1000 / (m[1] * this.fs)); this.a[i] = 2 * r * Math.cos(w); this.b[i] = r * r; this.g[i] = m[2] * Math.sin(w); } }
  // Adds what they answer to x.
  run(x, out, n, level) { for (let m = 0; m < this.n; m++) { const a = this.a[m], b = this.b[m], g = this.g[m]; let y1 = this.y1[m], y2 = this.y2[m]; for (let i = 0; i < n; i++) { const y = g * x[i] + a * y1 - b * y2; y2 = y1; y1 = y; out[i] += y * level; } this.y1[m] = y1; this.y2[m] = y2; } }
  clear() { this.y1.fill(0); this.y2.fill(0); }
}

// Many weak echoes at random moments: how a place answers, without the ringing of a few regular ones. Late echoes come dull.
// ms: until 1/e. dull: corner of the late echoes in Hz.
export class Echoes {
  constructor({ count, length, ms, dull, start = 0.4, seed }, fs) {
    const rnd = new Noise(seed); this.line = new Float64Array(8192 + BLOCK); this.soft = new Float64Array(8192 + BLOCK); this.w = 0; this.k = pole(dull, fs); this.lp = new Float64Array(1);
    this.at = new Int32Array(count); this.level = new Float64Array(count); this.early = Math.round(count * 0.075) * 4; let sum = 0;
    for (let i = 0; i < count; i++) {
      const t = start + (length - start) * Math.pow((i + rnd.unit()) / count, 1.35); this.at[i] = Math.min(8000, Math.max(1, Math.round(t * fs / 1000)));
      this.level[i] = (rnd.next() < 0 ? -1 : 1) * Math.exp(-t / ms) * (0.7 + 0.3 * rnd.unit()); sum += this.level[i] ** 2;
    }
    for (let i = 0; i < count; i++) this.level[i] /= Math.sqrt(sum);       // as loud as what comes in
  }
  run(x, out, n, level) {
    const { at, level: own, early, line, soft, k, w } = this; let lp = this.lp[0];
    // The first block stands behind the end once more: so every echo is one straight run.
    for (let i = 0; i < n; i++) { const q = (w + i) & 8191; lp += (x[i] - lp) * k; line[q] = x[i]; soft[q] = lp; if (q < BLOCK) { line[q + 8192] = x[i]; soft[q + 8192] = lp; } } this.lp[0] = lp;
    // Four echoes per run (counts are multiples of four), half the time of one by one.
    for (let e = 0; e < at.length; e += 4) {
      const from = e < early ? line : soft, g0 = own[e] * level, g1 = own[e + 1] * level, g2 = own[e + 2] * level, g3 = own[e + 3] * level, d0 = (w - at[e]) & 8191, d1 = (w - at[e + 1]) & 8191, d2 = (w - at[e + 2]) & 8191, d3 = (w - at[e + 3]) & 8191;
      for (let i = 0; i < n; i++) out[i] += from[d0 + i] * g0 + from[d1 + i] * g1 + from[d2 + i] * g2 + from[d3 + i] * g3;
    }
    this.w = (w + n) & 8191;
  }
  clear() { this.line.fill(0); this.soft.fill(0); this.lp[0] = 0; }
}

// The open air around a race track: eight delays that feed each other (Householder). Adds to outL and outR.
export class Room {
  constructor(fs, seconds = 1.1, dull = 2600) {
    const ms = [31.3, 37.9, 43.1, 53.9, 61.7, 71.9, 83.3, 97.1]; this.line = new Float64Array(8 * 16384); this.d = Int32Array.from(ms, (m) => Math.min(16380, Math.round(m * fs / 1000)));
    this.g = Float64Array.from(ms, (m) => Math.pow(10, -3 * m / 1000 / seconds)); this.lp = new Float64Array(8); this.k = pole(dull, fs); this.w = 0;
  }
  run(l, r, outL, outR, n, level) {
    const { line, d, g, lp, k } = this; let { w } = this;
    for (let i = 0; i < n; i++) {
      w = (w + 1) & 16383; let sum = 0; for (let q = 0; q < 8; q++) { lp[q] += (line[q * 16384 + ((w - d[q]) & 16383)] * g[q] - lp[q]) * k; sum += lp[q]; }
      sum *= 0.25; for (let q = 0; q < 8; q++) line[q * 16384 + w] = lp[q] - sum + (q & 1 ? r[i] : l[i]);
      outL[i] += (lp[0] - lp[2] + lp[4] - lp[6]) * level; outR[i] += (lp[1] - lp[3] + lp[5] - lp[7]) * level;
    }
    this.w = w;
  }
  clear() { this.line.fill(0); this.lp.fill(0); }
}

// Keeps the peaks below the ceiling: looks 1.5 ms ahead, so it turns down before the peak comes. Behind it a soft bend, never
// above 0.98.
export class Limiter {
  constructor(fs, ceiling = 0.89) { this.n = Math.round(fs * 0.0015); this.l = new Float64Array(256); this.r = new Float64Array(256); this.w = 0; this.s = new Float64Array([1, 1, 0]); this.top = ceiling; this.fast = 1 - Math.exp(-4.5 / this.n); this.slow = 1 - Math.exp(-1 / (0.12 * fs)); this.least = 1; }
  // x, y in, l and r out from place at on.
  run(x, y, l, r, at, n) {
    const { s, top, fast, slow, n: ahead } = this, L = this.l, R = this.r; let gain = s[0], want = s[1], hold = s[2], { w, least } = this;
    for (let i = 0; i < n; i++) {
      w = (w + 1) & 255; const p = Math.max(Math.abs(x[i]), Math.abs(y[i])), need = p > top ? top / p : 1; L[w] = x[i]; R[w] = y[i];
      if (need <= want) { want = need; hold = ahead * 2; } else if (hold > 0) hold--; else want += (need - want) * slow;
      gain += (want - gain) * (want < gain ? fast : slow * 4); if (gain < least) least = gain;
      const q = (w - ahead) & 255; let a = L[q] * gain, b = R[q] * gain;
      if (a > 0.85) a = 0.85 + 0.13 * (1 - Math.exp((0.85 - a) / 0.13)); else if (a < -0.85) a = -0.85 - 0.13 * (1 - Math.exp((0.85 + a) / 0.13));
      if (b > 0.85) b = 0.85 + 0.13 * (1 - Math.exp((0.85 - b) / 0.13)); else if (b < -0.85) b = -0.85 - 0.13 * (1 - Math.exp((0.85 + b) / 0.13));
      l[at + i] = a; r[at + i] = b;
    }
    s[0] = gain; s[1] = want; s[2] = hold; this.w = w; this.least = least;
  }
}
