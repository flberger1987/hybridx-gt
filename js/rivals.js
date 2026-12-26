// The other cars and the phones: connects them, lets them drive by themselves, gives them to a phone or to the driver at
// this computer. Which cars start together (marked), and in which one the driver sits. The driving is in autocar.js,
// keeping apart in traffic.js, the link to the phones in phones.js, the list in car-list.js.
import { tr } from './i18n.js';
import { createAutoCar } from './autocar.js';
import { standings } from './traffic.js';
import { CARS, carById, identify } from './garage.js';
import { formatLap } from './laps.js';
import { settings, cfg, learned, withLearned, acrossOf, levelKey } from './settings.js';
import { demo, ble, drive } from './state.js';
import { createDemoCar } from './demo-car.js';
import { createPhones } from './phones.js';
import { message } from './messages.js';

const MAX = 5;                         // more links than that are not reliable in a browser
export const OWN = '#f3f4f5';          // the driver's own car, on every map and list
const COLOURS = ['#2b9be0', '#ffc21a', '#35d07a', '#c57bff', '#ff8a3c'];
const TELL_MS = 200;                   // how often a phone hears about its car
const OFF = { lifted: 'hochgehoben', code: 'neben der Strecke', silence: 'neben der Strecke', stale: 'hängt fest', empty: 'Akku leer' };      // sent to the phones, translated there
// After the name of the car.
const LEFT = { lifted: tr('liegt nicht auf den Rädern. Stelle es auf die Strecke, dann geht es weiter.'), stale: tr('kommt nicht weiter. Stelle es auf die Strecke, dann geht es weiter.'), empty: tr('hat keinen Strom mehr. Lade es, dann geht es weiter.') }; LEFT.code = LEFT.silence = tr('ist neben der Strecke. Stelle es auf die Strecke, dann geht es weiter.');
export const cars = [];                // { key, auto, car (id), colour, note, phone (id or null), battery, ask, marked, armed }
let track = null, app = null, lastTold = 0, base = 0;       // base: my laps when the race began
const subs = []; const changed = () => { for (const fn of subs) fn(); };
// Cars, phones or who drives what changed.
export const onChange = (fn) => { subs.push(fn); };

const linked = (c) => c.auto.session.state === 'connected';
export const places = () => cars.map((c) => c.auto.place);
export const shown = () => cars.filter(linked).map((c) => { const p = c.auto.pose(); return { key: c.key, car: c.car, colour: c.colour, s: p.s, lateral: p.lateral, v: p.v, known: p.known, steer: c.auto.steer, out: c.auto.out, lamps: c.auto.frame.lamps, gone: c.auto.off === 'lifted' }; });
export function setTrack(t) { track = t; for (const c of cars) if (t) c.auto.setTrack(t); else c.auto.stop(); changed(); }
export const retune = () => { for (const c of cars) c.auto.retune(); };
export const forget = () => { for (const c of cars) c.auto.forget(); };
export const stopAll = (now = false) => { for (const c of cars) c.auto.halt(now); changed(); };
export const moving = () => cars.some((c) => linked(c) && (c.auto.driving || Math.abs(c.auto.out) > 0.01));

export function tick(dt, me) {
  for (const c of cars) { c.ran = c.auto.driving; c.auto.tick(dt, [...(me ? [me] : []), ...cars.filter((o) => o !== c).map((o) => o.auto.place)]); }
  tell();
}
// For the telemetry map.
export const traces = () => cars.filter(linked).map((c) => ({ key: c.key, name: carById(c.car).name, colour: c.colour, trace: c.auto.trace, pose: c.auto.pose(), out: c.auto.out }));
// armed: Automodus is chosen for this car, running or not.
export function start(c) { if (!track) return false; c.note = ''; c.armed = true; for (const k of ['rival', 'halt']) message(k, null); if (c.auto.driving) c.auto.goOn(); else c.auto.start(); changed(); return c.auto.driving; }
export function stop(c) { c.auto.stop(); message('halt', null); changed(); }
// Drives its lap to the end and stands before start/finish. A second time: stops right there.
export function finish(c) {
  if (c.auto.ending) return stop(c); if (!c.auto.driving) return;
  c.auto.finish(); if (c === seat) message('halt', { text: tr('{0} fährt die Runde zu Ende und hält vor Start/Ziel.', carById(c.car).name), tone: 'info', action: { label: tr('Sofort anhalten'), run: () => stop(c) } }); changed();
}

