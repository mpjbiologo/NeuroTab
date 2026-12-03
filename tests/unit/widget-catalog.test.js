// Galeria "＋ Widget" (0.9.3.5, #87): todo widget tem categoria e prévia; a busca acha por nome, descrição,
// categoria e palavras, sem acento.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import './setup.js';

const { WIDGETS } = await import('../../src/widgets/index.js');
const C = await import('../../src/widgets/catalog.js');

test('todo widget está no catálogo, numa categoria que existe, com prévia', () => {
  for (const id of Object.keys(WIDGETS)) {
    const c = C.CATALOG[id];
    assert.ok(c, `falta "${id}" em src/widgets/catalog.js`);
    assert.ok(C.CATEGORIES.some((x) => x.id === c.cat), `${id}: categoria ${c.cat}`);
    assert.ok(c.preview?.length, `${id}: sem prévia`);
  }
  for (const id of Object.keys(C.CATALOG)) assert.ok(WIDGETS[id], `catálogo tem "${id}", que não é um widget`);
});

test('busca: nome, descrição, categoria e palavras; sem acento; todas as palavras', () => {
  const defs = Object.values(WIDGETS);
  const ids = (q, cat) => C.searchWidgets(defs, q, cat).map((d) => d.id);
  assert.deepEqual(ids('pomodoro'), ['clock']);
  assert.ok(ids('cotacoes').includes('quotes'), 'sem acento');
  assert.ok(ids('ferramentas').includes('calc'), 'pelo nome da categoria');
  assert.deepEqual(ids('gmail nao lidos'), ['email'], 'todas as palavras');
  assert.deepEqual(ids('', 'cerebro').sort(), ['ask', 'brain', 'image-library', 'study']);
  assert.equal(ids('zzz').length, 0);
});
