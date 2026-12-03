// NeuroTab — temas visuais (#51) e ajustes do editor de aparência (#58).
// As cores e fontes ficam em src/theme.css; aqui só a escolha e as sobreposições (lib/look.js).
import { lookVars, sanitizeLook } from './look.js';
import { PALETTE_THEMES, paletteOf } from './palettes.js';

export const CLASSIC_THEMES = {
  futurista: { label: 'Futurista', desc: 'Noite índigo, ciano elétrico e letras geométricas.', bg: '#141a2e' },
  sobria: { label: 'Sóbria', desc: 'Grafite neutro e azul: limpo como um app de trabalho.', bg: '#1a1b1f' },
  calorosa: { label: 'Calorosa', desc: 'Carvão quente, âmbar e cantos suaves.', bg: '#231c17' },
};
/** Os 3 temas clássicos (src/theme.css) e os 33 de paleta (0.9.4.3, lib/palettes.js). */
export const THEMES = { ...CLASSIC_THEMES, ...PALETTE_THEMES };
/** Tema do CSS que dá as fontes e formas (os de paleta usam um dos clássicos por baixo). */
export const cssThemeOf = (id) => (PALETTE_THEMES[id] ? PALETTE_THEMES[id].base : (CLASSIC_THEMES[id] ? id : DEFAULT_THEME_ID));
const DEFAULT_THEME_ID = 'futurista';
export const DEFAULT_THEME = 'futurista';
export const themeOf = (settings) => (THEMES[settings?.theme] ? settings.theme : DEFAULT_THEME);

const applied = new WeakMap(); // elemento → nomes das variáveis que pusemos nele

/** Aplica o tema na página e guarda para a próxima abertura (theme-boot.js). */
export function applyTheme(name, doc = document) {
  const t = THEMES[name] ? name : DEFAULT_THEME;
  const css = cssThemeOf(t);
  doc.documentElement.dataset.theme = css;
  doc.documentElement.dataset.palette = PALETTE_THEMES[t] ? t : '';
  doc.documentElement.style.colorScheme = PALETTE_THEMES[t]?.scheme === 'light' ? 'light' : '';
  try { localStorage.setItem('nt_theme', css); } catch { /* sem localStorage */ }
  let meta = doc.querySelector('meta[name="theme-color"]');
  if (!meta) { meta = doc.createElement('meta'); meta.name = 'theme-color'; doc.head.append(meta); }
  meta.content = THEMES[t].bg;
  return t;
}

/** Põe os tokens do editor num elemento (a página inteira ou só uma prévia). */
export function paintLook(el, look, themeId = null) {
  const L = sanitizeLook(look);
  const vars = { ...(paletteOf(themeId)?.vars || {}), ...lookVars(L) }; // paleta do tema por baixo, ajustes do editor por cima
  for (const k of applied.get(el) || []) if (!(k in vars)) el.style.removeProperty(k);
  for (const [k, v] of Object.entries(vars)) el.style.setProperty(k, v);
  applied.set(el, Object.keys(vars));
  el.dataset.wstyle = L.widgetStyle;
  return vars;
}

/** Tema + ajustes do editor, na página toda. Guarda tudo para o theme-boot.js evitar o piscar. */
export function applyLook(settings, doc = document) {
  const t = applyTheme(themeOf(settings), doc);
  const look = sanitizeLook(settings?.look);
  const vars = paintLook(doc.documentElement, look, t);
  if (PALETTE_THEMES[t]?.scheme === 'light') vars['color-scheme'] = 'light';
  if (look.bg) doc.querySelector('meta[name="theme-color"]').content = look.bg;
  try { localStorage.setItem('nt_look', JSON.stringify({ vars, wstyle: look.widgetStyle })); } catch { /* sem localStorage */ }
  return t;
}
