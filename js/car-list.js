// The page „Autos“: every car in one list, the driver's own first, with its model, who drives it and what it does. One
// button connects: the first car is the own one, all others come along. The phones are here too.
import { tr } from './i18n.js';
import { CARS, MODELS, carById } from './garage.js';
import { cfg, settings } from './settings.js';
import { $, session, demo } from './state.js';
import { page, onPage, go } from './router.js';
import { message } from './messages.js';
import { el, icon, put, tone, drawQr } from './ui.js';
import { pairPhone, LOCAL } from './pair.js';
import { own } from './track-panel.js';
import { asks, choose, onPick } from './car-pick.js';
import { pickCar, pictureOf, nameOf } from './gallery.js';
import { showCar } from './showcase.js';
import { AID_HELP } from './help.js';
import { formatLap } from './laps.js';
import * as rivals from './rivals.js';

const LEVELS = { calm: tr('Ruhig'), fast: tr('Zügig'), limit: tr('Limit') }, AIDS = { sport: tr('Sport'), comfort: tr('Komfort'), kids: tr('Kinder'), off: tr('Aus') };
let app = null, picked = 'me', link = tr('nicht verbunden'), battery = null, low = false;
// Why there is no Bluetooth, for this page and „Start“.
export const bluetooth = { ok: true, reason: '' };

// ---- One shape for the own car and the others ----
const { mine } = rivals, driverOf = (id) => rivals.drivers().find((d) => String(d.id) === String(id))?.id ?? null;
export const linked = () => session.state === 'connected' || session.state === 'reconnecting';
function ownStatus() {
  if (session.state === 'connecting') return [tr('verbinde …'), 'info'];
  if (session.state === 'reconnecting') return [tr('verbinde neu …'), 'warn'];
  if (session.state !== 'connected') return ['', ''];
  const { off } = mine.info(), { pilot, job } = own;
  if (off) return [tr(off), 'warn'];
  if (job) return [job === 'scan' ? tr('scannt die Strecke') : tr('kalibriert'), 'info'];
  if (own.ending) return [tr('fährt vor Start/Ziel'), 'info'];
  if (pilot) return [pilot.laps ? tr('Runde {0}, beste {1}', pilot.laps + 1, formatLap(pilot.best * 1000)) : tr('Einführungsrunde'), 'info'];
  if (mine.phone !== null) return [tr('{0} fährt', rivals.phoneName(mine.phone)), 'info'];
  return own.moving ? [tr('du fährst'), 'info'] : [tr('steht bereit'), 'ok'];
}
const me = {
  key: 'me', own: true, colour: rivals.OWN, model: () => cfg.car, setModel: choose, asks, linked, status: ownStatus, battery: () => battery,
  driver: () => mine.phone ?? (own.armed || own.pilot || rivals.seated() ? 'auto' : 'me'), marked: () => mine.marked,
  setDriver(who) { if (who === 'me' || who === 'auto') { if (mine.phone !== null) rivals.assign(mine, null); if (who === 'me') rivals.sit(null); own.setDriver(who); } else rivals.assign(mine, driverOf(who)); },
  aids: () => cfg.aids, setAids: (v) => settings.set('aids', v), level: () => cfg.pilotLevel, setLevel: (v) => { settings.set('pilotLevel', v); if (own.pilot) own.start(); },
  running: () => !!own.pilot, ending: () => own.ending, start: () => own.start(), finish: () => own.finish(),
  drop() { app.haltMine(); session.disconnect(); }, dropText: () => (session.state === 'reconnecting' ? tr('Abbrechen') : tr('Trennen')),
};
const other = (c) => ({
  key: c.key, name: c.auto.session.name, colour: c.colour, model: () => c.car, setModel: (id) => rivals.setModel(c, id), asks: () => c.ask, linked: () => true, status: () => rivals.status(c), battery: () => c.battery,
  driver: () => c.phone ?? (c === rivals.seated() && !c.armed && !c.auto.driving ? 'me' : 'auto'), marked: () => c.marked,
  setDriver(who) { if (who !== 'me' && who !== 'auto') return rivals.assign(c, driverOf(who)); if (c.phone !== null) rivals.assign(c, null); c.armed = who === 'auto'; if (who === 'me') { rivals.sit(c); if (c.auto.driving && !c.auto.ending) rivals.finish(c); } },
  aids: () => c.auto.aids, setAids: (v) => rivals.setAids(c, v), level: () => c.auto.level, setLevel: (v) => rivals.setLevel(c, v),
  running: () => c.auto.driving, ending: () => c.auto.ending, start: () => rivals.start(c), finish: () => rivals.finish(c), drop: () => rivals.remove(c), dropText: () => tr('Trennen'),
});

