// NeuroTab — fórmulas do fundo animado (0.9.8.0), no espírito dos visualizadores do Winamp.
//
// Segurança: a fórmula NUNCA vira código JavaScript (nada de eval/new Function — nem seria permitido numa
// extensão). Ela é lida por este analisador, que só aceita números, as variáveis e as funções da lista abaixo;
// qualquer outra coisa é recusada com uma explicação. O resultado é uma árvore, que roda de dois jeitos:
// toJS (desenho comum, no processador) e toGLSL (na placa de vídeo, também só com o que a lista permite).

export const MAX_LEN = 600;

/** Variáveis que a fórmula pode ler. */
export const VARS = {
  x: 'posição na horizontal (−1 a 1, mais na tela larga)',
  y: 'posição na vertical (−1 embaixo, 1 em cima)',
  r: 'distância do centro',
  a: 'ângulo em volta do centro (radianos)',
  t: 'tempo (segundos)',
  pi: 'π (3,14…)',
  som: 'volume do som agora (0 a 1)',
  graves: 'graves (0 a 1)',
  medios: 'médios (0 a 1)',
  agudos: 'agudos (0 a 1)',
};

/** Nomes em inglês também valem (para quem usa a NeuroTab em inglês). */
const ALIASES = { sound: 'som', bass: 'graves', mid: 'medios', mids: 'medios', treble: 'agudos', time: 't' };

/** Saídas de cor livre (0 a 1). `r=`, `g=` e `b=` também valem como atalhos na hora de atribuir. */
export const OUTPUTS = { red: 'red', green: 'green', blue: 'blue', vermelho: 'red', verde: 'green', azul: 'blue', r: 'red', g: 'green', b: 'blue' };

/** Funções permitidas: [quantos argumentos, versão JS, versão GLSL]. */
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export function noise2(x, y = 0) {
  const i = Math.floor(x); const j = Math.floor(y); const fx = x - i; const fy = y - j;
  const u = fx * fx * (3 - 2 * fx); const w = fy * fy * (3 - 2 * fy);
  const a = hash(i, j); const b = hash(i + 1, j); const c = hash(i, j + 1); const d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
}
const sat = (k) => Math.min(1, Math.max(0, k));
export const FUNCS = {
  sin: [1, Math.sin, 'sin'], cos: [1, Math.cos, 'cos'], tan: [1, Math.tan, 'tan'],
  asin: [1, (x) => Math.asin(Math.max(-1, Math.min(1, x))), 'asin(clamp(%0,-1.0,1.0))'],
  acos: [1, (x) => Math.acos(Math.max(-1, Math.min(1, x))), 'acos(clamp(%0,-1.0,1.0))'],
  atan: [1, Math.atan, 'atan'], atan2: [2, Math.atan2, 'atan(%0,%1)'],
  abs: [1, Math.abs, 'abs'], sign: [1, Math.sign, 'sign'],
  sqrt: [1, (x) => Math.sqrt(Math.max(0, x)), 'sqrt(max(%0,0.0))'],
  pow: [2, (a, b) => { const v = Math.pow(Math.abs(a), b); return Number.isFinite(v) ? v : 0; }, 'pow(abs(%0),%1)'],
  exp: [1, (x) => Math.exp(Math.min(50, x)), 'exp(min(%0,50.0))'],
  log: [1, (x) => Math.log(Math.max(1e-9, x)), 'log(max(%0,1e-9))'],
  min: [2, Math.min, 'min'], max: [2, Math.max, 'max'],
  floor: [1, Math.floor, 'floor'], ceil: [1, Math.ceil, 'ceil'], round: [1, Math.round, 'floor(%0+0.5)'],
  fract: [1, (x) => x - Math.floor(x), 'fract'],
  mod: [2, (a, b) => (b ? a - b * Math.floor(a / b) : 0), 'nt_mod(%0,%1)'],
  clamp: [3, (x, a, b) => Math.min(b, Math.max(a, x)), 'clamp(%0,%1,%2)'],
  mix: [3, (a, b, k) => a + (b - a) * k, 'mix'],
  step: [2, (e, x) => (x < e ? 0 : 1), 'step'],
  smoothstep: [3, (a, b, x) => { const k = sat(b === a ? (x < a ? 0 : 1) : (x - a) / (b - a)); return k * k * (3 - 2 * k); }, 'nt_smooth(%0,%1,%2)'],
  noise: [2, noise2, 'nt_noise(%0,%1)'],
};

export class FormulaError extends Error {}

// só os nomes da própria lista (nada que venha do Object do JavaScript, como constructor ou __proto__)
const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

