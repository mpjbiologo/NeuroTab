// NeuroTab — qualidade do fundo animado (0.9.8.1). Puro, para os testes.
//
// Antes, o desenho era feito em metade dos pixels da página e ampliado (ficava borrado em telas de alta densidade).
// Agora a conta usa os pixels REAIS do monitor (página × devicePixelRatio): uma tela 4K com escala de 150% deixa
// de parecer 1080p. Os desenhos 2D continuam pensados num tamanho "lógico" (metade da página) e são ampliados
// por transformação, então o traço fica fino e nítido em vez de esticado, e o visual não muda com a resolução.

/** Altura de desenho de cada opção (pixels reais). */
export const QUALITY = { low: 540, sd: 720, hd: 1080, qhd: 1440, uhd: 2160 };
export const QUALITY_IDS = ['auto', 'low', 'sd', 'hd', 'qhd', 'uhd', 'native'];
export const QUALITY_LABEL = {
  auto: 'Automática', low: 'Econômica (540p)', sd: 'Normal (720p)', hd: 'HD (1080p)', qhd: 'QHD (1440p)', uhd: '4K UHD (2160p)', native: 'Nativa (a do monitor)',
};
/** Automática: começa aqui e desce sozinha se o computador sofrer. */
export const AUTO_START = 1080;
export const AUTO_FLOOR = 0.25;
/** Sem placa de vídeo, os estilos de ponto (fractais e fórmulas) ficam no máximo em HD. */
export const CPU_PIXEL_MAX = 1080;

/**
 * Tamanho do desenho. Devolve { W, H } (canvas, pixels reais), { LW, LH } (coordenadas lógicas dos desenhos 2D),
 * k e ky (escala lógico → real, na largura e na altura), ratio (fração dos pixels reais) e capped (a opção pedia mais do que o monitor tem).
 * autoRatio: o valor atual do freio automático (só na Automática).
 */
export function renderPlan({ cssW, cssH, dpr = 1, quality = 'auto', autoRatio = null, cpuPixel = false }) {
  const cw = Math.max(1, Number(cssW) || 1); const ch = Math.max(1, Number(cssH) || 1);
  const d = Math.min(4, Math.max(0.5, Number(dpr) || 1));
  const physW = cw * d; const physH = ch * d;
  let ratio; let capped = false;
  if (quality === 'native') ratio = 1;
  else if (QUALITY[quality]) {
    ratio = Math.min(1, QUALITY[quality] / physH);
    capped = QUALITY[quality] > physH + 1;
  } else ratio = autoRatio ?? Math.min(1, AUTO_START / physH);
  if (cpuPixel) ratio = Math.min(ratio, CPU_PIXEL_MAX / physH);
  const W = Math.max(64, Math.round(physW * ratio));
  const H = Math.max(36, Math.round(physH * ratio));
  const LW = Math.max(64, Math.round(cw * 0.5));
  const LH = Math.max(36, Math.round(ch * 0.5));
  return { W, H, LW, LH, k: W / LW, ky: H / LH, ratio, capped, physW: Math.round(physW), physH: Math.round(physH) };
}

/** Rótulo curto do que está sendo desenhado agora (ex.: "2560×1440"). */
export const planLabel = (p) => `${p.W}×${p.H}`;