// ---- The list ----
const options = (select, list, value) => {
  const key = JSON.stringify(list); if (select.dataset.list !== key) { select.dataset.list = key; select.replaceChildren(...list.map(([v, text]) => new Option(text, v))); }
  if (select.value !== String(value)) select.value = String(value);
};
const brand = (model) => MODELS[model].split(' ').slice(0, 2).join(' ');
// The gallery. For a car the app does not know yet it opens by itself, but not while cars drive.
async function choice(u) { pick(u.key); const id = await pickCar(u.model(), { device: u.asks() ? u.name ?? session.name : null }); if (id) u.setModel(id); sync(); show(); }
const asked = new Set();
function askFor(all) {
  for (const key of asked) if (!all.some((u) => u.key === key && u.linked())) asked.delete(key);
  const u = all.find((q) => q.asks() && q.linked() && !asked.has(q.key)); if (!u || page() !== 'cars' || app.moving() || $('gallery').open) return;
  asked.add(u.key); choice(u);
}
// The own car and all others in one shape, for the page „Start“ as well.
const shapes = new Map();
export function everyCar() { for (const key of [...shapes.keys()]) if (!rivals.cars.some((c) => c.key === key)) shapes.delete(key); for (const c of rivals.cars) if (!shapes.has(c.key)) shapes.set(c.key, other(c)); return [me, ...shapes.values()]; }
// Fills a list with everybody who can drive this car.
export const driverList = (select, u) => options(select, [['me', tr('Du')], ['auto', tr('Automodus')], ...rivals.drivers().map((p) => [p.id, p.name])], u.driver());
const cards = new Map();
function createCard(u) {
  const id = (name) => (u.own ? { id: name } : {});
  const photo = el('img', { alt: '', width: 96, height: 51, draggable: false }), title = el('span'), model = el('button', { ...id('car'), className: 'model quiet', title: tr('Modell wählen') }, photo, title), state = el('span', { className: 'state' });
  const status = el('span', u.own ? { id: 'status' } : { textContent: u.name }), batt = el('span', id('batt')), power = el('span', { className: 'power', title: tr('Akku') }, icon('battery'), batt);
  const right = el('button', { textContent: tr('Auto wählen') }), ask = el('p', { className: 'ask' }, el('span', {}, el('b', { textContent: tr('Welches Auto ist das?') }), tr(' Das Auto sagt es nicht. Die App merkt sich deine Wahl.')), right);
  const mark = el('input', { type: 'checkbox' }), marker = el('label', { className: 'mark', title: tr('Startet mit den anderen markierten im Automodus') }, mark);
  const who = el('select', { ...id('driver'), title: tr('Fahrer') }), aids = el('select', { ...id('aids'), title: tr('Fahrhilfe') }), level = el('select', { ...id('pilotLevel'), title: tr('Stufe') });
  const aidsBox = el('label', {}, el('span', { textContent: tr('Fahrhilfe') }), aids), levelBox = el('label', {}, el('span', { textContent: tr('Stufe') }), level);
  const pair = el('button', { className: 'pair', title: tr('Handy koppeln') }, icon('phone'), el('span', { textContent: tr('Handy koppeln') })), start = el('button', { className: 'run', data: { starts: '' } }), drop = el('button', { ...id('disconnect'), className: 'quiet drop' });
  const box = el('div', { className: `car${u.own ? '' : ' rival'}`, data: { key: u.key } },
    el('div', { className: 'head' }, marker, model, state), el('p', { className: 'meta' }, u.own ? el('b', { textContent: tr('Dein Auto') }) : null, status, power, el('span', { className: 'spacer' }), drop), ask,
    el('div', { className: 'set' }, el('label', {}, el('span', { textContent: tr('Fahrer') }), who), aidsBox, levelBox, pair, el('span', { className: 'spacer' }), start));
  box.style.setProperty('--c', u.colour);
  model.onclick = right.onclick = () => choice(u); mark.onchange = () => rivals.mark(u.key, mark.checked);
  who.onchange = () => { u.setDriver(who.value); sync(); }; aids.onchange = () => u.setAids(aids.value); level.onchange = () => u.setLevel(level.value);
  pair.onclick = () => pairPhone(u.key, u.model()); start.onclick = () => { u.running() ? u.finish() : u.start(); sync(); }; drop.onclick = () => u.drop();
  box.addEventListener('pointerdown', () => pick(u.key)); box.addEventListener('focusin', () => pick(u.key));
  return { u, box, update() {
    const auto = u.driver() === 'auto', on = u.linked(), [text, kind] = u.status(), charge = u.battery();
    const c = carById(u.model()); if (model.value !== c.id) { model.value = c.id; photo.src = pictureOf(c.id); put(title, `${brand(c.model)} ${nameOf(c)}`); }
    mark.checked = u.marked(); marker.hidden = !on || !rivals.cars.length; mark.setAttribute('aria-label', tr('{0} markieren', c.name));
    state.hidden = !text; put(state, text); tone(state, kind); box.classList.toggle('off', !on);
    power.hidden = !on || charge === null; put(batt, `${charge ?? '–'} %`); if (u.own) { put(status, link); status.classList.toggle('reconnecting', session.state === 'reconnecting'); }
    ask.hidden = !u.asks();
    driverList(who, u); pair.hidden = !LOCAL || !on || rivals.phones.list.some((p) => p.id === u.driver());
    options(aids, Object.entries(AIDS), u.aids()); options(level, Object.entries(LEVELS), u.level()); aidsBox.hidden = auto; levelBox.hidden = !auto;
    start.hidden = !on || !auto; put(start, !u.running() ? tr('Starten') : u.ending() ? tr('Sofort anhalten') : tr('Runde beenden')); drop.hidden = !on; put(drop, u.dropText());
  } };
}
// The own car always has its card, so its model and its driving aid can be set before it is connected.
export function sync() {
  const all = everyCar();
  for (const [key, c] of cards) if (!all.some((u) => u.key === key)) { c.box.remove(); cards.delete(key); if (picked === key) pick('me'); }
  for (const u of all) if (!cards.has(u.key)) { cards.set(u.key, createCard(u)); $('carList').append(cards.get(u.key).box); if (!u.own) pick(u.key); }
  update(); showPhones(); askFor(all);
}
function pick(key) { picked = key; show(); }
function show() {
  const u = cards.get(picked)?.u ?? me, c = carById(u.model());
  for (const [key, { box }] of cards) box.classList.toggle('picked', key === picked && cards.size > 1);
  put($('stageName'), nameOf(c)); put($('stageModel'), MODELS[c.model]); showCar(u.model());
}
function browse(step) { const u = cards.get(picked)?.u ?? me, i = CARS.findIndex((c) => c.id === carById(u.model()).id); u.setModel(CARS[(i + step + CARS.length) % CARS.length].id); sync(); show(); }

