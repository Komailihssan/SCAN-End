// Demo transport: an ELM327 + a simulated CAN car with several ECUs.
// Used for the in-app demo mode and for tests. Not a real vehicle.

const hx = (n, w = 2) => n.toString(16).toUpperCase().padStart(w, '0');

function encodeDtc(code) {
  const l = 'PCBU'.indexOf(code[0]);
  const d1 = parseInt(code[1], 16);
  const rest = parseInt(code.slice(2), 16);
  return [(l << 6) | (d1 << 4) | (rest >> 8), rest & 0xff];
}

export function createSimCar() {
  const t0 = Date.now();
  return {
    vin: 'SCANENG0DEMO00001',
    ecus: {
      0x7e0: { dtc: [['P0420', 0x00, 0x2f], ['P0171', 0x00, 0x09]], obd: true },
      0x7e1: { dtc: [], obd: true },
      0x760: { dtc: [['C0035', 0x11, 0x2f]] },
      0x737: { dtc: [] },
      0x726: { dtc: [['B1318', 0x16, 0x08]] },
      0x720: { dtc: [['U0140', 0x00, 0x09]] },
      0x730: { dtc: [] },
      0x7d0: { dtc: [] },
    },
    pending: ['P0300'],
    permanent: ['P0420'],
    t() { return (Date.now() - t0) / 1000; },
  };
}

