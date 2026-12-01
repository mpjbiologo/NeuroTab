// Telas da Calculadora, usadas pelo widget (compacto) e pela página em tela cheia (src/calc.html).
// env = { getSettings, toast, state, save(partial), compact, openPage(tab, params) }
import { h } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { smartCalc, fmtNum, imc, tmb, agua, ACTIVITY, parseNum } from '../lib/calc.js';
import { createEngine, formatValue, plainValue, stats, bases, parseLoose, CONSTANTS, fmtSci } from '../lib/calc-engine.js';
import * as fin from '../lib/calc-fin.js';
import { parseSeries, parseData, prepare, autoView, analyze, toSVG, toCSV, linearFit, COLORS } from '../lib/plot.js';
import { solveFree } from '../lib/calc-free.js';
import { isConfigured, whyNotConfigured } from '../lib/ai.js';
import { modelChip, confirmReserve } from '../lib/ai-ui.js';

export const HIST = 'nt_calc_history';
export const SCI_HIST = 'nt_calc_sci_history';

export const TABS = [
  ['basica', '🧮', 'Básica'],
  ['cientifica', '🔬', 'Científica'],
  ['financeira', '💰', 'Financeira'],
  ['graficos', '📈', 'Gráficos'],
  ['livre', '🧠', 'Livre'],
  ['saude', '❤️', 'Saúde'],
];

// ---------- peças comuns ----------

/** Insere texto no cursor do campo (ou no fim). */
function insertAt(input, text) {
  const s = input.selectionStart ?? input.value.length;
  const e = input.selectionEnd ?? input.value.length;
  input.value = input.value.slice(0, s) + text + input.value.slice(e);
  const pos = s + text.length - (text.endsWith('()') ? 1 : 0);
  input.setSelectionRange?.(pos, pos);
  input.dispatchEvent(new Event('input'));
}

/** Profundidade de parênteses antes do cursor (para decidir vírgula decimal ou ponto). */
const depthAt = (s) => [...s].reduce((d, c) => d + (c === '(' || c === '[' ? 1 : c === ')' || c === ']' ? -1 : 0), 0);

/** Teclado: rows = [[{ l, v?, a?, cls?, title? }]]; v insere texto; a = ação. */
function keypad(rows, { input, act, cls = '' }) {
  const cols = Math.max(...rows.map((r) => r.reduce((n, k) => n + (k.span || 1), 0)));
  const grid = h('div', { class: `calc-keys ${cls}`, style: `--cols:${cols}`, role: 'group', 'aria-label': t('Teclado da calculadora') });
  for (const row of rows) {
    for (const k of row) {
      grid.append(h('button', {
        type: 'button', class: 'ck' + (k.cls ? ` ${k.cls}` : ''), title: k.title ? t(k.title) : undefined,
        style: k.span ? `grid-column: span ${k.span}` : undefined, 'data-k': k.l,
        onmousedown: (e) => e.preventDefault(), // não tira o foco do campo
        onclick: () => { if (k.a) act(k.a, k); else insertAt(input, k.v ?? k.l); input.focus({ preventScroll: true }); },
      }, k.l));
    }
  }
  return grid;
}

const n2 = (v) => (Number.isFinite(v) ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).replace(/^-/, '−') : '—');
const pct = (v, d = 4) => (Number.isFinite(v) ? `${v.toLocaleString('pt-BR', { maximumFractionDigits: d })}%` : '—');
const resRows = (rows) => h('div', { class: 'calc-res' }, ...rows.map(([k, v, s]) => h('div', { class: 'q-row' }, h('span', { class: 'n' }, t(k), s ? [' ', h('small', {}, t(s))] : ''), h('b', {}, v))));

function download(name, data, type) {
  const url = URL.createObjectURL(data instanceof Blob ? data : new Blob([data], { type }));
  const a = h('a', { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

async function copy(text, env) {
  try { await navigator.clipboard.writeText(text); env.toast(t('Resultado copiado')); } catch { /* sem permissão */ }
}

async function pushHist(key, entry, max = 30) {
  const list = (await chrome.storage.local.get(key))[key] || [];
  await chrome.storage.local.set({ [key]: [entry, ...list.filter((x) => x.q !== entry.q)].slice(0, max) });
}

function histBox(key, onPick, n) {
  const box = h('div', { class: 'calc-hist' });
  const paint = async () => {
    const list = (await chrome.storage.local.get(key))[key] || [];
    box.replaceChildren(...list.slice(0, n).map((x) => h('div', { class: 'hrow', title: t('Usar de novo'), onclick: () => onPick(x) }, h('span', { class: 'muted' }, x.q), h('b', {}, x.r))));
    if (list.length) box.append(h('button', { class: 'linkish', type: 'button', onclick: async () => { await chrome.storage.local.remove(key); paint(); } }, t('Limpar histórico')));
  };
  paint();
  return { el: box, paint };
}

// ---------- 🧮 Básica ----------

export function basicView(env) {
  const input = h('input', { type: 'text', class: 'calc-in', placeholder: t('Ex.: 200 + 10%   ·   100 usd em brl   ·   dias até 25/12'), autocomplete: 'off', spellcheck: false, 'aria-label': t('Conta') });
  const out = h('div', { class: 'calc-out', title: t('Clique para copiar'), 'aria-live': 'polite' }, '0');
  const err = h('div', { class: 'muted small calc-err' });
  let last = null;
  const hist = histBox(HIST, (x) => { input.value = x.q; run(); input.focus(); }, env.compact ? 4 : 10);
  async function run(save) {
    const q = input.value.trim();
    err.textContent = '';
    if (!q) { out.textContent = '0'; last = null; return; }
    try {
      const r = await smartCalc(q);
      last = r;
      out.textContent = r.text.includes('=') || /faltam|dias|feira|sábado|domingo/i.test(r.text) ? r.text : '= ' + r.text;
      if (save) { await pushHist(HIST, { q, r: r.text }); hist.paint(); }
    } catch (e) { if (save) err.textContent = t(e.message); }
  }
  let tm;
  input.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => run(false), 250); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(true); if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; run(); } });
  out.addEventListener('click', () => last && copy(Number.isFinite(last.value) && !/\D{3,}/.test(out.textContent) ? String(last.value).replace('.', ',') : last.text, env));
  const act = (a) => {
    if (a === 'clear') { input.value = ''; run(); }
    else if (a === 'back') { const s = input.selectionStart ?? input.value.length; if (s > 0) { input.value = input.value.slice(0, s - 1) + input.value.slice(s); input.setSelectionRange(s - 1, s - 1); run(); } }
    else if (a === 'eq') run(true);
    else if (a === 'neg') { input.value = input.value.startsWith('-(') && input.value.endsWith(')') ? input.value.slice(2, -1) : input.value ? `-(${input.value})` : '-'; run(); }
  };
  const keys = keypad([
    [{ l: 'C', a: 'clear', cls: 'fn', title: 'Limpar' }, { l: '(', cls: 'fn' }, { l: ')', cls: 'fn' }, { l: '%', cls: 'op' }, { l: '÷', v: '÷', cls: 'op' }],
    [{ l: '7' }, { l: '8' }, { l: '9' }, { l: '√', v: '√', cls: 'op', title: 'Raiz quadrada' }, { l: '×', v: '×', cls: 'op' }],
    [{ l: '4' }, { l: '5' }, { l: '6' }, { l: 'xʸ', v: '^', cls: 'op', title: 'Potência' }, { l: '−', v: '-', cls: 'op' }],
    [{ l: '1' }, { l: '2' }, { l: '3' }, { l: '⌫', a: 'back', cls: 'fn', title: 'Apagar' }, { l: '+', cls: 'op' }],
    [{ l: '±', a: 'neg', cls: 'fn', title: 'Trocar o sinal' }, { l: '0' }, { l: ',', v: ',' }, { l: '=', a: 'eq', cls: 'eq', span: 2 }],
  ], { input, act });
  setTimeout(() => run(false));
  return [input, out, err, keys, hist.el,
    h('details', { class: 'muted small' }, h('summary', {}, t('O que dá para fazer?')),
      h('div', {}, '2^10 · raiz 81 · (3+4)*2 · 15% de 200 · 200 − 10%', h('br'), '10 km em milhas · 2 xícaras em ml · 37 c em f · 70 kg em lb', h('br'), '100 usd em brl · 1 btc em usd · 50 eur em reais', h('br'), 'dias até 25/12 · dias desde 01/01/2026 · daqui a 90 dias'))];
}

