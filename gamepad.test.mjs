// Run: node gamepad.test.mjs
import assert from 'node:assert/strict';
import { createPadReader } from './js/gamepad.js';
import { createPads, kindOf } from './js/pads.js';

// A pad snapshot: stick x, right trigger, left trigger, LB, RB.
const pad = ({ x = 0, rt = 0, lt = 0, lb = false, rb = false } = {}) => ({
  axes: [x],
  buttons: [0, 0, 0, 0, { pressed: lb }, { pressed: rb }, { value: lt }, { value: rt }].map((b) => (b === 0 ? { value: 0, pressed: false } : b)),
});
const types = (acts) => acts.map((a) => a.type);

// Nothing pressed: nothing to do, also with no pad at all.
{ const r = createPadReader(); assert.deepEqual(r.read(null), []); assert.deepEqual(r.read(pad()), []); }
// A pad with fewer axes or buttons still reads.
{ const r = createPadReader(); assert.deepEqual(r.read({ axes: [], buttons: [] }), []); }

// Throttle = RT - LT; the pedal is reported every poll while active.
{ const r = createPadReader();
  assert.deepEqual(r.read(pad({ rt: 0.6 })), [{ type: 'pedal', value: 0.6 }]);
  assert.deepEqual(r.read(pad({ rt: 0.6 })), [{ type: 'pedal', value: 0.6 }], 'repeated while held');
  assert.deepEqual(r.read(pad({ lt: 0.5 })), [{ type: 'pedal', value: -0.5 }]);
  assert.deepEqual(r.read(pad({ rt: 1, lt: 0.25 })), [{ type: 'pedal', value: 0.75 }]); }
// Active threshold: a trigger at or below 0.02 is not active.
{ const r = createPadReader(); assert.deepEqual(r.read(pad({ rt: 0.02 })), []); assert.equal(r.read(pad({ rt: 0.03 })).length, 1); }

// Stick dead zone 0.08.
{ const r = createPadReader();
  assert.deepEqual(r.read(pad({ x: 0.079 })), [], 'inside the dead zone: not active');
  assert.deepEqual(r.read(pad({ x: -0.079, rt: 0.5 })), [{ type: 'pedal', value: 0.5 }], 'no wheel inside the dead zone');
  assert.deepEqual(r.read(pad({ x: 0.5 })), [{ type: 'wheel', value: 0.5 }, { type: 'pedal', value: 0 }]); }

// Release: centre + off once after being active, then silence.
{ const r = createPadReader();
  r.read(pad({ rt: 1 }));
  assert.deepEqual(types(r.read(pad())), ['centre', 'off']);
  assert.deepEqual(r.read(pad()), [], 'only once');
  r.read(pad({ rt: 1 })); assert.deepEqual(types(r.read(null)), ['centre', 'off'], 'pad unplugged while active');
  assert.deepEqual(r.read(null), []); }

// A centred stick lets go of the wheel once, so tilt keeps steering; the pedal goes on.
{ const r = createPadReader();
  r.read(pad({ x: 0.7, rt: 1 }));
  assert.deepEqual(r.read(pad({ x: 0, rt: 1 })), [{ type: 'centre' }, { type: 'pedal', value: 1 }]);
  assert.deepEqual(r.read(pad({ x: 0, rt: 1 })), [{ type: 'pedal', value: 1 }], 'centre only once');
  assert.deepEqual(r.read(pad({ x: -0.7, rt: 1 })), [{ type: 'wheel', value: -0.7 }, { type: 'pedal', value: 1 }]); }
// Without ever steering there is no centre while only the trigger is held.
{ const r = createPadReader(); assert.deepEqual(types(r.read(pad({ rt: 1 }))), ['pedal']); }

// Shift: edges on press only, not while held, both buttons independent.
{ const r = createPadReader();
  assert.deepEqual(r.read(pad({ rb: true })), [{ type: 'shift', dir: +1 }]);
  assert.deepEqual(r.read(pad({ rb: true })), [], 'held');
  assert.deepEqual(r.read(pad()), []);
  assert.deepEqual(r.read(pad({ lb: true })), [{ type: 'shift', dir: -1 }]);
  assert.deepEqual(r.read(pad({ lb: true, rb: true })), [{ type: 'shift', dir: +1 }], 'rb is a new press, lb is still held');
  r.read(pad());
  assert.deepEqual(r.read(pad({ lb: true, rb: true })), [{ type: 'shift', dir: +1 }, { type: 'shift', dir: -1 }]); }
