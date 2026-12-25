// Game controllers: Xbox, PlayStation, Switch and all others that the browser reports in its standard layout. Pure: the page
// gives the snapshots (navigator.getGamepads()), see input-devices.js.
// The first controller drives the car in which the driver at this computer sits. Every other one is a driver of its own, like a
// phone, and gets a car of its own (rivals.js).
//   right trigger gas, left trigger brake, left stick steers      RB / R1, B / circle: gear up      LB / L1, X / square: down
//   Y / triangle camera      cross left, right: another car       Menu / Options: Automodus on, off
//   View / Share: stop all   A / cross: what the message offers
import { tr } from './i18n.js';
import { createPadReader } from './gamepad.js';

const KINDS = [[/xbox|xinput|045e/i, 'Xbox'], [/dualsense|0ce6|0df2/i, 'DualSense'], [/dualshock|playstation|054c|wireless controller/i, 'PlayStation'], [/switch|joy-?con|057e|pro controller/i, 'Switch'], [/8bitdo|2dc8/i, '8BitDo'], [/steam|28de/i, 'Steam'], [/stadia|18d1/i, 'Stadia'], [/logitech|046d/i, 'Logitech']];
export const kindOf = (id) => KINDS.find(([re]) => re.test(id))?.[1] ?? null;
const BUTTONS = [[0, 'yes'], [3, 'camera'], [8, 'stop'], [9, 'auto'], [14, 'prev'], [15, 'next']];
const dz = (v) => { const a = Math.abs(v); return a < 0.08 ? 0 : Math.sign(v) * Math.min(1, (a - 0.08) / 0.9); };

export function createPads() {
  const list = [];                     // { id, n, name, kind, index, reader, down: Set, pad }
  return {
    list,
    // Once per tick. Returns { joined, left } with the controllers that came and went.
    see(snapshots) {
      const now = [...(snapshots ?? [])].filter((p) => p && p.connected !== false && p.buttons?.length >= 8), joined = [], left = [];
      for (let i = list.length - 1; i >= 0; i--) if (!now.some((p) => (p.index ?? 0) === list[i].index)) left.push(...list.splice(i, 1));
      for (const p of now) {
        const index = p.index ?? 0; let e = list.find((q) => q.index === index);
        if (!e) { let n = 1; while (list.some((q) => q.n === n)) n++; const kind = kindOf(p.id ?? ''); e = { id: `g${index}`, n, kind, name: `${kind ? tr('{0}-Controller', kind) : tr('Controller')}${n > 1 ? ` ${n}` : ''}`, index, reader: createPadReader(), down: new Set() }; list.push(e); joined.push(e); }
        e.pad = p;
      }
      return { joined, left };
    },
    // The buttons that went down since the last call.
    pressed(e) { const out = []; for (const [i, what] of BUTTONS) { const on = !!e.pad?.buttons[i]?.pressed; if (on && !e.down.has(i)) out.push(what); on ? e.down.add(i) : e.down.delete(i); } return out; },
    // For a car of its own: { gas, steer }, each -1..1.
    sticks(e) { const b = e.pad?.buttons ?? [], v = (b[7]?.value ?? 0) - (b[6]?.value ?? 0); return { gas: Math.abs(v) < 0.02 ? 0 : v, steer: dz(e.pad?.axes[0] ?? 0) }; },
    // Not every browser and controller can.
    rumble(e, strong, weak, ms) { try { e.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); } catch { /* then without */ } },
  };
}
