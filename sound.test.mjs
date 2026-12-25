// Measures the sound offline: the same code as in the audio thread, no loudspeaker.
import assert from 'node:assert/strict';
import { ENGINES, MODELS } from './js/sound/engines.js';
import { createDrivetrain } from './js/sound/drivetrain.js';
import { createControl } from './js/sound/control.js';
import { hear } from './js/sound/space.js';
import { Synth } from './js/sound/synth.js';
import { PARAMS, P, F, FAR_AT, FAR_SIZE, VIEWS, DEFAULTS } from './js/sound/params.js';
import { buildTrack } from './js/track.js';
import { GEAR_TOP } from './sim.js';
import { EngineSound } from './engine-sound.js';
import { FS, dB, play as listen, lap, measure, alias, lufs, cpu } from './tools/sound.mjs';

const B = 128;
const rms = (x, a = 0, b = x.length) => { let s = 0; for (let i = a; i < b; i++) s += x[i] * x[i]; return Math.sqrt(s / (b - a)); };
const at = (t) => Math.round(t * FS / B) * B;
const lib = { ENGINES, MODELS, Synth, createControl }, play = (seconds, scene, opt) => listen(lib, seconds, scene, opt);      // scene(t) is what the page would say every 20 ms
const steady = (model, rpm, gas = 1, view = 'chase') => (t) => ({ model, view, speed: 0.6, gear: 4, rpm, gas: t < 0.8 ? 0.4 : gas, engine: true, active: true });
// Level of an engine order (per crank turn), measured against the angle of the crank.
function order(x, turn, o, from, to) { let re = 0, im = 0, w = 0; for (let i = from; i < to; i++) { const b = i >> 7, th = turn[b] + (turn[b + 1] - turn[b]) * (i & 127) / B, g = 0.5 - 0.5 * Math.cos(2 * Math.PI * (i - from) / (to - from)), p = 4 * Math.PI * o * th; re += x[i] * g * Math.cos(p); im += x[i] * g * Math.sin(p); w += g; } return dB(Math.SQRT2 * Math.hypot(re, im) / w); }

// ---- Gears ----
{
  const e = ENGINES.porsche, make = () => createDrivetrain({ tops: e.tops, idle: e.idle / e.limit });
  let d = make(), ups = [], r; for (let t = 0; t < 9; t += 0.02) { r = d.step(0.02, { speed: Math.min(1, t / 8), gas: 1 }); if (r.shift) ups.push(r.gear); assert.ok(r.rpm > 0 && r.rpm <= 1); }
  assert.deepEqual(ups, [2, 3, 4, 5, 6], 'through all gears, one after the other');
  assert.ok(r.rpm > 0.93 && r.rpm < 0.99, 'full speed is just below the limiter');
  const downs = []; for (let t = 0; t < 5; t += 0.02) { r = d.step(0.02, { speed: Math.max(0, 1 - t / 4), gas: 0, brake: 0.7 }); if (r.shift) downs.push(r.gear); }
  assert.deepEqual(downs, [5, 4, 3, 2, 1]); assert.equal(r.gear, 1); assert.ok(Math.abs(r.rpm - e.idle / e.limit) < 1e-6, 'it idles');
  // Steady speeds with a trembling thumb: no fluttering between two gears.
  for (let v = 0.1; v <= 1; v += 0.01) { d = make(); let n = 0; for (let i = 0; i < 400; i++) { const q = d.step(0.02, { speed: v + 0.012 * Math.sin(i * 1.7), gas: 0.4 + 0.1 * Math.sin(i * 0.9) }); if (i > 150 && q.shift) n++; } assert.ok(n <= 1, `flutter at ${v.toFixed(2)}: ${n}`); }
  // A model car changes its speed in tenths of a second.
  d = make(); let last = -9, min = 9, n = 0; for (let i = 0; i < 1500; i++) { const t = i * 0.02, v = t % 3 < 1.4 ? 0.5 : 1, q = d.step(0.02, { speed: v }); if (q.shift) { min = Math.min(min, t - last); last = t; n++; } } assert.ok(min >= 0.24 && n >= 30 && n <= 50, `${n} shifts, closest ${min}`);
  assert.equal(make().step(0.02, { speed: -0.3, gas: 0.5 }).gear, -1);
  d = make(); for (let i = 0; i < 100; i++) r = d.step(0.02, { speed: 0.5 }); assert.ok(r.gas > 0.1 && r.gas < 0.5, 'nobody on the gas, steady speed: part load'); for (let i = 0; i < 8; i++) r = d.step(0.02, { speed: 0.5 - 0.03 * i }); assert.ok(r.gas < 0.1, 'getting slower: off the gas');
}

