// The steering wheel in its own plane: x to the driver's left, y up, z away from the driver, front near z = 0.
import * as THREE from '../../vendor/three.min.js';
import { createKit, sweep, plate, mirrored, rbox, knob, turned, soften, roundRect } from './kit.js';
import { SKIN } from './skin.js';
import { button, rotary, roller, screw, print, label, INK } from './parts.js';

// The ends of the grips go behind the plate.
const tuck = ({ grip, closed }) => grip.map(([x, y0]) => [x, y0 * (y0 > 0 ? 0.91 : 0.95)]).map(([x, y], i) => (i === 0 || (!closed && i === grip.length - 1) ? [x - 0.012, y - Math.sign(y) * 0.007, 0.0085] : [x, y, 0.002]));

export function buildWheel(atlas, make) {
  const W = make.wheel, kit = createKit(atlas), { add } = kit, front = -0.004;
  // Plate of lacquered carbon, behind it the box with the electronics.
  add(plate(mirrored(W.plate, W.corner), 0.006, 0.0012), SKIN.carbon, { at: [0, 0, front] }, { block: true });
  add(rbox(0.136, 0.108, 0.024, 0.006), SKIN.black, { at: [0, -0.02, 0.0145] }, { block: true });
  for (const s of [-1, 1]) kit.within({ size: [s, 1, 1] }, () => {
    // Grip: suede around a shaped core, thicker for the palm, flutes for the fingers at the back.
    const end = (u) => Math.min(1, Math.sqrt(Math.max(0, 1 - (1 - Math.min(1, u / 0.045)) ** 2)) + 0.02), swell = (u) => 1 + 0.1 * Math.exp(-(((u - 0.24) / 0.1) ** 2)) + 0.07 * Math.exp(-(((u - 0.62) / 0.2) ** 2));
    const g = sweep(tuck(W), 72, 18, (u, a) => { const k = swell(u) * end(u) * (W.closed ? 1 : end(1 - u)), flute = Math.sin(a) > 0 && u > 0.2 && u < 0.8 ? 1 - 0.07 * Math.sin(a) * (0.5 + 0.5 * Math.cos((u - 0.2) / 0.6 * 8 * Math.PI)) : 1; const flat = Math.min(1, u / 0.17, W.closed ? 1 : (1 - u) / 0.17), s = flat * flat * (3 - 2 * flat); return [0.0146 * k * (0.8 + 0.2 * s), 0.0166 * k * flute * (0.42 + 0.58 * s)]; }, { up: [0, 0, 1], square: 2.35 });
    const P = g.attributes.position.array.slice(), Q = g.attributes.normal.array.slice(), row = 19;
    add(g, { ...SKIN.suede, c: W.gripColour ?? SKIN.suede.c }, {}, { block: true });
    // Seam with crossed stitches on the inner side.
    const v = (A, i, k) => new THREE.Vector3().fromArray(A, (i * row + k) * 3), last = W.closed ? 70 : 64;
    for (let i = 8; i < last; i++) for (const lean of [0.5, -0.5]) {
      const p = v(P, i, 11), n = v(Q, i, 11), t = v(P, i + 1, 11).sub(p).normalize(), x = t.clone().applyAxisAngle(n, Math.PI / 2 + lean), m = new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(n, x), n).setPosition(p.addScaledVector(n, 0.0002));
      add(new THREE.BoxGeometry(0.0046, 0.0008, 0.0008), { c: W.thread, r: 0.8 }, { matrix: m });
    }
    // Paddles: gears above, clutch below.
    add(plate(soften([[0.05, 0.02], [0.054, 0.048], [0.112, 0.056], [0.121, 0.03], [0.117, -0.012], [0.056, -0.006], [0.05, 0.02], [0.054, 0.048]], 0.007), 0.0028, 0.0007), SKIN.carbon, { at: [0, 0, 0.034], turn: [0, 0.06, 0] });
    add(plate(soften([[0.05, -0.045], [0.052, -0.03], [0.108, -0.034], [0.116, -0.05], [0.106, -0.068], [0.056, -0.062], [0.05, -0.045], [0.052, -0.03]], 0.006), 0.0028, 0.0007), SKIN.carbonMatt, { at: [0, 0, 0.04] });
    for (const [x, y] of W.screws) screw(kit, x, y, 0.0033, SKIN.steel, front);
  });
  // Centre: quick release with its ring of screws, and the name of the car.
  const [cx, cy, r] = W.boss; kit.within({ at: [cx, cy, front] }, () => {
    add(turned([[r + 0.003, 0], [r + 0.003, -0.002], [r + 0.002, -0.003], [r - 0.004, -0.003], [r - 0.005, -0.0024], [r * 0.5, -0.0024], [0.00001, -0.0024]], 40), SKIN.black); add(turned([[r - 0.0046, -0.002], [r - 0.0046, -0.0032], [r - 0.0054, -0.0032], [r - 0.0056, -0.002]], 40), SKIN.alu);
    for (let i = 0; i < 6; i++) { const a = (i + 0.5) / 6 * 2 * Math.PI; screw(kit, Math.cos(a) * (r - 0.0005), Math.sin(a) * (r - 0.0005), 0.0021, SKIN.steel, -0.0028); }
    kit.sign(0, 0, -0.0026, (r - 0.004) * 2, (r - 0.004) * 1.2, (g) => print(g, make.name, 0, 0.2, W.nameSize ?? 4.2, '#d7dade'));
  });
  kit.within({ at: [0, 0, front] }, () => {
    for (const [x, y, colour, text, o] of W.buttons) button(kit, x, y, colour, text, o);
    for (const [x, y, text, o] of W.rotaries) rotary(kit, x, y, text, o);
    for (const [x, y, a, colour] of W.rollers ?? []) roller(kit, x, y, a, colour);
    if (W.marks) kit.sign(0, 0, -0.0001, 0.2, 0.17, (g) => W.marks(g, INK));
  });
  // Hub and quick release behind the wheel.
  add(knob(0.03, 0.02, 0.002, 32), SKIN.black, { at: [0, 0, 0.055] }); add(knob(0.024, 0.02, 0.002, 32), SKIN.alu, { at: [0, 0, 0.074] });
  return kit.finish({ light: 0.72, floor: 0.16 });
}

// Print for the steering wheel of the model, which comes without any.
export function wheelSigns(atlas, C, make) {
  const kit = createKit(atlas); // Beside a button, towards the middle; under a rotary switch.
  for (const [x, y, text, rotary] of C.wheelTexts) label(kit, text, rotary ? x : x - Math.sign(x) * (0.0085 + text.length * 0.00085), rotary ? y - 0.0165 : y, C.plate, 2.8);
  if (C.cover) kit.add(plate(roundRect(C.cover[0], C.cover[1], 0.008), 0.004, 0.0004), SKIN.black, { at: [0, C.badge[0], C.badge[1] + 0.0002] });
  kit.sign(0, C.badge[0], C.badge[1], C.cover?.[0] ?? 0.05, 0.02, (g) => print(g, make.name, 0, 0.2, 4.4, '#cfd3d8')); return kit.finish();
}
