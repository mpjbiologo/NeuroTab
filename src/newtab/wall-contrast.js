// Texto que se adapta ao papel de parede (0.9.3.9). Mede o quão claro é o fundo ATRÁS de cada texto que fica
// direto sobre a imagem (relógio, saudação, Modo Clean…) e escolhe letra escura ou clara, com a sombra certa.
// Recalcula quando a imagem troca (inclusive nos slides), quando a janela muda de tamanho e no Modo Clean.
// Configurações → Aparência → "Texto sobre o papel de parede": Automático (padrão), Claro ou Escuro.
import { S } from './state.js';
import { fieldTone } from '../lib/field-tone.js';
import { surfaceTone, targetFor, badgeNeedsSolid, effLum, relLum, ratio } from '../lib/surface-contrast.js';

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
  const iw = img.videoWidth || img.width || img.naturalWidth;
  const ih = img.videoHeight || img.height || img.naturalHeight;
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

/** Parte mais escura (p10), mais clara (p90) e média da luminância atrás de um retângulo (0.9.7.12). */
export function regionRange(gridData, rect, vw, vh) {
  const { w, h, lum } = gridData;
  const x0 = Math.max(0, Math.floor((rect.left / vw) * w));
  const x1 = Math.min(w, Math.ceil((rect.right / vw) * w));
  const y0 = Math.max(0, Math.floor((rect.top / vh) * h));
  const y1 = Math.min(h, Math.ceil((rect.bottom / vh) * h));
  const vals = [];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) vals.push(lum[y * w + x]);
  if (!vals.length) return null;
  vals.sort((a, b) => a - b);
  const at = (q) => vals[Math.min(vals.length - 1, Math.floor(vals.length * q))];
  return { lo: at(0.1), hi: at(0.9), mid: vals.reduce((a, b) => a + b, 0) / vals.length };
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

/** Qualquer cor CSS (oklch, color-mix, var já resolvida…) como [r, g, b]. */
function cssRGB(css) {
  if (!css) return null;
  const tmp = document.createElement('i');
  tmp.style.cssText = `position:absolute;visibility:hidden;background:${css}`;
  document.body.append(tmp);
  const c = bgRGBA(tmp);
  tmp.remove();
  return c[3] ? c.slice(0, 3) : null;
}

// ---------- Dock de atalhos sobre o papel de parede (0.9.7.12) ----------
// Uma tinta para a barra toda (clara ou escura), escolhida pelo pior pedaço do fundo atrás dela; se nenhuma
// chegar ao mínimo (3:1 ícones, 4,5:1 com nomes), o vidro fica mais opaco só até chegar. Sem conseguir ler a
// imagem (site sem permissão), modo seguro: vidro mais opaco e sombra.
const DOCKS = ['#ntDock', '#clDock'];

function setData(el, k, v) {
  if (v == null || v === false) { if (k in el.dataset) delete el.dataset[k]; } else if (el.dataset[k] !== String(v)) el.dataset[k] = String(v);
}
function setVar(el, k, v) {
  if (v == null) { if (el.style.getPropertyValue(k)) el.style.removeProperty(k); } else if (el.style.getPropertyValue(k) !== v) el.style.setProperty(k, v);
}
function clearDock(box) {
  for (const k of ['ct', 'ctBoost', 'ctSafe', 'ctBadge', 'ctAccent']) setData(box, k, null);
  setVar(box, '--dk-alpha-auto', null);
}

function paintDocks(dim, { mode = 'auto', wallOn = false } = {}) {
  const more = typeof matchMedia === 'function' && matchMedia('(prefers-contrast: more)').matches;
  for (const sel of DOCKS) {
    const box = document.querySelector(sel);
    if (!box) continue;
    const bar = box.querySelector('.dk-bar');
    if (box.hidden || !bar || !wallOn) { clearDock(box); continue; }
    const r = bar.getBoundingClientRect();
    if (!r.width || !r.height) { clearDock(box); continue; }
    const cs = getComputedStyle(box);
    const base = cssRGB(cs.getPropertyValue('--dk-base').trim() || 'var(--surface-solid)') || [27, 29, 36];
    const none = box.classList.contains('bg-none');
    const a0 = none ? 0 : Number(box.style.getPropertyValue('--dk-alpha')) || 0.7;
    const custom = box.style.getPropertyValue('--dk-text').trim();
    // tinta fixa: cor própria da pessoa, ou "Texto sobre o papel de parede" = Claro/Escuro
    const ink = custom ? (relLum(cssRGB(custom) || [0, 0, 0]) > 0.4 ? 'dark' : 'light') : mode === 'light' ? 'dark' : mode === 'dark' ? 'light' : null;
    const k = 1 - Math.min(0.9, Math.max(0, dim));
    const range = grid ? regionRange(grid, r, innerWidth, innerHeight) : null;
    let res;
    if (range) {
      const wall = { lo: range.lo * k, hi: range.hi * k, mid: range.mid * k };
      res = surfaceTone(base, a0, wall, { target: targetFor({ labels: box.classList.contains('labels'), more }), ink, canBoost: !none });
      res.mid = wall.mid;
      res.safe = false;
    } else {
      // não deu para ler a imagem: modo seguro
      const tone = ink || (relLum(base) > 0.4 ? 'light' : 'dark');
      const alpha = none ? 0 : Math.max(a0, 0.82);
      res = { tone, alpha, boosted: alpha > a0, safe: true, mid: tone === 'light' ? 0.6 : 0.05 };
    }
    setData(box, 'ct', custom ? null : res.tone);
    setData(box, 'ctBoost', res.boosted ? '1' : null);
    setData(box, 'ctSafe', res.safe ? '1' : null);
    setVar(box, '--dk-alpha-auto', res.boosted ? String(res.alpha) : null);
    const accent = cssRGB(getComputedStyle(document.body).getPropertyValue('--accent').trim());
    const eff = effLum(base, res.alpha, res.mid);
    setData(box, 'ctBadge', accent && badgeNeedsSolid(accent, eff) ? '1' : null);
    // ícones "na cor de destaque" que se confundem com o fundo passam a usar a tinta
    setData(box, 'ctAccent', accent && ratio(relLum(accent), eff) < 3 ? '1' : null);
  }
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
  for (const sel of DOCKS) { const b = document.querySelector(sel); if (b) clearDock(b); }
}

