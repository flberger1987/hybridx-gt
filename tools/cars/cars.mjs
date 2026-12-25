// How the three source models by toddeppe (CC BY 4.0, see assets/README.md) become body files. Names are those of the model.
//   move, turn    into car space: nose to +z (degrees around the height axis), metres. The ground is the underside of the
//                 tyres; up says it outright where these are uneven. The cockpit files use the same values.
//   parts         [name, kind, more] first match wins; kinds see build.mjs. more: part (paint: 0 body, 1 wing, 2 end plate,
//                 3 mirror), uv (one place in the picture for the whole part), own (keeps its own look instead of the livery: true = from the picture, or a colour)
//   own(p, orm)   which places of a painted part keep their own look (carbon, plastic); p in car space
//   clean         boxes [u0, u1, v0, v1] in a picture where a maker's mark is painted over, with the colour and what to replace
//   pictures      names of the materials that become paint, chassis and glass; size: of the smaller pictures; bumps: size of
//                 the paint's bump picture, if it has any worth keeping; shade: the model has none on its skin, so it is cast
//   outside       boxes [|x| below, y from, to, z from, to] of the skin that are left out from the driver's seat;
//                 brow: { x, low: [y, z], high: [y, z] } the strip of dark windscreen edge that then shows there
//   wheel         the model has rims and brakes of its own: names of their parts, picture, count (wheel-<id>.glb)
//   strips, bowls light strips and lamp bowls the models lack, by their place in the front view [x, y], set back by "in"
const mark = (r, g, b, a) => a > 240 && Math.max(r, g, b) > 7;

export const wheel = {
  file: 'race_car_01.glb', shapes: 'bmw_m4_gt3.glb',              // pictures of the one, the finer shapes of the other: same layout
  clean: { 'TIRE-base': [[[0, 1, 0.76, 0.93], [14, 14, 14]]], 'TIRE-normal': [[0.01, 0.125, 0.06, 0.225], [0.27, 0.33, 0.09, 0.12], [0.77, 0.845, 0.085, 0.13], [0.875, 0.99, 0.775, 0.94], [0.67, 0.73, 0.88, 0.91], [0.155, 0.23, 0.87, 0.915]].map((b) => [b, [128, 128, 255]]) },
  count: { tyre: 3400, rim: 9500, brake: 4200 },
};

