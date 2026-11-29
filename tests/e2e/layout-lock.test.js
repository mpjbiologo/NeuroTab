// Travar o layout e a galeria "＋ Widget" (0.9.3.5, #87), de ponta a ponta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

const settingsOf = (p) => p.evaluate(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings);

test('galeria ＋ Widget: busca, categorias, prévia, requisitos, na tela e remover; Enter adiciona o primeiro', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.click('#editLayout');
    await p.click('#addWidget');
    const dlg = p.locator('#widgetDlg[open]');
    await dlg.waitFor();
    assert.equal(await p.evaluate(() => document.activeElement.id), 'widgetSearch', 'a busca já vem com o cursor');
    const total = await dlg.locator('.wcard').count();
    assert.ok(total >= 20);
    // busca por palavra que não está no nome
    await p.fill('#widgetSearch', 'pomodoro');
    assert.deepEqual(await dlg.locator('.wcard').evaluateAll((els) => els.map((e) => e.dataset.id)), ['clock']);
    await p.fill('#widgetSearch', 'gmail');
    await dlg.locator('.wcard[data-id=email]').waitFor();
    assert.match(await dlg.locator('.wcard[data-id=email] .wcard-needs').textContent(), /conta Google/, 'mostra o que precisa');
    await p.fill('#widgetSearch', 'xyz inexistente');
    await dlg.locator('.wcard-empty').waitFor();
    // categoria
    await p.fill('#widgetSearch', '');
    await dlg.locator('.wpick-cats button:has-text("Ferramentas")').click();
    const tools = await dlg.locator('.wcard').evaluateAll((els) => els.map((e) => e.dataset.id));
    assert.ok(tools.includes('calc') && tools.includes('clock') && !tools.includes('brain'));
    assert.ok(await dlg.locator('.wcard[data-id=calc] .wcard-prev').count(), 'prévia leve');
    // na tela: o cérebro já está (padrão) e pode ser removido daqui
    await dlg.locator('.wpick-cats button:has-text("Na tela")').click();
    const on = await dlg.locator('.wcard').evaluateAll((els) => els.map((e) => e.dataset.id));
    assert.ok(on.length >= 1 && on.every((id) => id));
    const first = on[0];
    await dlg.locator(`.wcard[data-id="${first}"] button:has-text("Remover")`).click();
    await p.waitForFunction(async (id) => !(await chrome.storage.local.get('nt_data')).nt_data.settings.widgets.some((w) => w.id === id), first);
    // Enter na busca adiciona o primeiro resultado
    await dlg.locator('.wpick-cats button:has-text("Todos")').click();
    await p.fill('#widgetSearch', 'calculadora');
    await p.press('#widgetSearch', 'Enter');
    await p.locator('#widgets .widget[data-id=calc]').waitFor();
    assert.equal(await p.locator('#widgetDlg[open]').count(), 0);
    if (process.env.NT_SHOTS) { await p.click('#addWidget'); await p.waitForTimeout(200); await p.screenshot({ path: 'test-results/galeria.png' }); await p.keyboard.press('Escape'); }
    // celular: uma coluna
    await p.setViewportSize({ width: 390, height: 800 });
    await p.click('#addWidget');
    const cols = await p.locator('#widgetList').evaluate((el) => getComputedStyle(el).gridTemplateColumns.split(' ').length);
    assert.equal(cols, 1);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('travar o layout: nada se move nem muda de tamanho, o conteúdo funciona; vale por layout salvo', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.click('#editLayout');
    await p.click('#modeFree');
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.layoutMode === 'free');
    await p.click('#layoutLock');
    assert.equal(await p.getAttribute('#layoutLock', 'aria-pressed'), 'true');
    assert.ok(await p.isDisabled('#addWidget') && await p.isDisabled('#modeGrid'));
    await p.locator('#lockHint:visible').waitFor();
    assert.equal(await p.locator('.widget .wtools:visible').count(), 0, 'sem os botões de tamanho e remover');
    assert.equal((await settingsOf(p)).layoutLock, true);
    await p.click('#doneEdit');
    assert.ok(await p.evaluate(() => document.body.classList.contains('layout-locked')));
    assert.ok(await p.locator('#editLayout.locked').count(), 'indicador no botão 🧩');
    // tentar arrastar pelo cabeçalho no modo livre: não se move
    const card = p.locator('#widgets .widget').first();
    const before = await card.boundingBox();
    const head = await card.locator('header .wt').boundingBox();
    await p.mouse.move(head.x + 10, head.y + head.height / 2);
    await p.mouse.down();
    await p.mouse.move(head.x + 200, head.y + 160, { steps: 8 });
    await p.mouse.up();
    const after = await card.boundingBox();
    assert.deepEqual([Math.round(after.x), Math.round(after.y)], [Math.round(before.x), Math.round(before.y)], 'travado: não moveu');
    const s1 = await settingsOf(p);
    // o conteúdo continua: escrever na captura
    const cap = p.locator('.widget[data-id=capture] textarea, .widget[data-id=capture] input').first();
    if (await cap.count()) { await cap.fill('teste com layout travado'); assert.equal(await cap.inputValue(), 'teste com layout travado'); }
    // destravar e mover
    await p.click('#editLayout');
    await p.click('#layoutLock');
    await p.click('#doneEdit');
    await p.mouse.move(head.x + 10, head.y + head.height / 2);
    await p.mouse.down();
    await p.mouse.move(head.x + 200, head.y + 160, { steps: 8 });
    await p.mouse.up();
    await p.waitForFunction((prev) => {
      return chrome.storage.local.get('nt_data').then((r) => JSON.stringify(r.nt_data.settings.widgets) !== prev);
    }, JSON.stringify(s1.widgets));
    // vale por layout salvo: "Trabalho" travado, "Casa" livre
    const data = await p.evaluate(async () => (await chrome.storage.local.get('nt_data')).nt_data);
    data.settings.layouts = [
      { id: 'L1', name: 'Trabalho', widgets: data.settings.widgets, mode: 'free', freeFixed: data.settings.freeFixed || {}, locked: true },
      { id: 'L2', name: 'Casa', widgets: data.settings.widgets, mode: 'grid', freeFixed: {}, locked: false }];
    data.settings.activeLayout = '';
    await x.seed(p, { nt_data: data });
    await p.click('#editLayout');
    await p.selectOption('#layoutSel', 'L1');
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.layoutLock === true);
    assert.equal(await p.getAttribute('#layoutLock', 'aria-pressed'), 'true');
    await p.selectOption('#layoutSel', 'L2');
    await p.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.layoutLock === false);
    assert.equal(await p.getAttribute('#layoutLock', 'aria-pressed'), 'false');
    await p.click('#layoutLock');
    const s = await settingsOf(p);
    assert.deepEqual(s.layouts.map((l) => [l.name, l.locked]), [['Trabalho', true], ['Casa', true]], 'travar vale para o layout aberto');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
