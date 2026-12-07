// Fonte única da versão (0.9.7.5): o manifest.json. O build, a release, a Ponte e o app
// Android já leem dele; aqui travamos as cópias que ficam à mão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p) => readFileSync(new URL('../../' + p, import.meta.url), 'utf8');
const { version } = JSON.parse(read('manifest.json'));

test('manifest tem uma versão no formato da loja (1 a 4 números)', () => {
  assert.match(version, /^\d+(\.\d+){0,3}$/);
});

test('package.json não guarda versão própria (o manifest é a fonte)', () => {
  assert.equal(JSON.parse(read('package.json')).version, undefined);
  const lock = JSON.parse(read('package-lock.json'));
  assert.equal(lock.version, undefined);
  assert.equal(lock.packages[''].version, undefined);
});

test('site e CHANGELOG mostram a versão do manifest', () => {
  const shown = [...read('docs/index.html').matchAll(/class="cur-ver">([^<]+)</g)].map((m) => m[1]);
  assert.ok(shown.length >= 1);
  for (const v of shown) assert.equal(v, version);
  assert.match(read('CHANGELOG.md'), new RegExp(`^## \\[?v?${version.replace(/\./g, '\\.')}\\b`, 'm'));
});

test('cmpVersion compara as 4 partes (0.9.7.5 < 0.9.7.6)', async () => {
  const { cmpVersion } = await import('../../src/lib/update.js');
  assert.equal(cmpVersion('0.9.7.6', '0.9.7.5'), 1);
  assert.equal(cmpVersion('0.9.7', '0.9.7.1'), -1);
  assert.equal(cmpVersion('v1.0', '1.0.0'), 0);
  assert.equal(cmpVersion('0.9.8', '0.9.7.9'), 1);
});
