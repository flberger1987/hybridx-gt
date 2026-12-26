// Entry point: wires the modules together, runs the main loop, applies the settings, stops the cars.
import { tr } from './i18n.js';
import { cfg, settings, profile } from './settings.js';
import { $, drive, engine, session } from './state.js';
import { onTap } from './tap.js';
import { initRouter, page, onPage, go } from './router.js';
import { initMessages, message } from './messages.js';
import { buildGauge, startGauge } from './gauge.js';
import { createDashboard } from './dashboard.js';
import { render, initTouch, stepWheelReturn, resetTouch } from './input-touch.js';
import { gearbox } from './gearbox-dom.js';
import { keys, initKeyboard, pollGamepad, holdPad, pads, onPadButton } from './input-devices.js';
import { startRace, stopRace, phase, placeOf, raceTick, initRacePanel } from './race-panel.js';
import { createSafety } from './safety.js';
import { createTicker } from './ticker.js';
import { initLapPanel, lapTile } from './lap-panel.js';
import { initTrackPanel, trackPacket, trackTick, trackHalt, lockPhone, own } from './track-panel.js';
import { initCarPick } from './car-pick.js';
import { initCarList, sync } from './car-list.js';
import { initShowcase } from './showcase.js';
import { initStart } from './start.js';
import { initAnalysis } from './analysis.js';
import { initSettingsPage, showSettings } from './settings-page.js';
import * as rivals from './rivals.js';
import { whenReady, callOff, cars, nextCamera, ear as drivenEar } from './drive-view.js';
import { seat, initSeat } from './seat.js';
import { initPhoneSheet } from './phone-sheet.js';
import { initPair } from './pair.js';
import { initOneTab } from './one-tab.js';
import { initTilt, enableTilt, disableTilt } from './tilt.js';
import { press, put } from './ui.js';
import { carById } from './garage.js';
import { hear } from './sound/space.js';

const dash = createDashboard({ now: () => performance.now() });

// ---- Stopping ----
// The thumbs are gone: put the controls on screen back to zero.
function resetControls(how) { keys.clear(); holdPad(how); resetTouch(); render(); gearbox.render(); }
drive.on('controls', render);   // every hand report, halt or setting change redraws the controls
const coarse = matchMedia('(pointer: coarse)'), moving = () => own.moving || rivals.moving();
// A covered window: a clock of its own keeps the loop going until the cars have rolled out. A phone or tablet puts the page
// to sleep, there the gas goes off at once.
const LOOP_MS = 20, ticker = createTicker(LOOP_MS, () => { if (document.hidden) loop(); if (!document.hidden || !moving()) ticker.stop(); });
const asleep = () => document.hidden && (coarse.matches || !ticker.works);
const safety = createSafety({ drive, resetControls, asleep });
// user (Space, „Alle anhalten“), blur (the window went away) and menu (a setting needs a standing car) stop every car.
const ALL = { user: tr('Alle Autos halten an.'), blur: tr('Das Fenster war im Hintergrund. Alle Autos halten an.'), menu: tr('Angehalten für die neue Einstellung.') };
const stops = safety.on;
safety.on = (event) => {
  // Those that drove by themselves can go on with one tap.
  const mine = !!own.pilot, others = rivals.cars.filter((c) => c.auto.driving), went = event in ALL && moving();
  stops(event);
  if (event !== 'restored') lockPhone();
  if (!(event in ALL)) return;
  stopRace(went ? tr('Rennen abgebrochen.') : null); callOff(); rivals.stopAll(asleep()); trackHalt();
  if (went && (mine || others.length || event === 'blur')) message('halt', { text: ALL[event], close: true, action: mine || others.length ? { label: tr('Weiterfahren'), run: () => whenReady(() => { if (mine) own.start(); for (const c of others) rivals.start(c); }) } : null });
};
const stopAll = () => safety.on('user');
// Only the own car: its hands off, and still.
function haltMine() { drive.handsOff(); drive.halt('leave'); resetControls(); lockPhone(); }

document.addEventListener('visibilitychange', () => { if (!document.hidden) return; safety.on('blur'); ticker.start(); });
addEventListener('blur', () => safety.on('blur'));
for (const id of ['haltAll', 'stopAll']) onTap($(id), stopAll);

