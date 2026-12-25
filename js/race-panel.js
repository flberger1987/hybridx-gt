// The race on the page: starts it with the marked cars, shows the lights, the laps and the result, and tells the phones. The
// course of a race is in race.js.
import { tr } from './i18n.js';
import { createRace } from './race.js';
import { cfg, settings } from './settings.js';
import { $ } from './state.js';
import { go } from './router.js';
import { onTap } from './tap.js';
import { message } from './messages.js';
import { formatLap } from './laps.js';
import { el, put, de } from './ui.js';
import { restart } from './lap-panel.js';
import { own } from './track-panel.js';
import { seat } from './seat.js';
import { whenReady } from './drive-view.js';
import { pads } from './input-devices.js';
import { beep } from './beep.js';
import * as rivals from './rivals.js';

const GO_MS = 1300;                    // „Los!“ stays this long
let race = null, last = {}, goAt = -1e9, told = '';
// null, or: warmup | form | grid | lights | race | home | done
export const phase = () => race?.phase ?? null;
const time = (s) => (s === null || s === undefined ? '–' : formatLap(s * 1000)), runOf = (key) => race?.runs.find((r) => r.key === key) ?? null;
// Somebody drives it: a phone, a controller, or the driver at this computer.
const byHand = (u) => u.phone !== null || (u.key === seat.unit.key && !seat.armed && !seat.auto);

export function startRace({ allAuto = false } = {}) {
  if (!own.track) return own.start();                                                      // says what is missing
  const list = rivals.together(); if (!list.length) return message('result', { text: tr('Verbinde zuerst ein Auto und setze den Haken.'), tone: 'warn', ms: 4000 });
  last = { allAuto }; if (race) stopRace(); $('raceResult').hidden = true; go('drive');
  whenReady(() => {
    const cars = list.map((u) => ({ key: u.key, name: u.name, human: !allAuto && byHand(u), place: u.place, driving: () => u.info().auto, start: (straight) => u.begin(straight), pace: u.pace, shut: u.shut, park: u.park, seize: u.seize, halt: u.stop }));
    for (const k of ['halt', 'rival', 'result']) message(k, null);
    race = createRace({ track: own.track, cars, laps: cfg.raceLaps, flying: cfg.raceStart === 'flying', onEvent: happened });
    rivals.setHeat({ info, order: () => race?.order.map((r) => r.key) ?? [] }); say();
  });
}
// The cars are stopped by who calls this.
export function stopRace(text = null) { if (!race) return; const r = race; race = null; r.stop(); rivals.setHeat(null); message('race', null); $('startLights').hidden = true; if (text) message('result', { text, tone: 'warn', ms: 5000 }); }

function happened(what, x) {
  const all = (strong, weak, ms) => { for (const e of pads.list) pads.rumble(e, strong, weak, ms); };
  if (what === 'count') { if (cfg.sound) beep(false, cfg.volume); all(0, 0.5, 120); }
  if (what === 'go') { goAt = performance.now(); restart(); if (cfg.sound) beep(true, cfg.volume); all(0.9, 0.9, 450); }
  if (what === 'end' && x.key === seat.unit.key) message('result', { text: x.place === 1 ? tr('Gewonnen! Das Auto fährt selbst zurück zum Start.') : tr('Ziel, Platz {0}. Das Auto fährt selbst zurück zum Start.', x.place), tone: 'ok', ms: 7000 });
  if (what === 'out') message('result', { text: tr('{0} ist aus dem Rennen.', x.car.name), tone: 'warn', ms: 6000 });
  if (what === 'phase' && x === 'done') {
    showResult(); for (const r of race.runs) if (r.human) { if (r.key === 'me') own.setDriver('me'); else rivals.cars.find((c) => c.key === r.key).armed = false; }      // they have their car back
    race = null; rivals.setHeat(null); message('race', null); message('result', null); $('startLights').hidden = true; }
  if (race) say();
}
const WORDS = {
  warmup: ([n, of]) => [tr('Aufwärmrunde. Die Autos fahren langsam und suchen ihre Position.'), tr('{0} von {1} bereit', n, of)],
  form: () => [tr('Fliegender Start. Die Autos rücken zusammen, an Start/Ziel geht es los.'), ''],
  grid: ([n, of]) => [tr('Startaufstellung.'), tr('{0} von {1} stehen', n, of)],
  home: () => [tr('Rennen beendet. Die Autos stellen sich wieder am Start auf.'), ''],
};
function say() {
  const w = race && WORDS[race.phase]; if (!w) return message('race', null); const [a, b] = w(race.ready), text = `${a} ${b}`.trim();
  message('race', { text, tone: 'info', on: 'drive', action: { label: tr('Abbrechen'), run: () => { stopRace(tr('Rennen abgebrochen.')); for (const u of rivals.together()) if (u.info().auto) u.stop(); } } });
}

