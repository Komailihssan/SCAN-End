// Standard SAE J1979 / ISO 15031 decoding. Written from the public standard.

export function decodeDtc(hi, lo) {
  const letter = 'PCBU'[(hi >> 6) & 3];
  const d1 = (hi >> 4) & 3;
  const rest = ((hi & 0x0f) << 8 | lo).toString(16).toUpperCase().padStart(3, '0');
  return `${letter}${d1}${rest}`;
}

// Mode 03/07/0A payload (after the 0x43/0x47/0x4A service byte).
// On CAN the first byte is the DTC count; on older protocols there is no count and frames are padded with 0000.
export function parseDtcPayload(bytes, isCan) {
  let data = bytes.slice(1);
  if (isCan) data = data.slice(1);
  const codes = [];
  for (let i = 0; i + 1 < data.length; i += 2) {
    if (data[i] === 0 && data[i + 1] === 0) continue;
    codes.push(decodeDtc(data[i], data[i + 1]));
  }
  return [...new Set(codes)];
}

// UDS 0x59 0x02 response → [{code, ftb, status, active, confirmed}]
export function parseUdsDtc(bytes) {
  if (bytes[0] !== 0x59) return [];
  const data = bytes.slice(3);
  const out = [];
  for (let i = 0; i + 3 < data.length + 0; i += 4) {
    const [h, m, l, s] = data.slice(i, i + 4);
    if (s === undefined || (h === 0 && m === 0 && l === 0)) continue;
    out.push({
      code: decodeDtc(h, m),
      ftb: l.toString(16).toUpperCase().padStart(2, '0'),
      status: s,
      active: !!(s & 0x01),
      pending: !!(s & 0x04),
      confirmed: !!(s & 0x08),
      mil: !!(s & 0x80),
    });
  }
  return out;
}

const pct = (a) => (a * 100) / 255;
const temp = (a) => a - 40;
const w = (a, b) => a * 256 + b;

// id → definition. name keys are i18n keys.
export const PIDS = {
  0x04: { key: 'pid_load', unit: '%', f: (a) => pct(a), min: 0, max: 100 },
  0x05: { key: 'pid_coolant', unit: '°C', f: temp, min: -40, max: 130, warn: 105 },
  0x06: { key: 'pid_stft1', unit: '%', f: (a) => ((a - 128) * 100) / 128, min: -25, max: 25 },
  0x07: { key: 'pid_ltft1', unit: '%', f: (a) => ((a - 128) * 100) / 128, min: -25, max: 25 },
  0x0a: { key: 'pid_fuelpress', unit: 'kPa', f: (a) => a * 3, min: 0, max: 765 },
  0x0b: { key: 'pid_map', unit: 'kPa', f: (a) => a, min: 0, max: 255 },
  0x0c: { key: 'pid_rpm', unit: 'rpm', f: (a, b) => w(a, b) / 4, min: 0, max: 7000, warn: 6000 },
  0x0d: { key: 'pid_speed', unit: 'km/h', f: (a) => a, min: 0, max: 220 },
  0x0e: { key: 'pid_timing', unit: '°', f: (a) => a / 2 - 64, min: -64, max: 64 },
  0x0f: { key: 'pid_iat', unit: '°C', f: temp, min: -40, max: 100 },
  0x10: { key: 'pid_maf', unit: 'g/s', f: (a, b) => w(a, b) / 100, min: 0, max: 300 },
  0x11: { key: 'pid_throttle', unit: '%', f: pct, min: 0, max: 100 },
  0x14: { key: 'pid_o2b1s2', unit: 'V', f: (a) => a / 200, min: 0, max: 1.275 },
  0x1f: { key: 'pid_runtime', unit: 's', f: w, min: 0, max: 65535 },
  0x21: { key: 'pid_dist_mil', unit: 'km', f: w, min: 0, max: 65535 },
  0x2f: { key: 'pid_fuel', unit: '%', f: pct, min: 0, max: 100 },
  0x31: { key: 'pid_dist_clr', unit: 'km', f: w, min: 0, max: 65535 },
  0x33: { key: 'pid_baro', unit: 'kPa', f: (a) => a, min: 0, max: 255 },
  0x3c: { key: 'pid_cat_temp', unit: '°C', f: (a, b) => w(a, b) / 10 - 40, min: -40, max: 1000 },
  0x42: { key: 'pid_ecu_volt', unit: 'V', f: (a, b) => w(a, b) / 1000, min: 0, max: 16, low: 11.8 },
  0x45: { key: 'pid_rel_throttle', unit: '%', f: pct, min: 0, max: 100 },
  0x46: { key: 'pid_ambient', unit: '°C', f: temp, min: -40, max: 60 },
  0x49: { key: 'pid_pedal', unit: '%', f: pct, min: 0, max: 100 },
  0x4c: { key: 'pid_cmd_throttle', unit: '%', f: pct, min: 0, max: 100 },
  0x5c: { key: 'pid_oil_temp', unit: '°C', f: temp, min: -40, max: 160, warn: 130 },
  0x5e: { key: 'pid_fuel_rate', unit: 'L/h', f: (a, b) => w(a, b) / 20, min: 0, max: 40 },
};

export function decodePid(pid, data) {
  const def = PIDS[pid];
  if (!def) return null;
  const v = def.f(...data);
  return Math.round(v * 100) / 100;
}

// 0x4100/0x4120... bitmask → list of supported PIDs
export function supportedFromMask(base, a, b, c, d) {
  const mask = ((a << 24) | (b << 16) | (c << 8) | d) >>> 0;
  const out = [];
  for (let i = 0; i < 32; i++) if (mask & (0x80000000 >>> i)) out.push(base + i + 1);
  return out;
}

// PID 0x01 monitor status
export function parseMonitorStatus(a, b, c, d) {
  const mil = !!(a & 0x80);
  const dtcCount = a & 0x7f;
  const diesel = !!(b & 0x08);
  const cont = [
    ['mon_misfire', b & 0x01, b & 0x10],
    ['mon_fuel', b & 0x02, b & 0x20],
    ['mon_components', b & 0x04, b & 0x40],
  ];
  const sparkNames = ['mon_catalyst', 'mon_heated_cat', 'mon_evap', 'mon_secondary_air', 'mon_ac', 'mon_o2', 'mon_o2_heater', 'mon_egr'];
  const dieselNames = ['mon_nmhc', 'mon_nox', null, 'mon_boost', null, 'mon_exhaust_gas', 'mon_pm', 'mon_egr'];
  const names = diesel ? dieselNames : sparkNames;
  const monitors = cont.map(([k, sup, inc]) => ({ key: k, supported: !!sup, complete: !inc }));
  for (let i = 0; i < 8; i++) {
    if (!names[i]) continue;
    const sup = !!(c & (1 << i));
    if (sup) monitors.push({ key: names[i], supported: true, complete: !(d & (1 << i)) });
  }
  return { mil, dtcCount, diesel, monitors: monitors.filter((m) => m.supported) };
}

export const OBD_PROTOCOLS = {
  1: 'SAE J1850 PWM', 2: 'SAE J1850 VPW', 3: 'ISO 9141-2', 4: 'ISO 14230-4 KWP (5 baud)',
  5: 'ISO 14230-4 KWP (fast)', 6: 'ISO 15765-4 CAN 11/500', 7: 'ISO 15765-4 CAN 29/500',
  8: 'ISO 15765-4 CAN 11/250', 9: 'ISO 15765-4 CAN 29/250', A: 'SAE J1939 CAN',
};
