// A car next to the driver's own: its own Bluetooth link, place, off-track watch and autopilot. It drives by itself, or
// somebody drives it with the driving aids of the app: a phone (phones.js) or the driver at this computer (rivals.js, sit).
// No DOM. The page calls tick() in its loop and gives the other cars to keep away from.
import { stepOf } from '../protocol.js';
import { createCarSession } from './car-session.js';
import { createDrive } from './drive.js';
import { createLocator, FULL_SPEED_CM_S } from './locate.js';
import { createTrace } from './trace.js';
import { createOffTrack } from './offtrack.js';
import { createPilot } from './pilot.js';
import { createSlideWatch } from './slide.js';
import { DEFAULT_MOTION } from './motion.js';
import { DEFAULTS } from './settings.js';
import { speedLimit, tailing } from './traffic.js';
import { createFinish } from './finish.js';

export const OFF_RATE = 1.2;           // 1/s: beside the track it stops sooner than gently, there is no lane to keep
const SILENT_MS = 400;                 // no word from who drives it for this long: gas off

export const PILOT_RATES = (pilot) => ({ up: pilot.up, down: pilot.down });

// across(): how far steering moves it, see linetest.js. learned(): the grip this car has learned on this track in an earlier drive, or null.
// onEvent(name, data): 'state', 'lap', 'off', 'back', 'slide', 'learned', 'home' (it stands before start/finish after finish()).
export function createAutoCar({ transport, track, level = 'calm', clock, tune = () => null, learned = () => null, across = () => null, now = () => performance.now(), onEvent = () => {} }) {
  const own = { ...DEFAULTS, mode: 'arcade', track: true, trackCodes: null }, drive = createDrive({ cfg: own, now });
  const session = createCarSession({ transport, getPacket: () => drive.packet(), ...(clock ? { clock } : {}) });
  drive.on('bytes', () => session.pump());
  let info = null, locator = createLocator(track), off = createOffTrack(), pilot = null, finish = null, pieceAt = null, packetAt = null, id = null, lap = 0, crossed = 0, last = null, best = null, lapAt = null, trace = createTrace(track);
  let pace = Infinity, shut = false;     // for a race (race.js): a speed limit, and no hand counts
  // Who may drive it. on: this one has it in the hand. locked: the thumb must come off the gas first, after every stop.
  const by = Object.fromEntries(['phone', 'desk'].map((who) => [who, { hand: drive.hand(who), on: false, locked: true, heard: 0 }]));
  const manual = () => by.phone.on || by.desk.on, letGo = () => { for (const h of Object.values(by)) { h.hand.off(); h.locked = true; } };
  const slide = createSlideWatch();

  session.on('state', (s) => { id = s.id ?? s.name ?? id; info = s.info ?? info; if (s.state !== 'connected') { pilot = finish = null; letGo(); if (s.state === 'idle') drive.halt('link', { now: true }); } onEvent('state', s); });
  session.on('lost', () => { pilot = null; letGo(); drive.linkLost(); });
  session.on('telemetry', (t) => {
    const at = locator.packet(t), pose = locator.pose(), time = now() / 1000, gap = packetAt === null ? 0 : Math.min(0.2, time - packetAt); packetAt = time;
    drive.tile(t.tile); trace.packet(t, pose, slide.push, time, drive.frame().out);
    const was = off.state; off.packet(t, gap); if (off.state !== was) changed();
    if (slide.packet(t, pose, track)) { if (pilot) { pilot.slip(pose.piece); onEvent('slide', pose); } else if (manual()) drive.spin(); }
    if (!at.entered) return;
    if (at.skipped.some((k) => track.codes[k] === 0x01)) { crossed++; lapAt = null; }       // the line was there, but when is not known
    if (at.piece !== null && track.codes[at.piece] === 0x01) { crossed++; if (lapAt !== null) { lap++; last = time - lapAt; best = Math.min(best ?? Infinity, last); onEvent('lap', { laps: lap, time: last }); } lapAt = time; }
    if (pilot && at.piece !== null && pilot.piece(at.piece, pieceAt === null ? null : time - pieceAt, time, at.slipped, at.skipped, at.unsure)) onEvent('learned', { grip: pilot.grip });
    pieceAt = time;
  });
  // Off the track: slow down, learn the place, wait for the driver to put the car back and start it again.
  function changed() {
    if (off.state) { const { piece } = locator.pose(); if (pilot && piece !== null && off.state !== 'empty') { pilot.slip(piece, 0.75); onEvent('learned', { grip: pilot.grip }); } pilot = finish = null; lapAt = null; trace.spoil(); if (manual()) drive.spin(); drive.autopilot(0, { down: OFF_RATE }); onEvent('off', { why: off.state }); } else onEvent('back', {});
  }
  const api = {
    session, get id() { return id; }, get info() { return info; }, get driving() { return pilot !== null; }, get ending() { return pilot !== null && finish !== null; }, get off() { return off.state; }, get level() { return level; },
    get locked() { return by.phone.locked; }, get deskLocked() { return by.desk.locked; }, get trace() { return trace; }, get aids() { return own.aids; },
    // crossed: how often it came over start/finish since start(), for the order on the road.
    get laps() { return lap; }, get crossed() { return crossed; }, get last() { return last; }, get best() { return best; }, get lapNow() { return lapAt === null ? null : now() / 1000 - lapAt; }, resetLaps() { lap = 0; last = best = null; },
    // For the picture and the display of who sits in it. held: somebody is on the pedals right now.
    get frame() { return drive.frame(); }, get push() { return slide.push; }, get plan() { return pilot?.plan ?? null; }, get percent() { return pilot?.percent ?? null; }, get held() { return !pilot && !!drive.frame().pedal; },
    engine(on) { if (!on) pilot = finish = null; drive.engine(on); },
    pose: () => locator.pose(),
    // For traffic.js.
    get place() { const p = locator.pose(); return { s: p.s, v: p.v, known: p.known, off: !!off.state, gone: off.state === 'lifted' || session.state !== 'connected' }; },
    get out() { return drive.frame().out; }, get steer() { return drive.frame().sentSteer; },
    setLevel(l) { if (l === level) return; level = l; if (pilot) pilot = createPilot(track, { level, motion: DEFAULT_MOTION, grip: learned(), tune: tune(), across: across() }); },
    setLamps({ lights, raceLights, blink }) { Object.assign(own, { lights, raceLights, blink }); drive.setCfg(own); },
    retune() { pilot?.retune(tune()); }, forget() { pilot?.forget(); }, get grip() { return pilot?.grip ?? null; },
    setTrack(t) { api.stop(); track = t; locator = createLocator(track); lap = 0; last = best = lapAt = null; trace = createTrace(track); },
    // Somebody takes the car in the hand or gives it back. In Automodus it goes on until gas or brake comes. Driven by hand it
    // stops when it is given back. locked: a thumb may be on the gas already, it must come off first.
    setManual(on, who = 'phone', lock = true) { const h = by[who]; h.on = on; h.locked = lock; h.heard = now(); h.hand.off(); },
    // Driving aids for who drives it by hand, see aids.js.
    setAids(aids, curveSpeed = own.curveSpeed) { own.aids = aids; own.curveSpeed = curveSpeed; drive.setCfg(own); },
    // All the time: gas -1..1, steer -1..1. Gas or brake takes the car from the autopilot. Hands at rest hold nothing, so
    // phone and computer do not get in each other's way.
    control(gas, steer, who = 'phone') {
      const h = by[who]; if (!h.on || session.state !== 'connected') return;
      h.heard = now(); if (shut) return h.hand.off(); const g = Math.max(-1, Math.min(1, +gas || 0)), w = Math.max(-1, Math.min(1, +steer || 0));
      if (g <= 0) h.locked = false;
      if (h.locked) return h.hand.off();
      if (pilot && Math.abs(g) < 0.02) return;
      if (pilot) { pilot = finish = null; lapAt = null; }
      if (!g && !w) return h.hand.off();
      h.hand.pedal(g || null); h.hand.wheel(w);
    },
    start(straight = false) {
      if (session.state !== 'connected') return false; finish = null; letGo();
      pilot = createPilot(track, { level, motion: DEFAULT_MOTION, grip: learned(), tune: tune(), across: across(), straight }); off.reset(2.5); pieceAt = lapAt = null; lap = crossed = 0; last = best = null; trace.spoil(); drive.autopilot(0.24);
      return true;
    },
    // Drives the lap to its end and stands before start/finish. goOn() calls it off.
    finish() { if (pilot) finish ??= createFinish(track); }, park(stand) { if (!pilot) api.start(true); if (pilot) finish = createFinish(track, { stand }); },
    // For a race. seize(): the Automodus ends and the hands have the car, with the gas they give already.
    pace(v) { pace = v; }, shut(on) { shut = on; drive.shut(on); }, seize() { if (pilot) { pilot = finish = null; drive.autopilot(0); } lapAt = null; for (const h of Object.values(by)) h.locked = false; }, goOn() { finish = null; },
    stop() { if (pilot) { pilot = finish = null; drive.autopilot(0); } letGo(); lapAt = null; trace.spoil(); },
    // The emergency stop: it rolls out gently (drive.js). now: at once, when the page goes to sleep.
    halt(now = false) { pilot = finish = null; lapAt = null; letGo(); trace.spoil(); drive.halt('stop', { now }); },
    get rolling() { return Math.abs(drive.frame().out) > 0.01; },
    // others: the places of all other cars.
    tick(dt, others) {
      drive.signal({ slow: !!off.state || pace < Infinity, behind: tailing(api.place, others, track.length) }); const f = drive.tick(dt); locator.advance(dt, stepOf(f.out, f.auto) / 127, f.sentSteer);
      const was = off.state; off.advance(dt, locator.pose().v); if (off.state !== was) changed();
      for (const h of Object.values(by)) if (h.on && !h.locked && now() - h.heard > SILENT_MS) { h.hand.off(); h.locked = true; }
      if (manual() && !pilot) { const next = locator.next(); drive.ahead(next ? { code: next.code, gap: next.gap / FULL_SPEED_CM_S } : null); }
      if (!pilot) return;
      const end = finish ? finish.limit(locator.pose(), dt) : Infinity; if (end === 0) { api.stop(); return onEvent('home', {}); }
      const c = pilot.drive(locator.pose(), slide.push, Math.min(end, pace, speedLimit(api.place, others, track.length)));
      // Behind a car it must be able to stop: 0 would end the autopilot, so the smallest value stands for standing still.
      drive.autopilot(Math.max(1e-4, c.throttle), { ...PILOT_RATES(pilot), steer: c.steer });
    },
    // Nobody calls tick() for a car that was taken off the list: it rolls out by itself, then the link goes.
    async close() { api.halt(); for (let i = 0; i < 150 && drive.stopping && session.state === 'connected'; i++) { drive.tick(0.02); await new Promise((done) => setTimeout(done, 20)); } return session.disconnect(); },
  };
  return api;
}
