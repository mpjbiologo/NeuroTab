// NeuroTab — temas de paleta (0.9.4.3): 33 temas feitos de 4 cores cada. A partir das cores, calcula
// todos os tokens do tema (fundo, painéis, texto, destaque, bordas) com contraste conferido, em modo
// escuro ou claro conforme a paleta. Cada tema tem um papel de parede próprio, que vem junto com a
// extensão (assets/walls/<id>.webp) e é opcional.
import { hexToRgb, rgbToHex, luminance, contrast, mix as mixLook, readableOn } from './look.js';

/** Mistura `t` (0–1) de b em a. (O mix de look.js recebe o peso de a.) */
const mix = (a, b, t) => mixLook(a, b, 1 - t);

/** [id, nome, [4 cores do mais escuro ao mais claro da paleta original], tema base (fontes e formas)] */
const RAW = [
  ['sunset', 'Sunset', ['#14002E', '#5A189A', '#FF6D00', '#FFD60A'], 'futurista'],
  ['sky', 'Sky', ['#2A5CE6', '#5B83EB', '#8EAAF0', '#FFFFFF'], 'sobria'],
  ['amber', 'Amber', ['#691502', '#FEA403', '#FECA2B', '#F8FAEE'], 'calorosa'],
  ['neon', 'Neon', ['#0A0A12', '#7C3AED', '#EC4899', '#22D3EE'], 'futurista'],
  ['orchid', 'Orchid', ['#704495', '#FE2785', '#FE687D', '#CFD1DD'], 'futurista'],
  ['horizon', 'Horizon', ['#0A0D14', '#0C3A78', '#2F8FD8', '#EFC794'], 'sobria'],
  ['ember', 'Ember', ['#5A0104', '#FE0102', '#FD9503', '#FDE9D6'], 'calorosa'],
  ['ultraviolet', 'Ultraviolet', ['#1C023E', '#6307AD', '#8327EA', '#E551C2'], 'futurista'],
  ['tangerine', 'Tangerine', ['#FE4801', '#FB6001', '#FDAE01', '#FEDB91'], 'calorosa'],
  ['peach', 'Peach', ['#9D8189', '#F4ACB7', '#FFCAD4', '#FFE5D9'], 'calorosa'],
  ['blush', 'Blush', ['#4250D8', '#4096E4', '#CDD7E0', '#FDA5F0'], 'sobria'],
  ['nebula', 'Nebula', ['#0B0914', '#3B1F5C', '#8B3A9E', '#E06C9F'], 'futurista'],
  ['forest', 'Forest', ['#0A1C16', '#1D4A36', '#3E8A5C', '#A8D5A2'], 'calorosa'],
  ['oceanic', 'Oceanic', ['#001219', '#005F73', '#0A9396', '#94D2BD'], 'sobria'],
  ['cyberpunk', 'Cyberpunk', ['#05010A', '#A300D9', '#FF007F', '#00F0FF'], 'futurista'],
  ['desert', 'Desert', ['#5C3A21', '#A66C3F', '#D9A05B', '#F2E3C6'], 'calorosa'],
  ['mint', 'Mint', ['#0B3D2E', '#1E8468', '#65D1AA', '#E0F8E8'], 'sobria'],
  ['midnight', 'Midnight', ['#010104', '#11112A', '#2B2B5C', '#4F4F99'], 'sobria'],
  ['lava', 'Lava', ['#1A0000', '#7A0000', '#D93000', '#FFB800'], 'calorosa'],
  ['cotton', 'Cotton', ['#7A8B99', '#C2D1D9', '#F2E9E4', '#FFFDF9'], 'sobria'],
  ['royal', 'Royal', ['#0D1321', '#1D2D50', '#133B5C', '#F9DC5C'], 'calorosa'],
  ['grape', 'Grape', ['#2E0A4A', '#7B2D8E', '#C74B9B', '#F8A4C8'], 'futurista'],
  ['steel', 'Steel', ['#1C1C1C', '#3D3D3D', '#757575', '#D6D6D6'], 'sobria'],
  ['sunrise', 'Sunrise', ['#FF512F', '#F09819', '#FFD200', '#FFF5C3'], 'calorosa'],
  ['deepsea', 'Deep Sea', ['#000046', '#1CB5E0', '#4CA1AF', '#C4E0E5'], 'sobria'],
  ['berry', 'Berry Smoothie', ['#42275A', '#734B6D', '#C04848', '#FFB88C'], 'calorosa'],
  ['earthy', 'Earthy', ['#3E2723', '#6D4C41', '#A1887F', '#D7CCC8'], 'calorosa'],
  ['neonnight', 'Neon Night', ['#0F0C29', '#302B63', '#24243E', '#FF00CC'], 'futurista'],
  ['pastel', 'Pastel Dream', ['#A1C4FD', '#C2E9FB', '#FBC2EB', '#FAD0C4'], 'sobria'],
  ['toxic', 'Toxic', ['#000000', '#1A3B00', '#4CFF00', '#CCFF00'], 'futurista'],
  ['rosegold', 'Rose Gold', ['#4A0E18', '#B76E79', '#F4C2C2', '#FFF0F5'], 'calorosa'],
  ['monochrome', 'Monochrome', ['#000000', '#333333', '#888888', '#FFFFFF'], 'sobria'],
  ['cyberlime', 'Cyber Lime', ['#050A0E', '#0B3B24', '#39FF14', '#F0FFF0'], 'futurista'],
];

