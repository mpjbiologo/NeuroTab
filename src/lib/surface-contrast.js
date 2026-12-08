// NeuroTab — contraste automático das superfícies translúcidas sobre o papel de parede (0.9.7.12).
// Puro (sem DOM), para testar sem navegador. Usado pela dock de atalhos (normal e Modo Clean).
//
// A cor que realmente aparece atrás dos ícones é o vidro da superfície (cor + transparência) misturado com o
// papel de parede. Como a imagem varia (nuvem, céu, prédio), olhamos a parte mais clara e a mais escura atrás
// da barra e escolhemos UMA cor de ícone para a barra toda, pelo pior caso. Se nem tinta clara nem escura
// chegam ao mínimo, o vidro fica mais opaco só até chegar.

const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };

/** Luminância relativa (WCAG) de [r, g, b] 0–255. */
export const relLum = (rgb) => 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2]);

/** Razão de contraste WCAG entre duas luminâncias. */
export const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/** Tintas usadas: escura (sobre fundo claro) e clara (sobre fundo escuro), as mesmas de readableOn. */
export const INK = { light: relLum([0x14, 0x16, 0x1c]), dark: relLum([0xf4, 0xf5, 0xf8]) };

/** Mínimos: ícones 3:1 (WCAG 1.4.11), texto 4,5:1; com "mais contraste" no sistema, 4,5 e 7. */
export function targetFor({ labels = false, more = false } = {}) {
  if (more) return labels ? 7 : 4.5;
  return labels ? 4.5 : 3;
}

/**
 * Escolhe a tinta e a opacidade do vidro.
 * base: [r, g, b] da cor do vidro; alpha: opacidade escolhida pela pessoa (0–1);
 * wall: { lo, hi } luminância mais escura e mais clara atrás da barra (já com o "escurecer o fundo");
 * ink: 'light' | 'dark' fixa a tinta (cor própria escolhida pela pessoa) — só a opacidade muda.
 * Devolve { tone, alpha, contrast, boosted, ok }. tone 'light' = fundo claro → tinta escura (como .wall-light).
 */
export function surfaceTone(base, alpha, wall, { target = 3, ink = null, max = 0.96, canBoost = true } = {}) {
  const own = relLum(base);
  const a0 = Math.max(0, Math.min(1, Number(alpha) || 0));
  const lo = Math.max(0, Math.min(1, wall.lo));
  const hi = Math.max(lo, Math.min(1, wall.hi));
  // pior contraste da tinta "tone" sobre o vidro com opacidade a
  const worst = (tone, a) => {
    const effLo = a * own + (1 - a) * lo;
    const effHi = a * own + (1 - a) * hi;
    return tone === 'light' ? ratio(INK.light, effLo) : ratio(INK.dark, effHi);
  };
  const tones = ink ? [ink] : ['light', 'dark'];
  const plan = (tone) => {
    if (worst(tone, a0) >= target || !canBoost) return { tone, alpha: a0, contrast: worst(tone, a0) };
    for (let a = Math.ceil(a0 * 20) / 20; a <= max + 1e-9; a += 0.05) {
      const c = worst(tone, a);
      if (c >= target) return { tone, alpha: Math.round(a * 100) / 100, contrast: c };
    }
    return { tone, alpha: max, contrast: worst(tone, max) };
  };
  const plans = tones.map(plan);
  plans.sort((x, y) => {
    const okX = x.contrast >= target; const okY = y.contrast >= target;
    if (okX !== okY) return okX ? -1 : 1;
    if (okX && x.alpha !== y.alpha) return x.alpha - y.alpha; // o que precisa de menos reforço
    return y.contrast - x.contrast;
  });
  const best = plans[0];
  return { ...best, boosted: best.alpha > a0 + 1e-9, ok: best.contrast >= target };
}

/**
 * O contador (pastilha com a cor de destaque) some quando o destaque se parece com o fundo.
 * Devolve true se a pastilha quase não se distingue do vidro (o número dentro dela já tem contraste próprio);
 * aí ela vira sólida, na cor da tinta.
 */
export function badgeNeedsSolid(accent, effLum, min = 1.4) {
  return ratio(relLum(accent), effLum) < min;
}

/** Luminância efetiva média do vidro sobre o papel de parede. */
export function effLum(base, alpha, wallMid) {
  const a = Math.max(0, Math.min(1, alpha));
  return a * relLum(base) + (1 - a) * wallMid;
}