let unreadable = false; // há papel de parede, mas não deu para ler os pixels

// 0.9.8.0: fundo animado ou vídeo — a grade vem de um quadro do próprio desenho (canvas ou <video>), medido
// de novo a cada poucos segundos (o anim-bg.js chama de novo com refresh = true).
let live = null;
export function setLiveWall(getSource, refresh = false) {
  live = getSource || null;
  if (!live) { if (lastUrl === 'live') { lastUrl = ''; grid = null; } }
  if (live || refresh) laterRef?.(refresh ? 0 : 60);
}
let laterRef = null;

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
  const wallOn = !!(S.data?.settings?.bgEnabled && lastUrl);
  if (mode === 'light' || mode === 'dark') {
    paintFields(dimNow());
    paintDocks(dimNow(), { mode, wallOn });
    // forçado: "Claro" = letra clara, "Escuro" = letra escura (vale com ou sem papel de parede)
    for (const el of els) { el.classList.toggle('wall-dark', mode === 'light'); el.classList.toggle('wall-light', mode === 'dark'); }
    document.body.dataset.wallTone = mode === 'light' ? 'dark' : 'light';
    return;
  }
  if (!grid) {
    clear();
    if (wallOn && unreadable) paintDocks(dimNow(), { mode, wallOn });
    return;
  }
  const vw = innerWidth;
  const vh = innerHeight;
  const dim = dimNow();
  paintFields(dim);
  paintDocks(dim, { mode, wallOn });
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
  if (live && s.bgEnabled) {
    try {
      const src = live();
      if (src && (src.videoWidth || src.width)) { grid = coverGrid(src, innerWidth, innerHeight); grid.vw = innerWidth; grid.vh = innerHeight; lastUrl = 'live'; unreadable = false; }
    } catch { /* quadro ainda não pronto */ }
    if (my === busy) paint();
    return;
  }
  const url = s.bgEnabled ? currentWallUrl() : '';
  if (url !== lastUrl) {
    lastUrl = url;
    grid = null;
    unreadable = false;
    if (url) {
      try {
        const img = await loadBitmap(url);
        if (my !== busy) return;
        grid = coverGrid(img, innerWidth, innerHeight);
        img.close?.();
      } catch { grid = null; unreadable = true; }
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
  laterRef = later;
  const mo = new MutationObserver(() => later());
  const bg = document.getElementById('bg');
  if (bg) mo.observe(bg, { attributes: true, subtree: true, attributeFilter: ['style', 'class'] });
  new MutationObserver(() => later(60)).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  addEventListener('resize', () => later(250));
  // widgets entrando, saindo ou mudando de lugar: os campos olham de novo o que está atrás
  const area = document.getElementById('widgets') || document.querySelector('main');
  if (area) new MutationObserver(() => later(200)).observe(area, { childList: true, subtree: false });
  addEventListener('nt-layout', () => later(200));
  // a dock de atalhos (normal e Modo Clean) redesenhada, mostrada, escondida ou trocando de lugar
  for (const sel of DOCKS) {
    const box = document.querySelector(sel);
    if (box) new MutationObserver(() => later(80)).observe(box, { childList: true, attributes: true, attributeFilter: ['class', 'hidden'] });
  }
  if (typeof matchMedia === 'function') matchMedia('(prefers-contrast: more)').addEventListener?.('change', () => later(0));
  addEventListener('scroll', () => later(150), { passive: true, capture: true });
  later(0);
  return { refresh: () => later(0) };
}
