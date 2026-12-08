// BLE transport for ELM327-type adapters (and a raw probe for proprietary dongles).
import { BleClient, numbersToDataView } from '@capacitor-community/bluetooth-le';

// Service/characteristic pairs seen on common BLE OBD adapters (public knowledge).
const KNOWN = [
  { s: '0000fff0-0000-1000-8000-00805f9b34fb', n: '0000fff1-0000-1000-8000-00805f9b34fb', w: '0000fff2-0000-1000-8000-00805f9b34fb' },
  { s: '0000ffe0-0000-1000-8000-00805f9b34fb', n: '0000ffe1-0000-1000-8000-00805f9b34fb', w: '0000ffe1-0000-1000-8000-00805f9b34fb' },
  { s: '000018f0-0000-1000-8000-00805f9b34fb', n: '00002af0-0000-1000-8000-00805f9b34fb', w: '00002af1-0000-1000-8000-00805f9b34fb' },
  { s: 'e7810a71-73ae-499d-8c15-faa9aef0c3f2', n: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f', w: 'bef8d6c9-9c21-4c9e-b632-bd58c1009f9f' },
];
const SKIP = ['00001800', '00001801', '0000180a', '0000180f', '0000fe59'];

let initialised = false;
async function ensureInit() {
  if (initialised) return;
  await BleClient.initialize({ androidNeverForLocation: true });
  initialised = true;
}

export async function scan(onDevice, ms = 8000) {
  await ensureInit();
  const seen = new Set();
  await BleClient.requestLEScan({ allowDuplicates: false }, (r) => {
    const id = r.device.deviceId;
    if (seen.has(id)) return;
    seen.add(id);
    onDevice({ id, name: r.device.name || r.localName || '', rssi: r.rssi });
  });
  await new Promise((res) => setTimeout(res, ms));
  await BleClient.stopLEScan().catch(() => {});
}

export async function stopScan() { await BleClient.stopLEScan().catch(() => {}); }

function pickChars(services) {
  for (const k of KNOWN) {
    const svc = services.find((s) => s.uuid.toLowerCase() === k.s);
    if (svc) {
      const has = (u) => svc.characteristics.some((c) => c.uuid.toLowerCase() === u);
      if (has(k.n) && has(k.w)) return { service: k.s, notify: k.n, write: k.w, known: true };
    }
  }
  // Generic: first non-standard service that has a notify + a write characteristic.
  for (const s of services) {
    if (SKIP.some((p) => s.uuid.toLowerCase().startsWith(p))) continue;
    const n = s.characteristics.find((c) => c.properties.notify || c.properties.indicate);
    const w = s.characteristics.find((c) => c.properties.write || c.properties.writeWithoutResponse);
    if (n && w) return { service: s.uuid, notify: n.uuid, write: w.uuid, wnr: !w.properties.write, known: false };
  }
  return null;
}

export async function connect(device, { onDisconnect, onRawBytes } = {}) {
  await ensureInit();
  await BleClient.connect(device.id, () => onDisconnect?.());
  const services = await BleClient.getServices(device.id);
  const ch = pickChars(services);
  if (!ch) {
    await BleClient.disconnect(device.id).catch(() => {});
    const e = new Error('no_serial_service');
    e.services = services.map((s) => s.uuid);
    throw e;
  }
  let listener = () => {};
  const dec = new TextDecoder();
  await BleClient.startNotifications(device.id, ch.service, ch.notify, (dv) => {
    const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
    onRawBytes?.(bytes);
    listener(dec.decode(bytes));
  });
  const enc = new TextEncoder();
  return {
    kind: 'ble',
    name: device.name,
    chars: ch,
    services: services.map((s) => ({ uuid: s.uuid, chars: s.characteristics.map((c) => ({ uuid: c.uuid, p: c.properties })) })),
    onData(cb) { listener = cb; },
    async write(str) {
      const data = Array.from(enc.encode(str));
      // BLE MTU: send in 20-byte chunks.
      for (let i = 0; i < data.length; i += 20) {
        const dv = numbersToDataView(data.slice(i, i + 20));
        if (ch.wnr) await BleClient.writeWithoutResponse(device.id, ch.service, ch.write, dv);
        else await BleClient.write(device.id, ch.service, ch.write, dv);
      }
    },
    async close() {
      await BleClient.stopNotifications(device.id, ch.service, ch.notify).catch(() => {});
      await BleClient.disconnect(device.id).catch(() => {});
    },
  };
}
