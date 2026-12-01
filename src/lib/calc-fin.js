// Matemática financeira da Calculadora (aba 💰 Financeira e funções do modo Livre). Sem tela, sem rede.
// Taxas em PORCENTAGEM por período (1 = 1%). Convenção de sinais da HP 12C: dinheiro que sai é negativo,
// dinheiro que entra é positivo; PV + PMT·fator + FV·desconto = 0.

const EPS = 1e-12;
const r = (pct) => Number(pct) / 100;
const num = (v, name) => {
  const n = Number(v);
  if (!Number.isFinite(n)) throw new Error(`Valor inválido: ${name}`);
  return n;
};

/** Valor presente de uma série: fator a juros i (decimal), n períodos, antecipada (begin) ou postecipada. */
function annuity(i, n, begin) {
  if (Math.abs(i) < EPS) return n;
  return (1 + i * (begin ? 1 : 0)) * (1 - (1 + i) ** -n) / i;
}

/** Equação da HP 12C. Zero quando os cinco valores batem. */
function tvmEq({ n, i, pv, pmt, fv, begin }) {
  return pv + pmt * annuity(i, n, begin) + fv * (1 + i) ** -n;
}

/**
 * Resolve o que estiver faltando (null/undefined) entre n, i (% por período), pv, pmt e fv.
 * Ex.: tvm({ n: 360, i: 0.8, pv: 300000, fv: 0 }) → { pmt: -2228.94... }.
 */
export function tvm({ n = null, i = null, pv = null, pmt = null, fv = null, begin = false } = {}) {
  const vals = { n, i, pv, pmt, fv };
  const missing = Object.keys(vals).filter((k) => vals[k] === null || vals[k] === undefined || vals[k] === '');
  if (missing.length !== 1) throw new Error('Preencha quatro dos cinco valores (n, i, PV, PMT, FV) e deixe vazio o que quer descobrir.');
  const k = missing[0];
  const v = {};
  for (const [kk, x] of Object.entries(vals)) if (kk !== k) v[kk] = num(x, kk);
  const id = v.i !== undefined ? r(v.i) : 0;
  if (k === 'pv') return { pv: -(v.pmt * annuity(id, v.n, begin) + v.fv * (1 + id) ** -v.n) };
  if (k === 'fv') return { fv: -(v.pv + v.pmt * annuity(id, v.n, begin)) * (1 + id) ** v.n };
  if (k === 'pmt') {
    const a = annuity(id, v.n, begin);
    if (Math.abs(a) < EPS) throw new Error('Não há parcela possível com esses valores.');
    return { pmt: -(v.pv + v.fv * (1 + id) ** -v.n) / a };
  }
  if (k === 'n') {
    if (Math.abs(id) < EPS) {
      if (Math.abs(v.pmt) < EPS) throw new Error('Com juros zero, a parcela não pode ser zero.');
      return { n: -(v.pv + v.fv) / v.pmt };
    }
    // (pv·i + pmt·(1+i·b))·(1+i)^n = -(fv·i - pmt·(1+i·b))  →  isola n
    const p = v.pmt * (1 + id * (begin ? 1 : 0));
    const num1 = p - v.fv * id;
    const den = p + v.pv * id;
    if (num1 / den <= 0) throw new Error('Esses valores nunca se igualam: confira os sinais (o que sai é negativo).');
    return { n: Math.log(num1 / den) / Math.log(1 + id) };
  }
  // taxa: busca numérica
  const f = (x) => tvmEq({ ...v, i: x, begin });
  const rate = solveRate(f);
  if (rate === null) throw new Error('Não encontrei uma taxa para esses valores: confira os sinais (o que sai é negativo).');
  return { i: rate * 100 };
}

/** Raiz de f em taxas de -99% a 1000%: varredura para achar troca de sinal e bissecção. */
function solveRate(f) {
  const grid = [-0.99, -0.9, -0.5, -0.2, -0.1, -0.05, -0.01, 0, 1e-6, 0.001, 0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10];
  let prev = grid[0];
  let fp = f(prev);
  for (const x of grid.slice(1)) {
    const fx = f(x);
    if (Number.isFinite(fp) && Number.isFinite(fx) && Math.sign(fp) !== Math.sign(fx)) return bisect(f, prev, x);
    if (fx === 0) return x;
    prev = x;
    fp = fx;
  }
  return null;
}

