// The driver's own car on the track: scan, calibration, Automodus, off the track, commands from this computer. And the
// page „Strecke“. The driving is in pilot.js and drive.js, the picture in drive-view.js.
import { tr, number } from './i18n.js';
import { stepOf } from '../protocol.js';
import { buildTrack } from './track.js';
import { createScan, createLocator, FULL_SPEED_CM_S } from './locate.js';
import { DEFAULT_MOTION } from './motion.js';
import { createCalibration, createRecorder } from './calibration.js';
import { createSlideWatch } from './slide.js';
import { createBrakeTest } from './braketest.js';
import { PILOT_RATES, OFF_RATE } from './autocar.js';
import { createFinish } from './finish.js';
import { speedLimit, tailing } from './traffic.js';
import * as rivals from './rivals.js';
import * as tuning from './tuning.js';
import * as telemap from './telemap.js';
import * as view from './drive-view.js';
import { layTrack, layCars } from './track-map.js';
import { createTrace } from './trace.js';
import { createPilot, LEVELS, TUNE } from './pilot.js';
import { createOffTrack } from './offtrack.js';
import { createLive } from './live.js';
import { settings, cfg, learned, withLearned, acrossOf, levelKey } from './settings.js';
import { createLineTest } from './linetest.js';
import { $, drive, session, demo } from './state.js';
import { go, page, onPage } from './router.js';
import { message } from './messages.js';
import { lapCount } from './lap-panel.js';
import { de, put } from './ui.js';

const SCAN_SPEED = 0.24;              // slow enough to read every piece (OmegaSim scans with 0.23)
const NO_PIECE_MS = 8000;             // the Automodus stops when the car reads no new piece for this long

const recorder = createRecorder(), live = createLive();
let motion = null, calibration = null;
const slide = createSlideWatch();
const offTrack = createOffTrack();
let finish = null;                    // the Automodus drives its lap to the end, then stands before start/finish
let pilotLevel = 'calm', pilot = null, pieceAt = null, packetAt = null, brakeTest = null, lineTest = null;
let pace = Infinity, shut = false;     // for a race (race.js)
let trace = null;
let track = null, locator = null, scan = null, lastPiece = 0, piecesSeen = 0, lastCount = null;
let frame = drive.frame();
let armed = false;                    // the driver chose „Automodus“ for this car, running or not
let sketch = [], lastCode = null;     // the pieces the scan has read, for the picture while it runs

// The answer of the last job, on the page „Strecke“ and as a message everywhere else.
const say = (text) => { $('trackText').textContent = text; };
const tell = (text, more = {}) => { say(text); message('result', { text, not: 'track', ms: 7000, close: true, ...more }); };
const FAILED = {
  gap: tr('Die Runde schließt nicht. Prüfe, ob alle Teile fest stecken und sauber sind, und scanne neu.'),
  counter: tr('Das Auto zählt die Teile nicht mit. So lassen sich gleiche Teile hintereinander nicht unterscheiden. Bitte melde das mit einem Bericht aus der Diagnose.'),
  long: tr('Start/Ziel wurde kein zweites Mal gelesen.'),
};

const metres = () => `${number(track.length / 100, 0, 1)} m`;
const fullSpeed = (m) => `${de(m.k * (1 - m.u0) / 100)} m/s`;

// What the other pages need to know about this car.
export const own = {
  get track() { return track; }, get trace() { return trace; }, get pilot() { return pilot; }, get motion() { return motion; }, get frame() { return frame; },
  get off() { return offTrack.state; }, get push() { return slide.push; }, get armed() { return armed; }, get job() { return scan ? 'scan' : calibration ? 'calibration' : null; }, metres,
  pose: () => locator?.pose() ?? null,
  // It drives now, by itself or by hand.
  get moving() { return session.state === 'connected' && (drive.frame().auto || Math.abs(frame.out) > 0.01); },
  // Nobody at this computer has it in the hand.
  get byItself() { return drive.frame().auto || rivals.mine.phone !== null; },
  // 'me' | 'auto'. „Automodus“ only gives the car to it, start() sets it off.
  setDriver(who) { armed = who === 'auto'; if (armed) finish = null; else if (pilot) own.finish(); },
  // On its way to stand before start/finish. A second finish() stops it right there, gas or brake takes it over at any time.
  get ending() { return !!pilot && !!finish; },
  finish() {
    if (!pilot) return; if (finish) return own.stop();
    finish = createFinish(track); brakeTest = lineTest = null; live.event('runde zu ende');
    if (!rivals.seated()) message('halt', { text: tr('Dein Auto fährt die Runde zu Ende und hält vor Start/Ziel.'), tone: 'info', action: { label: tr('Sofort anhalten'), run: () => own.stop() } });
  },
  start: () => (pilot && finish ? (finish = null, message('halt', null), true) : startPilot()), stop() { if (pilot) { message('halt', null); endScan(tr('Automodus beendet.')); } },
};

