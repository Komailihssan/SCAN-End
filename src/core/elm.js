// ELM327-compatible adapter driver over any byte transport.
// transport: { write(string): Promise, onData(cb(string)), close(): Promise }
import { assemble, plainBytes } from './isotp.js';

export class AdapterError extends Error {}

export class Elm {
  constructor(transport, { log } = {}) {
    this.t = transport;
    this.buf = '';
    this.waiter = null;
    this.queue = Promise.resolve();
    this.log = log || (() => {});
    this.isCan = true;
    this.headers = true;
    this.protocol = null;
    this.currentHeader = null;
    this.info = {};
    transport.onData((s) => {
      this.buf += s;
      if (this.buf.includes('>') && this.waiter) {
        const out = this.buf.slice(0, this.buf.lastIndexOf('>'));
        this.buf = '';
        const w = this.waiter; this.waiter = null;
        clearTimeout(w.timer);
        w.resolve(out);
      }
    });
  }

  // Raw command; serialised so commands never interleave.
  send(cmd, timeout = 4000) {
    const run = () => new Promise((resolve, reject) => {
      this.buf = '';
      const timer = setTimeout(() => {
        this.waiter = null;
        reject(new AdapterError('timeout:' + cmd));
      }, timeout);
      this.waiter = { resolve, timer };
      this.log('>> ' + cmd);
      this.t.write(cmd + '\r').catch((e) => { clearTimeout(timer); this.waiter = null; reject(e); });
    }).then((r) => { this.log('<< ' + r.replace(/\r/g, ' | ')); return r; });
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  // Returns {kind:'elm', id} or {kind:'unknown', raw}. Used to detect proprietary dongles.
  async probe() {
    let id = '';
    try { id = await this.send('ATZ', 3500); } catch { /* some clones are slow */ }
    if (!/ELM|STN|OBD|v\d/i.test(id)) {
      try { id = await this.send('ATI', 2500); } catch (e) {
        return { kind: 'unknown', raw: this.buf };
      }
    }
    if (/ELM|STN|OBD|v\d/i.test(id)) return { kind: 'elm', id: id.replace(/[\r\n>]+/g, ' ').trim() };
    return { kind: 'unknown', raw: id };
  }

  async init() {
    const ok = async (c) => { try { return await this.send(c); } catch { return ''; } };
    await ok('ATE0'); await ok('ATL0'); await ok('ATS0'); await ok('ATH1');
    await ok('ATAT1'); await ok('ATST96'); await ok('ATSP0');
    this.info.id = (await ok('ATI')).trim();
    // Force protocol detection with a real request.
    const r = await this.send('0100', 12000).catch(() => '');
    if (/UNABLE TO CONNECT|NO DATA|ERROR/i.test(r) && !/41\s?00/i.test(r.replace(/\s/g, ''))) {
      throw new AdapterError('no_vehicle');
    }
    const dpn = (await ok('ATDPN')).replace(/[^0-9A-F]/gi, '');
    this.protocol = dpn.slice(-1).toUpperCase();
    this.isCan = ['6', '7', '8', '9', 'A', 'B', 'C'].includes(this.protocol);
    if (!this.isCan) { await ok('ATH0'); this.headers = false; }
    return this.protocol;
  }

  async voltage() {
    const r = await this.send('ATRV').catch(() => '');
    const m = r.match(/(\d+(?:\.\d+)?)\s*V/i);
    return m ? parseFloat(m[1]) : null;
  }

  // Send an OBD/UDS request; returns [{header, bytes}] (header null on non-CAN).
  async request(hex, timeout = 5000) {
    const raw = await this.send(hex, timeout);
    if (/NO DATA|CAN ERROR|BUS ERROR|STOPPED|UNABLE/i.test(raw)) return [];
    if (this.headers) return assemble(raw);
    return plainBytes(raw).map((bytes) => ({ header: null, bytes }));
  }

  // Point requests at a specific CAN ECU (11-bit). resp defaults to req+8.
  async target(reqId, respId) {
    if (!this.isCan) return false;
    const r = reqId.toString(16).toUpperCase().padStart(3, '0');
    const rr = (respId ?? reqId + 8).toString(16).toUpperCase().padStart(3, '0');
    if (this.currentHeader === r) return true;
    await this.send('ATSH' + r);
    await this.send('ATCRA' + rr);
    await this.send('ATFCSH' + r).catch(() => {});
    await this.send('ATFCSD300000').catch(() => {});
    await this.send('ATFCSM1').catch(() => {});
    this.currentHeader = r;
    return true;
  }

  // Back to functional broadcast (7DF) for normal OBD.
  async broadcast() {
    if (!this.isCan || this.currentHeader === null) return;
    await this.send('ATCRA').catch(() => {});
    await this.send('ATFCSM0').catch(() => {});
    await this.send('ATSH7DF').catch(() => {});
    this.currentHeader = null;
  }

  close() { return this.t.close?.(); }
}