const lum = (hex) => luminance(hexToRgb(hex));
/** Saturação (0–1) de uma cor. */
function sat(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => v / 255);
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  return mx === 0 ? 0 : (mx - mn) / mx;
}
/** Mistura com `toward` até o contraste com `against` chegar em `min` (ou desistir). */
function push(hex, against, min, toward) {
  let c = hex;
  for (let i = 0; i < 20 && contrast(c, against) < min; i++) c = mix(c, toward, 0.12);
  return c;
}
/** Leva uma cor até uma luminância máxima (escurecendo) ou mínima (clareando). */
function toLum(hex, target, toward) {
  let c = hex;
  for (let i = 0; i < 30; i++) {
    const L = lum(c);
    if (toward === '#000000' ? L <= target : L >= target) break;
    c = mix(c, toward, 0.08);
  }
  return c;
}

/** Tokens do tema a partir das 4 cores. Devolve { scheme, vars, look, swatch }. Puro. */
export function paletteTokens(colors) {
  const cs = colors.map((c) => c.toLowerCase());
  const byLum = [...cs].sort((a, b) => lum(a) - lum(b));
  const darkest = byLum[0];
  const lightest = byLum[3];
  const light = lum(darkest) > 0.11; // paleta sem cor escura de verdade: tema claro
  const vivid = [...cs].sort((a, b) => sat(b) * (0.6 + lum(b)) - sat(a) * (0.6 + lum(a)));
  let bg; let surface; let text; let accent; let accent2; let line;
  if (!light) {
    bg = toLum(mix(darkest, byLum[1], 0.18), 0.018, '#000000');
    surface = toLum(mix(bg, byLum[1], 0.35), 0.045, '#000000');
    if (lum(surface) < 0.02) surface = mix(surface, '#ffffff', 0.06);
    text = push(sat(lightest) < 0.25 ? mix(lightest, '#ffffff', 0.4) : mix(lightest, '#ffffff', 0.7), surface, 8, '#ffffff');
    accent = push(vivid.find((c) => c !== darkest && contrast(c, surface) >= 3) || vivid[0], surface, 3.2, '#ffffff');
    accent2 = push(vivid.find((c) => c !== accent && c !== darkest) || byLum[2], surface, 2.5, '#ffffff');
    line = mix(lightest, accent, 0.3);
  } else {
    bg = toLum(mix(lightest, byLum[2], 0.25), 0.7, '#ffffff');
    surface = mix(bg, '#ffffff', 0.7);
    text = push(toLum(darkest, 0.03, '#000000'), surface, 9, '#000000');
    accent = push(vivid.find((c) => contrast(c, surface) >= 3) || vivid[0], surface, 3.2, '#000000');
    accent2 = push(vivid.find((c) => c !== accent) || byLum[1], surface, 2.5, '#000000');
    line = mix(darkest, accent, 0.4);
  }
  const onAccent = readableOn(accent);
  const vars = {
    '--bg': bg,
    '--surface-solid': surface,
    '--surface': `color-mix(in oklch, ${surface} ${light ? 82 : 74}%, transparent)`,
    '--surface-strong': `color-mix(in oklch, ${surface} 94%, transparent)`,
    '--field': light ? `color-mix(in oklch, ${mix(surface, darkest, 0.06)} 85%, transparent)` : `color-mix(in oklch, ${mix(bg, '#000000', 0.3)} 72%, transparent)`,
    '--text': text,
    '--text-2': `color-mix(in oklch, ${text} 80%, ${surface})`,
    '--text-3': `color-mix(in oklch, ${text} 70%, ${surface})`,
    '--accent': accent,
    '--on-accent': onAccent,
    '--accent-text': light ? push(accent, surface, 4.5, '#000000') : push(mix(accent, '#ffffff', 0.18), surface, 4.5, '#ffffff'),
    '--accent-soft': `color-mix(in oklch, ${accent} ${light ? 14 : 16}%, transparent)`,
    '--accent-2': accent2,
    '--border': `color-mix(in oklch, ${line} ${light ? 22 : 16}%, transparent)`,
    '--border-strong': `color-mix(in oklch, ${line} ${light ? 40 : 34}%, transparent)`,
    '--tint-1': `color-mix(in oklch, ${light ? text : line} 5%, transparent)`,
    '--tint-2': `color-mix(in oklch, ${light ? text : line} 9%, transparent)`,
    '--tint-3': `color-mix(in oklch, ${light ? text : line} 15%, transparent)`,
    '--active-glow': `0 6px 24px color-mix(in oklch, ${accent} 28%, transparent)`,
    '--ring': `0 0 0 2px ${bg}, 0 0 0 4px ${accent}`,
    '--shadow-card': light ? `0 8px 24px color-mix(in oklch, ${darkest} 16%, transparent)` : `0 10px 30px color-mix(in oklch, ${bg} 60%, black)`,
    '--shadow-pop': light ? `0 16px 40px color-mix(in oklch, ${darkest} 24%, transparent)` : `0 18px 48px color-mix(in oklch, ${bg} 70%, black)`,
  };
  return { scheme: light ? 'light' : 'dark', vars, look: { bg, surface, text, accent, border: line }, swatch: `linear-gradient(135deg, ${cs.join(', ')})`, colors: cs };
}

/** Temas de paleta: { id: { label, desc, bg, base, palette: true, colors, scheme } } */
export const PALETTE_THEMES = Object.fromEntries(RAW.map(([id, label, colors, base]) => {
  const tk = paletteTokens(colors);
  return [id, { label, desc: tk.scheme === 'light' ? 'Paleta clara' : 'Paleta escura', bg: tk.vars['--bg'], base, palette: true, colors: tk.colors, scheme: tk.scheme }];
}));

const cache = new Map();
export function paletteOf(id) {
  if (!PALETTE_THEMES[id]) return null;
  if (!cache.has(id)) cache.set(id, paletteTokens(PALETTE_THEMES[id].colors));
  return cache.get(id);
}

/** Papel de parede que vem com a extensão para o tema (caminho relativo à raiz). */
export const themeWallPath = (id) => `src/assets/walls/${id}.webp`;

export { RAW as PALETTE_LIST, rgbToHex };