function makeLocator(piece = null) {
  locator = track && createLocator(track, piece, { motion: motion ?? DEFAULT_MOTION });
}

// codes: the ring, or null. piece: where the car is, if known.
function use(codes, piece = null) {
  track = codes ? buildTrack(codes) : null;
  makeLocator(piece); trace = track && createTrace(track);
  view.setTrack(track); rivals.setTrack(track); tuning.setTrack(track);
  showTrack();
  document.body.classList.toggle('hastrack', !!track);
  say('');
}

// ---- The page „Strecke“ ----
function showTrack() {
  layTrack($('trackMap'), track);
  $('trackPieces').textContent = track ? track.codes.length : '–'; $('trackLength').textContent = track ? metres() : '–';
  $('trackFit').textContent = motion ? tr('Vollgas {0}', fullSpeed(motion)) : tr('noch nicht gemessen');
  $('scanStart').textContent = track ? tr('Neu scannen') : tr('Strecke scannen'); $('scanStart').classList.toggle('primary', !track);
  $('calibrate').disabled = $('trackClear').disabled = !track; $('trackEmpty').hidden = !!track; $('trackSure').hidden = true;
}
function showJob() {
  const on = !!(scan || calibration); $('trackJob').hidden = !on; $('trackActions').hidden = on; if (!on) return;
  const bar = $('scanBar'), text = jobText(); put($('scanText'), text);
  if (calibration) bar.value = calibration.progress; else if (track && scan.state.phase === 'lap') bar.value = Math.min(1, scan.state.pieces / track.codes.length); else bar.removeAttribute('value');
}
function jobText() {
  if (own.ending) return tr('Automodus: fährt vor Start/Ziel');
  if (pilot) return pilot.laps ? tr('Automodus: Runde {0}, beste {1} s, Grip {2} %', pilot.laps + 1, de(pilot.best), pilot.percent) : tr('Automodus: Einführungsrunde');
  if (calibration) return tr('Kalibrieren: Runde {0} von {1}, {2} %', calibration.lap, calibration.laps, Math.round(calibration.progress * 100));
  const { phase, pieces, lap } = scan.state, hand = drive.frame().auto ? '' : tr(' · du fährst');
  return (phase === 'search' ? tr('Scan: suche Start/Ziel') : tr('Scan: {0} {1}{2}', pieces, pieces === 1 ? tr('Teil') : tr('Teile'), lap > 1 ? tr(', Runde {0}', lap) : '')) + hand;
}
// The scan draws the track piece by piece.
function drawSketch(state) {
  if (state.phase !== 'lap') return;
  if (state.pieces === 1 && sketch.length !== 1) sketch = [0x01]; else if (state.pieces > sketch.length) sketch.push(lastCode ?? 0x02); else return;
  try { layTrack($('trackMap'), buildTrack(sketch), 320); $('trackEmpty').hidden = true; } catch { /* a code the app does not know: the scan reports it */ }
}

