// Which car is the driver's own? Asks once per device and tells the pages. The logic is in garage.js.
import { identify } from './garage.js';
import { settings, cfg } from './settings.js';
import { session, demo } from './state.js';

let device = null;                    // key of the connected car, null for none and for the demo car
let unsure = false;
const subs = [];
export const onPick = (fn) => { subs.push(fn); };
const told = () => { for (const fn of subs) fn(); };

// true while the app does not know the model of the connected car.
export const asks = () => unsure;
export function choose(id) {
  settings.set('car', id);
  if (device) settings.set('garage', { ...cfg.garage, [device]: id });
  unsure = false; told();
}
export function initCarPick() {
  session.on('state', ({ state, name, id, info }) => {
    if (state === 'idle') { device = null; unsure = false; return told(); }
    if (state !== 'connected' || demo.on || device) return;
    device = id ?? name;
    const { car, sure } = identify({ id: device, name, info }, cfg.garage);
    if (car) settings.set('car', car.id);
    unsure = !sure; told();
  });
}
