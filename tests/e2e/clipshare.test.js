// Área de transferência no celular (0.7.7.2; só rede local desde a 0.9.3.3), de ponta a ponta:
//  1. Configurações → Celular (ligar, QR, regras, manual, senha) e o QR de um item;
//  2. a rede local DE VERDADE: extensão ↔ NeuroTab Ponte (compilada do ponte/) ↔ página do celular,
//     com e sem senha (senha errada, certa, bloqueio) e trocando o código de acesso.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { launch, extWith, EXT } from './helpers.js';

const S = await import('../../src/lib/clipboard-share.js');

async function clipWidget(x, p) {
  const data = await x.storage(p, 'nt_data');
  data.settings.widgets = [{ id: 'clipboard', w: 6 }];
  await x.seed(p, { nt_data: data }, { reload: true });
  return p.locator('.widget[data-id="clipboard"]');
}
const paste = (card, text) => card.locator('.clip-drop').evaluate((el, t) => {
  const dt = new DataTransfer();
  dt.setData('text/plain', t);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
}, text);

test('Configurações → Celular: ligar, QR com o Wi-Fi recomendado, regras, manual e senha; QR de um item', async () => {
  const ext = extWith((m) => { m.permissions.push('nativeMessaging'); });
  const x = await launch({ ext });
  try {
    const p = await x.open('src/newtab.html');
    const card = await clipWidget(x, p);
    await paste(card, 'Senha do Wi-Fi da clínica: harmonize2026');
    await card.locator('.clip-item').first().waitFor();
    // QR do item (nada sai do computador)
    await card.locator('.clip-item button[title="Mostrar QR para o celular"]').click();
    await p.locator('dialog.clip-qr[open] svg').waitFor();
    await p.locator('dialog.clip-qr[open] button[value="ok"]').click();
    // 📤 do widget, desligado: abre Configurações → Celular
    const [o] = await Promise.all([x.ctx.waitForEvent('page'), card.locator('..').locator('button[title="Abrir no celular (rede local)"]').click()]);
    o.on('dialog', (d) => d.accept());
    await o.waitForURL(/options\.html#celular/);
    await o.locator('#phoneAuto .opt:has-text("Ligar a página do celular")').waitFor();
    assert.equal(await o.locator('.side-cat:has-text("Celular")').count(), 1, 'categoria Celular na lateral');
    await o.locator('#phoneAuto .opt:has-text("Ligar a página do celular") label.sw').click();
    for (let i = 0; i < 30 && !(await x.storage(o, 'nt_clipboard_cfg'))?.share?.enabled; i++) await o.waitForTimeout(100);
    let share = (await x.storage(o, 'nt_clipboard_cfg')).share;
    assert.ok(share.enabled && share.lan.on && share.lan.token.length >= 30, 'ligou com um código novo');
    assert.ok(!['cloud', 'ntfy', 'telegram', 'media'].some((k) => k in share), 'nada de nuvem, ntfy ou Telegram');
    // sem Ponte instalada: avisa e mostra como instalar
    await o.locator('#phoneAuto [role="status"]:has-text("não está instalada")').waitFor();
    assert.equal(await o.locator('#phoneAuto details.phone-ponte[open]').count(), 1, 'instruções abertas');
    // a Ponte "respondeu": QR com o Wi-Fi recomendado; a VPN fica como alternativa
    const ponteOn = () => o.evaluate(() => chrome.storage.local.set({ nt_clipshare_state: { lan: { status: 'on', version: '0.9.3.3', auth: false, urls: ['http://192.168.1.2:41414', 'http://172.16.0.2:41414'], addrs: [
      { url: 'http://192.168.1.2:41414', ip: '192.168.1.2', iface: 'Wi-Fi', publicNet: true },
      { url: 'http://172.16.0.2:41414', ip: '172.16.0.2', iface: 'CloudflareWARP', virtual: true }] } } }));
    await ponteOn();
    await o.locator('#phoneAuto .phone-qr-img svg').waitFor();
    assert.equal(await o.locator('#phoneAuto .phone-link').textContent(), 'http://192.168.1.2:41414/');
    assert.match(await o.locator('#phoneAuto .phone-qr-side').textContent(), /Pública|Public/);
    await o.locator('#phoneAuto summary:has-text("Escolha outro endereço")').click();
    await o.locator('#phoneAuto button:has-text("CloudflareWARP")').click();
    assert.equal(await o.locator('#phoneAuto .phone-link').textContent(), 'http://172.16.0.2:41414/');
    if (process.env.NT_SHOTS) await o.screenshot({ path: 'test-results/celular.png', fullPage: true });
    // regras
    await o.locator('#phoneAuto .opt:has-text("Nome deste computador") input').fill('Notebook');
    await o.locator('#phoneAuto .opt:has-text("Nome deste computador") input').press('Tab');
    await o.locator('#phoneAuto .opt:has-text("O que mais enviar") select').selectOption('all');
    await o.waitForTimeout(300);
    share = (await x.storage(o, 'nt_clipboard_cfg')).share;
    assert.deepEqual([share.name, share.what], ['Notebook', 'all']);
    // manual: escolher o endereço e trocar o código
    await o.goto(o.url().replace(/#.*/, '#celular-manual'));
    await o.waitForTimeout(500);
    await ponteOn();
    await o.locator('#phoneManual option:has-text("Wi-Fi")').waitFor({ state: 'attached' });
    await o.locator('#phoneManual .opt:has-text("Escolher o endereço") select').selectOption('manual');
    for (let i = 0; i < 30 && (await x.storage(o, 'nt_clipboard_cfg')).share.lan.mode !== 'manual'; i++) await o.waitForTimeout(100);
    assert.equal((await x.storage(o, 'nt_clipboard_cfg')).share.lan.bind, '192.168.1.2', 'começa pelo recomendado');
    const old = share.lan.token;
    await o.locator('#phoneManual button:has-text("Trocar o código")').click();
    for (let i = 0; i < 30 && (await x.storage(o, 'nt_clipboard_cfg')).share.lan.token === old; i++) await o.waitForTimeout(100);
    assert.notEqual((await x.storage(o, 'nt_clipboard_cfg')).share.lan.token, old);
    // senha: guarda só o sal e a chave
    await o.goto(o.url().replace(/#.*/, '#celular-senha'));
    await o.locator('#phonePass input[placeholder="Senha nova"]').fill('abc');
    await o.locator('#phonePass input[placeholder="Repita a senha"]').fill('abc');
    await o.locator('#phonePass button:has-text("Ligar")').click();
    await o.waitForTimeout(300);
    assert.equal((await x.storage(o, 'nt_clipboard_cfg')).share.lan.pass.on, false, 'curta demais');
    await o.locator('#phonePass input[placeholder="Senha nova"]').fill('clinica2026');
    await o.locator('#phonePass input[placeholder="Repita a senha"]').fill('clinica2026');
    await o.locator('#phonePass button:has-text("Ligar")').click();
    for (let i = 0; i < 30 && !(await x.storage(o, 'nt_clipboard_cfg')).share.lan.pass.on; i++) await o.waitForTimeout(100);
    const pv = (await x.storage(o, 'nt_clipboard_cfg')).share.lan.pass;
    assert.ok(pv.on && /^[0-9a-f]{32}$/.test(pv.salt) && /^[0-9a-f]{64}$/.test(pv.key));
    assert.ok(!JSON.stringify(await o.evaluate(() => chrome.storage.local.get(null))).includes('clinica2026'), 'a senha não fica guardada em lugar nenhum');
    await o.locator('#phonePass button:has-text("Tirar a senha")').click();
    for (let i = 0; i < 30 && (await x.storage(o, 'nt_clipboard_cfg')).share.lan.pass.on; i++) await o.waitForTimeout(100);
    assert.equal((await x.storage(o, 'nt_clipboard_cfg')).share.lan.pass.on, false);
    // com a página ligada, cada item ganha o 📤
    await p.reload();
    await p.locator('.widget[data-id="clipboard"] .clip-item').first().waitFor();
    assert.equal(await p.locator('.widget[data-id="clipboard"] .clip-item button[title^="Enviar"]').count(), 1);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('rede local de verdade: extensão ↔ Ponte ↔ página do celular, nos dois sentidos', async (t) => {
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
    // "instala" a Ponte para este perfil do navegador de teste
    mkdirSync(join(x.dir, 'NativeMessagingHosts'), { recursive: true });
    writeFileSync(join(x.dir, 'NativeMessagingHosts', 'com.neurotab.ponte.json'), JSON.stringify({ name: 'com.neurotab.ponte', description: 'teste', path: ponte, type: 'stdio', allowed_origins: [`chrome-extension://${x.id}/`] }));
    const p = await x.open('src/newtab.html');
    const card = await clipWidget(x, p);
    const port = 47600 + Math.floor(Math.random() * 300);
    const token = S.newToken();
    // copiado ANTES de a Ponte ligar, e com "só o que eu mandar": o celular vê mesmo assim (0.9.2.4)
    await paste(card, 'Copiado antes da Ponte');
    await x.seed(p, { nt_clipboard_cfg: { retention: 'session', protect: true, max: 200, maxImages: 30, paused: false, ignore: [], share: { enabled: true, what: 'manual', name: 'Notebook', images: 'small', direction: 'both', lan: { on: true, port, token } } } }, { reload: false });
    let st;
    for (let i = 0; i < 50 && (st = (await x.storage(p, 'nt_clipshare_state'))?.lan)?.status !== 'on'; i++) await p.waitForTimeout(200);
    assert.equal(st?.status, 'on', 'a Ponte ligou: ' + JSON.stringify(st));
    const real = st.port;
    assert.ok(Array.isArray(st.addrs) && st.addrs.length === st.urls.length && (!st.urls.length || st.addrs[0].url === st.urls[0]), 'endereços com o nome da placa, na mesma ordem: ' + JSON.stringify(st));

    // o celular abre a página pelo endereço do QR
    const phone = await x.ctx.newPage();
    await phone.goto(`http://127.0.0.1:${real}/#t=${encodeURIComponent(token)}`);
    await phone.locator('.card:has-text("Copiado antes da Ponte")').waitFor({ timeout: 8000 });
    assert.equal(await phone.locator('#pc').textContent(), 'Notebook');
    // token errado: recusado
    const bad = await x.ctx.request.get(`http://127.0.0.1:${real}/api/items`, { headers: { 'X-NT-Token': 'errado' } });
    assert.equal(bad.status(), 401);

    // computador → celular (ao vivo)
    await paste(card, 'Protocolo 2026-118 da Unimed');
    await phone.locator('.card:has-text("Protocolo 2026-118")').waitFor({ timeout: 8000 });
    // celular → computador
    await phone.fill('#box', 'Foto da receita chegou?');
    await phone.click('#send');
    await card.locator('.clip-item:has-text("Foto da receita chegou?")').waitFor({ timeout: 8000 });
    const items = (await x.storage(p, 'nt_clipboard')).items;
    const fromPhone = items.find((i) => i.text === 'Foto da receita chegou?');
    assert.equal(fromPhone.origin, 'remote');
    assert.equal(fromPhone.from.name, 'Celular');
    assert.match(await card.locator('.clip-item:has-text("Foto da receita")').textContent(), /📥 Celular/);
    // o que veio do celular não volta para ele duplicado (eco)
    await phone.waitForTimeout(800);
    assert.equal(await phone.locator('.card:has-text("Foto da receita chegou?")').count(), 1);

    // 🔑 senha: a Ponte reabre; o celular precisa da senha (errada não entra), a certa libera
    const cfgP = await x.storage(p, 'nt_clipboard_cfg');
    cfgP.share.lan.pass = await p.evaluate(async () => (await import('/src/lib/phone-pass.js')).makePass('clinica2026'));
    await x.seed(p, { nt_clipboard_cfg: cfgP }, { reload: false });
    for (let i = 0; i < 50 && !(st = (await x.storage(p, 'nt_clipshare_state'))?.lan)?.auth; i++) await p.waitForTimeout(200);
    assert.equal(st.auth, true, 'a Ponte avisou que a senha está valendo');
    const base = `http://127.0.0.1:${st.port}`;
    assert.equal((await x.ctx.request.get(`${base}/api/items`, { headers: { 'X-NT-Token': token } })).status(), 403, 'só o código do QR não basta');
    const phone2 = await x.ctx.newPage();
    await phone2.goto(`${base}/#t=${encodeURIComponent(token)}`);
    await phone2.locator('#lock:not([hidden])').waitFor({ timeout: 8000 });
    await phone2.fill('#pw', 'errada');
    await phone2.click('#unlock');
    await phone2.locator('#st:has-text("Senha errada")').waitFor({ timeout: 8000 });
    await phone2.fill('#pw', 'clinica2026');
    await phone2.click('#unlock');
    await phone2.locator('.card:has-text("Protocolo 2026-118")').waitFor({ timeout: 8000 });
    assert.ok(await phone2.evaluate(() => Object.keys(localStorage).some((k) => k.startsWith('nt_ponte_k_'))), 'lembrou neste celular');
    assert.ok(!(await phone2.evaluate(() => JSON.stringify(localStorage))).includes('clinica2026'), 'a senha em si não fica no celular');
    // trocar o código: o celular antigo perde o acesso
    const cfgT = await x.storage(p, 'nt_clipboard_cfg');
    cfgT.share.lan.token = S.newToken();
    await x.seed(p, { nt_clipboard_cfg: cfgT }, { reload: false });
    for (let i = 0; i < 50 && (await x.ctx.request.get(`${base}/api/auth`, { headers: { 'X-NT-Token': token } }).catch(() => null))?.status() !== 401; i++) await p.waitForTimeout(200);
    assert.equal((await x.ctx.request.get(`${base}/api/auth`, { headers: { 'X-NT-Token': token } })).status(), 401, 'código antigo recusado');

    // desligar: a Ponte fecha
    const cfg = await x.storage(p, 'nt_clipboard_cfg');
    cfg.share.lan.on = false;
    await x.seed(p, { nt_clipboard_cfg: cfg }, { reload: false });
    for (let i = 0; i < 30 && (await x.storage(p, 'nt_clipshare_state'))?.lan?.status === 'on'; i++) await p.waitForTimeout(200);
    assert.equal((await x.storage(p, 'nt_clipshare_state')).lan.status, 'off');
    assert.deepEqual(x.errors.filter((e) => !e.includes('127.0.0.1')), []);
  } finally {
    await x.close();
  }
});