// A shift edge comes before the hand actions of the same poll.
{ const r = createPadReader(); assert.deepEqual(types(r.read(pad({ rb: true, rt: 1 }))), ['shift', 'pedal']); }

// Hold after a hard stop: nothing until the pad is let go, then it drives again.
{ const r = createPadReader();
  r.read(pad({ rt: 1 })); r.hold();
  assert.deepEqual(r.read(pad({ rt: 1 })), [], 'trigger still pulled after the stop');
  assert.deepEqual(r.read(pad({ x: 0.9, rt: 1 })), []);
  assert.deepEqual(r.read(pad()), [], 'let go: the latch opens, nothing to release (the stop cleared it)');
  assert.deepEqual(r.read(pad({ rt: 1 })), [{ type: 'pedal', value: 1 }]); }
// While held, shifts are not taken but the button state is followed (no phantom edge afterwards).
{ const r = createPadReader(); r.hold();
  assert.deepEqual(r.read(pad({ rb: true, rt: 1 })), []);
  assert.deepEqual(r.read(pad({ rb: true })), [], 'let go of the triggers; the latch opens');
  assert.deepEqual(r.read(pad({ rb: true })), [], 'rb was already down'); }
// No pad: the latch stays until a pad shows up inactive.
{ const r = createPadReader(); r.hold(); r.read(null); assert.deepEqual(r.read(pad({ rt: 1 })), [], 'still held'); }

// Blocked (a menu is open): nothing, and the pad forgets it was active (no release later).
{ const r = createPadReader();
  r.read(pad({ rt: 1, x: 0.5 }));
  assert.deepEqual(r.read(pad({ rt: 1, x: 0.5 }), { blocked: true }), []);
  assert.deepEqual(r.read(pad(), { blocked: true }), []);
  assert.deepEqual(r.read(pad()), [], 'no release: the stop already cleared the hand');
  assert.deepEqual(r.read(pad({ rb: true }), { blocked: true }), [], 'no shift while blocked');
  assert.deepEqual(r.read(pad({ rb: true })), [], 'and no edge when the menu closes with the button down');
  // After the menu the stick steers again from scratch.
  assert.deepEqual(r.read(pad({ x: 0.5 })), [{ type: 'wheel', value: 0.5 }, { type: 'pedal', value: 0 }]); }

// X and B shift as well, like in most racing games.
{ const r = createPadReader(), b = (i) => { const p = pad(); p.buttons[i] = { value: 1, pressed: true }; return p; }; assert.deepEqual(r.read(b(1)), [{ type: 'shift', dir: +1 }]); r.read(pad()); assert.deepEqual(r.read(b(2)), [{ type: 'shift', dir: -1 }]); }

// ---- All controllers (pads.js) ----
assert.deepEqual(['Xbox 360 Controller (XInput STANDARD GAMEPAD)', 'DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)', 'Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 09cc)', 'Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)', '8BitDo Ultimate Wireless', 'USB Gamepad'].map(kindOf), ['Xbox', 'DualSense', 'PlayStation', 'Switch', '8BitDo', null]);
{ const all = createPads(), snap = (index, o = {}, id = 'Xbox') => ({ id, index, connected: true, axes: [o.x ?? 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ value: o[i] ?? 0, pressed: (o[i] ?? 0) > 0.5 })) });
  assert.deepEqual(all.see([null, null]).joined, []); let r = all.see([snap(0), null, snap(2)]); assert.deepEqual(r.joined.map((e) => [e.id, e.name]), [['g0', 'Xbox-Controller'], ['g2', 'Xbox-Controller 2']]); assert.equal(all.see([snap(0), null, snap(2)]).joined.length, 0);
  all.see([snap(0, { 7: 0.8, 6: 0.2, x: -1 }), null, snap(2, { 9: 1, 14: 1 })]); const [a, b] = all.list; assert.deepEqual(all.sticks(a), { gas: 0.8 - 0.2, steer: -1 }); assert.deepEqual(all.pressed(b), ['auto', 'prev']); assert.deepEqual(all.pressed(b), [], 'once per press'); assert.deepEqual(all.sticks(b), { gas: 0, steer: 0 });
  r = all.see([null, null, snap(2)]); assert.deepEqual(r.left.map((e) => e.id), ['g0']); r = all.see([snap(0), null, snap(2)]); assert.equal(r.joined[0].name, 'Xbox-Controller', 'the free number again'); all.rumble(a, 1, 1, 100); }

console.log('gamepad tests passed');
