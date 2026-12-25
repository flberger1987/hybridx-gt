// The page „Start“: the way to the race in four steps: a car, the track, more cars and who drives them, who against whom. What
// is done is small and shows its state, the next step is big and has the main action.
import { tr } from './i18n.js';
import { $, session, demo } from './state.js';
import { carById, MODELS } from './garage.js';
import { settings, cfg } from './settings.js';
import { page, onPage, go } from './router.js';
import { el, icon, put, press } from './ui.js';
import { own, connectDemo } from './track-panel.js';
import { linked, bluetooth, everyCar, driverList } from './car-list.js';
import { asks } from './car-pick.js';
import { pictureOf, nameOf } from './gallery.js';
import { showCar } from './showcase.js';
import { pairPhone, LOCAL } from './pair.js';
import { startRace, raceChoices } from './race-panel.js';
import * as rivals from './rivals.js';
import { whenReady } from './drive-view.js';

// people: two or more of them against each other. mixed: people against the Automodus. auto: it drives all.
const MODES = {
  people: { name: tr('Mensch gegen Mensch'), text: tr('Jeder fährt ein Auto: du, Handys, Controller.') },
  mixed: { name: tr('Mensch gegen Automodus'), text: tr('Autos ohne Fahrer fährt der Automodus.') },
  auto: { name: tr('Automodus gegen Automodus'), text: tr('Alle fahren selbst, ihr schaut zu.') },
};
let ready = false, chosen = null;      // ready: the drivers are settled. chosen: the mode the driver picked, null = what fits

// Who drives which car in this mode: [{ u, who, takes }]. who: 'me' | the id of a phone or controller | 'auto' | null.
function plan(mode) {
  const cars = everyCar().filter((u) => u.linked()); if (mode === 'auto') return cars.map((u) => ({ u, who: 'auto' }));
  const list = cars.map((u) => ({ u, who: u.driver() })), used = (id) => list.some((q) => String(q.who) === String(id));
  // People without a car get one that has no driver yet: phones and controllers first, then the seat at this computer.
  const [seat, ...others] = [{ id: 'me' }, ...rivals.drivers()], free = [...others.filter((d) => !used(d.id)).map((d) => d.id), ...(mode === 'people' && !used(seat.id) ? ['me'] : [])];
  for (const q of list) if (q.who === 'auto' && free.length) q.who = free.shift();
  if (mode === 'mixed' && list.every((q) => q.who === 'auto') && list.length) list[0].who = 'me';
  return mode === 'people' ? list.map((q) => (q.who === 'auto' ? { ...q, who: null } : q)) : list;
}
const people = (mode) => plan(mode).filter((q) => q.who !== 'auto' && q.who !== null).length;
const possible = (mode) => { const n = everyCar().filter((u) => u.linked()).length; return n > 1 && (mode !== 'people' || people(mode) > 1); };
const best = () => (chosen && possible(chosen) ? chosen : possible('people') && plan('people').every((q) => q.who !== null) ? 'people' : 'mixed');

function begin() {
  const mode = best(), cars = everyCar().filter((u) => u.linked());
  if (cars.length > 1) for (const { u, who } of plan(mode)) { rivals.mark(u.key, who !== null); if (who !== null && who !== 'auto' && String(u.driver()) !== String(who)) u.setDriver(String(who)); else if (who === 'auto' && mode !== 'auto' && u.driver() === 'me') u.setDriver('auto'); }
  startRace({ allAuto: cars.length > 1 && mode === 'auto' });
}

