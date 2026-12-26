// The tab „Runde“ on the page „Analyse“: one lap over the way round, like the telemetry of a race team. Speed, gas and brake,
// and the time against another lap, one above the other with the same axis. Data: lapdata.js and pedal.js.
import { tr } from './i18n.js';
import { isCurve } from './track.js';
import { tileName } from '../protocol.js';
import { $ } from './state.js';
import { paper, seen, focus, FONT, INK, MUTED, GRID } from './telemap.js';
import { el, de, seconds as sec, put, press } from './ui.js';

const PICK = '#f3f4f5', OTHER = '#e5a83b', GAS = '#4da3ff', BRAKE = '#ff4d5c', LEFT = 52, CHARTS = ['lapSpeed', 'lapPedals', 'lapGap'];
let picked = 'last', at = null, painted = 0, listed = '';

// The lap to show and the one to compare it with: the best one, or for the best one the last one.
function pair(laps) {
  const lap = { now: laps.now, last: laps.last, best: laps.best }[picked], other = picked === 'best' ? (laps.last !== laps.best ? laps.last : null) : laps.best !== lap ? laps.best : null;
  return { lap, other };
}
// One odd value between two others is noise of the speed sensor, not a foot.
const calm = (v) => v?.map((q, i) => { const a = v[i - 1] ?? null, b = v[i + 1] ?? null; return q === null || a === null || b === null ? q : Math.max(Math.min(a, b), Math.min(Math.max(a, b), q)); });
const soft = (v) => v?.map((q, i) => { const a = v[i - 1] ?? q, b = v[i + 1] ?? q; return q === null ? null : (a + 2 * q + b) / 4; });
const signed = (v, d = 2) => `${v < 0 ? '−' : '+'}${de(Math.abs(v), d)} s`;

