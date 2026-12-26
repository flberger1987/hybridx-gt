// Messages: one at a time, always in the same place, with something to do where there is something. Every part of the app
// has its own slot; the most urgent one shows, the others wait.
import { $ } from './state.js';
import { onTap } from './tap.js';
import { page, onPage } from './router.js';

const RANK = ['off', 'link', 'gas', 'battery', 'rival', 'race', 'halt', 'notice', 'tilt', 'job', 'remote', 'result', 'picture', 'place'];
const slots = new Map();
let shown = null, timer = 0;

const fits = (m) => (!m.on || (m.on === 'drive') === (page() === 'drive')) && m.not !== page();
function draw() {
  const key = RANK.find((k) => slots.has(k) && fits(slots.get(k))) ?? null, m = key && slots.get(key), box = $('message');
  if (m !== shown) {
    clearTimeout(timer); shown = m;
    if (m?.ms) timer = setTimeout(() => { if (slots.get(key) === m) message(key, null); }, m.ms);     // counts from when it shows
  }
  box.hidden = !m; if (!m) return;
  box.dataset.key = key; box.dataset.tone = m.tone ?? ''; $('messageText').textContent = m.text;
  $('messageDo').hidden = !m.action; if (m.action) $('messageDo').textContent = m.action.label;
  $('messageClose').hidden = !m.close;
}
// m: { text, tone: 'ok' | 'info' | 'warn', action: { label, run }, ms, close, on: 'drive' | 'box', not: page }, or null to take it away.
export function message(key, m) {
  const old = slots.get(key);
  if (!m) { if (!old) return; slots.delete(key); return draw(); }
  if (old && old.text === m.text && old.action?.label === m.action?.label && !m.ms) { old.action = m.action; return; }
  slots.set(key, m); draw();
}
export function initMessages() {
  const key = () => [...slots].find(([, m]) => m === shown)?.[0];
  // What the button starts may answer in the same slot: only take the old message away.
  onTap($('messageDo'), () => { const m = shown, k = key(); if (!m?.action) return; m.action.run(); if (slots.get(k) === m) message(k, null); });
  onTap($('messageClose'), () => { if (shown) message(key(), null); });
  onPage(draw);
}
