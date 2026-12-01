// Lua e Sol calculados aqui, sem serviço nenhum (0.9.3.9). Precisão de minutos: bom para o dia a dia.

const SYNODIC = 29.530588853; // dias entre duas luas novas
const NEW_MOON_REF = Date.UTC(2000, 0, 6, 18, 14); // lua nova de referência
const DAY = 86400000;

export const MOON_PHASES = [
  ['new', '🌑', 'Lua nova'],
  ['waxing-crescent', '🌒', 'Lua crescente'],
  ['first-quarter', '🌓', 'Quarto crescente'],
  ['waxing-gibbous', '🌔', 'Crescente gibosa'],
  ['full', '🌕', 'Lua cheia'],
  ['waning-gibbous', '🌖', 'Minguante gibosa'],
  ['last-quarter', '🌗', 'Quarto minguante'],
  ['waning-crescent', '🌘', 'Lua minguante'],
];

/** Fase da Lua num instante: idade (dias), fração do ciclo (0–1), % iluminada, nome e emoji. */
export function moonPhase(date = new Date()) {
  const days = (date.getTime() - NEW_MOON_REF) / DAY;
  const frac = ((days / SYNODIC) % 1 + 1) % 1;
  const age = frac * SYNODIC;
  const illum = (1 - Math.cos(2 * Math.PI * frac)) / 2;
  // as quatro fases principais valem ~1 dia em volta do instante exato
  const near = (target) => Math.abs(((frac - target + 1.5) % 1) - 0.5) * SYNODIC < 1;
  let idx;
  if (near(0)) idx = 0;
  else if (near(0.25)) idx = 2;
  else if (near(0.5)) idx = 4;
  else if (near(0.75)) idx = 6;
  else idx = frac < 0.25 ? 1 : frac < 0.5 ? 3 : frac < 0.75 ? 5 : 7;
  const [id, emoji, name] = MOON_PHASES[idx];
  return { frac, age, illum, id, emoji, name, waxing: frac < 0.5 };
}

// Instante verdadeiro de uma fase (Meeus, "Astronomical Algorithms", cap. 49), com os termos principais:
// erro de poucos minutos, contra até ~14 h da média simples. k inteiro = lua nova; +.25, +.5, +.75 as outras.
const RAD = Math.PI / 180;
function phaseJDE(k) {
  const T = k / 1236.85;
  let jde = 2451550.09766 + 29.530588861 * k + 0.00015437 * T * T - 0.00000015 * T ** 3 + 0.00000000073 * T ** 4;
  const E = 1 - 0.002516 * T - 0.0000074 * T * T;
  const M = (2.5534 + 29.1053567 * k - 0.0000014 * T * T) * RAD;
  const Mp = (201.5643 + 385.81693528 * k + 0.0107582 * T * T + 0.00001238 * T ** 3) * RAD;
  const F = (160.7108 + 390.67050284 * k - 0.0016118 * T * T - 0.00000227 * T ** 3) * RAD;
  const O = (124.7746 - 1.56375588 * k + 0.0020672 * T * T) * RAD;
  const q = Math.round((k - Math.floor(k)) * 4) % 4; // 0 nova, 1 crescente, 2 cheia, 3 minguante
  const sin = Math.sin;
  if (q === 0 || q === 2) {
    const full = q === 2;
    jde += (full ? -0.40614 : -0.40720) * sin(Mp) + (full ? 0.17302 : 0.17241) * E * sin(M) + (full ? 0.01614 : 0.01608) * sin(2 * Mp)
      + (full ? 0.01043 : 0.01039) * sin(2 * F) + (full ? 0.00734 : 0.00739) * E * sin(Mp - M) - (full ? 0.00515 : 0.00514) * E * sin(Mp + M)
      + (full ? 0.00209 : 0.00208) * E * E * sin(2 * M) - 0.00111 * sin(Mp - 2 * F) - 0.00057 * sin(Mp + 2 * F)
      + 0.00056 * E * sin(2 * Mp + M) - 0.00042 * sin(3 * Mp) + 0.00042 * E * sin(M + 2 * F) + 0.00038 * E * sin(M - 2 * F)
      - 0.00024 * E * sin(2 * Mp - M) - 0.00017 * sin(O);
  } else {
    jde += -0.62801 * sin(Mp) + 0.17172 * E * sin(M) - 0.01183 * E * sin(Mp + M) + 0.00862 * sin(2 * Mp) + 0.00804 * sin(2 * F)
      + 0.00454 * E * sin(Mp - M) + 0.00204 * E * E * sin(2 * M) - 0.00180 * sin(Mp - 2 * F) - 0.00070 * sin(Mp + 2 * F)
      - 0.00040 * sin(3 * Mp) - 0.00034 * E * sin(2 * Mp - M) + 0.00032 * E * sin(M + 2 * F) + 0.00032 * E * sin(M - 2 * F) - 0.00017 * sin(O);
    const W = 0.00306 - 0.00038 * E * Math.cos(M) + 0.00026 * Math.cos(Mp) - 0.00002 * Math.cos(Mp - M) + 0.00002 * Math.cos(Mp + M) + 0.00002 * Math.cos(2 * F);
    jde += q === 1 ? W : -W;
  }
  return jde;
}
const jdeToDate = (jde) => new Date((jde - 2440587.5) * DAY - 69e3); // TT → UTC (ΔT ≈ 69 s)

