// The page „Start“: the way to the drive in three steps. What is done is small and shows its state, the next step is big
// and has the main action.
import { tr } from './i18n.js';
import { $, session, demo } from './state.js';
import { carById, MODELS } from './garage.js';
import { cfg } from './settings.js';
import { page, onPage, go } from './router.js';
import { put } from './ui.js';
import { own, connectDemo } from './track-panel.js';
import { linked, bluetooth } from './car-list.js';
import { asks } from './car-pick.js';
import * as rivals from './rivals.js';
import { whenReady } from './drive-view.js';

function update() {
  const car = session.state === 'connected', track = !!own.track, now = !car ? 'car' : !track ? 'track' : 'drive', done = { car, track, drive: false };
  for (const li of $('steps').children) { const s = li.dataset.step; li.className = s === now ? 'now' : done[s] ? 'done' : 'later'; if (s === now) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); }
  const c = carById(cfg.car), n = rivals.cars.length;
  put($('startCar'), !linked() ? '' : session.state === 'reconnecting' ? tr('Verbindung verloren, verbinde neu …') : asks() ? tr('Verbunden. Welches Modell ist es?') : `${MODELS[c.model].split(' ').slice(0, 2).join(' ')} ${c.name}${demo.on ? tr(' (Demo)') : ''}${n === 1 ? tr(' und ein weiteres') : n ? tr(' und {0} weitere', n) : ''}`);
  put($('startTrack'), track ? tr('{0} Teile, {1}{2}', own.track.codes.length, own.metres(), own.motion ? '' : tr(', noch nicht kalibriert')) : '');
  const busy = session.state === 'connecting' || session.state === 'reconnecting';
  $('startConnect').disabled = busy || !bluetooth.ok; put($('startConnect'), busy ? tr('Verbinde …') : tr('Auto verbinden')); $('demoCar').disabled = busy;
  put($('startWhy'), bluetooth.ok ? tr('Schalte das Auto ein und schließe die Carrera-App. Das Auto nimmt nur eine Verbindung an.') : bluetooth.reason);
  $('startAuto').hidden = !!own.pilot; put($('startDrive'), own.pilot ? tr('Zur Fahrt') : tr('Fahren'));
}

export function initStart() {
  $('startConnect').onclick = () => $('connect').click();
  $('demoCar').onclick = connectDemo;
  $('startScan').onclick = () => $('scanStart').click();
  $('startDrive').onclick = () => go('drive');
  $('startAuto').onclick = () => { go('drive'); whenReady(own.start); };        // the picture first, see drive-view.js
  session.on('state', update); rivals.onChange(update); onPage((now) => { if (now === 'start') update(); });
  setInterval(() => { if (page() === 'start') update(); }, 400);
  update();
}
