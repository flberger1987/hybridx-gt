// Listens to the engines without ears: renders them offline with the code of the audio thread and measures.
//   node tools/sound.mjs [--dir js/sound] [--view chase] [--models porsche,bmw] [--wav folder] [--png folder] [--tag name] [--json] [--cpu]
// --dir: another copy of js/sound, to compare two versions. --wav: 12 s per engine: start, idle, blip, launch through the
// gears, lift-off. --png: spectrogram of the same scene. The unit tests borrow the measures.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const FS = 48000, B = 128, dB = (x) => 20 * Math.log10(Math.max(1e-9, x));
export async function load(dir) {
  const at = (f) => import(pathToFileURL(resolve(dir, f)).href), [engines, control, synth] = await Promise.all(['engines.js', 'control.js', 'synth.js'].map(at));
  return { ...engines, ...control, ...synth };
}

// scene(t) is what the page would say every 20 ms. still: no chance at all, every cycle is like the one before.
export function play({ Synth, createControl }, seconds, scene, { fs = FS, seed = 1, still = false } = {}) {
  const n = Math.ceil(seconds * fs / B) * B, s = new Synth(fs, seed), c = createControl(), l = new Float32Array(n), r = new Float32Array(n), a = new Float32Array(B), b = new Float32Array(B), exhaust = new Float32Array(n), turn = new Float64Array(n / B + 1), rev = new Float32Array(n / B); let next = 0, sum = 0;
  if (still) { s.voice.wheel = s.voice.metal = () => {}; }      // whistle and gears are no multiples of the engine
  if (still) for (const q of [s.noise, s.voice.noise, s.voice.dice]) { q.next = () => 0; q.unit = () => 0.5; q.bell = () => 0; q.fill = (out, k) => out.fill(0, 0, k); }
  for (let i = 0; i < n; i += B) { while (i / fs >= next) { c.update(scene(next, c), 0.02); next += 0.02; } const was = s.voice.theta; s.process(c.values, a, b, B); l.set(a, i); r.set(b, i); rev[i / B] = s.voice.rev;
    let d = s.voice.theta - was; if (d < -1e-9) d += 1; turn[i / B + 1] = sum += Math.max(0, d); for (let k = 0; k < B; k++) exhaust[i + k] = s.voice.ex0[k] * 0.62 + s.voice.ex1[k] * 0.38; }
  return { l, r, rev, fs, exhaust, turn, control: c, least: s.limiter.least };
}
export const steady = (model, rpm, gas = 1, view = 'chase') => (t) => ({ model, view, speed: 0.15 + 0.6 * rpm, gear: 4, rpm, gas: t < 0.5 ? 0.4 : gas, engine: true, active: true });

// The scene of the WAV files: idle, one stab at the gas, away through the gears, off the gas, down again.
export function lap(model, view = 'chase') {
  let v = 0, last = 0;
  return (t) => {
    const dt = t - last; last = t; let gas = 0, brake = 0;
    if (t > 1.7 && t < 1.95) gas = 0.8; else if (t > 3 && t < 8.6) gas = 1; else if (t > 9.8) brake = 0.6;
    v = Math.max(0, Math.min(1, v + dt * (t > 3 && t < 8.6 ? 0.42 * (1 - 0.72 * v) : t >= 8.6 ? (brake ? -0.42 : -0.1) : 0)));
    // The stab: nothing moves, so the revs come as in neutral.
    if (t < 3) return { model, view, speed: 0, gear: 1, rpm: t > 1.7 && t < 2.6 ? 0.2 + 0.5 * Math.min(1, (t - 1.7) / 0.22) * Math.exp(-Math.max(0, t - 1.95) / 0.22) : 0, gas, engine: true, active: true };
    return { model, view, speed: v, gas, brake, engine: true, active: true };
  };
}