// Who leaves the drive has no hands on the car any more: a car driven by hand stops. In Automodus or with a phone it goes on.
onPage((now, before) => {
  if (before === 'drive' && seat.other) { resetControls(); drive.handsOff(); if (!seat.auto && seat.unit.phone === null) rivals.stop(seat.other); }
  else if (before === 'drive') { if (own.byItself) { drive.handsOff(); resetControls(); } else haltMine(); }
  if (now !== 'drive') return;
  $('keysHint').classList.remove('seen');
  if (cfg.sound) engine.unlock(); if (!moving()) engine.start();                  // the starter is heard on entering
  if (cfg.controls === 'tilt') enableTilt();                                      // iOS: motion permission needs this gesture
});

// ---- Car link: what each event means for the car is in safety.js ----
session.on('lost', () => safety.on('lost'));
session.on('restored', () => safety.on('restored'));
session.on('closed', () => safety.on('link'));
session.on('state', ({ state, attempt }) => message('link', state !== 'reconnecting' ? null : { text: tr('Verbindung verloren. Die App verbindet neu, Versuch {0}.', attempt), tone: 'warn', not: 'cars', action: { label: tr('Trennen'), run: () => { haltMine(); session.disconnect(); } } }));
session.on('telemetry', (t) => { lapTile(t.tile); drive.tile(t.tile); trackPacket(t); });

// ---- Main loop: simulation, sound, gauge (runs without a car too) ----
const HOLD_MS = 700;                                   // „Alle anhalten“ stays this long, so it does not blink
let lastLoop = performance.now(), movedAt = -1e9;
function loop() {
  pollGamepad();
  const now = performance.now(), dt = Math.min(0.1, (now - lastLoop) / 1000), driving = page() === 'drive';
  lastLoop = now;
  const mine = drive.tick(dt);
  stepWheelReturn(dt); rivals.hands(drive.here());
  trackTick(dt, mine); raceTick(dt);
  const f = seat.frame;
  if (f.pedal) message('halt', null);                                // driving again answers it
  if (moving()) movedAt = now;
  const live = now - movedAt < HOLD_MS; $('haltAll').hidden = !live; $('stopAll').classList.toggle('danger', live);
  if (driving) showDriver(f);
  message('gas', seat.locked && (drive.lent ? drive.here() : f).pedal > 0 ? { text: tr('Gas kurz loslassen.'), tone: 'warn', on: 'drive' } : null);
  $('curveHint').classList.toggle('show', f.curve);
  engine.update(soundOf(f, driving));
}

// What the sound needs to know (engine-sound.js). In realistic mode gears and rpm are the simulation's, else the sound shifts itself.
const modelOf = (id) => carById(id).model;
function soundOf(f, driving) {
  const real = seat.real && !f.auto, back = f.out < -0.01, foot = f.gasLocked ? 0 : f.pedal, { pose } = seat;
  return { active: driving && cfg.sound && !document.hidden, engine: f.engineOn, model: modelOf(seat.car), volume: cfg.volume, view: cfg.camera, speed: f.out,
    gas: f.auto ? null : real ? f.load : Math.max(0, back ? -foot : foot), brake: back || f.auto ? 0 : Math.max(0, -foot), ...(real ? { gear: f.gear, rpm: f.rpm, limiter: f.limiter } : {}),
    slip: Math.max(0, Math.min(1, (seat.push - 0.15) * 3)), ...hear({ track: own.track, me: pose?.known ? pose : null, cars: cars().filter((c) => c.key !== seat.key), view: cfg.camera, ear: drivenEar(), modelOf }) };
}

// iOS allows audio only after a user gesture: unlock on the first touch anywhere.
document.addEventListener('pointerdown', () => { if (cfg.sound) engine.unlock(); }, { capture: true });

// ---- The bar over the drive: who drives, the engine ----
function showDriver(f) {
  const { auto, armed, ending } = seat, { phone } = seat.unit, lost = seat.pose?.known === false, run = rivals.race();
  press($('driveSelf'), phone === null && !auto && !armed); press($('driveAuto'), phone === null && (auto || armed));
  const heat = phase() === 'race' ? placeOf(seat.unit.key) : null;
  put($('driverState'), heat ? tr('Platz {0} von {1}', ...heat) : ending ? tr('fährt vor Start/Ziel') : auto ? (lost ? tr('sucht Start/Ziel') : seat.laps ? tr('Grip {0} %', seat.percent) : tr('Einführungsrunde')) : phone !== null ? tr('{0} fährt', rivals.phoneName(phone)) : armed && !own.job ? tr('steht bereit') : !seat.linked && session.state === 'idle' ? tr('Kein Auto verbunden') : '');
  $('finishAll').hidden = !!phase() || run.run === 0 || run.ending === run.run; press($('engineBtn'), f.engineOn);
}
// „Automodus“ starts the car the driver sits in, and with it every other marked one.
function startTogether() {
  whenReady(() => { const n = rivals.startTogether(); if (n > 1) message('result', { text: tr('{0} Autos fahren im Automodus.', n), tone: 'ok', ms: 3000 }); sync(); });
}
function toAuto() {
  if (phase()) { if (phase() === 'race' && !seat.auto) seat.unit.begin(true); return; }
  const u = seat.unit; if (u.phone !== null) rivals.assign(u, null);
  if (!seat.linked || !own.track) return seat.start();                             // says what is missing
  if (rivals.together().some((q) => q.key === u.key)) startTogether(); else whenReady(() => { seat.start(); sync(); });
}
function toSelf() {
  if (phase()) { if (phase() === 'race' && seat.auto) seat.unit.seize(); return; }               // in a race it counts at once
  const u = seat.unit; if (u.phone !== null) rivals.assign(u, null); seat.self(); sync(); }
