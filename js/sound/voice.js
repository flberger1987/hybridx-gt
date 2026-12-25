// The own car's engine and gearbox. Pure: the same code runs in the audio worklet and in Node.
// Every cylinder pushes its burnt gas into a pipe when its exhaust valve opens. The pushes run through the pipes of that
// engine as pressure waves: runner, collector (three or four cylinders meet), turbine or crossover, main pipe, muffler, tail
// pipe, open end. Each change of the cross-section throws a part back. So the tone of an engine comes from its firing order,
// the bank each cylinder feeds and the pipes, not from filtered oscillators. Under load the pushes come as shocks and the open
// end is bent hard (dsp.js): that is where the tones up to 5 kHz come from.
// Nothing here takes memory while it runs.
import { buffer, PUSH, SHOCK, bend, PK, PN, SINE, SN, sin1, tone, Noise, Modes, pole, follow } from './dsp.js';

const LINE = 512, LM = LINE - 1, CYL = 8, SEG = 4;        // samples per delay line; second, main, can, tail
const HOT = [700, 640, 580, 540];                         // m/s: sound in the hot gas of the runner, second, main, can and tail
const OUTLET = 7;                         // level of the exhaust before it is bent; trim in engines.js sets how loud it comes out
const BLOW = 1.2;                         // how much of a bang goes straight into the ground, as a blow
const CALM = 0.35;                        // what is left of the drive without load; bangs keep all of it
const MESH = [1, 0.55, 0.42, 0.2, 0.12], DRIVE = [0.5, 0.28, 0.12];      // the multiples of the mesh tone: gear pair, final drive
const CRANK_REV = 250, CRANK_S = 0.62;
// Shift times in s, a pneumatic dog box: ignition cut, old gear out, new gear in.
const CUT = 0.058, OUT = 0.014, IN = 0.044, BLIP = 0.09;
const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);

