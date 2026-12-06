// Widget de Finanças (0.9.7.9): seções escolhidas, ordem e as contas de cada uma.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SECTIONS, DEFAULT_WIDGET, sanitizeWidget, moveSection, toggleSection, topCategories, recentTx, accountBalances, cardStatus, monthForecast } from '../../src/lib/finance/widget-sections.js';
import { emptyFinance, sanitizeFinance, makeTx } from '../../src/lib/finance/model.js';
import { sanitizeFinancePrefs } from '../../src/lib/finance/prefs.js';

test('seções: padrão, limpeza, ordem e liga/desliga', () => {
  assert.equal(DEFAULT_WIDGET.length, SECTIONS.length);
  assert.deepEqual(DEFAULT_WIDGET.filter((s) => !s.on).map((s) => s.id), ['series', 'forecast']);
  const w = sanitizeWidget([{ id: 'bills', on: false }, 'recent', { id: 'xxx' }, { id: 'bills' }]);
  assert.deepEqual(w.slice(0, 2), [{ id: 'bills', on: false }, { id: 'recent', on: true }]);
  assert.equal(w.length, SECTIONS.length, 'as que faltam entram no fim');
  assert.equal(moveSection(w, 'recent', -1)[0].id, 'recent');
  assert.equal(moveSection(w, 'bills', -1)[0].id, 'bills', 'a primeira não sobe');
  assert.equal(toggleSection(w, 'bills', true)[0].on, true);
  assert.deepEqual(sanitizeFinancePrefs({}).widget, DEFAULT_WIDGET);
});

test('contas: saldos, cartões, categorias, últimos e previsão', () => {
  let fin = sanitizeFinance({ ...emptyFinance(), cards: [{ id: 'c1', name: 'Nu', limit: 100000, closeDay: 25, dueDay: 5, account: 'acc-main' }],
    bills: [{ id: 'b1', name: 'Luz', amount: 15000, every: 'month', day: 28, active: true }] });
  const add = (x) => { fin = { ...fin, tx: [...fin.tx, ...makeTx(fin, x)] }; };
  add({ date: '2026-12-02', amount: 500000, desc: 'Salário', cat: 'salario', kind: 'entrada', account: 'acc-main' });
  add({ date: '2026-12-03', amount: 20000, desc: 'Mercado', cat: 'mercado', kind: 'saida', account: 'acc-main', source: 'celular' });
  add({ date: '2026-12-04', amount: 30000, desc: 'Tênis', cat: 'compras', kind: 'saida', card: 'c1' });
  const b = accountBalances(fin, '2026-12-10');
  assert.equal(b.total, 480000, 'compra no cartão não mexe no saldo');
  const c = cardStatus(fin, '2026-12-10')[0];
  assert.equal(c.used, 30000);
  assert.equal(c.invoice.total, 30000);
  const top = topCategories({ mercado: 20000, compras: 30000, x: 0 });
  assert.deepEqual(top.map((t) => t.cat), ['compras', 'mercado']);
  assert.equal(top[0].frac, 1);
  assert.equal(recentTx(fin, 2)[0].desc, 'Tênis');
  const f = monthForecast(fin, '2026-12-10');
  assert.equal(f.now, 480000);
  assert.equal(f.bills, 45000, 'a luz deste mês e as 2 atrasadas (também saem do saldo)');
  assert.equal(f.end, f.now - f.bills - f.invoices);
});