// Why nothing can start now, with the way out. true = ready.
function ready() {
  const no = (text, action) => { tell(text, { action, tone: 'warn' }); };
  if (session.state !== 'connected') return no(tr('Verbinde zuerst ein Auto.'), page() === 'cars' ? null : { label: tr('Zu den Autos'), run: () => go('cars') });
  if (!drive.frame().engineOn) return no(tr('Der Motor ist aus.'), { label: tr('Motor einschalten'), run: () => app.engine(true) });
  return true;
}
function startScan() {
  if (!ready()) return;
  scan = createScan({ build: buildTrack }); sketch = []; lastCode = null;
  lastPiece = performance.now(); lastCount = null; piecesSeen = 0; say(''); message('result', null);
  go('track');
  drive.autopilot(SCAN_SPEED);
  showJob();
}
// Ends a scan, a calibration drive or the Automodus. The car rolls out: a sudden stop would lock the wheels.
function endScan(text, more) {
  if (!scan && !calibration && !pilot) return;
  live.event('ende', { what: pilot ? 'auto' : scan ? 'scan' : 'kalibrieren', message: text });
  const drew = !!scan;
  scan = calibration = pilot = brakeTest = lineTest = finish = null;
  drawLine(); message('job', null); showJob(); if (drew) showTrack();
  if (drive.frame().auto) drive.autopilot(0, offTrack.state ? { down: OFF_RATE } : {});
  if (text && more?.quiet) say(text); else if (text) tell(text, more);
}

// Every telemetry packet.
export function trackPacket(t) {
  const at = locator?.packet(t), pose = locator?.pose();
  live.row(recorder.add(t.raw, drive.packet(), pose?.known ? pose : null));
  const now = performance.now() / 1000, gap = packetAt === null ? 0 : Math.min(0.2, now - packetAt); packetAt = now;
  const was = offTrack.state; offTrack.packet(t, gap); if (offTrack.state !== was) showOff();
  if (slide.packet(t, pose, track)) { live.event('rutscht', { piece: pose.piece, s: pose.s, v: pose.v, right: t.accel.right }); drive.spin(); pilot?.slip(pose.piece); tuning.trouble(); }
  brakeTest?.feel(t.accel);
  if (lineTest) { const { steer } = lineTest; lineTest.packet(t.speed, at, gap); if (lineTest.done) endLineTest(); else if (lineTest.steer !== steer) sayLineTest(); }
  if (pose) trace.packet(t, pose, slide.push, now, frame.out);
  if (pose) tuning.packet(pose, slide.push);
  if (at?.entered) {
    let lap;
    if (at.slipped) tuning.trouble();
    if (pilot && at.piece !== null) {
      lap = pilot.piece(at.piece, pieceAt === null ? null : now - pieceAt, now, at.slipped, at.skipped, at.unsure);
      if (at.slipped) live.event('schlupf', { piece: at.piece });
      if (at.skipped.length || at.unsure) live.event('überlesen', { pieces: at.skipped, piece: at.piece, ahead: pose.ahead, v: pose.v });
      if (lap) { live.event('runde', { ...lap, grip: pilot.grip, tune: pilot.tune }); keepGrip(); }
    }
    if (at.skipped.some((k) => track.codes[k] === 0x01)) tuning.startLine(null, null);       // the line was there, but when is not known
    if (at.piece !== null && track.codes[at.piece] === 0x01) tuning.startLine(now, pilot ? lap : undefined);
    pieceAt = now;
  }
  if (pilot || (!scan && !calibration)) return;
  if (t.count !== lastCount) { if (lastCount !== null) piecesSeen++; lastCount = t.count; lastPiece = performance.now(); }
  if (calibration) { if (calibration.packet(now, at)) endCalibration(); return; }
  const state = scan.packet(t), { phase, codes, reason } = state;
  drawSketch(state); if (t.tile) lastCode = t.tile;
  if (phase === 'done') {
    if (!demo.on) settings.set('trackCodes', codes);         // the demo track must not replace the real one
    live.event('strecke', { codes }); use(codes, 1);                                           // start/finish has just been left
    endScan(tr('Fertig: {0} Teile, {1}. Die Runde schließt.', codes.length, metres()), { tone: 'ok', action: { label: tr('Fahren'), run: () => go('drive') } });
  } else if (phase === 'failed') endScan(FAILED[reason], { tone: 'warn', ms: 0 });
}