// One chart. lines: [values, colour, width]. area: values filled from zero, up in GAS, down in BRAKE.
function chart(id, track, [low, high], marks, lines, { area = null, numbers = false } = {}) {
  const p = paper(id); if (!p) return; const { g, w, h } = p, foot = numbers ? 18 : 4, L = track.length, x = (s) => LEFT + s / L * (w - LEFT), y = (v) => h - foot - (Math.max(low, Math.min(high, v)) - low) / (high - low) * (h - foot - 6);
  track.codes.forEach((code, i) => { if (isCurve(code)) { g.fillStyle = '#ffffff0a'; g.fillRect(x(track.starts[i]), 0, x(track.lengths[i]) - LEFT, h - (numbers ? foot : 0)); } });
  g.font = `12px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (const [m, text] of marks) { g.strokeStyle = GRID; g.lineWidth = 1; g.beginPath(); g.moveTo(LEFT, y(m)); g.lineTo(w, y(m)); g.stroke(); g.fillStyle = MUTED; g.fillText(text, LEFT - 8, y(m)); }
  if (area) for (const [colour, side] of [[GAS, 1], [BRAKE, -1]]) { const n = area.length; g.fillStyle = colour; g.beginPath(); area.forEach((v, i) => { if (v === null || v * side <= 0) return; g.rect(x(i / n * L), Math.min(y(0), y(v)), x((i + 1) / n * L) - x(i / n * L) + 0.5, Math.abs(y(v) - y(0))); }); g.fill(); }
  g.lineJoin = 'round'; for (const [values, colour, width] of lines) { if (!values) continue; g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); let on = false; values.forEach((v, i) => { if (v === null) { on = false; return; } const px = x((i + 0.5) / values.length * L), py = y(v); on ? g.lineTo(px, py) : g.moveTo(px, py); on = true; }); g.stroke(); }
  if (numbers) { g.fillStyle = MUTED; g.textAlign = 'center'; let end = -99; track.starts.forEach((s, i) => { const px = x(s + track.lengths[i] / 2); if (px - end < 20) return; end = px; g.fillText(i + 1, px, h - 7); }); }
  if (at !== null) { g.fillStyle = INK; g.fillRect(x(at) - 0.5, 0, 1, h - (numbers ? foot : 0)); }
}

const share = (lap, test) => { const v = lap.pedal.filter((q) => q !== null); return v.length ? `${Math.round(100 * v.filter(test).length / v.length)} %` : '–'; };
export function draw() {
  const t = performance.now(); if (t - painted < 60) return; painted = t;
  const trace = seen()?.trace, track = trace?.track; if (!trace) return;
  const { laps } = trace, { lap, other } = pair(laps); focus.lap = lap ?? null; focus.at = lap ? at : null;
  for (const b of $('lapPick').children) press(b, b.dataset.lap === picked);
  $('lapNone').hidden = !!lap; $('lapFacts').hidden = !lap;
  const gap = lap && other ? laps.behind(lap, other) : null, far = Math.max(0.2, ...(gap ?? []).map((v) => Math.abs(v ?? 0)));
  chart('lapSpeed', track, [0, 185], [[50, de(0.5, 1)], [100, '1 m/s'], [150, de(1.5, 1)]], [[soft(other?.v), OTHER, 1.5], [soft(lap?.v), PICK, 2]]);
  chart('lapPedals', track, [-1, 1.15], [[1, '100 %'], [0, '0'], [-1, '100 %']], [[calm(other?.pedal), OTHER, 1.25]], { area: calm(lap?.pedal) });
  chart('lapGap', track, [-far, far], [[0, '0 s'], [far * 0.8, signed(far * 0.8, 1)]], [[gap, PICK, 2]], { numbers: true });
  if (!lap) return;
  put($('lapTime'), sec(lap.time)); put($('lapDiff'), lap.time && other?.time ? tr('{0} gegen {1}', signed(lap.time - other.time), picked === 'best' ? tr('letzte Runde') : tr('beste Runde')) : other ? '' : tr('Zum Vergleichen fehlt noch eine zweite Runde.'));
  put($('lapFull'), share(lap, (v) => v > 0.95)); put($('lapBrakes'), share(lap, (v) => v < 0)); put($('lapTop'), `${de(Math.max(...lap.v.map((v) => v ?? 0)) / 100)} m/s`);
  const i = at === null ? null : Math.floor(at / track.length * laps.n), piece = at === null ? null : track.starts.findLastIndex((s) => s <= at), v = i === null ? null : lap.v[i], q = i === null ? null : lap.pedal[i];
  put($('lapAt'), v === null ? tr('Fahr mit dem Zeiger über die Kurven.') : [tr('Teil {0}, {1}', piece + 1, tr(tileName(track.codes[piece]))), `${de(v / 100)} m/s`, q === null ? '' : q < 0 ? tr('Bremse {0} %', Math.round(-q * 100)) : tr('Gas {0} %', Math.round(q * 100)), gap && gap[i] !== null ? signed(gap[i]) : ''].filter(Boolean).join(' · '));
  // Where the lap loses time. Rebuilt only when it changes.
  const lost = lap && other && lap.time ? laps.against(track, lap, other).filter((l) => l.lost > 0.015).slice(0, 5) : [], key = lost.map((l) => `${l.piece}:${l.lost.toFixed(2)}`).join();
  if (key !== listed) { listed = key; $('lapLost').replaceChildren(...lost.map((l) => el('li', {}, el('span', { textContent: tr('Teil {0}, {1}', l.piece + 1, tr(tileName(track.codes[l.piece]))) }), el('b', { textContent: signed(l.lost) })))); }
  $('lapLostBox').hidden = !lost.length;
}
export const leave = () => { focus.lap = null; focus.at = at = null; };
export function init() {
  for (const b of $('lapPick').children) b.onclick = () => { picked = b.dataset.lap; painted = 0; };
  for (const id of CHARTS) { const c = $(id); c.addEventListener('pointermove', (e) => { const r = c.getBoundingClientRect(), L = seen()?.trace?.track.length; at = L ? Math.max(0, Math.min(L * 0.9999, (e.clientX - r.left - LEFT) / (r.width - LEFT) * L)) : null; painted = 0; }); c.addEventListener('pointerleave', () => { at = null; painted = 0; }); }
}
