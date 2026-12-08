import { Capacitor } from '@capacitor/core';
import { t, getLang, setLang, fmtNum } from './i18n.js';
import { PIDS } from './core/obd.js';
import { describeDtc, severity } from './data/dtc.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export function buildReport(r) {
  const prev = getLang();
  setLang(r.lang || prev);
  const L = getLang();
  const all = [];
  for (const k of ['stored', 'pending', 'permanent']) for (const d of r.dtcs?.[k] || []) all.push({ code: d.code, where: t('codes_' + k) });
  for (const m of r.modules || []) for (const d of m.dtcs) all.push({ code: d.code, ftb: d.ftb, where: t(m.key) });
  const rows = all.map((d) => `<tr><td class="m">${d.code}${d.ftb ? '-' + d.ftb : ''}</td><td><span class="s ${severity(d.code)}">${t('sev_' + severity(d.code))}</span></td><td>${esc(describeDtc(d.code, L).text)}</td><td>${esc(d.where)}</td></tr>`).join('');
  const snap = Object.entries(r.snap || {}).filter(([, v]) => v != null).map(([p, v]) => `<tr><td>${t(PIDS[p].key)}</td><td class="m">${fmtNum(v, 1)} ${PIDS[p].unit}</td></tr>`).join('');
  const mons = (r.mon?.monitors || []).map((m) => `<tr><td>${t(m.key)}</td><td>${m.complete ? '✔ ' + t('mon_complete') : '✖ ' + t('mon_incomplete')}</td></tr>`).join('');
  const mods = (r.modules || []).map((m) => `<tr><td>${t(m.key)}</td><td class="m">0x${m.id.toString(16).toUpperCase()}</td><td>${m.dtcs.length ? m.dtcs.length + ' ' + t('module_faults') : t('module_ok')}</td></tr>`).join('');
  const html = `<!DOCTYPE html><html lang="${L}" dir="${L === 'ar' ? 'rtl' : 'ltr'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${t('report_title')} – ${esc(r.vin || '')}</title><style>
body{font-family:'IBM Plex Sans Arabic',Tahoma,Arial,sans-serif;color:#0b0f15;margin:0;padding:28px;font-size:13px}
.hd{display:flex;justify-content:space-between;align-items:center;border-bottom:3px solid #2ee6a6;padding-bottom:14px;margin-bottom:18px}
.hd h1{margin:0;font-size:22px}.brand{font-weight:700;color:#0b8f68;font-size:18px}
.box{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:18px}.box div{background:#f2f6f8;border-radius:10px;padding:10px}.box b{display:block;font-size:15px;margin-top:2px}
h2{font-size:15px;margin:22px 0 8px}table{width:100%;border-collapse:collapse}td,th{padding:8px;border-bottom:1px solid #e3e9ee;text-align:start;vertical-align:top}
.m{font-family:ui-monospace,Consolas,monospace;direction:ltr;unicode-bidi:isolate}.s{padding:2px 8px;border-radius:10px;font-size:11px}.high{background:#ffe3e6;color:#b4182a}.med{background:#fff1d6;color:#8a5a00}.low{background:#dff3ff;color:#0a6a9a}
.ok{color:#0b8f68;font-weight:700}.ft{margin-top:26px;color:#6b7785;font-size:11px}@media print{body{padding:10mm}}</style></head><body>
<div class="hd"><div><div class="brand">Scan ENG</div><h1>${t('report_title')}</h1></div><div style="text-align:end">${t('generated')}<br><b>${new Date(r.date).toLocaleString(L === 'ar' ? 'ar-SA-u-nu-latn' : 'en-GB')}</b>${r.demo ? `<br><b style="color:#b4182a">${t('demo_badge')}</b>` : ''}</div></div>
<div class="box"><div>${t('vin')}<b class="m">${esc(r.vin || '—')}</b></div><div>${t('battery')}<b class="m">${r.volt ? fmtNum(r.volt, 1) + ' V' : '—'}</b></div>
<div>${t('codes')}<b class="m">${r.total}</b></div><div>MIL<b>${r.mon?.mil ? '⚠️ ON' : 'OFF'}</b></div></div>
<h2>${t('nav_dtc')}</h2>${rows ? `<table>${rows}</table>` : `<p class="ok">${t('no_codes')}</p>`}
${mods ? `<h2>${t('modules_title')}</h2><table>${mods}</table>` : ''}
${snap ? `<h2>${t('sensors')}</h2><table>${snap}</table>` : ''}
${mons ? `<h2>${t('readiness')}</h2><table>${mons}</table>` : ''}
<p class="ft">${t('protocol')}: ${esc(r.protocol || '—')} · ${t('adapter')}: ${esc(r.adapter || '—')}<br>${t('about_body')}</p>
<script>setTimeout(()=>window.print&&window.print(),400)</script></body></html>`;
  setLang(prev);
  return html;
}

export async function shareFile(name, content, mime) {
  if (Capacitor.isNativePlatform()) {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem');
    const { Share } = await import('@capacitor/share');
    const res = await Filesystem.writeFile({ path: name, data: content, directory: Directory.Cache, encoding: Encoding.UTF8 });
    await Share.share({ title: name, url: res.uri, dialogTitle: t('share') }).catch(() => {});
    return;
  }
  const blob = new Blob([content], { type: mime + ';charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

export async function shareReport(r) {
  const name = `scan-eng-${(r.vin || 'report')}-${new Date(r.date).toISOString().slice(0, 10)}.html`;
  await shareFile(name, buildReport(r), 'text/html');
}
