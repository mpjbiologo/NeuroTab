import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseItemIds, sanitizeOpenFinance, pluggyClient, mapTx, guessLink, itemSummary, syncFrom, pluggyCategory } from '../../src/lib/finance/pluggy.js';

const ID = '3e7f1c2a-1b2c-4d5e-8f90-123456789abc';

test('IDs dos itens colados de qualquer jeito', () => {
  assert.deepEqual(parseItemIds(`Item ID: ${ID.toUpperCase()}\n, ${ID} e outro 11111111-2222-3333-4444-555555555555`), [ID, '11111111-2222-3333-4444-555555555555']);
  assert.deepEqual(parseItemIds('nada aqui'), []);
});

test('configuração limpa', () => {
  const c = sanitizeOpenFinance({ clientId: ' abc ', clientSecret: 'x', items: [{ id: ID, name: 'Nubank', accounts: [{ id: 'acc-1', name: 'Conta', type: 'BANK', balance: 1250 }] }, { id: 'ruim' }], links: { 'acc-1': 'a:acc-main', 'acc-2': 'skip', 'x': 'drop table' }, lastSync: 5 });
  assert.equal(c.clientId, 'abc');
  assert.equal(c.items.length, 1);
  assert.equal(c.items[0].accounts[0].balance, 1250);
  assert.deepEqual(c.links, { 'acc-1': 'a:acc-main', 'acc-2': 'skip' });
  assert.equal(sanitizeOpenFinance(null).auto, true);
});

function fakeFetch(routes) {
  const calls = [];
  const f = async (url, opts = {}) => {
    calls.push({ url, opts });
    const path = url.replace('https://api.pluggy.ai', '');
    for (const [re, fn] of routes) {
      const m = re.exec(path);
      if (m) { const [status, body] = fn(m, opts, calls); return { ok: status < 400, status, json: async () => body }; }
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };
  f.calls = calls;
  return f;
}

test('cliente: chave da API guardada, renovada quando expira, páginas da v2', async () => {
  let keys = 0;
  const store = {};
  const session = { get: async (k) => ({ [k]: store[k] }), set: async (o) => Object.assign(store, o) };
  const f = fakeFetch([
    [/^\/auth$/, (m, o) => (JSON.parse(o.body).clientSecret === 'ok' ? [200, { apiKey: `k${++keys}` }] : [401, {}])],
    [/^\/accounts\?itemId=/, (m, o) => [200, { results: [{ id: 'acc-1', name: 'Conta Nu', type: 'BANK', balance: 100 }] }]],
    [/^\/v2\/transactions\?accountId=acc-1&from=2026-11-01$/, () => [200, { results: [{ id: 't1', date: '2026-10-30T00:00:00Z' }, { id: 't2', date: '2026-11-02T00:00:00Z' }], next: '?accountId=acc-1&after=abc' }]],
    [/^\/v2\/transactions\?accountId=acc-1&after=abc$/, () => [200, { results: [{ id: 't3', date: '2026-11-05T00:00:00Z' }], next: null }]],
  ]);
  let now = 1_000_000;
  const c = pluggyClient({ clientId: 'id', clientSecret: 'ok' }, { fetchImpl: f, session, now: () => now });
  assert.equal((await c.accounts(ID))[0].id, 'acc-1');
  const tx = await c.transactions('acc-1', '2026-11-01');
  assert.deepEqual(tx.map((t) => t.id), ['t2', 't3'], 'filtra pela data e segue o cursor');
  assert.equal(keys, 1, 'uma chave para várias chamadas');
  assert.equal(f.calls.filter((c) => c.opts.headers?.['X-API-KEY'] === 'k1').length, 3);
  now += 3 * 3600e3;
  await c.accounts(ID);
  assert.equal(keys, 2, 'renova depois de 2 h');
  // segredo errado
  const bad = pluggyClient({ clientId: 'id', clientSecret: 'no' }, { fetchImpl: f, session: null });
  await assert.rejects(bad.accounts(ID), /recusou o client_id/);
});

test('transações da Pluggy viram lançamentos', () => {
  const bank = { type: 'BANK' };
  const card = { type: 'CREDIT' };
  assert.deepEqual(mapTx({ id: 'a', date: '2026-11-03T00:00:00Z', amount: -45.9, type: 'DEBIT', description: 'Pix enviado', paymentData: { paymentMethod: 'PIX', receiver: { name: 'Maria Souza' } } }, bank),
    { date: '2026-11-03', amount: 4590, kind: 'saida', desc: 'Maria Souza', fitid: 'pg:a', inst: null, pcat: '', note: 'PIX' });
  const inc = mapTx({ id: 'b', date: '2026-11-04', amount: 300, type: 'CREDIT', description: 'TRANSF RECEBIDA', paymentData: { payer: { name: 'Clinica X' }, paymentMethod: 'TED' } }, bank);
  assert.deepEqual([inc.kind, inc.amount, inc.desc, inc.note], ['entrada', 30000, 'Clinica X', 'TED']);
  const buy = mapTx({ id: 'c', date: '2026-11-05', amount: 120, description: 'MAGAZINE LUIZA', category: 'Shopping', creditCardMetadata: { installmentNumber: 2, totalInstallments: 5 } }, card);
  assert.deepEqual([buy.kind, buy.amount, buy.inst, buy.pcat], ['saida', 12000, { n: 2, of: 5 }, 'compras']);
  assert.equal(mapTx({ id: 'd', date: '2026-11-06', amount: -900, description: 'Pagamento recebido' }, card), null, 'pagamento da fatura sai pela conta');
  assert.equal(mapTx({ id: 'e', date: '2026-11-06', amount: -10, type: 'DEBIT', status: 'PENDING', description: 'x' }, bank), null);
  assert.equal(mapTx({ id: 'f', date: '2026-11-06', amount: 0 }, bank), null);
  assert.equal(pluggyCategory('Food and drinks'), 'alimentacao');
});

test('ligação das contas e início da busca', () => {
  const fin = { accounts: [{ id: 'acc-main', name: 'Conta principal' }, { id: 'acc-nu', name: 'Nubank' }], cards: [{ id: 'card-nu', name: 'Cartão Nubank' }] };
  const sum = itemSummary({ id: ID.toUpperCase(), connector: { name: 'Nubank' }, status: 'UPDATED', lastUpdatedAt: '2026-11-30T10:00:00Z' }, [{ id: 'p1', name: 'Conta', type: 'BANK', balance: 10 }, { id: 'p2', name: 'Ultravioleta', type: 'CREDIT' }]);
  assert.equal(sum.id, ID);
  assert.equal(sum.accounts[0].balance, 1000, 'R$ 10 em centavos');
  assert.equal(sanitizeOpenFinance({ items: [sum] }).items[0].accounts[0].balance, 1000, 'não multiplica de novo');
  assert.equal(guessLink(fin, sum.accounts[0], sum.name), 'a:acc-nu');
  assert.equal(guessLink(fin, sum.accounts[1], sum.name), 'c:card-nu');
  assert.equal(guessLink(fin, { type: 'BANK', name: 'Conta' }, 'Itaú'), '', 'sem palpite: a pessoa escolhe');
  const now = Date.parse('2026-12-04T12:00:00Z');
  assert.equal(syncFrom({}, now), '2026-10-05');
  assert.equal(syncFrom({ lastSync: Date.parse('2026-12-01T12:00:00Z') }, now), '2026-11-24');
});
