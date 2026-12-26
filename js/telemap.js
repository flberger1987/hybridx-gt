// The telemetry map on the page „Analyse“: the track from above with the line the car drove, coloured by speed, gas and
// brake, side force or sliding, and the tab „Werte“ with live numbers. Data: trace.js, colours: heat.js.
import { tr } from './i18n.js';
import { WIDTH_CM, poseAt } from './track.js';
import { QUANTITIES, colourOf, css, rampCss } from './heat.js';
import { tileName } from '../protocol.js';
import { settings, cfg } from './settings.js';
import { $ } from './state.js';
import { el, de, seconds as sec, put, figures, press } from './ui.js';

export const FONT = 'system-ui, sans-serif', INK = '#f3f4f5', INK2 = '#b3b8bf', MUTED = '#868d96', GRID = '#2a2e33';
let app = null, painted = 0, chosen = 'me', mouse = null, fit = null, options = '';
// The tab „Runde“ shows one lap only (lap-view.js): lap from lapdata.js, at: the place under the pointer in cm.
export const focus = { lap: null, at: null };
const quantity = () => (QUANTITIES[cfg.heat] ? cfg.heat : 'v'), shown = () => (focus.lap ? 'pedal' : quantity());
// The car that is looked at.
export function seen() { const cars = app?.cars() ?? []; return cars.find((c) => c.key === chosen) ?? cars[0]; }

// The canvas at screen resolution, cleared, in CSS pixels. null while it is hidden.
export function paper(id) {
  const c = $(id), w = c.clientWidth, h = c.clientHeight, k = Math.min(2, devicePixelRatio); if (!w || !h) return null;
  if (c.width !== Math.round(w * k) || c.height !== Math.round(h * k)) { c.width = Math.round(w * k); c.height = Math.round(h * k); }
  const g = c.getContext('2d'); g.setTransform(k, 0, 0, k, 0, 0); g.clearRect(0, 0, w, h); return { g, w, h };
}
// Track cm -> canvas px. Turned by a quarter where the track then fills the space better.
function fitTo(track, w, h) {
  if (fit?.track === track && fit.w === w && fit.h === h) return fit;
  const xs = track.points.map((p) => p.x), ys = track.points.map((p) => p.y), m = WIDTH_CM * 1.1, x0 = Math.min(...xs) - m, x1 = Math.max(...xs) + m, y0 = Math.min(...ys) - m, y1 = Math.max(...ys) + m, W = x1 - x0, H = y1 - y0;
  const flat = Math.min(w / W, h / H), turned = Math.min(w / H, h / W), quarter = turned > flat * 1.05, k = quarter ? turned : flat, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const at = (p) => (quarter ? [w / 2 + (p.y - cy) * k, h / 2 + (p.x - cx) * k] : [w / 2 + (p.x - cx) * k, h / 2 - (p.y - cy) * k]);
  const road = new Path2D(); track.points.forEach((p, i) => { const [x, y] = at(p); i ? road.lineTo(x, y) : road.moveTo(x, y); }); if (track.closed) road.closePath();
  return (fit = { track, w, h, k, at, road });
}
// The value at a place: from this lap, else from the last one.
function valueAt(trace, i, key) { const f = focus.lap; if (f) return f[key][i] === null ? null : { v: f[key][i], off: smooth(f.off, i), fresh: true }; const { now, last } = trace.laps, v = now[key][i]; return v !== null ? { v, off: smooth(now.off, i), fresh: true } : last && last[key][i] !== null ? { v: last[key][i], off: smooth(last.off, i), fresh: false } : null; }
// The place jumps a little when the car reads a new piece; that must not look like a kink in the line.
function smooth(off, i) { let sum = 0, w = 0; for (let d = -4; d <= 4; d++) { const o = off[(i + d + off.length) % off.length], g = 5 - Math.abs(d); if (o !== null) { sum += o * g; w += g; } } return w ? sum / w : 0; }

