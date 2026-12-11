// Configurações (#46): categorias na lateral com sub-abas, uma página por vez, busca, links antigos,
// voltar/avançar do navegador e gaveta em telas estreitas.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

const visible = (p) => p.$$eval('.pane', (ps) => ps.filter((x) => !x.hidden).map((x) => x.dataset.page));

test('lateral com sub-abas, links antigos, busca e histórico', async () => {
  const x = await launch({ viewport: { width: 1440, height: 900 } });
  try {
    const p = await x.open('src/options.html');
    assert.deepEqual(await visible(p), ['tema'], 'abre em Aparência › Tema, uma página por vez');

    // todas as sub-abas existem e cada uma tem conteúdo
    const pages = await p.$$eval('.pane', (els) => els.map((e) => e.dataset.page));
    assert.equal(pages.length, 56, '56 páginas');
    assert.equal(await p.locator('.side-cat').count(), 10, '0.9.8.4: 9 categorias + Apoie');
    for (const id of pages) assert.ok((await p.textContent(`#page-${id}`)).trim().length > 20, `página vazia: ${id}`);
    // categoria com sub-abas abre e só ela fica aberta
    await p.click('.side-cat:has-text("Voz")');
    assert.deepEqual(await visible(p), ['voz'], 'clicar na categoria já abre a primeira opção');
    await p.click('a.side-link[data-page="voz-leitura"]');
    assert.deepEqual(await visible(p), ['voz-leitura']);
    assert.match(await p.textContent('#crumb'), /Voz\s*›\s*Leitura em voz alta/);
    assert.equal(await p.locator('.side-group.open').count(), 1);
    assert.ok(p.url().endsWith('#voz-leitura'));
    // voltar do navegador
    await p.goBack();
    await p.goBack();
    await p.waitForFunction(() => !document.querySelector('#page-tema').hidden);
    // links antigos (#ia, #notas, #backup…) continuam levando ao lugar certo
    for (const [old, page] of [['ia', 'ia'], ['notas', 'keep'], ['backup', 'importar'], ['midia', 'imagens'], ['geral', 'tema'], ['contas', 'contas'], ['fundos', 'fundo'], ['widgets', 'neuropilot'], ['privacidade', 'fluxo'], ['neuropilot', 'neuropilot']]) {
      await p.evaluate((h) => { location.hash = h; }, old);
      await p.waitForFunction((pg) => !document.querySelector('#page-' + pg).hidden, page);
    }
    // busca: filtra a lateral e Enter abre a primeira
    await p.keyboard.press('Escape');
    await p.locator('body').click({ position: { x: 900, y: 20 } });
    await p.keyboard.press('/');
    assert.equal(await p.evaluate(() => document.activeElement.id), 'setSearch', '"/" vai para a busca');
    await p.keyboard.type('whisper');
    const found = await p.$$eval('.side-link', (els) => els.filter((e) => !e.parentElement.hidden && e.closest('.side-group:not([hidden])')).map((e) => e.dataset.page));
    assert.equal(found[0], 'voz');
    assert.ok(found.every((f) => f.startsWith('voz')), 'só páginas de voz: ' + found);
    await p.keyboard.press('Enter');
    assert.deepEqual(await visible(p), ['voz']);
    await p.fill('#setSearch', 'xyzabc');
    assert.equal(await p.isVisible('.side-empty'), true);
    await p.press('#setSearch', 'Escape');
    assert.equal(await p.locator('.side-group[hidden]').count(), 0);
    // doar leva à página Apoie
    await p.click('#donateBtn');
    assert.deepEqual(await visible(p), ['apoie']);
    // opções simples lado a lado: a página usa a largura (2 colunas na tela grande)
    await p.evaluate(() => { location.hash = 'layout'; });
    await p.waitForFunction(() => !document.querySelector('#page-layout').hidden);
    const xs = await p.$$eval('#page-layout > .opt:not(.wide)', (els) => [...new Set(els.map((e) => Math.round(e.getBoundingClientRect().left)))]);
    assert.ok(xs.length >= 2, 'duas colunas de opções');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('celular: a lateral vira gaveta', async () => {
  const x = await launch({ viewport: { width: 390, height: 800 } });
  try {
    const p = await x.open('src/options.html#pesquisa');
    const box = async () => (await p.locator('#side').boundingBox());
    assert.ok((await box()).x + (await box()).width <= 1, 'gaveta fechada fora da tela');
    await p.click('#menuBtn');
    await p.waitForTimeout(350);
    assert.ok((await box()).x >= -1, 'gaveta aberta');
    assert.equal(await p.getAttribute('#menuBtn', 'aria-expanded'), 'true');
    await p.click('.side-cat:has-text("Contas")');
    await p.click('a.side-link[data-page="exportar"]');
    await p.waitForTimeout(350);
    assert.deepEqual(await visible(p), ['exportar']);
    assert.ok((await box()).x + (await box()).width <= 1, 'escolher fecha a gaveta');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('0.9.8.4: Fundos como submenu, abas no topo, básico e avançado, busca que leva à opção e selo "Novo"', async () => {
  const x = await launch({ viewport: { width: 1440, height: 900 } });
  try {
    const p = await x.open('src/options.html#tema');
    // submenu Fundos dentro de Aparência
    const sub = p.locator('.side-group[data-cat="aparencia"] .side-subcat');
    assert.match(await sub.textContent(), /Fundos/);
    await sub.click();
    assert.deepEqual(await visible(p), ['fundo'], 'o submenu abre a primeira página de fundos');
    assert.match(await p.textContent('#crumb'), /Aparência\s*›\s*🖼️ Fundos\s*›/);
    assert.equal(await p.locator('.side-subgroup.open').count(), 1);
    // abas no topo: as páginas do submenu; troca pela aba e pelo teclado
    const tabs = await p.$$eval('#pageTabs .page-tab', (els) => els.map((e) => e.dataset.page));
    assert.deepEqual(tabs, ['fundo', 'slides', 'fundo-animado', 'fundo-formula', 'fundo-som', 'fundo-video']);
    await p.click('#pageTabs .page-tab[data-page="fundo-animado"]');
    assert.deepEqual(await visible(p), ['fundo-animado']);
    assert.equal(await p.getAttribute('#pageTabs .page-tab[data-page="fundo-animado"]', 'aria-selected'), 'true');
    await p.focus('#pageTabs .page-tab[data-page="fundo-animado"]');
    await p.keyboard.press('ArrowRight');
    await p.keyboard.press('Enter');
    assert.deepEqual(await visible(p), ['fundo-formula']);
    // na Aparência, as abas têm um atalho para o submenu Fundos
    await p.click('#pageTabs');
    await p.evaluate(() => { location.hash = 'tema'; });
    await p.waitForFunction(() => !document.querySelector('#page-tema').hidden);
    assert.ok(await p.locator('#pageTabs .page-tab.to-sub', { hasText: 'Fundos' }).count());

    // básico e avançado: escondido por padrão, lembrado
    await p.evaluate(() => { location.hash = 'clean'; });
    await p.waitForFunction(() => !document.querySelector('#page-clean').hidden);
    const adv = p.locator('#page-clean > .opt.adv').first();
    assert.equal(await adv.isVisible(), false, 'avançado escondido');
    assert.match(await p.textContent('#advToggle'), /Mostrar avançado \(\d+\)/);
    await p.click('#advToggle');
    assert.equal(await adv.isVisible(), true);
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_options_ui')).nt_options_ui?.adv === true);
    await p.reload();
    await p.waitForFunction(() => document.body.classList.contains('show-adv'));
    await p.click('#advToggle');
    await p.waitForFunction(() => !document.body.classList.contains('show-adv'));
    // página sem avançado: botão some
    await p.evaluate(() => { location.hash = 'timer'; });
    await p.waitForFunction(() => !document.querySelector('#page-timer').hidden);
    assert.equal(await p.isVisible('#advToggle'), false);

    // busca leva à opção (e mostra as avançadas se precisar)
    await p.fill('#setSearch', 'pausar na bateria');
    await p.press('#setSearch', 'Enter');
    assert.deepEqual(await visible(p), ['fundo-animado']);
    const hit = p.locator('#page-fundo-animado > .opt.hit');
    await hit.waitFor();
    assert.match(await hit.textContent(), /Pausar na bateria/);
    assert.equal(await hit.isVisible(), true, 'opção avançada apareceu');
    await p.press('#setSearch', 'Escape');

    // selo "Novo": na lateral até visitar; a página visitada perde o selo
    await p.evaluate(() => chrome.storage.local.remove('nt_options_ui'));
    await p.goto(p.url().replace(/#.*/, '#tema'));
    const dot = p.locator('a.side-link[data-page="ia-aprendeu"] .new-dot');
    await dot.waitFor({ state: 'attached' });
    assert.ok(await p.locator('.side-cat.has-new').count() >= 2, 'categoria com novidade marcada');
    await p.evaluate(() => { location.hash = 'ia-aprendeu'; });
    await p.waitForFunction(() => !document.querySelector('#page-ia-aprendeu').hidden);
    assert.equal(await p.locator('#page-ia-aprendeu .new-badge').first().isVisible(), true, 'na primeira visita, o selo aparece na página');
    await dot.waitFor({ state: 'detached' });
    await p.evaluate(() => { location.hash = 'tema'; });
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_options_ui')).nt_options_ui?.seen?.['ia-aprendeu']);
    await p.reload();
    await p.locator('a.side-link[data-page="ia-aprendeu"]').waitFor({ state: 'attached' });
    await p.waitForTimeout(300); // as escolhas lembradas chegam logo depois de abrir
    assert.equal(await p.locator('a.side-link[data-page="ia-aprendeu"] .new-dot').count(), 0, 'visitada: sem selo na lateral');
    await p.evaluate(() => { location.hash = 'ia-aprendeu'; });
    await p.waitForFunction(() => document.querySelector('#page-ia-aprendeu')?.classList.contains('seen-new'));
    assert.equal(await p.locator('#page-ia-aprendeu .new-badge').first().isVisible(), false);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
