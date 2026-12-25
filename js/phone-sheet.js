// „Handy verbinden“ during the drive: the same box as on „Autos“ (car-list.js fills it), over the picture. The cars go on.
// It closes by itself as soon as the new phone has a car.
import { tr } from './i18n.js';
import { $ } from './state.js';
import { onTap } from './tap.js';
import { onPage } from './router.js';
import { message } from './messages.js';
import * as rivals from './rivals.js';

let open = false, known = 0;
const LOCAL = ['localhost', '127.0.0.1', '[::1]'];

function show(on) {
  if (on === open) return; open = on; $('phoneSheet').hidden = !on; $('phoneBtn').setAttribute('aria-expanded', String(on));
  if (!on) return home();
  $('phoneSheet').append($('phones')); known = rivals.phones.list.length;
  if (rivals.phones.state === 'off') rivals.phones.open();
}
const home = () => { const place = document.querySelector('.cars .beside'); if ($('phones').parentElement !== place) place.append($('phones')); };

export function initPhoneSheet() {
  $('phoneBtn').hidden = !LOCAL.includes(location.hostname);                   // needs the server on this computer
  onTap($('phoneBtn'), () => show(!open)); onTap($('phoneClose'), () => show(false));
  addEventListener('keydown', (e) => { if (e.code === 'Escape' && open) show(false); });
  onPage(() => show(false));
  rivals.onChange(() => {
    const list = rivals.phones.list; if (list.length < known) known = list.length;
    const fresh = open && list.slice(known).find((p) => rivals.drivenBy(p.id)); if (!fresh) return;
    show(false); message('result', { text: tr('{0} fährt {1}.', fresh.name, rivals.drivenBy(fresh.id).name), tone: 'ok', ms: 4000 });
  });
}