// ---- Where the driver at this computer sits ----
// null: in the own car. Else the hands at this computer drive that one, and the picture shows its view. A car in Automodus
// goes on until gas or brake comes. The car that is left rolls out if it was driven by hand.
let seat = null; const sat = [];
export const seated = () => seat;
export const onSit = (fn) => { sat.push(fn); };
export function sit(c) {
  if (c === seat) return; const was = seat; seat = c;
  if (was) was.auto.setManual(false, 'desk');
  app.mine.lend(!!c);
  if (c) { if (c.phone === null) c.auto.setAids(cfg.aids, cfg.curveSpeed); c.auto.setManual(true, 'desk', drive.here().pedal > 0); }
  for (const fn of sat) fn(); changed();
}
// From the main loop: what the hands do.
export function hands({ pedal, steer }) { if (!seat) return; seat.auto.control(pedal, steer, 'desk'); if (seat.auto.held && seat.phone === null) seat.armed = false; }

// ---- Phones ----
// What a phone can drive: the driver's own car (app.mine) and all others, in one shape.
// { key, name, colour, phone (id or null), sent, take(on), control(gas, steer), start(), stop(), info() }
export const mine = { key: 'me', phone: null, marked: true, count: 0, sent: 0, colour: OWN, get name() { return carById(cfg.car).name; }, take: (on) => app.mine.take(on), control: (g, s) => app.mine.control(g, s), start: () => app.mine.start(), stop: () => app.mine.stop(), finish: () => app.mine.finish(), place: () => app.mine.place(), pace: (v) => app.mine.pace(v), shut: (on) => app.mine.shut(on), park: (s) => app.mine.park(s), seize: () => app.mine.seize(), begin: (straight) => app.mine.begin(straight), info: () => app.mine.info() };
const unit = (c) => (c.key === 'me' ? c : Object.assign(c, {
  name: carById(c.car).name, take(on) { c.note = ''; c.auto.setAids(cfg.phoneAids, cfg.curveSpeed); c.auto.setManual(on); }, control(g, s) { if (g && !c.auto.locked) c.note = ''; c.auto.control(g, s); }, start() { start(c); }, stop() { stop(c); }, finish() { if (!c.auto.ending) finish(c); }, place: () => c.auto.place, pace: c.auto.pace, shut: c.auto.shut, park: c.auto.park, seize() { c.armed = false; c.auto.seize(); }, begin(straight) { c.note = ''; c.auto.start(straight); },
  info() { const a = c.auto; return { v: Math.abs(a.pose().v) / 100, lap: a.laps + 1, last: a.last, best: a.best, off: OFF[a.off] ?? '', auto: a.driving, ending: a.ending, held: a.held, locked: a.locked, link: a.session.state === 'connected' }; } }));
export const units = () => [...(app.mine.connected() || mine.phone !== null ? [mine] : []), ...cars.map(unit)];
export const drivenBy = (id) => units().find((u) => u.phone === id);

// ---- Several at once ----
// Marked cars start and end together, from this computer and from every phone. One car alone needs no mark.
export const together = () => { const all = units().filter((u) => u.info().link); return all.length > 1 ? all.filter((u) => u.marked) : all; };
export function mark(key, on) { const u = units().find((q) => q.key === key); if (u) { u.marked = !!on; changed(); } }
// n: marked and nobody on the pedals, run: drive by themselves, ending: are on their way to stand before start/finish.
export function race() { const all = together().map((u) => u.info()).filter((i) => !i.held); return { n: all.length, run: all.filter((i) => i.auto).length, ending: all.filter((i) => i.ending).length }; }
// Somebody on the pedals keeps the car. Returns how many drive by themselves now.
export function startTogether() { base = app.mine.connected() ? app.me().laps : 0; for (const u of together()) { const i = u.info(); if (!i.held && (!i.auto || i.ending)) u.start(); } changed(); return race().run; }
export function finishTogether() { for (const u of together()) { const i = u.info(); if (i.auto && !i.ending) u.finish(); } changed(); }
export function stopTogether() { for (const u of together()) if (u.info().auto) u.stop(); changed(); }

