// What we put into the cabin ourselves: the housing of the display, the screen with the view back, print on switches.
import { createKit, sweep, pipe, plate, rbox, roundRect, soften } from './kit.js';
import { SKIN } from './skin.js';
import { screw, label } from './parts.js';
import { PANE } from './screen.js';

const HOODS = {
  none: null,
  lip: { pts: [[0.15, 0.06], [0.147, 0.088], [0, 0.088]], r: 0.014, thick: 0.0032, deep: 0.03, z: 0.014, skin: SKIN.carbon },
  box: { pts: [[0.16, -0.06], [0.16, 0.09], [0, 0.09]], r: 0.014, thick: 0.005, deep: 0.036, z: 0.018, skin: SKIN.suede },
};
export function buildDevices(atlas, C, make) {
  const kit = createKit(atlas), solid = { block: true };
  kit.within({ at: C.pod.at, turn: C.pod.turn, size: [C.pod.size, C.pod.size, C.pod.size] }, () => {
    const w = PANE.w + 0.022, h = 0.158, openings = [roundRect(PANE.w + 0.001, PANE.h + 0.001, 0.004, 0, -0.007), roundRect(PANE.w - 0.004, 0.0085, 0.003, 0, 0.0655)], H = HOODS[make.hood ?? 'none'];
    kit.add(plate(roundRect(w, h, 0.012), 0.007, 0.0014, openings), SKIN.black, { at: [0, 0, -0.004] }, solid); kit.add(rbox(w - 0.008, h - 0.008, 0.03, 0.006), SKIN.shell, { at: [0, 0, 0.019] }, solid); kit.add(rbox(PANE.w - 0.002, 0.0095, 0.002), SKIN.hole, { at: [0, 0.0655, 0.0015] });
    for (const x of [-1, 1]) for (const y of [-0.0735, 0.0735]) screw(kit, x * (w / 2 - 0.0055), y, 0.0021, SKIN.steel, -0.0038);
    if (H) kit.add(sweep(soften([...H.pts, ...H.pts.slice(0, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, H.z]), H.r, 6), 60, 16, () => [H.thick, H.deep], { up: [0, 0, 1], square: 5, smooth: false }), H.skin, {}, solid);
  });
  // View back: a flat housing on an arm.
  const { w, arm } = C.rear, h = w * 0.271; kit.within(C.rear, () => {
    kit.add(plate(roundRect(w + 0.016, h + 0.016, 0.01), 0.004, 0.0012, [roundRect(w - 0.001, h - 0.001, 0.0065)]), SKIN.shell, { at: [0, 0, -0.0105] }, solid); kit.add(rbox(w + 0.014, h + 0.014, 0.018, 0.007), SKIN.shell, { at: [0, 0, 0.0015] }, solid); kit.add(rbox(0.03, 0.02, 0.012, 0.004), SKIN.black, { at: [0, h / 2 + 0.004, 0.012] });
  });
  if (arm) kit.add(pipe(arm, 0.005, { segs: 16, sides: 12 }), SKIN.black);
  return kit.finish({ light: 0.62 });
}
// Print next to the switches of the model.
export function buildSigns(atlas, C) {
  const kit = createKit(atlas); for (const { at, turn, texts, capital } of C.signs) kit.within({ at, turn }, () => { for (const [x, y, t] of texts) label(kit, t, x, y, -0.0002, capital ?? 2.6); }); return kit.finish();
}
