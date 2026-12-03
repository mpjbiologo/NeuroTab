// 0.9.4.3: temas de paleta (contraste e fundo) e "Montar meu layout".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { PALETTE_THEMES, paletteOf, themeWallPath, paletteTokens } from '../../src/lib/palettes.js';
import { THEMES, cssThemeOf } from '../../src/lib/theme.js';
import { contrast } from '../../src/lib/look.js';
import { QUESTIONS, sanitizeAnswers, buildLayout, widgetsFor, themeFor, prefsText, DEFAULT_ANSWERS } from '../../src/lib/onboarding.js';
import { mergeSettings } from '../../src/lib/store.js';
import { CATALOG } from '../../src/widgets/catalog.js';

const root = new URL('../../', import.meta.url).pathname;

test('33 temas de paleta, todos legíveis e com papel de parede', () => {
  assert.equal(Object.keys(PALETTE_THEMES).length, 33);
  assert.equal(Object.keys(THEMES).length, 36);
  for (const [id, th] of Object.entries(PALETTE_THEMES)) {
    const L = paletteOf(id).look;
    assert.ok(contrast(L.text, L.surface) >= 7, `${id}: texto ${contrast(L.text, L.surface).toFixed(1)}`);
    assert.ok(contrast(L.text, L.bg) >= 4.5, `${id}: texto no fundo`);
    assert.ok(contrast(L.accent, L.surface) >= 3, `${id}: destaque ${contrast(L.accent, L.surface).toFixed(1)}`);
    assert.ok(['futurista', 'sobria', 'calorosa'].includes(cssThemeOf(id)));
    assert.ok(existsSync(root + themeWallPath(id)), `sem fundo: ${id}`);
    assert.ok(['light', 'dark'].includes(th.scheme));
  }
  for (const id of ['futurista', 'sobria', 'calorosa']) assert.ok(existsSync(root + themeWallPath(id)));
  assert.equal(paletteTokens(['#2A5CE6', '#5B83EB', '#8EAAF0', '#FFFFFF']).scheme, 'light');
  assert.equal(paletteTokens(['#0A0A12', '#7C3AED', '#EC4899', '#22D3EE']).scheme, 'dark');
  assert.equal(mergeSettings({ theme: 'cyberpunk' }).theme, 'cyberpunk');
  assert.equal(mergeSettings({ themeWall: 'sim' }).themeWall, false);
});

test('questionário: até 10 perguntas e respostas conferidas', () => {
  assert.ok(QUESTIONS.length <= 10);
  for (const q of QUESTIONS) assert.ok(q.options.length >= 2 && q.options.length <= 8, q.id);
  const a = sanitizeAnswers({ uses: ['work', 'hack'], mood: 'neon', color: 'purple' });
  assert.deepEqual(a.uses, ['work']);
  assert.equal(a.mood, DEFAULT_ANSWERS.mood);
  assert.equal(a.color, 'purple');
  assert.equal(themeFor({ mood: 'light', color: 'blue' }), 'sky');
  for (const mood of ['dark', 'light', 'vivid', 'calm']) for (const color of ['blue', 'purple', 'green', 'orange', 'pink', 'red', 'gray']) assert.ok(THEMES[themeFor({ mood, color })], `${mood}/${color}`);
});

test('layout gerado a partir das respostas', () => {
  const base = mergeSettings({});
  const { settings: s, summary } = buildLayout({ uses: ['money', 'work'], mood: 'vivid', color: 'green', wall: 'theme', amount: 'full', top: ['clock', 'search'], links: 'both', ai: 'no', pilot: 'notify', density: 'compact' }, base, { available: Object.keys(CATALOG) });
  assert.equal(s.theme, 'cyberlime');
  assert.equal(s.themeWall, true);
  assert.equal(s.heroWeather, false);
  assert.equal(s.showSearch, true);
  assert.equal(s.clean.dock.normal, true);
  assert.equal(s.pilot.notify, true);
  assert.equal(s.look.density, 'compact');
  assert.ok(s.widgets.some((w) => w.id === 'finance') && s.widgets.some((w) => w.id === 'pilot'));
  assert.ok(s.widgets.length <= 8 && s.widgets.every((w) => CATALOG[w.id]), 'só widgets que existem');
  assert.equal(s.layoutPrefs.answers.color, 'green');
  assert.ok(summary.length >= 4);
  assert.equal(base.theme, 'futurista', 'não mexe nas configurações originais');
  const clean = buildLayout({ amount: 'clean', pilot: 'off', wall: 'daily' }, base);
  assert.equal(clean.settings.clean.on, true);
  assert.equal(clean.settings.bgMode, 'slides');
  assert.equal(clean.settings.widgets.some((w) => w.id === 'pilot'), false);
  assert.ok(widgetsFor(sanitizeAnswers({ amount: 'clean' })).length <= 3);
  assert.match(prefsText({ uses: ['study'] }), /Estudos/);
  assert.equal(mergeSettings(s).layoutPrefs.answers.uses.join(), 'money,work', 'as respostas sobrevivem ao salvar');
});