// ---- Off the track ----
const OFF = { lifted: tr('Dein Auto liegt nicht auf den Rädern.'), code: tr('Dein Auto ist neben der Strecke.'), silence: tr('Dein Auto ist neben der Strecke.'), stale: tr('Dein Auto kommt nicht weiter.'), empty: tr('Der Akku deines Autos ist leer.') };
let goOn = false;                                             // it left the track in Automodus: offer to go on
const goOnAction = { label: tr('Weiterfahren'), run: () => startPilot() };
function showOff() {
  const why = offTrack.state, was = !!pilot;
  { const p = locator?.pose(); live.event(why ? 'neben der Strecke' : 'wieder auf der Strecke', { why, piece: p?.piece, s: p?.s, v: p?.v }); }
  if (!why) { message('off', null); if (goOn && !pilot) message('halt', { text: tr('Dein Auto steht wieder auf der Strecke.'), tone: 'ok', action: goOnAction, close: true }); goOn = false; return; }
  trace?.spoil();
  drive.spin();                                               // gentle gas and full lock, see aids.js
  if (brakeTest?.braking) { brakeTest.fail(); reportBrake(); }
  if (why === 'empty') { if (pilot || calibration) endScan(OFF[why]); }        // not the fault of the track: nothing to learn
  else if (pilot) { const { piece } = locator.pose(); if (piece !== null) { pilot.slip(piece, 0.75); keepGrip(); } tuning.crashed(); endScan(tr('{0} Es hat angehalten und merkt sich die Stelle.', OFF[why])); goOn = true; }
  else if (calibration) endScan(tr('{0} Die Kalibrierung ist abgebrochen.', OFF[why]));
  message('halt', null);
  if (why === 'empty') return message('off', { text: `${OFF[why]} ${tr('Lade es, dann geht es weiter.')}`, tone: 'warn' });
  message('off', { text: `${OFF[why]}${was ? tr(' Stelle es auf die Strecke, dann geht es weiter.') : ''}`, tone: 'warn', action: was ? goOnAction : null });
}

// ---- Automodus ----
function startPilot(straight = false) {
  if (!track) { tell(tr('Scanne zuerst die Strecke.'), { tone: 'warn', action: page() === 'track' ? null : { label: tr('Zur Strecke'), run: () => go('track') } }); return false; }
  if (!ready() || scan || calibration) return false;
  const known = demo.on ? null : learned(cfg, session.name, track, levelKey(cfg, session.name, cfg.pilotLevel));
  pilotLevel = cfg.pilotLevel; pilot = createPilot(track, { level: pilotLevel, motion: motion ?? DEFAULT_MOTION, grip: known, tune: tuning.tune(), straight, across: acrossOf(cfg, session.name) });
  armed = true; goOn = false; for (const k of ['halt', 'result']) message(k, null);
  if (offTrack.state) { offTrack.reset(2.5); showOff(); } else offTrack.reset(2.5);
  pieceAt = null; lastPiece = performance.now();
  drive.autopilot(0.24);
  live.event('auto', { level: cfg.pilotLevel, lapTime: pilot.lapTime });
  drawLine();
  return true;
}
function keepGrip() { if (!demo.on && !lineTest) settings.set('grips', withLearned(cfg, session.name, track, levelKey(cfg, session.name, pilotLevel), pilot.grip)); drawLine(); }
// The line on the road in 3D: what was driven (Analyse, „Farben auf der 3D-Strecke“), else what the Automodus plans.
const drawLine = () => view.drawLine();

// Everything was stopped: by the driver, because the window went away, or because a setting needs it. The page is told
// after the car, so f.auto is off already.
export function trackHalt() { if (pilot) endScan(tr('Automodus angehalten.'), { quiet: true }); else endScan(tr('Abgebrochen.')); }

