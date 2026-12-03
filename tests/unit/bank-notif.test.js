import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseBankNotification as P, bankOf, amountOf, applyPhoneItems, targetFor, sanitizePhoneFin } from '../../src/lib/finance/bank-notif.js';
import { emptyFinance } from '../../src/lib/finance/model.js';

const AT = Date.parse('2026-12-03T15:00:00-03:00');
const n = (pkg, title, text, app = '') => ({ id: Math.random().toString(36).slice(2), pkg, app, title, text, at: AT });
const pick = (r) => r && [r.bank, r.kind, r.amount, r.via, r.desc, r.card4];

test('valor em reais', () => {
  assert.equal(amountOf('Compra de R$ 1.234,56 aprovada'), 123456);
  assert.equal(amountOf('R$45,9'), 4590);
  assert.equal(amountOf('R$ 50'), 5000);
  assert.equal(amountOf('US$ 10,00'), 0);
  assert.equal(amountOf('BRL 12,00'), 1200);
});

test('gastos e recebimentos dos principais bancos', () => {
  const cases = [
    [n('com.nu.production', 'Compra aprovada', 'Compra de R$ 45,90 APROVADA em IFOOD*RESTAURANTE para o cartão com final 1234.'), ['nubank', 'saida', 4590, 'cartao', 'IFOOD*RESTAURANTE', '1234']],
    [n('com.nu.production', 'Transferência recebida', 'Você recebeu uma transferência de R$ 150,00 de Maria Silva.'), ['nubank', 'entrada', 15000, 'ted', 'Maria Silva', '']],
    [n('com.nu.production', 'Pix enviado', 'Você enviou R$ 20,00 para João Souza pelo Pix.'), ['nubank', 'saida', 2000, 'pix', 'João Souza', '']],
    [n('com.itau', 'Itaú', 'Compra aprovada no cartão final 9876 de R$ 89,90 em 03/12 às 10:21 em DROGASIL.'), ['itau', 'saida', 8990, 'cartao', 'DROGASIL', '9876']],
    [n('com.bradesco', 'BRADESCO CARTOES', 'COMPRA APROVADA NO CARTAO FINAL 4321 DE R$ 120,00 EM 03/12/2026 10:00 SUPERMERCADO BH.'), ['bradesco', 'saida', 12000, 'cartao', 'SUPERMERCADO BH', '4321']],
    [n('br.com.intermedium', 'Compra no crédito aprovada!', 'R$ 32,50 em UBER *TRIP.'), ['inter', 'saida', 3250, 'cartao', 'UBER *TRIP', '']],
    [n('com.c6bank.app', 'C6 Bank', 'Compra aprovada no seu cartão final 5555 de R$ 15,00 em PADARIA PAO QUENTE'), ['c6', 'saida', 1500, 'cartao', 'PADARIA PAO QUENTE', '5555']],
    [n('br.com.bb.android', 'BB', 'Compra no débito: R$ 60,00 em POSTO SHELL, cartão final 1111.'), ['bb', 'saida', 6000, 'debito', 'POSTO SHELL', '1111']],
    [n('com.mercadopago.wallet', 'Você recebeu dinheiro', 'Você recebeu R$ 75,00 de Carlos Lima.'), ['mercadopago', 'entrada', 7500, '', 'Carlos Lima', '']],
    [n('com.picpay', 'Pix recebido', 'Você recebeu um Pix de R$ 200,00 de Ana Paula'), ['picpay', 'entrada', 20000, 'pix', 'Ana Paula', '']],
    [n('com.santander.app', 'Santander', 'Santander: compra aprovada de R$ 299,90 no cartão final 2468 em MAGAZINE LUIZA em 3x.'), ['santander', 'saida', 29990, 'cartao', 'MAGAZINE LUIZA', '2468']],
    [n('br.gov.caixa.tem', 'CAIXA', 'Pix enviado: R$ 35,00 para PADARIA DO ZE.'), ['caixa', 'saida', 3500, 'pix', 'PADARIA DO ZE', '']],
    [n('br.com.uol.ps.myaccount', 'PagBank', 'Pagamento de boleto de R$ 180,00 realizado com sucesso.'), ['pagbank', 'saida', 18000, 'boleto', 'Boleto', '']],
    [n('com.algum.banco', 'Pix recebido', 'Você recebeu R$ 10,00 de Fulano', 'Banco Qualquer'), ['outro', 'entrada', 1000, 'pix', 'Fulano', '']],
    [n('br.com.neon', 'Estorno', 'Estorno de R$ 45,90 da compra em LOJA X.'), ['neon', 'entrada', 4590, 'cartao', 'LOJA X', '']],
  ];
  const bad = cases.filter(([inp, exp]) => JSON.stringify(pick(P(inp))) !== JSON.stringify(exp)).map(([inp, exp]) => `${inp.text}\n   got ${JSON.stringify(pick(P(inp)))}\n   exp ${JSON.stringify(exp)}`);
  assert.equal(bad.join('\n'), '');
  assert.equal(P(cases[10][0]).installments, 3);
});