// ---------- 🔬 Científica ----------

export function sciView(env) {
  const st = env.state;
  const eng = createEngine({ angle: st.angle || 'deg' });
  if (Number.isFinite(st.mem)) eng.memAdd(st.mem);
  let sub = st.sciSub || 'calc';
  const subBar = h('div', { class: 'row calc-sub' });
  const body = h('div');
  const paintSub = () => {
    subBar.replaceChildren(...[['calc', 'Calcular'], ['stats', 'Estatística'], ['bases', 'Bases']].map(([k, l]) =>
      h('button', { type: 'button', class: 'chip' + (sub === k ? ' sel' : ''), onclick: () => { sub = k; env.save({ sciSub: k }); paintSub(); } }, t(l))));
    body.replaceChildren(...(sub === 'stats' ? statsPane() : sub === 'bases' ? basesPane() : calcPane()));
  };

  function calcPane() {
    const input = h('input', { type: 'text', class: 'calc-in', placeholder: t('Ex.: sen(30) + √2 · det([1,2;3,4]) · (2+3i)^2'), autocomplete: 'off', spellcheck: false, 'aria-label': t('Expressão') });
    const out = h('div', { class: 'calc-out', title: t('Clique para copiar'), 'aria-live': 'polite' }, '0');
    const err = h('div', { class: 'muted small calc-err' });
    const memTag = h('span', { class: 'calc-mem', hidden: true });
    const angleSel = h('div', { class: 'calc-seg', role: 'radiogroup', 'aria-label': t('Ângulo') }, ...[['deg', 'DEG'], ['rad', 'RAD'], ['grad', 'GRAD']].map(([k, l]) =>
      h('button', { type: 'button', role: 'radio', 'aria-checked': String(eng.angle === k), class: eng.angle === k ? 'sel' : '', onclick: (e) => { eng.setAngle(k); env.save({ angle: k }); [...e.target.parentNode.children].forEach((b) => { const on = b === e.target; b.classList.toggle('sel', on); b.setAttribute('aria-checked', String(on)); }); run(false); } }, l)));
    let lastV;
    const hist = histBox(SCI_HIST, (x) => { input.value = x.q; run(false); input.focus(); }, env.compact ? 3 : 10);
    const paintMem = () => { memTag.hidden = !eng.memory; memTag.textContent = `M = ${fmtSci(eng.memory, 8)}`; };
    function show(v) {
      const f = formatValue(v);
      out.replaceChildren();
      if (f.kind === 'matrix' && f.rows.length > 1) {
        out.append(h('table', { class: 'calc-matrix' }, ...f.rows.map((r) => h('tr', {}, ...r.map((c) => h('td', {}, c))))));
      } else out.textContent = (f.kind === 'text' ? '' : '= ') + f.text;
    }
    function run(save) {
      const q = input.value.trim();
      err.textContent = '';
      if (!q) { out.textContent = '0'; return; }
      try {
        const prev = eng.scope.get('Ans');
        const v = eng.evaluate(q);
        if (!save) eng.scope.set('Ans', prev ?? 0); // a prévia não muda o Ans
        lastV = v;
        show(v);
        if (save) { pushHist(SCI_HIST, { q, r: formatValue(v).text }).then(hist.paint); }
      } catch (e) {
        if (save) err.textContent = `⚠️ ${t(String(e.message).replace(/\s*\(char \d+\)/, ''))}`;
      }
    }
    let tm;
    input.addEventListener('input', () => { clearTimeout(tm); tm = setTimeout(() => run(false), 250); });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(true); if (e.key === 'Escape' && input.value) { e.preventDefault(); input.value = ''; run(false); } });
    out.addEventListener('click', () => lastV !== undefined && copy(formatValue(lastV).text, env));
    const act = (a) => {
      const val = () => { try { return eng.evaluate(input.value || '0'); } catch { return NaN; } };
      if (a === 'clear') { input.value = ''; run(false); }
      else if (a === 'back') { const s = input.selectionStart ?? input.value.length; if (s > 0) { input.value = input.value.slice(0, s - 1) + input.value.slice(s); input.setSelectionRange(s - 1, s - 1); run(false); } }
      else if (a === 'eq') run(true);
      else if (a === 'dec') insertAt(input, depthAt(input.value.slice(0, input.selectionStart ?? input.value.length)) > 0 ? '.' : ',');
      else if (a === 'mplus' || a === 'mminus') { const v = val(); if (typeof v === 'number' && Number.isFinite(v)) { eng.memAdd(v, a === 'mplus' ? 1 : -1); env.save({ mem: eng.memory }); paintMem(); } }
      else if (a === 'mc') { eng.memClear(); env.save({ mem: 0 }); paintMem(); }
      else if (a === 'mr') insertAt(input, plainValue(eng.memory));
      else if (a === 'neg') { input.value = input.value ? `-(${input.value})` : '-'; run(false); }
    };
    const consts = h('select', { class: 'calc-const', 'aria-label': t('Constantes'), title: t('Constantes físicas'), onchange: (e) => { if (e.target.value) insertAt(input, e.target.value); e.target.value = ''; input.focus(); } },
      new Option(t('Constantes…'), ''), ...CONSTANTS.map(([s, v, l]) => new Option(`${s} — ${t(l)}`, v)));
    const keys = keypad([
      [{ l: 'sin', v: 'sin(' }, { l: 'cos', v: 'cos(' }, { l: 'tan', v: 'tan(' }, { l: 'sin⁻¹', v: 'asin(' }, { l: 'cos⁻¹', v: 'acos(' }, { l: 'tan⁻¹', v: 'atan(' }],
      [{ l: 'sinh', v: 'sinh(' }, { l: 'cosh', v: 'cosh(' }, { l: 'tanh', v: 'tanh(' }, { l: 'ln', v: 'ln(', title: 'Logaritmo natural' }, { l: 'log', v: 'log(', title: 'Logaritmo na base 10' }, { l: 'logₓ', v: 'log(, )', title: 'Logaritmo numa base: log(valor, base)' }],
      [{ l: 'x²', v: '^2' }, { l: 'xʸ', v: '^' }, { l: '√', v: 'sqrt(' }, { l: 'ⁿ√', v: 'root(, )', title: 'Raiz n-ésima: root(valor, n)' }, { l: 'eˣ', v: 'e^(' }, { l: '10ˣ', v: '10^(' }],
      [{ l: '1/x', v: '^-1' }, { l: 'n!', v: '!' }, { l: 'nPr', v: 'nPr(, )', title: 'Arranjos: nPr(n, k)' }, { l: 'nCr', v: 'nCr(, )', title: 'Combinações: nCr(n, k)' }, { l: '|x|', v: 'abs(' }, { l: 'mod', v: ' mod ' }],
      [{ l: 'π', v: 'pi' }, { l: 'e', v: 'e' }, { l: 'i', v: 'i', title: 'Unidade imaginária' }, { l: 'EE', v: 'e', title: 'Notação científica: 3e8 = 3 × 10⁸' }, { l: 'Ans', v: 'Ans', title: 'Último resultado' }, { l: 'x', v: 'x', title: 'Variável (para definir funções: f(x) = x^2)' }],
      [{ l: 'MC', a: 'mc', cls: 'fn', title: 'Limpar a memória' }, { l: 'MR', a: 'mr', cls: 'fn', title: 'Usar a memória' }, { l: 'M+', a: 'mplus', cls: 'fn', title: 'Somar à memória' }, { l: 'M−', a: 'mminus', cls: 'fn', title: 'Tirar da memória' }, { l: '[', title: 'Matriz: [1,2;3,4]' }, { l: ']' }],
      [{ l: '7' }, { l: '8' }, { l: '9' }, { l: '(' }, { l: ')' }, { l: 'C', a: 'clear', cls: 'fn', title: 'Limpar' }],
      [{ l: '4' }, { l: '5' }, { l: '6' }, { l: '×', v: '*', cls: 'op' }, { l: '÷', v: '/', cls: 'op' }, { l: '⌫', a: 'back', cls: 'fn', title: 'Apagar' }],
      [{ l: '1' }, { l: '2' }, { l: '3' }, { l: '+', cls: 'op' }, { l: '−', v: '-', cls: 'op' }, { l: ';', v: ';', title: 'Nova linha da matriz' }],
      [{ l: '0' }, { l: ',', a: 'dec', title: 'Vírgula decimal (dentro de parênteses vira ponto)' }, { l: '⸴', v: ', ', title: 'Separa argumentos: nCr(5, 2)' }, { l: '±', a: 'neg', cls: 'fn' }, { l: '=', a: 'eq', cls: 'eq', span: 2 }],
    ], { input, act, cls: 'sci' });
    paintMem();
    return [h('div', { class: 'row calc-sci-top' }, angleSel, memTag, h('span', { class: 'grow' }), consts), input, out, err, keys, hist.el,
      h('details', { class: 'muted small' }, h('summary', {}, t('O que dá para fazer?')),
        h('div', {}, t('Trigonometria em graus, radianos ou grados · log = base 10, ln = natural · 5! · nCr(5, 2)'), h('br'),
          t('Complexos: sqrt(-4), (2+3i)*(1-i), abs(3+4i), arg(i) · Matrizes: [1,2;3,4], det(…), inv(…), transpose(…), A*B'), h('br'),
          t('Funções e variáveis: f(x) = x^2 + 1 e depois f(3) · a = 5 · Unidades: 5 km to mi, 30 degC to degF'), h('br'),
          t('Bases: hex(255), bin(10), 0xff + 1 · Financeiras: pmt(1, 12, 1000), vpl(10, [-1000, 600, 600])')))];
  }

  function statsPane() {
    const ta = h('textarea', { rows: env.compact ? 3 : 6, class: 'calc-ta', placeholder: t('Números separados por espaço, linha ou ponto e vírgula. Ex.: 7,5 8 9,2 6'), 'aria-label': t('Números') });
    ta.value = st.statsText || '';
    const res = h('div');
    const calc = () => {
      env.save({ statsText: ta.value });
      res.replaceChildren();
      if (!ta.value.trim()) return;
      try {
        const s = stats(ta.value);
        const f = (v) => (Number.isFinite(v) ? fmtSci(v, 10) : '—');
        res.append(resRows([
          ['Quantidade', String(s.n)], ['Soma', f(s.sum)], ['Média', f(s.mean)], ['Mediana', f(s.median)],
          ['Moda', s.mode.length ? s.mode.map((x) => f(x)).join('; ') : '—'],
          ['Desvio padrão', f(s.sdS), 'amostra'], ['Desvio padrão', f(s.sdP), 'população'],
          ['Variância', f(s.varS), 'amostra'], ['Variância', f(s.varP), 'população'],
          ['Coeficiente de variação', Number.isFinite(s.cv) ? pct(s.cv, 2) : '—'],
          ['Mínimo', f(s.min)], ['1º quartil', f(s.q1)], ['3º quartil', f(s.q3)], ['Máximo', f(s.max)], ['Amplitude', f(s.range)],
        ]));
      } catch (e) { res.append(h('p', { class: 'muted small' }, `⚠️ ${t(e.message)}`)); }
    };
    ta.addEventListener('input', calc);
    setTimeout(calc);
    return [ta, res];
  }

  function basesPane() {
    const from = h('select', { 'aria-label': t('Base de origem') }, new Option('Decimal (10)', '10'), new Option('Hexadecimal (16)', '16'), new Option('Octal (8)', '8'), new Option('Binário (2)', '2'));
    const inp = h('input', { type: 'text', class: 'calc-in', placeholder: t('Número inteiro'), autocomplete: 'off', spellcheck: false, 'aria-label': t('Número') });
    from.value = st.baseFrom || '10';
    inp.value = st.baseText || '';
    const res = h('div');
    const calc = () => {
      env.save({ baseFrom: from.value, baseText: inp.value });
      res.replaceChildren();
      if (!inp.value.trim()) return;
      try {
        const b = bases(inp.value, +from.value);
        res.append(resRows([['Decimal', b.dec], ['Hexadecimal', b.hex], ['Octal', b.oct], ['Binário', b.bin]]));
      } catch (e) { res.append(h('p', { class: 'muted small' }, `⚠️ ${t(e.message)}`)); }
    };
    inp.addEventListener('input', calc);
    from.addEventListener('change', calc);
    setTimeout(calc);
    return [h('div', { class: 'row' }, from, inp), res];
  }

  paintSub();
  return [subBar, body];
}