export class Voice {
  constructor(fs, seed = 1) {
    this.fs = fs; this.noise = new Noise(seed); this.dice = new Noise(seed + 77);
    for (const name of ['ex0', 'ex1', 'intake', 'mech', 'gears', 'turbo', 'clack', 'hiss']) this[name] = buffer();
    this.white = buffer(); this.am = buffer(); this.push = buffer(); this.phase = new Float64Array(16);      // phases of the whining tones: gears, starter, turbine
    this.runF = new Float64Array(CYL * LINE); this.runB = new Float64Array(CYL * LINE); this.segF = new Float64Array(2 * SEG * LINE); this.segB = new Float64Array(2 * SEG * LINE); this.ink = new Float64Array(2 * LINE);
    this.runD = new Int32Array(CYL); this.runLp = new Float64Array(CYL); this.segD = new Float64Array(SEG); this.inC = new Float64Array(CYL);
    this.off = new Float64Array(CYL); this.bank = new Int32Array(CYL); this.own = new Float64Array(CYL); this.last = new Float64Array(CYL); this.lastIn = new Float64Array(CYL);
    this.burn = new Float64Array(CYL); this.pump = new Float64Array(CYL); this.late = new Float64Array(CYL); this.inv = new Float64Array(CYL); this.air = new Float64Array(CYL); this.fuel = new Float64Array(CYL); this.edge = new Float64Array(CYL); this.bent = new Float64Array(6); this.body = new Float64Array(2); this.sheen = new Float64Array(2); this.low0 = buffer(); this.low1 = buffer();
    this.turbLp = new Float64Array(2); this.soakLp = new Float64Array(2); this.endLp = new Float64Array(2); this.radLp = new Float64Array(2); this.steepP = new Float64Array(2); this.inkLp = new Float64Array(2); this.jetLp = new Float64Array(2); this.slow = new Float64Array(2); this.kSlow = pole(45, fs);
    // Bangs in the exhaust, two at a time in each pipe.
    this.popT = new Float64Array(4).fill(99); this.popA = new Float64Array(4); this.popK = new Float64Array(4);
    this.whineA = new Float64Array(8); this.whineTo = new Float64Array(8);
    this.box = new Modes([[96, 30, 0.009], [212, 24, 0.011], [437, 19, 0.016], [765, 15, 0.022], [1290, 11, 0.026], [2080, 8, 0.028], [3150, 5.5, 0.026], [4600, 3.5, 0.02], [6300, 2.2, 0.014]], fs);
    this.block = new Modes([[410, 9, 0.5], [880, 6, 0.5], [1490, 4.5, 0.55], [2380, 3, 0.5], [3600, 2.2, 0.4], [5200, 1.5, 0.25]], fs);
    this.reset();
  }
  reset() {
    this.mode = 0; this.started = 0; this.t = 0; this.rev = 0; this.revA = 0; this.theta = 0; this.load = 0; this.gas = 0; this.gear = 1; this.shift = 0; this.shiftT = 9; this.clacks = 0; this.wander = 0; this.lifted = 9; this.limDip = 0; this.limCut = false;
    this.flare = 0; this.spool = 0; this.blow = 0; this.blowT = 9; this.armed = false; this.w = 0; this.turn = 0; this.hit = 0; this.puff = 0; this.knock = 0; this.h3 = 0; this.air1 = this.air2 = this.s1 = this.s2 = 0; this.p1 = this.p2 = 0; this.starter = 0; this.wn = this.jn = this.thud = this.thudDc = this.thump = 0; this.wm = 0; this.h1 = this.h2 = 0; this.boxHp = 0; this.inkHp = 0; this.iw = 0; this.fired = 0; this.a0 = this.a1 = 0; this.cut = false;
    for (const a of [this.runF, this.runB, this.segF, this.segB, this.ink, this.runLp, this.turbLp, this.soakLp, this.endLp, this.radLp, this.steepP, this.inkLp, this.jetLp, this.slow, this.burn, this.pump, this.late, this.air, this.fuel, this.edge, this.body, this.sheen, this.whineA, this.whineTo]) a.fill(0);
    this.popT.fill(99); this.bent.fill(0); this.bent[1] = this.bent[3] = this.bent[5] = 1; this.chain = 0; this.push0 = 0; this.press = CALM; this.phase.fill(0); this.ring = 0; this.box.clear(); this.block.clear(); this.can?.clear();
  }
  setEngine(e, shell) {
    const { fs } = this, n = e.fires.length, rnd = new Noise(11); this.e = e; this.n = n; this.can = shell; this.reset();
    e.fires.forEach((f, i) => {
      this.off[i] = (f.deg + 1.2 * (1 + rnd.next())) / 720;      // no cam and no spark is exact to the degree: that fills the tones between the multiples
      this.bank[i] = f.bank; this.own[i] = 1 + e.uneven * rnd.next(); this.inv[i] = 1 / 30;
      this.runD[i] = Math.max(2, Math.round(e.runner * (1 + e.spread * rnd.next()) / HOT[0] * fs));
    });
    this.segD.set([e.second / HOT[1], e.main / HOT[2], e.can / HOT[2], e.tail / HOT[3]].map((s) => Math.max(3, Math.min(LINE - 20, s * fs))));
    this.inkD = Math.max(4, Math.round(2 * e.intake.runner / 350 * fs));
    this.join = 2 / (n / 2 + e.collector); this.area = e.collector;
    this.kCan = (1 - e.wide) / (1 + e.wide); this.kSoak = pole(e.soak, fs); this.kEnd = pole(560 / (2 * Math.PI * e.bore), fs); this.kRad = pole(1700, fs);
    this.kTurb = e.turbo ? pole(e.turbo.cut, fs) : 1; this.kRun = pole(7000, fs); this.kNoise = pole(4200, fs); this.kBody = pole(e.bodyHz, fs); this.kAir = pole(5500, fs); this.kThud = pole(380, fs);
    const w = 2 * Math.sin(Math.PI * Math.min(0.2, e.intake.box / fs)); this.boxF = w; this.boxQ = 1 / e.intake.q;
  }
  pop(bank, amp, ms) { const { popT, popA, popK } = this; let i = bank * 2; if (popT[i] * popK[i] < popT[i + 1] * popK[i + 1]) i++; popT[i] = 0; popA[i] = amp / this.press; popK[i] = 1000 / (ms * this.fs); }

  // Unburnt fuel goes off in both pipes at once.
  crack(k) { const { e, dice } = this; for (let b = 0; b < 2; b++) this.pop(b, k * e.bang * (0.8 + 0.5 * dice.unit()) * (0.5 + 0.5 * this.rev / e.limit), 0.25 + 0.5 * dice.unit()); }

