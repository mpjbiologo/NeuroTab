// Configurações reorganizadas (0.9.8.4): 9 categorias + Apoie, Fundos como submenu de Aparência,
// endereços antigos, opções avançadas e selo "Novo".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { NAV, LEGACY, ADVANCED, allPages, placeOf } from '../../src/options-nav.js';

const html = readFileSync(new URL('../../src/options.html', import.meta.url), 'utf8');
// páginas do HTML e as montadas em código (Contas e Sincronização)
const pagesInHtml = [...html.matchAll(/<h2 data-page="([^"]+)"/g)].map((m) => m[1]).concat(['contas', 'sync']);

test('categorias: 9 mais Apoie; Fundos é submenu de Aparência', () => {
  assert.equal(NAV.length, 10);
  assert.deepEqual(NAV.map((c) => c.id), ['aparencia', 'novaaba', 'widgets', 'ia', 'voz', 'captura', 'celular', 'contas', 'sistema', 'apoie']);
  const ap = NAV[0];
  assert.deepEqual(ap.subs.map((s) => s.id), ['fundos']);
  assert.deepEqual(placeOf('fundo-animado').sub.id, 'fundos');
  assert.equal(placeOf('fundo-animado').cat.id, 'aparencia');
  assert.equal(placeOf('tema').sub, null);
});

test('toda página do HTML está em exatamente um lugar, e nada sobra', () => {
  const all = NAV.flatMap(allPages);
  assert.equal(new Set(all).size, all.length, 'sem repetidas');
  assert.deepEqual([...all].sort(), [...pagesInHtml].sort());
});

test('endereços antigos levam a páginas que existem', () => {
  for (const [from, to] of Object.entries(LEGACY)) assert.ok(pagesInHtml.includes(to), `${from} → ${to}`);
  for (const id of ['midia', 'notas', 'backup', 'privacidade', 'captura', 'novaaba', 'widgets', 'fundos', 'sistema']) assert.ok(LEGACY[id], id);
});

test('opções avançadas apontam para opções que existem na página', () => {
  for (const [page, titles] of Object.entries(ADVANCED)) {
    const start = html.indexOf(`<h2 data-page="${page}"`);
    const next = html.indexOf('<h2 data-page="', start + 10);
    const body = html.slice(start, next < 0 ? undefined : next);
    const opts = [...body.matchAll(/<div class="opt[^"]*"[^>]*>\s*<div><b>([\s\S]*?)<\/b>/g)].map((m) => m[1].replace(/<[^>]+>/g, '').trim());
    for (const tt of titles) assert.ok(opts.some((o) => o === tt || o.startsWith(tt)), `${page}: "${tt}"`);
    assert.ok(titles.length < opts.length || page === 'armazenamento' || opts.length > 1, `${page}: sobra opção básica`);
  }
});

test('selo "Novo": versões marcadas existem', () => {
  const vs = [...html.matchAll(/data-new="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(vs.length >= 5);
  for (const v of vs) assert.match(v, /^\d+\.\d+\.\d+(\.\d+)?$/);
});