// ---- Measures ----
export function fft(re, im) {
  const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const h = len >> 1, wr = new Float64Array(h), wi = new Float64Array(h); for (let k = 0; k < h; k++) { wr[k] = Math.cos(2 * Math.PI * k / len); wi[k] = -Math.sin(2 * Math.PI * k / len); } for (let i = 0; i < n; i += len) for (let k = 0; k < h; k++) { const a = i + k, b = a + h, x = re[b] * wr[k] - im[b] * wi[k], y = re[b] * wi[k] + im[b] * wr[k]; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
}
// Power per bin with a Blackman-Harris window: its side lobes lie 92 dB down, so what is found between the tones is really there.
export function power(x, from, n) {
  const re = new Float64Array(n), im = new Float64Array(n); let sum = 0;
  for (let i = 0; i < n; i++) { const p = 2 * Math.PI * i / n, w = 0.35875 - 0.48829 * Math.cos(p) + 0.14128 * Math.cos(2 * p) - 0.01168 * Math.cos(3 * p); re[i] = (x[from + i] ?? 0) * w; sum += w * w; }
  fft(re, im); const out = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) out[i] = 2 * (re[i] ** 2 + im[i] ** 2) / (sum * n); return out;
}
const band = (p, hz, a, b) => { let s = 0; for (let i = Math.max(1, Math.ceil(a / hz)); i < Math.min(p.length, b / hz); i++) s += p[i]; return s; };
const median = (a) => { const b = Float64Array.from(a).sort(); return b[b.length >> 1] ?? 0; };