  // The exhaust valve of cylinder c opens: how strong is the push?
  fire(c) {
    const { e, dice, load, own } = this, r = this.rev / e.limit, cold = this.mode !== 2, b = this.bank[c];
    let burn = 0, late = 0;
    const off = !cold && this.gas < 0.04 && r > 1.35 * e.idle / e.limit && this.shiftT > BLIP;
    if (cold || this.cut) { if (!cold) this.fuel[c] = 1; }
    else if (off) {
      // Off the gas the fuel is cut. What still burns, burns late, in the exhaust: it burbles and cracks.
      const wet = e.pops * Math.exp(-this.lifted / 0.75), per = 120 / (this.rev * this.n);           // s between two pushes
      burn = this.lifted < 0.05 ? 0.3 : 0.09 + 0.13 * dice.unit();
      if (dice.unit() < 0.06 * e.pops + 0.24 * wet) late = (0.15 + 0.65 * dice.unit()) * (0.35 + 0.65 * wet);
      // The bangs come in bunches: one lights the next. Most crack, every third is a thud.
      if (dice.unit() < (2 + 13 * wet) * per + this.chain) { this.chain = dice.unit() < 0.55 ? 0.3 * e.pops : 0; const thud = dice.unit() < 0.33; this.pop(b, (0.3 + dice.unit() ** 2) * (0.4 + 0.6 * r) * (0.5 + 0.6 * wet) * (thud ? 0.9 : 1.15), thud ? 0.7 + 0.9 * dice.unit() : 0.16 + 0.34 * dice.unit()); } else this.chain *= 0.7;
    } else {
      // No two pushes are the same: about 5 % at full load, much more at idle, where some hardly burn.
      const calm = clamp(load * 1.6 + r * 0.8 - 0.1), scatter = 0.048 + e.rough * 1.9 * (1 - calm) * (1 - calm);
      burn = (0.2 + 0.8 * Math.pow(load, 0.85)) * (1 + scatter * dice.bell() * 1.7);
      if (calm < 0.45 && dice.unit() < e.rough * 0.7 * (1 - calm)) { burn *= 0.35; late = 0.12; }
      if (this.fuel[c]) { this.fuel[c] = 0; burn *= 1.12; if (dice.unit() < 0.3 * e.bang) this.pop(b, 0.4 * (0.5 + dice.unit()), 0.35); }
    }
    this.burn[c] = own[c] * burn - 0.045 * (1 - Math.min(1, burn)); this.late[c] = late;
    // The harder it burns and the faster it turns, the steeper the front. Every push has its own.
    this.edge[c] = clamp(e.edge * (off ? 0.03 : 0.4 + 0.6 * Math.pow(Math.min(1, load), 0.8)) * (0.55 + 0.45 * r) * (1 + 0.15 * dice.next()));
    this.pump[c] = own[c] * (0.06 + 0.10 * burn) * (0.3 + 0.7 * r);
    this.inv[c] = e.sharp / (9 + 31 * r + 0.8 * dice.next());               // degrees until the peak: the gas needs its time, not its angle
    this.knock += (0.10 + 0.55 * burn) * (0.75 + 0.5 * dice.unit());
    this.fired++;
  }

