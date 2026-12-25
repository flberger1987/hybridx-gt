// Runs in the audio thread. The values come as audio parameters: no messages, so nothing has to be cleaned up there.
import { Synth } from './synth.js';
import { PARAMS, DEFAULTS } from './params.js';

class HybridSound extends AudioWorkletProcessor {
  static get parameterDescriptors() { return PARAMS.map((name) => ({ name, defaultValue: DEFAULTS[name], automationRate: 'k-rate' })); }
  constructor() { super(); this.synth = new Synth(sampleRate); this.values = new Float32Array(PARAMS.length); this.spare = new Float32Array(4096); }
  process(_, outputs, parameters) {
    const { values } = this, out = outputs[0], l = out[0]; for (let i = 0; i < values.length; i++) values[i] = parameters[PARAMS[i]][0];
    this.synth.process(values, l, out.length > 1 ? out[1] : this.spare, l.length); return true;
  }
}
registerProcessor('hybrid-sound', HybridSound);