// ---------- 💰 Financeira ----------

const FIN_TOOLS = [
  ['tvm', 'Valor do dinheiro no tempo (HP 12C)'],
  ['amort', 'Financiamento: SAC e Price'],
  ['juros', 'Juros simples e compostos'],
  ['taxas', 'Conversão de taxas'],
  ['vpl', 'VPL, TIR e payback'],
  ['desc', 'Desconto de títulos'],
  ['preco', 'Preço: markup e margem'],
  ['infl', 'Inflação e taxa real'],
];

export function finView(env) {
  const st = env.state;
  const vals = { ...(st.fin || {}) };
  const tool = h('select', { class: 'calc-fin-tool', 'aria-label': t('Cálculo') }, ...FIN_TOOLS.map(([k, l]) => new Option(t(l), k)));
  tool.value = st.finTool || 'tvm';
  const body = h('div');
  const save = () => env.save({ fin: vals, finTool: tool.value });

  /** Campo numérico ligado a vals[key]. */
  const field = (key, label, { ph = '', hint = '' } = {}) => {
    const el = h('input', { type: 'text', inputmode: 'decimal', placeholder: t(ph), autocomplete: 'off', 'data-f': key, 'aria-label': t(label) });
    el.value = vals[key] ?? '';
    el.addEventListener('input', () => { vals[key] = el.value; save(); paint(); });
    return h('label', { class: 'hf' }, h('span', {}, t(label), hint ? h('small', { class: 'muted' }, ` ${t(hint)}`) : ''), el);
  };
  const choice = (key, label, opts) => {
    const el = h('select', { 'data-f': key, 'aria-label': t(label) }, ...opts.map(([v, l]) => new Option(t(l), v)));
    el.value = vals[key] ?? opts[0][0];
    el.addEventListener('change', () => { vals[key] = el.value; save(); paint(); });
    return h('label', { class: 'hf' }, h('span', {}, t(label)), el);
  };
  const num = (key) => { const s = String(vals[key] ?? '').trim(); return s === '' ? null : parseLoose(s); };
  const need = (...keys) => { for (const k of keys) { const v = num(k); if (v === null || !Number.isFinite(v)) return false; } return true; };

  let out = h('div');
  let paint = () => {};

  const TOOLS = {
    tvm() {
      const grid = h('div', { class: 'health-grid' }, field('n', 'n', { hint: 'períodos' }), field('i', 'i', { hint: '% por período' }), field('pv', 'PV', { hint: 'presente' }), field('pmt', 'PMT', { hint: 'parcela' }), field('fv', 'FV', { hint: 'futuro' }));
      const mode = choice('begin', 'Pagamentos', [['0', 'No fim do período (postecipado)'], ['1', 'No início (antecipado, BEG)']]);
      paint = () => {
        out.replaceChildren();
        const raw = { n: num('n'), i: num('i'), pv: num('pv'), pmt: num('pmt'), fv: num('fv') };
        const empty = Object.keys(raw).filter((k) => raw[k] === null);
        if (empty.length !== 1) { out.append(h('p', { class: 'muted small' }, t('Preencha quatro dos cinco valores e deixe vazio o que quer descobrir. O que sai do bolso é negativo (ex.: PV 300000 recebido, PMT negativa).'))); return; }
        try {
          const r = fin.tvm({ ...raw, begin: vals.begin === '1' });
          const k = Object.keys(r)[0];
          const label = { n: 'n (períodos)', i: 'i (% por período)', pv: 'PV (valor presente)', pmt: 'PMT (parcela)', fv: 'FV (valor futuro)' }[k];
          out.append(resRows([[label, k === 'i' ? pct(r[k]) : k === 'n' ? fmtSci(r[k], 8) : n2(r[k])]]));
        } catch (e) { out.append(h('p', { class: 'muted small' }, `⚠️ ${t(e.message)}`)); }
      };
      return [grid, mode];
    },
    amort() {
      const grid = h('div', { class: 'health-grid' }, field('ap', 'Valor financiado', { ph: '300000' }), field('ai', 'Taxa', { ph: '% ao período' }), field('an', 'Parcelas', { ph: '360' }));
      const per = choice('aper', 'A taxa é', [['m', 'ao mês'], ['a', 'ao ano (converte para o mês)']]);
      const sys = choice('asys', 'Sistema', [['price', 'Price (parcelas iguais)'], ['sac', 'SAC (amortização constante)'], ['ambos', 'Comparar os dois']]);
      paint = () => {
        out.replaceChildren();
        if (!need('ap', 'ai', 'an')) { out.append(h('p', { class: 'muted small' }, t('Preencha valor, taxa e número de parcelas.'))); return; }
        try {
          const i = vals.aper === 'a' ? fin.equivRate(num('ai'), 12, 1) : num('ai');
          const make = (system) => fin.amortization({ principal: num('ap'), ratePct: i, n: num('an'), system });
          const list = vals.asys === 'ambos' ? [['price', make('price')], ['sac', make('sac')]] : [[vals.asys || 'price', make(vals.asys || 'price')]];
          if (vals.aper === 'a') out.append(h('p', { class: 'muted small' }, `${t('Taxa mensal equivalente')}: ${pct(i)}`));
          for (const [system, r] of list) {
            const name = system === 'sac' ? 'SAC' : 'Price';
            out.append(h('h4', { class: 'calc-h' }, name), resRows([
              ['1ª parcela', n2(r.rows[0].parcela)], ['Última parcela', n2(r.rows[r.rows.length - 1].parcela)],
              ['Total pago', n2(r.total.parcela)], ['Total de juros', n2(r.total.juros)],
            ]));
            const csv = () => download(`${name.toLowerCase()}-${r.rows.length}x.csv`, ['parcela;valor;juros;amortizacao;saldo', ...r.rows.map((x) => [x.k, x.parcela, x.juros, x.amortizacao, x.saldo].map((v, k) => (k ? v.toFixed(2).replace('.', ',') : v)).join(';'))].join('\n') + '\n', 'text/csv');
            const shown = env.compact ? 6 : 360;
            const table = h('table', { class: 'calc-table' }, h('thead', {}, h('tr', {}, ...['Nº', 'Parcela', 'Juros', 'Amortização', 'Saldo'].map((c) => h('th', {}, t(c))))),
              h('tbody', {}, ...r.rows.slice(0, shown).map((x) => h('tr', {}, h('td', {}, String(x.k)), h('td', {}, n2(x.parcela)), h('td', {}, n2(x.juros)), h('td', {}, n2(x.amortizacao)), h('td', {}, n2(x.saldo))))));
            out.append(h('div', { class: 'calc-table-wrap' }, table),
              h('div', { class: 'row' }, r.rows.length > shown ? h('small', { class: 'muted' }, `${t('Mostrando')} ${shown} ${t('de')} ${r.rows.length}. `) : '', h('button', { type: 'button', class: 'chip', onclick: csv }, `⬇️ ${t('Tabela completa (CSV)')}`)));
          }
        } catch (e) { out.append(h('p', { class: 'muted small' }, `⚠️ ${t(e.message)}`)); }
      };
      return [grid, h('div', { class: 'health-grid' }, per, sys)];
    },
    juros() {
      const grid = h('div', { class: 'health-grid' }, field('jc', 'Capital', { ph: '1000' }), field('ji', 'Taxa', { ph: '% ao período' }), field('jn', 'Períodos', { ph: '12' }));
      paint = () => {
        out.replaceChildren();
        if (!need('jc', 'ji', 'jn')) return;
        const s = fin.simpleInterest(num('jc'), num('ji'), num('jn'));
        const c = fin.compoundInterest(num('jc'), num('ji'), num('jn'));
        out.append(resRows([['Juros simples', n2(s.juros), `montante ${n2(s.montante)}`], ['Juros compostos', n2(c.juros), `montante ${n2(c.montante)}`], ['Diferença', n2(c.juros - s.juros)]]));
      };
      return [grid];
    },
    taxas() {
      const grid = h('div', { class: 'health-grid' }, field('ti', 'Taxa', { ph: '%' }));
      const from = choice('tfrom', 'De', [['1', 'ao mês'], ['12', 'ao ano'], ['3', 'ao trimestre'], ['6', 'ao semestre'], ['0.0333333333', 'ao dia (30/mês)']]);
      const kind = choice('tkind', 'Tipo', [['ef', 'efetiva'], ['nom', 'nominal (capitalização mensal)']]);
      paint = () => {
        out.replaceChildren();
        if (!need('ti')) return;
        let i = num('ti');
        let fromP = +(vals.tfrom || 1);
        if (vals.tkind === 'nom') { i /= fromP; fromP = 1; } // nominal com capitalização mensal → efetiva ao mês
        const rows = [['ao dia', 1 / 30], ['ao mês', 1], ['ao trimestre', 3], ['ao semestre', 6], ['ao ano', 12]].map(([l, p]) => [`Efetiva ${l}`, pct(fin.equivRate(i, fromP, p))]);
        rows.push(['Nominal ao ano (cap. mensal)', pct(fin.effectiveToNominal(fin.equivRate(i, fromP, 12), 12))]);
        out.append(resRows(rows));
      };
      return [grid, h('div', { class: 'health-grid' }, from, kind)];
    },
    vpl() {
      const flows = h('textarea', { rows: 3, class: 'calc-ta', placeholder: t('Fluxos, começando pelo investimento (negativo). Ex.: -10000 3000 4000 5000'), 'aria-label': t('Fluxos de caixa') });
      flows.value = vals.vf || '';
      flows.addEventListener('input', () => { vals.vf = flows.value; save(); paint(); });
      const grid = h('div', { class: 'health-grid' }, field('vi', 'Taxa mínima', { ph: '% por período' }));
      paint = () => {
        out.replaceChildren();
        const list = String(vals.vf || '').split(/[\s;]+|,\s+/).filter(Boolean).map(parseLoose).filter(Number.isFinite);
        if (list.length < 2) return;
        const rows = [];
        if (need('vi')) rows.push(['VPL', n2(fin.npv(num('vi'), list))]);
        try { rows.push(['TIR', pct(fin.irr(list))]); } catch (e) { rows.push(['TIR', '—', e.message]); }
        const pb = fin.payback(list);
        rows.push(['Payback simples', pb === null ? t('não se paga no período') : `${fmtSci(pb, 4)} ${t('períodos')}`]);
        out.append(resRows(rows));
      };
      return [h('label', { class: 'hf' }, h('span', {}, t('Fluxos de caixa')), flows), grid];
    },
    desc() {
      const grid = h('div', { class: 'health-grid' }, field('dn', 'Valor do título', { ph: '5000' }), field('di', 'Taxa', { ph: '% ao período' }), field('dp', 'Períodos antes', { ph: '3' }));
      paint = () => {
        out.replaceChildren();
        if (!need('dn', 'di', 'dp')) return;
        out.append(resRows(['comercial', 'racional', 'composto'].map((k) => { const r = fin.discount(num('dn'), num('di'), num('dp'), k); return [`Desconto ${k}`, n2(r.desconto), `recebe ${n2(r.atual)}`]; })));
      };
      return [grid];
    },
    preco() {
      const grid = h('div', { class: 'health-grid' }, field('pc', 'Custo', { ph: '50' }), field('pm', 'Markup', { ph: '% sobre o custo' }), field('pg', 'Margem', { ph: '% sobre o preço' }));
      paint = () => {
        out.replaceChildren();
        if (!need('pc')) return;
        const rows = [];
        if (need('pm')) rows.push(['Preço pelo markup', n2(fin.priceByMarkup(num('pc'), num('pm'))), `margem ${pct(fin.markupToMargin(num('pm')), 2)}`]);
        if (need('pg')) { try { rows.push(['Preço pela margem', n2(fin.priceByMargin(num('pc'), num('pg'))), `markup ${pct(fin.marginToMarkup(num('pg')), 2)}`]); } catch (e) { rows.push(['Preço pela margem', '—', e.message]); } }
        out.append(resRows(rows));
      };
      return [grid];
    },
    infl() {
      const grid = h('div', { class: 'health-grid' }, field('iv', 'Valor', { ph: '1000' }), field('ii', 'Inflação', { ph: '% ao período' }), field('ip', 'Períodos', { ph: '12' }), field('in', 'Rendimento nominal', { ph: '% (opcional)' }));
      paint = () => {
        out.replaceChildren();
        const rows = [];
        if (need('iv', 'ii', 'ip')) {
          const c = fin.correct(num('iv'), num('ii'), num('ip'));
          rows.push(['Valor corrigido', n2(c)], ['Perda de poder de compra', pct((1 - num('iv') / c) * 100, 2)]);
        }
        if (need('in', 'ii')) rows.push(['Rendimento real', pct(fin.realRate(num('in'), num('ii')))]);
        if (rows.length) out.append(resRows(rows));
      };
      return [grid];
    },
  };

  const render = () => {
    out = h('div', { class: 'calc-fin-out', 'aria-live': 'polite' });
    body.replaceChildren(...TOOLS[tool.value](), out);
    paint();
  };
  tool.addEventListener('change', () => { save(); render(); });
  render();
  return [tool, body];
}

