// Which car is it? All cars as pictures, sorted by model, beside the turning 3D model (showcase.js). One click picks it.
// The pictures come from the 3D models: tools/cars/gallery.mjs.
import { tr } from './i18n.js';
import { CARS, MODELS, carById } from './garage.js';
import { $ } from './state.js';
import { el, put, press } from './ui.js';
import { showCar, look } from './showcase.js';

export const pictureOf = (id) => `assets/car/small/${carById(id).id}.webp`;
export const nameOf = (c) => `${c.name}${c.number && !c.name.includes(c.number) ? ` ${tr('Nr. {0}', c.number)}` : ''}`;
const HOVER_MS = 140;                  // the 3D model follows the pointer, but not every tile it passes
let tiles = null, picked = null, timer = 0, done = null;

function preview(id) { showCar(id); const c = carById(id); put($('galleryName'), nameOf(c)); put($('galleryModel'), tr('{0}, Artikel {1}', MODELS[c.model], c.id)); }
function build() {
  tiles = new Map();
  $('galleryList').append(...Object.entries(MODELS).map(([model, label]) => el('section', {}, el('h3', { textContent: label }), el('div', { className: 'tiles' }, ...CARS.filter((c) => c.model === model).map((c) => {
    const b = el('button', { className: 'tile', title: nameOf(c), data: { car: c.id } }, el('img', { src: pictureOf(c.id), alt: '', width: 180, height: 95, loading: 'lazy', draggable: false }), el('span', { textContent: c.name }), el('small', { textContent: c.number ? tr('Nr. {0}', c.number) : '' }));
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => preview(c.id), HOVER_MS); };
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse') soon(); }; b.onfocus = soon; b.onclick = () => { picked = c.id; $('gallery').close(); }; tiles.set(c.id, b); return b;
  })))));
  $('galleryClose').onclick = () => $('gallery').close();
  $('gallery').onclick = (e) => { if (e.target === $('gallery')) $('gallery').close(); };                    // beside it
  $('gallery').addEventListener('close', () => { clearTimeout(timer); const id = picked, fn = done; done = null; fn?.(id); look(); });
}
// Opens it. device: the Bluetooth name of a car whose model is not known yet. Resolves to the id, or null when it was closed.
export function pickCar(current, { device = null } = {}) {
  if (!tiles) build(); if ($('gallery').open) return Promise.resolve(null);
  picked = null; put($('galleryTitle'), device ? tr('Welches Auto ist das?') : tr('Modell wählen')); put($('galleryDevice'), device ? tr('{0}. Die App merkt sich deine Wahl.', device) : '');
  for (const [id, b] of tiles) press(b, id === current && !device);
  const back = document.activeElement; $('gallery').showModal(); tiles.get(current)?.focus({ preventScroll: true }); tiles.get(current)?.scrollIntoView({ block: 'nearest' }); preview(current); look();
  return new Promise((resolve) => { done = (id) => { back?.focus?.({ preventScroll: true }); resolve(id); }; });
}
