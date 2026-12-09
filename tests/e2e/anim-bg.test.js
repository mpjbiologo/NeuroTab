import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch } from './helpers.js';

// 0.9.8.0: fundo animado (30 estilos + fórmula), vídeo de fundo e som
const visibleCanvas = (p) => p.evaluate(() => {
  const c = [...document.querySelectorAll('#bg canvas')].find((x) => x.style.display !== 'none');
  if (!c) return null;
  const g = document.createElement('canvas'); g.width = 40; g.height = 24;
  const k = g.getContext('2d'); k.drawImage(c, 0, 0, 40, 24);
  const d = k.getImageData(0, 0, 40, 24).data;
  let sum = 0; const seen = new Set();
  for (let i = 0; i < d.length; i += 4) { sum += d[i] + d[i + 1] + d[i + 2]; seen.add((d[i] >> 4) * 256 + (d[i + 1] >> 4) * 16 + (d[i + 2] >> 4)); }
  return { kind: c.className, sum, colors: seen.size, sig: Array.from(d.slice(0, 400)).join(',') };
});

test('fundo animado: todos os estilos desenham, sem erro', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const ids = await p.evaluate(async () => Object.keys((await import('/src/lib/anim/styles.js')).STYLE_INFO));
    assert.equal(ids.length, 31);
    const d = await x.storage(p, 'nt_data');
    d.settings.bgEnabled = true;
    d.settings.bgMode = 'anim';
    const bad = [];
    for (const id of ids) {
      d.settings.anim = { ...(d.settings.anim || {}), style: id, formula: 'fract(r*4 - t*0.5)' };
      await x.seed(p, { nt_data: d }, { reload: false });
      await p.waitForTimeout(450);
      const v = await visibleCanvas(p);
      if (!v || v.colors < 2) bad.push(`${id}: ${JSON.stringify(v && { kind: v.kind, colors: v.colors })}`);
    }
    assert.deepEqual(bad, []);
    // anima de verdade: dois momentos diferentes
    d.settings.anim.style = 'malha';
    await x.seed(p, { nt_data: d }, { reload: false });
    const a = (await visibleCanvas(p)).sig;
    await p.waitForTimeout(700);
    assert.notEqual((await visibleCanvas(p)).sig, a);
    // os estilos de ponto usam a placa de vídeo quando há WebGL
    d.settings.anim.style = 'julia';
    await x.seed(p, { nt_data: d }, { reload: false });
    await p.waitForTimeout(300);
    const mode = await p.evaluate(() => globalThis.__ntAnim.engine.mode.pix);
    assert.ok(['gl', 'cpu'].includes(mode), mode);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('fundo animado: reduzir movimento deixa parado; aba escondida para; contraste acompanha', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const d = await x.storage(p, 'nt_data');
    d.settings.bgEnabled = true;
    d.settings.bgMode = 'anim';
    d.settings.anim = { style: 'malha' };
    await x.seed(p, { nt_data: d });
    await p.locator('#hero.wall-dark').waitFor({ timeout: 10000 }); // o contraste mede o próprio desenho (escuro → texto claro)
    assert.equal(await p.evaluate(() => document.body.dataset.wallTone), 'dark');
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.waitForTimeout(400);
    assert.equal(await p.evaluate(() => globalThis.__ntAnim.engine.running), false);
    const a = (await visibleCanvas(p)).sig;
    await p.waitForTimeout(600);
    assert.equal((await visibleCanvas(p)).sig, a, 'parado');
    await p.emulateMedia({ reducedMotion: 'no-preference' });
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => globalThis.__ntAnim.engine.running), true);
    // trocar para imagem desliga o motor
    d.settings.bgMode = 'image';
    await x.seed(p, { nt_data: d }, { reload: false });
    await p.waitForTimeout(300);
    assert.equal(await p.evaluate(() => document.querySelectorAll('#bg canvas').length), 0);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('fórmula inválida avisa e não quebra; som da Ponte sem permissão avisa', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/newtab.html');
    const d = await x.storage(p, 'nt_data');
    d.settings.bgEnabled = true;
    d.settings.bgMode = 'anim';
    d.settings.anim = { style: 'formula', formula: 'r = sin(x*5 + t)*0.5 + 0.5; g = som; b = graves', audio: { source: 'ponte' } };
    await x.seed(p, { nt_data: d });
    await p.waitForTimeout(500);
    const v = await visibleCanvas(p);
    assert.ok(v && v.colors > 1, JSON.stringify(v));
    await p.locator('.toast', { hasText: /Ponte/ }).waitFor({ timeout: 6000 });
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});