function bisect(f, a, b, it = 200) {
  let fa = f(a);
  for (let k = 0; k < it; k++) {
    const m = (a + b) / 2;
    const fm = f(m);
    if (Math.abs(fm) < 1e-10 || (b - a) / 2 < 1e-14) return m;
    if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
  }
  return (a + b) / 2;
}

/** Atalhos estilo planilha (positivos para quem recebe o empréstimo): parcela, valor futuro, presente, prazo, taxa. */
export const pmt = (iPct, n, pv, fv = 0, begin = 0) => tvm({ n, i: iPct, pv, fv, begin: !!begin }).pmt;
export const fv = (iPct, n, pmtV, pv = 0, begin = 0) => tvm({ n, i: iPct, pv, pmt: pmtV, begin: !!begin }).fv;
export const pv = (iPct, n, pmtV, fvV = 0, begin = 0) => tvm({ n, i: iPct, pmt: pmtV, fv: fvV, begin: !!begin }).pv;
export const nper = (iPct, pmtV, pvV, fvV = 0, begin = 0) => tvm({ i: iPct, pmt: pmtV, pv: pvV, fv: fvV, begin: !!begin }).n;
export const rate = (n, pmtV, pvV, fvV = 0, begin = 0) => tvm({ n, pmt: pmtV, pv: pvV, fv: fvV, begin: !!begin }).i;

/**
 * Tabela de amortização. system: 'price' (parcelas iguais) ou 'sac' (amortização constante).
 * Retorna { rows: [{ k, parcela, juros, amortizacao, saldo }], total: { parcela, juros, amortizacao } }.
 */
export function amortization({ principal, ratePct, n, system = 'price' }) {
  const P = num(principal, 'valor');
  const i = r(num(ratePct, 'taxa'));
  const N = Math.round(num(n, 'prazo'));
  if (!(P > 0)) throw new Error('O valor financiado precisa ser maior que zero.');
  if (!(N >= 1 && N <= 1200)) throw new Error('O prazo precisa ficar entre 1 e 1200 parcelas.');
  if (i < 0) throw new Error('A taxa não pode ser negativa.');
  const rows = [];
  let saldo = P;
  const fixa = system === 'price' ? (i ? P * i / (1 - (1 + i) ** -N) : P / N) : 0;
  const amortSac = P / N;
  for (let k = 1; k <= N; k++) {
    const juros = saldo * i;
    let amort = system === 'price' ? fixa - juros : amortSac;
    if (k === N) amort = saldo; // fecha centavos de arredondamento
    const parcela = amort + juros;
    saldo = Math.max(0, saldo - amort);
    rows.push({ k, parcela, juros, amortizacao: amort, saldo });
  }
  const total = rows.reduce((a, x) => ({ parcela: a.parcela + x.parcela, juros: a.juros + x.juros, amortizacao: a.amortizacao + x.amortizacao }), { parcela: 0, juros: 0, amortizacao: 0 });
  return { rows, total };
}

/** Primeira parcela de cada sistema (útil no modo Livre). */
export const sacFirst = (P, iPct, n) => amortization({ principal: P, ratePct: iPct, n, system: 'sac' }).rows[0].parcela;
export const sacTotal = (P, iPct, n) => amortization({ principal: P, ratePct: iPct, n, system: 'sac' }).total.parcela;
export const priceTotal = (P, iPct, n) => amortization({ principal: P, ratePct: iPct, n, system: 'price' }).total.parcela;

/** Valor presente líquido. flows[0] é o momento zero (normalmente negativo: o investimento). */
export function npv(ratePct, flows) {
  const i = r(ratePct);
  return toList(flows).reduce((a, c, t) => a + c / (1 + i) ** t, 0);
}

