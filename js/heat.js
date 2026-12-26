// What the telemetry map can show, and its colours. Pure.
// Amounts run in one hue from dark (little) to light (much). Gas and brake have a direction: blue speeds up, red brakes,
// grey is neither, the same as the autopilot's line in the 3D view.
import { tr, number } from './i18n.js';
const BLUE = [[0x0e, 0x3d, 0x7e], [0x23, 0x70, 0xcd], [0x51, 0x9c, 0xed], [0xcc, 0xe3, 0xfd]];
const AMBER = [[0x5a, 0x33, 0x08], [0xb3, 0x68, 0x0c], [0xff, 0xa3, 0x1a], [0xff, 0xe9, 0xbd]];
const BRAKE = [[0xff, 0x4d, 0x5c], [0x6b, 0x70, 0x78], [0x4d, 0xa3, 0xff]];

const de = (v, d = 2) => number(v, d);
// from, to: the ends of the scale. of(lap): the values of a lap from lapdata.js.
export const QUANTITIES = {
  v:     { name: tr('Tempo'), ramp: BLUE, from: 40, to: 170, show: (v) => `${de(v / 100)} m/s`, ends: [tr('langsam'), tr('schnell')] },
  pedal: { name: tr('Gas und Bremse'), ramp: BRAKE, from: -1, to: 1, show: (v) => (v < 0 ? tr('Bremse {0} %', Math.round(-v * 100)) : tr('Gas {0} %', Math.round(v * 100))), ends: [tr('bremst'), tr('Gas')] },
  along: { name: tr('Längskraft'), ramp: BRAKE, from: -0.18, to: 0.18, show: (v) => `${de(v)} g`, ends: [tr('bremst'), tr('schiebt')] },
  g:     { name: tr('Querkraft'), ramp: AMBER, from: 0, to: 0.3, show: (v) => `${de(Math.abs(v))} g`, ends: [tr('wenig'), tr('viel')], size: true },
  push:  { name: tr('Rutschen'), ramp: AMBER, from: 0, to: 0.2, show: (v) => `${de(Math.abs(v))} g`, ends: [tr('hält'), tr('rutscht')], size: true },
};

// The colour of a value as [r, g, b], 0..1.
export function colourOf(key, value) {
  const { ramp, from, to, size } = QUANTITIES[key], x = Math.max(0, Math.min(1, ((size ? Math.abs(value) : value) - from) / (to - from))) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x)), f = x - i;
  return ramp[i].map((c, k) => (c + (ramp[i + 1][k] - c) * f) / 255);
}
export const css = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
export const rampCss = (key) => `linear-gradient(90deg, ${QUANTITIES[key].ramp.map((c) => css(c.map((v) => v / 255))).join(', ')})`;