// What one car's driver needs to know, for the phone and the list: { phase, count, go, place, lap, of, note }.
function info(key) {
  if (!race) return null; const r = runOf(key); if (!r) return null; const running = race.phase === 'race', place = race.order.indexOf(r) + 1;
  return { phase: race.phase, count: race.count, go: performance.now() - goAt < GO_MS, place, lap: running || r.place ? Math.min(race.laps, r.laps + 1) : 0, of: race.laps, gap: race.behind(r), done: r.place, note: r.out ? tr('raus') : r.place ? tr('Ziel, {0}.', r.place) : race.phase === 'warmup' ? tr('wärmt auf') : race.phase === 'grid' || race.phase === 'lights' ? tr('am Start') : '' };
}
// [place, of how many]
export function placeOf(key) { const i = info(key); return i && !runOf(key).out ? [i.place, race.runs.filter((r) => !r.out).length] : null; }
// For the strip with the times: „Runde 2/5“, or null.
export function lapText() { const i = race?.phase === 'race' ? info(seat.unit.key) : null; return i ? tr('Runde {0}/{1}', i.lap, i.of) : null; }

// From the main loop.
export function raceTick(dt) {
  if (race) { race.tick(dt); if (race && ['warmup', 'grid'].includes(race.phase)) say(); }
  const now = performance.now() - goAt < GO_MS, count = race?.count ?? 0, key = `${now}${count}${race?.phase}`; if (key === told) return; told = key;
  const on = now || count > 0; $('startLights').hidden = !on; if (!on) return;
  $('startLights').classList.toggle('go', now); [...$('startLights').querySelectorAll('i')].forEach((e, i) => e.classList.toggle('on', now || i <= 3 - count)); put($('lightsText'), now ? tr('Los!') : String(count));
}

function showResult() {
  const rows = race.order.map((r, i) => { const u = r.car, first = race.order[0], gap = r.place && i ? (r.laps < first.laps ? first.laps - r.laps === 1 ? tr('+1 Runde') : tr('+{0} Runden', first.laps - r.laps) : `+${de(r.total - first.total)} s`) : r.place ? time(r.total) : tr('ausgeschieden');
    return el('tr', { className: r.key === seat.unit.key ? 'me' : '' }, el('td', { textContent: r.place ? `${r.place}.` : '–' }), el('td', { textContent: u.name }), el('td', { textContent: gap }), el('td', { textContent: time(r.best) })); });
  $('resultRows').replaceChildren(...rows); $('raceResult').hidden = false;
}

// Fills two lists with the kinds of start and the lengths, and keeps them like the settings.
export function raceChoices(start, laps) {
  const pick = (s, key, list, parse) => { s.replaceChildren(...list.map(([v, text]) => new Option(text, v))); const show = () => { s.value = String(cfg[key]); }; show(); settings.subscribe(show); s.onchange = () => settings.set(key, parse(s.value)); };
  pick(start, 'raceStart', [['grid', tr('Stehend, mit Ampel')], ['flying', tr('Fliegend')]], String); pick(laps, 'raceLaps', [3, 5, 10, 20, 50].map((n) => [n, tr('{0} Runden', n)]), Number);
}
export function initRacePanel() {
  raceChoices($('raceStart'), $('raceLaps')); $('racing').onclick = () => startRace(); onTap($('raceDrive'), () => startRace()); onTap($('raceAgain'), () => startRace(last)); onTap($('resultClose'), () => { $('raceResult').hidden = true; });
}
