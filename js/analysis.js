// The page „Analyse“: the coloured track, beside it „Werte“ (telemap.js) or „Abstimmung“ (tuning.js). M and T lead here
// from everywhere, and back.
import { tr } from './i18n.js';
import { $ } from './state.js';
import { page, lastPage, onPage, go } from './router.js';
import { press, put } from './ui.js';
import { own } from './track-panel.js';
import * as telemap from './telemap.js';
import * as tuning from './tuning.js';

let tab = 'values', loop = 0;
function show(next) {
  tab = next; const values = tab === 'values';
  press($('tabValues'), values); press($('tabTune'), !values);
  for (const id of ['values', 'pastStrip']) $(id).hidden = !values; for (const id of ['tunePanel', 'tuneStrip']) $(id).hidden = values;
}
// The same key again leads back to where you came from.
function jump(to) { if (page() === 'analysis' && tab === to) return go(lastPage() === 'analysis' ? 'start' : lastPage()); show(to); go('analysis'); }
const look = () => { $('mapNone').hidden = !!own.track; $('mapPanel').hidden = !own.track; };

function draw() {
  if (page() !== 'analysis') return;
  loop = requestAnimationFrame(draw); look(); if (!own.track) return;
  telemap.draw(); if (tab === 'tune') { tuning.draw(); put($('tuneStart'), own.pilot ? tr('Automodus anhalten') : tr('Automodus starten')); $('tuneStart').classList.toggle('primary', !own.pilot); }
}
export function initAnalysis() {
  $('tabValues').onclick = () => show('values'); $('tabTune').onclick = () => show('tune');
  $('tuneStart').onclick = () => (own.pilot ? own.stop() : own.start());
  addEventListener('keydown', (e) => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('select, input, dialog')) return; if (e.code === 'KeyM') jump('values'); if (e.code === 'KeyT') jump('tune'); });
  onPage((now) => { cancelAnimationFrame(loop); if (now === 'analysis') loop = requestAnimationFrame(draw); });
  show('values');
}