test('não lança o que não é gasto já feito', () => {
  for (const t of [
    'Compra de R$ 45,90 RECUSADA em LOJA. Limite insuficiente.',
    'Sua fatura de R$ 1.200,00 fechou. Vencimento em 10/12.',
    'Seu código de verificação é 123456. Compra de R$ 10,00',
    'Pix agendado de R$ 100,00 para amanhã.',
    'Você tem R$ 5.000,00 de empréstimo pré-aprovado!',
    'Fulano está te cobrando R$ 30,00 pelo Pix.',
    'Seu saldo é R$ 300,00.',
    'Oi! Novidade no app.',
  ]) assert.equal(P(n('com.nu.production', 'Nubank', t)), null, t);
});

test('banco pelo pacote, pelo nome do app ou pelo texto', () => {
  assert.equal(bankOf({ pkg: 'com.itau.iti' }).id, 'itau');
  assert.equal(bankOf({ pkg: 'x.y', app: 'Sicredi' }).id, 'sicredi');
  assert.equal(bankOf({ pkg: 'x.y', app: 'App', text: 'Nubank: compra' }).id, 'nubank');
  assert.equal(bankOf({ pkg: 'x.y', app: 'Coisa' }).id, 'outro');
});

test('lança nas Finanças: cartão do banco, conta, categoria, parcelas, sem repetir', () => {
  const fin = emptyFinance();
  fin.accounts.push({ id: 'acc-nu', name: 'Conta Nubank', kind: 'corrente', initial: 0, archived: false });
  fin.cards.push({ id: 'card-nu', name: 'Nubank', limit: 0, closeDay: 1, dueDay: 8, account: 'acc-nu', archived: false });
  const a = n('com.nu.production', 'Compra aprovada', 'Compra de R$ 45,90 APROVADA em IFOOD para o cartão com final 1234.');
  const b = n('com.nu.production', 'Pix recebido', 'Você recebeu um Pix de R$ 50,00 de Maria.');
  const c = n('com.itau', 'Itaú', 'Compra aprovada no cartão final 9876 de R$ 300,00 em LOJA em 3x.');
  const junk = n('com.nu.production', 'Nubank', 'Novidade!');
  let r = applyPhoneItems(fin, [a, b, c, junk]);
  assert.deepEqual(r.done.length, 4);
  const tx = r.fin.tx;
  assert.equal(tx.find((t) => t.desc === 'IFOOD').card, 'card-nu');
  assert.equal(tx.find((t) => t.desc === 'IFOOD').cat, 'alimentacao');
  assert.equal(tx.find((t) => t.desc === 'Maria').account, 'acc-nu');
  assert.equal(tx.find((t) => t.desc === 'Maria').kind, 'entrada');
  assert.equal(tx.filter((t) => t.desc === 'LOJA').length, 3, 'parcelado em 3x');
  assert.equal(tx.find((t) => t.desc === 'LOJA').account, 'acc-main', 'Itaú sem conta própria vai para a principal');
  assert.ok(tx.every((t) => t.source === 'celular'));
  // de novo (o celular reenviou) e a mesma compra vinda de outra notificação: não repete
  const again = applyPhoneItems(r.fin, [a, { ...a, id: 'outro-id' }]);
  assert.equal(again.fin.tx.length, tx.length);
  assert.deepEqual(again.log.map((l) => l.status), ['repetido', 'repetido']);
  assert.equal(r.log.find((l) => l.id === junk.id).status, 'ignorado');
});

test('mapeamento manual e configuração', () => {
  const fin = emptyFinance();
  fin.accounts.push({ id: 'acc-x', name: 'Minha conta', kind: 'corrente', initial: 0, archived: false });
  const cfg = sanitizePhoneFin({ on: true, map: { inter: { account: 'acc-x' }, 'BAD!': {} } });
  assert.deepEqual(Object.keys(cfg.map), ['inter']);
  assert.deepEqual(targetFor(fin, { bank: 'inter', bankName: 'Inter', kind: 'saida', via: 'pix' }, cfg), { account: 'acc-x' });
  assert.equal(sanitizePhoneFin({ on: false }).on, false);
});
