// Small parts that sit on a panel: buttons, rotary switches, toggles, screws, vents. The panel is the plane z = 0 of the
// kit's current frame and looks to -z; x to the driver's left, y up. Metres, prints in millimetres.
import { knob, turned, rbox, plate, pipe, roundRect, soften } from './kit.js';
import { SKIN, CAP, FONT } from './skin.js';

export const INK = '#c9cdd2';
const RING = { red: 0x7a2523, amber: 0x876020, green: 0x2b5746, blue: 0x2a4a6b, white: 0x73757a };           // lit rings, turned down
const cap = (c, extra) => ({ c: CAP[c] ?? c, r: 0.46, ...extra });
// Print: text of a given height of its capitals in mm.
export const print = (g, t, x, y, capital = 2.6, colour = INK, w = 600) => { g.font = FONT(capital / 0.7, w); g.fillStyle = colour; g.fillText(t, x, y); };
export const label = (kit, t, x, y, z = -0.0002, capital = 2.6, colour = INK) => kit.sign(x, y, z, Math.max(0.012, t.length * capital * 0.00072 + 0.004), capital * 0.0017, (g) => print(g, t, 0, 0.2, capital, colour));

// Hexagon socket screw.
export function screw(kit, x, y, r = 0.0032, skin = SKIN.black, z = 0) {
  kit.add(knob(r, r * 0.9, r * 0.18, 14), skin, { at: [x, y, z] }); kit.add(knob(r * 0.52, 0.0002, 0, 6), SKIN.hole, { at: [x, y, z - r * 0.9] });
}
// Push button: ring, gap, cap with a shallow hollow for the finger.
export function button(kit, x, y, colour, text, { r = 0.0062, ring = null, below = true, capital = 3.2 } = {}) {
  const R = r + 0.0022;
  kit.add(turned([[R + 0.0006, 0], [R + 0.0006, -0.0016], [R, -0.0032], [r + 0.0009, -0.0036], [r + 0.0006, -0.003], [r + 0.0006, -0.0008]], 22), ring ? { c: RING[ring], r: 0.45, glow: 0.12 } : SKIN.black, { at: [x, y, 0] });
  kit.add(turned([[r, -0.0004], [r, -0.0052], [r - 0.0004, -0.006], [r - 0.0014, -0.0063], [r * 0.45, -0.0058], [0.00001, -0.0056]], 22), cap(colour), { at: [x, y, 0] });
  if (text) label(kit, text, x, y + (below ? -1 : 1) * (R + 0.0045), -0.0002, capital);
}
// Rotary switch with a printed scale. steps: positions, at: the one it stands on, 1 = first.
export function rotary(kit, x, y, text, { r = 0.0115, steps = 12, at = 4, colour = 'black', span = 300, numbers = true, capital = 3.2, below = true } = {}) {
  const deg = (i) => (-span / 2 + span * (i - 1) / (steps - 1)) * Math.PI / 180, R = r * 1000 + 3, size = (R + 5) * 2 / 1000;
  kit.sign(x, y, -0.0002, size, size, (g) => {
    g.strokeStyle = INK; g.lineWidth = 0.35; for (let i = 1; i <= steps; i++) { const a = deg(i); g.beginPath(); g.moveTo(Math.sin(a) * (R - 1.4), -Math.cos(a) * (R - 1.4)); g.lineTo(Math.sin(a) * R, -Math.cos(a) * R); g.stroke(); if (numbers) print(g, String(i), Math.sin(a) * (R + 2.2), -Math.cos(a) * (R + 2.2), 1.7); }
  });
  kit.add(knob(r, 0.004, 0.0008, 26), SKIN.black, { at: [x, y, 0] });
  const a = -deg(at), wavy = (q) => 1 + 0.055 * Math.cos(q * 9);
  kit.add(turned([[r * 0.84, -0.003], [r * 0.82, -0.0125], [r * 0.74, -0.0142], [r * 0.5, -0.0145], [0.00001, -0.0145]], 54, (q, u) => (u < 0.7 ? wavy(q) : 1)), colour === 'black' ? SKIN.plastic : cap(colour), { at: [x, y, 0], turn: [0, 0, a] });
  kit.add(rbox(0.0013, r * 0.66, 0.0006, 0.0002, 1), { c: 0xd8dade, r: 0.6, glow: 0.08 }, { at: [x - Math.sin(a) * r * 0.42, y + Math.cos(a) * r * 0.42, -0.0146], turn: [0, 0, a] });
  if (text) label(kit, text, x, y + (below ? -1 : 1) * (r + (numbers ? 0.0098 : 0.0075)), -0.0002, capital);
}
// Thumb wheel: a knurled roller, half sunk in the plate. turn: angle of its axis in the plate.
export function roller(kit, x, y, turn = 0, colour = 'black') {
  kit.within({ at: [x, y, 0], turn: [0, 0, turn] }, () => {
    kit.add(rbox(0.021, 0.0165, 0.004, 0.002), SKIN.black, { at: [0, 0, -0.001] });
    kit.add(turned([[0.0062, 0.0058], [0.0072, 0.005], [0.0072, -0.005], [0.0062, -0.0058], [0.00001, -0.0058]], 60, (a) => 1 + 0.035 * Math.cos(a * 20)), colour === 'black' ? SKIN.rubber : cap(colour), { at: [0, 0, -0.0035], turn: [0, Math.PI / 2, 0] });
  });
}
// Lit key like those of keypads for racing cars: dark cap, symbol or word, a status line that is on or off.
export function key(kit, x, y, text, { on = null, w = 0.0205, h = 0.0205, capital = 3.2, colour = INK } = {}) {
  kit.add(rbox(w + 0.002, h + 0.002, 0.003, 0.0022, 1), SKIN.shell, { at: [x, y, -0.0004] }); kit.add(rbox(w, h, 0.008, 0.0024, 1), { c: 0x26272a, r: 0.7, s: 'rubber' }, { at: [x, y, -0.003] });
  const lines = text.split('\n');
  kit.sign(x, y, -0.00712, w - 0.002, h - 0.002, (g) => lines.forEach((t, i) => print(g, t, 0, (i - (lines.length - 1) / 2) * (capital + 1.5) + 1.2, capital, colour)));
  kit.add(rbox(w * 0.5, 0.0013, 0.0006, 0.0003, 1), on ? { c: CAP[on], r: 0.5, glow: 0.75 } : { c: 0x3a3c40, r: 0.5 }, { at: [x, y + h * 0.33, -0.0071] });
}
// Toggle switch, with a red guard over it if it must not be hit by accident.
export function toggle(kit, x, y, text, { up = true, guard = false } = {}) {
  kit.add(knob(0.0062, 0.0022, 0.0006, 6), SKIN.steel, { at: [x, y, 0] }); kit.add(knob(0.0042, 0.0042, 0.0008, 16), SKIN.steel, { at: [x, y, 0] });
  kit.add(turned([[0.0016, 0], [0.0019, -0.008], [0.0026, -0.0165], [0.0021, -0.0185], [0.00001, -0.019]], 14), SKIN.alu, { at: [x, y, -0.003], turn: [up ? 0.42 : -0.42, 0, 0] });
  if (guard) { kit.add(plate(soften([[0, 0.0145], [0.0125, 0.0145], [0.0195, 0.0085], [0.0195, -0.004], [0.0115, -0.0135], [0, -0.0135], [0, 0.0145], [0.0125, 0.0145]], 0.0028), 0.0156, 0.0012), cap('red', { r: 0.42 }), { at: [x - 0.0078, y, 0], turn: [0, Math.PI / 2, 0] }); kit.add(rbox(0.019, 0.031, 0.002, 0.001), SKIN.black, { at: [x, y, 0] }); return void (text && label(kit, text, x, y - 0.0198, -0.0002, 3.2)); }
  if (text) label(kit, text, x, y - 0.0148, -0.0002, 3.2);
}
// Air vent in a slot: frame, dark hole, slats.
export function vent(kit, x, y, w, h, { slats = 3, tilt = 0.5 } = {}) {
  kit.add(plate(roundRect(w + 0.007, h + 0.007, 0.005), 0.003, 0.0008, [roundRect(w, h, 0.003)]), SKIN.shell, { at: [x, y, -0.002] }); kit.add(rbox(w, h, 0.001), SKIN.hole, { at: [x, y, 0.001] });
  for (let i = 0; i < slats; i++) kit.add(rbox(w, 0.0016, 0.011, 0.0006, 1), SKIN.plastic, { at: [x, y + h * ((i + 1) / (slats + 1) - 0.5), 0.0015], turn: [tilt, 0, 0] }, { shade: 0.7 });
}
export function roundVent(kit, x, y, r) {
  kit.add(turned([[r + 0.005, 0.002], [r + 0.005, -0.004], [r + 0.0035, -0.0062], [r + 0.0008, -0.006], [r, -0.004], [r, 0.02]], 36), SKIN.shell, { at: [x, y, 0] }); kit.add(knob(r, 0.001, 0, 30), SKIN.hole, { at: [x, y, 0.018] });
  for (const k of [-0.6, -0.2, 0.2, 0.6]) kit.add(rbox(2 * r * Math.sqrt(1 - k * k), 0.0016, 0.013, 0.0006, 1), SKIN.plastic, { at: [x, y + k * r, 0.002], turn: [0.35, 0, 0] }, { shade: 0.7 }); kit.add(rbox(0.0018, 2 * r, 0.008, 0.0006, 1), SKIN.plastic, { at: [x, y, 0.009] }, { shade: 0.6 });
}
// Cables in a braided sleeve with ties.
export function loom(kit, pts, r = 0.0055, ties = 5) {
  kit.add(pipe(pts, r, { segs: 40, sides: 10 }), SKIN.cable);
  const g = pipe(pts, r + 0.0011, { segs: 100, sides: 10 }), at = g.attributes.position; g.dispose();
  for (let i = 1; i <= ties; i++) { const k = Math.round(i / (ties + 1) * 100) * 11, a = [0, 1, 2].map((q) => at.array[(k) * 3 + q]), b = [0, 1, 2].map((q) => at.array[(k + 5) * 3 + q]), c = a.map((v, q) => (v + b[q]) / 2), n = [0, 1, 2].map((q) => at.array[(k + 11) * 3 + q] - a[q]), l = Math.hypot(...n) || 1; kit.add(pipe([c.map((v, q) => v - n[q] / l * 0.0016), c.map((v, q) => v + n[q] / l * 0.0016)], r + 0.001, { segs: 2, sides: 12 }), SKIN.tie); }
}