// ---------- 📈 Gráficos ----------

export function graphView(env) {
  const st = env.state;
  const g = { lines: ['y = x^2 - 4', 'y = 2*x + 1'], data: '', fit: false, t0: '0', t1: '2π', marks: { roots: true, extrema: true, inters: true }, ...(st.graph || {}) };
  if (env.params?.series) { g.lines = env.params.series; g.view = null; }
  const eng = createEngine({ angle: 'rad' });
  const save = () => env.save({ graph: { ...g, view: undefined } });
  const list = h('div', { class: 'plot-lines' });
  const svgBox = h('div', { class: 'plot-box', tabindex: '0', 'aria-label': t('Gráfico: arraste para mover, roda do mouse para zoom') });
  const info = h('div', { class: 'plot-info small' });
  const errBox = h('div', { class: 'muted small' });
  let view = null;
  let current = [];

  const tVal = (s) => { try { return Number(eng.evaluate(String(s || '0').replace(/π/g, 'pi'))); } catch { return NaN; } };

  function build() {
    errBox.textContent = '';
    const out = [];
    g.lines.forEach((line, i) => {
      const s = parseSeries(line);
      if (!s) return;
      try {
        const p = prepare(eng, s);
        out.push({ prepared: p, color: COLORS[i % COLORS.length], label: line, i });
      } catch (e) {
        errBox.textContent = `⚠️ ${t('Linha')} ${i + 1}: ${String(e.message).replace(/\s*\(char \d+\)/, '')}`;
      }
    });
    const pts = parseData(g.data);
    if (pts.length) {
      const fit = g.fit ? linearFit(pts) : null;
      out.push({ prepared: { type: 'data', points: pts, fit }, color: COLORS[(g.lines.length) % COLORS.length], label: t('Dados'), i: 'd', fit });
    }
    return out;
  }

  function draw(reset = false) {
    current = build();
    const t0 = tVal(g.t0);
    const t1 = tVal(g.t1);
    if (!view || reset) view = autoView(current.map((s) => s.prepared), { x0: -10, x1: 10, t0: Number.isFinite(t0) ? t0 : 0, t1: Number.isFinite(t1) ? t1 : 2 * Math.PI });
    else { view.t0 = Number.isFinite(t0) ? t0 : 0; view.t1 = Number.isFinite(t1) ? t1 : 2 * Math.PI; }
    const marks = analyze(current.map((s) => s.prepared), view);
    const show = { roots: g.marks.roots ? marks.roots : [], extrema: g.marks.extrema ? marks.extrema : [], inters: g.marks.inters ? marks.inters : [] };
    const cs = getComputedStyle(document.body);
    const col = (v, d) => cs.getPropertyValue(v).trim() || d;
    const w = Math.max(320, Math.round(svgBox.clientWidth || 800));
    const hh = Math.round(env.compact ? w * 0.7 : Math.min(560, w * 0.62));
    const svg = toSVG(current.map((s) => ({ ...s, prepared: s.prepared })), view, { w, h: hh, marks: show, theme: { bg: 'transparent', grid: col('--border', '#ddd'), axis: col('--text-3', '#666'), text: col('--text-3', '#666') } });
    // SVG gerado aqui (textos escapados em toSVG), lido como XML e não como HTML
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    svgBox.replaceChildren(document.importNode(doc.documentElement, true));
    svgBox.dataset.w = w;
    svgBox.dataset.h = hh;
    lastMarks = show;
    const L = (q) => `(${fmtSci(q.x, 6)}; ${fmtSci(q.y, 6)})`;
    const items = [
      ...show.roots.map((q) => [current.find((s) => s.i === q.i)?.color, `${t('Raiz')} x = ${fmtSci(q.x, 6)}`]),
      ...show.extrema.map((q) => [current.find((s) => s.i === q.i)?.color, `${t(q.kind === 'max' ? 'Máximo' : 'Mínimo')} ${L(q)}`]),
      ...show.inters.map((q) => ['var(--text)', `${t('Intersecção')} ${L(q)}`]),
    ];
    const fitS = current.find((s) => s.fit);
    info.replaceChildren(
      ...(fitS ? [h('div', {}, `📉 ${t('Reta ajustada')}: y = ${fmtSci(fitS.fit.a, 6)}·x ${fitS.fit.b < 0 ? '−' : '+'} ${fmtSci(Math.abs(fitS.fit.b), 6)}  (R² = ${fmtSci(fitS.fit.r2, 4)})`)] : []),
      ...items.slice(0, env.compact ? 6 : 40).map(([c, txt]) => h('span', { class: 'plot-pt' }, h('i', { style: `background:${c}` }), txt)));
  }
  let lastMarks = null;

  function paintLines() {
    list.replaceChildren(...g.lines.map((line, i) => {
      const inp = h('input', { type: 'text', value: line, class: 'plot-in', placeholder: t('y = sin(x) · r = 1 + cos(θ) · (cos(t), sin(t))'), spellcheck: false, autocomplete: 'off', 'aria-label': `${t('Função')} ${i + 1}` });
      let tm;
      inp.addEventListener('input', () => { g.lines[i] = inp.value; save(); clearTimeout(tm); tm = setTimeout(() => draw(), 300); });
      return h('div', { class: 'plot-line' }, h('i', { class: 'plot-dot', style: `background:${COLORS[i % COLORS.length]}` }), inp,
        h('button', { type: 'button', class: 'icon-btn', title: t('Tirar'), 'aria-label': t('Tirar'), onclick: () => { g.lines.splice(i, 1); save(); paintLines(); draw(); } }, '✕'));
    }), h('div', { class: 'row' },
      h('button', { type: 'button', class: 'chip', onclick: () => { g.lines.push(''); save(); paintLines(); list.querySelectorAll('.plot-in')[g.lines.length - 1]?.focus(); } }, `＋ ${t('Função')}`),
      ...[['y = sin(x)', 'seno'], ['r = 2*sin(4θ)', 'rosácea (polar)'], ['(16*sin(t)^3, 13*cos(t) - 5*cos(2t) - 2*cos(3t) - cos(4t))', 'coração (paramétrica)']].map(([ex, l]) =>
        h('button', { type: 'button', class: 'chip ghost', title: ex, onclick: () => { g.lines.push(ex); save(); paintLines(); draw(true); } }, t(l)))));
  }

  // dados colados
  const data = h('textarea', { rows: env.compact ? 2 : 4, class: 'calc-ta', placeholder: t('Pontos: um por linha, "x y" ou "x;y" (cole de uma planilha). Uma coluna só vira 1, 2, 3…'), 'aria-label': t('Dados') });
  data.value = g.data || '';
  let dtm;
  data.addEventListener('input', () => { g.data = data.value; save(); clearTimeout(dtm); dtm = setTimeout(() => draw(true), 400); });
  const fitBox = h('input', { type: 'checkbox', checked: !!g.fit, onchange: (e) => { g.fit = e.target.checked; save(); draw(); } });
  const tFrom = h('input', { type: 'text', value: g.t0, class: 'plot-t', 'aria-label': t('t de'), onchange: (e) => { g.t0 = e.target.value; save(); draw(true); } });
  const tTo = h('input', { type: 'text', value: g.t1, class: 'plot-t', 'aria-label': t('t até'), onchange: (e) => { g.t1 = e.target.value; save(); draw(true); } });
  const markBox = (k, l) => h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: !!g.marks[k], onchange: (e) => { g.marks[k] = e.target.checked; save(); draw(); } }), ' ', t(l));

  // zoom e arrasto
  const zoom = (f, cx = 0.5, cy = 0.5) => {
    if (!view) return;
    const x = view.x0 + (view.x1 - view.x0) * cx;
    const y = view.y1 - (view.y1 - view.y0) * cy;
    view = { ...view, x0: x - (x - view.x0) * f, x1: x + (view.x1 - x) * f, y0: y - (y - view.y0) * f, y1: y + (view.y1 - y) * f };
    draw();
  };
  svgBox.addEventListener('wheel', (e) => { e.preventDefault(); const r = svgBox.getBoundingClientRect(); zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, (e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); }, { passive: false });
  let drag = null;
  svgBox.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY, v: { ...view } }; svgBox.setPointerCapture(e.pointerId); });
  svgBox.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const r = svgBox.getBoundingClientRect();
    const dx = (e.clientX - drag.x) / r.width * (drag.v.x1 - drag.v.x0);
    const dy = (e.clientY - drag.y) / r.height * (drag.v.y1 - drag.v.y0);
    view = { ...drag.v, x0: drag.v.x0 - dx, x1: drag.v.x1 - dx, y0: drag.v.y0 + dy, y1: drag.v.y1 + dy };
    cancelAnimationFrame(drag.raf);
    drag.raf = requestAnimationFrame(() => draw());
  });
  svgBox.addEventListener('pointerup', () => { drag = null; });
  svgBox.addEventListener('keydown', (e) => {
    if (!view) return;
    const sx = (view.x1 - view.x0) * 0.1;
    const sy = (view.y1 - view.y0) * 0.1;
    const mv = { ArrowLeft: [-sx, 0], ArrowRight: [sx, 0], ArrowUp: [0, sy], ArrowDown: [0, -sy] }[e.key];
    if (mv) { e.preventDefault(); view = { ...view, x0: view.x0 + mv[0], x1: view.x1 + mv[0], y0: view.y0 + mv[1], y1: view.y1 + mv[1] }; draw(); }
    if (e.key === '+' || e.key === '=') zoom(1 / 1.25);
    if (e.key === '-') zoom(1.25);
  });

  // exportar
  const exportSvg = () => toSVG(current, view, { w: 1200, h: 750, marks: lastMarks });
  const toPng = () => new Promise((res, rej) => {
    const img = new Image();
    const url = URL.createObjectURL(new Blob([exportSvg()], { type: 'image/svg+xml' }));
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = 2400; c.height = 1500;
      const g2 = c.getContext('2d');
      g2.drawImage(img, 0, 0, 2400, 1500);
      URL.revokeObjectURL(url);
      c.toBlob((b) => (b ? res(b) : rej(new Error('PNG'))), 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); rej(new Error(t('Não deu para gerar a imagem.'))); };
    img.src = url;
  });
  const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');
  const exp = h('div', { class: 'row plot-export' },
    h('button', { type: 'button', class: 'chip', onclick: async () => { try { download(`grafico-${stamp()}.png`, await toPng()); } catch (e) { env.toast(e.message); } } }, '⬇️ PNG'),
    h('button', { type: 'button', class: 'chip', onclick: () => download(`grafico-${stamp()}.svg`, exportSvg(), 'image/svg+xml') }, '⬇️ SVG'),
    h('button', { type: 'button', class: 'chip', onclick: () => download(`grafico-${stamp()}.csv`, toCSV(current, view, 400), 'text/csv') }, `⬇️ ${t('Pontos (CSV)')}`));
  const ctrls = h('div', { class: 'row plot-ctrls' },
    h('button', { type: 'button', class: 'chip', title: t('Aproximar'), onclick: () => zoom(1 / 1.25) }, '＋'),
    h('button', { type: 'button', class: 'chip', title: t('Afastar'), onclick: () => zoom(1.25) }, '－'),
    h('button', { type: 'button', class: 'chip', onclick: () => draw(true) }, `⟲ ${t('Ajustar')}`),
    h('span', { class: 'grow' }), markBox('roots', 'Raízes'), markBox('extrema', 'Máx./mín.'), markBox('inters', 'Intersecções'));

  paintLines();
  // redesenha quando a largura muda de verdade (com pausa, para a barra de rolagem não criar um vaivém)
  let roT;
  const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => {
    clearTimeout(roT);
    roT = setTimeout(() => { if (svgBox.isConnected && Math.abs((svgBox.clientWidth || 0) - (+svgBox.dataset.w || 0)) > 24) draw(); }, 200);
  }) : null;
  setTimeout(() => { draw(!g.view); ro?.observe(svgBox); });
  return [h('div', { class: 'plot-wrap' + (env.compact ? ' compact' : '') },
    h('div', { class: 'plot-side' }, list, errBox,
      h('details', { class: 'plot-more', open: !!(g.data || !env.compact) }, h('summary', {}, t('Dados e intervalo de t')),
        data, h('label', { class: 'chk' }, fitBox, ' ', t('Reta de ajuste (mínimos quadrados)')),
        h('div', { class: 'row small' }, t('t (paramétricas e polares) de'), tFrom, t('até'), tTo)),
      h('details', { class: 'muted small' }, h('summary', {}, t('Como escrever')),
        h('div', {}, t('Função: y = x^2 - 3 · sin(x) · e^(-x/5)*cos(3x) (ângulos em radianos)'), h('br'), t('Polar: r = 1 + cos(θ) (use θ ou t)'), h('br'), t('Paramétrica: (cos(t), sin(t)) ou x = t; y = t^2')))),
    h('div', { class: 'plot-main' }, ctrls, svgBox, info, exp))];
}

