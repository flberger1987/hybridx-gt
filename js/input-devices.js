// ---- Keyboard: arrows / WASD, Space = stop, Q / E = shift. Controllers: see pads.js ----
import { $, drive } from './state.js';
import { createPads } from './pads.js';
import * as rivals from './rivals.js';
import { seat } from './seat.js';
import { gearbox } from './gearbox-dom.js';
import { page } from './router.js';

const kb = drive.hand('keys'), handOf = (e) => drive.hand(e.n === 1 ? 'pad' : `pad${e.n}`);
// Arrow keys and a gamepad stick are centred when let go, also in realistic mode: say 0, then let go.
const centre = (hand) => { hand.wheel(0); hand.wheel(null); };

export const keys = new Set();   // held directions; the hard stop clears it
const KEYMAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
function keyState(dir) {
  if (dir === 'up' || dir === 'down') {
    if (keys.has('up') || keys.has('down')) kb.pedal((keys.has('up') ? 1 : 0) - (keys.has('down') ? 1 : 0)); else kb.pedal(null);
  } else if (keys.has('left') || keys.has('right')) kb.wheel((keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0));
  else centre(kb);
}

export const pads = createPads();
let holding = false;                   // before the first controller is seen
// A hard stop clears the hands, but a polled trigger that is still pulled would report again 20 ms later.
// pulled: only one that is pulled right now, for a change of cars.
export const holdPad = ({ pulled = false } = {}) => { if (!pulled) holding = true; for (const e of pads.list) { const s = pads.sticks(e); if (!pulled || s.gas || s.steer) e.reader.hold(); } };
let onButton = () => {};
// fn(what, controller, its car or null): the buttons that do something besides driving, see pads.js.
export const onPadButton = (fn) => { onButton = fn; };
// Polled from the main loop.
export function pollGamepad() {
  const { joined, left } = pads.see(navigator.getGamepads?.());
  for (const e of left) { act(e, e.reader.read(null)); rivals.padLeft(e); }
  for (const e of joined) { if (holding) e.reader.hold(); rivals.padJoined(e); }
  if (pads.list.length) holding = false;
  for (const e of pads.list) {
    const u = rivals.drivenBy(e.id);
    // Two for one car would not get along: the first without a car of its own has the seat at this computer.
    if (u) { const { gas, steer } = pads.sticks(e); u.control(gas, steer); act(e, e.reader.read(null)); }
    else act(e, e.reader.read(pads.list.find((q) => !rivals.drivenBy(q.id)) === e ? e.pad : null, { blocked: page() !== 'drive' }));
    for (const what of pads.pressed(e)) onButton(what, e, u ?? null);
  }
}
function act(e, actions) {
  const hand = handOf(e);
  for (const a of actions) {
    if (a.type === 'shift') { if (!seat.other) gearbox.shift(a.dir, $(a.dir > 0 ? 'shiftUp' : 'shiftDown')); }
    else if (a.type === 'centre') centre(hand);
    else if (a.type === 'off') hand.off();
    else hand[a.type](a.value);
  }
}

// Space stops everything, on every page. In the box it still presses the button in focus while nothing drives, but never
// one that sets a car off (data-starts): a second Space after a stop must not start again.
// The other keys drive only on the page „Fahrt“; elsewhere the arrows scroll.
export function initKeyboard({ stop, moving }) {
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') {
      const at = e.target.closest?.('button, a, select, input, summary');
      if (at && page() !== 'drive' && !moving() && !at.closest('[data-starts]')) return;
      e.preventDefault(); if (!e.repeat) stop(); return;
    }
    if (page() !== 'drive' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.code === 'KeyE' && !e.repeat) return gearbox.shift(+1, $('shiftUp'));
    if (e.code === 'KeyQ' && !e.repeat) return gearbox.shift(-1, $('shiftDown'));
    const d = KEYMAP[e.code];
    if (d) { e.preventDefault(); keys.add(d); keyState(d); $('keysHint').classList.add('seen'); }
  });
  addEventListener('keyup', (e) => { const d = KEYMAP[e.code]; if (d) { keys.delete(d); keyState(d); } });
}