/** Taxa interna de retorno (% por período) ou null se não houver. */
export function irr(flows) {
  const list = toList(flows);
  if (!list.some((x) => x < 0) || !list.some((x) => x > 0)) throw new Error('A TIR precisa de ao menos um valor negativo (investimento) e um positivo (retorno).');
  const x = solveRate((i) => list.reduce((a, c, t) => a + c / (1 + i) ** t, 0));
  if (x === null) throw new Error('Não encontrei uma TIR para esse fluxo.');
  return x * 100;
}

/** Payback simples: em que período o acumulado fica positivo (fracionado), ou null. */
export function payback(flows) {
  const list = toList(flows);
  let acc = 0;
  for (let t = 0; t < list.length; t++) {
    const before = acc;
    acc += list[t];
    if (t > 0 && before < 0 && acc >= 0) return t - 1 + -before / list[t];
  }
  return null;
}

function toList(flows) {
  const a = Array.isArray(flows) ? flows : typeof flows?.toArray === 'function' ? flows.toArray() : [];
  return a.flat(Infinity).map((x, k) => num(x, `fluxo ${k}`));
}

/** Taxa equivalente: de uma taxa efetiva por `from` períodos para `to` (ex.: mensal→anual: from 1, to 12). */
export const equivRate = (ratePct, from = 1, to = 12) => ((1 + r(ratePct)) ** (to / from) - 1) * 100;
/** Taxa nominal anual capitalizada m vezes por ano → efetiva anual. */
export const nominalToEffective = (nominalPct, m = 12) => ((1 + r(nominalPct) / m) ** m - 1) * 100;
/** Efetiva anual → nominal anual capitalizada m vezes. */
export const effectiveToNominal = (effPct, m = 12) => ((1 + r(effPct)) ** (1 / m) - 1) * m * 100;

/** Juros simples e compostos: montante e juros. */
export const simpleInterest = (C, iPct, n) => { const j = C * r(iPct) * n; return { juros: j, montante: C + j }; };
export const compoundInterest = (C, iPct, n) => { const m = C * (1 + r(iPct)) ** n; return { juros: m - C, montante: m }; };

/** Descontos de um título de valor N, n períodos antes do vencimento. */
export function discount(N, iPct, n, kind = 'comercial') {
  const i = r(iPct);
  let atual;
  if (kind === 'comercial') atual = N * (1 - i * n);
  else if (kind === 'racional') atual = N / (1 + i * n);
  else atual = N / (1 + i) ** n; // composto (racional)
  return { desconto: N - atual, atual };
}

/** Preço de venda por markup (sobre o custo) ou por margem (sobre o preço). */
export const priceByMarkup = (custo, markupPct) => custo * (1 + r(markupPct));
export const priceByMargin = (custo, margemPct) => {
  if (margemPct >= 100) throw new Error('A margem precisa ser menor que 100%.');
  return custo / (1 - r(margemPct));
};
export const markupToMargin = (markupPct) => (r(markupPct) / (1 + r(markupPct))) * 100;
export const marginToMarkup = (margemPct) => (r(margemPct) / (1 - r(margemPct))) * 100;

/** Inflação: taxa real (Fisher) e valor corrigido por n períodos de inflação constante ou por uma lista de taxas. */
export const realRate = (nominalPct, inflPct) => ((1 + r(nominalPct)) / (1 + r(inflPct)) - 1) * 100;
export function correct(valor, infl, n = 1) {
  const list = Array.isArray(infl) ? infl : null;
  if (list) return list.reduce((v, x) => v * (1 + r(x)), valor);
  return valor * (1 + r(infl)) ** n;
}

/** Funções expostas às expressões (científica e modo Livre), com nomes em português e em inglês. */
export const FIN_FUNCS = {
  pmt, fv, pv, nper, rate, npv, irr, payback,
  parcela: pmt, vf: fv, vp: pv, prazo: nper, taxa: rate, vpl: npv, tir: irr,
  sac1: sacFirst, sactotal: sacTotal, pricetotal: priceTotal,
  taxaequiv: equivRate, nominalefetiva: nominalToEffective, efetivanominal: effectiveToNominal,
  taxareal: realRate, corrigir: (v, i, n = 1) => correct(v, i, n),
  markup: priceByMarkup, margem: priceByMargin,
};
