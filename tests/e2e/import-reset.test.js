// 0.9.4.2: importar favoritos (arquivo .html), levar o visual para a dock, menu das Configurações e restaurar ao original.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, showAdv } from './helpers.js';

const HTML = `<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p>
<DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Barra de favoritos</H3><DL><p>
<DT><A HREF="https://mail.google.com/">Gmail</A>
<DT><A HREF="https://exemplo.com/">Já existe</A>
<DT><H3>Receitas</H3><DL><p><DT><A HREF="https://www.panelinha.com.br/">Panelinha</A><DT><A HREF="https://youtube.com/">YouTube</A></DL><p>
</DL><p></DL>`;

test('importar favoritos de um arquivo: por pasta, por categoria e desfazer', async () => {
  const x = await launch();
  const file = join(mkdtempSync(join(tmpdir(), 'nt-bm-')), 'favoritos.html');
  writeFileSync(file, HTML);
  try {
    const o = await x.open('src/options.html#atalhos');
    const d = await x.storage(o, 'nt_data');
    d.groups = [{ id: 'g1', name: 'Geral', icon: '📁' }];
    d.links = [{ id: 'l0', groupId: 'g1', title: 'Exemplo', url: 'https://exemplo.com', color: '#3366ff', favicon: '' }];
    await x.seed(o, { nt_data: d });

    // 1) mantendo as pastas como grupos
    await o.locator('#bmFile').setInputFiles(file);
    const dlg = o.locator('.imp-dlg');
    await dlg.waitFor();
    assert.match(await dlg.textContent(), /3 favoritos novos · 1 já existiam/);
    assert.equal(await dlg.locator('[name=impMode][value=ai]').isDisabled(), true, 'sem IA configurada, a opção fica desligada');
    await dlg.locator('[name=impMode][value=folders]').check();
    await dlg.locator('button', { hasText: 'Continuar' }).click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.links.length === 4);
    let s = await x.storage(o, 'nt_data');
    const gOf = (st, title) => st.groups.find((g) => g.id === st.links.find((l) => l.title === title).groupId)?.name;
    assert.equal(gOf(s, 'Panelinha'), 'Receitas');
    assert.equal(gOf(s, 'Gmail'), 'Favoritos do navegador');
    // desfazer a importação
    await o.locator('#orgUndo').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.links.length === 1);
    assert.equal((await x.storage(o, 'nt_data')).groups.length, 1);

    // 2) pelos sites conhecidos, desmarcando um grupo na prévia
    await o.locator('#bmFile').setInputFiles(file);
    await dlg.waitFor();
    await dlg.locator('[name=impMode][value=local]').check();
    await dlg.locator('button', { hasText: 'Continuar' }).click();
    const prev = o.locator('.org-dlg:not(.imp-dlg)');
    await prev.locator('.org-g').first().waitFor();
    await prev.locator('.org-g', { hasText: 'Vídeos e música' }).locator('input').uncheck();
    await prev.locator('button', { hasText: 'Importar' }).click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.links.length === 4);
    s = await x.storage(o, 'nt_data');
    assert.equal(gOf(s, 'Gmail'), 'E-mail e comunicação');
    assert.equal(gOf(s, 'YouTube'), 'Favoritos do navegador', 'grupo desmarcado: vai para os favoritos');
    assert.equal(gOf(s, 'Panelinha'), 'Favoritos do navegador', 'sem categoria');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('levar à dock, menu das Configurações e restaurar ao original', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#layout');
    await showAdv(o);
    const d = await x.storage(o, 'nt_data');
    d.settings.widgetBg = { custom: true, bg: 'solid', opacity: 45, border: false, colorOn: true, color: '#aa3355' };
    d.settings.theme = 'claro';
    d.groups[0].name = 'Meus atalhos';
    d.settings.ai = { ...d.settings.ai, keys: { gemini: 'k-123' } };
    await x.seed(o, { nt_data: d });
    // "Levar para a dock" copia e abre as opções da dock
    await o.locator('#wbToDock').click();
    await o.waitForFunction(() => location.hash === '#clean' && !document.querySelector('#page-clean').hidden);
    assert.equal((await x.storage(o, 'nt_data')).settings.clean.dock.color, '#aa3355');
    assert.match(await o.locator('.toast, #toast').last().textContent(), /dock/i);
    // categoria do menu abre direto a primeira opção
    await o.click('.side-cat:has-text("Sistema")');
    await o.waitForFunction(() => location.hash === '#fluxo'); // Privacidade e sistema (0.9.8.4)
    // restaurar as configurações (com desfazer)
    await o.click('a.side-link[data-page="restaurar"]');
    await o.locator('#resetSettings').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.widgetBg.custom === false);
    let s = await x.storage(o, 'nt_data');
    assert.equal(s.groups[0].name, 'Meus atalhos', 'atalhos ficam');
    assert.equal(s.settings.ai.keys.gemini, 'k-123', 'chaves ficam');
    await o.waitForTimeout(1500);
    await o.locator('#resetUndo').waitFor();
    await o.locator('#resetUndo').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.widgetBg.custom === true);
    s = await x.storage(o, 'nt_data');
    assert.equal(s.settings.theme, 'claro');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
