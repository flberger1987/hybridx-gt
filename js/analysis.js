// The page „Analyse“: the coloured track, beside it „Werte“ (telemap.js), „Runde“ (lap-view.js) or „Abstimmung“ (tuning.js).
// M, R and T lead here from everywhere, and back.
import { tr } from './i18n.js';
import { $ } from './state.js';
import { page, lastPage, onPage, go } from './router.js';
import { press, put } from './ui.js';
import { own } from './track-panel.js';
import * as telemap from './telemap.js';
import * as tuning from './tuning.js';
import * as lapView from './lap-view.js';

const TABS = [['values', 'tabValues', ['values', 'pastStrip']], ['lap', 'tabLap', ['lapPanel', 'lapStrip']], ['tune', 'tabTune', ['tunePanel', 'tuneStrip']]];
let tab = 'values', loop = 0;
function show(next) {
  tab = next;
  for (const [name, button, ids] of TABS) { press($(button), name === tab); for (const id of ids) $(id).hidden = name !== tab; }
  if (tab !== 'lap') lapView.leave();
}
// The same key again leads back to where you came from.
function jump(to) { if (page() === 'analysis' && tab === to) return go(lastPage() === 'analysis' ? 'start' : lastPage()); show(to); go('analysis'); }
const look = () => { $('mapNone').hidden = !!own.track; $('mapPanel').hidden = !own.track; };

function draw() {
  if (page() !== 'analysis') return;
  loop = requestAnimationFrame(draw); look(); if (!own.track) return;
  if (tab === 'lap') lapView.draw(); telemap.draw(); if (tab === 'tune') { tuning.draw(); put($('tuneStart'), own.pilot ? tr('Automodus anhalten') : tr('Automodus starten')); $('tuneStart').classList.toggle('primary', !own.pilot); }
}
export function initAnalysis() {
  $('tabValues').onclick = () => show('values'); $('tabLap').onclick = () => show('lap'); $('tabTune').onclick = () => show('tune'); lapView.init();
  $('tuneStart').onclick = () => (own.pilot ? own.stop() : own.start());
  addEventListener('keydown', (e) => { if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('select, input, dialog')) return; if (e.code === 'KeyM') jump('values'); if (e.code === 'KeyR') jump('lap'); if (e.code === 'KeyT') jump('tune'); });
  onPage((now) => { cancelAnimationFrame(loop); if (now === 'analysis') loop = requestAnimationFrame(draw); });
  show('values');
}
