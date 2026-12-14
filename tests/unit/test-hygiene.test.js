// Trava (0.9.9.0): page.waitForFunction(async …) não espera a Promise (passa na hora). Use waitFor de tests/e2e/helpers.js.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dirs = ['../e2e/', '../firefox/'];
test('nenhum teste usa waitForFunction(async …)', () => {
  const bad = [];
  for (const d of dirs) {
    const dir = new URL(d, import.meta.url);
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.js'))) {
      const lines = readFileSync(new URL(f, dir), 'utf8').split('\n');
      lines.forEach((l, i) => { if (/\.waitForFunction\(\s*async\b/.test(l)) bad.push(`${d}${f}:${i + 1}`); });
    }
  }
  assert.deepEqual(bad, [], 'troque por waitFor(page, async () => …) de tests/e2e/helpers.js');
});