export const phones = createPhones({ url: `ws://${globalThis.location?.host}/pad/host`, on: {
  // One car: a new phone gets it. More: the phone asks which one.
  // One that scanned the code of a car gets this car, if nobody else has it.
  change(joined, key) { const own = key && units().find((u) => u.key === key && u.phone === null); if (own) { assign(own, joined); handover(joined); return; } if (joined !== undefined) { const free = units().filter((u) => u.phone === null); if (free.length === 1 && units().length === 1) assign(free[0], joined); } changed(); },
  pad(id, m) { const u = drivenBy(id); if (u) { u.sent = m.t; if (!u.count) u.control(m.g, m.s); } },
  // The phone picks a car. One that another phone drives stays with it.
  take(id, m) { const u = units().find((q) => q.key === m.key); if (u && u.phone === null) { assign(u, id); handover(id); } }, handover: (id) => handover(id),
  auto(id) { const u = drivenBy(id); if (u) { u.count = 0; u.start(); } }, stop(id) { const u = drivenBy(id); if (u) { u.count = 0; u.stop(); } }, finish: (id) => drivenBy(id)?.finish(),
  leave(id) { const u = drivenBy(id); if (u) assign(u, null); },
  mark(id, m) { mark(m.key, m.on); }, race(id, m) { ({ start: startTogether, finish: finishTogether, stop: stopTogether, grand: () => app.startRace() })[m.go]?.(); },
} });
// Who can drive a car besides the seat at this computer: phones and controllers (pads.js), in one list: [{ id, name }].
const extra = [];
export const drivers = () => [...phones.list, ...extra];
export const phoneName = (id) => drivers().find((p) => p.id === id)?.name ?? tr('Handy');
// The first controller has the seat. Every other one gets a free car, now or when one comes.
export function padJoined(e) { extra.push(e); seatPads(); message('result', { text: tr('{0} verbunden.', e.name), tone: 'ok', ms: 4000 }); changed(); }
export function padLeft(e) { const i = extra.indexOf(e), u = drivenBy(e.id); if (i >= 0) extra.splice(i, 1); if (u) assign(u, null); message('rival', { text: tr('{0} ist weg.', e.name), tone: 'warn', ms: 5000, close: true }); changed(); }
function seatPads() { for (const e of extra.filter((q) => !drivenBy(q.id)).slice(1)) { const u = units().find((q) => q.phone === null && q.key !== (seat?.key ?? 'me')); if (u) assign(u, e.id); } }
// To the next or the last free car, for the driver id, or for the seat (null).
export function otherCar(id, step) {
  const all = units(), now = id === null ? all.findIndex((u) => u.key === (seat?.key ?? 'me')) : all.findIndex((u) => u.phone === id); if (all.length < 2) return;
  for (let i = 1; i < all.length; i++) { const u = all[(now + step * i + all.length * i) % all.length]; if (id === null) return sitIn(u.key); if (u.phone === null) return assign(u, id); }
}
// A phone takes over a car that drives by itself: 3, 2, 1, then the thumbs have it, with the gas they give already.
const COUNT_MS = 3000;
export function handover(id) { const u = drivenBy(id); if (u && u.info().auto && !heat) u.count = performance.now() + COUNT_MS; }
function countDown() { const t = performance.now(); for (const u of units()) if (u.count && t >= u.count) { u.count = 0; if (u.info().auto) { unit(u).seize(); changed(); } } }
// During a race (race-panel.js): what the phones show, and the order. { info(key) -> {...} or null, order() -> [key] }
let heat = null; export const setHeat = (h) => { heat = h; changed(); };
// Gives a car to a phone or a controller (id), or back to the computer (null). A phone has one car at a time.
export function assign(u, id) { for (const o of units()) if (id !== null && o !== u && o.phone === id) assign(o, null); u.phone = id; u.sent = u.count = 0; unit(u).take(id !== null); changed(); }
// The own car was disconnected.
export function mineGone() { if (mine.phone !== null) assign(mine, null); }
function tell() {
  countDown();
  const t = performance.now(); if (!phones.list.length || t - lastTold < TELL_MS) return; lastTold = t;
  const all = units(), who = (u) => { const i = u.info(); return u.phone !== null ? phoneName(u.phone) : i.ending ? 'fährt vor Start/Ziel' : i.auto ? 'Automodus' : i.off ? i.off : i.held ? 'fährt am Rechner' : 'frei'; }, go = race();      // translated there
  for (const p of phones.list) {
    const u = drivenBy(p.id), list = all.map((c) => ({ key: c.key, name: c.name, colour: c.colour, who: c === u ? 'dein Auto' : who(c), free: c.phone === null || c === u, marked: c.marked, auto: c.info().auto, heat: !!heat }));      // translated there
    phones.send(p.id, u ? { cars: list, race: go, key: u.key, name: u.name, colour: u.colour, t: u.sent, ...u.info(), count: u.count ? Math.ceil((u.count - t) / 1000) : 0, heat: heat?.info(u.key) ?? null } : { cars: list, race: go, none: true, name: p.name });
  }
}