// ---- What steering does (linetest.js) ----
// Calm laps with a little steering. Then the Automodus knows whether it can drive a racing line with this car.
function startLineTest() {
  if (pilot) endScan(); if (!startPilot()) return; pilotLevel = 'calm'; pilot = createPilot(track, { level: 'calm', motion: motion ?? DEFAULT_MOTION, tune: { ...tuning.tune(), learn: false } }); lineTest = createLineTest(track);
  live.event('messfahrt lenkung'); sayLineTest();
}
function sayLineTest() { const [n, of] = lineTest.progress; message('job', { text: tr('Messfahrt Lenkung: Runde {0} von {1}. Das Auto lenkt abwechselnd etwas nach rechts und links.', n, of), tone: 'info', action: { label: tr('Abbrechen'), run: () => own.stop() } }); }
function endLineTest() {
  const { across, measured, error } = lineTest.result, rows = lineTest.rows; live.event('messfahrt fertig', { across, measured, error, rows }); lineTest = null; message('job', null);
  if (across) settings.set('across', { ...cfg.across, [session.name]: across });
  endScan(across ? tr('Lenkung gemessen: Volle Lenkung verschiebt das Auto um {0} cm. Auf Zügig und Limit fährt der Automodus jetzt die Ideallinie.', de(across, 1)) : tr('Die Lenkung zeigt keine klare Wirkung. Der Automodus bleibt in der Spurmitte.'), { tone: across ? 'ok' : 'warn', ms: 0 });
}

// ---- Brake test (braketest.js) ----
function startBrakeTest() { if (!pilot) startPilot(); if (pilot) { brakeTest = createBrakeTest(track); tell(tr('Bremstest läuft. Das Auto bremst jede Runde stärker.')); } }
function reportBrake() {
  const r = brakeTest.rows.at(-1), n = (v) => number(v, 0, 3);
  live.event('bremstest', { message: tr('Bremsdruck {0} %: {1} m/s² am Auto gemessen, Räder {2} auf {3} cm/s, Schlingern {4} g, {5}', Math.round(r.depth * 100), n(r.decel), r.from, r.to, n(r.sway), r.calm ? 'ruhig' : 'zu viel'), row: r });
  if (!brakeTest.done) return;
  const best = brakeTest.best; brakeTest = null;
  if (best) tuning.change({ bite: best }, tr('Bremstest'));
  tell(best ? tr('Bremstest fertig. Bremsdruck {0} %.', Math.round(best * 100)) : tr('Bremstest fertig, ohne besseren Wert.'), { tone: 'ok' });
}

// ---- Calibration ----
function startCalibration() {
  if (!track || !ready()) return;
  calibration = createCalibration(track);
  lastPiece = performance.now(); lastCount = null; piecesSeen = 0; say('');
  drive.autopilot(calibration.speed);
  showJob();
}
const NOT_FITTED = { few: tr('Zu wenige gleichmäßige Abschnitte gemessen. Fahre die Kalibrierung ohne einzugreifen zu Ende.'), odd: tr('Die Messwerte passen nicht zusammen. Prüfe Strecke und Reifen und kalibriere neu.') };
function endCalibration() {
  const { motion: fit, error, reason } = calibration.result();
  if (reason) return endScan(NOT_FITTED[reason], { tone: 'warn', ms: 0 });
  motion = fit;
  if (!demo.on) settings.set('motion', motion);
  const sensor = locator.pose().sensor; makeLocator(locator.pose().piece); showTrack();
  endScan(tr('Kalibriert: Vollgas hochgerechnet {0}, Streuung {1} %. {2}', fullSpeed(fit), Math.round(error * 100), sensor ? tr('Das Auto misst sein Tempo selbst.') : tr('Dieses Auto meldet kein Tempo, die App schätzt es.')), { tone: 'ok' });
}
// The last minutes as a file. Returns what to tell.
export function saveRecording() {
  if (!recorder.length) return tr('Noch keine Messdaten. Verbinde ein Auto und fahre.');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([recorder.json({ track: track?.codes ?? null, motion })], { type: 'application/json' }));
  a.download = 'carrera-messung.json'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return tr('{0} Pakete gesichert: carrera-messung.json.', recorder.length);
}

// This car for the others, see traffic.js.
function myPlace() { const p = locator.pose(); return { s: p.s, v: p.v, known: p.known, off: !!offTrack.state, gone: offTrack.state === 'lifted' || session.state !== 'connected' }; }

