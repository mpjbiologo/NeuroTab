// coalesce (0.9.9.1): pedido no meio de uma execução não se perde; vários pedidos viram uma só repetição.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coalesce } from '../../src/lib/coalesce.js';

test('o último pedido sempre vê o estado mais novo, sem rodar duas vezes ao mesmo tempo', async () => {
  let state = 'antigo';
  const seen = [];
  let running = 0;
  let maxRunning = 0;
  let release;
  const render = coalesce(async () => {
    running++; maxRunning = Math.max(maxRunning, running);
    const snap = state; // lê o estado no começo, como o widget
    if (!release) await new Promise((r) => { release = r; }); // a primeira execução demora
    seen.push(snap);
    running--;
  });
  const first = render();
  await Promise.resolve();
  state = 'novo'; // ex.: "Dispensar" gravado enquanto o desenho estava em andamento
  render(); render(); render(); // pedidos que chegam no meio
  release();
  await first;
  assert.deepEqual(seen, ['antigo', 'novo'], 'roda mais uma vez (só uma) e mostra o estado novo');
  assert.equal(maxRunning, 1);
  await render();
  assert.deepEqual(seen, ['antigo', 'novo', 'novo'], 'depois, volta a rodar normalmente');
});

test('um erro não trava as próximas execuções', async () => {
  let n = 0;
  const run = coalesce(async () => { n++; if (n === 1) throw new Error('falhou'); });
  const warn = console.warn; console.warn = () => {};
  await run(); await run();
  console.warn = warn;
  assert.equal(n, 2);
});
