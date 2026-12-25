// The Web Bluetooth adapter for the car session (see car-session.js for the ports it implements).
// Every UUID, name filter and GATT call lives here. No DOM.
import { tr } from './i18n.js';
import { NUS_SERVICE, NUS_RX, NUS_TX, DEVICE_NAME_PREFIX } from '../protocol.js';

// Why Web Bluetooth is missing, in words the user can act on. null = supported.
export function bluetoothProblem() {
  if (navigator.bluetooth) return null;
  if (!isSecureContext) return tr('Diese Seite läuft nicht über HTTPS. Web Bluetooth geht nur über https:// oder auf http://localhost.');
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1))
    return tr('iPhone/iPad: Safari und die anderen iOS-Browser können kein Bluetooth. Öffne diese Seite in der kostenlosen App „Bluefy“ aus dem App Store.');
  if (/Firefox/.test(ua)) return tr('Firefox kann kein Web Bluetooth. Nimm Chrome oder Edge.');
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg/.test(ua)) return tr('Safari kann kein Web Bluetooth. Nimm Chrome oder Edge.');
  return tr('Web Bluetooth ist in diesem Browser aus oder fehlt. Nimm ein aktuelles Chrome oder Edge.');
}

const NO_CHOOSER_MS = 150;

// What the car says about itself in the standard service for that, if it has one: { model_number_string: '…', … }. Read once
// per connection, before driving. Nobody has published yet whether a HYBRID car names its model there.
const INFO = 'device_information', INFO_PARTS = ['model_number_string', 'manufacturer_name_string', 'hardware_revision_string', 'firmware_revision_string', 'software_revision_string'], INFO_MS = 1500;
async function readInfo(server, info) {
  try { const s = await server.getPrimaryService(INFO); for (const part of INFO_PARTS) try { info[part] = new TextDecoder().decode((await (await s.getCharacteristic(part)).readValue())).replace(/\0+$/, ''); } catch { /* not there */ } } catch { /* no such service */ }
}

// One chosen device. open() can run again after a drop: it is the GATT setup for the first connect and every reconnect.
function gattLink(device) {
  let rx = null, tx = null, info = null;
  const dataFns = new Set();
  const notify = (ev) => {
    const v = ev.target.value;
    const bytes = new Uint8Array(v.buffer.slice(v.byteOffset, v.byteOffset + v.byteLength));
    for (const fn of [...dataFns]) fn(bytes);
  };
  return {
    get name() { return device.name; },
    get id() { return device.id; },                 // stays the same for a car in this browser
    get info() { return info; },
    async open() {
      const server = await device.gatt.connect();
      const svc = await server.getPrimaryService(NUS_SERVICE);
      const nextRx = await svc.getCharacteristic(NUS_RX);
      const nextTx = await svc.getCharacteristic(NUS_TX);
      if (!info) { info = {}; await Promise.race([readInfo(server, info), new Promise((done) => setTimeout(done, INFO_MS))]); }
      // The same characteristic object may come back after a reconnect: one listener only, so the telemetry is never doubled.
      tx?.removeEventListener('characteristicvaluechanged', notify);
      nextTx.removeEventListener('characteristicvaluechanged', notify);
      nextTx.addEventListener('characteristicvaluechanged', notify);
      await nextTx.startNotifications();
      rx = nextRx; tx = nextTx;
    },
    // Bluefy (iOS) and older Web Bluetooth builds may only have writeValue().
    write: (bytes) => (rx.writeValueWithoutResponse ? rx.writeValueWithoutResponse(bytes) : rx.writeValue(bytes)),
    onData(fn) { dataFns.add(fn); return () => dataFns.delete(fn); },
    onClosed(fn) { device.addEventListener('gattserverdisconnected', fn); return () => device.removeEventListener('gattserverdisconnected', fn); },
    close() { try { device.gatt.disconnect(); } catch {} },   // also aborts an open() that is in flight
  };
}

// available() -> {ok, reason?}: ok false = this browser cannot do it (the page disables the button);
// ok true with a reason = a warning only (no adapter in the device).
export function webBluetoothTransport(bluetooth) {
  return {
    async available() {
      if (!bluetooth) return { ok: false, reason: bluetoothProblem() };
      if (bluetooth.getAvailability && !(await bluetooth.getAvailability()))
        return { ok: true, reason: tr('Kein Bluetooth gefunden. Schalte Bluetooth am Gerät ein und lade die Seite neu.') };
      return { ok: true };
    },
    async request() {
      let device;
      const asked = performance.now();
      try {
        device = await bluetooth.requestDevice({ filters: [{ namePrefix: DEVICE_NAME_PREFIX }], optionalServices: [NUS_SERVICE, INFO] });
      } catch (e) {
        // Browsers without a device chooser (embedded ones, such as a preview pane) "cancel" at once. No person is that fast.
        if (e.name === 'NotFoundError' && performance.now() - asked < NO_CHOOSER_MS)
          throw new Error(tr('Dieser Browser zeigt keine Bluetooth-Auswahl. Öffne die Seite in Chrome oder Edge.'));
        if (e.name === 'NotFoundError' && /cancel/i.test(e.message)) throw Object.assign(new Error('cancelled'), { cancelled: true });
        throw e;
      }
      // The same car twice: both would share one link, and giving up the second would cut the first.
      if (device.gatt.connected) throw new Error(tr('Dieses Auto ist schon verbunden. Wähle das andere.'));
      return gattLink(device);
    },
  };
}
