// The tab „Abstimmung“ on the page „Analyse“: live curves over the track and the values of the Automodus and the driving
// aids, to change while the car drives. The values are in pilot.js (TUNE) and aids.js, the search in tuner.js.
import { tr } from './i18n.js';
import { TUNE } from './pilot.js';
import { createLapData } from './lapdata.js';
import { createTuner } from './tuner.js';
import { isCurve } from './track.js';
import { tileName, MOST_BOOST } from '../protocol.js';
import { settings, cfg } from './settings.js';
import { $ } from './state.js';
import { paper, FONT, INK, MUTED, GRID } from './telemap.js';
import { el, de, seconds as sec, put, press } from './ui.js';

const pct = (v) => `${Math.round(v * 100)} %`;
const VALUES = [
  { key: 'grip', name: tr('Kurventempo'), min: 0.6, max: 1.6, step: 0.02, show: pct, tip: tr('Schneller durch Kurven. Zu viel: Das Auto rutscht nach außen.') },
  { key: 'pull', name: tr('Beschleunigung'), min: 0.5, max: 2.5, step: 0.05, show: pct, tip: tr('Kräftiger aus der Kurve. Zu viel: Die Räder drehen durch.') },
  { key: 'brake', name: tr('Bremsen'), min: 0.5, max: 2, step: 0.05, show: pct, tip: tr('Später und härter bremsen. Zu viel: Die Räder blockieren.') },
  { key: 'top', name: tr('Höchsttempo'), min: 0.4, max: 1.25, step: 0.01, show: pct, tip: tr('Grenze auf den Geraden, bezogen auf die Stufe.') },
  { key: 'lead', name: tr('Vorhalt'), min: 0, max: 0.35, step: 0.01, show: (v) => `${Math.round(v * 1000)} ms`, tip: tr('So früh handelt der Automodus. Ein Auto reagiert nach etwa 200 ms.') },
  { key: 'bite', name: tr('Bremsdruck'), min: 0.1, max: 0.55, step: 0.01, show: pct, tip: tr('Wie weit das Gas unter das Tempo der Räder fallen darf. Zu viel: Die Räder blockieren.') },
  { key: 'slide', name: tr('Rutschgrenze'), min: 0.05, max: 0.3, step: 0.01, show: (v) => `${v.toFixed(2).replace('.', ',')} g`, tip: tr('Ab diesem seitlichen Schub nimmt der Automodus Gas weg.') },
  { key: 'lane', name: tr('Ideallinie'), min: 0, max: 1.5, step: 0.05, show: pct, tip: tr('Wie weit er die Breite der Strecke nutzt. Wirkt auf Zügig und Limit, wenn die Lenkung gemessen ist.') },
];
const HAND = [
  { key: 'rise', name: tr('Gas-Anstieg'), min: 0.5, max: 3, step: 0.05, show: pct, tip: tr('Wie schnell dein Gas ankommt. Zu viel: durchdrehende Räder.') },
  { key: 'fall', name: tr('Ausrollen'), min: 0.5, max: 2.5, step: 0.05, show: pct, tip: tr('Wie schnell das Gas abfällt. Zu viel: blockierende Räder.') },
];
export const HAND_TUNE = { rise: 1, fall: 1 };
const KEYNAMES = Object.fromEntries(VALUES.map((v) => [v.key, v.name]));

let app = null, laps = null, track = null, tuner = null, slid = false, lapAt = null, painted = 0, push = 0, pose = null;
const inputs = {};
export const limits = { ...Object.fromEntries(VALUES.map((v) => [v.key, [v.min, v.max]])), boost: [1, MOST_BOOST] };      // boost: more than full throttle on the straights, only by command so far
export const words = (values) => Object.entries(values).map(([k, v]) => { const d = VALUES.find((q) => q.key === k); return d ? `${d.name} ${d.show(v)}` : k === 'learn' ? tr('Lernen {0}', v ? tr('an') : tr('aus')) : k; }).join(', ');
export const tune = () => ({ ...TUNE, ...cfg.tune });

export function setTrack(t) { track = t; laps = t ? createLapData(t.length) : null; lapAt = null; }

