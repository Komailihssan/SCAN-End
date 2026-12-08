import './styles.css';
import { Capacitor } from '@capacitor/core';
import { t, setLang, detectLang, getLang, fmtNum } from './i18n.js';
import { Elm } from './core/elm.js';
import { Vehicle, MODULES } from './core/vehicle.js';
import { createSimTransport } from './core/sim.js';
import { PIDS, OBD_PROTOCOLS } from './core/obd.js';
import { describeDtc, severity } from './data/dtc.js';
import { buildReport, shareReport } from './report.js';

// ---------- state ----------
const S = {
  tab: 'home', conn: null, elm: null, v: null, demo: false, busy: false,
  vin: null, volt: null, adapterId: '', mon: null, dtcs: null, ff: null, dtcTab: 'stored',
  supported: null, live: JSON.parse(localStorage.getItem('se_live') || '[12,13,5,66,4,17]'), values: {}, hist: {}, livePaused: false,
  modules: null, modProgress: null, openMod: null, termLog: [], raw: [], recording: null,
};
const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- icons (drawn for Scan ENG) ----------
const I = {
  home: '<path d="M3 11 12 4l9 7v8a2 2 0 0 1-2 2h-4v-6H9v6H5a2 2 0 0 1-2-2z"/>',
  alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
  live: '<path d="M3 12h4l3-7 4 14 3-7h4"/>',
  chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4"/>',
  more: '<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>',
  scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M4 12h16"/>',
  doc: '<path d="M6 3h8l5 5v13H6z"/><path d="M14 3v5h5M9 13h7M9 17h5"/>',
  flag: '<path d="M5 21V4h11l-2 4 2 4H5"/>',
  term: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="m7 9 3 3-3 3M13 15h4"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>',
  bt: '<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  car: '<path d="M5 17h14M3 13l2-6h14l2 6v5H3z"/><circle cx="7.5" cy="17" r="1.5"/><circle cx="16.5" cy="17" r="1.5"/>',
  probe: '<circle cx="11" cy="11" r="6"/><path d="m20 20-4.5-4.5"/>',
};
const icon = (n, s = 22) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[n]}</svg>`;

function toast(msg) {
  const el = document.createElement('div');
  el.className = 'toast'; el.textContent = msg; el.setAttribute('role', 'status');
  document.body.appendChild(el); setTimeout(() => el.remove(), 2600);
}

// ---------- connection ----------
async function startSession(transport, demo) {
  S.raw = [];
  const elm = new Elm(transport, { log: (l) => { S.termLog.push(l); if (S.termLog.length > 400) S.termLog.shift(); if (S.tab === 'terminal') renderTermLog(); } });
  const probe = await elm.probe();
  if (probe.kind !== 'elm') { await elm.close(); const e = new Error('proprietary'); e.raw = probe.raw; throw e; }
  S.adapterId = probe.id;
  await elm.init();
  Object.assign(S, { conn: transport, elm, v: new Vehicle(elm), demo, modules: null, dtcs: null, supported: null });
  S.volt = await elm.voltage();
  S.vin = await S.v.vin().catch(() => null);
  S.mon = await S.v.monitors().catch(() => null);
  S.dtcs = await S.v.dtcs().catch(() => null);
}

async function connectDemo() {
  closeSheet();
  S.busy = true; render();
  try { await startSession(createSimTransport(), true); toast(t('connected')); }
  catch (e) { toast(t('err_generic')); }
  S.busy = false; render();
}

async function disconnect() {
  stopLive();
  await S.elm?.close().catch(() => {});
  Object.assign(S, { conn: null, elm: null, v: null, demo: false, vin: null, volt: null, mon: null, dtcs: null, modules: null, supported: null, values: {}, hist: {} });
  render();
}

function openConnect() {
  if (!Capacitor.isNativePlatform()) {
    openSheet(`<h2>${t('pick_device')}</h2><p class="muted small">${t('ble_hint')}</p>
      <div class="alert">Bluetooth needs the Android app. / البلوتوث يشتغل في تطبيق الأندرويد.</div>
      <button class="btn block" id="demoBtn">${icon('car')} ${t('demo')}</button>`);
    $('#demoBtn').onclick = connectDemo;
    return;
  }
  const devices = [];
  const draw = (scanning) => {
    openSheet(`<h2>${t('pick_device')}</h2><p class="muted small">${t('ble_hint')}</p>
      <div id="devs">${devices.length ? devices.sort((a, b) => b.rssi - a.rssi).map((d, i) => `
        <button class="dev" data-i="${i}">${icon('bt')}<div class="grow"><b>${esc(d.name || t('unnamed'))}</b><div class="addr mono small muted">${esc(d.id)}</div></div>${bars(d.rssi)}</button>`).join('')
        : `<div class="empty small">${scanning ? `<span class="spin"></span><p>${t('scanning_ble')}</p>` : t('no_devices')}</div>`}</div>
      <div class="btns" style="margin-top:12px"><button class="btn ghost" id="rescan" ${scanning ? 'disabled' : ''}>${t('search')}</button><button class="btn ghost" id="demoBtn">${t('demo')}</button></div>`);
    document.querySelectorAll('.dev').forEach((b) => (b.onclick = () => connectBle(devices[+b.dataset.i])));
    $('#rescan').onclick = run; $('#demoBtn').onclick = connectDemo;
  };
  const run = async () => {
    devices.length = 0; draw(true);
    try {
      const { scan } = await import('./core/ble.js');
      await scan((d) => { devices.push(d); if (document.querySelector('.sheet')) draw(true); }, 7000);
    } catch (e) { toast(t('err_ble')); }
    if (document.querySelector('.sheet')) draw(false);
  };
  run();
}

function bars(rssi) {
  const n = rssi > -60 ? 4 : rssi > -72 ? 3 : rssi > -85 ? 2 : 1;
  return `<span class="bars" aria-label="${rssi} dBm">${[1, 2, 3, 4].map((i) => `<i class="${i <= n ? 'on' : ''}" style="height:${i * 4}px"></i>`).join('')}</span>`;
}

async function connectBle(device) {
  const ble = await import('./core/ble.js');
  await ble.stopScan();
  openSheet(`<div class="empty"><span class="spin"></span><p>${t('connecting')}</p><b>${esc(device.name)}</b></div>`);
  let transport;
  try {
    transport = await ble.connect(device, {
      onDisconnect: () => { if (S.conn === transport) { toast(t('not_connected')); disconnect(); } },
      onRawBytes: (b) => { S.raw.push(Array.from(b)); if (S.raw.length > 60) S.raw.shift(); },
    });
    S.lastServices = transport.services;
    await startSession(transport, false);
    closeSheet(); toast(t('connected')); render();
  } catch (e) {
    await transport?.close().catch(() => {});
    const msg = e.message === 'proprietary' ? t('err_proprietary') : e.message === 'no_vehicle' ? t('err_no_vehicle')
      : e.message === 'no_serial_service' ? t('err_no_service') : t('err_generic') + ': ' + e.message;
    const raw = e.raw ? `<div class="term" style="height:auto;max-height:180px;margin-top:10px">${esc(e.raw)}\n${esc(S.raw.map((r) => r.map((b) => b.toString(16).padStart(2, '0')).join(' ')).join('\n'))}</div>` : '';
    const svc = e.services ? `<div class="term" style="height:auto;margin-top:10px">${esc(e.services.join('\n'))}</div>` : '';
    openSheet(`<h2>${t('err_generic')}</h2><p>${esc(msg)}</p>${raw}${svc}<button class="btn block ghost" style="margin-top:14px" id="closeS">${t('close')}</button>`);
    $('#closeS').onclick = closeSheet;
  }
}

// ---------- sheets ----------
function openSheet(html) {
  let bg = $('.sheet-bg');
  if (!bg) {
    bg = document.createElement('div'); bg.className = 'sheet-bg';
    bg.onclick = (e) => { if (e.target === bg) closeSheet(); };
    document.body.appendChild(bg);
  }
  bg.innerHTML = `<div class="sheet" role="dialog" aria-modal="true"><div class="handle"></div>${html}</div>`;
}
function closeSheet() { $('.sheet-bg')?.remove(); import('./core/ble.js').then((b) => b.stopScan()).catch(() => {}); }
function confirmSheet(text, onYes, danger = true) {
  openSheet(`<p style="line-height:1.7">${esc(text)}</p><div class="btns"><button class="btn ghost" id="no">${t('cancel')}</button><button class="btn ${danger ? 'danger' : ''}" id="yes">${t('confirm')}</button></div>`);
  $('#no').onclick = closeSheet; $('#yes').onclick = () => { closeSheet(); onYes(); };
}

// ---------- screens ----------
function header() {
  const on = !!S.v;
  return `<div class="bgglow"></div><header class="top">
    <div class="brand"><img src="./icon.svg" alt=""><div>${t('app')}<small>${t('tagline')}</small></div></div>
    <button class="pill" id="connPill" aria-label="${on ? t('disconnect') : t('connect')}"><span class="dot ${on ? 'on' : ''}"></span>${on ? t('connected') : t('not_connected')}${S.demo ? ` <span class="tag">${t('demo_badge')}</span>` : ''}</button>
  </header>`;
}

function healthState() {
  if (!S.dtcs) return null;
  const n = S.dtcs.stored.length + S.dtcs.permanent.length;
  const p = S.dtcs.pending.length;
  const modBad = (S.modules || []).reduce((a, m) => a + m.dtcs.length, 0);
  if (S.mon?.mil || S.dtcs.stored.some((d) => severity(d.code) === 'high')) return { k: 'bad', score: Math.max(35, 70 - (n + modBad) * 8) };
  if (n || p || modBad) return { k: 'warn', score: Math.max(55, 92 - (n + p + modBad) * 6) };
  return { k: 'good', score: 100 };
}

function homeView() {
  if (!S.v) {
    return `<div class="card" style="text-align:center;padding:28px 18px">
      <img src="./icon.svg" alt="" style="width:84px;height:84px;border-radius:22px;margin-bottom:12px">
      <h1 class="title" style="margin:0 0 8px">${t('app')}</h1>
      <p class="muted" style="margin:0 0 20px;line-height:1.7">${t('ble_hint')}</p>
      <button class="btn block" id="bigConnect" ${S.busy ? 'disabled' : ''}>${S.busy ? '<span class="spin"></span>' : icon('bt')} ${t('connect')}</button>
      <button class="btn block ghost" style="margin-top:10px" id="bigDemo">${icon('car')} ${t('demo')}</button></div>
      ${lastReportCard()}`;
  }
  const h = healthState();
  const col = h?.k === 'bad' ? 'var(--danger)' : h?.k === 'warn' ? 'var(--warn)' : 'var(--ok)';
  const C = 2 * Math.PI * 54;
  const total = S.dtcs ? S.dtcs.stored.length + S.dtcs.pending.length + S.dtcs.permanent.length : 0;
  return `<div class="card hero">
      <div class="ring"><svg viewBox="0 0 132 132"><circle cx="66" cy="66" r="54" stroke="var(--surface-2)" stroke-width="12" fill="none"/>
        <circle cx="66" cy="66" r="54" stroke="${col}" stroke-width="12" fill="none" stroke-linecap="round" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - (h?.score ?? 0) / 100)}" style="transition:stroke-dashoffset 1s"/></svg>
        <div class="c"><div><div class="big num">${h ? h.score : '—'}</div><div class="small muted">${t('health')}</div></div></div></div>
      <div><h2 style="color:${col}">${h ? t('health_' + h.k) : '…'}</h2>
        <div class="small ${S.mon?.mil ? '' : 'muted'}" style="margin-bottom:10px">${S.mon ? (S.mon.mil ? '⚠️ ' + t('mil_on') : t('mil_off')) : ''}</div>
        <div class="kv"><span>${t('codes')}</span><b class="num">${total}</b><span>${t('battery')}</span><b class="num">${S.volt ? fmtNum(S.volt, 1) + ' V' : '—'}</b></div></div>
    </div>
    <div class="grid">
      <button class="tile wide" data-go="modules"><span class="ic">${icon('scan')}</span><div><b>${t('quick_scan')}</b><small>${t('quick_scan_sub')}</small></div></button>
      <button class="tile" data-go="dtc"><span class="ic">${icon('alert')}</span><div><b>${t('read_codes')}</b><small class="num">${total} ${t('codes')}</small></div></button>
      <button class="tile" data-go="live"><span class="ic">${icon('live')}</span><div><b>${t('live_data')}</b><small>RPM · km/h · °C</small></div></button>
      <button class="tile" data-go="readiness"><span class="ic">${icon('flag')}</span><div><b>${t('readiness')}</b><small>${S.mon ? S.mon.monitors.filter((m) => m.complete).length + '/' + S.mon.monitors.length : ''}</small></div></button>
      <button class="tile" id="mkReport"><span class="ic">${icon('doc')}</span><div><b>${t('report')}</b><small>PDF · ${t('share')}</small></div></button>
    </div>
    <div class="card"><h3>${t('vehicle')}</h3><div class="kv">
      <span>${t('vin')}</span><b class="mono">${esc(S.vin || '—')}</b>
      <span>${t('protocol')}</span><b>${esc(OBD_PROTOCOLS[S.elm.protocol] || S.elm.protocol || '—')}</b>
      <span>${t('adapter')}</span><b>${esc(S.adapterId || '—')}</b></div></div>`;
}

function lastReportCard() {
  const r = loadReports()[0];
  if (!r) return '';
  return `<div class="card"><h3>${t('last_scan')}</h3><div class="row"><div><b class="mono">${esc(r.vin || '—')}</b><div class="small muted">${new Date(r.date).toLocaleString()}</div></div><span class="chip ${r.total ? 'med' : 'ok'}">${r.total} ${t('codes')}</span></div></div>`;
}

function needConnect() {
  return `<div class="empty"><div class="em">🔌</div><p>${t('need_connect')}</p><button class="btn" id="bigConnect">${t('connect')}</button></div>`;
}

function dtcView() {
  if (!S.v) return needConnect();
  const d = S.dtcs || { stored: [], pending: [], permanent: [] };
  const list = d[S.dtcTab];
  const lang = getLang();
  const items = list.map((x) => {
    const sev = severity(x.code); const desc = describeDtc(x.code, lang);
    return `<div class="card dtc ${sev}"><div class="row"><span class="code">${x.code}</span><span class="chip ${sev}">${t('sev_' + sev)}</span></div>
      <p style="margin:8px 0 0;line-height:1.6">${esc(desc.text)}</p>
      <div class="chips">${x.ecu ? `<span class="chip mono">${t('ecu')} ${esc(x.ecu)}</span>` : ''}
      <a class="chip" href="https://www.google.com/search?q=${encodeURIComponent(x.code + ' ' + (S.vin ? 'Ford Territory' : 'OBD'))}" target="_blank" rel="noopener">${t('search_web')} ↗</a></div></div>`;
  }).join('');
  const ff = S.ff && Object.keys(S.ff).length ? `<div class="card"><h3>${t('freeze_frame')}${S.ff.trigger ? ` · ${t('triggered_by')} <span class="mono">${S.ff.trigger}</span>` : ''}</h3>
    ${Object.entries(S.ff).filter(([k]) => k !== 'trigger').map(([pid, v]) => `<div class="mon"><span>${t(PIDS[pid].key)}</span><b class="num">${fmtNum(v, 1)} ${PIDS[pid].unit}</b></div>`).join('')}</div>` : '';
  return `<h1 class="title">${t('nav_dtc')}</h1>
    <div class="tabs" role="tablist">${['stored', 'pending', 'permanent'].map((k) => `<button role="tab" aria-selected="${S.dtcTab === k}" class="${S.dtcTab === k ? 'on' : ''}" data-dtab="${k}">${t('codes_' + k)}<span class="count num">${d[k].length}</span></button>`).join('')}</div>
    ${items || `<div class="empty"><div class="em">✅</div>${t('no_codes')}</div>`}
    ${S.dtcTab === 'stored' ? ff : ''}
    <div class="btns" style="margin-top:6px"><button class="btn ghost" id="rereadDtc">${t('refresh')}</button><button class="btn danger" id="clearDtc" ${d.stored.length + d.pending.length ? '' : 'disabled'}>${t('clear_codes')}</button></div>`;
}

function gaugeSvg(v, def) {
  const min = def.min, max = def.max;
  const p = v == null ? 0 : Math.min(1, Math.max(0, (v - min) / (max - min)));
  const a0 = Math.PI * 0.8, a1 = Math.PI * 2.2, a = a0 + (a1 - a0) * p;
  const pt = (ang, r) => [60 + r * Math.cos(ang), 60 + r * Math.sin(ang)];
  const arc = (from, to, r) => { const [x0, y0] = pt(from, r), [x1, y1] = pt(to, r); return `M${x0} ${y0}A${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${x1} ${y1}`; };
  const warn = (def.warn && v >= def.warn) || (def.low && v != null && v < def.low);
  return `<svg viewBox="0 0 120 96"><path d="${arc(a0, a1, 46)}" stroke="var(--surface-2)" stroke-width="9" fill="none" stroke-linecap="round"/>
    ${p > 0.001 ? `<path d="${arc(a0, a, 46)}" stroke="${warn ? 'var(--danger)' : 'url(#gg)'}" stroke-width="9" fill="none" stroke-linecap="round"/>` : ''}
    <defs><linearGradient id="gg"><stop offset="0" stop-color="#18b7ff"/><stop offset="1" stop-color="#2ee6a6"/></linearGradient></defs></svg>`;
}

const GAUGE_PIDS = [0x0c, 0x0d, 0x05, 0x42];
function liveView() {
  if (!S.v) return needConnect();
  const sup = S.supported || [];
  const gauges = GAUGE_PIDS.filter((p) => sup.includes(p)).map((p) => {
    const def = PIDS[p]; const v = S.values[p];
    return `<div class="gauge" id="g${p}">${gaugeSvg(v, def)}<div class="v">${fmtNum(v, p === 0x42 ? 1 : 0)}</div><div class="l">${t(def.key)} · ${def.unit}</div></div>`;
  }).join('');
  const rows = S.live.filter((p) => PIDS[p] && !GAUGE_PIDS.includes(p)).map((p) => {
    const def = PIDS[p]; const ok = sup.includes(p);
    return `<div class="sensor" id="s${p}"><span>${t(def.key)}</span><span class="val">${ok ? fmtNum(S.values[p], 1) : '—'}<small>${def.unit}</small></span>
      ${ok ? `<canvas id="c${p}" width="600" height="68"></canvas>` : `<small class="muted">${t('live_unsupported')}</small>`}</div>`;
  }).join('');
  return `<div class="row"><h1 class="title">${t('nav_live')}</h1><div class="btns" style="flex:none">
      <button class="btn ghost" id="recBtn" style="min-height:40px;padding:0 14px">${S.recording ? '⏹ ' + t('stop') : '⏺ ' + t('record')}</button>
      <button class="btn ghost" id="pauseBtn" style="min-height:40px;padding:0 14px">${S.livePaused ? t('live_resume') : t('live_pause')}</button></div></div>
    ${S.supported ? `<div class="gauges">${gauges}</div><div class="card" style="padding:4px 16px">${rows}</div>
    <button class="btn ghost block" id="pickPids">${t('live_pick')}</button>` : `<div class="empty"><span class="spin"></span></div>`}`;
}

function modulesView() {
  if (!S.v) return needConnect();
  if (!S.v.isCan) return `<h1 class="title">${t('modules_title')}</h1><div class="alert">${t('can_only')}</div>`;
  const pr = S.modProgress;
  const list = (S.modules || []).map((m) => {
    const bad = m.dtcs.length; const open = S.openMod === m.id;
    return `<button class="mod" data-mod="${m.id}" aria-expanded="${open}"><span class="st ${bad ? 'bad' : m.udsSupported ? '' : 'na'}"></span>
      <div class="grow"><b>${t(m.key)}</b><div class="addr">0x${m.id.toString(16).toUpperCase()}</div></div>
      <span class="chip ${bad ? 'high' : 'ok'}">${bad ? bad + ' ' + t('module_faults') : m.udsSupported ? t('module_ok') : '—'}</span></button>
      ${open ? `<div class="sub">${!m.udsSupported ? `<p class="small muted">${t('module_no_uds')}</p>` : ''}${m.dtcs.map((d) => `<div style="padding:8px 0;border-bottom:1px solid var(--border)">
        <div class="row"><b class="mono">${d.code}-${d.ftb}</b><span class="small">${d.active ? `<span class="chip high">${t('active')}</span>` : d.confirmed ? `<span class="chip med">${t('confirmed')}</span>` : `<span class="chip">${t('history')}</span>`}</span></div>
        <div class="small muted" style="margin-top:4px">${esc(describeDtc(d.code, getLang()).text)}</div></div>`).join('')}
        ${bad ? `<button class="btn danger block" style="margin-top:10px;min-height:42px" data-clrmod="${m.id}">${t('clear_codes')}</button>` : ''}</div>` : ''}`;
  }).join('');
  return `<h1 class="title">${t('modules_title')}</h1>
    ${pr ? `<div class="card"><div class="row small" style="margin-bottom:10px"><span>${t('scanning')} <span class="mono">${pr.cur ? '0x' + pr.cur.toString(16).toUpperCase() : ''}</span></span><span class="num">${pr.i}/${pr.n}</span></div><div class="progress"><i style="width:${(pr.i / pr.n) * 100}%"></i></div></div>` : ''}
    ${S.modules ? `<div class="card" style="padding:4px 16px"><div class="small muted" style="padding-top:10px">${S.modules.length} ${t('found_modules')}</div>${list}</div>` : ''}
    <button class="btn block" id="scanMods" ${pr ? 'disabled' : ''}>${icon('scan')} ${t('start_scan')}</button>
    <button class="btn ghost block" style="margin-top:10px;flex-direction:column;min-height:58px;gap:0" id="sweepMods" ${pr ? 'disabled' : ''}><span>${t('deep_sweep')}</span><small class="muted" style="font-weight:400">${t('deep_sweep_sub')}</small></button>`;
}

function moreView() {
  const li = (id, ic, label) => `<button class="li" data-go="${id}"><span class="ic">${icon(ic, 20)}</span><span>${label}</span><span class="chev">${icon('chev', 18)}</span></button>`;
  return `<h1 class="title">${t('nav_more')}</h1><div class="card list" style="padding:4px 14px">
    ${li('readiness', 'flag', t('readiness'))}${li('reports', 'doc', t('more_reports'))}${li('terminal', 'term', t('more_terminal'))}
    ${li('inspector', 'probe', t('more_adapter_info'))}${li('settings', 'gear', t('more_settings'))}${li('about', 'info', t('more_about'))}</div>
    ${S.v ? `<button class="btn ghost block" id="discBtn">${t('disconnect')}</button>` : ''}`;
}

function readinessView() {
  if (!S.v) return needConnect();
  const m = S.mon;
  return `<h1 class="title">${t('readiness')}</h1>${m ? `<div class="card"><div class="row" style="margin-bottom:8px"><b>${m.mil ? '⚠️ ' + t('mil_on') : t('mil_off')}</b><span class="chip num">${m.dtcCount} ${t('codes')}</span></div>
    ${m.monitors.map((x) => `<div class="mon"><span>${t(x.key)}</span><span class="chip ${x.complete ? 'ok' : 'med'}">${x.complete ? t('mon_complete') : t('mon_incomplete')}</span></div>`).join('')}</div>` : `<div class="empty">—</div>`}
    <button class="btn ghost block" id="rereadMon">${t('refresh')}</button>`;
}

function reportsView() {
  const rs = loadReports();
  return `<h1 class="title">${t('more_reports')}</h1>
    ${S.v ? `<button class="btn block" id="mkReport" style="margin-bottom:14px">${icon('doc')} ${t('new_report')}</button>` : ''}
    ${rs.length ? rs.map((r, i) => `<div class="card"><div class="row"><div><b class="mono">${esc(r.vin || '—')}</b><div class="small muted">${new Date(r.date).toLocaleString()}</div></div><span class="chip ${r.total ? 'med' : 'ok'}">${r.total} ${t('codes')}</span></div>
      <div class="btns" style="margin-top:12px"><button class="btn ghost" data-share="${i}">${t('share')}</button><button class="btn danger" data-del="${i}">${t('delete')}</button></div></div>`).join('') : `<div class="empty"><div class="em">📄</div>${t('no_reports')}</div>`}`;
}

function terminalView() {
  return `<h1 class="title">${t('more_terminal')}</h1><div class="term" id="term"></div>
    <form class="input" id="termForm"><input id="termIn" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="ATRV" aria-label="${t('terminal_hint')}"><button class="btn" ${S.elm ? '' : 'disabled'}>${t('send')}</button></form>
    <p class="small muted">${t('terminal_hint')}</p>`;
}
function renderTermLog() {
  const el = $('#term'); if (!el) return;
  el.innerHTML = S.termLog.map((l) => `<div class="${l.startsWith('>>') ? 'i' : 'o'}">${esc(l)}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

function inspectorView() {
  const svc = S.lastServices;
  return `<h1 class="title">${t('more_adapter_info')}</h1><p class="muted small" style="line-height:1.7">${t('inspector_hint')}</p>
    <div class="card"><div class="kv"><span>${t('adapter')}</span><b>${esc(S.adapterId || '—')}</b><span>${t('protocol')}</span><b>${esc(S.elm ? (OBD_PROTOCOLS[S.elm.protocol] || S.elm.protocol) : '—')}</b></div></div>
    ${svc ? `<div class="term" style="height:auto">${esc(svc.map((s) => s.uuid + '\n' + s.chars.map((c) => '  ' + c.uuid + ' ' + Object.keys(c.p).filter((k) => c.p[k]).join(',')).join('\n')).join('\n'))}</div>` : ''}
    ${S.raw.length ? `<h3 class="muted" style="font-size:14px;margin:14px 0 8px">RX bytes</h3><div class="term" style="height:auto;max-height:240px">${esc(S.raw.map((r) => r.map((b) => b.toString(16).padStart(2, '0')).join(' ')).join('\n'))}</div>` : ''}`;
}

function settingsView() {
  const cur = localStorage.getItem('se_lang') || 'auto';
  return `<h1 class="title">${t('more_settings')}</h1><div class="card"><label class="row"><span>${t('language')}</span>
    <select id="langSel"><option value="auto" ${cur === 'auto' ? 'selected' : ''}>${t('lang_auto')}</option><option value="ar" ${cur === 'ar' ? 'selected' : ''}>العربية</option><option value="en" ${cur === 'en' ? 'selected' : ''}>English</option></select></label></div>`;
}

function aboutView() {
  return `<h1 class="title">${t('more_about')}</h1><div class="card" style="text-align:center"><img src="./icon.svg" alt="" style="width:72px;border-radius:18px"><h2>${t('app')}</h2><p class="muted small">v1.0.0</p>
    <p style="line-height:1.8;text-align:start">${t('about_body')}</p></div>`;
}

// ---------- render ----------
const TABS = [['home', 'home', 'nav_home'], ['dtc', 'alert', 'nav_dtc'], ['live', 'live', 'nav_live'], ['modules', 'chip', 'nav_modules'], ['more', 'more', 'nav_more']];
const VIEWS = { home: homeView, dtc: dtcView, live: liveView, modules: modulesView, more: moreView, readiness: readinessView, reports: reportsView, terminal: terminalView, inspector: inspectorView, settings: settingsView, about: aboutView };
const PARENT = { readiness: 'more', reports: 'more', terminal: 'more', inspector: 'more', settings: 'more', about: 'more' };

function render() {
  const app = $('#app');
  app.innerHTML = header() + `<main>${(VIEWS[S.tab] || homeView)()}</main>`;
  let nav = $('nav.bar');
  if (!nav) { nav = document.createElement('nav'); nav.className = 'bar'; document.body.appendChild(nav); }
  const active = PARENT[S.tab] || S.tab;
  nav.innerHTML = `<div class="in">${TABS.map(([id, ic, k]) => `<button data-go="${id}" class="${active === id ? 'on' : ''}" aria-current="${active === id ? 'page' : 'false'}">${icon(ic)}<span>${t(k)}</span></button>`).join('')}</div>`;
  bind();
  if (S.tab === 'terminal') renderTermLog();
  if (S.tab === 'live') { drawSparks(); }
}

function go(tab) {
  if (S.tab === 'live' && tab !== 'live') stopLive();
  S.tab = tab; window.scrollTo(0, 0); render();
  if (tab === 'live' && S.v) startLive();
  if (tab === 'dtc' && S.v && !S.ff && S.dtcs?.stored.length) S.v.freezeFrame().then((ff) => { S.ff = ff; if (S.tab === 'dtc') render(); }).catch(() => {});
}

function bind() {
  document.querySelectorAll('[data-go]').forEach((b) => (b.onclick = () => go(b.dataset.go)));
  const on = (id, fn) => { const el = document.getElementById(id); if (el) el.onclick = fn; };
  on('connPill', () => (S.v ? confirmSheet(t('disconnect') + '?', disconnect, false) : openConnect()));
  on('bigConnect', openConnect); on('bigDemo', connectDemo); on('discBtn', disconnect);
  on('mkReport', makeReport);
  document.querySelectorAll('[data-dtab]').forEach((b) => (b.onclick = () => { S.dtcTab = b.dataset.dtab; render(); }));
  on('rereadDtc', async () => { S.dtcs = await S.v.dtcs(); S.mon = await S.v.monitors().catch(() => S.mon); S.ff = null; render(); });
  on('clearDtc', () => confirmSheet(t('clear_confirm') + '\n\n' + t('clear_engine_off'), async () => {
    const ok = await S.v.clearObd().catch(() => false);
    toast(ok ? t('cleared') : t('clear_failed'));
    S.dtcs = await S.v.dtcs(); S.mon = await S.v.monitors().catch(() => S.mon); S.ff = null; render();
  }));
  on('rereadMon', async () => { S.mon = await S.v.monitors(); render(); });
  on('scanMods', () => runModuleScan(MODULES));
  on('sweepMods', () => runModuleScan(Vehicle.sweepList()));
  document.querySelectorAll('[data-mod]').forEach((b) => (b.onclick = () => { S.openMod = S.openMod === +b.dataset.mod ? null : +b.dataset.mod; render(); }));
  document.querySelectorAll('[data-clrmod]').forEach((b) => (b.onclick = () => confirmSheet(t('clear_confirm'), async () => {
    const id = +b.dataset.clrmod; const ok = await S.v.clearModule(id).catch(() => false);
    const res = await S.v.module(id).catch(() => null); await S.elm.broadcast();
    const m = S.modules.find((x) => x.id === id); if (res && m) m.dtcs = res.dtcs;
    toast(ok ? t('cleared') : t('clear_failed')); render();
  })));
  on('pauseBtn', () => { S.livePaused = !S.livePaused; render(); });
  on('recBtn', toggleRecord);
  on('pickPids', pickPids);
  const tf = $('#termForm');
  if (tf) tf.onsubmit = async (e) => { e.preventDefault(); const v = $('#termIn').value.trim(); if (!v || !S.elm) return; $('#termIn').value = ''; S.elm.currentHeader = 'manual'; await S.elm.send(v).catch((er) => S.termLog.push('!! ' + er.message)); renderTermLog(); };
  const ls = $('#langSel');
  if (ls) ls.onchange = () => { if (ls.value === 'auto') localStorage.removeItem('se_lang'); else localStorage.setItem('se_lang', ls.value); setLang(detectLang()); render(); };
  document.querySelectorAll('[data-share]').forEach((b) => (b.onclick = () => shareReport(loadReports()[+b.dataset.share])));
  document.querySelectorAll('[data-del]').forEach((b) => (b.onclick = () => { const rs = loadReports(); rs.splice(+b.dataset.del, 1); localStorage.setItem('se_reports', JSON.stringify(rs)); render(); }));
}

// ---------- modules ----------
async function runModuleScan(list) {
  stopLive();
  S.modProgress = { i: 0, n: list.length, cur: null }; S.modules = []; render();
  const found = await S.v.scanModules(list, (i, n, m) => {
    S.modProgress = { i, n, cur: m?.id };
    const el = document.querySelector('.progress i'); if (el) el.style.width = (i / n) * 100 + '%';
    if (S.tab === 'modules' && i % 3 === 0) render();
  });
  S.modules = found; S.modProgress = null;
  S.dtcs = await S.v.dtcs().catch(() => S.dtcs);
  render();
}

// ---------- live ----------
let liveTimer = null; let liveGen = 0;
async function startLive() {
  stopLive(); const gen = ++liveGen;
  if (!S.supported) { S.supported = await S.v.supportedPids().catch(() => []); if (S.tab === 'live') render(); }
  const loop = async () => {
    if (gen !== liveGen || !S.v) return;
    if (!S.livePaused) {
      const pids = [...new Set([...GAUGE_PIDS, ...S.live])].filter((p) => S.supported.includes(p) && PIDS[p]);
      for (const p of pids) {
        if (gen !== liveGen) return;
        const v = await S.v.pid(p).catch(() => null);
        if (v == null) continue;
        S.values[p] = v; (S.hist[p] ||= []).push(v); if (S.hist[p].length > 60) S.hist[p].shift();
        if (S.recording) S.recording.rows.push([Date.now(), p, v]);
        updateLiveDom(p);
      }
    }
    liveTimer = setTimeout(loop, S.demo ? 250 : 50);
  };
  loop();
}
function stopLive() { liveGen++; clearTimeout(liveTimer); }

function updateLiveDom(p) {
  if (S.tab !== 'live') return;
  const def = PIDS[p]; const v = S.values[p];
  const g = document.getElementById('g' + p);
  if (g) { g.querySelector('svg').outerHTML = gaugeSvg(v, def); g.querySelector('.v').textContent = fmtNum(v, p === 0x42 ? 1 : 0); }
  const s = document.getElementById('s' + p);
  if (s) { s.querySelector('.val').firstChild.textContent = fmtNum(v, 1); drawSpark(p); }
}
function drawSparks() { S.live.forEach(drawSpark); }
function drawSpark(p) {
  const c = document.getElementById('c' + p); const h = S.hist[p];
  if (!c || !h || h.length < 2) return;
  const x = c.getContext('2d'); const W = c.width, H = c.height;
  const mn = Math.min(...h), mx = Math.max(...h), span = mx - mn || 1;
  x.clearRect(0, 0, W, H);
  const grad = x.createLinearGradient(0, 0, W, 0); grad.addColorStop(0, '#18b7ff'); grad.addColorStop(1, '#2ee6a6');
  x.strokeStyle = grad; x.lineWidth = 3; x.lineJoin = 'round'; x.beginPath();
  h.forEach((v, i) => { const px = (i / 59) * W, py = H - 6 - ((v - mn) / span) * (H - 12); i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.stroke();
}

function pickPids() {
  const sup = (S.supported || []).filter((p) => PIDS[p] && !GAUGE_PIDS.includes(p));
  openSheet(`<h2>${t('live_pick')}</h2><div class="check" style="margin:12px 0 16px">${sup.map((p) => `<label><input type="checkbox" value="${p}" ${S.live.includes(p) ? 'checked' : ''}>${t(PIDS[p].key)}</label>`).join('')}</div>
    <button class="btn block" id="pidOk">${t('confirm')}</button>`);
  $('#pidOk').onclick = () => {
    S.live = [...document.querySelectorAll('.check input:checked')].map((i) => +i.value);
    localStorage.setItem('se_live', JSON.stringify(S.live)); closeSheet(); render();
  };
}

async function toggleRecord() {
  if (!S.recording) { S.recording = { start: Date.now(), rows: [] }; render(); return; }
  const rec = S.recording; S.recording = null; render();
  const csv = 'time_ms,sensor,value,unit\n' + rec.rows.map(([ts, p, v]) => `${ts - rec.start},${t(PIDS[p].key)},${v},${PIDS[p].unit}`).join('\n');
  const { shareFile } = await import('./report.js');
  await shareFile(`scan-eng-live-${new Date(rec.start).toISOString().slice(0, 19).replace(/[:T]/g, '-')}.csv`, '﻿' + csv, 'text/csv');
}

// ---------- reports ----------
function loadReports() { try { return JSON.parse(localStorage.getItem('se_reports') || '[]'); } catch { return []; } }
async function makeReport() {
  if (!S.v) return;
  const snap = {};
  for (const p of [0x0c, 0x05, 0x42, 0x2f, 0x31, 0x5c, 0x46]) { if ((S.supported || (S.supported = await S.v.supportedPids())).includes(p)) snap[p] = await S.v.pid(p).catch(() => null); }
  const r = {
    date: Date.now(), lang: getLang(), vin: S.vin, volt: S.volt, protocol: OBD_PROTOCOLS[S.elm.protocol] || S.elm.protocol, adapter: S.adapterId,
    mon: S.mon, dtcs: S.dtcs, modules: S.modules, snap, demo: S.demo,
  };
  r.total = (S.dtcs ? S.dtcs.stored.length + S.dtcs.pending.length + S.dtcs.permanent.length : 0) + (S.modules || []).reduce((a, m) => a + m.dtcs.length, 0);
  const rs = loadReports(); rs.unshift(r); localStorage.setItem('se_reports', JSON.stringify(rs.slice(0, 30)));
  toast(t('saved'));
  await shareReport(r);
  if (S.tab === 'reports') render();
}

// ---------- boot ----------
setLang(detectLang());
render();
window.__scanEng = { S, connectDemo, go }; // for tests
export { buildReport };