// The driven line for the 3D view, or null while there is nothing to show.
export function line3d(trace) {
  if (!cfg.heat3d || !trace) return null;
  const key = quantity(); let any = false;
  const out = Array.from({ length: trace.laps.n }, (_, i) => { const q = valueAt(trace, i, key); if (q) any = true; return { offset: q?.off ?? 0, colour: q ? colourOf(key, q.v) : null }; });
  return any ? out : null;
}

function drawMap(car) {
  const p = paper('mapCanvas'); if (!p) return; const { g, w, h } = p, { track } = car.trace, F = fitTo(track, w, h), key = shown(), n = car.trace.laps.n, step = track.length / n;
  g.lineJoin = 'round'; g.lineCap = 'butt';
  g.strokeStyle = '#4a5058'; g.lineWidth = WIDTH_CM * F.k + 3; g.stroke(F.road); g.strokeStyle = '#1d2024'; g.lineWidth = WIDTH_CM * F.k; g.stroke(F.road);
  g.strokeStyle = '#ffffff1f'; g.lineWidth = 1; g.setLineDash([5, 6]); g.stroke(F.road); g.setLineDash([]);
  // Start/finish and the numbers of the pieces.
  { const a = F.at(poseAt(track, 0, -WIDTH_CM / 2)), b = F.at(poseAt(track, 0, WIDTH_CM / 2)); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
  // Which way it goes: arrows along the outside, about one a metre.
  g.strokeStyle = INK2; g.lineWidth = 2.5; g.lineCap = g.lineJoin = 'round';
  for (let k = 0, m = Math.max(4, Math.round(track.length / 105)); k < m; k++) { const s = (k + 0.3) * track.length / m, a = 4; g.beginPath(); for (const [i, [d, o]] of [[-a, -a], [0, 0], [-a, a]].entries()) { const [x, y] = F.at(poseAt(track, (s + d + track.length) % track.length, WIDTH_CM * -0.74 + o)); i ? g.lineTo(x, y) : g.moveTo(x, y); } g.stroke(); }
  g.fillStyle = MUTED; g.font = `500 12px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  const set = []; track.starts.forEach((s, i) => { const [x, y] = F.at(poseAt(track, s + track.lengths[i] / 2, WIDTH_CM * 0.95)); if (set.some((q) => Math.hypot(q[0] - x, q[1] - y) < 19)) return; set.push([x, y]); g.fillText(i + 1, x, y); });   // no number over another
  // The line. Older values (last lap) are thinner and fainter.
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const q = valueAt(car.trace, i, key), r = valueAt(car.trace, (i + 1) % n, key); if (!q) continue;
    const a = F.at(poseAt(track, (i + 0.5) * step, q.off ?? 0)), b = F.at(poseAt(track, (i + 1.5) * step, r && r.fresh === q.fresh ? r.off ?? 0 : q.off ?? 0));
    const c = colourOf(key, q.v);
    g.lineWidth = Math.max(2.5, (q.fresh ? 5 : 3) * F.k); g.strokeStyle = css(q.fresh ? c : c.map((v) => v * 0.6 + 0.06)); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke();
  }
  for (const o of app.cars()) {
    const pose = o.pose; if (!pose.known) continue; const mine = o.key === car.key, [x, y] = F.at(poseAt(track, pose.s, mine ? car.trace.offset : pose.lateral));
    g.fillStyle = o.colour; g.strokeStyle = '#0d0e10'; g.lineWidth = 3; g.beginPath(); g.arc(x, y, mine ? 9 : 7, 0, 7); g.stroke(); g.fill();
  }
  if (focus.at !== null) { const i = Math.min(n - 1, Math.floor(focus.at / step)), [x, y] = F.at(poseAt(track, focus.at, smooth(focus.lap.off, i))); g.strokeStyle = INK; g.lineWidth = 3; g.beginPath(); g.arc(x, y, 11, 0, 7); g.stroke(); }
  hover(car, F, step, n);
}
function hover(car, F, step, n) {
  const tip = $('mapTip'); if (!mouse) { tip.hidden = true; return; }
  const { track } = car.trace; let near = null, least = Math.max(18, WIDTH_CM * 0.7 * F.k);
  for (let i = 0; i < n; i++) { const [x, y] = F.at(poseAt(track, (i + 0.5) * step)), d = Math.hypot(x - mouse.x, y - mouse.y); if (d < least) { least = d; near = i; } }
  const q = near === null ? null : Object.fromEntries(Object.keys(QUANTITIES).map((k) => [k, valueAt(car.trace, near, k)?.v ?? null]));
  tip.hidden = !q || q.v === null; if (tip.hidden) return;
  const s = (near + 0.5) * step, piece = track.starts.findLastIndex((x) => x <= s);
  tip.replaceChildren(el('b', { textContent: tr('Teil {0}, {1}', piece + 1, tr(tileName(track.codes[piece]))) }), ...Object.entries(QUANTITIES).map(([k, d]) => el('span', { textContent: `${d.name}: ${q[k] === null ? '–' : d.show(q[k])}` })));
  const box = $('mapCanvas').parentElement; tip.style.left = `${Math.min(mouse.x + 14, box.clientWidth - tip.offsetWidth - 6)}px`; tip.style.top = `${Math.min(mouse.y + 14, box.clientHeight - tip.offsetHeight - 6)}px`;
}

// Force circle: up = gas, down = brake, to the side = the side force.
function drawForce({ trace, colour }) {
  const p = paper('forceCanvas'); if (!p) return; const { g, w, h } = p, R = Math.min(w, h) / 2 - 18, k = R / 0.3, x = (a) => w / 2 + a * k, y = (a) => h / 2 - a * k;
  g.strokeStyle = GRID; g.lineWidth = 1; for (const r of [0.1, 0.2, 0.3]) { g.beginPath(); g.arc(w / 2, h / 2, r * k, 0, 7); g.stroke(); }
  g.beginPath(); g.moveTo(w / 2 - R, h / 2); g.lineTo(w / 2 + R, h / 2); g.moveTo(w / 2, h / 2 - R); g.lineTo(w / 2, h / 2 + R); g.stroke();
  g.fillStyle = MUTED; g.font = `12px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(tr('Gas'), w / 2, 8); g.fillText(tr('Bremse'), w / 2, h - 8);
  g.textAlign = 'left'; g.fillText(tr('rechts'), w / 2 + R + 6, h / 2); g.textAlign = 'right'; g.fillText(tr('links'), w / 2 - R - 6, h / 2); g.textAlign = 'left'; g.fillText(`${de(0.3, 1)} g`, x(0.22), y(0.24));
  const last = trace.past.at(-1)?.t ?? 0, tail = trace.past.filter((q) => last - q.t < 1.5), hold = (a) => Math.max(-0.33, Math.min(0.33, a));
  tail.forEach((q, i) => { if (!i) return; g.globalAlpha = i / tail.length * 0.7; g.strokeStyle = INK2; g.lineWidth = 2; g.beginPath(); g.moveTo(x(hold(tail[i - 1].right)), y(hold(tail[i - 1].along))); g.lineTo(x(hold(q.right)), y(hold(q.along))); g.stroke(); }); g.globalAlpha = 1;
  g.fillStyle = colour; g.strokeStyle = '#0d0e10'; g.lineWidth = 3; g.beginPath(); g.arc(x(hold(trace.right)), y(hold(trace.along)), 7, 0, 7); g.stroke(); g.fill();
}
// The last seconds, one line per picture: speed, and the force along the road. A zero line where the value has two sides.
function drawPast(id, past, [low, high], marks, get, colour) {
  const p = paper(id); if (!p) return; const { g, w, h } = p, left = 52, end = past.at(-1)?.t ?? 0, x = (t) => w - (end - t) / 12 * (w - left), y = (v) => h - 8 - (Math.max(low, Math.min(high, v)) - low) / (high - low) * (h - 16);
  g.font = `12px ${FONT}`; g.textBaseline = 'middle'; g.textAlign = 'right';
  for (const [m, text] of marks) { g.strokeStyle = GRID; g.lineWidth = 1; g.beginPath(); g.moveTo(left, y(m)); g.lineTo(w, y(m)); g.stroke(); g.fillStyle = MUTED; g.fillText(text, left - 8, y(m)); }
  g.strokeStyle = colour; g.lineWidth = 2; g.lineJoin = 'round'; g.beginPath(); past.forEach((q, i) => { if (x(q.t) < left) return; i && x(past[i - 1].t) >= left ? g.lineTo(x(q.t), y(get(q))) : g.moveTo(x(q.t), y(get(q))); }); g.stroke();
}
function drawNumbers({ trace, pose, out }) {
  const { laps } = trace, show = (id, v) => put($(id), v);
  figures($('mapSpeed'), de(Math.abs(pose.v) / 100)); show('mapGas', `${Math.round(Math.abs(out) * 100)} %`); show('mapAlong', `${de(Math.abs(trace.along))} g ${trace.along < -0.02 ? tr('bremst') : trace.along > 0.02 ? tr('schiebt') : ''}`);
  show('mapSide', `${de(Math.abs(trace.right))} g ${trace.right > 0.02 ? tr('rechts') : trace.right < -0.02 ? tr('links') : ''}`); show('mapSlide', `${de(Math.abs(trace.push))} g`);
  show('mapLast', sec(laps.last?.time)); show('mapBest', sec(laps.best?.time));
}

export function draw() {
  const t = performance.now(); if (t - painted < 45) return; painted = t;
  const cars = app.cars(), list = cars.map((c) => `${c.key}|${c.name}`).join();
  if (list !== options) { options = list; if (!cars.some((c) => c.key === chosen)) chosen = 'me'; $('mapWho').replaceChildren(...cars.map((c) => { const o = new Option(c.name, c.key); o.selected = c.key === chosen; return o; })); $('mapWho').hidden = cars.length < 2; }
  const car = seen(); if (!car?.trace) return;
  scale(); drawMap(car); drawForce(car); drawNumbers(car); const { past } = car.trace;
  drawPast('pastSpeed', past, [0, 180], [[0, '0'], [100, '1 m/s']], (q) => Math.abs(q.v), '#5b9ee6'); drawPast('pastForce', past, [-0.25, 0.25], [[0.2, `${de(0.2, 1)} g`], [0, '0'], [-0.2, `−${de(0.2, 1)} g`]], (q) => q.along, '#e5a83b');
}

// The colours under the map.
let scaled = '';
function scale() {
  const key = shown(), q = QUANTITIES[key]; if (key === scaled) return; scaled = key; $('mapKeys').hidden = !!focus.lap;
  $('mapRamp').style.background = rampCss(key); put($('mapLow'), key === 'pedal' ? q.show(q.from) : `${q.ends[0]} ${q.show(q.from)}`); put($('mapHigh'), key === 'pedal' ? q.show(q.to) : `${q.show(q.to)} ${q.ends[1]}`);
}
function look() {
  const key = quantity(); scale();
  for (const b of $('mapKeys').children) press(b, b.dataset.key === key);
  $('map3d').setAttribute('aria-checked', String(cfg.heat3d)); put($('map3d').lastElementChild, cfg.heat3d ? tr('An') : tr('Aus'));
  app.changed();
}

// a: { cars() -> [{ key, name, colour, trace, pose, out }], mine first; changed(): draw the 3D line again }
export function init(a) {
  app = a;
  $('mapKeys').append(...Object.entries(QUANTITIES).map(([key, q]) => { const b = el('button', { textContent: q.name, data: { key } }); b.onclick = () => { settings.set('heat', key); look(); }; return b; }));
  $('mapWho').onchange = () => { chosen = $('mapWho').value; };
  $('map3d').onclick = () => { settings.set('heat3d', !cfg.heat3d); look(); };
  const c = $('mapCanvas'); c.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(); mouse = { x: e.clientX - r.left, y: e.clientY - r.top }; }); c.addEventListener('pointerleave', () => { mouse = null; });
  look();
}
