import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

// 0.9.7.12: a dock de atalhos escolhe a tinta pelo papel de parede e reforça o vidro só quando precisa.
test('dock: contraste automático sobre papel claro, escuro e misturado', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const img = (kind) => p.evaluate(async (k) => {
      const cv = new OffscreenCanvas(64, 36); const g = cv.getContext('2d');
      if (k === 'stripes') { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#000000'; g.fillRect(i * 8, 0, 8, 36); } } else { g.fillStyle = k; g.fillRect(0, 0, 64, 36); }
      const b = await cv.convertToBlob();
      return new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(b); });
    }, kind);
    const data = await x.storage(p, 'nt_data');
    data.settings.bgEnabled = true;
    data.settings.clean = { on: false, dock: { on: true, normal: true, position: 'top', bg: 'glass', opacity: 30 } };
    data.groups = [{ id: 'g1', name: 'Trabalho', icon: '💼' }, { id: 'g2', name: 'Lazer', icon: '🎮' }];
    data.links = [['g1', 'Gmail', 'https://mail.google.com'], ['g1', 'Drive', 'https://drive.google.com'], ['g2', 'YouTube', 'https://youtube.com']].map(([g, t, u], i) => ({ id: `l${i}`, groupId: g, title: t, url: u, color: '#3366ff', favicon: '' }));
    const dock = p.locator('#ntDock');
    const state = () => dock.evaluate((b) => ({ ct: b.dataset.ct || '', boost: 'ctBoost' in b.dataset, alpha: b.style.getPropertyValue('--dk-alpha-auto') }));

    // céu claro: tinta escura, sem precisar reforçar
    await x.seed(p, { nt_data: data, nt_bg: await img('#e8eef6') });
    await p.locator('#ntDock[data-ct="light"] .dk-bar').waitFor();
    // a cor dos ícones é mesmo escura
    const lum = await dock.locator('.dk-item').first().evaluate((e) => { const g = new OffscreenCanvas(1, 1).getContext('2d'); g.fillStyle = getComputedStyle(e).color; g.fillRect(0, 0, 1, 1); const m = g.getImageData(0, 0, 1, 1).data; return m[0] + m[1] + m[2]; });
    assert.ok(lum < 200, `ícone devia ser escuro, soma rgb ${lum}`);

    // noite: tinta clara
    await p.evaluate(async (u) => chrome.storage.local.set({ nt_bg: u }), await img('#0b0d18'));
    await p.locator('#ntDock[data-ct="dark"]').waitFor();

    // misturado (preto e branco): nenhuma tinta chega ao mínimo com 30% → o vidro fica mais opaco
    await p.evaluate(async (u) => chrome.storage.local.set({ nt_bg: u }), await img('stripes'));
    await p.locator('#ntDock[data-ct-boost]').waitFor();
    const s = await state();
    assert.ok(Number(s.alpha) > 0.3 && Number(s.alpha) <= 0.96, JSON.stringify(s));
    const bgA = await dock.locator('.dk-bar').evaluate((e) => getComputedStyle(e).backgroundColor);
    assert.ok(!/,\s*0\.3\)$/.test(bgA), `o vidro devia estar mais opaco: ${bgA}`);

    // "Texto sobre o papel de parede: Claro" fixa a tinta clara
    let d = await x.storage(p, 'nt_data');
    d.settings.wallText = 'light';
    await x.seed(p, { nt_data: d });
    await p.locator('#ntDock[data-ct="dark"]').waitFor();

    // sem papel de parede: nada muda na dock
    d = await x.storage(p, 'nt_data');
    d.settings.bgEnabled = false;
    d.settings.wallText = 'auto';
    await x.seed(p, { nt_data: d });
    await p.waitForFunction(() => { const b = document.querySelector('#ntDock'); return b && !b.dataset.ct && !b.style.getPropertyValue('--dk-alpha-auto'); });
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