// The buttons of a controller. u: the car it drives, null: it has the seat at this computer.
onPadButton((what, e, u) => {
  if (what === 'stop') return stopAll();
  if (what === 'camera') return nextCamera();
  if (what === 'yes') { if (!$('message').hidden && !$('messageDo').hidden) $('messageDo').dispatchEvent(new MouseEvent('click', { detail: 0 })); return; }
  if (phase()) return;
  if (what === 'auto') { if (!u) { if (seat.auto) toSelf(); else toAuto(); } else if (u.info().auto && !u.info().ending) u.finish(); else u.start(); return; }
  rivals.otherCar(u ? e.id : null, what === 'next' ? 1 : -1);
});
onTap($('driveAuto'), toAuto); onTap($('driveSelf'), toSelf); onTap($('finishAll'), () => { rivals.finishTogether(); message('halt', { text: rivals.race().ending > 1 ? tr('Die Autos fahren ihre Runde zu Ende und halten vor Start/Ziel.') : tr('Das Auto fährt seine Runde zu Ende und hält vor Start/Ziel.'), tone: 'info', action: { label: tr('Sofort anhalten'), run: () => { rivals.stopTogether(); message('halt', null); } } }); }); onTap($('toBox'), () => go('start'));
addEventListener('keydown', (e) => { if (e.code !== 'KeyP' || e.repeat || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('select, input, dialog')) return; if (seat.auto) toSelf(); else if (own.track) toAuto(); });
function setEngine(on) {
  seat.engine(on);
  if (on && cfg.sound) engine.unlock();
  press($('engineBtn'), on);
}
onTap($('engineBtn'), () => setEngine(!seat.frame.engineOn));

// ---- Settings ----
function applyCfg() {
  const p = profile(seat.other ? { ...cfg, mode: 'arcade' } : cfg), set = (name, on) => document.body.classList.toggle(name, on);
  set('real', p.real); set('wheelctl', p.wheel); set('tiltctl', p.tilt); set('auto', p.auto); set('hstick', p.stick); set('swipeshift', p.swipeOn);
  set('pads', cfg.pads === 'on' || coarse.matches);
  // Tilt: the gas pedal moves from the left pedal pair into the right zone. Same element, same logic.
  const gasHome = p.tilt ? $('steerZone') : $('pedals');
  if ($('gasPedal').parentElement !== gasHome) gasHome.append($('gasPedal'));
  if (!p.tilt) disableTilt();
  drive.setCfg(cfg);
  buildGauge();
  gearbox.render();
  showSettings();
}

initSeat(own);
initTouch();
gearbox.bindGate($('hshift'));
initKeyboard({ stop: stopAll, moving });
initMessages();
initLapPanel();
initTilt((text) => message('tilt', text ? { text, tone: 'warn', close: true } : null));
initTrackPanel({ stopAll, moving, haltMine, engine: (on) => { drive.engine(on); if (cfg.sound) engine.unlock(); }, startTogether, startRace });
rivals.onSit(() => { resetControls({ pulled: true }); applyCfg(); });
initCarPick();
initSettingsPage({ stop: () => safety.on('menu'), changed: (key) => { if (key === 'sound' && cfg.sound) engine.unlock(); } });
initCarList({ haltMine, moving, startTogether });
initPhoneSheet();
initPair();
initRacePanel();
initStart();
initAnalysis();
initShowcase();
settings.subscribe(applyCfg);   // every settings.set re-applies, and saves
coarse.addEventListener('change', applyCfg);
applyCfg();
initRouter();
initOneTab({ release() { safety.on('user'); for (const c of [...rivals.cars]) rivals.remove(c); session.disconnect(); } });

startGauge(dash);
setInterval(loop, LOOP_MS);
window.__hybridxReady = true;   // read by the start watchdog in index.html
