// Open Finance pelo Meu Pluggy (0.9.7, #74): exige o cofre, guarda o segredo cifrado, liga as contas,
// traz os lançamentos pela prévia da importação (repetidos desmarcados, desfazer) e não repete na segunda vez.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

const ITEM = '3e7f1c2a-1b2c-4d5e-8f90-123456789abc';
async function until(p, fn, arg, ms = 8000) {
  for (const end = Date.now() + ms; Date.now() < end; await p.waitForTimeout(120)) {
    const v = await p.evaluate(fn, arg);
    if (v) return v;
  }
  throw new Error('tempo esgotado esperando: ' + fn.toString().slice(0, 80));
}

function pluggy(x, log) {
  const day = (n) => new Date(Date.now() - n * 864e5).toISOString().slice(0, 10) + 'T12:00:00.000Z';
  const json = (r, body, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
  return x.ctx.route('https://api.pluggy.ai/**', async (r) => {
    const u = new URL(r.request().url());
    log.push(u.pathname + u.search);
    if (u.pathname === '/auth') {
      const b = JSON.parse(r.request().postData() || '{}');
      return b.clientSecret === 'segredo-certo' ? json(r, { apiKey: 'chave-temp' }) : json(r, { message: 'invalid' }, 401);
    }
    if (r.request().headers()['x-api-key'] !== 'chave-temp') return json(r, {}, 403);
    if (u.pathname === `/items/${ITEM}`) return json(r, { id: ITEM, status: 'UPDATED', connector: { name: 'Nubank' }, lastUpdatedAt: day(0) });
    if (u.pathname === '/accounts') return json(r, { results: [
      { id: 'pacc-1', name: 'Conta corrente', type: 'BANK', number: '1234', balance: 154.1 },
      { id: 'pacc-2', name: 'Cartão Ultravioleta', type: 'CREDIT', balance: 120 },
    ] });
    if (u.pathname === '/v2/transactions' && u.searchParams.get('accountId') === 'pacc-1') return json(r, { results: [
      { id: 'tx-1', date: day(3), amount: -45.9, type: 'DEBIT', description: 'Pix enviado', paymentData: { paymentMethod: 'PIX', receiver: { name: 'Padaria Pão Bom' } } },
      { id: 'tx-2', date: day(2), amount: 200, type: 'CREDIT', description: 'Transferência recebida', paymentData: { paymentMethod: 'TED', payer: { name: 'Fulano' } } },
      { id: 'tx-3', date: day(1), amount: -10, type: 'DEBIT', status: 'PENDING', description: 'pendente' },
    ], next: null });
    if (u.pathname === '/v2/transactions') return json(r, { results: [
      { id: 'tx-9', date: day(2), amount: 120, description: 'LOJA X', category: 'Shopping', creditCardMetadata: { installmentNumber: 1, totalInstallments: 3 } },
      { id: 'tx-10', date: day(1), amount: -300, description: 'Pagamento recebido' },
    ] });
    return json(r, {}, 404);
  });
}

test('open finance: cofre, contas ligadas, prévia, sem repetir e desfazer', async () => {
  const x = await launch();
  const log = [];
  try {
    await x.ctx.addInitScript(() => { if (globalThis.chrome?.permissions) { chrome.permissions.request = async () => true; chrome.permissions.contains = async () => true; } });
    await pluggy(x, log);
    const g = await x.open('src/finance.html#bancos');
    // sem cofre, não pede o segredo
    await g.locator('#ofNeedVault').waitFor();
    assert.equal(await g.locator('#ofSecret').count(), 0);
    await g.locator('#ofNeedVault button').click();
    const [a, b] = await g.locator('#dlg input[type=password]').all();
    await a.fill('senha-cofre'); await b.fill('senha-cofre');
    await g.click('#vaultGo');
    await g.locator('#lockBtn').waitFor();
    await g.click('[data-tab=bancos]');
    await g.locator('#ofId').waitFor();
    await g.fill('#ofId', 'meu-client-id');
    await g.fill('#ofSecret', 'segredo-errado');
    await g.fill('#ofItems', `Item ID: ${ITEM}`);
    await g.click('#ofSave');
    await g.locator('.toast', { hasText: 'recusou o client_id' }).waitFor();
    await g.fill('#ofSecret', 'segredo-certo');
    await g.click('#ofSave');
    await g.locator('#ofAccounts tr[data-pacc=pacc-1]').waitFor();
    // a conta vai para a "Conta principal"; o cartão não tem par: fica "Não importar" por enquanto
    await g.selectOption('tr[data-pacc=pacc-1] select', 'a:acc-main');
    await g.selectOption('tr[data-pacc=pacc-2] select', 'skip');
    // segredo nunca aparece legível no armazenamento
    const raw = await g.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)));
    assert.ok(!raw.includes('segredo-certo'), 'o segredo fica cifrado no cofre');
    assert.ok(!raw.includes('meu-client-id'), 'até o client_id fica no cofre');
    // sincroniza: abre a prévia com os 2 lançamentos postados (o pendente fica de fora)
    await g.click('#ofSync');
    await g.locator('#impTable').waitFor();
    assert.match(await g.textContent('#impSummary'), /^2 encontrado\(s\) · 2 para importar/);
    assert.ok(await g.locator('#impTable', { hasText: 'Padaria Pão Bom' }).isVisible());
    await g.click('#impGo');
    await g.locator('.toast', { hasText: '2 lançamento(s) importado(s).' }).waitFor();
    const tx = await g.evaluate(async () => { const m = await import('./lib/finance/store.js'); return (await m.loadFinance()).fin; });
    const got = tx.tx.filter((t) => t.source === 'pluggy');
    assert.equal(got.length, 2);
    const pix = got.find((t) => t.fitid === 'pg:tx-1');
    assert.deepEqual([pix.amount, pix.kind, pix.desc, pix.note], [4590, 'saida', 'Padaria Pão Bom', 'PIX']);
    assert.ok(tx.openFinance.lastSync > 0);
    // a segunda busca não traz nada de novo
    await g.click('[data-tab=bancos]');
    await g.click('#ofSync');
    await g.locator('.toast', { hasText: 'Nada novo nos bancos.' }).waitFor();
    // agora o cartão: liga e sincroniza; o pagamento da fatura fica de fora, a parcela entra
    await g.evaluate(async () => {
      const m = await import('./lib/finance/store.js');
      await m.updateFinance((f) => ({ ...f, cards: [...f.cards, { id: 'card-nu', name: 'Cartão Nubank', limit: 100000, closeDay: 5, dueDay: 12, account: 'acc-main' }] }));
    });
    await g.reload();
    await g.click('[data-tab=bancos]');
    await g.selectOption('tr[data-pacc=pacc-2] select', 'c:card-nu');
    await g.click('#ofSync');
    await g.locator('#impTable', { hasText: 'LOJA X' }).waitFor();
    assert.match(await g.textContent('#impSummary'), /^1 encontrado/);
    await g.click('#impGo');
    await g.locator('.toast', { hasText: '1 lançamento(s) importado(s).' }).waitFor();
    const after = await g.evaluate(async () => { const m = await import('./lib/finance/store.js'); return (await m.loadFinance()).fin; });
    const card = after.tx.find((t) => t.fitid === 'pg:tx-9');
    assert.equal(card.card, 'card-nu');
    assert.equal(card.cat, 'compras', 'categoria do banco quando não há regra');
    // desfazer a importação apaga o que veio dela
    await g.click('[data-tab=importar]');
    const n0 = after.tx.length;
    await g.locator('tr[data-import] button').first().click();
    await until(g, async (n) => { const m = await import('./lib/finance/store.js'); return (await m.loadFinance()).fin.tx.length === n - 1; }, n0);
    // desligar o cofre apaga o segredo
    await g.evaluate(async () => { const m = await import('./lib/finance/store.js'); await m.disableVault('senha-cofre'); });
    const plain = await g.evaluate(async () => (await chrome.storage.local.get('nt_finance')).nt_finance);
    assert.equal(plain.openFinance.clientSecret, '');
    assert.equal(plain.openFinance.clientId, 'meu-client-id');
    assert.ok(log.filter((l) => l === '/auth').length <= 3, 'a chave da API é reaproveitada');
  } finally { await x.close(); }
});