  // Once per block: speed, load, what the gearbox does. c: { engine (number of the start, 0 = off), rpm, gas, gear, speed, limiter, rate }.
  plan(n, c) {
    const { e, dice } = this, dt = n / this.fs, idle = e.idle, gasBefore = this.gas; this.t += dt; this.shiftT += dt;
    this.gas += (c.gas - this.gas) * follow(dt, 0.012);
    if (c.engine > 0 && c.engine !== this.started) { this.started = c.engine; this.mode = 1; this.t = 0; }
    if (c.engine <= 0 && (this.mode === 1 || this.mode === 2)) { this.mode = 3; this.t = 0; }
    if (c.engine <= 0) this.started = 0;
    if (c.gear !== this.gear) {
      const dir = c.gear > 0 && this.gear > 0 ? Math.sign(c.gear - this.gear) : 0; this.gear = c.gear;
      if (this.mode === 2) { this.shift = dir; this.shiftT = dir ? 0 : 0.03; this.clacks = 0; if (dir) this.puff = 1; }
    }
    const s = this.shiftT, up = this.shift > 0 && s < 0.6, down = this.shift < 0 && s < 0.6;
    // Dogs: out of the old gear, into the new one.
    if (this.clacks === 0 && s >= OUT && s < 0.3) { this.clacks = 1; this.hit += up || down ? 0.3 : 0.12; }
    if (this.clacks === 2 && up && s >= CUT - 0.004 && s < 0.3) { this.clacks = 3; if (this.gas > 0.4) this.crack(1.5); }      // the first spark lights what lies in the pipes: the loudest moment of the shift
    if (this.clacks === 1 && s >= IN && s < 0.3) { this.clacks = 2; this.hit += (up ? 0.75 + 0.45 * this.gas : down ? 0.8 : 0.3) * (0.85 + 0.3 * dice.unit()); this.box.tune(0.94 + 0.12 * dice.unit()); if (up && this.gas > 0.4) this.crack(0.4); }

    let to = this.rev, tau = 0.016, load = this.gas, wob = 0, bark = 0; this.cut = false;
    if (this.mode === 0) { to = 0; load = 0; }
    else if (this.mode === 1) {
      // The starter turns it over, every compression slows it down.
      to = CRANK_REV * (1 + 0.28 * sin1(this.theta * this.n)); tau = this.t < 0.1 ? 0.05 : 0.02; load = 0; this.starter = clamp(this.t / 0.03);
      if (this.t > CRANK_S * (c.gas > 0.1 || c.speed > 0.05 ? 0.55 : 1)) { this.mode = 2; this.t = 0; this.flare = 1; this.lifted = 0; this.wander = 0; }
    } else if (this.mode === 3) { to = Math.max(0, this.rev - (this.rev * 1.35 + 750) * dt); tau = 0.002; load = 0; if (to < 60) { this.mode = 0; to = 0; } }
    else {
      const r = clamp(c.rpm), want = Math.max(idle, r * e.limit), quiet = clamp(1.6 - want / idle);
      bark = quiet;
      this.wander += (dice.bell() * 0.35 * Math.sqrt(dt) - this.wander * dt / 0.35);
      // It catches, revs up once and settles.
      if (this.flare > 0) { this.flare = this.t < 0.16 ? this.t / 0.16 : Math.exp(-(this.t - 0.16) / 0.3); if (this.t > 1.6) this.flare = 0; if (this.t < 0.2) load = Math.max(load, 0.5); tau = 0.035; }
      to = Math.max(want * (1 + this.wander * (0.012 + 0.22 * quiet)), idle * (1 + 1.6 * this.flare) * (1 + this.wander * 0.24 * quiet));
      load = Math.max(load, 0.02);
      const limited = c.limiter > 0.5 && s > 0.12;
      if (limited || this.limDip < -0.004) {
        // The limiter cuts the ignition until the engine has lost some speed.
        if (this.limCut) { this.limDip -= 0.85 * dt / Math.sqrt(e.inertia); if (this.limDip < -0.027 || !limited) this.limCut = false; } else { this.limDip = Math.min(0, this.limDip + 0.8 * dt); if (this.limDip >= 0 && limited) this.limCut = true; }
        this.cut = this.limCut; to *= 1 + this.limDip;
      } else { this.limDip = 0; this.limCut = false; }
      if (up) {
        if (s < CUT) { this.cut = true; to = s < OUT ? this.rev : to; tau = 0.011; }
        else { load = Math.min(1.25, load * (1 + 0.22 * Math.exp(-(s - CUT) / 0.05))); }
        if (s > IN) wob = 0.016 * Math.exp(-(s - IN) / 0.1) * sin1((s - IN) * 8.7) * (0.3 + 0.7 * this.gas);
      } else if (down) {
        if (s < BLIP) { load = Math.max(load, s > 0.006 ? 0.62 : 0); tau = 0.017; if (s < OUT) to = Math.max(this.rev, Math.min(to, this.rev * 1.03)); this.lifted = 0; }
        if (s > IN) wob = -0.011 * Math.exp(-(s - IN) / 0.09) * sin1((s - IN) * 7.9);
      }
    }
    this.lifted = this.gas < 0.04 ? this.lifted + dt : 0;
    if (this.mode !== 1) this.starter = Math.max(0, this.starter - dt / 0.09);
    this.revA += (to - this.revA) * follow(dt, tau); this.revTo = (this.mode === 2 ? this.rev + (this.revA * (1 + wob) - this.rev) * follow(dt, Math.min(tau, 0.014)) : (this.revA = this.revA));
    this.load += (load * (1 + wob * 6) - this.load) * follow(dt, 0.006);
    // The gas follows the load: a closed throttle leaves the same pipes dull and quiet, a floored one screams. At idle each push
    // barks alone, and its overtones are all a small speaker can play of it.
    this.press = Math.min(1, CALM + (1 - CALM) * Math.pow(clamp(this.load), 0.6) + 0.7 * bark);

    // Turbine speed 0..1, and the air that is let off when the throttle closes.
    const tb = e.turbo;
    if (tb) {
      const flow = clamp((0.14 + 0.88 * this.load) * Math.pow(this.rev / e.limit, 0.75) * (1 + 0.1 * this.wander)); this.spool += (flow - this.spool) * follow(dt, flow > this.spool ? tb.up : tb.down);
      if (this.gas > 0.45) this.armed = true;
      if (this.armed && this.gas < 0.12 && gasBefore >= this.gas) { this.armed = false; if (this.spool > 0.3) { this.blow = this.spool; this.blowT = 0; } }
      this.blowT += dt;
    }
  }

