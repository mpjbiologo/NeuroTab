// NeuroTab Connect (0.9.6, #93) de ponta a ponta com a Ponte de verdade: o "app Android" (aqui, pedidos HTTP
// iguais aos do app) manda notificações de bancos → Ponte → extensão → Finanças; texto para o cérebro;
// cofre bloqueado (423), Finanças desligadas (409) e a página App Android nas Configurações.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { launch, extWith, EXT } from './helpers.js';

const S = await import('../../src/lib/clipboard-share.js');

test('app Android → Ponte → Finanças e cérebro, com cofre e desligado', async (t) => {
  let ponte;
  try {
    ponte = join(mkdtempSync(join(tmpdir(), 'ponte-')), 'neurotab-ponte');
    execFileSync('go', ['build', '-o', ponte, '.'], { cwd: join(EXT, 'ponte'), stdio: 'pipe' });
  } catch {
    return t.skip('sem Go para compilar a Ponte');
  }
  const ext = extWith((m) => { m.permissions.push('nativeMessaging'); });
  const x = await launch({ ext });
  try {
    mkdirSync(join(x.dir, 'NativeMessagingHosts'), { recursive: true });
    writeFileSync(join(x.dir, 'NativeMessagingHosts', 'com.neurotab.ponte.json'), JSON.stringify({ name: 'com.neurotab.ponte', description: 'teste', path: ponte, type: 'stdio', allowed_origins: [`chrome-extension://${x.id}/`] }));
    const p = await x.open('src/options.html#celular-app');
    const port = 47900 + Math.floor(Math.random() * 90);
    const token = S.newToken();
    await x.seed(p, {
      nt_clipboard_cfg: { retention: 'session', protect: true, max: 200, maxImages: 30, paused: false, ignore: [], share: { enabled: true, what: 'manual', name: 'Notebook', images: 'small', direction: 'both', lan: { on: true, port, token } } },
      nt_finance: { accounts: [{ id: 'acc-main', name: 'Conta principal', kind: 'corrente' }, { id: 'acc-nu', name: 'Nubank', kind: 'corrente' }], cards: [{ id: 'card-nu', name: 'Nubank roxinho', closeDay: 1, dueDay: 8, account: 'acc-nu' }] },
    }, { reload: false });
    let st;
    for (let i = 0; i < 50 && (st = (await x.storage(p, 'nt_clipshare_state'))?.lan)?.status !== 'on'; i++) await p.waitForTimeout(200);
    assert.equal(st?.status, 'on', 'a Ponte ligou: ' + JSON.stringify(st));
    const base = `http://127.0.0.1:${st.port}`;
    const H = { 'X-NT-Token': token, 'Content-Type': 'application/json' };
    const ping = await (await x.ctx.request.get(`${base}/api/ping`, { headers: H })).json();
    assert.equal(ping.name, 'Notebook');
    assert.equal(ping.fin, true, 'a extensão disse à Ponte que responde ao Connect');

    const at = Date.now();
    const items = [
      { id: 'n1', pkg: 'com.nu.production', app: 'Nubank', title: 'Compra aprovada', text: 'Compra de R$ 45,90 APROVADA em IFOOD para o cartão com final 1234.', at },
      { id: 'n2', pkg: 'com.nu.production', app: 'Nubank', title: 'Pix recebido', text: 'Você recebeu um Pix de R$ 200,00 de Ana Paula.', at },
      { id: 'n3', pkg: 'com.nu.production', app: 'Nubank', title: 'Nubank', text: 'Sua fatura de R$ 900,00 fechou.', at },
    ];
    const send = (list) => x.ctx.request.post(`${base}/api/fin`, { headers: H, data: { items: list, from: { id: 'android-1', name: 'Moto G' } } });
    let r = await send(items);
    assert.equal(r.status(), 200);
    assert.deepEqual((await r.json()).done.sort(), ['n1', 'n2', 'n3']);
    let fin = await x.storage(p, 'nt_finance');
    const ifood = fin.tx.find((tx) => tx.desc === 'IFOOD');
    assert.equal(ifood.card, 'card-nu', 'compra no cartão do Nubank');
    assert.equal(ifood.amount, 4590);
    assert.equal(ifood.source, 'celular');
    assert.equal(fin.tx.find((tx) => tx.desc === 'Ana Paula').account, 'acc-nu');
    assert.equal(fin.tx.length, 2, 'a fatura fechada não vira lançamento');
    // reenvio (o celular não recebeu a resposta): não duplica
    r = await send(items.slice(0, 1));
    assert.deepEqual((await r.json()).done, ['n1']);
    assert.equal((await x.storage(p, 'nt_finance')).tx.length, 2);

    // a página App Android mostra o que chegou e o mapeamento
    await p.reload();
    await p.locator('#connectApp .connect-log li').nth(1).waitFor();
    assert.equal(await p.locator('#connectApp .connect-log li', { hasText: 'IFOOD' }).count(), 2, 'lançado e depois repetido');
    await p.locator('#connectApp .connect-map td', { hasText: 'Nubank' }).first().waitFor();
    await p.locator('#connectApp .connect-protect summary').click();
    await p.locator('#connectApp .connect-protect li', { hasText: 'Permitir configurações restritas' }).waitFor();
    await p.locator('#connectApp .connect-map tr', { hasText: 'Itaú' }).locator('select').first().selectOption('acc-main');
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data?.settings?.phoneFin?.map?.itau?.account === 'acc-main');

    // texto para o cérebro
    r = await x.ctx.request.post(`${base}/api/send`, { headers: H, data: { text: 'https://exemplo.com/artigo', dest: 'brain', from: { name: 'Moto G' } } });
    assert.equal(r.status(), 200);
    await p.waitForFunction(async () => ((await chrome.storage.local.get('nt_brain')).nt_brain || []).some((i) => i.url === 'https://exemplo.com/artigo'));
    const clip = (await x.storage(p, 'nt_clipboard'))?.items || [];
    assert.ok(!clip.some((i) => i.text === 'https://exemplo.com/artigo'), 'não vai para a área de transferência');

    // cofre bloqueado: 423 e nada sai da fila
    await p.evaluate(async () => { const f = await import('/src/lib/finance/store.js'); await f.enableVault('senha-forte-1', 15); await f.lockFinance(); });
    r = await send([{ id: 'n4', pkg: 'com.nu.production', app: 'Nubank', title: 'Compra aprovada', text: 'Compra de R$ 10,00 em PADARIA.', at }]);
    assert.equal(r.status(), 423);
    assert.deepEqual((await r.json()).done, []);

    // Finanças desligadas para o celular: 409
    const d = await x.storage(p, 'nt_data');
    d.settings.phoneFin = { ...d.settings.phoneFin, on: false };
    await x.seed(p, { nt_data: d }, { reload: false });
    r = await send([{ id: 'n5', text: 'Compra de R$ 1,00 em X', at }]);
    assert.equal(r.status(), 409);

    // a página do celular no computador não mostra o botão do app (só no Android)
    const phone = await x.ctx.newPage();
    await phone.goto(`${base}/#t=${encodeURIComponent(token)}`);
    await phone.locator('#pc', { hasText: 'Notebook' }).waitFor();
    assert.equal(await phone.locator('#app').isHidden(), true);
    assert.deepEqual(x.errors.filter((e) => !e.includes('127.0.0.1')), []);
  } finally {
    await x.close();
  }
});
