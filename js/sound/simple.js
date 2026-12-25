// The way without AudioWorklet (old browsers, or a page without https): the browser's own oscillators. Each engine keeps its
// firing order, because one turn of the wave is one engine cycle with all its pushes, but there are no pipes and no gearbox.
import { ENGINES, MODELS } from './engines.js';
import { P } from './params.js';

const HARMONICS = 96;
// The strength of every half engine order: the pushes of one bank, each about 60 degrees long.
function wave(ctx, e, bank) {
  const re = new Float32Array(HARMONICS), im = new Float32Array(HARMONICS);
  for (let k = 1; k < HARMONICS; k++) { const fall = k / (1 + (k / (e.turbo ? 18 : 28)) ** 2) ** 0.95 / 12; for (const f of e.fires) { const w = f.bank === bank ? 1 : e.cross + 0.35, a = 2 * Math.PI * k * f.deg / 720; re[k] += Math.cos(a) * w * fall / e.fires.length; im[k] += Math.sin(a) * w * fall / e.fires.length; } }
  return ctx.createPeriodicWave(re, im);
}

export function createSimple(ctx, out) {
  const waves = MODELS.map((m) => [wave(ctx, ENGINES[m], 0), wave(ctx, ENGINES[m], 1)]), sum = ctx.createGain(), tone = ctx.createBiquadFilter(), merge = ctx.createChannelMerger(2), press = ctx.createDynamicsCompressor();
  sum.gain.value = 0; press.threshold.value = -8; press.knee.value = 6; press.ratio.value = 8; tone.type = 'lowpass'; tone.Q.value = 0.5; const voices = [0, 1].map((b) => { const o = ctx.createOscillator(); o.connect(merge, 0, b); o.start(); return o; });
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource(), band = ctx.createBiquadFilter(), hiss = ctx.createGain(); noise.buffer = buf; noise.loop = true; band.type = 'bandpass'; band.frequency.value = 1400; band.Q.value = 0.6; hiss.gain.value = 0.03; noise.connect(band).connect(hiss).connect(tone); noise.start();
  // Bent and with even multiples, more of it under load: that is the bite.
  const bite = ctx.createWaveShaper(), drive = ctx.createGain(), curve = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const x = (i / 512 - 1) * 6 + 0.5; curve[i] = (x / Math.sqrt(1 + x * x) - 0.447) * 0.45; } bite.curve = curve; bite.oversample = '2x';
  merge.connect(drive).connect(bite).connect(tone).connect(sum).connect(press).connect(out);
  let model = -1, gear = 1, cut = 0;
  return {
    set(v) {
      const t = ctx.currentTime, e = ENGINES[MODELS[v[P.model]]], open = v[P.open] && v[P.engine] > 0;
      if (v[P.model] !== model) { model = v[P.model]; voices.forEach((o, b) => o.setPeriodicWave(waves[model][b])); }
      if (v[P.gear] !== gear) { if (v[P.gear] > gear) cut = t + 0.06; gear = v[P.gear]; }
      const load = t < cut ? 0 : v[P.gas], stutter = v[P.limiter] && Math.floor(t * 16) % 2 ? 0.25 : 1, f = Math.max(e.idle, v[P.rpm] * e.limit) / 120, inside = v[P.view] < 0.5;
      for (const o of voices) o.frequency.setTargetAtTime(f, t, 0.02);
      drive.gain.setTargetAtTime(0.12 + 0.5 * load, t, 0.02);
      tone.frequency.setTargetAtTime((600 + 4200 * load + 2600 * v[P.rpm]) * (inside ? 0.55 : 1), t, 0.03);
      sum.gain.setTargetAtTime(open ? (1.1 + 4 * load - 2 * load * load + 0.3 * v[P.rpm]) * stutter * v[P.volume] : 0, t, open ? 0.012 : 0.01);
    },
  };
}