  process(n, c) {
    const { e, noise } = this, { fs } = this;
    const asleep = this.mode === 0 && c.engine <= 0; this.plan(n, c);
    if (asleep && this.rev < 1) { this.still(n); return; }
    this.exhaust(n, c.rate, e); this.breath(n, e); this.metal(n, c, e); if (e.turbo) this.wheel(n, c.rate, e.turbo, noise, fs);
  }
  still(n) { for (const b of [this.ex0, this.ex1, this.intake, this.mech, this.gears, this.turbo, this.clack, this.hiss]) b.fill(0, 0, n); }

  exhaust(n, rate, e) {
    const { fs, noise, kNoise, off, last, edge, burn, pump, late, inv, bank, runF, runB, runD, runLp, inC, segF, segB, segD, turbLp, soakLp, endLp, radLp, steepP, popT, popA, popK, jetLp, slow, kSlow } = this, cyl = this.n, tb = e.turbo;
    const { white: nw, ex0, ex1, low0, low1, body, kBody, bent } = this; noise.fill(nw, n);
    const D2 = segD[0], D3 = segD[1], D4 = segD[2] | 0, D5 = segD[3] | 0, D5b = Math.min(LM - 1, segD[3] * (1 + e.odd) | 0), D2b = D2 | 0, D3b = D3 | 0, { kCan, kSoak, kEnd, kRad, kTurb, kRun, join, area } = this, kOut = -kCan;
    const seal = e.seal, pass = tb ? tb.pass : 0.985, back = tb ? tb.back : 0, cross = e.cross, sum = 1 - cross;
    const dRev = (this.revTo - this.rev) / n, r = Math.max(0.02, this.rev / e.limit), level = (r < 0.4 ? Math.pow(0.4 / r, 0.3) : Math.pow(r / 0.4, 0.25)) * 1.1, steep = e.steep * (fs / 48000), turb = e.turb;
    // The pushes also shake the car and the ground, past all pipes: the deep firing tone stays, whatever the pipes swallow at this speed.
    const { push, kThud } = this, weak = 1 - e.half, shake = 0.3 + 0.7 * clamp(this.load), blow = BLOW * kThud / shake, dThump = (e.thump * shake - this.thump) / n; let { theta, rev, w, wn, jn, thud, thudDc, thump } = this;
    for (let i = 0; i < n; i++) {
      rev += dRev; theta += rev * rate / (120 * fs); if (theta >= 1) theta -= 1;
      const white = nw[i]; wn += (white - wn) * kNoise; jn += (wn - jn) * kNoise; w = (w + 1) & LM;
      let j0 = 0, j1 = 0, all = 0;
      for (let k = 0; k < cyl; k++) {
        let ph = theta - off[k]; if (ph < 0) ph += 1; if (ph < last[k]) this.fire(k); last[k] = ph;
        const deg = ph * 720, at = k * LINE, d = runD[k]; let src = 0, hold = seal;
        if (deg < 280) {
          const x = deg * inv[k] * PK; if (x < PN) { const j = x | 0, f = x - j, a = PUSH[j] + (PUSH[j + 1] - PUSH[j]) * f; src = burn[k] * (a + (SHOCK[j] + (SHOCK[j + 1] - SHOCK[j]) * f - a) * edge[k]); }
          if (deg > 30 && deg < 240) { const y = (deg - 30) / 210, q = 4 * y * (1 - y); src += pump[k] * q * q; hold -= 0.55 * q; }
          if (late[k] > 0 && deg > 40) src += late[k] * PUSH[((deg - 40) / 62 * PK) | 0] * (1 + 0.8 * wn);
          all += bank[k] ? src * weak : src; src *= 1 + turb * jn;
        }
        // Back from the collector to the valve and on again.
        runLp[k] += (runB[at + ((w - d) & LM)] - runLp[k]) * kRun; runF[at + w] = src * level + hold * runLp[k];
        const x = 0.975 * runF[at + ((w - d) & LM)]; inC[k] = x; if (bank[k]) j1 += x; else j0 += x;
      }
      thud += (all * level - thud) * kThud; thudDc += (thud - thudDc) * kSlow; thump += dThump; push[i] = (thud - thudDc) * thump;
      let m0 = 0, m1 = 0;
      for (let b = 0; b < 2; b++) {
        const s = b * SEG * LINE, back2 = segB[s + ((w - D2b) & LM)] * 0.98;
        // Bangs start where the runners meet.
        let bang = 0; for (let q = b * 2; q < b * 2 + 2; q++) if (popT[q] < 60000) { const x = (popT[q] += 1) * popK[q]; if (x < 60) bang += popA[q] * ((x < 8.9 ? SHOCK[(x * PK) | 0] : 0) * 1.7 + (0.7 * wn + 0.5 * white) * Math.exp(-x * 0.24)); else popT[q] = 99999; }
        thud += bang * blow; const p = join * ((b ? j1 : j0) + area * back2) + bang; for (let k = 0; k < cyl; k++) if (bank[k] === b) runB[k * LINE + w] = p - inC[k];
        segF[s + w] = p - back2;
        // Loud waves steepen on their way: the peak runs faster than the foot.
        const pos = D2 - clamp(steepP[b] * steep * 0.45, -6, D2 * 0.4), i0 = pos | 0, f = pos - i0; let x = segF[s + ((w - i0) & LM)]; x += (segF[s + ((w - i0 - 1) & LM)] - x) * f; steepP[b] = x;
        turbLp[b] += (x - turbLp[b]) * kTurb; const y = turbLp[b] * pass; if (b) m1 = y; else m0 = y;
      }
      for (let b = 0; b < 2; b++) {
        const s = b * SEG * LINE, a = s + LINE, h = a + LINE, t = h + LINE, out = b ? D5b : D5;
        segF[a + w] = b ? m1 * sum + m0 * cross : m0 * sum + m1 * cross;
        const r3 = segB[a + ((w - D3b) & LM)], o3 = segB[(s ? 0 : SEG * LINE) + LINE + ((w - D3b) & LM)]; segB[s + w] = back * segF[s + ((w - D2b) & LM)] + 0.97 * pass * (sum * r3 + cross * o3);
        let x = segF[a + ((w - D3b) & LM)]; const pos = D3 - clamp(x * steep, -6, D3 * 0.5), i0 = pos | 0, f = pos - i0; x = segF[a + ((w - i0) & LM)]; x += (segF[a + ((w - i0 - 1) & LM)] - x) * f; x *= 0.975;
        const cb = segB[h + ((w - D4) & LM)]; segB[a + w] = kCan * x + (1 - kCan) * cb; segF[h + w] = (1 + kCan) * x - kCan * cb;
        soakLp[b] += (segF[h + ((w - D4) & LM)] - soakLp[b]) * kSoak; const cf = soakLp[b] * 0.93, bt = segB[t + ((w - out) & LM)];
        segB[h + w] = (kOut * cf + (1 - kOut) * bt) * 0.93; segF[t + w] = (1 + kOut) * cf - kOut * bt;
        // The open end throws the low tones back upside down and lets the high ones out. Outside one hears the change of the flow, near the ground a little of the flow itself.
        const pe = segF[t + ((w - out) & LM)]; endLp[b] += (pe - endLp[b]) * kEnd; segB[t + w] = -0.93 * endLp[b];
        const u = pe + 0.93 * endLp[b]; radLp[b] += (u - radLp[b]) * kRad; jetLp[b] += (u * u - jetLp[b]) * 0.12;
        slow[b] += (radLp[b] - slow[b]) * kSlow; const y = (u - radLp[b] + (radLp[b] - slow[b]) * e.bass + e.jet * 0.11 * Math.min(4, jetLp[b]) * (0.4 * jn + 0.6 * wn)) * OUTLET; body[b] += (y - body[b]) * kBody; if (b) { low1[i] = body[1]; ex1[i] = y - body[1]; } else { low0[i] = body[0]; ex0[i] = y - body[0]; }
      }
    }
    this.theta = theta; this.rev = rev; this.w = w; this.wn = wn; this.jn = jn; this.thud = thud; this.thudDc = thudDc; this.thump = thump;
    // Above the body everything is bent hard, the body itself stays clean: a deep tone in the same bend would push all others aside.
    const g = e.rasp / e.drive, d0 = this.push0, d1 = (this.push0 = e.drive * this.press); bend(ex0, n, d0, d1, e.bias, g, bent, 0); bend(ex1, n, d0, d1, e.bias, g, bent, 2);
    // Thin steel close to the ear: the tones above 4 kHz come up a little, the ones from 2.5 to 4 kHz that hurt do not.
    const { kAir, sheen } = this, { body: low, lean } = e, air = e.air * (d1 / e.drive - CALM) / (1 - CALM); let s0 = sheen[0], s1 = sheen[1];
    for (let i = 0; i < n; i++) { const a = ex0[i], b = ex1[i]; s0 += (a - s0) * kAir; s1 += (b - s1) * kAir; ex0[i] = (a + (a - s0) * air + low0[i] * low) * (1 + lean) + push[i]; ex1[i] = (b + (b - s1) * air + low1[i] * low) * (1 - lean) + push[i]; }
    sheen[0] = s0; sheen[1] = s1;
  }

