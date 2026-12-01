// Gráficos da Calculadora: funções y = f(x), paramétricas (x(t), y(t)), polares r(θ) e dados colados.
// Amostra, analisa (raízes, máximos/mínimos, intersecções) e desenha em SVG puro, que também vira PNG e CSV.
import { toMathExpr, parseLoose, fmtSci } from './calc-engine.js';

export const COLORS = ['#4f8cff', '#e5534b', '#2da44e', '#d29922', '#a371f7', '#1f9eb5', '#db61a2', '#8b949e'];

/** Separa "a, b" no nível de fora (ignora vírgulas dentro de parênteses). */
function splitTop(s, sep = ',') {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const c of s) {
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (c === sep && depth === 0) { parts.push(cur); cur = ''; } else cur += c;
  }
  parts.push(cur);
  return parts.map((x) => x.trim());
}

/** Reconhece o tipo de uma linha de gráfico. Devolve null para linha vazia. */
export function parseSeries(line) {
  const s = String(line || '').trim();
  if (!s) return null;
  let m = s.match(/^r\s*(?:\(\s*[tθ]\s*\))?\s*=\s*(.+)$/i);
  if (m) return { type: 'polar', r: m[1], label: s };
  m = s.match(/^x\s*(?:\(\s*t\s*\))?\s*=\s*(.+?)\s*[;|]\s*y\s*(?:\(\s*t\s*\))?\s*=\s*(.+)$/i);
  if (m) return { type: 'param', x: m[1], y: m[2], label: s };
  m = s.match(/^\((.+)\)$/);
  if (m) {
    const p = splitTop(m[1]);
    if (p.length === 2 && /\bt\b/.test(m[1])) return { type: 'param', x: p[0], y: p[1], label: s };
  }
  m = s.match(/^(?:y|f\s*\(\s*x\s*\)|[a-z]\s*\(\s*x\s*\))\s*=\s*(.+)$/i);
  return { type: 'fx', expr: m ? m[1] : s, label: s };
}

/** Pontos colados: "x y", "x;y", "x<tab>y" por linha; uma coluna só vira (posição, valor). */
export function parseData(text) {
  const pts = [];
  String(text || '').split(/\r?\n/).forEach((line, k) => {
    const cells = line.trim().split(/[;\t]+|\s+|,\s+/).filter(Boolean).map(parseLoose);
    if (!cells.length || cells.some((x) => !Number.isFinite(x))) return;
    pts.push(cells.length === 1 ? { x: k + 1, y: cells[0] } : { x: cells[0], y: cells[1] });
  });
  return pts;
}

/** Ajuste linear (mínimos quadrados) dos dados: y = a·x + b, com R². */
export function linearFit(pts) {
  const n = pts.length;
  if (n < 2) return null;
  const sx = pts.reduce((a, p) => a + p.x, 0);
  const sy = pts.reduce((a, p) => a + p.y, 0);
  const sxx = pts.reduce((a, p) => a + p.x * p.x, 0);
  const sxy = pts.reduce((a, p) => a + p.x * p.y, 0);
  const d = n * sxx - sx * sx;
  if (!d) return null;
  const a = (n * sxy - sx * sy) / d;
  const b = (sy - a * sx) / n;
  const my = sy / n;
  const ssT = pts.reduce((s, p) => s + (p.y - my) ** 2, 0);
  const ssR = pts.reduce((s, p) => s + (p.y - (a * p.x + b)) ** 2, 0);
  return { a, b, r2: ssT ? 1 - ssR / ssT : 1 };
}

/** Prepara uma série para amostrar (compila as expressões uma vez). */
export function prepare(engine, s) {
  if (!s) return null;
  if (s.type === 'data') return s;
  const c = (e, v) => engine.compile(e, v);
  if (s.type === 'fx') return { ...s, f: c(s.expr, ['x']) };
  if (s.type === 'polar') return { ...s, f: c(s.r, ['t']) };
  if (s.type === 'param') return { ...s, fx: c(s.x, ['t']), fy: c(s.y, ['t']) };
  return null;
}