// ---------- 🧠 Livre ----------

export function freeView(env) {
  const st = env.state;
  const settings = env.getSettings();
  if (!isConfigured(settings, 'chat')) {
    const why = whyNotConfigured(settings, 'chat');
    return [h('div', { class: 'calc-free-off' },
      h('p', {}, `🧠 ${t('O modo Livre usa a sua IA para montar as contas a partir do que você descrever, e a calculadora faz os números.')}`),
      h('p', { class: 'muted small' }, `⚠️ ${t('A IA está desligada ou sem configurar.')}${why ? ` ${t(why)}` : ''}`),
      h('a', { class: 'chip', href: chrome.runtime.getURL('src/options.html#ia'), target: '_blank' }, `⚙️ ${t('Configurar a IA')}`))];
  }
  const q = h('textarea', { rows: env.compact ? 3 : 4, class: 'calc-ta', placeholder: t('Descreva o que quer calcular. Ex.: financiamento de 300 mil em 30 anos a 10% ao ano pelo SAC: quanto é a 1ª parcela e o total pago?'), 'aria-label': t('Pergunta') });
  q.value = st.freeQ || '';
  q.addEventListener('input', () => env.save({ freeQ: q.value }));
  const chip = modelChip(env.getSettings, 'chat');
  const go = h('button', { type: 'button', class: 'btn primary' }, `🧠 ${t('Calcular')}`);
  const status = h('small', { class: 'muted', 'aria-live': 'polite' });
  const out = h('div', { class: 'calc-free-out' });
  const render = (r) => {
    out.replaceChildren();
    if (r.explicacao) out.append(h('p', {}, r.explicacao));
    if (r.answer) out.append(h('div', { class: 'calc-out calc-free-ans', title: t('Clique para copiar'), onclick: () => copy(`${r.answer.text}${r.unidade ? ` ${r.unidade}` : ''}`, env) }, r.answer.error ? '—' : `= ${r.answer.text}${r.unidade ? ` ${r.unidade}` : ''}`));
    if (r.steps.length) {
      out.append(h('table', { class: 'calc-table calc-steps' }, h('tbody', {}, ...r.steps.map((s) => h('tr', { class: s.error ? 'bad' : '' },
        h('td', {}, s.rotulo, h('br'), h('code', {}, s.expr)), h('td', {}, s.error ? `⚠️ ${s.error}` : s.text))))));
    }
    if (r.grafico) {
      out.append(h('button', { type: 'button', class: 'chip', onclick: () => env.openPage('graficos', { series: r.grafico.series }) }, `📈 ${t('Abrir no gráfico')}`));
    }
    out.append(h('p', { class: 'muted small' }, t('A IA montou as contas; os números foram calculados aqui, no seu computador. Confira as expressões.')));
  };
  if (st.freeLast) { try { render(st.freeLast); } catch { /* resultado antigo em outro formato */ } }
  go.addEventListener('click', async () => {
    go.disabled = true;
    status.textContent = t('Montando as contas…');
    const run = (allowCloudReserve) => solveFree(env.getSettings(), q.value, { override: chip.override(), allowCloudReserve, lang: document.documentElement.lang || 'pt-BR' });
    try {
      let r;
      try { r = await run(false); } catch (e) { if (!confirmReserve(e)) throw e; r = await run(true); }
      const keep = { ...r, steps: r.steps.map(({ value, ...s }) => s), answer: r.answer ? { ...r.answer, value: undefined } : null };
      env.save({ freeLast: keep });
      render(keep);
      status.textContent = '';
    } catch (e) { status.textContent = `⚠️ ${t(e.message)}`; }
    go.disabled = false;
  });
  q.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) go.click(); });
  return [q, h('div', { class: 'row' }, chip.el, h('span', { class: 'grow' }), go), status, out];
}