// ---- Connect and part ----
// Returns { error } when it did not work, or {} (also when the chooser was closed).
export async function add() {
  if (!app.hasTrack()) return { error: tr('Scanne zuerst die Strecke mit deinem Auto. Danach gehen weitere Autos.'), track: true };
  if (cars.length >= MAX) return { error: tr('Mehr als {0} Autos gehen nicht.', MAX + 1) };
  // Demo car connected: the others are simulated as well, each a little different.
  const n = cars.length + 1, source = demo.on ? createDemoCar({ codes: track.codes, start: (0.7 + n * 0.17) % 1, name: `DEMO-AUTO ${n + 1}`, motion: { k: 150 - n * 3, u0: 0, lengths: {} } }).transport : ble;
  const colour = COLOURS.find((c) => !cars.some((o) => o.colour === c)), entry = { key: `r${Date.now()}`, colour, car: CARS[(n * 7) % CARS.length].id, note: '', auto: null, phone: null, sent: 0, battery: null, ask: false, marked: true, armed: true };
  let error = null, again = false;        // again: it was driving when the link broke
  const goOn = { label: tr('Weiterfahren'), run: () => start(entry) }, tell = (text, more) => message('rival', { text: `${carById(entry.car).name} ${text}`, tone: 'warn', close: true, ...more });
  entry.auto = createAutoCar({ transport: source, track, level: cfg.rivalLevel, tune: () => cfg.tune, across: () => acrossOf(cfg, entry.auto.session.name), learned: () => (demo.on ? null : learned(cfg, entry.auto.session.name, track, levelKey(cfg, entry.auto.session.name, entry.auto.level))), onEvent: (name, data) => {
    if (name === 'learned') { if (!demo.on) settings.set('grips', withLearned(cfg, entry.auto.session.name, track, levelKey(cfg, entry.auto.session.name, entry.auto.level), data.grip)); return; }
    app.live.event(`gegner ${name === 'state' ? data.state : name}`, { car: entry.car, device: entry.auto?.session.name, level: entry.auto?.level, ...(name === 'lap' ? data : { why: data.why, ...(name === 'off' ? entry.auto.place : {}) }) });
    entry.note = name === 'off' ? tr(OFF[data.why]) : name === 'back' ? tr('wieder auf der Strecke') : '';
    if (name === 'off' && entry.ran) tell(LEFT[data.why], { action: data.why === 'empty' ? null : goOn });
    if (name === 'home' && !heat) { entry.note = ''; tell(tr('steht vor Start/Ziel.'), { tone: 'ok', action: goOn, ms: 6000 }); }
    if (name === 'state' && data.state === 'reconnecting') { again ||= entry.ran; tell(tr('hat die Verbindung verloren. Die App verbindet neu …')); }
    if (name === 'state' && data.state === 'connected' && cars.includes(entry)) { if (again) tell(tr('ist wieder verbunden.'), { tone: 'ok', action: goOn }); else message('rival', null); again = false; }
    changed();
  } });
  entry.auto.session.on('error', (m) => { error = m; });
  entry.auto.session.on('telemetry', (t) => { entry.battery = t.batteryPct; if (t.batteryLow && !entry.low) { entry.low = true; tell(tr('hat fast keinen Strom mehr. Lade es bald.')); } });
  await entry.auto.session.connect();
  if (entry.auto.session.state !== 'connected') return error ? { error } : {};                  // it failed, or the chooser was closed
  if (cars.some((c) => c.auto.id === entry.auto.id && !demo.on)) { entry.auto.close(); return { error: tr('Dieses Auto ist schon verbunden.') }; }
  if (!demo.on) { const { car, sure } = identify({ id: entry.auto.id, name: entry.auto.session.name, info: entry.auto.info }, cfg.garage); app.live.event('gerät', { name: entry.auto.session.name, info: entry.auto.info }); if (car) entry.car = car.id; entry.ask = !sure; }
  entry.auto.setLamps(cfg); cars.push(entry); seatPads(); changed(); return { added: entry };
}
export function remove(entry) { if (seat === entry) sit(null); cars.splice(cars.indexOf(entry), 1); entry.auto.close(); message('rival', null); changed(); }
export function setModel(c, id) { c.car = id; c.ask = false; if (!demo.on) settings.set('garage', { ...cfg.garage, [c.auto.id]: id }); changed(); }
export function setLevel(c, level) { c.auto.setLevel(level); settings.set('rivalLevel', level); }
export function setAids(c, aids) { settings.set(c.phone === null ? 'aids' : 'phoneAids', aids); c.auto.setAids(aids, cfg.curveSpeed); }