// ---- A phone drives this car (rivals.js, phones.js) ----
// Like in autocar.js: after every stop the thumb must come off the gas, and a silent phone lets the gas go. A resting
// phone holds nothing, so the controls of the computer still work.
const PHONE_SILENT_MS = 400, remote = drive.hand('remote', { remote: true });
let phoneOn = false, phoneLocked = true, phoneHeard = 0;
export function lockPhone() { phoneLocked = true; remote.off(); }
const phoneCar = {
  connected: () => session.state === 'connected' || session.state === 'reconnecting',
  lend: (on) => drive.lend(on),                               // the hands at this computer drive another car
  // In Automodus the car goes on until the phone gives gas or brakes.
  take(on) { if (!pilot) armed = false; if (on !== phoneOn) lockPhone(); phoneOn = on; },
  control(g, s) {
    if (!phoneOn || session.state !== 'connected') return;
    phoneHeard = performance.now(); if (shut) return remote.off(); if (g <= 0) phoneLocked = false;
    if (phoneLocked || scan || calibration) return remote.off();
    if (pilot && Math.abs(g) < 0.02) return;
    if (pilot) endScan();
    if (!g && !s) return remote.off();
    remote.pedal(g); remote.wheel(s);
  },
  finish() { if (pilot && !finish) own.finish(); },
  start() { lockPhone(); if (!pilot || finish) own.start(); },
  stop() { lockPhone(); if (pilot) own.stop(); },
  // For a race, see autocar.js.
  place: () => (track ? myPlace() : { known: false, gone: true, s: 0, v: 0 }), pace(v) { pace = v; }, shut(on) { shut = on; drive.shut(on); }, park(stand) { if (!pilot) startPilot(true); if (pilot) finish = createFinish(track, { stand }); },
  seize() { if (pilot) endScan(); armed = false; phoneLocked = false; }, begin: (straight) => startPilot(straight),
  info() { const l = trace?.laps, p = locator?.pose(); return { v: Math.abs(p?.v ?? frame.out * 1.5) / (p ? 100 : 1), lap: Math.max(1, lapCount()), last: l?.last?.time ?? null, best: l?.best?.time ?? null, off: !offTrack.state ? '' : offTrack.state === 'lifted' ? 'hochgehoben' : offTrack.state === 'stale' ? 'hängt fest' : 'neben der Strecke', auto: !!pilot, ending: own.ending, held: !pilot && !!drive.frame().pedal, locked: phoneLocked, link: session.state === 'connected' }; },      // translated there
};

// Main loop, f: the drive frame.
export function trackTick(dt, f) {
  frame = f; if (phoneOn && !phoneLocked && performance.now() - phoneHeard > PHONE_SILENT_MS) lockPhone();
  const sent = stepOf(f.out, f.auto) / 127;                          // the car gets whole steps only
  locator?.advance(dt, sent, f.sentSteer);
  const lost = offTrack.state; offTrack.advance(dt, locator?.pose().v ?? 0); if (offTrack.state !== lost) showOff();
  const next = locator?.next();
  drive.signal({ slow: !!offTrack.state || pace < Infinity, behind: !!track && tailing(myPlace(), rivals.places(), track.length) });
  drive.ahead(next ? { code: next.code, gap: next.gap / FULL_SPEED_CM_S } : null);
  rivals.tick(dt, track ? myPlace() : null);
  if (armed && !pilot && !f.auto && f.pedal) { armed = false; message('halt', null); }      // gas or brake: the driver has the car
  if (!pilot && !scan && !calibration) return;
  if (pilot) {
    if (!f.auto) { armed = false; return endScan(tr('Du fährst. Der Automodus ist beendet.')); }
    if (brakeTest) {
      const before = brakeTest.rows.length, u = brakeTest.drive(locator.pose(), dt, (motion ?? DEFAULT_MOTION).k);
      if (brakeTest.rows.length > before) reportBrake();
      if (u !== null) { drive.autopilot(Math.max(1e-4, u), { up: pilot.up, down: 40 }); return; }
    }
    const end = finish ? finish.limit(locator.pose(), dt) : Infinity;
    if (end === 0) { endScan(tr('Dein Auto steht vor Start/Ziel.'), { quiet: true }); return shut ? undefined : message('halt', { text: tr('Dein Auto steht vor Start/Ziel.'), tone: 'ok', close: true, action: goOnAction }); }
    const c = pilot.drive(locator.pose(), slide.push, Math.min(end, pace, speedLimit(myPlace(), rivals.places(), track.length))); drive.autopilot(Math.max(1e-4, c.throttle), { ...PILOT_RATES(pilot), steer: lineTest ? lineTest.steer : c.steer });
    return;
  }
  if (calibration) {
    if (!f.auto) return endScan(tr('Kalibrierung abgebrochen, weil du übernommen hast.'), { tone: 'warn' });
    drive.autopilot(calibration.speed); calibration.throttle(sent);
  }
  showJob(); message('job', { text: jobText(), tone: 'info', not: 'track', action: { label: tr('Abbrechen'), run: cancelJob } });
  if (f.auto && performance.now() - lastPiece > NO_PIECE_MS)
    endScan(piecesSeen ? tr('Das Auto liest keine Teile mehr. Stelle es auf die Strecke und versuche es neu.') : tr('Das Auto erkennt kein neues Teil. Stelle es in Fahrtrichtung auf die Strecke und versuche es neu.'), { tone: 'warn', ms: 0 });
}
function cancelJob() { app.haltMine(); endScan(tr('Abgebrochen.')); }