  // The intake: every cylinder sucks, the runners answer, the air box hums. Loud only with the throttle open.
  breath(n, e) {
    const { ink, inkLp, bank, off, noise, inkD, boxF, boxQ, fs } = this, q = e.intake, cyl = this.n, open = 0.05 + 0.95 * Math.pow(clamp(this.load), 0.9), r = this.rev / e.limit, step = this.rev / (120 * fs), level = q.level * open * (0.35 + 0.65 * r) * 0.75, hiss = q.hiss * 0.22;
    const { white } = this; noise.fill(white, n); let th = this.theta - step * n, { s1, s2, inkHp, iw } = this;
    for (let i = 0; i < n; i++) {
      th += step; let a = 0, b = 0;
      for (let k = 0; k < cyl; k++) { let ph = th - off[k] - 0.29; ph -= Math.floor(ph); if (ph < 0.34) { const y = ph / 0.34, x = 4 * y * (1 - y); if (bank[k]) b += x * x; else a += x * x; } }
      iw = (iw + 1) & LM;
      const ra = ink[(iw - inkD) & LM], rb = ink[LINE + ((iw - inkD) & LM)]; inkLp[0] += (ra - inkLp[0]) * 0.45; inkLp[1] += (rb - inkLp[1]) * 0.45;
      const x0 = (ink[iw] = a - 0.66 * inkLp[0]), x1 = (ink[LINE + iw] = b - 0.66 * inkLp[1]), x = (x0 + x1) * level;
      s1 += boxF * s2; const hp = x - s1 - boxQ * s2; s2 += boxF * hp; inkHp += (x - inkHp) * 0.13; this.intake[i] = s2 * 0.85 + (x - inkHp) * 0.65 + (a + b) * level * hiss * white[i];
    }
    bend(this.intake, n, q.drive / q.level, q.drive / q.level, 0.5, q.level / q.drive * 1.3, this.bent, 4);      // the flaps and the thin air box do not follow evenly: a roar instead of a hum
    this.s1 = s1; this.s2 = s2; this.inkHp = inkHp; this.iw = iw;
  }

