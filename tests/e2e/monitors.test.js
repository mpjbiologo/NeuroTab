import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

// 0.9.8.1: vários monitores (cada um com os seus itens) e qualidade do fundo animado
async function until(page, fn, arg, ms = 12000) {
  const end = Date.now() + ms;
  for (;;) {
    const v = await page.evaluate(fn, arg);
    if (v) return v;
    if (Date.now() > end) throw new Error('tempo esgotado: ' + fn.toString().slice(0, 120));
    await page.waitForTimeout(200);
  }
}
const zoomOf = (p) => p.evaluate(async () => chrome.tabs.getZoom((await chrome.tabs.getCurrent()).id));
const canvases = (p) => p.evaluate(() => document.querySelectorAll('#bg canvas').length);

test('vários monitores: fundo e tamanho próprios; arrastar para outro monitor troca sozinho', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const d = await x.storage(p, 'nt_data');
    d.settings.monitors = { on: true, autoArrange: true, list: {} };
    d.settings.bgEnabled = true; d.settings.bgMode = 'image';
    await x.seed(p, { nt_data: d });
    // este monitor foi registrado
    const id = await p.evaluate(async () => (await import('/src/lib/monitor-view.js')).currentMonitorId());
    const reg = (await x.storage(p, 'nt_data')).settings.monitors.list;
    assert.deepEqual(Object.keys(reg), [id]);
    // fundo animado e 125% só neste monitor
    await p.evaluate(async (mid) => {
      const { setOwn } = await import('/src/lib/monitors.js');
      const r = await chrome.storage.local.get('nt_data');
      const s = r.nt_data.settings;
      let ms = setOwn(s.monitors, mid, 'bg', true, { ...s, bgMode: 'anim', anim: { style: 'malha' } });
      ms = setOwn(ms, mid, 'zoom', true, { ...s, uiZoom: 125 });
      s.monitors = ms;
      await chrome.storage.local.set({ nt_data: r.nt_data });
    }, id);
    await p.reload();
    await until(p, () => document.querySelectorAll('#bg canvas').length > 0);
    await until(p, async () => (await chrome.tabs.getZoom((await chrome.tabs.getCurrent()).id)) === 1.25);
    assert.equal((await x.storage(p, 'nt_data')).settings.bgMode, 'image', 'o padrão continua imagem');

    // a janela "vai" para um monitor 2560×1440: sem itens próprios → padrão (imagem, 100%)
    const cdp = await x.ctx.newCDPSession(p);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 850, deviceScaleFactor: 1, mobile: false, screenWidth: 2560, screenHeight: 1440 });
    await until(p, () => document.querySelectorAll('#bg canvas').length === 0);
    assert.equal(await zoomOf(p), 1);
    await until(p, async () => Object.keys((await chrome.storage.local.get('nt_data')).nt_data.settings.monitors.list).length === 2);
    // um monitor em pé ganha arrumação própria dos widgets
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 800, height: 1200, deviceScaleFactor: 1, mobile: false, screenWidth: 1080, screenHeight: 1920 });
    const tall = await until(p, async () => Object.values((await chrome.storage.local.get('nt_data')).nt_data.settings.monitors.list).find((m) => m.h === 1920));
    assert.deepEqual(tall.own, ['widgets']);
    // de volta ao primeiro monitor: o fundo animado volta
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 850, deviceScaleFactor: 1, mobile: false, screenWidth: 1366, screenHeight: 850 }); // a tela do começo
    await until(p, () => document.querySelectorAll('#bg canvas').length > 0);

    // Configurações abertas neste monitor: o aviso no topo e marcar a dock como própria
    const o = await x.open('src/options.html#monitores');
    await o.locator('#monBanner:not([hidden])', { hasText: 'Fundo' }).waitFor();
    await o.locator(`[data-mon="${id}"] [data-own=dock]`).check();
    await until(o, async (mid) => (await chrome.storage.local.get('nt_data')).nt_data.settings.monitors.list[mid].own.includes('dock'), id);
    // mudar a dock nesta tela vale só para este monitor
    await o.evaluate(async () => {
      const { loadData, saveData } = await import('/src/lib/store.js');
      const dd = await loadData(); dd.settings.dockPosition = 'right'; await saveData(dd);
    });
    const saved = (await x.storage(o, 'nt_data')).settings;
    assert.equal(saved.dockPosition, 'left');
    assert.equal(saved.monitors.list[id].over.dock.dockPosition, 'right');
    assert.equal(await canvases(p) > 0, true);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('qualidade do fundo animado: resolução real e nunca acima do monitor', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const d = await x.storage(p, 'nt_data');
    d.settings.bgEnabled = true; d.settings.bgMode = 'anim';
    const mode = async (quality) => {
      d.settings.anim = { style: 'malha', quality };
      await x.seed(p, { nt_data: d }, { reload: false });
      await p.waitForTimeout(400);
      return p.evaluate(() => globalThis.__ntAnim.engine.mode);
    };
    // janela de 1366×850 com escala 100%
    assert.equal((await mode('low')).H, 540);
    assert.equal((await mode('sd')).H, 720);
    const u = await mode('uhd');
    assert.equal(u.H, 850); assert.equal(u.capped, true);
    assert.equal((await mode('native')).H, 850);
    assert.equal((await mode('auto')).H, 850);
    // escala 200%: a Nativa usa os pixels reais
    const cdp = await x.ctx.newCDPSession(p);
    await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 850, deviceScaleFactor: 2, mobile: false });
    await p.waitForTimeout(500);
    assert.equal((await mode('native')).H, 1700);
    assert.equal((await mode('hd')).H, 1080);
    // a página de opções mostra o que cada opção dá neste monitor
    const o = await x.open('src/options.html#fundo-animado');
    assert.match(await o.textContent('#animQualityInfo'), /Este monitor: \d+×\d+/);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
