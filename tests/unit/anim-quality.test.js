import { test } from 'node:test';
import assert from 'node:assert/strict';
import { renderPlan, QUALITY_IDS, AUTO_FLOOR } from '../../src/lib/anim/quality.js';
import { sanitizeAnim, ANIM_DEFAULT } from '../../src/lib/anim/settings.js';

test('qualidade: padrão Automática; opções inválidas viram Automática', () => {
  assert.equal(ANIM_DEFAULT.quality, 'auto');
  assert.equal(sanitizeAnim({ quality: 'uhd' }).quality, 'uhd');
  assert.equal(sanitizeAnim({ quality: '8k' }).quality, 'auto');
  assert.deepEqual(QUALITY_IDS, ['auto', 'low', 'sd', 'hd', 'qhd', 'uhd', 'native']);
});

test('usa os pixels reais: 4K com escala de 150% não vira 1080p', () => {
  // monitor 3840×2160 com escala 150% = página de 2560×1440
  const nat = renderPlan({ cssW: 2560, cssH: 1440, dpr: 1.5, quality: 'native' });
  assert.deepEqual([nat.W, nat.H], [3840, 2160]);
  const uhd = renderPlan({ cssW: 2560, cssH: 1440, dpr: 1.5, quality: 'uhd' });
  assert.deepEqual([uhd.W, uhd.H, uhd.capped], [3840, 2160, false]);
  const hd = renderPlan({ cssW: 2560, cssH: 1440, dpr: 1.5, quality: 'hd' });
  assert.deepEqual([hd.W, hd.H], [1920, 1080]);
  // o 2D desenha no tamanho lógico (metade da página) e é ampliado: o visual não muda
  assert.deepEqual([hd.LW, hd.LH], [1280, 720]);
  assert.equal(hd.k, 1.5);
});

test('nunca passa do monitor e avisa quando a opção pede mais do que ele tem', () => {
  const p = renderPlan({ cssW: 1920, cssH: 1080, dpr: 1, quality: 'uhd' });
  assert.deepEqual([p.W, p.H, p.capped], [1920, 1080, true]);
  assert.equal(renderPlan({ cssW: 1920, cssH: 1080, dpr: 1, quality: 'hd' }).capped, false);
  const low = renderPlan({ cssW: 1920, cssH: 1080, dpr: 1, quality: 'low' });
  assert.deepEqual([low.W, low.H], [960, 540]);
});

test('Automática começa em 1080p e o freio desce até o piso; sem placa de vídeo, ponto fica em HD', () => {
  const a = renderPlan({ cssW: 2560, cssH: 1440, dpr: 1.5, quality: 'auto' });
  assert.equal(a.H, 1080);
  const slow = renderPlan({ cssW: 2560, cssH: 1440, dpr: 1.5, quality: 'auto', autoRatio: AUTO_FLOOR });
  assert.equal(slow.H, 540);
  const cpu = renderPlan({ cssW: 2560, cssH: 1440, dpr: 1.5, quality: 'uhd', cpuPixel: true });
  assert.equal(cpu.H, 1080);
  const tiny = renderPlan({ cssW: 300, cssH: 120, dpr: 1, quality: 'uhd' });
  assert.deepEqual([tiny.W, tiny.H], [300, 120]);
});
