// Small helpers the pages share.
import { number } from './i18n.js';
export const el = (tag, props = {}, ...kids) => {
  const { data = {}, ...rest } = props, e = Object.assign(document.createElement(tag), rest);
  Object.assign(e.dataset, data); e.append(...kids.filter((k) => k !== null && k !== undefined)); return e;
};
export function icon(name) {
  const ns = 'http://www.w3.org/2000/svg', s = document.createElementNS(ns, 'svg'), u = document.createElementNS(ns, 'use');
  s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', `#i-${name}`); s.append(u); return s;
}
export const de = (v, d = 2) => number(v, d);      // in the language of the app
export const seconds = (v) => (v === null || v === undefined ? '–' : `${de(v)} s`);
// Writes only what changed: many of these run several times a second.
export const put = (e, text) => { if (e.textContent !== text) e.textContent = text; };
// Saira has no figures of equal width: every figure gets a cell (css: .num i), so a running number does not jump.
export const figures = (e, text) => { if (e.textContent !== text) e.replaceChildren(...[...text].map((c) => (/\d/.test(c) ? el('i', { textContent: c }) : c))); };
export const press = (b, on) => b.setAttribute('aria-pressed', String(on));
// The state of a car or a job: a dot with a word. tone: '' | 'ok' | 'info' | 'warn' | 'bad'.
export const tone = (e, t) => { const c = `state ${t ?? ''}`.trim(); if (e.className !== c) e.className = c; };
