// What makes the four cockpits differ. cabin: which interior (cabins.js). cage: colour of the roll cage. display: order of
// the display (screen.js). wheel: a steering wheel of our own (wheel.js), without it the one of the model turns.
export const MAKES = {
  porsche: {
    name: 'GT3 R', cabin: 'porsche', cage: 0x7c7f83, hood: 'none', display: 'speed gear times',
  },
  bmw: {
    name: 'M4 GT3', cabin: 'bmw', cage: 0x55585c, hood: 'none', display: 'gear speed times',
  },
  mustang: {
    name: 'MUSTANG', cabin: 'gt', cage: 0x7d8186, hood: 'box', display: 'times gear speed',
    wheel: {
      plate: [[0, 0.042], [0.05, 0.044], [0.066, 0.066], [0.106, 0.076], [0.118, 0.062], [0.102, 0.03], [0.098, -0.012], [0.106, -0.05], [0.086, -0.066], [0.05, -0.074], [0.04, -0.094], [0, -0.094]], corner: 0.009, thread: 0x2f5a94, closed: true,
      grip: [[0.096, 0.088], [0.121, 0.076], [0.1335, 0.04], [0.1335, -0.01], [0.127, -0.055], [0.108, -0.088], [0.072, -0.1015], [0.03, -0.1025], [0, -0.1025]], screws: [[0.1, 0.064], [0.03, -0.079]], boss: [0, 0.002, 0.028], nameSize: 3.7,
      buttons: [[0.082, 0.05, 'amber', 'PIT'], [0.086, 0.021, 'blue', 'RADIO'], [0.082, -0.008, 'white', 'FLASH'], [0.052, 0.03, 'grey', 'PAGE'], [-0.082, 0.05, 'red', 'N'], [-0.086, 0.021, 'white', 'ACK'], [-0.082, -0.008, 'blue', 'WIPER'], [-0.052, 0.03, 'grey', 'MARK']],
      rotaries: [[0.064, -0.04, 'TC', { r: 0.0105, at: 5, colour: 'blue' }], [0.02, -0.056, 'ABS', { r: 0.0095, numbers: false, at: 4 }], [-0.02, -0.056, 'MAP', { r: 0.0095, numbers: false, at: 7 }], [-0.064, -0.04, 'BIAS', { r: 0.0105, at: 8 }]], rollers: [],
    },
  },
  ferrari: {
    name: '296', cabin: 'gt', cage: 0x5a5d61, hood: 'lip', display: 'speed gear times',
    wheel: {
      plate: [[0, 0.04], [0.03, 0.04], [0.06, 0.07], [0.1, 0.083], [0.116, 0.072], [0.106, 0.04], [0.092, 0.002], [0.093, -0.036], [0.1, -0.07], [0.078, -0.09], [0.036, -0.098], [0, -0.098]], corner: 0.011, thread: 0xa8a49a, gripColour: 0x26272a,
      grip: [[0.093, 0.09], [0.119, 0.077], [0.134, 0.04], [0.1285, -0.002], [0.1165, -0.043], [0.102, -0.077], [0.08, -0.095]], screws: [[0.093, 0.069], [0.079, -0.075]], boss: [0, -0.002, 0.024], nameSize: 5.4,
      buttons: [[0.079, 0.055, 'red', 'PIT'], [0.08, 0.026, 'green', 'RADIO'], [0.071, -0.002, 'black', 'FLASH'], [0.05, 0.034, 'black', 'DISP'], [-0.079, 0.055, 'amber', 'N'], [-0.08, 0.026, 'blue', 'ACK'], [-0.071, -0.002, 'black', 'WIPER'], [-0.05, 0.034, 'black', 'MARK']],
      rotaries: [[0.058, -0.045, 'TC', { r: 0.012, at: 4 }], [-0.058, -0.045, 'MODE', { r: 0.0135, at: 3, steps: 5, span: 150, colour: 'red' }], [0, -0.066, 'ABS', { r: 0.0095, numbers: false, at: 5 }]], rollers: [],
    },
  },
};
