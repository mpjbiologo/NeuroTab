// Recados do desenvolvedor (0.9.8.5): "!" na nova aba, janelinha, ações, Modo Clean, ícone da extensão e Configurações.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

const D = 24 * 3600e3;
const sw = (x) => x.ctx.serviceWorkers()[0];
async function until(page, key, check, ms = 10000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key);
    if (check(v)) return v;
    if (Date.now() > end) throw new Error(`tempo esgotado esperando ${key}: ${JSON.stringify(v)?.slice(0, 300)}`);
    await page.waitForTimeout(120);
  }
}
const remote = (now) => ({ at: now, list: [{ id: 'novidade-site', kind: 'news', title: { pt: '✨ Novidade do site' }, body: { pt: ['Texto <b>simples</b> do site.'] }, links: [{ label: { pt: 'Ver no GitHub' }, url: 'https://github.com/mpjbiologo/NeuroTab/releases' }], remote: true }] });

test('recém-instalada: nada de "!" nos primeiros dias', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.locator('.widget').first().waitFor();
    const st = await until(p, 'nt_notices', (v) => v?.firstSeen > 0);
    assert.ok(Date.now() - st.firstSeen < 60e3, 'instalou agora: começa a contar');
    await p.waitForTimeout(400);
    assert.equal(await p.isVisible('#noticeBtn'), false);
    assert.equal(await sw(x).evaluate(() => chrome.action.getBadgeText({})), '');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('"!" no canto e no ícone; recado com compartilhar, feedback, e-mail e as 3 lojas; semana e "não mostrar"; recado do site', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.locator('.widget').first().waitFor();
    const now = Date.now();
    await x.seed(p, { nt_notices: { firstSeen: now - 10 * D, remote: remote(now) } });
    const btn = p.locator('#noticeBtn');
    await btn.waitFor();
    assert.equal(await btn.locator('.nb-n').textContent(), '2', 'dois recados');
    // fica no topo da coluna do canto, acima de ⚙ 🧩 🎙
    assert.equal(await p.evaluate(() => document.querySelector('#cornerStack').firstElementChild.id), 'noticeBtn');
    await sw(x).evaluate(() => new Promise((r) => setTimeout(r, 300)));
    assert.equal(await sw(x).evaluate(() => chrome.action.getBadgeText({})), '!', '"!" no ícone da extensão');

    await btn.click();
    const dlg = p.locator('#noticeDlg[open]');
    await dlg.waitFor();
    assert.match(await dlg.locator('h2').textContent(), /Rumo à versão 1\.0/);
    assert.match(await dlg.textContent(), /— Marcos, desenvolvedor da NeuroTab/);
    assert.equal(await dlg.locator('.nt-notice-body li').count(), 2);
    assert.match(await dlg.textContent(), /1 de 2/);
    // lojas: as três, a do navegador em destaque (Chrome nos testes)
    assert.deepEqual(await dlg.locator('[data-store]').evaluateAll((els) => els.map((e) => [e.dataset.store, e.classList.contains('primary')])), [['chrome', true], ['edge', false], ['firefox', false]]);
    // abre em aba nova (aqui só registra: os testes não têm internet)
    await p.evaluate(() => { window.__opened = []; chrome.tabs.create = (o) => { window.__opened.push(o.url); return Promise.resolve({}); }; });
    await dlg.locator('[data-store=edge]').click();
    await dlg.locator('[data-act=feedback]').click();
    const [store, fbUrl] = await p.evaluate(() => window.__opened);
    assert.match(store, /^https:\/\/microsoftedge\.microsoft\.com\/addons\/detail\/mhaainpmhalhhbefceigjmbcdhdeainl/);
    const fu = new URL(fbUrl);
    assert.equal(fu.host + fu.pathname, 'github.com/mpjbiologo/NeuroTab/issues/new');
    assert.equal(fu.searchParams.get('template'), 'feedback.yml');
    assert.match(fu.searchParams.get('navegador'), /^Chrome \d+/);
    assert.match(await dlg.locator('[data-act=mail]').getAttribute('href'), /^mailto:prof\.marcosbiologo@gmail\.com\?subject=Feedback%20NeuroTab%20\d/);
    await dlg.locator('[data-act=share]').click();
    await p.locator('.toast', { hasText: 'copiado' }).waitFor();

    // segundo recado (do site): texto puro, link do projeto
    await dlg.locator('[aria-label="Próximo recado"]').click();
    assert.match(await dlg.locator('h2').textContent(), /Novidade do site/);
    assert.equal(await dlg.locator('.nt-notice-body b').count(), 0, 'HTML do site vira texto');
    assert.match(await dlg.locator('.nt-notice-body').textContent(), /<b>simples<\/b>/);
    await dlg.locator('[data-act=read]').click();
    // volta ao primeiro: "Lembrar na próxima semana"
    assert.match(await dlg.locator('h2').textContent(), /Rumo à versão 1\.0/);
    await dlg.locator('[data-act=later]').click();
    await p.locator('#noticeDlg[open]').waitFor({ state: 'detached' }).catch(() => {});
    await btn.waitFor({ state: 'hidden' });
    const st = await until(p, 'nt_notices', (v) => v?.snooze?.['rumo-1-0'] > now + 6 * D && v?.read?.['novidade-site']);
    assert.ok(st.snooze['rumo-1-0'] < now + 8 * D);
    await p.waitForFunction(async () => (await chrome.action.getBadgeText({})) !== '!').catch(() => {});
    assert.equal(await sw(x).evaluate(() => chrome.action.getBadgeText({})), '', 'selo some do ícone');

    // passou a semana: volta; Esc vale "lembrar na próxima semana"
    await x.seed(p, { nt_notices: { ...st, snooze: { 'rumo-1-0': now - 1 } } });
    await btn.waitFor();
    await btn.click();
    await p.locator('#noticeDlg[open]').waitFor();
    await p.keyboard.press('Escape');
    await btn.waitFor({ state: 'hidden' });

    // Configurações: lista com status, "Ver de novo"; "não mostrar" e desligar o "!"
    const o = await x.open('src/options.html#atualizacoes');
    const row = o.locator('#noticeList [data-notice="rumo-1-0"]');
    await row.waitFor();
    assert.match(await row.textContent(), /volta em/);
    assert.match(await o.locator('#noticeList [data-notice="novidade-site"]').textContent(), /lido em .*do site/);
    await row.locator('button', { hasText: 'Ver de novo' }).click();
    await btn.waitFor();
    // Modo Clean: o "!" continua lá, sem esmaecer
    await x.settings(p, { clean: { on: true } });
    await p.waitForFunction(() => document.body.classList.contains('clean-mode'));
    assert.equal(await btn.isVisible(), true);
    await btn.click();
    await p.locator('#noticeDlg[open] [data-act=never]').click();
    await btn.waitFor({ state: 'hidden' });
    await until(p, 'nt_notices', (v) => v?.hidden?.['rumo-1-0'] === true);
    await row.locator('button', { hasText: 'Ver de novo' }).click();
    await btn.waitFor();
    await o.locator('label.sw:has([data-k="notices.on"])').click();
    await btn.waitFor({ state: 'hidden' });
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('ícone da extensão: o recado aparece no topo da janelinha', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.locator('.widget').first().waitFor();
    await x.seed(p, { nt_notices: { firstSeen: Date.now() - 10 * D } });
    const pop = await x.open('src/popup.html');
    const box = pop.locator('#noticeBox');
    await box.locator('.nt-notice').waitFor();
    assert.match(await box.locator('h2').textContent(), /Rumo à versão 1\.0/);
    assert.equal(await box.locator('[data-store]').count(), 3);
    await box.locator('[data-act=never]').click();
    await box.waitFor({ state: 'hidden' });
    await until(pop, 'nt_notices', (v) => v?.hidden?.['rumo-1-0'] === true);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
