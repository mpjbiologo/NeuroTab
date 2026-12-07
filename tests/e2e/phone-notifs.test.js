// Notificações e ligações do celular (0.9.7.2, #93), com a Ponte de verdade e o "celular" falando HTTP como o app:
// notificação chega ao widget 📱 Celular, responder e dispensar viram comandos que o app recebe esperando em
// /api/cmds, ligação tocando aparece com Atender e Recusar, e nada fica gravado no disco.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { launch, extWith, EXT, buildPonte } from './helpers.js';

const S = await import('../../src/lib/clipboard-share.js');
const ICON = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('celular: notificações no widget, responder, dispensar e ligação com Atender/Recusar', async (t) => {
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
    const p = await x.open('src/newtab.html');
    const port = 47900 + Math.floor(Math.random() * 90);
    const token = S.newToken();
    const data = await x.storage(p, 'nt_data');
    data.settings.widgets = [{ id: 'phone', w: 6 }];
    await x.seed(p, {
      nt_data: data,
      nt_clipboard_cfg: { retention: 'session', protect: true, max: 200, maxImages: 30, paused: false, ignore: [], share: { enabled: true, what: 'manual', name: 'Notebook', images: 'small', direction: 'both', lan: { on: true, port, token, mirror: true, media: false } } },
    }, { reload: true });
    const card = p.locator('.widget[data-id="phone"]');
    await card.locator('.pn-empty', { hasText: 'NeuroTab Connect' }).waitFor();
    let st;
    for (let i = 0; i < 50 && (st = (await x.storage(p, 'nt_clipshare_state'))?.lan)?.status !== 'on'; i++) await p.waitForTimeout(200);
    assert.equal(st?.status, 'on');
    const base = `http://127.0.0.1:${st.port}`;
    const H = { 'X-NT-Token': token, 'Content-Type': 'application/json' };
    const from = { id: 'android-1', name: 'Moto G' };
    const phone = (data) => x.ctx.request.post(`${base}/api/notif`, { headers: H, data: { from, ...data } });
    const cmds = async () => (await (await x.ctx.request.get(`${base}/api/cmds?device=android-1`, { headers: H })).json()).cmds;

    // ao ligar, a NeuroTab pede ao celular o que está aberto
    let first = [];
    for (let i = 0; i < 20 && !first.length; i++) { first = await cmds(); if (!first.length) await p.waitForTimeout(150); }
    assert.equal(first[0]?.action, 'sync');

    // o celular manda o estado e uma notificação nova
    assert.equal((await phone({ kind: 'state', notifs: [{ key: 'k0', pkg: 'com.google.android.gm', app: 'Gmail', title: 'Banco', text: 'Sua fatura chegou', at: Date.now() - 60e3 }] })).status(), 200);
    assert.equal((await phone({ kind: 'notif', key: '0|com.whatsapp|1|null|10', pkg: 'com.whatsapp', app: 'WhatsApp', title: 'Ana', text: 'Oi! Chego às 8', canReply: true, icon: ICON })).status(), 200);
    await card.locator('.pn-item', { hasText: 'Oi! Chego às 8' }).waitFor();
    assert.deepEqual(await card.locator('.pn-title').allTextContents(), ['Ana', 'Banco']);
    assert.match(await card.locator('.pn-foot').textContent(), /🟢 Moto G/);

    // responder pelo computador → o app recebe o comando
    const ana = card.locator('.pn-item', { hasText: 'Ana' });
    await ana.hover();
    await ana.locator('.pn-r').click();
    await ana.locator('.pn-input').fill('Combinado!');
    // chegou outra notificação enquanto digitava: o texto não some
    await phone({ kind: 'notif', key: 'k5', app: 'Telegram', title: 'Grupo', text: 'novidade' });
    await card.locator('.pn-item', { hasText: 'novidade' }).waitFor();
    assert.equal(await ana.locator('.pn-input').inputValue(), 'Combinado!');
    await ana.locator('.pn-input').press('Enter');
    let got = [];
    for (let i = 0; i < 20 && !got.length; i++) { got = await cmds(); if (!got.length) await p.waitForTimeout(150); }
    assert.deepEqual([got[0].action, got[0].key, got[0].text, got[0].to], ['reply', '0|com.whatsapp|1|null|10', 'Combinado!', 'android-1']);

    // dispensar no celular
    const banco = card.locator('.pn-item', { hasText: 'Banco' });
    await banco.hover();
    await banco.locator('.pn-x').click();
    await card.locator('.pn-item', { hasText: 'Banco' }).waitFor({ state: 'detached' });
    got = await cmds();
    assert.deepEqual([got[0].action, got[0].key], ['dismiss', 'k0']);

    // o app avisa que não conseguiu responder → aviso na tela
    await phone({ kind: 'result', cmd: 'x', action: 'reply', ok: false, error: 'Este app não aceita resposta pelo computador.' });
    await p.locator('.toast', { hasText: 'não aceita resposta' }).waitFor();

    // ligação tocando: Atender e Recusar
    await phone({ kind: 'call', state: 'ringing', name: 'Mãe', key: 'call1' });
    await card.locator('.pn-call.ring', { hasText: 'Mãe' }).waitFor();
    await card.locator('.pn-answer').click();
    got = [];
    for (let i = 0; i < 20 && !got.length; i++) { got = await cmds(); if (!got.length) await p.waitForTimeout(150); }
    assert.equal(got[0].action, 'answer');
    await phone({ kind: 'call', state: 'active', name: 'Mãe' });
    await card.locator('.pn-hangup').waitFor();
    await phone({ kind: 'call', state: 'ended' });
    await card.locator('.pn-call').waitFor({ state: 'hidden' });

    // nada do conteúdo no disco: só na sessão
    const disk = await p.evaluate(async () => JSON.stringify(await chrome.storage.local.get(null)));
    assert.ok(!disk.includes('Chego às 8'), 'notificação não fica no disco');
    assert.ok((await p.evaluate(async () => JSON.stringify(await chrome.storage.session.get('nt_phone_notifs')))).includes('Chego às 8'));
    // galeria: o widget aparece na busca
    assert.deepEqual(x.errors.filter((e) => !e.includes('127.0.0.1')), []);
  } finally {
    await x.close();
  }
});
