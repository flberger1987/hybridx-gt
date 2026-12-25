// „Handy koppeln“ for one car: a code that holds the car as well. Who scans it has this car at once.
import { tr } from './i18n.js';
import { $ } from './state.js';
import { put, drawQr } from './ui.js';
import { carById } from './garage.js';
import { pictureOf, nameOf } from './gallery.js';
import { message } from './messages.js';
import * as rivals from './rivals.js';

// The phones need the server on this computer.
export const LOCAL = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
let key = null, before = null;
const unit = () => rivals.units().find((u) => u.key === key);

export function pairPhone(k, carId) {
  if (!LOCAL) return; key = k; before = unit()?.phone ?? null; const c = carById(carId);
  $('pairPhoto').src = pictureOf(c.id); put($('pairTitle'), tr('Handy für {0}', nameOf(c)));
  if (rivals.phones.state === 'off') rivals.phones.open(); if (!$('pair').open) $('pair').showModal(); show();
}
function show() {
  if (!$('pair').open) return; const u = unit(), { phones } = rivals, link = phones.links[0];
  if (!u) return $('pair').close();
  if (u.phone !== null && u.phone !== before) { $('pair').close(); return message('result', { text: tr('{0} fährt {1}.', rivals.phoneName(u.phone), u.name), tone: 'ok', ms: 4000 }); }
  const url = link && phones.state === 'open' ? `${link}-${key}` : ''; $('pairQr').toggleAttribute('hidden', !url); if (url) drawQr($('pairQr'), url); put($('pairLink'), url);
  put($('pairText'), url ? tr('Scanne den Code mit der Kamera des Handys. Es bekommt genau dieses Auto. Handy und Rechner müssen im selben WLAN sein.') : phones.state === 'opening' ? tr('Öffne den Zugang …') : tr('Der Zugang ließ sich nicht öffnen.'));
}
export function initPair() { $('pairClose').onclick = () => $('pair').close(); $('pair').onclick = (e) => { if (e.target === $('pair')) $('pair').close(); }; rivals.onChange(show); }