function tokenize(src) {
  const out = [];
  const re = /\s*(?:(\d+\.?\d*(?:[eE][+-]?\d+)?|\.\d+)|([a-zA-Z_][a-zA-Z_0-9]*)|(\S))/y;
  let m;
  while (re.lastIndex < src.length && (m = re.exec(src))) {
    if (m[1]) out.push({ n: Number(m[1]) });
    else if (m[2]) out.push({ id: m[2] });
    else if (m[3]) {
      if (!'+-*/^%(),;='.includes(m[3])) throw new FormulaError(`Símbolo não permitido: ${m[3]}`);
      out.push({ o: m[3] });
    }
  }
  return out;
}

const NAME_RE = /^[a-zA-Z_][a-zA-Z_0-9]{0,23}$/;

/**
 * Lê a fórmula. Passos separados por ";". Cada passo é uma conta (vira o valor v, de 0 a 1, cor da paleta)
 * ou uma atribuição (nome = conta). Atribuir a red/green/blue (ou r/g/b, vermelho/verde/azul) dá cor livre.
 * Devolve { steps: [{ to, expr }], rgb: boolean }.
 */
export function parseFormula(src) {
  const s = String(src ?? '').trim();
  if (!s) throw new FormulaError('Escreva uma fórmula.');
  if (s.length > MAX_LEN) throw new FormulaError(`Fórmula longa demais (máximo ${MAX_LEN} caracteres).`);
  const tk = tokenize(s);
  let p = 0;
  const is = (o) => tk[p] && tk[p].o === o;
  const desc = (k) => (!k ? 'o fim' : k.o ?? k.id ?? String(k.n));
  const eat = (o) => { if (!is(o)) throw new FormulaError(`Esperava "${o}" antes de ${desc(tk[p])}.`); p++; };
  const user = new Set();
  let depth = 0;
  let nodes = 0;
  const node = (n) => { if (++nodes > 400) throw new FormulaError('Fórmula complicada demais.'); return n; };

  function prim() {
    const k = tk[p];
    if (!k) throw new FormulaError('A fórmula terminou no meio de uma conta.');
    if (k.n != null) { p++; if (!Number.isFinite(k.n)) throw new FormulaError('Número grande demais.'); return node({ k: 'n', v: k.n }); }
    if (is('(')) {
      p++;
      if (++depth > 30) throw new FormulaError('Parênteses demais, um dentro do outro.');
      const e = expr();
      depth--;
      eat(')');
      return e;
    }
    if (is('-')) { p++; return node({ k: 'neg', a: power() }); }
    if (is('+')) { p++; return power(); }
    if (k.id) {
      p++;
      const name = k.id;
      if (is('(')) {
        const f = own(FUNCS, name) ? FUNCS[name] : null;
        if (!f) throw new FormulaError(`Função desconhecida: ${name}`);
        p++;
        const args = [];
        if (!is(')')) { args.push(expr()); while (is(',')) { p++; args.push(expr()); } }
        eat(')');
        if (args.length !== f[0]) throw new FormulaError(`${name} pede ${f[0]} ${f[0] === 1 ? 'valor' : 'valores'} (veio ${args.length}).`);
        return node({ k: 'f', name, args });
      }
      if (own(VARS, name)) return node({ k: 'v', name });
      if (own(ALIASES, name)) return node({ k: 'v', name: ALIASES[name] });
      if (user.has(name)) return node({ k: 'u', name });
      throw new FormulaError(`Variável desconhecida: ${name}`);
    }
    throw new FormulaError(`Não entendi "${desc(k)}".`);
  }
  function power() {
    const b = prim();
    if (is('^')) { p++; return node({ k: 'f', name: 'pow', args: [b, power()] }); }
    return b;
  }
  function term() {
    let l = power();
    while (is('*') || is('/') || is('%')) {
      const o = tk[p++].o;
      const r = power();
      l = o === '%' ? node({ k: 'f', name: 'mod', args: [l, r] }) : node({ k: 'b', o, l, r });
    }
    return l;
  }
  function expr() {
    let l = term();
    while (is('+') || is('-')) { const o = tk[p++].o; l = node({ k: 'b', o, l, r: term() }); }
    return l;
  }

  const steps = [];
  let rgb = false;
  while (p < tk.length) {
    if (is(';')) { p++; continue; }
    let to = 'v';
    if (tk[p].id && tk[p + 1] && tk[p + 1].o === '=') {
      const name = tk[p].id;
      if (own(OUTPUTS, name)) { to = OUTPUTS[name]; rgb = true; } else {
        if (own(VARS, name)) throw new FormulaError(`Não dá para mudar a variável ${name}.`);
        if (own(FUNCS, name)) throw new FormulaError(`${name} é nome de função; escolha outro nome.`);
        if (!NAME_RE.test(name)) throw new FormulaError(`Nome inválido: ${name}`);
        to = name;
      }
      p += 2;
    }
    const expr0 = expr();
    if (to !== 'v' && !['red', 'green', 'blue'].includes(to)) user.add(to);
    steps.push({ to, expr: expr0 });
    if (steps.length > 24) throw new FormulaError('Passos demais (máximo 24).');
    if (p < tk.length && !is(';')) throw new FormulaError(`Falta ";" antes de ${desc(tk[p])}.`);
  }
  if (!steps.length) throw new FormulaError('Escreva uma fórmula.');
  return { steps, rgb };
}

