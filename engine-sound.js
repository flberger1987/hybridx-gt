// The sound of the cars. The engines are worked out in the audio thread (js/sound/): this class only opens the sound, turns
// what the page knows into a few numbers every 20 ms (control.js) and hands them over. Without AudioWorklet the browser's own
// oscillators take over (simple.js).
// iOS only allows audio after a user gesture: call unlock() from a pointer or click handler.
import { PARAMS, P } from './js/sound/params.js';
import { createControl } from './js/sound/control.js';

const REST_MS = 4000;                  // silent for this long: the audio thread may sleep

export class EngineSound {
  constructor() {
    this.ctx = null; this.node = null; this.simple = null; this.way = 'off'; this.params = null; this.control = createControl(); this.sent = new Float32Array(PARAMS.length).fill(NaN); this.last = 0; this.quiet = 0; this.away = false;
    // The window goes away: silence at once, whatever the page still says.
    globalThis.document?.addEventListener('visibilitychange', () => { this.away = document.hidden; if (this.away) this.hush(); });
    globalThis.window?.addEventListener('blur', () => { this.away = true; this.hush(); }); globalThis.window?.addEventListener('focus', () => { this.away = document.hidden; }); globalThis.window?.addEventListener('pagehide', () => this.hush());
  }

  // Gear and rpm that are heard, also where the app itself knows none: { model, gear (-1, 1..6), rpm (0..1), gas }.
  get state() { return this.control.state; }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = (this.ctx = new AC({ latencyHint: 'interactive' }));
      this.ready = this.load(ctx);
    }
    this.away = document.hidden;       // a finger on the page: it is back, even where no focus event comes
    if (this.ctx.state !== 'running') { this.asleep = false; this.ctx.resume(); }
  }
  async load(ctx) {
    try {
      if (!ctx.audioWorklet) throw new Error('no worklet');
      await ctx.audioWorklet.addModule(new URL('./js/sound/worklet.js', import.meta.url));
      const node = (this.node = new AudioWorkletNode(ctx, 'hybrid-sound', { numberOfInputs: 0, outputChannelCount: [2] }));
      this.params = PARAMS.map((n) => node.parameters.get(n)); node.onprocessorerror = () => { node.disconnect(); this.params = null; this.plain(ctx); }; node.connect(ctx.destination); this.way = 'worklet';
    } catch { await this.plain(ctx); }
  }
  async plain(ctx) { const { createSimple } = await import('./js/sound/simple.js'); this.simple = createSimple(ctx, ctx.destination); this.way = 'simple'; }

  // The engine is started again: the starter motor is heard with the next update.
  start() { this.control.start(); }
  hush() { const p = this.params?.[P.open]; if (p) { p.value = 0; this.sent[P.open] = 0; } this.control.values[P.open] = 0; this.simple?.set(this.control.values); }

  // Every 20 ms or so. Always: active (false = silence). Then one of
  //   { rpm 0..1, load 0..1, limiter }                 the old form, sudden steps of rpm count as shifts
  //   { speed -1..1, gas 0..1 or null, brake 0..1 }     no gears known: drivetrain.js shifts (null: nobody has a foot on the gas)
  //   { speed, gas, gear, rpm, limiter }                realistic mode, gears from sim.js
  // and, if known: model ('porsche' ...), view (camera), engine (runs or not), slip 0..1, volume, and from space.js others and own.
  update(u) {
    const now = performance.now(), dt = this.last ? Math.min(0.1, (now - this.last) / 1000) : 0.02; this.last = now;
    const active = !!u.active && !this.away, v = this.control.update(active === !!u.active ? u : { ...u, active }, dt);
    if (!this.ctx) return;             // no sound yet, but gear and rpm in state are right
    this.quiet = active ? 0 : this.quiet + dt * 1000;
    if (active && this.ctx.state === 'suspended' && this.asleep) { this.asleep = false; this.ctx.resume(); } else if (this.quiet > REST_MS && this.ctx.state === 'running') { this.asleep = true; this.ctx.suspend(); }
    if (this.simple) return this.simple.set(v);
    const { params, sent } = this; if (!params || this.asleep) return;
    for (let i = 0; i < v.length; i++) if (v[i] !== sent[i]) { sent[i] = v[i]; params[i].value = v[i]; }
  }
}
