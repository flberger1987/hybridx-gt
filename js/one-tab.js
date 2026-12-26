// Only one tab drives the cars. Two tabs can be linked to the same car at once, and then both send: one the drive, the other
// „no gas“ (seen on the real car, 25.12.2026). The browser gives a lock to one tab; another one can take it over, and the first
// lets its cars go.
import { $ } from './state.js';

const NAME = 'hybridx-gt';
// release(): this tab lost the lock, its cars must go.
export function initOneTab({ release }) {
  const { locks } = navigator; if (!locks) return;                            // old browser: as before
  const show = (on) => { const d = $('elsewhere'); if (on && !d.open) d.showModal(); if (!on && d.open) d.close(); };
  // Held until the tab goes or another one takes it. Without it this tab waits in line: it gets the lock when the other closes.
  let line = null;
  const keep = (lock) => { show(!lock); if (lock) return new Promise(() => {}); line = new AbortController(); locks.request(NAME, { signal: line.signal }, keep).catch(lost); return null; };
  const lost = (e) => { if (line?.signal.aborted && e === line.signal.reason) return; release(); show(true); };
  const take = () => { line?.abort(); locks.request(NAME, { steal: true }, keep).catch(lost); };
  $('elsewhere').addEventListener('cancel', (e) => e.preventDefault()); $('elsewhereTake').onclick = take;
  locks.request(NAME, { ifAvailable: true }, keep).catch(lost);
}
