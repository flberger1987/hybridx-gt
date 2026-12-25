// Lap times over the drive. The logic is in laps.js; this is the DOM, the clock and the flashes.
// Laps survive a reconnect. Only a tap on the strip (or a page reload) clears them.
import { tr } from './i18n.js';
import { createLaps, onTile, reset, lapTime, formatLap } from './laps.js';
import { $ } from './state.js';
import { put, figures } from './ui.js';
import { onTap } from './tap.js';
import { seated } from './rivals.js';
import { lapText } from './race-panel.js';

const laps = createLaps();

const time = (ms) => (ms === null ? '–' : formatLap(ms)), ms = (s) => (s === null ? null : s * 1000);
function render(now = performance.now()) {
  const c = seated()?.auto;                          // the car the driver sits in counts its own laps
  if (c) { put($('lapNo'), lapText() ?? tr('Runde {0}', c.lapNow === null && !c.laps ? '–' : c.laps + 1)); figures($('lapNow'), time(ms(c.lapNow))); figures($('lapLast'), time(ms(c.last))); figures($('lapBest'), time(ms(c.best))); return; }
  put($('lapNo'), lapText() ?? tr('Runde {0}', laps.lap || '–'));
  figures($('lapNow'), time(lapTime(laps, now)));
  figures($('lapLast'), time(laps.last));
  figures($('lapBest'), time(laps.best));
}

// How often this car came over start/finish.
export const lapCount = () => laps.lap;

// Restart the CSS animation: drop the class, force a reflow, add it again.
function flash(cls) {
  const el = $('laps');
  el.classList.remove('flash-reset', 'flash-best'); void el.offsetWidth; el.classList.add(cls);
}

// Called for every telemetry packet.
export function lapTile(tile) {
  const ev = onTile(laps, tile, performance.now());
  if (!ev || seated()) return;
  render();
  if (ev === 'best') flash('flash-best');
}

// Counts from here on, for the car the driver sits in.
export function restart() { if (seated()) seated().auto.resetLaps(); else reset(laps); render(); }

export function initLapPanel() {
  onTap($('laps'), () => { restart(); flash('flash-reset'); });
  setInterval(render, 100);   // the running lap time ticks between telemetry packets
  render();
}