export function change(values, why = tr('von Hand')) {
  settings.set('tune', { ...tune(), ...values }); app.retune(tune()); show();
  app.live.event('tuning', { message: `${why}: ${words(values)}`, tune: tune() });
}
function show() {
  const t = tune(), h = { ...HAND_TUNE, ...cfg.handTune }, set = (v, x) => { const { input, output } = inputs[v.key]; input.value = x; put(output, v.show(x)); };
  for (const v of VALUES) set(v, t[v.key]); for (const v of HAND) set(v, h[v.key]);
  $('tuneLearn').setAttribute('aria-checked', String(t.learn)); put($('tuneLearn').lastElementChild, t.learn ? tr('An') : tr('Aus'));
  const on = !!tuner && !tuner.done; press($('tuneAuto'), on); put($('tuneAuto'), on ? tr('Beenden') : tr('Optimieren'));
}

// ---- What happens on the track ----
export function packet(p, pushG) { pose = p; push = pushG; laps?.add(p, pushG, 0); }
export function trouble() { slid = true; }
// The car came over start/finish. now: s. auto: what the pilot says about the lap, null = it did not count; undefined = driven by hand.
export function startLine(now, auto) {
  const time = auto === undefined ? (lapAt === null ? null : now - lapAt) : auto?.time ?? null; lapAt = now;
  laps?.lap(time);
  if (tuner && auto !== undefined) { const next = tuner.lap(time, slid); if (next) { const same = tuner.done; change(same ? { ...next, learn: true } : next, same ? tr('Optimierung fertig') : tr('Optimierung')); if (same) tuner = null; show(); } }
  slid = false;
}
// The autopilot ended because the car slid off: the search goes back.
export function crashed() { lapAt = null; if (tuner) { const next = tuner.lap(null, true); if (next) change(next, tr('nach Abflug')); } slid = false; }

// ---- Picture ----
// One value over the way round, in lines: [values, colour, width, dash]. The curves are shaded, the car is a thin line.
function plot(id, [low, high], marks, lines) {
  const p = paper(id); if (!p || !track || !laps) return; const { g, w, h } = p, left = 52, L = track.length, x = (s) => left + s / L * (w - left), y = (v) => h - 6 - (Math.max(low, Math.min(high, v)) - low) / (high - low) * (h - 14);
  track.codes.forEach((code, i) => { if (isCurve(code)) { g.fillStyle = '#ffffff0a'; g.fillRect(x(track.starts[i]), 0, x(track.lengths[i]) - left, h); } });
  g.font = `12px ${FONT}`; g.textAlign = 'right'; g.textBaseline = 'middle';
  for (const [m, text] of marks) { g.strokeStyle = GRID; g.lineWidth = 1; g.beginPath(); g.moveTo(left, y(m)); g.lineTo(w, y(m)); g.stroke(); g.fillStyle = MUTED; g.fillText(text, left - 8, y(m)); }
  g.lineJoin = 'round';
  for (const [values, colour, width, dash = []] of lines) { if (!values) continue; g.strokeStyle = colour; g.lineWidth = width; g.setLineDash(dash); g.beginPath(); let on = false; values.forEach((v, i) => { if (v === null) { on = false; return; } const px = x((i + 0.5) / values.length * L), py = y(v); on ? g.lineTo(px, py) : g.moveTo(px, py); on = true; }); g.stroke(); g.setLineDash([]); }
  if (pose?.known) { g.fillStyle = INK; g.fillRect(x(pose.s) - 0.5, 0, 1, h); }
}
const LINES = { now: '#f3f4f5', best: '#e5a83b', last: '#868d96', plan: '#5b9ee6' };
export function draw() {
  const t = performance.now(); if (t - painted < 90) return; painted = t;
  const plan = app.plan(), L = track?.length, abs = (v) => v?.map((q) => (q === null ? null : Math.abs(q)));
  if (laps) {
    const last = laps.last !== laps.best ? laps.last : null, limit = tune().slide;
    plot('tuneChart', [0, 175], [[50, de(0.5, 1)], [100, '1 m/s'], [150, de(1.5, 1)]], [[plan && Array.from({ length: 200 }, (_, i) => plan((i + 0.5) / 200 * L)), LINES.plan, 1.5, [5, 4]], [last?.v, LINES.last, 1.5], [laps.best?.v, LINES.best, 1.5], [laps.now.v, LINES.now, 2]]);
    plot('tuneSlide', [0, 0.4], [[0, '0'], [0.2, `${de(0.2, 1)} g`]], [[new Array(100).fill(limit), LINES.plan, 1.5, [5, 4]], [abs(laps.last?.push), LINES.last, 1.5], [abs(laps.now.push), LINES.now, 2]]);
  }
  put($('tuneNow'), tr('Tempo {0} m/s · Rutschen {1} g', de(pose ? Math.abs(pose.v) / 100 : 0), de(push)));
  put($('tuneLaps'), laps ? tr('Letzte {0} · Beste {1}', sec(laps.last?.time), sec(laps.best?.time)) : tr('Keine Strecke'));
  const lost = plan && laps ? laps.losses(track, plan).filter((l) => l.lost > 0.02).slice(0, 3) : [];
  put($('tuneLoss'), lost.length ? tr('Langsamer als geplant: {0}', lost.map((l) => tr('Teil {0} {1} {2}', l.piece + 1, tr(tileName(track.codes[l.piece])), sec(l.lost))).join(', ')) : '');
  const across = app.across(); put($('tuneAcross'), across ? tr('Gemessen: Volle Lenkung verschiebt dieses Auto um {0} cm.', de(across, 1)) : tr('Für dieses Auto noch nicht gemessen.'));
  put($('tuneSearch'), tuner ? `${tuner.trial ? tr('Probiert {0} {1}', KEYNAMES[tuner.trial.key], VALUES.find((v) => v.key === tuner.trial.key).show(tuner.trial.value)) : tuner.note}${tuner.time ? tr(', Stand {0}', sec(tuner.time)) : ''}` : tr('Probiert je einen Wert zwei Runden lang und behält ihn, wenn die Runde schneller und ohne Rutschen war.'));
}

