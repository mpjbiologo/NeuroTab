// NeuroTab — fundo de superfícies (dock e widgets) com as mesmas opções (0.9.3.14):
// tipo de fundo (vidro, sólido, sem fundo), opacidade, cor própria e borda/sombra.
// Nada aqui toca no DOM além de devolver variáveis CSS; quem aplica é a dock e appearance.js.
import { HEX, readableOn } from './look.js';

export const SURFACE_BGS = ['glass', 'solid', 'none'];
export const SURFACE_DEFAULT = { bg: 'glass', opacity: 70, border: true, colorOn: false, color: '#2a3350' };

const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/** Limpa as opções de fundo (as da dock e as dos widgets usam o mesmo formato). */
export function sanitizeSurface(o, D = SURFACE_DEFAULT) {
  const r = o && typeof o === 'object' ? o : {};
  const n = Number(r.opacity);
  return {
    bg: SURFACE_BGS.includes(r.bg) ? r.bg : D.bg,
    opacity: Number.isFinite(n) ? clamp(Math.round(n), 20, 100) : D.opacity,
    border: typeof r.border === 'boolean' ? r.border : D.border,
    colorOn: typeof r.colorOn === 'boolean' ? r.colorOn : D.colorOn,
    color: typeof r.color === 'string' && HEX.test(r.color.trim()) ? r.color.trim().toLowerCase() : D.color,
  };
}

/**
 * Variáveis CSS para uma superfície, com um prefixo (ex.: 'dk' → --dk-alpha, --dk-base).
 * Com cor própria e fundo bem opaco, o texto troca para claro/escuro conforme a cor (--{p}-text).
 */
export function surfaceVars(s, p) {
  const S = sanitizeSurface(s);
  const v = { [`--${p}-alpha`]: String(S.opacity / 100), [`--${p}-base`]: S.colorOn ? S.color : 'var(--surface-solid)' };
  if (S.colorOn && S.bg !== 'none' && S.opacity >= 55) {
    const txt = readableOn(S.color, '#14161c', '#f4f5f8');
    v[`--${p}-text`] = txt;
    v[`--${p}-text-2`] = `color-mix(in oklch, ${txt} 78%, ${S.color})`;
  }
  return v;
}

/** Aplica as variáveis num elemento, limpando as que não valem mais. */
export function paintSurface(el, s, p) {
  const vars = surfaceVars(s, p);
  for (const k of [`--${p}-alpha`, `--${p}-base`, `--${p}-text`, `--${p}-text-2`]) if (!(k in vars)) el.style.removeProperty(k);
  for (const [k, val] of Object.entries(vars)) el.style.setProperty(k, val);
  return vars;
}