// ---- The tones of each engine against the theory ----
const main = { porsche: 3, bmw: 3, mustang: 4, ferrari: 3 }, half = {};
for (const m of MODELS) {
  const e = ENGINES[m], gaps = e.fires.map((f) => f.deg); assert.ok(gaps.every((g, i) => g === i * 720 / e.order.length), 'even firing over all cylinders');
  for (const rpm of [0.5, 0.75, 0.95]) {
    const x = play(2.6, steady(m, rpm)), a = at(1.4), b = at(2.6), f = main[m], top = order(x.exhaust, x.turn, f, a, b), level = dB(rms(x.exhaust, a, b));
    assert.ok(Math.abs(x.rev.at(-1) / (rpm * e.limit) - 1) < 0.01, `${m} runs at ${x.rev.at(-1)}`);
    assert.ok(top > level - 17, `${m} at ${rpm}: firing order ${top.toFixed(0)} of ${level.toFixed(0)} dB`);
    for (const o of [0.25, 0.8, 1.7, 3.3]) assert.ok(order(x.exhaust, x.turn, o, a, b) < level - 32, `${m}: nothing at order ${o}`);
    if (rpm === 0.75) half[m] = dB(Math.hypot(...[0.5, 1.5, 2.5].map((o) => 10 ** (order(x.exhaust, x.turn, o, a, b) / 20)))) - level;
  }
}
assert.ok(half.mustang > half.porsche + 3 && half.porsche > half.ferrari + 2, `half orders: V8 most, 120 degree V6 least: ${JSON.stringify(half)}`);
// Two of the four cylinders of a V8 bank follow 90 degrees apart, that is where its rumble comes from.
assert.deepEqual(ENGINES.mustang.fires.filter((f) => f.bank === 0).map((f) => f.deg), [0, 180, 450, 630]);

// ---- Load ----
for (const m of MODELS) { const [idle, off, part, full] = [[0.1, 0], [0.7, 0], [0.7, 0.3], [0.7, 1]].map(([r, g]) => dB(rms(play(2.4, steady(m, r, g)).l, at(1.4)))); assert.ok(full > part + 4 && part > off, `${m} load ${[idle, off, part, full].map((v) => v.toFixed(0))}`); assert.ok(full - idle > 8 && full - idle < 26, `${m} idle ${idle.toFixed(0)} full ${full.toFixed(0)}`); }

// ---- No toy: dense overtones under load, dull without, one loudness for all, nothing folded back, cheap ----
{
  const n = 32768, loud = [], look = (m, rpm, gas) => { const x = play(1.8 + n / FS, steady(m, rpm, gas)); return measure(x, x.l.length - n, n, x.rev.at(-1)); };
  for (const m of MODELS) {
    const e = ENGINES[m], { pops } = e; let bright = 0, dull = 0;
    for (const rpm of [0.5, 0.75, 0.95]) {
      e.pops = 0; const on = look(m, rpm, 1), off = look(m, rpm, 0), at = `${m} at ${rpm}`; e.pops = pops; bright += on.mid.bright / 3; dull += off.mid.bright / 3;      // the tone of the overrun, without its bangs
      assert.ok(on.partials >= 45 && on.highest > 4000, `${at}: ${on.partials} tones up to ${on.highest.toFixed(0)} Hz`);
      assert.ok(on.mid.level > off.mid.level + 8, `${at}: load ${on.mid.level.toFixed(0)} dB, overrun ${off.mid.level.toFixed(0)} dB`);
      assert.ok(on.harsh < -7, `${at}: ${on.harsh.toFixed(1)} dB of it from 2.5 to 4 kHz, that hurts`);
    }
    assert.ok(bright > dull * 1.05, `${m}: load ${bright.toFixed(0)} Hz, overrun ${dull.toFixed(0)} Hz`);
    const fold = alias(lib, m, 0.98); assert.ok(fold < -28, `${m}: ${fold.toFixed(0)} dB between the tones`);
    const x = play(12, lap(m)); loud.push(lufs(x.l, x.r, FS)); assert.ok([x.l, x.r].every((c) => c.every((v) => Math.abs(v) < 0.892)), `${m} stays below -1 dBFS`); assert.ok(x.least > 0.85, `${m}: the limiter turns down to ${x.least.toFixed(2)}`);
  }
  assert.ok(Math.max(...loud) - Math.min(...loud) < 1.5, `as loud as each other: ${loud.map((v) => v.toFixed(1))}`);
  const ms = cpu(lib, 'mustang', 'cockpit', { seconds: 1, rounds: 4 }); assert.ok(ms < 100, `a second of sound takes ${ms.toFixed(0)} ms`);      // about 12 on a quiet computer
}