// a: { retune(tune), plan() -> (s) => cm/s | null, forget(), brakeTest(), lineTest(), across() -> cm or null, live }
export function init(a) {
  app = a;
  const slider = (v, apply) => {
    const input = el('input', { type: 'range', min: v.min, max: v.max, step: v.step, id: `tune-${v.key}` }), output = el('output'), tip = el('small', { textContent: v.tip, id: `tune-${v.key}-tip` });
    input.setAttribute('aria-describedby', tip.id); inputs[v.key] = { input, output };
    input.oninput = () => put(output, v.show(+input.value)); input.onchange = () => apply(+input.value);
    return el('label', {}, el('span', { textContent: v.name }), output, input, tip);
  };
  $('tuneAutoValues').append(...VALUES.map((v) => slider(v, (x) => { tuner = null; change({ [v.key]: x }); })));
  $('tuneHandValues').append(...HAND.map((v) => slider(v, (x) => { settings.set('handTune', { ...HAND_TUNE, ...cfg.handTune, [v.key]: x }); show(); })));
  $('tuneLearn').onclick = () => change({ learn: !tune().learn });
  $('tuneBrake').onclick = () => app.brakeTest(); $('tuneLine').onclick = () => app.lineTest();
  const ask = (on) => { $('tuneSure').hidden = !on; $('tuneForget').hidden = on; (on ? $('tuneKeep') : $('tuneForget')).focus({ preventScroll: true }); };
  $('tuneForget').onclick = () => ask(true); $('tuneKeep').onclick = () => ask(false);
  $('tuneGone').onclick = () => { tuner = null; change({ ...TUNE }, tr('zurückgesetzt')); settings.set('handTune', { ...HAND_TUNE }); app.forget(); show(); ask(false); };
  $('tuneAuto').onclick = () => { if (tuner) { change({ ...tuner.best, learn: true }, tr('Optimierung beendet')); tuner = null; } else { tuner = createTuner({ ...tune(), learn: false }); change({ learn: false }, tr('Optimierung gestartet')); } show(); };
  show();
}