function update() {
  for (const c of cards.values()) c.update();
  // The one button, and what the start of the marked cars will do.
  const first = !linked(), busy = session.state === 'connecting', { n, run, ending } = rivals.race(), wait = n - run, home = run > 0 && !wait && ending < run;
  $('connect').classList.toggle('primary', first); $('connect').disabled = busy || (!bluetooth.ok && !demo.on); put($('connect').lastElementChild, busy ? tr('Verbinde …') : tr('Auto verbinden'));
  document.querySelector('.cars').classList.toggle('ready', !first && !!own.track); $('racing').disabled = !n;
  $('raceAll').disabled = !n || !own.track; $('raceAll').classList.toggle('primary', !first && n > 0 && !!own.track && !home);
  put($('raceAll'), home ? tr('Runde beenden') : n > 1 && (wait || n) > 1 ? tr('{0} Autos im Automodus starten', wait || n) : n > 1 ? tr('Ein Auto im Automodus starten') : tr('Im Automodus starten'));
  put($('raceText'), !bluetooth.ok && !demo.on ? bluetooth.reason : first && !rivals.cars.length ? tr('Das erste Auto ist deines. Jedes weitere kommt dazu.') : !own.track ? tr('Für weitere Autos und den Automodus braucht die App die Strecke.')
    : !n ? tr('Kein Auto markiert. Setze bei einem Auto den Haken, dann startet es hier.') : home ? tr('Sie fahren vor Start/Ziel und halten dort.') : ending ? tr('Die Autos fahren vor Start/Ziel und halten dort. Ein Klick lässt sie weiterfahren.')
    : n > 1 ? tr('Startet alle markierten Autos. Stelle sie mit Abstand auf die Strecke. Gas oder Bremse übernimmt ein Auto jederzeit.') : tr('Dein Auto fährt allein. Gas oder Bremse übernimmt jederzeit.'));
}
async function connect() {
  message('notice', null);
  if (session.state === 'idle') return session.connect();
  const { error, track, added } = await rivals.add();
  if (error) message('notice', { text: error, tone: 'warn', close: true, action: track ? { label: tr('Zur Strecke'), run: () => go('track') } : null });
  else if (added) message('result', { text: tr('{0} Autos verbunden.', rivals.cars.length + 1), tone: 'ok', ms: 4000 });
}
// To the drive first: the cars start when the picture is there, see drive-view.js.
function startAll() {
  const { n, run, ending } = rivals.race(); if (run && run === n && ending < run) { rivals.finishTogether(); return sync(); }
  go('drive'); app.startTogether();
}

