// The interiors (assets/car/cabin-*.glb, built by tools/cabin.mjs) in car space: x left, y up, z ahead, metres.
// eye: where the driver looks from. free: degrees to the left up to which the view must be free (test).
// hub: middle of the steering wheel, its lean, how deep it reaches (tool only). noWheel: the model's wheel is not used.
// pod: our display. rear: the screen with the view back, w its width, arm its holder. plate: height of the wheel's front
// in its own frame, badge: the car's name on it, cover: a plate under it, where the maker's badge
// has left a hole. wheelTexts: [x, y, text] of the buttons of the model's wheel, true = a
// rotary switch. signs: print beside the switches of the cabin. print: picture with the model's own print.
// bright: box around the switches, which get more light than the shade allows, so that they can be read.
// roof: right front and rear corner of a plate over the roof that only throws a shadow: the lining lies so close under
// the roof of the body that the shadow map alone lets sun through.
// drop: pieces of the models (by name, or everything inside a box) that are left out, because they hide the road, are
// never seen or are replaced by our own parts.
export const CABINS = {
  // Mustang and Ferrari: from "Race Car 01".
  gt: {
    file: 'assets/car/cabin-gt.glb', eye: [0.35, 0.887, -0.16], free: 8, hub: { at: [0.358, 0.621, 0.307], turn: [0.263, 0, 0], deep: 0.07 }, noWheel: true,
    pod: { at: [0.358, 0.701, 0.45], turn: [0.28, 0, 0], size: 0.95 }, rear: { at: [0.085, 0.936, 0.262], turn: [-0.1, 0.56, 0], w: 0.17 },
    bright: [[[-0.16, 0.16], [0.31, 0.69], [0.2, 0.6]], 0.55], roof: [[0.5, 1.1, 0.32], [0.5, 1.13, -0.5]], plate: 0.001, badge: [-0.004, 0.0005], wheelTexts: [],
    signs: [{ at: [0.003, 0.5325, 0.386], turn: [0.583, -0.143, 0], capital: 3, texts: [[0.069, 0.027, 'LIGHT'], [0.025, 0.02, 'FUEL'], [-0.026, 0.02, 'IGN'], [-0.068, 0.027, 'MASTER'], [0.064, -0.0175, 'START'], [0.021, -0.0175, 'PUMP'], [-0.021, -0.0175, 'FAN'], [-0.063, -0.0175, 'PIT'], [0.059, -0.063, 'RADIO'], [0.02, -0.063, 'CAM'], [-0.018, -0.063, 'WIPER'], [-0.057, -0.063, 'HEAT']] }],
    drop: [/^DashPad-Alcantara#1$/, /^Seat/, /ClearPlastic/, /^CenterConsole-CarbonFiber#11$/, [[-0.2, 0.16], [0.63, 1.01], [0.34, 1.2]], [[-0.3, 0.1], [0.87, 1.09], [0.05, 0.53]]],
  },
  // From "BMW M4 GT3".
  bmw: {
    file: 'assets/car/cabin-bmw.glb', eye: [0.39, 1.068, -0.32], free: 12, hub: { at: [0.39, 0.708, 0.256], turn: [0.07, 0, 0], deep: 0.06 },
    pod: { at: [0.382, 0.824, 0.462], turn: [0.33, 0, 0], size: 1.1 }, rear: { at: [0.08, 1.148, 0.23], turn: [-0.12, 0.55, 0], w: 0.19 },
    bright: [[[-0.17, 0.7], [0.7, 0.89], [0.39, 0.65]], 0.25], roof: [[0.6, 1.318, 0.28], [0.6, 1.378, -1]], plate: 0.001, badge: [0, 0.0005],
    wheelTexts: [[0.075, 0.046, 'N'], [0.061, 0.028, 'RADIO'], [0.065, 0.005, 'FLASH'], [0.068, -0.019, 'PAGE'], [0.053, -0.038, 'ACK'], [-0.074, 0.046, 'BOX'], [-0.06, 0.028, 'PIT'], [-0.065, 0.005, 'MARK'], [-0.067, -0.019, 'WIPER'], [-0.052, -0.038, 'LIGHT'], [0.027, 0.026, 'TC', true], [-0.026, 0.026, 'ABS', true], [0.029, -0.048, 'MAP', true], [-0.028, -0.048, 'BIAS', true]],
    signs: [{ at: [0.07, 0.787, 0.53], turn: [0.355, 0, 0], capital: 3.5, texts: [[0.099, 0, 'IGN'], [0.065, 0, 'PUMP'], [0.031, 0, 'LIGHT'], [-0.1, 0, 'RAIN'], [0.099, -0.064, 'ALT'], [0.065, -0.064, 'FAN'], [0.031, -0.064, 'WIPER'], [0, -0.064, 'RADIO'], [-0.035, -0.064, 'CAM'], [-0.0685, -0.064, 'HEAT'], [-0.1, -0.064, 'START']] }],
    drop: [/^Seat/, /^FireExtinguisher/, /^Gauge/],
  },
  // From "Porsche Mission S GT3". Its switches and its wheel are printed already.
  porsche: {
    file: 'assets/car/cabin-porsche.glb', print: 'assets/car/cabin-porsche.webp', eye: [0.3, 0.971, -0.26], free: 18, hub: { at: [0.3, 0.72, 0.171], turn: [0.178, 0, 0], deep: 0.075 },
    pod: { at: [0.3, 0.778, 0.482], turn: [0.17, 0, 0], size: 0.99 }, rear: { at: [-0.02, 1.032, 0.235], turn: [-0.1, 0.56, 0], w: 0.19 },
    bright: [[[-0.12, 0.13], [0.5, 0.76], [0.24, 0.46]], 0.45], roof: [[0.5, 1.17, 0.25], [0.5, 1.21, -0.9]], plate: -0.004, badge: [-0.008, 0.0045], cover: [0.036, 0.046], wheelTexts: [], signs: [],
    drop: [/^Alcantara#(0|2|3)$/, /^Screen/, /^Glass/, [[-0.3, 0.25], [0.9, 1.12], [0.08, 0.42]], [[0.17, 0.28], [0.63, 0.86], [0.27, 0.57]], [[0.27, 0.33], [0.68, 0.74], [0.15, 0.19]]],
  },
};