export const cars = {
  gt: {
    file: 'race_car_01.glb', source: 'Race Car 01', url: 'https://sketchfab.com/3d-models/race-car-01-7243b4952d4341ff96d2c5a9ff431238', turn: 0, move: [0, 0.053],
    parts: [
      [/^Body-(Endplate)/, 'paint', { part: 2 }], [/^Body-Wing_/, 'paint', { part: 1, own: true }], [/^Body-MirrorMounts/, 'paint', { part: 3 }], [/^Body-(Body|FuelCover)/, 'paint', {}],
      [/^Body-(Grille|RearGrill)_/, 'grille'], [/^Body-Mirrors_/, 'fittings', { uv: [0.605, 0.6] }], [/^Body-/, 'paint', { own: true }],
      [/^Chassis-/, 'chassis'], [/^Glass.(WindScreen|WindowBanner|SideWindow|RearWindow)/, 'glass'], [/^Glass-(HeadLightGlass|HeadlightCover)/, 'lens'], [/^Glass-LED/, 'tail', { uv: [0.86, 0.8] }], [/^Glass-RedTailLight/, 'tail'], [/^Glass/, 'fittings'],
      [/^Interior/, 'cabin'], [/^(Tire|Wheel)/, 'drop'],
    ],
    own: (p, [, rough, metal]) => metal > 128 || (rough > 200 && p[1] < 0.2),
    clean: { 'GLASS-base': [[[0.44, 0.515, 0.56, 0.9], [6, 6, 7], mark]] },
    pictures: { paint: 'BODY', bumps: 2048, chassis: 'CHASSIS', glass: 'GLASS', size: 1024 },
    count: { paint: 62000, chassis: 17000, glass: 4000, fittings: 15000, lens: 3500, tail: 3000, grille: 1700, cabin: 15000 },
    bowls: [0.7, 0.62, 0.54, 0.465].map((x) => ({ at: [x, 0.33], r: 0.014, in: 0.03 })), strips: [], banner: { y: [0.925, 0.99], half: 0.27 },
    eye: [0.84, 0.05],
  },
  bmw: {
    file: 'bmw_m4_gt3.glb', source: 'BMW M4 GT3', url: 'https://sketchfab.com/3d-models/bmw-m4-gt3-cbf6fd3ea47f41b3aad3f385ee0ee853', turn: -90, move: [0, 0],
    parts: [
      [/^Body-Endplate/, 'paint', { part: 2 }], [/^Body-Wing_/, 'paint', { part: 1 }], [/^Body-WingMirror/, 'paint', { part: 3 }], [/^Body-(Body|Roof)_/, 'paint', {}],
      [/^Body-Grill_/, 'grille'], [/^Body-Mirror_/, 'fittings', { uv: [0.2, 0.87] }], [/^Body-(WingGooseNeck|WingMount|Black|RoofEdge)/, 'paint', { own: [17, 18, 20] }], [/^Body-/, 'paint', { own: true }],
      [/^Floor-/, 'chassis'], [/^Glass-(Windshield|SideWindow|RearWindow|SideWindowRear)_/, 'glass'], [/^Glass-(HeadLightCovers|HeadLightGlass|FogLightGlass|TailLightRightCover|TailLightCenterCover)/, 'lens'], [/^Glass-(TailLight|TailLightCenter)_/, 'tail'], [/^Glass-/, 'fittings'],
      [/^(Inside|Interior)/, 'cabin'], [/^(Tire|Wheel)/, 'drop'],
    ],
    own: (p, [, rough, metal]) => metal > 110 || (p[2] > 2 && Math.abs(p[0]) < 0.375 && p[1] < 0.6 && rough > 70), ownColour: [16, 17, 19],
    clean: { 'GLASS-base': [[[0.03, 0.42, 0.7, 0.8], [3, 3, 4], mark]], 'BODY-orm': [[[0.208, 0.23, 0.672, 0.684], [255, 28, 255]]] },
    pictures: { paint: 'BODY', chassis: 'FLOOR', glass: 'GLASS', size: 1024 },
    count: { paint: 74000, chassis: 15000, glass: 5000, fittings: 17000, lens: 6000, tail: 3500, grille: 200, cabin: 15000, drl: 700 },
    bowls: [{ at: [0.568, 0.545], r: 0.024, in: 0.05 }, { at: [0.722, 0.57], r: 0.022, in: 0.05 }], banner: { y: [1.165, 1.225], half: 0.3 },
    strips: [[[0.515, 0.565], [0.52, 0.512], [0.61, 0.51], 0.016], [[0.675, 0.592], [0.68, 0.535], [0.765, 0.535], 0.03]].map((p) => ({ path: p.slice(0, 3), r: 0.004, in: p[3] })).concat([[[0.67, 0.417], [0.735, 0.418]], [[0.765, 0.418], [0.84, 0.417]]].map((path) => ({ path, r: 0.0065, in: 0.02 }))),
    eye: [1.0, -0.1],
  },
  porsche: {
    file: 'porsche_mission_s_gt3.glb', source: 'Porsche Mission S GT3', url: 'https://sketchfab.com/3d-models/porsche-mission-s-gt3-b11abb0d492f4e1597398e8cbe6ea85c', turn: 0, move: [0, 0.051], up: 0.006,
    parts: [
      [/^Body-EndPlates/, 'paint', { part: 2 }], [/^Body-Wing(_|$)/, 'paint', { part: 1, own: [24, 25, 28] }], [/^Body-MirrorCap/, 'paint', { part: 3 }], [/^Body-Body/, 'paint', {}],
      [/^Body-Grill/, 'grille'], [/^Body-(Black|PaintBlack|DivePlane|GurneyFlap)/, 'paint', { own: [20, 21, 24] }], [/^Body-/, 'paint', { own: true }],
      [/^Chassis-Emblem/, 'drop'], [/^Chassis/, 'chassis'], [/^Glass-(Windshield|SideWindow|SideWindowRear)(_|$)/, 'glass'], [/^Glass-(HeadlightCover|RainLightCover)/, 'lens', { uv: [0.94, 0.42] }], [/^Glass-(TailLight|RainLightLED)(_|$)/, 'tail', { uv: [0.008, 0.25] }], [/^Glass-LED/, 'drl'], [/^Glass-HeadLightGlass/, 'lens', { uv: [0.94, 0.42] }], [/^Glass-(RearView)/, 'drop'], [/^Glass-WingMirror/, 'fittings', { uv: [0.2, 0.4] }], [/^Glass/, 'fittings'],
      [/^Interior-(xDecal|Glass|Screen)/, 'drop'], [/^Interior/, 'cabin'], [/^(Tire|Wheel)/, 'drop'],
    ],
    own: () => false,
    clean: Object.fromEntries([['base', [58, 58, 60]], ['orm', [255, 90, 120]], ['normal', [128, 128, 255]]].map(([k, c]) => [`Chassis-${k}`, [[[0.2, 0.365, 0, 0.2], c], [[0.355, 0.5, 0, 0.2], c]]])),
    pictures: { paint: 'Body', chassis: 'Chassis', glass: 'Glass', size: 1024, shade: true },
    count: { paint: 60000, chassis: 24000, glass: 2000, fittings: 12000, lens: 2500, tail: 2500, grille: 300, cabin: 16000, drl: 3500 },
    bowls: [], strips: [], banner: null, eye: [0.9, -0.05],                   // the roof scoop stands where the lettering would be
    outside: [[0.24, 1.005, 1.3, 0.255, 0.6]], brow: { x: 0.25, low: [1.046, 0.458], high: [1.13, 0.3] },
    wheel: { rim: /^Wheel-LF/, brake: /^Wheel-Caliper-LF/, disc: /BrakeDisc/, picture: 'Wheel', count: { rim: 7900, brake: 1500 } },
  },
};