  // Valves, pistons, starter, gear wheels, the blow of the dogs and the air of the shift actuator.
  metal(n, c, e) {
    const { fs, noise, block, box, whineA, whineTo, white, push, am, phase, mech, gears, clack, hiss } = this, r = this.rev / e.limit, g = Math.max(1, this.gear) - 1, speed = clamp(c.speed), roll = clamp(speed * 9), turnF = this.rev / 60 / fs;
    noise.fill(white, n); mech.fill(0, 0, n); gears.fill(0, 0, n); clack.fill(0, 0, n); hiss.fill(0, 0, n);
    // Combustion shakes the block, the valves tick.
    const valve = (0.035 + 0.04 * r) * 0.3, knockK = Math.exp(-1 / (0.00018 * fs)), cyl = e.fires.length; let { turn, knock } = this;
    for (let i = 0; i < n; i++) {
      knock *= knockK; turn += turnF; if (turn >= 1) turn -= 1; const q = turn * cyl, d = Math.abs(q - (q | 0) - 0.5); push[i] = knock * 0.012 + (d < 0.11 ? white[i] * valve * (1 - d / 0.11) : 0);
      // A wheel is never quite round: the tone of the gears swells once per turn.
      am[i] = 0.8 + 0.3 * SINE[(turn * SN) | 0] + 0.16 * SINE[((turn * 2 * SN) | 0) % SN];
    }
    this.turn = turn; this.knock = knock; block.run(push, mech, n, 1);
    // The starter drives 128 teeth on the flywheel and lets go when the engine runs.
    if (this.starter > 0) { const f = Math.min(this.rev, 420) / 60 * 128 / fs, a = this.starter; tone(mech, n, phase, 10, f, 0.05 * a, 0.05 * a); tone(mech, n, phase, 11, f * 2, 0.032 * a, 0.032 * a); tone(mech, n, phase, 12, f * 3, 0.018 * a, 0.018 * a); for (let i = 0; i < n; i++) mech[i] += white[i] * 0.02 * a; }
    // The teeth press harder under load. Straight-cut wheels sing on the mesh tone and its multiples, the housing picks some out.
    this.wm += (this.dice.bell() - this.wm) * 0.08; const mesh = this.rev / 60 * e.teeth[Math.min(g, e.teeth.length - 1)] * c.rate * (1 + this.wm * 0.0018), last = speed * e.final * 175 * c.rate, press = roll * (0.16 + 0.84 * Math.abs(this.load - 0.12)) * (0.25 + 0.75 * r) * e.whine * (1 + 0.35 * this.wm);
    if (roll > 0 || whineA[0] > 1e-5) for (let k = 0; k < 8; k++) {
      const f = k < 5 ? mesh * (k + 1) : last * (k - 4), peak = 1 / (1 + ((f - 1150) / 420) ** 2) + 0.9 / (1 + ((f - 2350) / 600) ** 2) + 0.5 / (1 + ((f - 4300) / 900) ** 2), was = whineA[k];
      whineTo[k] = f > fs * 0.42 || f < 30 ? 0 : 0.35 * (k < 5 ? MESH[k] * press : DRIVE[k - 5] * roll * (0.3 + 0.7 * press) * (0.3 + 0.7 * speed)) * (0.22 + peak);
      whineA[k] += (whineTo[k] - was) * 0.4; if (was > 1e-6 || whineA[k] > 1e-6) tone(gears, n, phase, k, Math.min(0.45, f / fs), was, whineA[k]);
    }
    for (let i = 0; i < n; i++) gears[i] *= am[i];
    // The dogs hit: a short burst rings the housing. The actuator lets its air go.
    if (this.hit > 1e-5) { const k = Math.exp(-1 / (0.0011 * fs)); let h = this.hit; for (let i = 0; i < n; i++) { h *= k; push[i] = h * (0.55 + 0.45 * white[i]); } this.hit = h; this.ring = 0.4; } else push.fill(0, 0, n);
    if (this.ring > 0) { this.ring -= n / fs; box.run(push, clack, n, 1); }
    if (this.puff > 1e-4) { const k = Math.exp(-1 / (0.03 * fs)); let { puff, p1, p2, boxHp } = this; const open = Math.min(1, this.shiftT * 180); for (let i = 0; i < n; i++) { puff *= k; const h = white[i] - boxHp; boxHp += h * 0.36; p1 += 0.62 * p2; const q = h - p1 - 0.7 * p2; p2 += 0.62 * q; hiss[i] = (p2 * 0.8 + h * 0.25) * puff * open; } this.puff = puff; this.p1 = p1; this.p2 = p2; this.boxHp = boxHp; }
  }