// ---- A shift, and no click or clipping on the way ----
{
  const x = play(3, (t) => ({ model: 'porsche', view: 'chase', speed: 0.6, gear: t < 2 ? 3 : 4, rpm: t < 2 ? 0.95 : 0.77, gas: 1, engine: true, active: true })), a = 2.0;
  const before = dB(rms(x.exhaust, at(a - 0.1), at(a))), cut = dB(rms(x.exhaust, at(a + 0.022), at(a + 0.044))), after = dB(rms(x.exhaust, at(a + 0.1), at(a + 0.2)));
  assert.ok(cut < before - 14, `the ignition is cut: ${before.toFixed(0)} ${cut.toFixed(0)}`); assert.ok(after > before - 5);
  assert.ok(x.rev[at(a + 0.09) / B] < 0.8 * 9250 && x.rev[at(a + 0.005) / B] > 0.93 * 9250, 'the revs drop within 90 ms');
  // Off the gas it revs up by itself when it shifts down.
  const y = play(3, (t) => ({ model: 'porsche', view: 'chase', speed: 0.6, gear: t < 2 ? 4 : 3, rpm: t < 2 ? 0.7 : 0.86, gas: t < 1.4 ? 1 : 0, engine: true, active: true })); assert.ok(rms(y.exhaust, at(2.03), at(2.08)) > 2 * rms(y.exhaust, at(1.9), at(1.99)), 'blip');
}
// Realistic mode takes the load away while it shifts: the voice must not take that for a lifted foot.
{ const c = createControl(), u = (gear, rpm, gas) => c.update({ model: 'bmw', gear, rpm, gas, speed: 0.5, active: true }); u(2, 0.9, 1); u(3, 0.63, 0); assert.equal(c.values[P.gas], 1); for (let i = 0; i < 12; i++) u(3, 0.63, 0); assert.equal(c.values[P.gas], 0); assert.ok(GEAR_TOP.length <= ENGINES.bmw.teeth.length); }

