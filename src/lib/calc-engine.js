// Motor das abas Científica, Gráficos e Livre da Calculadora, em cima do math.js (no pacote, sem rede).
// Aceita o jeito brasileiro de escrever: vírgula decimal fora de parênteses ("3,5*2"), ×, ÷, −, π, √, ²,
// sen/tg/raiz, log = base 10 e ln = natural. Números complexos (i), matrizes ([1,2;3,4]), unidades,
// estatística (mean, median, std…), bases (hex, bin, oct, 0xff) e as funções financeiras de calc-fin.js.
import mathjs from '../vendor/mathjs/math.mjs';
import { FIN_FUNCS } from './calc-fin.js';

const DEG = Math.PI / 180;

/** Converte a escrita da pessoa para a sintaxe do math.js. */
export function toMathExpr(src) {
  let s = String(src ?? '')
    .replace(/[×·]/g, '*').replace(/÷/g, '/').replace(/[−–]/g, '-')
    .replace(/π/g, 'pi').replace(/θ/g, 't')
    .replace(/²/g, '^2').replace(/³/g, '^3')
    .replace(/√\s*\(/g, 'sqrt(').replace(/√\s*([\d.,]+|[a-z]\w*)/gi, 'sqrt($1)')
    .replace(/\bsen\s*\(/gi, 'sin(').replace(/\bsenh\s*\(/gi, 'sinh(').replace(/\btg\s*\(/gi, 'tan(').replace(/\btgh\s*\(/gi, 'tanh(')
    .replace(/\barc(sen|sin)\s*\(/gi, 'asin(').replace(/\barccos\s*\(/gi, 'acos(').replace(/\barc(tg|tan)\s*\(/gi, 'atan(')
    .replace(/\braiz\s*\(/gi, 'sqrt(').replace(/\bmedia\s*\(/gi, 'mean(').replace(/\bmediana\s*\(/gi, 'median(')
    .replace(/\bdesvio\s*\(/gi, 'std(').replace(/\bsoma\s*\(/gi, 'sum(');
  // log = base 10 e ln = natural (como nas calculadoras); log(x, b) continua sendo base b.
  s = s.replace(/\bln\s*\(/g, '\u0001(').replace(/\blog\s*\(([^(),]*(?:\([^()]*\)[^(),]*)*)\)/g, 'log10($1)').replace(/\u0001\(/g, 'log(');
  // vírgula decimal só fora de parênteses/colchetes e entre dígitos ("3,5"); dentro, vírgula separa argumentos
  let out = '';
  let depth = 0;
  for (let k = 0; k < s.length; k++) {
    const c = s[k];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth = Math.max(0, depth - 1);
    if (c === ',' && depth === 0 && /\d/.test(s[k - 1] || '') && /\d/.test(s[k + 1] || '')) { out += '.'; continue; }
    out += c;
  }
  return out;
}

/** Cria uma calculadora com estado próprio (ângulo, Ans, memória, variáveis). */
export function createEngine({ angle = 'deg' } = {}) {
  const math = mathjs.create({ number: 'number', precision: 64 });
  let mode = angle;
  const f = () => (mode === 'deg' ? DEG : mode === 'grad' ? Math.PI / 200 : 1);
  const wrapIn = (name) => {
    const fn = math[name];
    return math.typed(name, {
      number: (x) => fn(x * f()),
      Complex: (x) => fn(x),
      'Array | Matrix': (x) => math.map(x, (v) => math[name](v)),
    });
  };
  const wrapOut = (name) => {
    const fn = math[name];
    return math.typed(name, {
      number: (x) => { const y = fn(x); return typeof y === 'number' ? y / f() : y; },
      Complex: (x) => fn(x),
      'Array | Matrix': (x) => math.map(x, (v) => math[name](v)),
    });
  };
  const over = {};
  for (const n of ['sin', 'cos', 'tan', 'sec', 'csc', 'cot']) over[n] = wrapIn(n);
  for (const n of ['asin', 'acos', 'atan', 'asec', 'acsc', 'acot']) over[n] = wrapOut(n);
  over.atan2 = math.typed('atan2', { 'number, number': (y, x) => Math.atan2(y, x) / f() });
  math.import(over, { override: true });
  const plain = (fn) => (...a) => fn(...a.map((x) => (x && typeof x.toArray === 'function' ? x.toArray() : x)));
  const extra = {
    nPr: (n, k) => math.permutations(n, k), nCr: (n, k) => math.combinations(n, k),
    cbrt: (x) => math.cbrt(x), root: (x, n) => math.nthRoot(x, n),
    ...Object.fromEntries(Object.entries(FIN_FUNCS).map(([k, fn]) => [k, plain(fn)])),
  };
  math.import(extra, { override: true });
  const scope = new Map();
  let memory = 0;
  const api = {
    math,
    get angle() { return mode; },
    setAngle(a) { mode = a; },
    get memory() { return memory; },
    scope,
    /** Avalia uma expressão (ou várias, uma por linha/;). Guarda o último resultado em Ans. */
    evaluate(src) {
      const expr = toMathExpr(src).trim();
      if (!expr) throw new Error('Digite uma conta.');
      scope.set('Ans', scope.get('Ans') ?? 0);
      scope.set('ans', scope.get('Ans'));
      scope.set('M', memory);
      let v = math.evaluate(expr, scope);
      if (v && v.entries && v.type === 'ResultSet') v = v.entries[v.entries.length - 1];
      if (typeof v === 'function') return `Função ${(expr.match(/^\s*([a-zA-Z_]\w*)\s*\(/) || [])[1] || ''} definida: use, por exemplo, ${(expr.match(/^\s*([a-zA-Z_]\w*)/) || ['', 'f'])[1]}(2)`;
      if (v !== undefined) scope.set('Ans', v);
      return v;
    },
    memAdd(v, sign = 1) { if (typeof v === 'number') memory += sign * v; return memory; },
    memClear() { memory = 0; },
    /** Função de uma ou mais variáveis para gráficos: compile('x^2', ['x']) → (x) => número ou NaN. */
    compile(src, vars = ['x']) {
      const code = math.compile(toMathExpr(src));
      const sc = new Map(scope);
      return (...args) => {
        vars.forEach((n, k) => sc.set(n, args[k]));
        try {
          const y = code.evaluate(sc);
          if (typeof y === 'number') return y;
          if (y && typeof y.re === 'number') return Math.abs(y.im) < 1e-12 ? y.re : NaN;
          return Number(y);
        } catch { return NaN; }
      };
    },
  };
  return api;
}

const isComplex = (v) => v && typeof v.re === 'number' && typeof v.im === 'number';
const isMatrix = (v) => v && (Array.isArray(v) || typeof v.toArray === 'function') && !isComplex(v);

/** Número no formato brasileiro, com até `digits` algarismos significativos e notação científica nos extremos. */
export function fmtSci(n, digits = 12) {
  if (typeof n === 'bigint') n = Number(n);
  if (typeof n === 'boolean') return n ? 'verdadeiro' : 'falso';
  if (!Number.isFinite(n)) return Number.isNaN(n) ? 'indefinido' : n > 0 ? '∞' : '−∞';
  if (n === 0) return '0';
  const a = Math.abs(n);
  if (a >= 1e15 || a < 1e-9) {
    const [m, e] = n.toExponential(Math.min(digits, 15) - 1).split('e');
    return `${trimZeros(m).replace('.', ',')} × 10^${Number(e)}`;
  }
  const s = Number(n.toPrecision(digits)).toLocaleString('pt-BR', { maximumFractionDigits: 12, useGrouping: true });
  return s.replace(/^-/, '−');
}
const trimZeros = (m) => (m.includes('.') ? m.replace(/\.?0+$/, '') : m);

function fmtComplex(z, digits) {
  const re = Math.abs(z.re) < 1e-14 ? 0 : z.re;
  const im = Math.abs(z.im) < 1e-14 ? 0 : z.im;
  if (!im) return fmtSci(re, digits);
  const imS = `${Math.abs(im) === 1 ? '' : fmtSci(Math.abs(im), digits)}i`;
  if (!re) return `${im < 0 ? '−' : ''}${imS}`;
  return `${fmtSci(re, digits)} ${im < 0 ? '−' : '+'} ${imS}`;
}

/**
 * Formata qualquer resultado do motor.
 * → { kind: 'number'|'complex'|'matrix'|'unit'|'text', text, rows? (matriz como lista de linhas de texto), value? }
 */
export function formatValue(v, { digits = 12 } = {}) {
  if (v === undefined || v === null) return { kind: 'text', text: '' };
  if (typeof v === 'number' || typeof v === 'bigint' || typeof v === 'boolean') return { kind: 'number', text: fmtSci(v, digits), value: Number(v) };
  if (isComplex(v)) return { kind: 'complex', text: fmtComplex(v, digits), value: v };
  if (v && v.type === 'Fraction') return { kind: 'number', text: fmtSci(Number(v.valueOf()), digits), value: Number(v.valueOf()) };
  if (v && v.type === 'Unit') {
    const t = mathjs.format(v, { precision: digits }).replace(/(\d)\.(\d)/g, '$1,$2').replace(/e\+?(-?\d+)/, ' × 10^$1');
    return { kind: 'unit', text: t, value: v };
  }
  if (isMatrix(v)) {
    const arr = Array.isArray(v) ? v : v.toArray();
    const rows = (Array.isArray(arr[0]) ? arr : [arr]).map((row) => (Array.isArray(row) ? row : [row]).map((x) => formatValue(x, { digits: Math.min(digits, 8) }).text));
    const text = rows.length === 1 ? `[${rows[0].join('; ')}]` : `[${rows.map((r) => r.join('  ')).join(' | ')}]`;
    return { kind: 'matrix', text, rows, value: v };
  }
  if (typeof v === 'string') return { kind: 'text', text: v };
  return { kind: 'text', text: mathjs.format(v, { precision: digits }) };
}

/** Texto para colar em outra conta (ponto decimal, sem separador de milhar). */
export function plainValue(v) {
  if (typeof v === 'number') return String(Number(v.toPrecision(15)));
  return mathjs.format(v, { precision: 15 });
}

/** Estatística de uma lista de números colada (separados por espaço, linha, ";" ou vírgula+espaço). */
export function stats(text) {
  const xs = parseList(text);
  if (!xs.length) throw new Error('Cole ou digite os números.');
  const n = xs.length;
  const sum = xs.reduce((a, b) => a + b, 0);
  const mean = sum / n;
  const sorted = [...xs].sort((a, b) => a - b);
  const q = (p) => { const k = (n - 1) * p; const lo = Math.floor(k); return sorted[lo] + (sorted[Math.min(lo + 1, n - 1)] - sorted[lo]) * (k - lo); };
  const ss = xs.reduce((a, b) => a + (b - mean) ** 2, 0);
  const counts = new Map();
  xs.forEach((x) => counts.set(x, (counts.get(x) || 0) + 1));
  const top = Math.max(...counts.values());
  const mode = top > 1 ? [...counts].filter(([, c]) => c === top).map(([x]) => x) : [];
  return {
    n, sum, mean, median: q(0.5), q1: q(0.25), q3: q(0.75), min: sorted[0], max: sorted[n - 1], range: sorted[n - 1] - sorted[0], mode,
    varS: n > 1 ? ss / (n - 1) : NaN, sdS: n > 1 ? Math.sqrt(ss / (n - 1)) : NaN, varP: ss / n, sdP: Math.sqrt(ss / n),
    cv: mean ? (n > 1 ? Math.sqrt(ss / (n - 1)) : NaN) / Math.abs(mean) * 100 : NaN,
  };
}

/** Números de um texto: aceita "1,5" (vírgula decimal) e "1.234,5" quando não há ambiguidade. */
export function parseList(text) {
  return String(text || '').split(/[\s;\t]+|,\s+/).map((s) => s.trim()).filter(Boolean).map(parseLoose).filter((x) => Number.isFinite(x));
}
export function parseLoose(s) {
  let t = String(s).trim().replace(/[−–]/g, '-');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.');
  return t === '' ? NaN : Number(t);
}

/** Converte um inteiro entre bases (2, 8, 10, 16). */
export function bases(text, from = 10) {
  const s = String(text || '').trim().toLowerCase().replace(/^0[xbo]/, '').replace(/[\s_.]/g, '');
  if (!s) throw new Error('Digite um número inteiro.');
  const neg = s.startsWith('-');
  const digits = neg ? s.slice(1) : s;
  const valid = { 2: /^[01]+$/, 8: /^[0-7]+$/, 10: /^\d+$/, 16: /^[0-9a-f]+$/ }[from];
  if (!valid.test(digits)) throw new Error(`Esse número não existe na base ${from}.`);
  const prefix = { 2: '0b', 8: '0o', 16: '0x' }[from] || '';
  let v = BigInt(prefix + digits);
  if (neg) v = -v;
  const show = (b) => (v < 0n ? '−' : '') + (v < 0n ? -v : v).toString(b).toUpperCase();
  return { dec: show(10), hex: show(16), oct: show(8), bin: show(2) };
}

/** Constantes físicas (CODATA, como no math.js) para o menu da Científica. */
export const CONSTANTS = [
  ['c', 'speedOfLight', 'Velocidade da luz'],
  ['g', 'gravity', 'Gravidade padrão'],
  ['G', 'gravitationConstant', 'Constante gravitacional'],
  ['h', 'planckConstant', 'Constante de Planck'],
  ['Nₐ', 'avogadro', 'Número de Avogadro'],
  ['k', 'boltzmann', 'Constante de Boltzmann'],
  ['R', 'molarGasConstant', 'Constante dos gases'],
  ['e⁻', 'elementaryCharge', 'Carga elementar'],
  ['mₑ', 'electronMass', 'Massa do elétron'],
  ['mₚ', 'protonMass', 'Massa do próton'],
  ['ε₀', 'vacuumImpermittivity', 'Permissividade do vácuo'],
  ['φ', 'phi', 'Razão áurea'],
];