/** Versão para o processador: uma função (env) → { v, red, green, blue }. */
export function toJS(prog) {
  const ev = (n) => {
    switch (n.k) {
      case 'n': return () => n.v;
      case 'v': return (e) => (own(e, n.name) ? e[n.name] : 0);
      case 'u': return (e) => e.u.get(n.name) ?? 0;
      case 'neg': { const a = ev(n.a); return (e) => -a(e); }
      case 'b': {
        const l = ev(n.l); const r = ev(n.r);
        if (n.o === '+') return (e) => l(e) + r(e);
        if (n.o === '-') return (e) => l(e) - r(e);
        if (n.o === '*') return (e) => l(e) * r(e);
        return (e) => { const d = r(e); return d ? l(e) / d : 0; };
      }
      case 'f': { const f = FUNCS[n.name][1]; const args = n.args.map(ev); return (e) => f(...args.map((a) => a(e))); }
      default: return () => 0;
    }
  };
  const steps = prog.steps.map((s) => ({ to: s.to, f: ev(s.expr) }));
  return (env) => {
    env.u = new Map();
    const out = { v: 0, red: 0, green: 0, blue: 0 };
    for (const s of steps) {
      let v = s.f(env);
      if (!Number.isFinite(v)) v = 0;
      if (own(out, s.to)) out[s.to] = v; else env.u.set(s.to, v);
    }
    return out;
  };
}

const glNum = (v) => { const s = String(v); return /[.eE]/.test(s) ? (s.startsWith('.') ? '0' + s : s) : s + '.0'; };

/** Versão para a placa de vídeo: o corpo de uma função GLSL que preenche nt_v e nt_rgb. */
export function toGLSL(prog) {
  const declared = new Set();
  const ex = (n) => {
    switch (n.k) {
      case 'n': return glNum(n.v);
      case 'v': return n.name === 'pi' ? '3.14159265' : `u_${n.name}`;
      case 'u': return `uv_${n.name}`;
      case 'neg': return `(-${ex(n.a)})`;
      case 'b': return n.o === '/' ? `nt_div(${ex(n.l)},${ex(n.r)})` : `(${ex(n.l)}${n.o}${ex(n.r)})`;
      case 'f': {
        const g = FUNCS[n.name][2];
        const args = n.args.map(ex);
        return g.includes('%') ? g.replace(/%(\d)/g, (_, i) => args[Number(i)]) : `${g}(${args.join(',')})`;
      }
      default: return '0.0';
    }
  };
  const lines = [];
  for (const s of prog.steps) {
    const code = ex(s.expr);
    if (s.to === 'v') lines.push(`nt_v = ${code};`);
    else if (s.to === 'red') lines.push(`nt_rgb.r = ${code};`);
    else if (s.to === 'green') lines.push(`nt_rgb.g = ${code};`);
    else if (s.to === 'blue') lines.push(`nt_rgb.b = ${code};`);
    else { lines.push(`${declared.has(s.to) ? '' : 'float '}uv_${s.to} = ${code};`); declared.add(s.to); }
  }
  return lines.join('\n');
}

/** Exemplos prontos (o nome aparece traduzido na interface). */
export const EXAMPLES = [
  ['Ondas', 'sin(x*8 + t) * cos(y*8 - t) * 0.5 + 0.5'],
  ['Anéis', 'fract(r*4 - t*0.5)'],
  ['Espiral', 'fract(a/(2*pi)*3 + r*2 - t*0.3)'],
  ['Xadrez dançante', 'mod(floor(x*6 + sin(t)) + floor(y*6 + cos(t)), 2)'],
  ['Túnel', 'fract(0.3/r + t*0.4) * smoothstep(0, 0.4, r)'],
  ['Nuvens', 'noise(x*3 + t*0.3, y*3)*0.6 + noise(x*7 - t*0.2, y*7)*0.4'],
  ['Plasma colorido', 'r = sin(x*5 + t)*0.5 + 0.5; g = sin(y*5 + t*1.3)*0.5 + 0.5; b = sin((x+y)*4 - t)*0.5 + 0.5'],
  ['Flor', 'smoothstep(0.5, 0.48, r - 0.15*sin(a*6 + t*2))'],
  ['Pulsa com o som', 'k = 0.3 + som*0.6; smoothstep(k, k - 0.05, r) * (0.5 + 0.5*sin(a*8 + t*3))'],
  ['Equalizador', 'step(y + 1, graves*2)*step(x, -0.5) + step(y + 1, medios*2)*step(-0.5, x)*step(x, 0.5) + step(y + 1, agudos*2)*step(0.5, x)'],
];
