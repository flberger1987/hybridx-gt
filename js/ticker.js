// A clock that keeps its pace while the window is covered. The browser slows the timers of a hidden page down to one a
// second, not those of a worker. Used to let the cars roll out gently when the driver switches to another window.
export function createTicker(ms, fn) {
  let worker = null;
  try { worker = new Worker(URL.createObjectURL(new Blob(['let t; onmessage = (e) => { clearInterval(t); if (e.data) t = setInterval(() => postMessage(0), e.data); };'], { type: 'text/javascript' }))); worker.onmessage = fn; worker.onerror = () => { worker = null; }; } catch { /* no worker: the caller stops at once */ }
  return { get works() { return worker !== null; }, start() { worker?.postMessage(ms); }, stop() { worker?.postMessage(0); } };
}
