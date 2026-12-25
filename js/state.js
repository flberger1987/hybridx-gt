// Shared singletons: the drive core, the sound engine and the car session.
// Every module imports these instead of passing them around.
import { createDrive } from './drive.js';
import { EngineSound } from '../engine-sound.js';
import { cfg } from './settings.js';
import { createCarSession } from './car-session.js';
import { webBluetoothTransport } from './web-bluetooth.js';
import { createDemoCar } from './demo-car.js';

export const $ = (id) => document.getElementById(id);

// The drive core owns the controls and the simulation. Inputs report through its hands (see drive.js).
export const drive = createDrive({ cfg });
export const sim = drive.sim;
export const engine = new EngineSound();

// demo.on: the next connect uses the simulated car instead of Bluetooth. It drives on the scanned track, if there is one.
export const demo = { on: false };
export const ble = webBluetoothTransport(navigator.bluetooth);
const transport = { available: () => ble.available(), request: () => (demo.on ? createDemoCar(cfg.trackCodes ? { codes: cfg.trackCodes } : {}).transport : ble).request() };
export const session = createCarSession({ transport, getPacket: () => drive.packet() });
drive.on('bytes', () => session.pump());         // a new frame goes out at once; the heartbeat covers the rest
