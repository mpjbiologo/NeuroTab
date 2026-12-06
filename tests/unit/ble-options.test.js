// Celular → Bluetooth (0.9.7.7): o diagnóstico diz o que falta para o Bluetooth funcionar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bleDiagnosis } from '../../src/options-ble.js';

const share = (lan = {}, enabled = true) => ({ enabled, lan: { on: true, ble: true, ...lan } });
const step = (d, id) => d.steps.find((s) => s.id === id);

test('desligado: status cinza, sem cobrar nada', () => {
  const d = bleDiagnosis({ share: share({ ble: false }), state: {}, os: 'win' });
  assert.equal(d.status.icon, '⚪');
});

test('sem a ligação com o celular: manda ligar em Automático', () => {
  const d = bleDiagnosis({ share: share({ on: false }), state: {}, os: 'win' });
  assert.equal(step(d, 'link').ok, false);
  assert.equal(step(d, 'link').page, 'celular');
  assert.equal(step(d, 'ponte').ok, null);
});

test('Ponte ausente ou antiga: aponta para Apps externos', () => {
  let d = bleDiagnosis({ share: share(), state: { status: 'off', error: 'A NeuroTab Ponte não está instalada neste computador.' }, os: 'win' });
  assert.equal(step(d, 'ponte').ok, false);
  assert.equal(step(d, 'ponte').page, 'apps');
  assert.match(d.status.text, /instalar/);
  d = bleDiagnosis({ share: share(), state: { status: 'on', version: '0.9.7.2' }, os: 'win' });
  assert.equal(step(d, 'ponte').ok, false);
  assert.match(d.status.text, /Atualize/);
  assert.match(step(d, 'ponte').hint, /0\.9\.7\.3/);
});

test('macOS: sistema sem Bluetooth na Ponte', () => {
  const d = bleDiagnosis({ share: share(), state: { status: 'on', version: '0.9.7.7', ble: { status: 'off', name: 'o Bluetooth da Ponte ainda não funciona neste sistema; use o Wi-Fi' } }, os: 'mac' });
  assert.equal(step(d, 'os').ok, false);
  assert.equal(step(d, 'adapter').ok, false);
  assert.equal(d.status.icon, '🔴');
});

test('procurando e ligado', () => {
  let d = bleDiagnosis({ share: share(), state: { status: 'on', version: '0.9.7.7', ble: { status: 'scan' } }, os: 'linux' });
  assert.equal(step(d, 'adapter').ok, true);
  assert.equal(step(d, 'app').ok, null);
  assert.match(d.status.text, /Procurando/);
  d = bleDiagnosis({ share: share(), state: { status: 'on', version: 'dev', ble: { status: 'on', name: 'Pixel 8' } }, os: 'win' });
  assert.ok(d.steps.every((s) => s.ok === true), JSON.stringify(d.steps));
  assert.equal(d.status.text, 'Ligado ao celular Pixel 8');
});

test('cmpVersion compara as 4 partes (0.9.7.5 < 0.9.7.6)', async () => {
  const { cmpVersion } = await import('../../src/lib/update.js');
  assert.equal(cmpVersion('0.9.7.6', '0.9.7.5'), 1);
  assert.equal(cmpVersion('0.9.7', '0.9.7.1'), -1);
  assert.equal(cmpVersion('v1.0', '1.0.0'), 0);
  assert.equal(cmpVersion('0.9.8', '0.9.7.9'), 1);
});

test('0.9.7.8: passos do meio e o último erro da Ponte', () => {
  const st = (ble) => ({ status: 'on', version: '0.9.7.8', ble });
  let d = bleDiagnosis({ share: share(), state: st({ status: 'discover', name: '', error: 'achei o celular, mas não conectou (timeout)' }), os: 'win' });
  assert.match(d.status.text, /Lendo o serviço/);
  assert.match(d.lastError, /não conectou/);
  assert.equal(step(d, 'adapter').ok, true);
  d = bleDiagnosis({ share: share(), state: st({ status: 'scan', error: 'este celular usa outro código do QR: escaneie o QR da NeuroTab de novo no app' }), os: 'win' });
  assert.equal(step(d, 'app').ok, false);
  d = bleDiagnosis({ share: share(), state: st({ status: 'on', name: 'Moto', error: '' }), os: 'win' });
  assert.equal(d.lastError, '');
  assert.match(bleDiagnosis({ share: share(), state: st({ status: 'connect' }), os: 'win' }).status.text, /Conectando/);
});