// Commands from this computer (tools/command.mjs): { tune: {...} } | { auto: 'start' | 'stop' | 'finish', level } | { forget: true }.
// Only while the page is visible: a hidden page runs too slowly to steer a car.
function command(c) {
  const answer = (text) => { live.event('befehl', { id: c.id, message: text }); message('remote', { text: `${tr('Fernsteuerung')}: ${text}`, tone: 'info', ms: 3500 }); };
  if (!cfg.remote) return live.event('befehl', { id: c.id, message: tr('abgelehnt, Fernsteuerung ist aus') });
  if (c.auto === 'finish') { rivals.finishTogether(); return answer(tr('die Autos fahren die Runde zu Ende')); }
  if (c.auto === 'stop') { app.stopAll(); message('halt', null); message('result', null); return answer('angehalten'); }
  if (c.brakeTest) { if (document.hidden || session.state !== 'connected' || !track) return answer(tr('Bremstest nicht möglich')); startBrakeTest(); return answer(brakeTest ? tr('Bremstest läuft') : tr('Bremstest nicht gestartet')); }
  if (c.lineTest) { if (document.hidden || session.state !== 'connected' || !track) return answer(tr('Messfahrt nicht möglich')); startLineTest(); return answer(lineTest ? tr('Messfahrt läuft') : tr('Messfahrt nicht gestartet')); }
  if (c.forget) { tuning.change({ ...TUNE }, tr('Fernsteuerung')); pilot?.forget(); rivals.forget(); settings.set('grips', {}); return answer(tr('Gelerntes zurückgesetzt')); }
  if (c.tune) {
    const values = {}; for (const [k, v] of Object.entries(c.tune)) if (k === 'learn') values.learn = !!v; else if (tuning.limits[k] && Number.isFinite(v)) values[k] = Math.max(tuning.limits[k][0], Math.min(tuning.limits[k][1], v));
    if (!Object.keys(values).length) return answer(tr('unbekannte Einstellung')); tuning.change(values, tr('Fernsteuerung')); if (!c.auto) return answer(tuning.words(values));
  }
  if (c.auto === 'start') {
    if (c.level && LEVELS[c.level]) settings.set('pilotLevel', c.level);
    if (document.hidden) return answer(tr('nicht gestartet, die Seite ist verdeckt'));
    if (session.state !== 'connected' || !track) return answer(tr('nicht gestartet, kein Auto verbunden oder keine Strecke'));
    if (scan || calibration) return answer(tr('nicht gestartet, Scan oder Kalibrierung läuft'));
    if (pilot) endScan(); startPilot(); const n = c.all ? rivals.startTogether() : 1; return answer(pilot ? tr('Automodus gestartet, Stufe {0}{1}', { calm: tr('Ruhig'), fast: tr('Zügig'), limit: tr('Limit') }[cfg.pilotLevel], n > 1 ? tr(', {0} Autos', n) : '') : tr('nicht gestartet'));
  }
}

