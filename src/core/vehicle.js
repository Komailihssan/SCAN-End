// High-level diagnostics built on the ELM driver.
import { parseDtcPayload, parseUdsDtc, supportedFromMask, decodePid, parseMonitorStatus } from './obd.js';

// Common 11-bit CAN diagnostic addresses (request IDs; responses are +8).
// Names follow widely used Ford/OEM addressing; a given car may differ, which is why
// a full sweep is also offered.
export const MODULES = [
  { id: 0x7e0, key: 'mod_pcm' }, { id: 0x7e1, key: 'mod_tcm' }, { id: 0x7e2, key: 'mod_hybrid' },
  { id: 0x760, key: 'mod_abs' }, { id: 0x737, key: 'mod_rcm' }, { id: 0x726, key: 'mod_bcm' },
  { id: 0x720, key: 'mod_ipc' }, { id: 0x733, key: 'mod_hvac' }, { id: 0x730, key: 'mod_pscm' },
  { id: 0x7d0, key: 'mod_apim' }, { id: 0x706, key: 'mod_ipma' }, { id: 0x764, key: 'mod_ccm' },
  { id: 0x736, key: 'mod_pam' }, { id: 0x724, key: 'mod_scme' }, { id: 0x7c4, key: 'mod_sccm' },
  { id: 0x716, key: 'mod_gwm' }, { id: 0x754, key: 'mod_tcu' }, { id: 0x740, key: 'mod_ddm' },
  { id: 0x741, key: 'mod_pdm' }, { id: 0x7a7, key: 'mod_ffh' }, { id: 0x7e4, key: 'mod_bms' },
];

export class Vehicle {
  constructor(elm) { this.elm = elm; this.supported = null; }

  get isCan() { return this.elm.isCan; }

  async obd(hex) { await this.elm.broadcast(); return this.elm.request(hex); }

  async vin() {
    const r = await this.obd('0902');
    for (const { bytes } of r) {
      if (bytes[0] !== 0x49 || bytes[1] !== 0x02) continue;
      const chars = bytes.slice(3).filter((b) => b >= 0x30 && b <= 0x5a);
      const vin = String.fromCharCode(...chars).slice(-17);
      if (vin.length === 17) return vin;
    }
    return null;
  }

  async supportedPids() {
    if (this.supported) return this.supported;
    const all = [];
    for (const base of [0x00, 0x20, 0x40, 0x60]) {
      if (base && !all.includes(base)) break;
      const r = await this.obd('01' + base.toString(16).padStart(2, '0').toUpperCase());
      for (const { bytes } of r) {
        if (bytes[0] === 0x41 && bytes[1] === base && bytes.length >= 6) {
          for (const p of supportedFromMask(base, ...bytes.slice(2, 6))) if (!all.includes(p)) all.push(p);
        }
      }
    }
    this.supported = all.sort((a, b) => a - b);
    return this.supported;
  }

  // Reads one PID; picks the engine ECU reply (lowest header) if several answer.
  async pid(pid) {
    const r = await this.obd('01' + pid.toString(16).padStart(2, '0').toUpperCase() + (this.isCan ? '1' : ''));
    const hits = r.filter((x) => x.bytes[0] === 0x41 && x.bytes[1] === pid)
      .sort((a, b) => String(a.header).localeCompare(String(b.header)));
    if (!hits.length) return null;
    return decodePid(pid, hits[0].bytes.slice(2));
  }

  async monitors() {
    const r = await this.obd('0101');
    const hit = r.find((x) => x.bytes[0] === 0x41 && x.bytes[1] === 0x01);
    return hit ? parseMonitorStatus(...hit.bytes.slice(2, 6)) : null;
  }

  // Mode 03 stored, 07 pending, 0A permanent. Returns { stored, pending, permanent } of {code, ecu}.
  async dtcs() {
    const out = { stored: [], pending: [], permanent: [] };
    for (const [mode, key, resp] of [['03', 'stored', 0x43], ['07', 'pending', 0x47], ['0A', 'permanent', 0x4a]]) {
      const r = await this.obd(mode).catch(() => []);
      for (const { header, bytes } of r) {
        if (bytes[0] !== resp) continue;
        for (const code of parseDtcPayload(bytes, this.isCan)) {
          if (!out[key].some((d) => d.code === code)) out[key].push({ code, ecu: header });
        }
      }
    }
    return out;
  }

  async clearObd() {
    const r = await this.obd('04');
    return r.some((x) => x.bytes[0] === 0x44);
  }

  async freezeFrame() {
    const out = {};
    for (const pid of [0x02, 0x04, 0x05, 0x0c, 0x0d, 0x11, 0x0f, 0x06, 0x07]) {
      const r = await this.obd('02' + pid.toString(16).padStart(2, '0').toUpperCase() + '00').catch(() => []);
      const hit = r.find((x) => x.bytes[0] === 0x42 && x.bytes[1] === pid);
      if (!hit) continue;
      if (pid === 0x02) {
        const [a, b] = hit.bytes.slice(3);
        if (a || b) out.trigger = parseDtcPayload([0, a, b], false)[0];
      } else out[pid] = decodePid(pid, hit.bytes.slice(3));
    }
    return out;
  }

  // UDS module: returns null if no answer, else { id, dtcs, udsSupported }.
  async module(id) {
    if (!this.isCan) return null;
    await this.elm.target(id);
    let r = await this.elm.request('1902FF', 3000).catch(() => []);
    if (r.some((x) => x.bytes[0] === 0x7f && x.bytes[2] === 0x78)) r = await this.elm.request('1902FF', 6000).catch(() => []);
    if (!r.length) {
      // Some ECUs only answer once a session is open.
      const p = await this.elm.request('1001', 2000).catch(() => []);
      if (!p.length) return null;
      r = await this.elm.request('1902FF', 3000).catch(() => []);
    }
    const pos = r.find((x) => x.bytes[0] === 0x59);
    if (pos) return { id, dtcs: parseUdsDtc(pos.bytes), udsSupported: true };
    return { id, dtcs: [], udsSupported: false };
  }

  async clearModule(id) {
    await this.elm.target(id);
    const r = await this.elm.request('14FFFFFF', 6000).catch(() => []);
    return r.some((x) => x.bytes[0] === 0x54);
  }

  async scanModules(list, onProgress) {
    const found = [];
    for (let i = 0; i < list.length; i++) {
      const m = list[i];
      onProgress?.(i, list.length, m);
      const res = await this.module(m.id).catch(() => null);
      if (res) found.push({ ...m, ...res });
    }
    await this.elm.broadcast();
    onProgress?.(list.length, list.length, null);
    return found;
  }

  static sweepList() {
    const known = new Map(MODULES.map((m) => [m.id, m]));
    const list = [];
    for (let id = 0x700; id <= 0x7ef; id++) {
      if (id === 0x7df) continue;
      if ((id & 0x0f) >= 8 && id >= 0x7e8) continue;
      list.push(known.get(id) || { id, key: 'mod_unknown' });
    }
    return list;
  }
}