// What the car does, in words: [text, tone].
export function status(c) {
  const a = c.auto;
  if (a.session.state === 'reconnecting') return [tr('verbinde neu …'), 'warn'];
  if (a.off) return [tr(OFF[a.off]), 'warn'];
  if (c.note && !a.driving) return [c.note, 'warn'];
  if (!a.driving && c.phone !== null) return [tr('{0} fährt', phoneName(c.phone)), 'info'];
  if (c === seat && !a.driving && (a.held || a.rolling)) return [tr('du fährst'), 'info'];
  if (!a.driving) return [tr('steht bereit'), 'ok'];
  if (a.ending) return [tr('fährt vor Start/Ziel'), 'info'];
  return [a.laps ? tr('Runde {0}, beste {1}', a.laps + 1, formatLap(a.best * 1000)) : a.pose().known ? tr('fährt') : tr('sucht seine Position'), 'info'];
}
// All cars, always in the same order, so nothing moves away under the pointer. place: on the road, from 1. gap: cm behind
// the first. here: the driver at this computer sits in it. Empty with one car.
export function grid() {
  const all = units(); if (all.length < 2) return []; const now = order(), race = heat?.order() ?? null;
  return all.map((u) => { const i = u.info(), o = now.find((q) => q.key === u.key), c = cars.find((q) => q.key === u.key) ?? null;
    return { key: u.key, name: u.name, colour: u.colour, marked: u.marked, here: c === seat, place: race ? (race.indexOf(u.key) + 1 || null) : o ? now.indexOf(o) + 1 : null, laps: heat?.info(u.key)?.lap ?? o?.laps ?? 0, gap: heat?.info(u.key)?.gap ?? o?.gap ?? 0, auto: i.auto, still: !i.auto && !i.held && Math.abs(i.v) < 0.05,
      note: heat?.info(u.key)?.note || (!i.link ? tr('verbindet') : i.off ? tr('raus') : u.phone !== null && !i.auto ? phoneName(u.phone) : i.ending ? tr('zum Start') : '') }; });
}
export const sitIn = (key) => sit(cars.find((c) => c.key === key) ?? null);
// The order on the road: [{ key, name, colour, own, laps, gap (cm behind the first) }]. Empty when nobody else is there.
export function order() {
  if (!cars.length || !track) return [];
  const me = app.me(), all = standings([...(me.gone ? [] : [{ key: 'me', laps: Math.max(0, me.laps - base), s: me.s, known: me.known }]), ...cars.filter(linked).map((c) => ({ key: c.key, laps: c.auto.crossed, s: c.auto.pose().s, known: c.auto.pose().known }))], track.length);
  return all.map((o) => { const c = cars.find((q) => q.key === o.key); return { key: o.key, laps: o.laps, gap: o.gap, own: !c, name: carById(c ? c.car : cfg.car).name, colour: c ? c.colour : OWN }; });
}

// a: { live, mine: what a phone does with the own car, me() -> its place and laps, hasTrack() }
export function init(a) { app = a; settings.subscribe(() => { for (const c of cars) c.auto.setLamps(cfg); }); }