export function createSimTransport(car = createSimCar(), { latency = 25 } = {}) {
  let listener = () => {};
  const st = { echo: true, spaces: true, headers: false, sh: 0x7df, cra: null, proto: '0' };

  const fmt = (header, data) => {
    // Build ISO-TP frames for one ECU reply.
    const frames = [];
    if (data.length <= 7) frames.push([data.length, ...data]);
    else {
      frames.push([0x10 | (data.length >> 8), data.length & 0xff, ...data.slice(0, 6)]);
      let sn = 1;
      for (let i = 6; i < data.length; i += 7, sn = (sn + 1) & 0x0f) frames.push([0x20 | sn, ...data.slice(i, i + 7)]);
    }
    const sep = st.spaces ? ' ' : '';
    return frames.map((f) => {
      const bytes = f.map((b) => hx(b));
      if (!st.headers) return bytes.join(sep);
      return hx(header, 3) + sep + bytes.join(sep);
    }).join('\r');
  };

  const live = () => {
    const s = car.t();
    const rpm = 780 + 650 * (1 + Math.sin(s / 3)) + Math.random() * 40;
    const speed = Math.max(0, 40 + 38 * Math.sin(s / 7));
    return {
      0x04: [Math.round(30 + 25 * (1 + Math.sin(s / 3)))],
      0x05: [Math.round(88 + 4 * Math.sin(s / 20)) + 40],
      0x06: [128 + Math.round(6 * Math.sin(s / 2))],
      0x07: [128 + 14],
      0x0b: [Math.round(35 + 30 * (1 + Math.sin(s / 3)))],
      0x0c: [((Math.round(rpm * 4)) >> 8) & 0xff, Math.round(rpm * 4) & 0xff],
      0x0d: [Math.round(speed)],
      0x0e: [Math.round((12 + 64) * 2)],
      0x0f: [Math.round(41 + 40)],
      0x10: (() => { const v = Math.round((3 + 12 * (1 + Math.sin(s / 3))) * 100); return [v >> 8, v & 0xff]; })(),
      0x11: [Math.round(40 + 30 * (1 + Math.sin(s / 3)))],
      0x1f: [(Math.round(s) >> 8) & 0xff, Math.round(s) & 0xff],
      0x21: [0, 37],
      0x2f: [Math.round(255 * 0.62)],
      0x31: [0x04, 0xd2],
      0x33: [101],
      0x42: (() => { const v = Math.round((14.1 + Math.random() * 0.2) * 1000); return [v >> 8, v & 0xff]; })(),
      0x46: [Math.round(36 + 40)],
      0x49: [Math.round(30 + 25 * (1 + Math.sin(s / 3)))],
      0x5c: [Math.round(96 + 40)],
    };
  };
  const supported = [0x01, 0x04, 0x05, 0x06, 0x07, 0x0b, 0x0c, 0x0d, 0x0e, 0x0f, 0x10, 0x11, 0x1f, 0x20,
    0x21, 0x2f, 0x31, 0x33, 0x40, 0x42, 0x46, 0x49, 0x5c];
  const mask = (base) => {
    let m = 0;
    for (const p of supported) if (p > base && p <= base + 32) m |= 0x80000000 >>> (p - base - 1);
    m >>>= 0;
    return [m >>> 24, (m >>> 16) & 0xff, (m >>> 8) & 0xff, m & 0xff];
  };

  function obdReply(ecu, bytes) {
    const [svc, pid] = bytes;
    const e = car.ecus[ecu];
    if (svc === 0x01) {
      if ([0x00, 0x20, 0x40].includes(pid)) return ecu === 0x7e0 ? [0x41, pid, ...mask(pid)] : (pid === 0 ? [0x41, 0, 0x80, 0, 0, 0] : null);
      if (ecu !== 0x7e0) return null;
      if (pid === 0x01) {
        const n = e.dtc.length;
        return [0x41, 0x01, (n ? 0x80 : 0) | n, 0x07, 0x65, 0x21];
      }
      const v = live()[pid];
      return v ? [0x41, pid, ...v] : null;
    }
    if (svc === 0x02 && ecu === 0x7e0) {
      if (!e.dtc.length) return null;
      if (pid === 0x02) return [0x42, 0x02, 0x00, ...encodeDtc(e.dtc[0][0])];
      const v = { 0x04: [140], 0x05: [131], 0x0c: [0x0c, 0x80], 0x0d: [62], 0x11: [70], 0x0f: [79], 0x06: [150], 0x07: [146] }[pid];
      return v ? [0x42, pid, 0x00, ...v] : null;
    }
    if (svc === 0x03 && ecu === 0x7e0) return [0x43, e.dtc.length, ...e.dtc.flatMap(([c]) => encodeDtc(c))];
    if (svc === 0x03 && ecu === 0x7e1) return [0x43, 0];
    if (svc === 0x07 && ecu === 0x7e0) return [0x47, car.pending.length, ...car.pending.flatMap(encodeDtc)];
    if (svc === 0x0a && ecu === 0x7e0) return [0x4a, car.permanent.length, ...car.permanent.flatMap(encodeDtc)];
    if (svc === 0x04 && e.obd) { e.dtc = []; if (ecu === 0x7e0) car.pending = []; return [0x44]; }
    if (svc === 0x09 && pid === 0x02 && ecu === 0x7e0) return [0x49, 0x02, 0x01, ...[...car.vin].map((c) => c.charCodeAt(0))];
    return null;
  }

  function udsReply(ecu, bytes) {
    const e = car.ecus[ecu];
    if (!e) return null;
    const [svc, sub] = bytes;
    if (svc === 0x19 && sub === 0x02) return [0x59, 0x02, 0xff, ...e.dtc.flatMap(([c, ftb, s]) => [...encodeDtc(c), ftb, s])];
    if (svc === 0x14) { e.dtc = []; return [0x54]; }
    if (svc === 0x10) return [0x50, sub, 0x00, 0x32, 0x01, 0xf4];
    if (svc === 0x3e) return [0x7e, 0x00];
    if (svc === 0x22 && bytes[1] === 0xf1 && bytes[2] === 0x90) return [0x62, 0xf1, 0x90, ...[...car.vin].map((c) => c.charCodeAt(0))];
    if (svc >= 0x10 && svc <= 0x3e) return [0x7f, svc, 0x11];
    return obdReply(ecu, bytes);
  }

  function handle(cmd) {
    const c = cmd.toUpperCase().replace(/\s+/g, '');
    if (!c) return '';
    if (c.startsWith('AT')) {
      const a = c.slice(2);
      if (a === 'Z') { Object.assign(st, { echo: true, spaces: true, headers: false, sh: 0x7df, cra: null }); return '\r\rELM327 v1.5'; }
      if (a === 'I') return 'ELM327 v1.5';
      if (a === 'E0') { st.echo = false; return 'OK'; }
      if (a === 'E1') { st.echo = true; return 'OK'; }
      if (a === 'S0') { st.spaces = false; return 'OK'; }
      if (a === 'S1') { st.spaces = true; return 'OK'; }
      if (a === 'H1') { st.headers = true; return 'OK'; }
      if (a === 'H0') { st.headers = false; return 'OK'; }
      if (a === 'RV') return (12.4 + Math.random() * 0.3).toFixed(1) + 'V';
      if (a === 'DPN') return 'A6';
      if (a === 'DP') return 'AUTO, ISO 15765-4 (CAN 11/500)';
      if (a.startsWith('SP')) { st.proto = a.slice(2); return 'OK'; }
      if (a.startsWith('SH')) { st.sh = parseInt(a.slice(2), 16); return 'OK'; }
      if (a === 'CRA') { st.cra = null; return 'OK'; }
      if (a.startsWith('CRA')) { st.cra = parseInt(a.slice(3), 16); return 'OK'; }
      return 'OK';
    }
    if (!/^[0-9A-F]+$/.test(c) || c.length % 2 === 1 && c.length > 5) return '?';
    let hexReq = c;
    if (c.length % 2 === 1) hexReq = c.slice(0, -1); // trailing response-count digit
    const bytes = hexReq.match(/../g).map((h) => parseInt(h, 16));
    const lines = [];
    if (st.sh === 0x7df) {
      for (const ecu of Object.keys(car.ecus).map(Number).filter((id) => car.ecus[id].obd)) {
        const r = obdReply(ecu, bytes);
        if (r) lines.push(fmt(ecu + 8, r));
      }
    } else {
      const r = udsReply(st.sh, bytes);
      if (r) lines.push(fmt(st.cra ?? st.sh + 8, r));
    }
    return lines.length ? lines.join('\r') : 'NO DATA';
  }

  return {
    kind: 'sim',
    name: 'Scan ENG Demo',
    onData(cb) { listener = cb; },
    async write(s) {
      const cmd = s.replace(/\r/g, '');
      setTimeout(() => {
        const body = handle(cmd);
        listener((st.echo ? cmd + '\r' : '') + body + '\r\r>');
      }, latency);
    },
    async close() {},
  };
}
