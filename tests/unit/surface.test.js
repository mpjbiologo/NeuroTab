// 0.9.3.14: dock e widgets com as mesmas opções de fundo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeSurface, surfaceVars, SURFACE_DEFAULT } from '../../src/lib/surface.js';
import { sanitizeDock } from '../../src/lib/clean.js';
import { sanitizeWidgetBg, DEFAULT_SETTINGS } from '../../src/lib/store.js';

test('fundo: valida tipo, opacidade, cor e borda', () => {
  assert.deepEqual(sanitizeSurface(undefined), SURFACE_DEFAULT);
  const s = sanitizeSurface({ bg: 'neon', opacity: 300, border: 'x', colorOn: true, color: 'red' });
  assert.equal(s.bg, 'glass');
  assert.equal(s.opacity, 100);
  assert.equal(s.border, true);
  assert.equal(s.colorOn, true);
  assert.equal(s.color, SURFACE_DEFAULT.color);
  assert.equal(sanitizeSurface({ color: '#FFAA00' }).color, '#ffaa00');
});

test('fundo: variáveis e texto legível sobre a cor própria', () => {
  const theme = surfaceVars({ opacity: 40 }, 'wb');
  assert.equal(theme['--wb-base'], 'var(--surface-solid)');
  assert.equal(theme['--wb-alpha'], '0.4');
  assert.equal('--wb-text' in theme, false);
  const light = surfaceVars({ colorOn: true, color: '#f5f0e6', opacity: 90 }, 'dk');
  assert.equal(light['--dk-base'], '#f5f0e6');
  assert.equal(light['--dk-text'], '#14161c', 'fundo claro → texto escuro');
  const dark = surfaceVars({ colorOn: true, color: '#101830', opacity: 90 }, 'dk');
  assert.equal(dark['--dk-text'], '#f4f5f8');
  assert.equal('--dk-text' in surfaceVars({ colorOn: true, color: '#f5f0e6', opacity: 30 }, 'dk'), false, 'muito transparente: mantém o texto do tema');
});

test('dock e widgets usam o mesmo formato', () => {
  const d = sanitizeDock({ colorOn: true, color: '#123456' });
  assert.equal(d.colorOn, true);
  assert.equal(d.color, '#123456');
  assert.equal(sanitizeDock({ color: 'azul' }).color, SURFACE_DEFAULT.color);
  assert.deepEqual(DEFAULT_SETTINGS.widgetBg, { custom: false, ...SURFACE_DEFAULT });
  assert.equal(sanitizeWidgetBg({ custom: true, bg: 'solid' }).bg, 'solid');
});
