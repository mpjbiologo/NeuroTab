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