// The tones at every half engine order: how many stand out, how strong what lies between them is.
export function partials(p, hz, f0, top = 16000) {
  const list = [], gap = []; let best = 0;
  for (let k = 1; k * f0 < top; k++) {
    const c = k * f0 / hz, w = Math.max(3, 0.12 * f0 / hz); let peak = 0; for (let i = Math.floor(c - w); i <= c + w; i++) peak = Math.max(peak, p[i] ?? 0);
    const between = []; for (let i = Math.ceil(c + 0.3 * f0 / hz); i <= c + 0.7 * f0 / hz; i++) between.push(p[i] ?? 0); const floor = median(between);
    if (k * f0 > 35) best = Math.max(best, peak); list.push({ k, f: k * f0, peak, floor }); if (k * f0 > 100 && k * f0 < 8000) gap.push(...between);
  }
  const good = list.filter((q) => q.f > 35 && q.peak > best * 1e-3 && q.peak > 4 * q.floor); let ln = 0, sum = 0; for (const g of gap) { ln += Math.log(g + 1e-20); sum += g; }
  return { list, best, count: good.length, above2k: good.filter((q) => q.f > 2000).length, highest: Math.max(0, ...good.map((q) => q.f)), flat: Math.exp(ln / gap.length) / (sum / gap.length) };
}
// Tone against noise from a to b: what lies on the half engine orders against what lies between them, in dB.
export function clear(p, hz, f0, a, b) { let on = 0, off = 0, n = 0, m = 0; for (let i = Math.ceil(a / hz); i < b / hz; i++) { const k = i * hz / f0, d = Math.abs(k - Math.round(k)); if (d < 0.15) { on += p[i]; n++; } else if (d > 0.25) { off += p[i]; m++; } } return 10 * Math.log10((on / n * m + 1e-20) / (off + 1e-20)); }
// Roughness: how much the loudness of the middle tones beats 30 to 150 times a second.
export function rough(x, from, n, fs) {
  let l1 = 0, l2 = 0, h1 = 0, e = 0; const k1 = 1 - Math.exp(-2 * Math.PI * 5000 / fs), k2 = 1 - Math.exp(-2 * Math.PI * 700 / fs), k3 = 1 - Math.exp(-2 * Math.PI * 400 / fs), env = new Float64Array(n); let mean = 0;
  for (let i = -4800; i < n; i++) { const s = x[from + i] ?? 0; l1 += (s - l1) * k1; l2 += (l1 - l2) * k1; h1 += (l2 - h1) * k2; e += (Math.abs(l2 - h1) - e) * k3; if (i >= 0) { env[i] = e; mean += e; } } mean /= n; for (let i = 0; i < n; i++) env[i] -= mean;
  return Math.sqrt(band(power(env, 0, n), fs / n, 30, 150)) / mean;
}
// Loudness as in ITU-R BS.1770, both channels, with its two gates.
export function lufs(l, r, fs, from = 0, to = l.length) {
  const biquad = (x, [b0, b1, b2, a1, a2]) => { let x1 = 0, x2 = 0, y1 = 0, y2 = 0; const y = new Float64Array(x.length); for (let i = 0; i < x.length; i++) { const v = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v; } return y; };
  const shelf = () => { const K = Math.tan(Math.PI * 1681.974450955533 / fs), Q = 0.7071752369554196, V = 10 ** (3.999843853973347 / 20), Vb = V ** 0.4996667741545416, a = 1 + K / Q + K * K; return [(V + Vb * K / Q + K * K) / a, 2 * (K * K - V) / a, (V - Vb * K / Q + K * K) / a, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]; };
  const high = () => { const K = Math.tan(Math.PI * 38.13547087602444 / fs), Q = 0.5003270373238773, a = 1 + K / Q + K * K; return [1, -2, 1, 2 * (K * K - 1) / a, (1 - K / Q + K * K) / a]; };
  const [a, b] = [l, r].map((x) => biquad(biquad(x.subarray(from, to), shelf()), high())), size = Math.round(0.4 * fs), hop = size >> 2, z = []; for (let i = 0; i + size <= a.length; i += hop) { let s = 0; for (let k = i; k < i + size; k++) s += a[k] * a[k] + b[k] * b[k]; z.push(s / size); }
  const L = (v) => -0.691 + 10 * Math.log10(Math.max(1e-12, v)), avg = (v) => v.reduce((s, q) => s + q, 0) / Math.max(1, v.length), loud = z.filter((v) => L(v) > -70), gate = L(avg(loud)) - 10; return L(avg(loud.filter((v) => L(v) > gate)));
}
// The tone between the bangs: middle level and middle brightness of pieces of 43 ms, so a bang here and there does not count.
export function between(x, from, n, fs) {
  const level = [], cent = []; for (let i = from; i + 2048 <= from + n; i += 2048) { const p = power(x, i, 2048), hz = fs / 2048; let s = 0, c = 0, e = 0; for (let k = 2; k * hz < 16000; k++) { s += p[k]; const q = Math.sqrt(p[k]); e += q; c += q * k * hz; } level.push(10 * Math.log10(s + 1e-12)); cent.push(c / (e + 1e-12)); } return { level: median(level), bright: median(cent) };
}
const OCT = [63, 125, 250, 500, 1000, 2000, 4000, 8000];
export function measure(x, from, n, rev) {
  const p = power(x.l, from, n), hz = x.fs / n, q = partials(p, hz, rev / 120); let sum = 0, c = 0, a = 0, ca = 0, peak = 0, sq = 0; for (let i = Math.ceil(40 / hz); i < Math.min(p.length, 16000 / hz); i++) { sum += p[i]; c += p[i] * i * hz; }
  let run = 0, roll = 0; for (let i = Math.ceil(40 / hz); !roll; i++) { run += p[i]; if (run > 0.85 * sum) roll = i * hz; } for (let i = from; i < from + n; i++) { peak = Math.max(peak, Math.abs(x.l[i])); sq += x.l[i] ** 2; }
  // Heard brightness: the centre of the third octaves in dB weighs all partials, not only the loudest one.
  for (let f = 100; f < 15000; f *= 2 ** (1 / 3)) { const s = Math.sqrt(band(p, hz, f / 1.122, f * 1.122)); a += s; ca += s * f; }
  return { partials: q.count, above2k: q.above2k, highest: q.highest, centroid: c / sum, bright: ca / a, roll, flat: q.flat, crest: dB(peak / Math.sqrt(sq / n)), rough: rough(x.l, from, n, x.fs), lufs: lufs(x.l, x.r, x.fs, from, from + n), rms: dB(Math.sqrt(sq / n)), clear: [clear(p, hz, rev / 120, 1000, 3000), clear(p, hz, rev / 120, 3000, 8000)], harsh: 10 * Math.log10(band(p, hz, 2500, 4000) / sum), mid: between(x.l, from, n, x.fs), oct: OCT.map((f) => 10 * Math.log10(band(p, hz, f / Math.SQRT2, f * Math.SQRT2) / sum)), least: x.least };
}
// What a chance-free engine puts between its tones cannot come from the engine: it is mirrored at half the sampling rate.
export function alias(lib, model, rpm, gas = 1, view = 'chase') {
  const n = 65536, x = play(lib, 1.2 + n / FS, steady(model, rpm, gas, view), { still: true }), from = x.l.length - n, p = power(x.l, from, n), hz = FS / n, f0 = x.rev.at(-1) / 120; let inTone = 0, off = 0;
  for (let i = Math.ceil(1000 / hz); i < 16000 / hz; i++) { const k = i * hz / f0, d = Math.abs(k - Math.round(k)) * f0; if (d < 5) inTone += p[i]; else if (d > 8) off += p[i]; } return 10 * Math.log10((off + 1e-20) / inTone);
}
// Processor time in ms for one second of sound: the best of a few rounds, so that other programs do not count.
export function cpu(lib, model, view = 'chase', { seconds = 2, rounds = 6, others = [] } = {}) {
  let best = 1e9; const l = new Float32Array(B), r = new Float32Array(B); for (let k = 0; k < rounds; k++) { const s = new lib.Synth(FS), c = lib.createControl(), t0 = process.cpuUsage().user; for (let i = 0; i < seconds * FS; i += B) { if (i % (8 * B) === 0) c.update({ ...steady(model, 0.7 + 0.25 * Math.sin(i / 9000), 1, view)(9), others }, 0.02); s.process(c.values, l, r, B); } best = Math.min(best, (process.cpuUsage().user - t0) / 1000 / seconds); } return best;
}

