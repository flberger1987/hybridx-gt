// The four GT3 engines as numbers for synth.js. Pure data.
// Known (sources): Porsche 4194 cm3, 104.5 x 81.5 mm, 9250/min (Porsche newsroom, 911 GT3 R 992). BMW P58 2993 cm3, two
// mono-scroll turbos, one for three cylinders each (BMW, bmwblog); 7200/min is the limit of the S58 it comes from. Mustang
// 5.4 l Coyote (Ford, Multimatic), firing order 1-5-4-8-6-3-7-2 (Haltech), 7500/min is the road Coyote's limit. Ferrari
// F163 2992 cm3, 120 degrees, 1-6-3-4-2-5 (Ferrari), full power at 7250/min. Firing orders of the Porsche flat six
// (1-6-2-4-3-5) and the BMW straight six (1-5-3-6-2-4) are the classic ones.
// Estimated: pipe lengths, mufflers, idle speeds, gear teeth, the Ferrari's limiter. They were chosen by the spectrum.
//
// bank: which exhaust pipe a cylinder feeds. For an inline six these are cylinders 1-3 and 4-6.
// Lengths in m. Pipes: runner (valve to collector), second (collector to where the banks meet, or the turbine), main,
// can (muffler), tail. cross: how much the banks share, 0 = two exhausts, 0.5 = one.
// seal: how much a closed valve throws back. wide: muffler against pipe. collector: its opening against one runner.
// split: how far the two outlets are apart: a V8 with a pipe on each side sounds different to each ear.
// body, bodyHz: how loud the clean deep part up to that corner is. bass: the flow itself, below the pipes. thump: what goes past the
// pipes through the ground, half: how much weaker the second bank is there, that gives the growl below the firing tone.
// lean, odd: the second exhaust is quieter and its tail pipe longer, so the banks do not cancel their odd tones, not on one speaker either.
// Above the body: edge: how steep the front of a push gets at full load (SHOCK in dsp.js). steep: how much loud waves sharpen on their
// way. drive, bias, rasp: how hard it is bent, how unevenly, and how loud it comes out. air: more above 5 kHz.
// uneven, spread: no two cylinders and headers are alike. turb, jet: rushing gas, only within the pushes. trim: as loud as the others.
// The numbers of pipes and bend come from a search over seven speeds at full load: many tones within 30 dB of the loudest, none of
// them far above the rest, not too much from 2.5 to 4 kHz, no speed where the pipes swallow the engine. tools/sound.mjs measures it.
const even = (order) => order.map((c, i) => [c, i * 720 / order.length]);
const banks = (half) => (c) => (c <= half ? 0 : 1);
const engine = (e) => ({ ...e, fires: even(e.order).map(([c, deg]) => ({ cyl: c, deg, bank: banks(e.order.length / 2)(c) })) });

// Speed of each gear at the limiter as a part of the car's top speed: close ratios as in a real GT3 box. In sixth it never
// quite gets there, or a car at full speed would hang in the limiter.
const TOPS = [0.32, 0.445, 0.575, 0.705, 0.845, 1.03];

