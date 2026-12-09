import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeAnim, sanitizeVideo, ANIM_DEFAULT, paletteFor, exportFormulas, importFormulas } from '../../src/lib/anim/settings.js';
import { STYLE_IDS, STYLES, STYLE_INFO, initState } from '../../src/lib/anim/styles.js';
import { mergeSettings } from '../../src/lib/store.js';

test('30 estilos prontos + a fórmula, cada um com desenho', () => {
  const ready = STYLE_IDS.filter((id) => id !== 'formula');
  assert.equal(ready.length, 30);
  assert.equal(STYLES.reduce((n, [, l]) => n + l.length, 0), 31);
  for (const id of ready) assert.ok(STYLE_INFO[id].draw || STYLE_INFO[id].pix, id);
});

test('todos os estilos 2d desenham sem erro num canvas de mentira', () => {
  const calls = new Proxy({}, { get: (o, k) => (k in o ? o[k] : () => ({ addColorStop() {} })), set: (o, k, v) => { o[k] = v; return true; } });
  const c = ['#000000', '#ff0000', '#00ff00', '#0000ff'];
  for (const id of STYLE_IDS) {
    const info = STYLE_INFO[id];
    if (info.kind !== '2d') continue;
    const s = initState(320, 180);
    for (let k = 0; k < 3; k++) info.draw({ g: calls, W: 320, H: 180, t: k, c, i: 0.7, sp: 0.5, au: { level: 0.5, bass: 0.5, mid: 0.5, treble: 0.5 }, mx: 10, my: 10, s });
  }
});

test('estilos de ponto: a versão do processador dá cores válidas', () => {
  const pc = [[0, 0, 0], [255, 0, 0], [0, 255, 0], [0, 0, 255]];
  for (const id of ['mandel', 'julia', 'plasma']) {
    const k = { t: 3, i: 0.8, au: { level: 0, bass: 0, mid: 0, treble: 0 }, pc };
    for (const [x, y] of [[0, 0], [0.5, -0.3], [-1.2, 0.9]]) {
      const v = STYLE_INFO[id].pix.cpu(x, y, k);
      assert.equal(v.length, 3);
      assert.ok(v.every((n) => Number.isFinite(n) && n >= 0 && n <= 320), `${id} ${v}`);
    }
  }
});

test('opções: padrão, limites e valores inválidos', () => {
  assert.deepEqual(sanitizeAnim(undefined), ANIM_DEFAULT);
  const a = sanitizeAnim({ style: 'nada', speed: 500, intensity: -3, fps: 144, colors: ['#ABCDEF', 'x'], formula: 'alert(1)', audio: { source: 'radio', sens: 5 } });
  assert.equal(a.style, 'aurora');
  assert.equal(a.speed, 100);
  assert.equal(a.intensity, 20);
  assert.equal(a.fps, 30);
  assert.deepEqual(a.colors, ['#abcdef', ANIM_DEFAULT.colors[1], ANIM_DEFAULT.colors[2]]);
  assert.equal(a.formula, ANIM_DEFAULT.formula, 'fórmula inválida volta ao padrão');
  assert.deepEqual(a.audio, { source: 'off', sens: 10, react: true });
  assert.equal(sanitizeAnim({ style: 'mandel', fps: 60 }).fps, 60);
  assert.deepEqual(sanitizeVideo({ rate: 9, name: 'a'.repeat(300) }).rate, 1);
  const m = mergeSettings({ bgMode: 'anim', anim: { style: 'julia' } });
  assert.equal(m.bgMode, 'anim');
  assert.equal(m.anim.style, 'julia');
  assert.equal(mergeSettings({ bgMode: 'xyz' }).bgMode, 'image');
  assert.equal(mergeSettings({ bgMode: 'video' }).bgMode, 'video');
});

test('fórmulas salvas: só as válidas; exportar e importar', () => {
  const list = sanitizeAnim({ formulas: [{ name: 'Boa', src: 'fract(r)' }, { name: 'Ruim', src: 'eval(1)' }, { name: 'Boa', src: 'x' }, { name: '', src: 'y' }] }).formulas;
  assert.deepEqual(list, [{ name: 'Boa', src: 'fract(r)' }]);
  const txt = exportFormulas(list);
  assert.deepEqual(importFormulas(txt), list);
  assert.deepEqual(importFormulas('sin(t)'), [{ name: 'Importada', src: 'sin(t)' }]);
  assert.deepEqual(importFormulas('isso não é fórmula'), []);
});

test('cores: do tema, do destaque e minhas', () => {
  assert.deepEqual(paletteFor({}, 'sobria'), ['#0d0f13', '#3f5770', '#8fa3b8', '#e2e8f0']);
  const acc = paletteFor({ palette: 'accent' }, 'futurista', '#ff0000');
  assert.equal(acc.length, 4);
  assert.ok(acc.every((c) => /^#[0-9a-f]{6}$/.test(c)));
  const mine = paletteFor({ palette: 'custom', colors: ['#112233', '#445566', '#778899'] });
  assert.deepEqual(mine.slice(1), ['#112233', '#445566', '#778899']);
});
