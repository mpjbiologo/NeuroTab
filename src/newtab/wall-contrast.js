// Texto que se adapta ao papel de parede (0.9.3.9). Mede o quão claro é o fundo ATRÁS de cada texto que fica
// direto sobre a imagem (relógio, saudação, Modo Clean…) e escolhe letra escura ou clara, com a sombra certa.
// Recalcula quando a imagem troca (inclusive nos slides), quando a janela muda de tamanho e no Modo Clean.
// Configurações → Aparência → "Texto sobre o papel de parede": Automático (padrão), Claro ou Escuro.
import { S } from './state.js';
import { fieldTone } from '../lib/field-tone.js';

export { fieldTone };

/** Áreas de texto sobre o papel de parede (as que existirem e estiverem visíveis). */
const TARGETS = ['#hero', '#pager', '#clean .cl-top', '#clean .cl-left', '#clean .cl-right'];
const GRID_W = 96;
let grid = null; // { w, h, lum: Float32Array } da imagem atual, já recortada como "cover"
let lastUrl = '';
let busy = 0;

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

/** Endereço da imagem que está aparecendo agora (fundo fixo ou camada ativa dos slides). */
export function currentWallUrl(doc = document) {
  const el = doc.querySelector('.bgl.on') || doc.getElementById('bg');
  const bg = el ? getComputedStyle(el).backgroundImage : 'none';
  const m = bg && bg.match(/url\(["']?(.*?)["']?\)/);
  return m ? m[1] : '';
}

async function loadBitmap(url) {
  if (/^https?:/i.test(url)) {
    // com a permissão do site (Bing, NASA…) dá para ler os pixels; sem ela, desiste em silêncio
    const r = await fetch(url, { cache: 'force-cache' });
    if (!r.ok) throw new Error(String(r.status));
    return createImageBitmap(await r.blob());
  }
  const img = new Image();
  img.decoding = 'async';
  img.src = url;
  await img.decode();
  return img;
}

/** Desenha a imagem como `background-size: cover; background-position: center` numa grade pequena. */
export function coverGrid(img, vw, vh, gw = GRID_W) {
  const gh = Math.max(1, Math.round((gw * vh) / vw));
  const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(gw, gh) : Object.assign(document.createElement('canvas'), { width: gw, height: gh });
  const g = c.getContext('2d', { willReadFrequently: true });
  const iw = img.width || img.naturalWidth;
  const ih = img.height || img.naturalHeight;
  const s = Math.max(gw / iw, gh / ih);
  const dw = iw * s;
  const dh = ih * s;
  g.drawImage(img, (gw - dw) / 2, (gh - dh) / 2, dw, dh);
  const px = g.getImageData(0, 0, gw, gh).data;
  const lum = new Float32Array(gw * gh);
  const rgb = new Uint8ClampedArray(gw * gh * 3);
  for (let i = 0; i < lum.length; i++) {
    lum[i] = 0.2126 * lin(px[i * 4]) + 0.7152 * lin(px[i * 4 + 1]) + 0.0722 * lin(px[i * 4 + 2]);
    rgb[i * 3] = px[i * 4]; rgb[i * 3 + 1] = px[i * 4 + 1]; rgb[i * 3 + 2] = px[i * 4 + 2];
  }
  return { w: gw, h: gh, lum, rgb };
}

/** Luminância média (0–1) da grade dentro de um retângulo da janela; usa o percentil 75 para letra fina não sumir em partes claras. */
export function regionLum(gridData, rect, vw, vh) {
  const { w, h, lum } = gridData;
  const x0 = Math.max(0, Math.floor((rect.left / vw) * w));
  const x1 = Math.min(w, Math.ceil((rect.right / vw) * w));
  const y0 = Math.max(0, Math.floor((rect.top / vh) * h));
  const y1 = Math.min(h, Math.ceil((rect.bottom / vh) * h));
  const vals = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) vals.push(lum[y * w + x]);
  if (!vals.length) return null;
  vals.sort((a, b) => a - b);
  const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
  const p75 = vals[Math.floor(vals.length * 0.75)];
  return (mean + p75) / 2;
}

/** Cor média [r, g, b] (0–255) da grade dentro de um retângulo da janela (null se fora). */
export function regionColor(gridData, rect, vw, vh) {
  const { w, h, rgb } = gridData;
  if (!rgb) return null;
  const x0 = Math.max(0, Math.floor((rect.left / vw) * w));
  const x1 = Math.min(w, Math.ceil((rect.right / vw) * w));
  const y0 = Math.max(0, Math.floor((rect.top / vh) * h));
  const y1 = Math.min(h, Math.ceil((rect.bottom / vh) * h));
  let r = 0; let g = 0; let b = 0; let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 3; r += rgb[i]; g += rgb[i + 1]; b += rgb[i + 2]; n++; }
  return n ? [Math.round(r / n), Math.round(g / n), Math.round(b / n)] : null;
}

/** Cor de fundo calculada de um elemento como [r, g, b, a], qualquer que seja o formato (oklch, color-mix…). */
let probe = null;
export function bgRGBA(el) {
  const css = getComputedStyle(el).backgroundColor;
  if (!css || css === 'transparent' || css === 'rgba(0, 0, 0, 0)') return [0, 0, 0, 0];
  if (!probe) { const c = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(1, 1) : Object.assign(document.createElement('canvas'), { width: 1, height: 1 }); probe = c.getContext('2d', { willReadFrequently: true }); }
  probe.clearRect(0, 0, 1, 1);
  probe.fillStyle = 'rgba(0,0,0,0)';
  probe.fillStyle = css;
  probe.fillRect(0, 0, 1, 1);
  const d = probe.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2], d[3] / 255];
}

