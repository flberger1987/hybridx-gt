// The tones of the start lights: three low ones and a high one.
let ctx = null;
export function beep(high = false, volume = 0.5) {
  try {
    ctx ??= new AudioContext(); if (ctx.state === 'suspended') ctx.resume(); const t = ctx.currentTime, long = high ? 0.55 : 0.18, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = high ? 880 : 440; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.09 * volume, t + 0.008); g.gain.setValueAtTime(0.09 * volume, t + long - 0.04); g.gain.linearRampToValueAtTime(0, t + long);
    o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + long);
  } catch { /* no sound here */ }
}
