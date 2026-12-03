// Gera as imagens da Play Store e os ícones do app Android a partir do logo em SVG.
// Uso: node scripts/build-play-assets.mjs
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const ROOT = new URL('..', import.meta.url).pathname;
// Logo da NeuroTab: quatro blocos (verde, azul, vermelho, roxo) ligados a um nó central.
export const LOGO = (size, { round = 0.22, pad = 0 } = {}) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <defs><linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#221838"/><stop offset="1" stop-color="#3b1f5e"/></linearGradient></defs>
  <rect x="${pad}" y="${pad}" width="${100 - 2 * pad}" height="${100 - 2 * pad}" rx="${(100 - 2 * pad) * round}" fill="url(#bg)"/>
  <g transform="translate(50 50) scale(${(100 - 2 * pad) / 100}) translate(-50 -50)">
    <rect x="19" y="19" width="28" height="28" rx="5" fill="#4cc970"/>
    <rect x="53" y="19" width="28" height="28" rx="5" fill="#4a8af0"/>
    <rect x="19" y="53" width="28" height="28" rx="5" fill="#ee4a44"/>
    <rect x="53" y="53" width="28" height="28" rx="5" fill="#a571ec"/>
    <g stroke="#fff" stroke-width="3.2" stroke-linecap="round"><line x1="33" y1="33" x2="67" y2="67"/><line x1="67" y1="33" x2="33" y2="67"/></g>
    <g fill="#fff"><circle cx="33" cy="33" r="4.2"/><circle cx="67" cy="33" r="4.2"/><circle cx="33" cy="67" r="4.2"/><circle cx="67" cy="67" r="4.2"/><circle cx="50" cy="50" r="10"/></g>
  </g>
</svg>`;

const font = `@font-face{font-family:Inter;src:url(file://${ROOT}docs/assets/fonts/inter-latin-wght-normal.woff2) format('woff2');font-weight:100 900}`;
const b = await chromium.launch();
const shot = async (html, w, h, path, transparent = false) => {
  const p = await b.newPage({ viewport: { width: w, height: h } });
  await p.setContent(`<!doctype html><style>${font}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;${transparent ? 'background:transparent' : ''}}</style>${html}`);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path, omitBackground: transparent });
  await p.close();
};
// Play Store: ícone 512×512 (sem transparência; a loja arredonda os cantos sozinha)
await shot(LOGO(512, { round: 0 }), 512, 512, `${ROOT}docs/store/play/icon-512.png`);
// Ícones do app (cantos arredondados, fundo transparente)
for (const [d, s] of [['mdpi', 48], ['hdpi', 72], ['xhdpi', 96], ['xxhdpi', 144], ['xxxhdpi', 192]]) {
  const dir = `${ROOT}android/app/src/main/res/mipmap-${d}`;
  mkdirSync(dir, { recursive: true });
  await shot(LOGO(s, { pad: 4 }), s, s, `${dir}/ic_launcher.png`, true);
}
// Recurso gráfico 1024×500
const feature = (title, sub) => `
<div style="width:1024px;height:500px;background:linear-gradient(120deg,#3b1d8f 0%,#6a3fd6 45%,#2d6aa8 100%);display:flex;align-items:center;gap:52px;padding:0 70px;box-sizing:border-box;font-family:Inter,sans-serif;color:#fff">
  <div style="filter:drop-shadow(0 18px 40px rgba(0,0,0,.35))">${LOGO(230)}</div>
  <div><div style="font-size:76px;font-weight:800;letter-spacing:-1.5px;line-height:1">NeuroTab<br><span style="font-weight:600;opacity:.92">Connect</span></div>
  <div style="font-size:28px;margin-top:22px;line-height:1.3;opacity:.92;max-width:560px">${sub}</div></div>
</div>`;
await shot(feature('NeuroTab Connect', 'Seu Android ligado à NeuroTab: compartilhe tudo e leve os gastos dos bancos para as Finanças'), 1024, 500, `${ROOT}docs/store/play/feature-1024x500-pt.png`);
await shot(feature('NeuroTab Connect', 'Your Android linked to NeuroTab: share anything and send bank expenses to Finances'), 1024, 500, `${ROOT}docs/store/play/feature-1024x500-en.png`);
await b.close();
console.log('ok');
