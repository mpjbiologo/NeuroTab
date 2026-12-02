// 0.9.3.14: widgets com as mesmas opções de fundo e cor da dock.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

test('fundo dos widgets como o da dock, e cor própria na dock', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    await p.locator('.widget').first().waitFor();
    assert.equal(await p.evaluate(() => document.documentElement.dataset.wbg), undefined, 'padrão: estilo do editor visual');

    const d = await x.storage(p, 'nt_data');
    d.settings.widgetBg = { custom: true, bg: 'solid', opacity: 100, border: false, colorOn: true, color: '#f5f0e6' };
    d.settings.clean = { dock: { on: true, normal: true, bg: 'solid', opacity: 100, colorOn: true, color: '#f5f0e6' } };
    await x.seed(p, { nt_data: d });
    await p.waitForFunction(() => document.documentElement.dataset.wbg === 'solid');
    const w = await p.locator('.widget').first().evaluate((e) => { const c = getComputedStyle(e); return { bg: c.backgroundColor, border: c.borderTopColor, color: c.color }; });
    assert.match(w.bg, /245, 240, 230|0\.96|oklch/, `fundo com a cor escolhida: ${w.bg}`);
    assert.match(w.color, /20, 22, 28/, 'texto escuro sobre fundo claro');
    assert.match(w.border, /rgba\(0, 0, 0, 0\)|transparent/);

    // a dock usa a mesma cor
    const bar = p.locator('#ntDock .dk-bar');
    await bar.waitFor();
    assert.equal(await p.locator('#ntDock').evaluate((e) => e.style.getPropertyValue('--dk-base')), '#f5f0e6');

    // opções: o botão "Igual à dock" copia o visual
    const o = await x.open('src/options.html');
    await o.locator('[data-k="widgetBg.custom"]').waitFor({ state: 'attached' });
    const d2 = await x.storage(o, 'nt_data');
    d2.settings.clean.dock = { ...d2.settings.clean.dock, bg: 'glass', opacity: 55, colorOn: false };
    await x.seed(o, { nt_data: d2 });
    await o.evaluate(() => document.getElementById('wbFromDock').click());
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.settings.widgetBg.opacity === 55);
    const wb = (await x.storage(o, 'nt_data')).settings.widgetBg;
    assert.deepEqual([wb.custom, wb.bg, wb.colorOn], [true, 'glass', false]);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('ícones dos grupos por tema e caixas de texto que reagem ao fundo (0.9.4.1)', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#atalhos');
    const d = await x.storage(o, 'nt_data');
    d.groups = [{ id: 'g1', name: 'Trabalho', icon: '📁' }, { id: 'g2', name: 'Faculdade', icon: '📁' }];
    d.links = [{ id: 'l1', groupId: 'g1', title: 'Gmail', url: 'https://mail.google.com', color: '#3366ff', favicon: '' }];
    await x.seed(o, { nt_data: d });
    await o.locator('#groupIcons .gi-row').nth(1).waitFor();
    // sugestão pelo nome, com prévia
    await o.locator('#giLocal').click();
    await o.locator('.gi-dlg .gi-prev').nth(1).waitFor();
    await o.locator('.gi-dlg .gi-prev input').nth(1).uncheck();
    await o.locator('.gi-dlg button', { hasText: 'Aplicar' }).click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.groups[0].icon === '💼');
    assert.equal((await x.storage(o, 'nt_data')).groups[1].icon, '📁', 'desmarcado não troca');
    // seletor por tema
    await o.locator('#groupIcons .gi-cell').nth(1).click();
    await o.locator('.gi-dlg .gi-tabs button', { hasText: 'Estudos' }).click();
    await o.locator('.gi-dlg .gi-grid button[title="🎓"]').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.groups[1].icon === '🎓');
    // estilo de traço na barra de grupos
    const d2 = await x.storage(o, 'nt_data');
    d2.settings.groupIconStyle = 'line';
    d2.settings.bgEnabled = true;
    d2.settings.widgets = [{ id: 'capture', w: 6 }];
    d2.settings.widgetBg = { custom: true, bg: 'glass', opacity: 25, border: true, colorOn: false, color: '#2a3350' };
    const p = await x.open('src/newtab.html');
    const img = await p.evaluate(async () => { const cv = new OffscreenCanvas(64, 36); const g = cv.getContext('2d'); g.fillStyle = '#f4efe6'; g.fillRect(0, 0, 64, 36); const b = await cv.convertToBlob(); return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); }); });
    await x.seed(p, { nt_data: d2, nt_bg: img });
    await p.locator('#railGroups .gicon.gi-line svg').first().waitFor();
    assert.equal(await p.locator('#railGroups .gicon').first().getAttribute('data-emoji'), '💼');
    // vidro fino sobre papel de parede claro: campo claro, letra escura
    await p.locator('.widget.fx-light.fx-see').waitFor();
    const color = await p.locator('.widget.fx-light textarea').first().evaluate((e) => getComputedStyle(e).color);
    assert.match(color, /oklch\(0\.2|rgb\(2\d, 2\d, 3\d\)|rgb\(1\d, 2\d, 2\d\)/, color);
    // desligado nas Configurações: volta ao normal
    d2.settings.fieldsAdapt = false;
    await x.seed(p, { nt_data: d2 }, { reload: false });
    await p.waitForFunction(() => !document.querySelector('.fx-light, .fx-dark'));
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('organizar atalhos por categoria, com prévia e desfazer (0.9.4.1)', async () => {
  const x = await launch();
  try {
    const o = await x.open('src/options.html#atalhos');
    const d = await x.storage(o, 'nt_data');
    d.groups = [{ id: 'g1', name: 'Geral', icon: '📁' }];
    d.links = [['Gmail', 'https://mail.google.com'], ['Instagram', 'https://instagram.com'], ['YouTube', 'https://youtube.com'], ['Blog', 'https://exemplo-pessoal.net']]
      .map(([title, url], i) => ({ id: `l${i}`, groupId: 'g1', title, url, color: '#3366ff', favicon: '' }));
    await x.seed(o, { nt_data: d });
    await o.locator('#orgLocal').click();
    await o.locator('.org-dlg .org-g').nth(2).waitFor();
    assert.match(await o.locator('.org-dlg').textContent(), /Ficam onde estão: 1 atalho/);
    await o.locator('.org-dlg .org-g', { hasText: 'Vídeos e música' }).locator('input').uncheck();
    await o.locator('#orgRmEmpty').check();
    await o.locator('.org-dlg button', { hasText: 'Organizar' }).click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.groups.length === 3);
    const after = await x.storage(o, 'nt_data');
    const gOf = (t) => after.groups.find((g) => g.id === after.links.find((l) => l.title === t).groupId).name;
    assert.equal(gOf('Gmail'), 'E-mail e comunicação');
    assert.equal(gOf('Instagram'), 'Redes sociais');
    assert.equal(gOf('YouTube'), 'Geral', 'grupo desmarcado não muda');
    assert.equal(gOf('Blog'), 'Geral');
    // desfazer
    await o.locator('#orgUndo').waitFor();
    await o.locator('#orgUndo').click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.groups.length === 1);
    assert.ok((await x.storage(o, 'nt_data')).links.every((l) => l.groupId === 'g1'));
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('organizar atalhos e escolher ícones com a IA (0.9.4.1)', async () => {
  const sent = [];
  const x = await launch({ ai: (sys, body) => {
    if (sys.includes('organiza atalhos')) { sent.push(JSON.stringify(body)); return JSON.stringify({ grupos: [{ nome: 'Trabalho', icone: '💼', atalhos: ['l0', 'l1'] }, { nome: 'Diversão', icone: '🎮', atalhos: ['l2'] }] }); }
    return undefined;
  } });
  try {
    const o = await x.open('src/options.html#atalhos');
    const d = await x.storage(o, 'nt_data');
    d.settings.ai = { ...d.settings.ai, provider: 'gemini', keys: { gemini: 'chave-de-teste' }, autoEnrich: false };
    d.groups = [{ id: 'g1', name: 'Geral', icon: '📁' }];
    d.links = [['Gmail', 'https://mail.google.com/mail/u/0/?token=abc'], ['Drive', 'https://drive.google.com'], ['Jogo', 'https://jogo.example.com']]
      .map(([title, url], i) => ({ id: `l${i}`, groupId: 'g1', title, url, color: '#3366ff', favicon: '' }));
    await x.seed(o, { nt_data: d });
    await o.locator('#orgAI').click();
    await o.locator('.org-dlg .org-g').nth(1).waitFor();
    await o.locator('#orgRmEmpty').check();
    await o.locator('.org-dlg button', { hasText: 'Organizar' }).click();
    await o.waitForFunction(async () => (await chrome.storage.local.get('nt_data')).nt_data.groups.map((g) => g.name).join() === 'Trabalho,Diversão');
    assert.ok(sent.length && !sent.join().includes('token=abc') && sent.join().includes('mail.google.com'), 'só o domínio vai para a IA');
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
