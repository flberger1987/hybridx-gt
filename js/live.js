// Sends the drive to the local server while it happens, so it can be watched from outside the browser (tools/live.mjs).
// Only on this computer: the page must come from localhost, and the server must have been started with --live.
// Lines: { type: 'start' | 'event' | 'rows', ... }. rows: like in the saved recording (calibration.js).
// The other way round, tools/command.mjs leaves commands on the server: { id, at (ms since 1970), ... }. The page asks for
// them, does each once, and ignores old ones, so nothing starts by itself after a reload.
const EVERY_MS = 300, KEEP = 400, FRESH_MS = 4000;

export function createLive({ fetcher = (...a) => fetch(...a), host = globalThis.location?.hostname, setTimer = setInterval, clock = () => Date.now() } = {}) {
  let on = false, rows = [], lines = [], busy = false, done = null, obey = null, asking = false;
  async function ask() {
    if (!obey || asking) return; asking = true;
    try { const r = await fetcher('/live/command'); if (r.status === 200) { const c = await r.json(); if (c.id !== done && Math.abs(clock() - c.at) < FRESH_MS) { done = c.id; obey(c); } } } catch { /* next time */ }
    asking = false;
  }
  async function flush() {
    if (!on || busy || (!rows.length && !lines.length)) return;
    const out = [...lines, ...(rows.length ? [{ type: 'rows', rows }] : [])]; lines = []; rows = []; busy = true;
    try { await fetcher('/live', { method: 'POST', headers: { 'content-type': 'application/x-ndjson' }, body: out.map((l) => JSON.stringify(l)).join('\n') + '\n', keepalive: false }); }
    catch { /* the server is gone: drop these, try the next */ }
    busy = false;
  }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(host);
  const ready = local ? fetcher('/live').then((r) => { on = r.ok; if (on) { setTimer(flush, EVERY_MS); setTimer(ask, 500); } return on; }).catch(() => false) : Promise.resolve(false);
  return {
    ready, flush, ask, onCommand(fn) { obey = fn; }, get on() { return on; },
    row(r) { if (on) { rows.push(r); if (rows.length > KEEP) rows.shift(); } },
    event(name, data = {}) { if (on) lines.push({ type: 'event', ms: Math.round(performance.now()), name, ...data }); },
    start(data) { if (on) { rows = []; lines = [{ type: 'start', at: new Date().toISOString(), ms: Math.round(performance.now()), ...data }]; } },
  };
}
