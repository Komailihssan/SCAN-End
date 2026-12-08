import { chromium } from 'playwright';
import fs from 'fs';
const svg = fs.readFileSync('public/icon.svg','utf8');
const fg = svg.replace('<rect width="512" height="512" rx="112" fill="#0b0f15"/>','').replace('viewBox="0 0 512 512"','viewBox="-128 -128 768 768"');
const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' });
const p = await b.newPage();
async function shot(markup, size, out, round=false, bg='transparent') {
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<html><body style="margin:0;background:${bg}"><div style="width:${size}px;height:${size}px;${round?'border-radius:50%;overflow:hidden':''}">${markup.replace('<svg ','<svg width="'+size+'" height="'+size+'" ')}</div></body></html>`);
  await p.screenshot({ path: out, omitBackground: bg==='transparent' });
}
const dens = { mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const R = 'android/app/src/main/res';
for (const [d, s] of Object.entries(dens)) {
  await shot(svg, s, `${R}/mipmap-${d}/ic_launcher.png`);
  await shot(svg.replace('rx="112"','rx="256"'), s, `${R}/mipmap-${d}/ic_launcher_round.png`);
  await shot(fg, Math.round(s*2.25), `${R}/mipmap-${d}/ic_launcher_foreground.png`);
}
await shot(svg, 512, 'store-icon-512.png');
// splash
const sp = `<svg viewBox="0 0 1000 1000"><rect width="1000" height="1000" fill="#07090d"/><g transform="translate(375 330) scale(0.49)">${svg.replace(/<\/?svg[^>]*>/g,'')}</g><text x="500" y="650" fill="#eef3f8" font-family="sans-serif" font-size="56" font-weight="700" text-anchor="middle">Scan ENG</text></svg>`;
for (const f of fs.readdirSync(R).filter(x=>x.startsWith('drawable'))) {
  const png = `${R}/${f}/splash.png`; if (!fs.existsSync(png)) continue;
  const { default: sz } = { default: null };
  await shot(sp, 1000, png, false, '#07090d');
}
await b.close();
