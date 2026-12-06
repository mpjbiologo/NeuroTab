// Do computador para o celular e área de transferência (0.9.7.1, #93), com a Ponte de verdade: "📱 Enviar para o
// celular" chega em /api/items com push (e volta depois de a Ponte reabrir), lembretes e agenda em /api/alerts,
// o que o celular copia entra na área de transferência da NeuroTab e as opções novas nas Configurações.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { launch, extWith, EXT, buildPonte } from './helpers.js';

const S = await import('../../src/lib/clipboard-share.js');
const sw = (x) => x.ctx.serviceWorkers()[0];

test('computador → celular: enviar, lembretes e área de transferência', async (t) => {
  let ponte;
  try {
    ponte = join(mkdtempSync(join(tmpdir(), 'ponte-')), 'neurotab-ponte');
    buildPonte(ponte);
  } catch {
    return t.skip('sem Go para compilar a Ponte');
  }
  const ext = extWith((m) => { m.permissions.push('nativeMessaging'); });
  const x = await launch({ ext });
  try {
    mkdirSync(join(x.dir, 'NativeMessagingHosts'), { recursive: true });
    writeFileSync(join(x.dir, 'NativeMessagingHosts', 'com.neurotab.ponte.json'), JSON.stringify({ name: 'com.neurotab.ponte', description: 'teste', path: ponte, type: 'stdio', allowed_origins: [`chrome-extension://${x.id}/`] }));
    const p = await x.open('src/options.html#celular-app');
    const port = 47800 + Math.floor(Math.random() * 90);
    const token = S.newToken();
    const soon = Date.now() + 2 * 3600e3;
    await x.seed(p, {
      nt_clipboard_cfg: { retention: 'session', protect: true, max: 200, maxImages: 30, paused: false, ignore: [], share: { enabled: true, what: 'manual', name: 'Notebook', images: 'small', direction: 'both', lan: { on: true, port, token, mirror: true, media: false } } },
      nt_brain: [{ id: 'r1', type: 'note', title: 'Pagar a luz', text: 'boleto no app', remindAt: soon, createdAt: Date.now(), updatedAt: Date.now(), tags: [] }],
    }, { reload: false });
    let st;
    for (let i = 0; i < 50 && (st = (await x.storage(p, 'nt_clipshare_state'))?.lan)?.status !== 'on'; i++) await p.waitForTimeout(200);
    assert.equal(st?.status, 'on', 'a Ponte ligou: ' + JSON.stringify(st));
    const base = `http://127.0.0.1:${st.port}`;
    const H = { 'X-NT-Token': token, 'Content-Type': 'application/json' };
    const get = async (path) => (await x.ctx.request.get(base + path, { headers: H })).json();
    assert.equal((await get('/api/ping')).alerts, true, 'a Ponte nova sabe dos lembretes');

    // lembretes: a lista chega sozinha à Ponte
    let alerts;
    for (let i = 0; i < 40 && !(alerts = await get('/api/alerts')).alerts?.length; i++) await p.waitForTimeout(200);
    assert.equal(alerts.alerts[0].title, '⏰ Pagar a luz');
    assert.equal(alerts.alerts[0].at, soon);
    // concluir o lembrete tira da lista do celular
    await p.evaluate(async () => { const b = await import('/src/lib/brain.js'); await b.updateItem('r1', { done: true }); });
    for (let i = 0; i < 40 && (alerts = await get('/api/alerts')).alerts.length; i++) await p.waitForTimeout(200);
    assert.deepEqual(alerts.alerts, []);

    // 📱 Enviar o link para o celular (botão direito)
    const click = (info) => sw(x).evaluate((info) => __nt.onMenuClick({ pageUrl: 'https://exemplo.com/', ...info }, { title: 'Exemplo' }), info);
    await click({ menuItemId: 'nt-phone-link', linkUrl: 'https://exemplo.com/receita', selectionText: 'Receita de bolo' });
    let items = (await get('/api/items')).items;
    const pushed = items.find((i) => i.push);
    assert.equal(pushed.text, 'Receita de bolo\nhttps://exemplo.com/receita');
    assert.equal(pushed.from.name, 'Notebook');
    await click({ menuItemId: 'nt-phone-sel', selectionText: 'Rua das Flores, 10' });
    items = (await get('/api/items')).items;
    assert.equal(items.filter((i) => i.push).length, 2);

    // a Ponte reabre (perde a memória): o que foi mandado volta para o celular buscar
    const cfg = await x.storage(p, 'nt_clipboard_cfg');
    cfg.share.lan.port = port + 1;
    await x.seed(p, { nt_clipboard_cfg: cfg }, { reload: false });
    let base2 = '';
    for (let i = 0; i < 60; i++) {
      st = (await x.storage(p, 'nt_clipshare_state'))?.lan;
      if (st?.status === 'on' && st.port !== port) { base2 = `http://127.0.0.1:${st.port}`; break; }
      await p.waitForTimeout(200);
    }
    assert.ok(base2, 'reabriu na porta nova');
    let again = [];
    for (let i = 0; i < 30 && again.length < 2; i++) { again = ((await (await x.ctx.request.get(base2 + '/api/items', { headers: H })).json()).items || []).filter((it) => it.push); await p.waitForTimeout(150); }
    assert.equal(again.length, 2);

    // o celular manda o que copiou → área de transferência da NeuroTab
    const r = await x.ctx.request.post(`${base2}/api/send`, { headers: H, data: { text: 'copiado no celular 123', from: { id: 'android-1', name: 'Moto G' } } });
    assert.equal(r.status(), 200);
    await p.waitForFunction(async () => ((await chrome.storage.local.get('nt_clipboard')).nt_clipboard?.items || []).some((i) => i.text === 'copiado no celular 123'));

    // Configurações: as opções novas
    await p.reload();
    await p.locator('#connectApp .connect-feats li', { hasText: 'Enviar … para o celular' }).waitFor();
    assert.equal(await p.locator('[data-k="phoneApp.alerts"]').isChecked(), true);
    assert.equal(await p.locator('#phoneAutoCopy').isChecked(), false);
    // Bluetooth (em teste): a Ponte reabre e conta como está (sem rádio aqui: desligado), e a rede local segue
    // (0.9.7.7: página própria em Celular → Bluetooth, com o diagnóstico ao vivo)
    await p.locator('#connectApp a[href="#celular-bluetooth"]').click();
    await p.locator('#bleOn').waitFor({ state: 'attached' });
    assert.match(await p.textContent('#bleStatus'), /Desligado/);
    await p.locator('label.sw:has(#bleOn)').click();
    let bleSt;
    for (let i = 0; i < 60 && !(bleSt = (await x.storage(p, 'nt_clipshare_state'))?.lan?.ble); i++) await p.waitForTimeout(200);
    assert.equal(bleSt?.status, 'off', JSON.stringify(bleSt));
    assert.equal((await x.storage(p, 'nt_clipshare_state')).lan.status, 'on');
    await p.waitForFunction(() => document.querySelector('#bleStatus')?.textContent.includes('🔴'));
    assert.equal(await p.getAttribute('.ble-steps [data-step=link]', 'data-ok'), 'true');
    assert.equal(await p.getAttribute('.ble-steps [data-step=ponte]', 'data-ok'), 'true');
    assert.equal(await p.getAttribute('.ble-steps [data-step=adapter]', 'data-ok'), 'false');
    await p.locator('label.sw:has(#bleOn)').click();
    await p.waitForFunction(() => document.querySelector('#bleStatus')?.textContent.includes('Desligado'));
    for (let i = 0; i < 60 && (await x.storage(p, 'nt_clipshare_state'))?.lan?.ble; i++) await p.waitForTimeout(200);
    assert.equal((await x.storage(p, 'nt_clipshare_state')).lan.ble, null, 'desligar apaga o estado antigo do Bluetooth');
    await p.goto(p.url().replace(/#.*$/, '#celular-app'));
    await p.locator('[data-k="phoneApp.alerts"]').uncheck();
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data?.settings?.phoneApp?.alerts === false);
    assert.deepEqual(x.errors.filter((e) => !e.includes('127.0.0.1')), []);
  } finally {
    await x.close();
  }
});
