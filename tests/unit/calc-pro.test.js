// Calculadora 0.9.3.8: motor científico, matemática financeira, gráficos e modo Livre (sem IA de verdade).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine, formatValue, toMathExpr, stats, bases, parseList, fmtSci } from '../../src/lib/calc-engine.js';
import * as fin from '../../src/lib/calc-fin.js';
import { parseSeries, parseData, prepare, autoView, analyze, toSVG, toCSV, linearFit, niceStep } from '../../src/lib/plot.js';
import { runPlan, freePrompt } from '../../src/lib/calc-free.js';

const ev = (e, s) => formatValue(e.evaluate(s)).text;
const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test('científica: escrita brasileira, graus/radianos, log e ln', () => {
  const e = createEngine();
  assert.equal(toMathExpr('3,5*2'), '3.5*2');
  assert.equal(toMathExpr('nCr(5,2)'), 'nCr(5,2)', 'vírgula dentro de parênteses separa argumentos');
  assert.equal(ev(e, '3,5 × 2'), '7');
  assert.equal(ev(e, 'sen(30)'), '0,5');
  assert.equal(ev(e, 'asin(0.5)'), '30');
  assert.equal(ev(e, '√16 + 2²'), '8');
  assert.equal(ev(e, 'log(1000)'), '3');
  assert.equal(ev(e, 'ln(e)'), '1');
  assert.equal(ev(e, 'log(8, 2)'), '3');
  e.setAngle('rad');
  assert.equal(ev(e, 'sin(pi/2)'), '1');
  e.setAngle('grad');
  near(e.evaluate('sin(100)'), 1);
});

test('científica: fatorial, arranjo, combinação, Ans, memória e funções', () => {
  const e = createEngine();
  assert.equal(ev(e, '5!'), '120');
  assert.equal(ev(e, 'nPr(5, 2)'), '20');
  assert.equal(ev(e, 'nCr(5, 2)'), '10');
  e.evaluate('2+3');
  assert.equal(ev(e, 'Ans*2'), '10');
  e.memAdd(4); e.memAdd(1, -1);
  assert.equal(e.memory, 3);
  assert.equal(ev(e, 'M + 1'), '4');
  assert.match(String(e.evaluate('f(x) = x^2 + 1')), /Função f definida/);
  assert.equal(ev(e, 'f(3)'), '10');
});

test('científica: complexos, matrizes, unidades, bases e notação', () => {
  const e = createEngine();
  assert.equal(ev(e, 'sqrt(-4)'), '2i');
  assert.equal(ev(e, '(2+3i)*(1-i)'), '5 + i');
  assert.equal(ev(e, 'det([1,2;3,4])'), '−2');
  const inv = formatValue(e.evaluate('inv([1,2;3,4])'));
  assert.equal(inv.kind, 'matrix');
  assert.deepEqual(inv.rows, [['−2', '1'], ['1,5', '−0,5']]);
  assert.equal(ev(e, '2 inch to cm'), '5,08 cm');
  assert.equal(ev(e, '0xff + 1'), '256');
  assert.equal(fmtSci(3e20), '3 × 10^20');
  assert.equal(fmtSci(1234567.5), '1.234.567,5');
  assert.deepEqual(bases('ff', 16), { dec: '255', hex: 'FF', oct: '377', bin: '11111111' });
  assert.throws(() => bases('12', 2), /não existe na base 2/);
});

test('estatística de números colados', () => {
  assert.deepEqual(parseList('7,5 8\n9,2; 6'), [7.5, 8, 9.2, 6]);
  const s = stats('1 2 3 4 4');
  assert.equal(s.n, 5);
  near(s.mean, 2.8);
  assert.equal(s.median, 3);
  assert.deepEqual(s.mode, [4]);
  near(s.sdS, 1.3038404810);
  near(s.sdP, 1.1661903790);
});

test('financeira: HP 12C resolve qualquer um dos cinco', () => {
  const p = fin.tvm({ n: 12, i: 1, pv: 1000, fv: 0 }).pmt;
  near(p, -88.84878868, 1e-6);
  near(fin.tvm({ n: 12, i: 1, pmt: p, fv: 0 }).pv, 1000, 1e-6);
  near(fin.tvm({ i: 1, pv: 1000, pmt: p, fv: 0 }).n, 12, 1e-6);
  near(fin.tvm({ n: 12, pv: 1000, pmt: p, fv: 0 }).i, 1, 1e-6);
  near(fin.tvm({ n: 10, i: 10, pv: -100, pmt: 0 }).fv, 259.37424601, 1e-6);
  const beg = fin.tvm({ n: 12, i: 1, pv: 1000, fv: 0, begin: true }).pmt;
  near(beg, p / 1.01, 1e-6);
  assert.throws(() => fin.tvm({ n: 1, i: 1 }), /quatro dos cinco/);
});