/** Linhas (lista de trechos contínuos de [x, y]) de uma série preparada dentro da janela. */
export function sample(p, view, n = 800) {
  const { x0, x1, y0, y1, t0 = 0, t1 = 2 * Math.PI } = view;
  const span = (y1 - y0) || 1;
  const segs = [];
  let cur = [];
  const push = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y)) { if (cur.length) segs.push(cur); cur = []; return; }
    const last = cur[cur.length - 1];
    if (last && p.type === 'fx' && Math.abs(y - last[1]) > span * 3 && (Math.sign(y) !== Math.sign(last[1]) || Math.abs(y) > span * 10)) { segs.push(cur); cur = []; }
    cur.push([x, y]);
  };
  if (p.type === 'data') return [p.points.map((q) => [q.x, q.y])];
  if (p.type === 'fx') for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n; push(x, p.f(x)); }
  else {
    const m = Math.max(n, 720);
    for (let k = 0; k <= m; k++) {
      const t = t0 + (t1 - t0) * k / m;
      if (p.type === 'polar') { const r = p.f(t); push(r * Math.cos(t), r * Math.sin(t)); } else push(p.fx(t), p.fy(t));
    }
  }
  if (cur.length) segs.push(cur);
  return segs.filter((sg) => sg.length);
}

function refine(f, a, b) {
  let fa = f(a);
  for (let k = 0; k < 80; k++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (!Number.isFinite(fm)) return null;
    if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}

/** Raízes, máximos/mínimos locais e intersecções entre as funções y = f(x) visíveis. */
export function analyze(prepared, view, n = 1200) {
  const fx = prepared.map((p, i) => ({ p, i })).filter((o) => o.p?.type === 'fx');
  const { x0, x1 } = view;
  const step = (x1 - x0) / n;
  const roots = [];
  const extrema = [];
  const inters = [];
  const near = (list, x) => list.some((q) => Math.abs(q.x - x) < step * 1.5);
  const scanZeros = (g, onRoot) => {
    let xa = x0;
    let ga = g(xa);
    for (let k = 1; k <= n; k++) {
      const xb = x0 + step * k;
      const gb = g(xb);
      if (Number.isFinite(ga) && Number.isFinite(gb)) {
        if (ga === 0) onRoot(xa);
        else if (Math.sign(ga) !== Math.sign(gb) && Math.abs(ga - gb) < 1e6) {
          const r = refine(g, xa, xb);
          if (r !== null && Math.abs(g(r)) < 1e-6 * (1 + Math.abs(ga) + Math.abs(gb))) onRoot(r);
        }
      }
      xa = xb; ga = gb;
    }
  };
  for (const { p, i } of fx) {
    scanZeros(p.f, (x) => { if (!near(roots.filter((q) => q.i === i), x)) roots.push({ x, y: 0, i }); });
    // extremos: troca de sinal da derivada numérica
    const h = step / 4;
    const d = (x) => (p.f(x + h) - p.f(x - h)) / (2 * h);
    scanZeros(d, (x) => {
      const y = p.f(x);
      if (!Number.isFinite(y)) return;
      const kind = p.f(x - step) > y && p.f(x + step) > y ? 'min' : p.f(x - step) < y && p.f(x + step) < y ? 'max' : null;
      if (kind && !near(extrema.filter((q) => q.i === i), x)) extrema.push({ x, y, kind, i });
    });
  }
  for (let a = 0; a < fx.length; a++) {
    for (let b = a + 1; b < fx.length; b++) {
      const f = fx[a].p.f;
      const g = fx[b].p.f;
      scanZeros((x) => f(x) - g(x), (x) => { const y = f(x); if (Number.isFinite(y) && !near(inters, x)) inters.push({ x, y, i: fx[a].i, j: fx[b].i }); });
    }
  }
  // zeros numéricos (ex.: 7×10⁻¹⁵) viram 0
  const tiny = (x1 - x0) * 1e-9;
  const snap = (q) => ({ ...q, x: Math.abs(q.x) < tiny ? 0 : q.x, y: Math.abs(q.y) < tiny ? 0 : q.y });
  const cap = (l) => l.slice(0, 40).map(snap);
  return { roots: cap(roots), extrema: cap(extrema), inters: cap(inters) };
}

/** Janela inicial: x de -10 a 10 e y ajustado ao que aparece (ignora picos), ou os limites dos dados. */
export function autoView(prepared, base = { x0: -10, x1: 10, t0: 0, t1: 2 * Math.PI }) {
  const ys = [];
  const xs = [];
  for (const p of prepared.filter(Boolean)) {
    if (p.type === 'data') p.points.forEach((q) => { xs.push(q.x); ys.push(q.y); });
    else for (const sg of sample(p, { ...base, y0: -1e9, y1: 1e9 }, 300)) for (const [x, y] of sg) { if (p.type !== 'fx') xs.push(x); ys.push(y); }
  }
  const v = { ...base };
  if (xs.length) {
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    const pad = (hi - lo || 2) * 0.08;
    v.x0 = Math.min(v.x0, lo - pad);
    v.x1 = Math.max(v.x1, hi + pad);
    if (prepared.every((p) => !p || p.type === 'data')) { v.x0 = lo - pad; v.x1 = hi + pad; }
  }
  const fin = ys.filter(Number.isFinite).sort((a, b) => a - b);
  if (fin.length) {
    const lo = fin[Math.floor(fin.length * 0.02)];
    const hi = fin[Math.ceil(fin.length * 0.98) - 1];
    const pad = (hi - lo || 2) * 0.1;
    v.y0 = lo - pad;
    v.y1 = hi + pad;
  } else { v.y0 = -10; v.y1 = 10; }
  if (v.y1 - v.y0 < 1e-9) { v.y0 -= 1; v.y1 += 1; }
  return v;
}

/** Passo "bonito" (1, 2 ou 5 × 10^k) para ~8 divisões. */
export function niceStep(range, target = 8) {
  const raw = range / target;
  const p = 10 ** Math.floor(Math.log10(raw));
  const m = raw / p;
  return (m < 1.5 ? 1 : m < 3.5 ? 2 : m < 7.5 ? 5 : 10) * p;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const lab = (n) => fmtSci(Math.abs(n) < 1e-12 ? 0 : n, 6);

/**
 * SVG completo do gráfico. `series` = [{ prepared, color, label }]; `marks` = resultado de analyze (opcional).
 * `theme` = { bg, grid, axis, text } (cores); o padrão é claro, bom para exportar.
 */
export function toSVG(series, view, { w = 800, h = 500, marks = null, theme = {} } = {}) {
  const T = { bg: '#ffffff', grid: '#e6e8eb', axis: '#57606a', text: '#57606a', ...theme };
  const { x0, x1, y0, y1 } = view;
  const X = (x) => ((x - x0) / (x1 - x0)) * w;
  const Y = (y) => h - ((y - y0) / (y1 - y0)) * h;
  const out = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="system-ui, sans-serif" font-size="11">`, `<rect width="${w}" height="${h}" fill="${T.bg}"/>`];
  const sx = niceStep(x1 - x0);
  const sy = niceStep(y1 - y0, 6);
  const ax = Math.min(Math.max(Y(0), 0), h);
  const ay = Math.min(Math.max(X(0), 0), w);
  for (let gx = Math.ceil(x0 / sx) * sx; gx <= x1; gx += sx) {
    const px = X(gx).toFixed(1);
    out.push(`<line x1="${px}" y1="0" x2="${px}" y2="${h}" stroke="${T.grid}"/>`);
    if (Math.abs(gx) > sx / 2) out.push(`<text x="${(+px + 3).toFixed(1)}" y="${Math.min(Math.max(ax + 13, 12), h - 3).toFixed(1)}" fill="${T.text}">${esc(lab(gx))}</text>`);
  }
  for (let gy = Math.ceil(y0 / sy) * sy; gy <= y1; gy += sy) {
    const py = Y(gy).toFixed(1);
    out.push(`<line x1="0" y1="${py}" x2="${w}" y2="${py}" stroke="${T.grid}"/>`);
    if (Math.abs(gy) > sy / 2) out.push(`<text x="${Math.min(Math.max(ay + 4, 3), w - 40).toFixed(1)}" y="${(+py - 3).toFixed(1)}" fill="${T.text}">${esc(lab(gy))}</text>`);
  }
  out.push(`<line x1="0" y1="${ax.toFixed(1)}" x2="${w}" y2="${ax.toFixed(1)}" stroke="${T.axis}" stroke-width="1.2"/>`, `<line x1="${ay.toFixed(1)}" y1="0" x2="${ay.toFixed(1)}" y2="${h}" stroke="${T.axis}" stroke-width="1.2"/>`);
  series.forEach(({ prepared, color }, i) => {
    if (!prepared) return;
    if (prepared.type === 'data') {
      prepared.points.forEach((q) => out.push(`<circle cx="${X(q.x).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="3.5" fill="${color}" data-s="${i}"><title>${esc(`(${lab(q.x)}; ${lab(q.y)})`)}</title></circle>`));
      if (prepared.fit) out.push(`<line x1="0" y1="${Y(prepared.fit.a * x0 + prepared.fit.b).toFixed(1)}" x2="${w}" y2="${Y(prepared.fit.a * x1 + prepared.fit.b).toFixed(1)}" stroke="${color}" stroke-dasharray="6 4" stroke-width="1.5"/>`);
      return;
    }
    for (const sg of sample(prepared, view, Math.max(400, w))) {
      const d = sg.map(([x, y], k) => `${k ? 'L' : 'M'}${X(x).toFixed(1)} ${Y(Math.max(Math.min(y, y1 + (y1 - y0) * 5), y0 - (y1 - y0) * 5)).toFixed(1)}`).join('');
      out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="2" stroke-linejoin="round" data-s="${i}"/>`);
    }
  });
  if (marks) {
    const dot = (q, fill, title) => out.push(`<circle class="mk" cx="${X(q.x).toFixed(1)}" cy="${Y(q.y).toFixed(1)}" r="4.5" fill="${fill}" stroke="#fff" stroke-width="1.5"><title>${esc(title)}</title></circle>`);
    marks.roots.forEach((q) => dot(q, series[q.i]?.color || '#000', `Raiz: x = ${lab(q.x)}`));
    marks.extrema.forEach((q) => dot(q, series[q.i]?.color || '#000', `${q.kind === 'max' ? 'Máximo' : 'Mínimo'}: (${lab(q.x)}; ${lab(q.y)})`));
    marks.inters.forEach((q) => dot(q, '#111', `Intersecção: (${lab(q.x)}; ${lab(q.y)})`));
  }
  out.push('</svg>');
  return out.join('');
}

/** Pontos amostrados em CSV (separador ";" e vírgula decimal, como o Excel em português abre). */
export function toCSV(series, view, n = 200) {
  const rows = ['serie;x;y'];
  const num = (v) => String(Number(v.toPrecision(12))).replace('.', ',');
  series.forEach(({ prepared, label }) => {
    if (!prepared) return;
    const name = `"${String(label).replace(/"/g, '""')}"`;
    for (const sg of sample(prepared, view, n)) for (const [x, y] of sg) rows.push(`${name};${num(x)};${num(y)}`);
  });
  return rows.join('\n') + '\n';
}

/** Expressão que o math.js entende (para mostrar erros cedo). */
export const normalize = toMathExpr;