// ---- The simulated car ----
export async function connectDemo() {
  if (session.state !== 'idle') return tell(tr('Trenne zuerst dein Auto.'), { tone: 'warn' });
  demo.on = true; motion = null; showTrack();
  await session.connect();
}

let app = null;
// a: { stopAll(): the emergency stop, moving(): any car drives, haltMine(): only this car, engine(on), startTogether() }
export function initTrackPanel(a) {
  app = a;
  view.init({ own, moving: a.moving, stopAll: a.stopAll, startTogether: a.startTogether });
  rivals.init({ live, mine: phoneCar, me: () => ({ laps: lapCount(), ...myPlace() }), hasTrack: () => track, startRace: () => app.startRace() });
  telemap.init({ changed: drawLine, noTrack: () => !track,
    cars: () => (track ? [{ key: 'me', name: tr('Dein Auto'), colour: rivals.OWN, trace, pose: locator.pose(), out: frame.out }, ...rivals.traces()] : []) });
  live.onCommand(command);
  tuning.init({ live, brakeTest: startBrakeTest, lineTest: startLineTest, across: () => acrossOf(cfg, session.name), forget: () => { pilot?.forget(); rivals.forget(); settings.set('grips', {}); drawLine(); },
    plan: () => pilot?.speedAt ?? null, retune: (v) => { pilot?.retune(v); rivals.retune(); drawLine(); } });
  setInterval(() => { if (page() !== 'track' || !track || scan) return; const p = locator.pose(); layCars($('trackMap'), track, [...rivals.shown(), ...(session.state === 'connected' ? [{ key: 'own', own: true, colour: rivals.OWN, s: p.s, lateral: p.lateral, known: p.known }] : [])]); }, 60);
  onPage((now) => { if (now === 'track' && !scan) layTrack($('trackMap'), track); });
  addEventListener('resize', () => { if (!scan) layTrack($('trackMap'), track); });
  $('scanStart').onclick = startScan; $('calibrate').onclick = startCalibration; $('scanStop').onclick = cancelJob;
  const ask = (on) => { $('trackSure').hidden = !on; $('trackActions').hidden = on; (on ? $('trackKeep') : $('trackClear')).focus({ preventScroll: true }); };
  $('trackClear').onclick = () => ask(true); $('trackKeep').onclick = () => ask(false);
  $('trackGone').onclick = () => { rivals.stopAll(); if (pilot) endScan(); settings.set('trackCodes', null); use(null); ask(false); say(tr('Strecke gelöscht.')); };
  // A new file per connection.
  session.on('state', ({ state, name, info }) => { if (state === 'connected') live.start({ name, info, demo: demo.on, track: track?.codes ?? null, motion, car: cfg.car, aids: cfg.aids, curveSpeed: cfg.curveSpeed, mode: cfg.mode, pilotLevel: cfg.pilotLevel, tune: tuning.tune(), remote: cfg.remote }); });
  session.on('closed', () => rivals.mineGone());
  session.on('lost', () => live.event('verbindung verloren'));
  session.on('closed', () => live.event('getrennt'));
  let broke = false;                                          // the link broke in Automodus: offer to go on
  session.on('lost', () => { broke = !!pilot; endScan(tr('Verbindung verloren, abgebrochen.'), { tone: 'warn', quiet: broke }); });
  session.on('restored', () => { if (broke) message('halt', { text: tr('Dein Auto ist wieder verbunden.'), tone: 'ok', close: true, action: goOnAction }); broke = false; });
  session.on('state', ({ state }) => {
    if (state !== 'idle') return;
    endScan(tr('Verbindung getrennt, abgebrochen.')); offTrack.reset(); goOn = false; for (const k of ['off', 'halt']) message(k, null);
    if (demo.on) { demo.on = false; motion = cfg.motion; use(cfg.trackCodes); }
  });
  motion = cfg.motion;
  let saved = cfg.trackCodes;
  try { if (saved) buildTrack(saved); } catch { saved = null; }
  use(saved);
}
