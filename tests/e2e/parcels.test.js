import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

// 0.9.8.1: widget Encomendas, captura, botão direito e Configurações → Encomendas
const CORS = { 'access-control-allow-origin': '*' };
const s10 = (n8) => { const w = [8, 6, 4, 2, 3, 5, 9, 7]; let s = 0; for (let i = 0; i < 8; i++) s += +n8[i] * w[i]; const r = 11 - (s % 11); return `${n8}${r === 10 ? 0 : r === 11 ? 5 : r}`; };
const BR1 = `NB${s10('12345678')}BR`;
const CN1 = `LZ${s10('11223344')}CN`;

// espera uma condição sobre o chrome.storage (waitForFunction não espera promessas)
async function until(page, key, check, ms = 15000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key);
    if (check(v)) return v;
    if (Date.now() > end) throw new Error(`tempo esgotado esperando ${key}: ${JSON.stringify(v)?.slice(0, 300)}`);
    await page.waitForTimeout(150);
  }
}
const grantAll = (x) => x.ctx.addInitScript(() => { if (globalThis.chrome?.permissions) { chrome.permissions.request = async () => true; chrome.permissions.contains = async () => true; } });

test('Encomendas: colar o e-mail da loja, apelidos, histórico, marcar entregue, remover', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await x.settings(p, { widgets: [{ id: 'parcels', w: 6 }, { id: 'capture', w: 6 }] });
    const w = p.locator('.widget[data-id=parcels]');
    // lista vazia: a caixa de colar já aparece
    const ta = w.locator('.pk-input');
    await ta.waitFor();
    await ta.fill(`Seu pedido foi enviado!\nTênis de corrida — código de rastreio: ${BR1}\nFone bluetooth ${CN1}`);
    await w.locator('.pk-found', { hasText: '2 códigos' }).waitFor();
    await w.locator('[data-pk=do-add]').click();
    await w.locator(`.pk-card[data-code=${BR1}]`).waitFor();
    assert.match(await w.locator(`.pk-card[data-code=${BR1}] .pk-name`).textContent(), /Tênis de corrida/);
    assert.match(await w.locator(`.pk-card[data-code=${CN1}] .pk-sub`).textContent(), /China Post/);
    assert.match(await w.locator('[data-tab=onway]').textContent(), /A caminho · 2/);
    const st = await x.storage(p, 'nt_parcels');
    assert.equal(st.list.length, 2);
    // abrir: histórico e ferramentas; marcar como entregue → vai para Entregues
    await w.locator(`.pk-card[data-code=${BR1}] .pk-head`).click();
    await w.locator(`.pk-card[data-code=${BR1}] [data-pk=delivered]`).click();
    await w.locator('[data-tab=delivered]', { hasText: '1' }).waitFor();
    assert.match(await w.locator('[data-tab=onway]').textContent(), /· 1/);
    await w.locator('[data-tab=delivered]').click();
    await w.locator(`.pk-card[data-code=${BR1}][data-status=delivered]`).waitFor();
    // remover (o diálogo de confirmação é aceito pelo helper)
    await w.locator(`.pk-card.open[data-code=${BR1}] [data-pk=remove]`).click(); // continua aberto depois de mudar de aba
    await until(p, 'nt_parcels', (v) => !v.list.some((q) => q.code === BR1));
    // repetido não duplica
    await w.locator('[data-pk=add]').click();
    await ta.fill(CN1);
    await w.locator('[data-pk=do-add]').click();
    await p.waitForTimeout(400);
    assert.equal((await x.storage(p, 'nt_parcels')).list.length, 1);
    // captura rápida oferece rastrear
    const cap = p.locator('.widget[data-id=capture]');
    await cap.locator('textarea').fill(`rastrear ${BR1} livro`);
    await cap.locator('.parcel-offer').click();
    await until(p, 'nt_parcels', (v) => v.list.some((q) => q.code === BR1));
    assert.equal((await x.storage(p, 'nt_parcels')).list.find((q) => q.code === BR1).nick, 'livro');
    // sem atualização automática: o rodapé leva às Configurações
    assert.match(await w.locator('.pk-foot').textContent(), /Atualização automática desligada/);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('Encomendas: chave do 17TRACK testada nas Configurações e atualização automática', async () => {
  const x = await launch();
  try {
    await grantAll(x);
    const calls = [];
    await x.ctx.route('https://api.17track.net/**', (r) => {
      const url = r.request().url();
      calls.push(url.split('/').pop());
      if (r.request().headers()['17token'] !== 'K17') return r.fulfill({ status: 401, json: {}, headers: CORS });
      const body = JSON.parse(r.request().postData() || '[]');
      if (url.endsWith('getquota')) return r.fulfill({ json: { code: 0, data: { quota_total: 100, quota_used: 3, quota_remain: 97 } }, headers: CORS });
      if (url.endsWith('register')) return r.fulfill({ json: { code: 0, data: { accepted: body.map((b) => ({ number: b.number })), rejected: [] } }, headers: CORS });
      return r.fulfill({ json: { code: 0, data: { accepted: body.map((b) => ({ number: b.number, track_info: { latest_status: { status: 'OutForDelivery' }, tracking: { providers: [{ provider: { name: 'Brazil Correios' }, events: [{ time_utc: '2026-12-09T12:00:00Z', description: 'Objeto saiu para entrega ao destinatário', location: 'ITAÚNA - MG' }] }] } } })), rejected: [] } }, headers: CORS });
    });
    const o = await x.open('src/options.html#encomendas');
    await o.locator('[data-parcel-svc="17track"]').waitFor();
    await o.click('[data-parcel-test="17track"]');
    await o.locator('[data-parcel-svc="17track"]', { hasText: 'Cole a chave primeiro.' }).waitFor();
    await o.fill('[data-parcel-key="17track"]', 'ERRADA');
    await o.click('[data-parcel-test="17track"]');
    await o.locator('[data-parcel-svc="17track"]', { hasText: 'Chave recusada' }).waitFor();
    await o.fill('[data-parcel-key="17track"]', 'K17');
    await o.click('[data-parcel-test="17track"]');
    await o.locator('[data-parcel-svc="17track"]', { hasText: '✅ Chave funcionando. Cota: 97 / 100' }).waitFor();
    assert.equal((await x.storage(o, 'nt_datahub_keys'))['17track'], 'K17', 'chave fora das configurações (não sincroniza)');
    // ligar a atualização automática e acrescentar uma encomenda: já consulta
    await o.click('#parcelAuto + span');
    await until(o, 'nt_data', (v) => v.settings.parcels.auto === true);
    const [sw] = x.ctx.serviceWorkers();
    await sw.evaluate(() => { chrome.permissions.contains = async () => true; });
    const r = await o.evaluate((c) => chrome.runtime.sendMessage({ type: 'parcels:add', text: `Tênis ${c}` }), BR1);
    assert.equal(r.added.length, 1);
    await until(o, 'nt_parcels', (v) => v.list[0]?.status === 'out');
    const p0 = (await x.storage(o, 'nt_parcels')).list[0];
    assert.equal(p0.via, '17track');
    assert.equal(p0.last.loc, 'ITAÚNA - MG');
    assert.ok(calls.includes('register') && calls.includes('gettrackinfo'));
    assert.match(await o.textContent('#parcelStatus'), /atualizando por 17TRACK/);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
