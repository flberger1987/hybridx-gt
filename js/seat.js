// What the driver at this computer sees, hears and steers: the own car, or another one he sits in (rivals.js, sit). One
// shape for both, for the picture, the display, the sound and the bar over the drive.
import { tr } from './i18n.js';
import { cfg } from './settings.js';
import { drive } from './state.js';
import { carById } from './garage.js';
import * as rivals from './rivals.js';

let own = null;
export const initSeat = (o) => { own = o; };
export const seat = {
  get other() { return rivals.seated(); },                    // null: the own car
  get unit() { return seat.other ?? rivals.mine; },
  get key() { return seat.other?.key ?? 'own'; },
  get car() { return seat.other?.car ?? cfg.car; },
  get name() { return seat.other ? carById(seat.other.car).name : tr('Dein Auto'); },
  // Gears and engine speed exist only for the own car.
  get real() { return !seat.other && cfg.mode === 'real'; },
  get frame() { return seat.other?.auto.frame ?? drive.frame(); },
  get pose() { return seat.other ? seat.other.auto.pose() : own.pose(); },
  get trace() { return seat.other ? seat.other.auto.trace : own.trace; },
  get plan() { return seat.other ? seat.other.auto.plan : own.pilot?.plan ?? null; },
  get push() { return seat.other ? seat.other.auto.push : own.push; },
  get auto() { return seat.other ? seat.other.auto.driving : !!own.pilot; },
  get ending() { return seat.other ? seat.other.auto.ending : own.ending; },
  // Automodus is chosen, running or not.
  get armed() { return seat.other ? seat.other.armed : own.armed; },
  get laps() { return seat.other ? seat.other.auto.laps : own.pilot?.laps ?? 0; },
  get percent() { return seat.other ? seat.other.auto.percent : own.pilot?.percent ?? 0; },
  get linked() { return seat.other ? seat.other.auto.session.state === 'connected' : rivals.mine.info().link; },
  get locked() { return seat.other ? seat.other.auto.deskLocked : drive.frame().gasLocked; },
  start() { if (seat.other) rivals.start(seat.other); else own.start(); },
  // „Ich fahre“: in Automodus the lap is driven to its end first, a second time it stops right there.
  self() { const c = seat.other; if (!c) return own.setDriver('me'); c.armed = false; rivals.finish(c); },
  finish() { if (seat.other) rivals.finish(seat.other); else own.finish(); },
  engine(on) { if (seat.other) seat.other.auto.engine(on); else drive.engine(on); },
};
