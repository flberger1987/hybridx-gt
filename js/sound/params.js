// The values that go from the page to the audio thread, by name. Shared by the worklet, the page and the tests.
export const VIEWS = ['cockpit', 'chase', 'front', 'tv'];
export const FARS = 5;                 // the other cars that can be heard at once
// beat: counts up with every update, silence when it stops. open: 1 = the sound is on. rpm 0..1 of the limiter.
// away: how loud the own car is where the viewer stands (tv), rate: pitch by the Doppler effect.
const OWN = ['beat', 'open', 'engine', 'rpm', 'gas', 'gear', 'speed', 'limiter', 'slip', 'view', 'model', 'volume', 'away', 'pan', 'rate'];
const FAR = ['level', 'model', 'rpm', 'gas', 'gear', 'dist', 'side', 'pitch'];
export const PARAMS = [...OWN, ...Array.from({ length: FARS }, (_, i) => FAR.map((n) => n + i)).flat()];
export const FAR_AT = OWN.length, FAR_SIZE = FAR.length;
export const P = Object.fromEntries(PARAMS.map((n, i) => [n, i]));
export const F = Object.fromEntries(FAR.map((n, i) => [n, i]));
export const DEFAULTS = Object.fromEntries(PARAMS.map((n) => [n, ['rate', 'volume', 'away', 'gear'].includes(n) || /^(pitch|gear)\d$/.test(n) ? 1 : 0]));
