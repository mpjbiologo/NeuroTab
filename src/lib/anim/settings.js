// NeuroTab — opções do fundo animado e do vídeo de fundo (0.9.8.0).
import { HEX } from '../look.js';
import { STYLE_IDS } from './styles.js';
import { parseFormula, EXAMPLES } from './formula.js';
import { QUALITY_IDS } from './quality.js';

export const AUDIO_SOURCES = ['off', 'mic', 'tab', 'ponte'];
export const PALETTES = ['theme', 'accent', 'custom'];

export const ANIM_DEFAULT = {
  style: 'aurora',
  palette: 'theme',
  colors: ['#7b5cff', '#22d3ee', '#f0abfc'],
  speed: 40, // 10–100
  intensity: 70, // 20–100
  fps: 30, // 30 (econômico) | 60 (fluido)
  quality: 'auto', // auto | low | sd | hd | qhd | uhd | native (0.9.8.1)
  battery: true, // pausar com o notebook na bateria (Chrome/Edge)
  mouse: true, // alguns estilos reagem ao mouse
  formula: EXAMPLES[0][1],
  formulas: [], // [{ name, src }]
  audio: { source: 'off', sens: 60, react: true },
};

export const VIDEO_DEFAULT = { rate: 1, name: '', size: 0 };

const clamp = (n, a, b, d) => { const v = Number(n); return Number.isFinite(v) ? Math.min(b, Math.max(a, Math.round(v))) : d; };
const okFormula = (s) => { try { parseFormula(s); return true; } catch { return false; } };

export function sanitizeFormulas(list) {
  const out = [];
  for (const f of Array.isArray(list) ? list : []) {
    if (out.length >= 30) break;
    const name = String(f?.name ?? '').trim().slice(0, 40);
    const src = String(f?.src ?? '').trim();
    if (name && okFormula(src) && !out.some((x) => x.name === name)) out.push({ name, src });
  }
  return out;
}

export function sanitizeAnim(x) {
  const o = x && typeof x === 'object' ? x : {};
  const D = ANIM_DEFAULT;
  const a = o.audio && typeof o.audio === 'object' ? o.audio : {};
  const colors = Array.isArray(o.colors) ? o.colors.slice(0, 3) : [];
  return {
    style: STYLE_IDS.includes(o.style) ? o.style : D.style,
    palette: PALETTES.includes(o.palette) ? o.palette : D.palette,
    colors: D.colors.map((c, i) => (typeof colors[i] === 'string' && HEX.test(colors[i].trim()) ? colors[i].trim().toLowerCase() : c)),
    speed: clamp(o.speed, 10, 100, D.speed),
    intensity: clamp(o.intensity, 20, 100, D.intensity),
    fps: Number(o.fps) === 60 ? 60 : 30,
    quality: QUALITY_IDS.includes(o.quality) ? o.quality : D.quality,
    battery: typeof o.battery === 'boolean' ? o.battery : D.battery,
    mouse: typeof o.mouse === 'boolean' ? o.mouse : D.mouse,
    formula: typeof o.formula === 'string' && okFormula(o.formula) ? o.formula.trim() : D.formula,
    formulas: sanitizeFormulas(o.formulas),
    audio: {
      source: AUDIO_SOURCES.includes(a.source) ? a.source : 'off',
      sens: clamp(a.sens, 10, 100, D.audio.sens),
      react: typeof a.react === 'boolean' ? a.react : D.audio.react,
    },
  };
}

export function sanitizeVideo(x) {
  const o = x && typeof x === 'object' ? x : {};
  const r = Number(o.rate);
  return {
    rate: [0.5, 0.75, 1, 1.25, 1.5].includes(r) ? r : 1,
    name: String(o.name ?? '').slice(0, 120),
    size: Math.max(0, Math.round(Number(o.size) || 0)),
  };
}

/** Exporta as fórmulas salvas como texto (para trocar com amigos). */
export function exportFormulas(list) {
  return JSON.stringify({ neurotab: 'formulas', v: 1, formulas: sanitizeFormulas(list) }, null, 2);
}

/** Lê fórmulas exportadas (ou uma fórmula solta). Devolve a lista válida; as inválidas são ignoradas. */
export function importFormulas(text) {
  const s = String(text ?? '').trim();
  try {
    const j = JSON.parse(s);
    if (j && Array.isArray(j.formulas)) return sanitizeFormulas(j.formulas);
  } catch { /* não é JSON: talvez seja uma fórmula só */ }
  return okFormula(s) ? [{ name: 'Importada', src: s }] : [];
}

// ---------- cores ----------
const THEME_PALETTES = {
  futurista: ['#07081a', '#7b5cff', '#22d3ee', '#f0abfc'],
  sobria: ['#0d0f13', '#3f5770', '#8fa3b8', '#e2e8f0'],
  calorosa: ['#140805', '#ff4f7b', '#ff8a3d', '#ffe4a0'],
};
function hsl(hex) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) / 255; const g = ((n >> 8) & 255) / 255; const b = (n & 255) / 255;
  const mx = Math.max(r, g, b); const mn = Math.min(r, g, b); const l = (mx + mn) / 2;
  if (mx === mn) return [0, 0, l];
  const d = mx - mn; const s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
  const h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, s, l];
}
function hex([h, s, l]) {
  const k = (n) => (n + h / 30) % 12; const a = s * Math.min(l, 1 - l);
  const f = (n) => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))));
  return '#' + [f(0), f(8), f(4)].map((v) => v.toString(16).padStart(2, '0')).join('');
}
/** As 4 cores do desenho: [fundo, cor1, cor2, cor3]. */
export function paletteFor(anim, theme = 'futurista', accent = '#7b5cff') {
  const a = sanitizeAnim(anim);
  if (a.palette === 'custom' || a.palette === 'accent') {
    const base = a.palette === 'custom' ? a.colors : (() => { const [h, s] = hsl(HEX.test(accent) ? accent : '#7b5cff'); const ss = Math.max(0.45, s); return [hex([h, ss, 0.6]), hex([(h + 45) % 360, ss, 0.6]), hex([(h + 330) % 360, ss * 0.8, 0.78])]; })();
    const [h, s] = hsl(base[0]);
    return [hex([h, Math.min(0.5, s), 0.06]), ...base];
  }
  return THEME_PALETTES[theme] || THEME_PALETTES.futurista;
}
