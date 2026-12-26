// Which body a car wears and what the painter has to know about it. Pure data.
// So a new body needs a file (tools/cars) and an entry here. Several models may share one body.
//   file    GLB in car space: x left, y up, z ahead, metres, on the ground
//   wheel   rims and brakes of its own; without it those of assets/car/wheel.glb
//   belt    height of the lower edge of the side windows; cabin [z of the windscreen's foot, z of the rear window's foot]:
//           what the painter takes for roof and pillars
//   spots   stickers [cell, view (0 side, 1 top, 2 front, 3 rear), a, b, width, turn, on the wing]. a, b: (z, y) on the
//           side, (x, z) from above, (x, y) from the front and behind. Cells: see livery.js.
//   exhaust  where a flame comes out when the driver lifts off [x, y, z]
//   lift, kick    how much higher than in garage.js the lines along the sill run here, and how much of their rise at the tail
const gt = {
  file: 'assets/car/body-gt.glb', belt: 0.67, cabin: [0.9, -1.32], lift: 0.06, kick: 0.4,
  spots: [['door', 0, 0.36, 0.45, 0.38], ['hood', 1, 0, 1.47, 0.34], ['big', 1, 0, 0, 0.8, Math.PI], ['word', 1, 0, -2.17, 0.85, 0, 1], ['hybrid', 0, -0.02, 0.245, 0.5], ['gt3', 0, 0.985, 0.6, 0.1], ['ext', 0, 0.7, 0.61, 0.05], ['spark', 0, 0.62, 0.61, 0.055], ['tow', 2, -0.52, 0.42, 0.09], ['tow', 3, 0.42, 0.44, 0.08], ['word', 3, 0, 0.425, 0.44], ['scale', 3, -0.62, 0.425, 0.1], ['small', 0, -1.72, 0.64, 0.24]],
};
const mission = {
  file: 'assets/car/body-porsche.glb', wheel: 'assets/car/wheel-porsche.glb', belt: 0.8, cabin: [0.68, -1.2], lift: 0, kick: 0.5, exhaust: [[0.066, 0.42, -2.28], [-0.066, 0.42, -2.28]],
  spots: [['door', 0, 0.13, 0.5, 0.38], ['hood', 1, 0, 2.05, 0.27], ['big', 1, 0, -0.2, 0.75, Math.PI], ['word', 1, 0, -2.24, 0.8, 0, 1], ['hybrid', 0, -0.05, 0.15, 0.56], ['gt3', 0, 0.865, 0.68, 0.1], ['ext', 0, 0.64, 0.7, 0.05], ['spark', 0, 0.56, 0.7, 0.055], ['tow', 2, 0.26, 0.425, 0.08], ['word', 3, 0, 0.605, 0.4], ['scale', 3, -0.62, 0.6, 0.1], ['small', 0, -0.8, 0.73, 0.25]],
};
export const BODIES = {
  porsche: mission, mustang: gt, ferrari: gt,
  bmw: {
    file: 'assets/car/body-bmw.glb', belt: 0.83, cabin: [0.84, -1.95], lift: 0, kick: 0.8, exhaust: [[-0.78, 0.7, -2.15]],
    spots: [['door', 0, 0.42, 0.53, 0.4], ['hood', 1, -0.45, 1.2, 0.28], ['big', 1, 0, -0.42, 0.85, Math.PI], ['word', 1, 0, -2.3, 0.9, 0, 1], ['hybrid', 0, 0.1, 0.145, 0.6], ['gt3', 0, 1.085, 0.52, 0.085], ['ext', 0, 0.8, 0.64, 0.05], ['spark', 0, 0.72, 0.64, 0.055], ['tow', 2, 0.445, 0.39, 0.08], ['word', 3, 0, 0.485, 0.46], ['scale', 3, -0.52, 0.47, 0.1], ['small', 0, -1.3, 0.82, 0.26]],
  },
};