// ---------- ❤️ Saúde ----------

export function healthView(env) {
  const f = (label, el) => h('label', { class: 'hf' }, h('span', {}, t(label)), el);
  const sexo = h('select', {}, new Option(t('Masculino'), 'm'), new Option(t('Feminino'), 'f'));
  const idade = h('input', { type: 'text', inputmode: 'decimal', placeholder: t('anos') });
  const peso = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'kg' });
  const altura = h('input', { type: 'text', inputmode: 'decimal', placeholder: 'cm' });
  const atv = h('select', {}, ...ACTIVITY.map(([v, l]) => new Option(t(l), v)));
  const res = h('div', { class: 'health-res' });
  const saved = env.state.healthData || {};
  sexo.value = saved.sexo || 'm'; idade.value = saved.idade || ''; peso.value = saved.peso || ''; altura.value = saved.altura || ''; atv.value = saved.atv || '1.2';
  const calc = () => {
    const p = parseNum(peso.value);
    const a = parseNum(altura.value);
    const i = parseNum(idade.value);
    res.replaceChildren();
    env.save({ healthData: { sexo: sexo.value, idade: idade.value, peso: peso.value, altura: altura.value, atv: atv.value } });
    if (!(p > 0)) return;
    const rows = [];
    if (a > 0) { const r = imc(p, a > 3 ? a / 100 : a); rows.push(['IMC', `${fmtNum(r.value, 1)} kg/m²`, r.classe]); }
    if (a > 0 && i > 0) {
      const b = tmb({ sexo: sexo.value, peso: p, alturaCm: a > 3 ? a : a * 100, idade: i });
      rows.push(['Taxa metabólica basal', `${fmtNum(Math.round(b))} kcal/dia`, 'Mifflin-St Jeor']);
      rows.push(['Gasto energético total', `${fmtNum(Math.round(b * +atv.value))} kcal/dia`, `fator de atividade ${String(atv.value).replace('.', ',')}`]);
    }
    rows.push(['Água', `${fmtNum(agua(p) / 1000, 1)} L/dia`, '35 ml por kg']);
    res.append(resRows(rows), h('p', { class: 'muted small' }, t('Estimativas para referência. Não substituem avaliação profissional.')));
  };
  [sexo, idade, peso, altura, atv].forEach((x) => x.addEventListener('input', calc));
  setTimeout(calc);
  return [h('div', { class: 'health-grid' }, f('Sexo', sexo), f('Idade', idade), f('Peso', peso), f('Altura', altura)), f('Atividade física', atv), res];
}

export const VIEWS = { basica: basicView, cientifica: sciView, financeira: finView, graficos: graphView, livre: freeView, saude: healthView };