test('financeira: SAC e Price, VPL, TIR, taxas, descontos, preço e inflação', () => {
  const price = fin.amortization({ principal: 10000, ratePct: 1, n: 12, system: 'price' });
  near(price.rows[0].parcela, 888.4878868, 1e-6);
  near(price.rows.at(-1).saldo, 0);
  near(price.total.amortizacao, 10000, 1e-6);
  const sac = fin.amortization({ principal: 12000, ratePct: 1, n: 12, system: 'sac' });
  near(sac.rows[0].parcela, 1120);
  near(sac.rows[11].parcela, 1010);
  near(sac.total.juros, 780);
  near(fin.npv(10, [-1000, 500, 600]), -49.58677686, 1e-6);
  near(fin.irr([-1000, 500, 600]), 6.39410298, 1e-6);
  assert.throws(() => fin.irr([100, 200]), /negativo/);
  near(fin.payback([-1000, 400, 400, 400]), 2.5);
  near(fin.equivRate(1, 1, 12), 12.68250301, 1e-6);
  near(fin.nominalToEffective(12, 12), 12.68250301, 1e-6);
  near(fin.effectiveToNominal(12.68250301, 12), 12, 1e-6);
  near(fin.discount(1000, 2, 3, 'comercial').desconto, 60);
  near(fin.discount(1000, 2, 3, 'racional').atual, 1000 / 1.06);
  near(fin.priceByMarkup(50, 100), 100);
  near(fin.priceByMargin(50, 50), 100);
  near(fin.markupToMargin(100), 50);
  near(fin.realRate(10, 5), 4.76190476, 1e-6);
  near(fin.correct(100, [1, 2]), 103.02);
});

test('as funções financeiras funcionam dentro das expressões', () => {
  const e = createEngine();
  near(e.evaluate('pmt(1, 12, 1000)'), -88.84878868, 1e-6);
  near(e.evaluate('vpl(10, [-1000, 500, 600])'), -49.58677686, 1e-6);
  near(e.evaluate('tir([-1000, 500, 600])'), 6.39410298, 1e-6);
  near(e.evaluate('sac1(12000, 1, 12)'), 1120);
});

test('gráficos: tipos de linha, dados, análise e exportação', () => {
  assert.deepEqual(['y = x^2', 'f(x) = 2x', 'r = 1 + cos(θ)', '(cos(t), sin(t))', 'x = t; y = t^2', 'sin(x)', ''].map((l) => parseSeries(l)?.type ?? null),
    ['fx', 'fx', 'polar', 'param', 'param', 'fx', null]);
  const e = createEngine({ angle: 'rad' });
  const ps = ['y = x^2 - 4', 'y = 2*x + 1'].map((l) => prepare(e, parseSeries(l)));
  const v = autoView(ps);
  assert.equal(v.x0, -10);
  const a = analyze(ps, v);
  assert.deepEqual(a.roots.map((q) => Math.round(q.x * 1000) / 1000), [-2, 2, -0.5]);
  assert.equal(a.extrema.length, 1);
  assert.equal(a.extrema[0].kind, 'min');
  near(a.inters[0].x, 1 - Math.sqrt(6), 1e-6);
  const svg = toSVG(ps.map((p, i) => ({ prepared: p, color: '#f00', label: `s${i}` })), v, { marks: a });
  assert.match(svg, /^<svg [^>]*xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, /Raiz: x = 2/);
  assert.match(toCSV([{ prepared: ps[0], label: 'a' }], v, 4), /^serie;x;y\n"a";-10;96\n/);
  const pts = parseData('1 2\n2 4,1\n3;6\n4\t8');
  assert.equal(pts.length, 4);
  near(linearFit(pts).a, 1.99);
  assert.equal(niceStep(20), 2);
  // polar e paramétrica rendem pontos
  const pol = prepare(e, parseSeries('r = 1'));
  const vv = autoView([pol]);
  assert.ok(vv.x0 <= -1 && vv.x1 >= 1);
});

test('modo Livre: a IA só monta, o motor calcula, e erro num passo não derruba os outros', () => {
  const p = freePrompt('quanto rende 1000 a 1% ao mês por 12 meses?');
  assert.match(p.system, /SOMENTE com JSON/);
  assert.match(p.system, /NÃO calcule/);
  const r = runPlan({
    explicacao: 'Juros compostos.',
    passos: [
      { nome: 'montante', rotulo: 'Montante', expr: '1000 * (1 + 0.01)^12' },
      { nome: 'juros', rotulo: 'Juros', expr: 'montante - 1000' },
      { nome: 'ruim', rotulo: 'Erro', expr: '1 +* 2' },
    ],
    resposta: 'juros', unidade: 'R$', grafico: { series: ['y = 1000*1.01^x'], x: [0, 24] }, aba: 'financeira',
  });
  assert.equal(r.answer.nome, 'juros');
  assert.equal(r.answer.text, '126,825030132');
  assert.ok(r.steps[2].error);
  assert.deepEqual(r.grafico, { series: ['y = 1000*1.01^x'], x: [0, 24] });
  assert.equal(r.aba, 'financeira');
  assert.equal(runPlan({ passos: 'x' }).steps.length, 0);
});
