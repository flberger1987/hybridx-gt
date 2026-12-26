// Run: node glide.test.mjs
import assert from 'node:assert/strict';
import { createGlide } from './js/glide.js';

const L = 500;
// A car with speed v(t), measured every 20 ms, drawn with hz. Returns the steps between the pictures and how far it is off.
function draw(hz, v, seconds = 4, more = () => ({})) {
  const g = createGlide(L), steps = []; let real = 480, seen = { s: 480, v: v(0), lateral: 0, known: true }, next = 0, last = null, off = 0;
  for (let i = 0; i < seconds * hz; i++) { const t = i / hz; real = (real + v(t) / hz) % L; if (t >= next) { seen = { s: real, v: v(t), lateral: 0, known: true, ...more(t) }; next += 0.02; } const p = g.step(seen, 1 / hz); if (last !== null) { let d = p.s - last; if (d < -L / 2) d += L; if (t > 1) { steps.push(d); let e = Math.abs(real - p.s); if (e > L / 2) e = L - e; off = Math.max(off, e); } } last = p.s; }
  return { steps, off, g };
}
for (const hz of [60, 120]) { const { steps, off } = draw(hz, () => 120), want = 120 / hz; assert.ok(steps.every((d) => Math.abs(d - want) < want * 0.12), `even steps at ${hz} Hz: ${Math.min(...steps).toFixed(2)} to ${Math.max(...steps).toFixed(2)}`); assert.ok(off < 4, `${off}`); }
{ const { steps, off } = draw(120, (t) => (t < 2 ? 120 : Math.max(0, 120 - (t - 2) * 180))); assert.ok(steps.every((d) => d > -0.05), 'braking to a stand: never backwards'); assert.ok(off < 6); assert.ok(Math.abs(steps.at(-1)) < 0.02, 'it stands'); }
{ const g = createGlide(L); g.step({ s: 10, v: 0, lateral: 0, known: true }, 0.01); assert.equal(g.step({ s: 200, v: 0, lateral: 2, known: true }, 0.01).s, 200, 'a new place: at once'); assert.equal(g.step({ s: 50, v: 0, lateral: 0, known: false }, 0.01).s, 50); }
{ const g = createGlide(L); let p = { lateral: 0 }, most = 0; g.step({ s: 0, v: 50, lateral: 0, known: true }, 0.01); for (let i = 0; i < 120; i++) { const q = g.step({ s: 0, v: 0, lateral: 3, known: true }, 1 / 120); most = Math.max(most, Math.abs(q.lateral - p.lateral)); p = q; } assert.ok(p.lateral > 2.9 && p.lateral <= 3.001 && most < 0.1, 'across: softly and without swinging over'); }
console.log('glide tests passed');