// ---- Phones ----
const PHONE_TROUBLE = { server: tr('Der Server läuft nicht oder ist zu alt. Starte ihn mit „npm start“ neu und lade die Seite.'), port: tr('Der Anschluss für Handys ist belegt. Beende das andere Programm.'), wrong: tr('Zu oft ein falscher Code. Der Zugang ist zu, öffne ihn neu.'), lost: tr('Verbindung zum Server verloren.'), error: tr('Der Zugang ließ sich nicht öffnen.') };
function showPhones() {
  const { phones, drivenBy } = rivals, links = phones.links, open = phones.state === 'open', key = links[0] ?? '';
  $('phoneDoor').hidden = !key; put($('phoneOpen').lastElementChild, open ? tr('Zugang schließen') : tr('Handy verbinden')); $('phoneOpen').disabled = phones.state === 'opening';
  drawQr($('phoneQr'), key);
  put($('phoneLink'), key); put($('phoneMore'), links.length > 1 ? tr('Geht das nicht: {0}', links.slice(1).join(tr(' oder '))) : '');
  const named = phones.list.map((p) => `${p.name}: ${drivenBy(p.id)?.name ?? tr('wählt ein Auto')}`);
  put($('phoneText'), open ? (links.length ? named.join(' · ') || tr('Scanne den Code mit der Kamera des Handys. Handy und Rechner müssen im selben WLAN sein.') : tr('Dieser Rechner ist in keinem WLAN.')) : phones.state === 'opening' ? tr('Öffne den Zugang …') : PHONE_TROUBLE[phones.why] ?? tr('Ein Handy im selben WLAN fährt eines der Autos. Es wählt selbst, welches.'));
}

// a: { haltMine(), moving(), startTogether() }
export function initCarList(a) {
  app = a; $('aidHelp').textContent = tr('Fahrhilfe: {0}', AID_HELP);
  $('connect').onclick = connect; $('raceAll').onclick = startAll; $('stagePrev').onclick = () => browse(-1); $('stageNext').onclick = () => browse(1);
  $('phoneOpen').onclick = () => (rivals.phones.state === 'open' ? rivals.phones.close() : rivals.phones.open());
  if (!LOCAL) $('phones').hidden = true;         // needs the server on this computer
  session.on('state', ({ state, name, attempt }) => {
    link = state === 'connecting' ? (name ? tr('verbinde mit {0} …', name) : tr('wähle dein Auto im Fenster des Browsers')) : state === 'connected' ? name : state === 'reconnecting' ? tr('verbinde neu… (Versuch {0})', attempt) : tr('nicht verbunden');
    if (state !== 'connected') { battery = null; low = false; message('battery', null); } sync();
  });
  session.on('telemetry', (t) => { battery = t.batteryPct; if (t.batteryLow && !low) { low = true; message('battery', { text: tr('Der Akku ist fast leer. Lade dein Auto bald.'), tone: 'warn', close: true }); } });
  session.on('closed', () => { link = tr('getrennt'); sync(); });
  session.on('writeFailed', (m) => { link = tr('Sendefehler: {0}', m); });
  session.on('error', (m) => message('notice', { text: m, tone: 'warn', close: true }));
  session.available().then(({ ok, reason }) => { Object.assign(bluetooth, { ok, reason: reason ?? '' }); if (!ok) link = tr('Bluetooth nicht verfügbar'); if (ok && reason) message('notice', { text: reason, tone: 'warn', close: true }); sync(); });
  rivals.onChange(sync); onPick(() => { sync(); show(); }); onPage((now) => { if (now === 'cars') { sync(); show(); } });
  settings.subscribe(() => { if (page() === 'cars') update(); });
  setInterval(() => { if (page() === 'cars') update(); }, 250);
  sync(); show();
}