export const ENGINES = {
  porsche: engine({
    order: [1, 6, 2, 4, 3, 5], idle: 1850, limit: 9250, inertia: 0.8, tops: TOPS,
    seal: 0.63, runner: 0.297, spread: 0.238, second: 0.314, main: 1.18, can: 0.552, tail: 0.436, cross: 0.12, wide: 1.6, soak: 14000, bass: 0.193, split: 1, bore: 0.038,
    collector: 2.34, steep: 44.1, turb: 0.2, jet: 0.12, edge: 0.893, drive: 7.45, rasp: 5.51, body: 0.636, air: 1.57, half: 0.4, thump: 0.464, bodyHz: 343, bias: 0.9, lean: 0.1, odd: 0.147, uneven: 0.13, rough: 0.05, sharp: 1,
    shell: [[1180, 1.6, 0.017], [2150, 1.1, 0.03], [3350, 0.8, 0.04], [4900, 0.6, 0.04]],
    intake: { drive: 3, level: 1.05, runner: 0.23, box: 330, q: 1.3, hiss: 0.55 }, turbo: null,
    teeth: [13, 16, 18, 20, 22, 24], final: 9.3, whine: 1, pops: 0.75, bang: 0.8, trim: 0.74,
  }),
  bmw: engine({
    order: [1, 5, 3, 6, 2, 4], idle: 1250, limit: 7200, inertia: 1.1, tops: TOPS,
    seal: 0.8, runner: 0.298, spread: 0.289, second: 0.328, main: 0.804, can: 0.156, tail: 0.199, cross: 0.4, wide: 1.86, soak: 11200, bass: 0.08, split: 0.4, bore: 0.045,
    collector: 1.07, steep: 50.4, turb: 0.2, jet: 0.12, edge: 0.996, drive: 9, rasp: 3.75, body: 0.687, air: 0.867, half: 0.35, thump: 0.35, bodyHz: 890, bias: 0.88, lean: 0.195, odd: 0.548, uneven: 0.13, rough: 0.05, sharp: 0.9,
    shell: [[640, 2.4, 0.014], [1250, 1.4, 0.014], [2300, 0.9, 0.014]],
    intake: { drive: 3, level: 0.42, runner: 0.36, box: 190, q: 1.1, hiss: 0.4 },
    turbo: { cut: 2700, pass: 0.75, back: 0.3, whistle: 0.05, top: 2050, hiss: 0.16, up: 0.22, down: 0.5, blow: 0.8, fall: 0.2, flutter: 0.75 },
    teeth: [14, 17, 19, 21, 23, 25], final: 8.6, whine: 0.85, pops: 0.8, bang: 1, trim: 2,
  }),
  mustang: engine({
    order: [1, 5, 4, 8, 6, 3, 7, 2], idle: 1150, limit: 7500, inertia: 1.25, tops: TOPS,
    seal: 0.35, runner: 0.375, spread: 0.0634, second: 0.517, main: 1.02, can: 0.537, tail: 0.541, cross: 0, wide: 1.77, soak: 10300, bass: 0.0755, split: 1.8, bore: 0.044,
    collector: 2.4, steep: 44, turb: 0.22, jet: 0.12, edge: 0.89, drive: 2, rasp: 4.27, body: 2.51, air: 0.61, half: 0.7, thump: 0.4, bodyHz: 475, bias: 0.3, lean: 0.253, odd: 0.24, uneven: 0.13, rough: 0.09, sharp: 0.9,
    shell: [[520, 3, 0.012], [980, 1.8, 0.016], [1750, 1.2, 0.018], [2900, 0.8, 0.018]],
    intake: { drive: 3, level: 0.8, runner: 0.31, box: 230, q: 1.2, hiss: 0.4 }, turbo: null,
    teeth: [14, 16, 18, 21, 23, 26], final: 8.9, whine: 0.8, pops: 1, bang: 0.9, trim: 0.79,
  }),
  ferrari: engine({
    order: [1, 6, 3, 4, 2, 5], idle: 1500, limit: 7700, inertia: 0.85, tops: TOPS,
    seal: 0.464, runner: 0.247, spread: 0.151, second: 0.15, main: 1.55, can: 0.467, tail: 0.393, cross: 0.47, wide: 1.31, soak: 14000, bass: 0.173, split: 0.4, bore: 0.04,
    collector: 1.79, steep: 80, turb: 0.14, jet: 0.08, edge: 0.911, drive: 9, rasp: 6.49, body: 0.92, air: 2.5, half: 0.1, thump: 0.193, bodyHz: 591, bias: 0.691, lean: 0.1, odd: 0.205, uneven: 0.05, rough: 0.03, sharp: 1.1,
    shell: [[1500, 1.4, 0.016], [2700, 1, 0.026], [4100, 0.7, 0.03]],
    intake: { drive: 3, level: 0.5, runner: 0.2, box: 380, q: 1.4, hiss: 0.5 },
    turbo: { cut: 4600, pass: 0.85, back: 0.2, whistle: 0.045, top: 2500, hiss: 0.12, up: 0.18, down: 0.42, blow: 0.4, fall: 0.11, flutter: 0.15 },
    teeth: [13, 15, 18, 20, 23, 25], final: 9.7, whine: 0.9, pops: 0.65, bang: 0.7, trim: 1.22,
  }),
};
export const MODELS = Object.keys(ENGINES);
export const DEFAULT_ENGINE = 'porsche';
