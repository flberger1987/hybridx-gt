// The pages: the box (start, cars, track, analysis, settings) and the drive. The address shows the page behind the #, so
// „back“ works. go() switches at once, inside the click: iOS gives the motion sensor only to a real touch.
import { tr } from './i18n.js';
import { $ } from './state.js';

const HASH = { start: 'start', cars: 'autos', track: 'strecke', analysis: 'analyse', settings: 'einstellungen', drive: 'fahrt' };
const TITLE = { start: tr('Start'), cars: tr('Autos'), track: tr('Strecke'), analysis: tr('Analyse'), settings: tr('Einstellungen'), drive: tr('Fahrt') };
const subs = [];
let now = null, before = 'start';

export const page = () => now;
export const lastPage = () => before;
// fn(page, the one before)
export const onPage = (fn) => { subs.push(fn); };

function show(next) {
  if (next === now) return;
  before = now ?? 'start'; now = next;
  document.body.dataset.page = next; $('title').textContent = TITLE[next]; document.title = `${TITLE[next]} · HybridX GT`;
  for (const s of document.querySelectorAll('[data-view]')) s.hidden = s.dataset.view !== next;
  $('rail').hidden = $('box').hidden = next === 'drive';
  for (const a of document.querySelectorAll('#rail a')) { if (a.dataset.go === next) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  $('pages').scrollTop = 0;
  for (const fn of subs) fn(next, before);
}
const fromAddress = () => Object.keys(HASH).find((k) => HASH[k] === location.hash.slice(1)) ?? 'start';

export function go(next) { if (next === now) return; history.pushState(null, '', `#${HASH[next]}`); show(next); }

export function initRouter() {
  document.addEventListener('click', (e) => { const a = e.target.closest('[data-go]'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); go(a.dataset.go); });
  addEventListener('popstate', () => show(fromAddress()));
  // A drive needs a car and a touch: after a reload the app begins in the box.
  const first = fromAddress(); if (first === 'drive') history.replaceState(null, '', '#start'); show(first === 'drive' ? 'start' : first);
}
