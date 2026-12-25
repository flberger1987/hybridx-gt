// The chosen car in 3D, beside the list on „Autos“, beside the steps on „Start“ and in the gallery. One picture that moves.
// showroom.js loads when it is seen for the first time. Without it or without WebGL the place goes away.
import { $ } from './state.js';
import { cfg } from './settings.js';
import { onPage } from './router.js';

let room = null, loading = false, car = cfg.car, running = false;

export async function look() {
  const place = document.querySelector('dialog[open] .stage') ?? document.querySelector('[data-view]:not([hidden]) .stage'), seen = !!place && place.offsetParent !== null;
  if (seen && $('showroom').parentElement !== place) place.prepend($('showroom'));
  if (seen && !room && !loading) {
    loading = true;
    try { const { createShowroom } = await import('./showroom.js'); room = await createShowroom($('showroom'), { carId: car }); room.setCar(car); }
    catch { document.body.classList.add('nostage'); return; }
    return look();
  }
  if (!room) return;
  if (seen) room.resize();
  if (seen !== running) { running = seen; seen ? room.start() : room.stop(); }
}
export function showCar(id) { car = id; room?.setCar(id); }

export function initShowcase() {
  new ResizeObserver(() => look()).observe($('pages'));
  onPage(() => look());
}
