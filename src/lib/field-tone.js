// NeuroTab — tom dos campos de texto sobre papel de parede (0.9.4.1). Puro, para testar sem navegador.
const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

/**
 * Tom dos campos de texto de uma caixa translúcida (0.9.4.1): mistura o fundo da própria caixa (cor e
 * transparência) com o papel de parede atrás dela. Devolve null quando a caixa é opaca (nada a fazer).
 * bg: [r, g, b, a] do fundo da caixa (0–255, a 0–1); wallLum: luminância do papel de parede (já com o "escurecer").
 */
export function fieldTone(bg, wallLum, { opaque = 0.9 } = {}) {
  if (!bg || wallLum == null) return null;
  const a = Math.max(0, Math.min(1, bg[3]));
  if (a >= opaque) return null;
  const own = 0.2126 * lin(bg[0]) + 0.7152 * lin(bg[1]) + 0.0722 * lin(bg[2]);
  const eff = a * own + (1 - a) * wallLum;
  return { tone: eff > 0.36 ? 'light' : 'dark', seeThrough: a < 0.55, eff };
}