/** Decide o tom do texto: 'light' (letra escura sobre fundo claro) ou 'dark' (letra clara). */
export function toneFor(lum, dim = 0) {
  if (lum == null) return null;
  const eff = lum * (1 - Math.min(0.9, Math.max(0, dim))); // o "escurecer o fundo" é uma película preta
  return eff > 0.36 ? 'light' : 'dark';
}

function dimNow() {
  const s = S.data?.settings || {};
  const clean = document.body.classList.contains('clean-mode') ? Number(getComputedStyle(document.body).getPropertyValue('--cl-dim')) || 0 : 0;
  return 1 - (1 - (Number(s.bgDim) || 0) / 100) * (1 - clean);
}

function clear() {
  for (const el of document.querySelectorAll('.wall-light, .wall-dark')) el.classList.remove('wall-light', 'wall-dark');
  document.body.dataset.wallTone = '';
  clearFields();
}

// ---------- Caixas de texto que reagem ao papel de parede (0.9.4.1) ----------
// Em caixas translúcidas (widgets de vidro, sem fundo, a barra de busca), os campos de texto pegam um
// pouco da cor do fundo atrás deles e escolhem letra clara ou escura pelo que realmente aparece ali.
// [caixa, elemento cujo fundo fica atrás dos campos]
const FIELD_BOXES = [['#omniWrap', '#omni'], ['.widget', null], ['#clean .cl-search', null]];
const FX = ['fx-light', 'fx-dark', 'fx-see'];

function clearFields() {
  for (const el of document.querySelectorAll('.fx-light, .fx-dark')) { el.classList.remove(...FX); el.style.removeProperty('--fx-tint'); }
}

function paintFields(dim) {
  if (!grid || S.data?.settings?.fieldsAdapt === false) { clearFields(); return; }
  const vw = innerWidth;
  const vh = innerHeight;
  for (const [sel, inner] of FIELD_BOXES) {
    for (const box of document.querySelectorAll(sel)) {
      const r = box.getBoundingClientRect();
      if (!r.width || !r.height || box.closest('[hidden]')) continue;
      const bgEl = inner ? box.querySelector(inner) || box : box;
      const lum = regionLum(grid, r, vw, vh);
      const res = fieldTone(bgRGBA(bgEl), lum == null ? null : lum * (1 - Math.min(0.9, Math.max(0, dim))));
      box.classList.toggle('fx-light', res?.tone === 'light');
      box.classList.toggle('fx-dark', res?.tone === 'dark');
      box.classList.toggle('fx-see', !!res?.seeThrough);
      const c = res && regionColor(grid, r, vw, vh);
      if (c) box.style.setProperty('--fx-tint', `rgb(${c.join(' ')})`); else box.style.removeProperty('--fx-tint');
    }
  }
}

function paint() {
  const mode = S.data?.settings?.wallText || 'auto';
  const els = TARGETS.flatMap((sel) => [...document.querySelectorAll(sel)]);
  if (mode === 'light' || mode === 'dark') {
    paintFields(dimNow());
    // forçado: "Claro" = letra clara, "Escuro" = letra escura (vale com ou sem papel de parede)
    for (const el of els) { el.classList.toggle('wall-dark', mode === 'light'); el.classList.toggle('wall-light', mode === 'dark'); }
    document.body.dataset.wallTone = mode === 'light' ? 'dark' : 'light';
    return;
  }
  if (!grid) { clear(); return; }
  const vw = innerWidth;
  const vh = innerHeight;
  const dim = dimNow();
  paintFields(dim);
  const tones = [];
  for (const el of els) {
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height || el.closest('[hidden]')) continue;
    const tone = toneFor(regionLum(grid, r, vw, vh), dim);
    el.classList.toggle('wall-light', tone === 'light');
    el.classList.toggle('wall-dark', tone === 'dark');
    if (tone) tones.push(tone);
  }
  document.body.dataset.wallTone = tones.length && tones.every((x) => x === 'light') ? 'light' : tones.length ? 'dark' : '';
}

/** Recalcula (com a imagem nova, se trocou). */
export async function updateWallContrast() {
  const my = ++busy;
  const s = S.data?.settings || {};
  const url = s.bgEnabled ? currentWallUrl() : '';
  if (url !== lastUrl) {
    lastUrl = url;
    grid = null;
    if (url) {
      try {
        const img = await loadBitmap(url);
        if (my !== busy) return;
        grid = coverGrid(img, innerWidth, innerHeight);
        img.close?.();
      } catch { grid = null; }
    }
  } else if (grid && (grid.vw !== innerWidth || grid.vh !== innerHeight) && url) {
    try { const img = await loadBitmap(url); grid = coverGrid(img, innerWidth, innerHeight); img.close?.(); } catch { /* fica a grade antiga */ }
  }
  if (grid) { grid.vw = innerWidth; grid.vh = innerHeight; }
  if (my === busy) paint();
}

export function setupWallContrast() {
  let tm;
  const later = (ms = 120) => { clearTimeout(tm); tm = setTimeout(updateWallContrast, ms); };
  const mo = new MutationObserver(() => later());
  const bg = document.getElementById('bg');
  if (bg) mo.observe(bg, { attributes: true, subtree: true, attributeFilter: ['style', 'class'] });
  new MutationObserver(() => later(60)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', () => later(250));
  // widgets entrando, saindo ou mudando de lugar: os campos olham de novo o que está atrás
  const area = document.getElementById('widgets') || document.querySelector('main');
  if (area) new MutationObserver(() => later(200)).observe(area, { childList: true, subtree: false });
  addEventListener('nt-layout', () => later(200));
  addEventListener('scroll', () => later(150), { passive: true, capture: true });
  later(0);
  return { refresh: () => later(0) };
}