// ---- Silence, muting, odd values ----
{
  const s = new Synth(FS), c = createControl(), l = new Float32Array(B), r = new Float32Array(B); assert.equal(s.process(c.values, l, r, B), false); assert.equal(rms(l), 0);
  const u = { model: 'ferrari', view: 'cockpit', speed: 0.7, gas: 1, engine: true, active: true }; let t = 0; const run = (sec, v) => { const out = []; for (let i = 0; i < sec * FS / B; i++, t++) { if (t % 8 === 0) c.update(v, 0.02); s.process(c.values, l, r, B); out.push(...l); } return out; };
  run(2, u); const end = run(0.2, { ...u, active: false }), step = (x) => { let m = 0; for (let i = 2; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - 2 * x[i - 1] + x[i - 2])); return m; }, loud = step(run(1, u).slice(FS * 0.5));
  assert.ok(rms(end, FS * 0.09 | 0) < 1e-3, 'silent after 90 ms'); assert.ok(step(end) <= loud * 1.3, 'closes without a click');
  // The page is gone: no more updates.
  run(0.5, u); let q = 0; for (let i = 0; i < 3 * FS / B; i++) { s.process(c.values, l, r, B); if (i > 2.7 * FS / B) q = Math.max(q, rms(l)); } assert.equal(q, 0);
  // Every view and every car, and nonsense: never above the ceiling, never NaN.
  for (const view of VIEWS) for (const model of MODELS) { const x = run(0.25, { ...u, view, model, slip: 1, speed: NaN, gas: 7, others: [1, 2, 3, 4, 5, 6, 7].map((k) => ({ key: k, model, dist: k - 1, side: 9, speed: 1 })) }); assert.ok(x.every((v) => Math.abs(v) < 0.99), `${view} ${model}`); }
  for (const fs of [44100, 96000]) { const x = play(1.5, steady('mustang', 0.9), { fs }); assert.ok(rms(x.l, x.l.length / 2 | 0) > 0.03 && x.l.every((v) => Math.abs(v) < 0.99), `${fs}`); }
}
// Start and stop: the starter turns it over, it catches, idles, dies.
{ const x = play(5.5, (t) => ({ model: 'mustang', view: 'chase', speed: 0, gas: 0, engine: t < 3.5, active: true })), rev = (t) => x.rev[at(t) / B]; assert.ok(rev(0.4) > 150 && rev(0.4) < 350); assert.ok(rev(0.95) > 1800, 'it flares'); assert.ok(Math.abs(rev(3.2) - 1150) < 90, `idle ${rev(3.2)}`); assert.ok(rev(5.4) < 5); assert.ok(rms(x.l, at(5.2)) < 1e-3); }

// ---- What the page tells ----
{
  const c = createControl(), old = (rpm) => c.update({ rpm, load: 1, limiter: false, active: true }); old(0.9); const g = c.state.gear; old(0.91); assert.equal(c.state.gear, g); old(0.6); assert.equal(c.state.gear, g + 1, 'old form: a sudden drop is a shift');
  assert.equal(c.values[P.engine], 1); c.start(); old(0.6); assert.equal(c.values[P.engine], 2, 'start() lets the starter run again');
  // Another car comes nearer: higher. It keeps its slot when a second one appears in front of it.
  const near = (d, more = []) => c.update({ model: 'bmw', speed: 0.5, active: true, others: [{ key: 'a', model: 'ferrari', dist: d, side: -0.4, speed: 0.5 }, ...more] }); for (let i = 0; i < 20; i++) near(60 - i); const v = (k, i = 0) => c.values[FAR_AT + i * FAR_SIZE + F[k]];
  assert.ok(v('pitch') > 1.1 && v('pitch') < 1.4); assert.equal(v('model'), MODELS.indexOf('ferrari')); near(40, [{ key: 'b', model: 'bmw', dist: 5, speed: 0.4 }]); assert.equal(v('dist'), 40); assert.equal(v('dist', 1), 5); assert.equal(v('level', 1), 1); near(40); assert.equal(v('level', 1), 0);
  assert.equal(PARAMS.length, Object.keys(DEFAULTS).length);
}
{
  const track = buildTrack([1, 2, 4, 4, 4, 2, 2, 4, 4, 4]), h = hear({ track, me: { s: 10 }, view: 'cockpit', cars: [{ key: 'x', car: '1', s: 50, lateral: 8, out: 0.4, known: true }, { key: 'y', car: '1', s: 20, gone: true }], modelOf: () => 'bmw' });
  assert.equal(h.others.length, 1); assert.ok(Math.abs(h.others[0].dist - 20.4) < 0.5, '40 cm of track are 20 m'); assert.ok(h.others[0].side > 0 && h.others[0].side < 0.4); assert.equal(h.others[0].model, 'bmw'); assert.equal(h.own, null);
  assert.ok(hear({ track, me: { s: 10 }, view: 'tv', ear: { x: 30, y: 0, h: 0 } }).own.dist > 10); assert.deepEqual(hear({ track: null, me: null }).others, []);
}
// Without a browser the class stays quiet.
{ const s = new EngineSound(); s.update({ rpm: 0.5, load: 1, limiter: false, active: true }); assert.equal(s.way, 'off'); }

console.log('sound ok');
