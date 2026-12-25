// From what the page knows (update) to the values of the audio thread (params.js). Pure, one call every 20 ms or so.
import { ENGINES, MODELS, DEFAULT_ENGINE } from './engines.js';
import { createDrivetrain, slipRpm } from './drivetrain.js';
import { PARAMS, P, F, FAR_AT, FAR_SIZE, FARS, VIEWS, DEFAULTS } from './params.js';

const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, Number.isFinite(x) ? x : 0));      // no NaN may reach the filters, it would stay there
const SOUND = 340;                     // m/s, for the Doppler effect
const JUMP = 0.12;                     // rpm step that must be a shift when nobody tells the gear
const SHIFT_S = 0.16;                  // the app takes the load away while it shifts; the voice does that itself, so it gets the pedal from before
const PAUSE_S = 2;                     // old callers: after this much silence the engine is started again
const place = (model) => Math.max(0, MODELS.indexOf(model));

// The pitch of something that comes nearer or goes away. A correction of the place is no movement: jumps are left out.
function createDoppler() {
  let last = null, v = 0;
  return (dist, dt) => { const now = last === null || dt <= 0 ? 0 : (dist - last) / dt; last = dist; v += ((Math.abs(now) > 160 ? 0 : clamp(now, -90, 90)) - v) * (1 - Math.exp(-dt / 0.12)); return SOUND / (SOUND + v); };
}

export function createControl() {
  const values = Float32Array.from(PARAMS, (n) => DEFAULTS[n]), state = { model: DEFAULT_ENGINE, gear: 1, rpm: 0, gas: 0 }, far = new Map(), slots = Array(FARS).fill(null);
  const train = createDrivetrain({ tops: ENGINES[state.model].tops, idle: ENGINES[state.model].idle / ENGINES[state.model].limit }), own = createDoppler();
  let starts = 0, running = false, closed = 9, lastRpm = 0, lastLoad = 0, held = 9, fake = 3;

  // The other cars. A slot stays with its car as long as it can be heard.
  function others(list, dt) {
    const near = [...list].sort((a, b) => a.dist - b.dist).slice(0, FARS), keys = new Set(near.map((c) => c.key));
    slots.forEach((k, i) => { if (k !== null && !keys.has(k)) { values[FAR_AT + i * FAR_SIZE + F.level] = 0; slots[i] = null; far.delete(k); } });
    for (const c of near) {
      let i = slots.indexOf(c.key); if (i < 0) { i = slots.indexOf(null); if (i < 0) continue; slots[i] = c.key; }
      const model = ENGINES[c.model] ? c.model : DEFAULT_ENGINE, e = ENGINES[model]; let f = far.get(c.key);
      if (!f || f.model !== model) far.set(c.key, (f = { model, train: createDrivetrain({ tops: e.tops, idle: e.idle / e.limit }), pitch: createDoppler() }));
      const t = f.train.step(dt, { speed: clamp(c.speed, -1), gas: c.gas ?? null, brake: clamp(c.brake) }), at = FAR_AT + i * FAR_SIZE;
      values[at + F.level] = clamp(c.level ?? 1); values[at + F.model] = place(model); values[at + F.rpm] = t.rpm; values[at + F.gas] = t.gas; values[at + F.gear] = t.gear; values[at + F.dist] = clamp(c.dist, 0, 999); values[at + F.side] = clamp(c.side ?? 0, -1, 1); values[at + F.pitch] = f.pitch(clamp(c.dist, 0, 999), dt);
    }
  }

  return {
    values, state,
    // The next start of the engine is heard with the starter motor.
    start() { running = false; },
    // Old form: { rpm, load, limiter, active }. New: { model, view, speed, gas, brake, engine, active, slip, volume, others, own } and
    // in realistic mode also { gear, rpm, limiter }. See engine-sound.js.
    update(u, dt = 0.02) {
      const model = ENGINES[u.model] ? u.model : u.model ? DEFAULT_ENGINE : state.model, e = ENGINES[model], idle = e.idle / e.limit, active = !!u.active, on = u.engine ?? (active || (running && closed < PAUSE_S));
      if (model !== state.model) { state.model = model; train.setCar(e.tops, idle); }
      values[P.beat] = (values[P.beat] + 1) % 65536;
      closed = active ? 0 : closed + dt;
      if (on && !running) starts++; running = on;
      let gear, rpm, gas, limiter = !!u.limiter;
      if (u.gear !== undefined && u.rpm !== undefined) {
        // Realistic mode: gear and rpm are the app's. Its load is gone while it shifts.
        gear = u.gear; gas = clamp(u.gas ?? u.load ?? 0); held = gear !== state.gear ? 0 : held + dt; if (held < SHIFT_S && gas === 0) gas = lastLoad; else lastLoad = gas;
        rpm = Math.abs(gear) === 1 ? slipRpm(clamp(u.rpm), gas, idle) : Math.max(idle, clamp(u.rpm)); train.reset();
      } else if (u.speed !== undefined) {
        const t = train.step(dt, { speed: clamp(u.speed, -1), gas: u.gas ?? null, brake: clamp(u.brake) }); ({ gear, rpm, gas } = t); limiter = false;
      } else {
        // Only rpm and load: a sudden step of the rpm is a shift.
        const r = clamp(u.rpm), d = r - lastRpm; lastRpm = r; if (Math.abs(d) > JUMP && r > 0.2 && active) fake = clamp(fake - Math.sign(d), 1, 6);
        gear = fake; gas = clamp(u.load); rpm = Math.max(idle, r);
      }
      Object.assign(state, { gear, rpm, gas });
      values[P.open] = active ? 1 : 0; values[P.engine] = on ? starts : 0; values[P.rpm] = rpm; values[P.gas] = gas; values[P.gear] = gear; values[P.limiter] = limiter ? 1 : 0; values[P.model] = place(model);
      values[P.speed] = clamp(Math.abs(u.speed ?? rpm * 0.6)); values[P.slip] = clamp(u.slip ?? 0); values[P.view] = Math.max(0, VIEWS.indexOf(u.view ?? 'cockpit')); values[P.volume] = clamp(u.volume ?? 1, 0, 1.5);
      const o = u.own; values[P.away] = o ? clamp(14 / (4 + clamp(o.dist, 0, 999)), 0.05, 1.3) : 1; values[P.pan] = o ? clamp(o.side ?? 0, -1, 1) : 0; values[P.rate] = o ? own(clamp(o.dist, 0, 999), dt) : 1;
      others(u.others ?? [], dt);
      return values;
    },
  };
}