const rows = new Map();
function row(u) {
  const photo = el('img', { alt: '', width: 84, height: 45 }), name = el('b'), who = el('select', { ariaLabel: tr('Fahrer') }), pair = el('button', { className: 'pair', title: tr('Handy koppeln') }, icon('phone'), el('span', { textContent: tr('Handy') })), li = el('div', { className: 'who' }, photo, name, who, pair);
  who.onchange = () => { u.setDriver(who.value); update(); }; pair.onclick = () => pairPhone(u.key, u.model()); li.onpointerdown = () => showCar(u.model()); li.style.setProperty('--c', u.colour);
  return { li, u, update() { const c = carById(u.model()), src = pictureOf(c.id); if (photo.getAttribute('src') !== src) photo.src = src; put(name, nameOf(c)); driverList(who, u); pair.hidden = !LOCAL || rivals.phones.list.some((p) => p.id === u.driver()); } };
}
function drawCars() {
  const all = everyCar().filter((u) => u.linked()); for (const [key, r] of rows) if (!all.some((u) => u.key === key)) { r.li.remove(); rows.delete(key); }
  for (const u of all) if (!rows.has(u.key)) { rows.set(u.key, row(u)); $('startCars').append(rows.get(u.key).li); } for (const r of rows.values()) r.update();
}
function drawModes() {
  const n = everyCar().filter((u) => u.linked()).length, mode = best(); $('modes').hidden = n < 2; $('startSolo').hidden = n > 1; put($('modeText'), '');
  for (const b of $('modes').children) { const m = b.dataset.mode; b.disabled = !possible(m); press(b, m === mode); }
  if (n < 2) return put($('modeText'), tr('Mit einem Auto fährst du gegen die Uhr. Für ein Rennen gegen andere verbinde im Schritt davor weitere Autos.'));
  const word = (who) => (who === null ? tr('fährt nicht mit') : who === 'me' ? tr('Du') : who === 'auto' ? tr('Automodus') : rivals.phoneName(who));
  put($('modeText'), plan(mode).map(({ u, who }) => `${nameOf(carById(u.model()))}: ${word(who)}`).join(' · ') + (possible('people') ? '' : `. ${tr('Für Mensch gegen Mensch kopple noch ein Handy oder einen Controller.')}`));
}

function update() {
  const car = session.state === 'connected', track = !!own.track; if (!car) ready = false;
  const now = !car ? 'car' : !track ? 'track' : !ready ? 'drivers' : 'race', done = { car, track, drivers: car && track && ready };
  for (const li of $('steps').children) { const s = li.dataset.step; li.className = s === now ? 'now' : done[s] ? 'done' : 'later'; if (s === now) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current'); }
  const c = carById(cfg.car), n = rivals.cars.length;
  put($('startCar'), !linked() ? '' : session.state === 'reconnecting' ? tr('Verbindung verloren, verbinde neu …') : asks() ? tr('Verbunden. Welches Modell ist es?') : `${MODELS[c.model].split(' ').slice(0, 2).join(' ')} ${c.name}${demo.on ? tr(' (Demo)') : ''}`);
  put($('startTrack'), track ? tr('{0} Teile, {1}{2}', own.track.codes.length, own.metres(), own.motion ? '' : tr(', noch nicht kalibriert')) : '');
  put($('startDrivers'), ready ? (n ? tr('{0} Autos', n + 1) : tr('Ein Auto')) : '');
  const busy = session.state === 'connecting' || session.state === 'reconnecting';
  $('startConnect').disabled = busy || !bluetooth.ok; put($('startConnect'), busy ? tr('Verbinde …') : tr('Auto verbinden')); $('demoCar').disabled = busy;
  put($('startWhy'), bluetooth.ok ? tr('Schalte das Auto ein und schließe die Carrera-App. Das Auto nimmt nur eine Verbindung an.') : bluetooth.reason);
  if (now === 'drivers') drawCars(); if (now === 'race') drawModes();
}

export function initStart() {
  $('startConnect').onclick = () => $('connect').click();
  $('demoCar').onclick = connectDemo;
  $('startScan').onclick = () => $('scanStart').click();
  $('startMore').onclick = () => $('connect').click();
  $('startNext').onclick = () => { ready = true; update(); }; $('startBack').onclick = () => { ready = false; update(); };
  $('modes').replaceChildren(...Object.entries(MODES).map(([m, { name, text }]) => { const b = el('button', { data: { mode: m } }, el('b', { textContent: name }), el('span', { textContent: text })); b.onclick = () => { chosen = m; update(); }; return b; }));
  raceChoices($('wizStart'), $('wizLaps')); $('startRace').onclick = begin;
  $('startDrive').onclick = () => go('drive');
  $('startAuto').onclick = () => { go('drive'); whenReady(own.start); };        // the picture first, see drive-view.js
  session.on('state', update); rivals.onChange(update); onPage((now) => { if (now === 'start') update(); }); settings.subscribe(() => { if (page() === 'start') update(); });
  setInterval(() => { if (page() === 'start') update(); }, 400);
  update();
}
