// 0.9.4.1: ícones dos grupos (coleções, sugestão pelo nome, resposta da IA) e campos que reagem ao fundo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ICON_THEMES, ALL_ICONS, suggestIconLocal, searchIcons, lineIconName, aiIconPrompt, readAiIcons } from '../../src/lib/group-icons.js';
import { fieldTone } from '../../src/lib/field-tone.js';
import { mergeSettings } from '../../src/lib/store.js';

test('coleções: todos os ícones têm desenho de traço', () => {
  assert.ok(ICON_THEMES.length >= 10);
  for (const e of ALL_ICONS) assert.ok(lineIconName(e), `sem traço: ${e}`);
});

test('sugestão pelo nome do grupo, sem IA', () => {
  assert.equal(suggestIconLocal('Trabalho'), '💼');
  assert.equal(suggestIconLocal('Faculdade'), '🎓');
  assert.equal(suggestIconLocal('Finanças pessoais'), '💰');
  assert.equal(suggestIconLocal('Nutrição'), '🥗');
  assert.equal(suggestIconLocal('Jogos'), '🎮');
  assert.equal(suggestIconLocal('IA'), '🤖');
  assert.equal(suggestIconLocal('xyzw'), null);
  assert.ok(searchIcons('saúde').includes('🩺'));
  assert.ok(searchIcons('viag').includes('✈️'));
  assert.equal(searchIcons('').length, ALL_ICONS.length);
});

test('IA: pedido só com nomes e resposta conferida', () => {
  const p = aiIconPrompt([{ id: 'g1', name: 'Trabalho', links: ['Gmail', 'Drive'] }]);
  assert.match(p.user, /Trabalho/);
  assert.match(p.user, /Gmail/);
  assert.doesNotMatch(p.user, /https?:/);
  const out = readAiIcons({ grupos: [{ id: 'g1', icone: '💼' }, { id: 'g2', icone: '💼' }, { id: 'g3', icone: '🦄' }, { id: 'g4', icone: '✈' }] }, ['g1', 'g3', 'g4']);
  assert.deepEqual(out, { g1: '💼', g4: '✈️' }, 'só grupos que existem e ícones permitidos');
  assert.deepEqual(readAiIcons(null, ['g1']), {});
});

test('campos de texto: tom pelo fundo da caixa e pelo papel de parede', () => {
  assert.equal(fieldTone([20, 20, 30, 0.95], 0.9), null, 'caixa opaca: não mexe');
  assert.equal(fieldTone([20, 20, 30, 0.2], 0.9).tone, 'light', 'vidro fino sobre fundo claro');
  assert.equal(fieldTone([20, 20, 30, 0.2], 0.9).seeThrough, true);
  assert.equal(fieldTone([20, 20, 30, 0.7], 0.9).tone, 'dark', 'vidro escuro mais forte manda');
  assert.equal(fieldTone([240, 240, 240, 0.3], 0.02).tone, 'dark', 'fundo escuro');
  assert.equal(fieldTone([0, 0, 0, 0], null), null);
  assert.equal(mergeSettings({}).fieldsAdapt, true);
  assert.equal(mergeSettings({ groupIconStyle: 'neon' }).groupIconStyle, 'emoji');
  assert.equal(mergeSettings({ groupIconStyle: 'line' }).groupIconStyle, 'line');
});