  // Turbocharger: the shaft whistles, the air rushes, and blows off when the throttle closes.
  wheel(n, rate, tb, noise, fs) {
    const { turbo, phase, white } = this, f = Math.min(0.4, (420 + (tb.top - 420) * Math.pow(this.spool, 0.8)) * rate / fs), was = this.a0, a = (this.a0 = tb.whistle * this.spool * this.spool), rush = tb.hiss * this.spool * (0.25 + 0.75 * this.load), t0 = this.blowT, blows = this.blow > 0.01 && t0 < 0.7;
    const kB = 2 * Math.sin(Math.PI * Math.min(0.2, (1500 + 3400 * Math.exp(-t0 / 0.13)) / fs)), kR = 2 * Math.sin(Math.PI * Math.min(0.2, (1200 + 2600 * this.spool) / fs));
    noise.fill(white, n); let { air1, air2, h1, h2, h3, a1 } = this; const env0 = Math.exp(-t0 / tb.fall) * this.blow * tb.blow, fall = Math.exp(-1 / (tb.fall * fs)); let env = env0;
    for (let i = 0; i < n; i++) {
      const x = white[i]; h1 += kR * h2; const q = x - h1 - 1.1 * h2; h2 += kR * q; h3 += (h2 - h3) * 0.35; a1 += (rush - a1) * 0.01; let y = a1 * h3;
      if (blows) { const t = t0 + i / fs, ph = t * 27 + 0.25; env *= fall; air1 += kB * air2; const z = x - air1 - 0.8 * air2; air2 += kB * z; y += Math.min(1, t * 250) * env * (1 - tb.flutter * (0.5 + 0.5 * SINE[((ph - (ph | 0)) * SN) | 0])) * (air2 * 0.8 + z * 0.15); }
      turbo[i] = y;
    }
    this.air1 = air1; this.air2 = air2; this.h1 = h1; this.h2 = h2; this.h3 = h3; this.a1 = a1;
    tone(turbo, n, phase, 13, f, was, a); tone(turbo, n, phase, 14, Math.min(0.45, f * 2), was * 0.3, a * 0.3);
  }
}