// ---- Files ----
export function wav(file, l, r, fs) {
  const b = Buffer.alloc(44 + l.length * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + l.length * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(fs, 24); b.writeUInt32LE(fs * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(l.length * 4, 40);
  for (let i = 0; i < l.length; i++) { b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, l[i])) * 32767), 44 + i * 4); b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, r[i])) * 32767), 46 + i * 4); } writeFileSync(file, b);
}
// Time to the right, 50 Hz to 16 kHz upwards in octaves, 70 dB from black to white, a line at 100, 1000 and 10000 Hz.
export function png(file, x, fs, w = 1100, h = 420) {
  const n = 4096, raw = Buffer.alloc((w * 3 + 1) * h), lo = 50, hi = 16000, cols = []; let max = 1e-12; for (let c = 0; c < w; c++) { const p = power(x, Math.max(0, Math.floor(c / w * x.length) - n / 2), n), col = new Float64Array(h); for (let y = 0; y < h; y++) { const f = lo * (hi / lo) ** (y / h), g = lo * (hi / lo) ** ((y + 1) / h), a = Math.floor(f * n / fs), b = Math.max(a + 1, Math.ceil(g * n / fs)); let s = 0; for (let i = a; i < b; i++) s = Math.max(s, p[i]); col[y] = s * f; max = Math.max(max, col[y]); } cols.push(col); }      // times f: a falling spectrum fills the picture evenly
  for (let y = 0; y < h; y++) for (let c = 0; c < w; c++) { const v = Math.max(0, 1 + 10 * Math.log10(cols[c][h - 1 - y] / max + 1e-12) / 70), at = y * (w * 3 + 1) + 1 + c * 3, line = [100, 1000, 10000].some((f) => Math.round(h - 1 - h * Math.log(f / lo) / Math.log(hi / lo)) === y); raw[at] = line ? 90 : 255 * Math.min(1, v * 1.6); raw[at + 1] = line ? 160 : 255 * Math.max(0, v * 1.7 - 0.7); raw[at + 2] = line ? 200 : 255 * Math.max(0, v < 0.4 ? v : v * 2.4 - 1.4 + 0.2); }
  const crc = (b) => { let c = -1; for (const q of b) { c ^= q; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return (c ^ -1) >>> 0; }, chunk = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i < 0 ? d : process.argv[i + 1]; }, has = (k) => process.argv.includes('--' + k), view = arg('view', 'chase'), tag = arg('tag', 'now'), lib = await load(arg('dir', new URL('../js/sound', import.meta.url).pathname)), n = 65536, f = (v, k = 0, w = 6) => (v ?? 0).toFixed(k).padStart(w), out = {};
  for (const m of arg('models', lib.MODELS.join()).split(',')) {
    if (has('cpu')) { console.log(m.padEnd(8), view, f(cpu(lib, m, view), 2), 'ms per second, with five other cars', f(cpu(lib, m, view, { others: [1, 2, 3, 4, 5].map((k) => ({ key: k, model: lib.MODELS[k % 4], dist: k * 9, side: 0, speed: 0.6 })) }), 2)); continue; }
    const rows = [['idle', 0, 0], ['30 full', 0.3, 1], ['60 full', 0.6, 1], ['100 full', 0.98, 1], ['30 off', 0.3, 0], ['60 off', 0.6, 0], ['100 off', 0.98, 0]]; out[m] = {};
    if (!has('json')) console.log(`\n${m} (${view})      part  >2k   high   cent  bright  roll  flat crest rough  LUFS  2.5-4k  between    clear |` + OCT.map((o) => String(o).padStart(5)).join('') + ' | limiter');
    for (const [name, rpm, gas] of rows) { const x = play(lib, 1.3 + n / FS, steady(m, rpm, gas, view)), q = (out[m][name] = measure(x, x.l.length - n, n, x.rev.at(-1))); if (!has('json')) console.log(name.padEnd(18), f(q.partials, 0, 4), f(q.above2k, 0, 4), f(q.highest), f(q.centroid), f(q.bright), f(q.roll), f(q.flat, 2, 5), f(q.crest, 1, 5), f(q.rough, 2, 5), f(q.lufs, 1, 5), f(q.harsh, 1), f(q.mid.level, 0, 5), f(q.mid.bright, 0, 5), f(q.clear[0], 0, 4), f(q.clear[1], 0, 4), ' |' + q.oct.map((o) => f(o, 0, 5)).join(''), '|', f(q.least, 2, 4)); }
    const al = [0.6, 0.98].map((r) => alias(lib, m, r, 1, view)), x = play(lib, 12, lap(m, view)), peak = Math.max(...[x.l, x.r].map((c) => c.reduce((s, v) => Math.max(s, Math.abs(v)), 0))); Object.assign(out[m], { alias: al, lufs: lufs(x.l, x.r, FS), peak: dB(peak) });
    if (!has('json')) console.log(`alias ${al.map((v) => v.toFixed(1)).join(' ')} dB, scene ${out[m].lufs.toFixed(1)} LUFS, peak ${dB(peak).toFixed(1)} dBFS, limiter ${x.least.toFixed(2)}`);
    for (const [k, make] of [['wav', (file) => wav(file + '.wav', x.l, x.r, FS)], ['png', (file) => png(file + '.png', x.l, FS)]]) if (has(k)) { mkdirSync(arg(k), { recursive: true }); make(`${arg(k)}/${m}-${tag}`); }
  }
  if (has('json')) console.log(JSON.stringify(out));
}