/** Próximo instante em que o ciclo chega a `target` (0 = nova, .25 = quarto crescente, .5 = cheia, .75 = minguante). */
export function nextPhase(target, from = new Date()) {
  const yearFrac = (from.getTime() - Date.UTC(2000, 0, 1)) / (365.25 * DAY);
  let k = Math.floor(yearFrac * 12.3685) - 1 + target;
  for (let i = 0; i < 4; i++, k += 1) {
    const d = jdeToDate(phaseJDE(k));
    if (d > from) return d;
  }
  return jdeToDate(phaseJDE(k));
}

/** Próximas quatro fases principais em ordem. */
export function upcomingPhases(from = new Date()) {
  return [[0, 0], [0.25, 2], [0.5, 4], [0.75, 6]]
    .map(([t, i]) => ({ date: nextPhase(t, from), id: MOON_PHASES[i][0], emoji: MOON_PHASES[i][1], name: MOON_PHASES[i][2] }))
    .sort((a, b) => a.date - b.date);
}

/**
 * Desenho da Lua em SVG (lado iluminado conforme a fase; no hemisfério sul a imagem é espelhada,
 * como se vê do Brasil). `south` = latitude negativa.
 */
export function moonSVG(frac, { size = 64, south = false, light = '#f4f1e6', dark = '#3a3d4a' } = {}) {
  const r = size / 2 - 1;
  const c = size / 2;
  const k = Math.cos(2 * Math.PI * frac); // 1 = nova, -1 = cheia
  const waxing = frac < 0.5;
  let rightLit = waxing; // hemisfério norte: crescente iluminada à direita
  if (south) rightLit = !rightLit;
  const sweepOuter = rightLit ? 1 : 0;
  const rx = Math.abs(k) * r;
  const sweepInner = (k > 0) === rightLit ? 0 : 1;
  const d = `M${c} ${c - r} A${r} ${r} 0 0 ${sweepOuter} ${c} ${c + r} A${rx.toFixed(2)} ${r} 0 0 ${sweepInner} ${c} ${c - r}Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" role="img"><circle cx="${c}" cy="${c}" r="${r}" fill="${dark}"/><path d="${d}" fill="${light}"/></svg>`;
}

/** "10:42" (duração em segundos → horas e minutos). */
export function hm(seconds) {
  const m = Math.round(seconds / 60);
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}

/** Horas douradas aproximadas: a primeira hora depois do nascer e a última antes do pôr. */
export function goldenHours(sunriseISO, sunsetISO) {
  const rise = new Date(sunriseISO);
  const set = new Date(sunsetISO);
  if (Number.isNaN(+rise) || Number.isNaN(+set)) return null;
  return { morningEnd: new Date(+rise + 3600e3), eveningStart: new Date(+set - 3600e3) };
}

/** Direção do vento em pontos cardeais (de onde ele vem). */
export function windDir(deg) {
  if (!Number.isFinite(deg)) return '';
  return ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round((((deg % 360) + 360) % 360) / 45) % 8];
}

/** Faixas do índice UV (OMS). */
export function uvLevel(uv) {
  if (!Number.isFinite(uv)) return null;
  if (uv < 3) return ['baixo', 'ok'];
  if (uv < 6) return ['moderado', 'warn'];
  if (uv < 8) return ['alto', 'warn'];
  if (uv < 11) return ['muito alto', 'bad'];
  return ['extremo', 'bad'];
}

/** Faixas do índice europeu de qualidade do ar (EAQI). */
export function aqiLevel(eaqi) {
  if (!Number.isFinite(eaqi)) return null;
  if (eaqi <= 20) return ['boa', 'ok'];
  if (eaqi <= 40) return ['razoável', 'ok'];
  if (eaqi <= 60) return ['moderada', 'warn'];
  if (eaqi <= 80) return ['ruim', 'bad'];
  if (eaqi <= 100) return ['muito ruim', 'bad'];
  return ['péssima', 'bad'];
}
