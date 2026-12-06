// Fluxo de dados (#28, 0.9.7.6): todo acesso a site tem a explicação de para onde vai e o que sai.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FEATURES } from '../../src/lib/permissions.js';
import { FLOWS, resolveFlows, flowSummary, flowReport } from '../../src/lib/data-flow.js';

test('toda permissão aparece em algum fluxo, e só permissões que existem', () => {
  const used = new Set(FLOWS.flatMap((f) => f.perms));
  for (const id of Object.keys(FEATURES)) assert.ok(used.has(id), `permissão sem fluxo de dados: ${id}`);
  for (const id of used) assert.ok(FEATURES[id], `fluxo cita permissão que não existe: ${id}`);
});

test('ids únicos e todos os campos preenchidos, com ou sem nada ligado', () => {
  assert.equal(new Set(FLOWS.map((f) => f.id)).size, FLOWS.length);
  for (const ctx of [{}, { granted: new Set(Object.keys(FEATURES)), accounts: 1, sync: { enabled: true, mode: 'key' }, lan: { on: true, ble: true }, sites: 3 }]) {
    for (const f of resolveFlows(ctx)) {
      for (const k of ['label', 'dest', 'sends', 'when']) assert.ok(typeof f[k] === 'string' && f[k].length > 3, `${f.id}.${k}`);
      assert.ok(['cloud', 'lan', 'local'].includes(f.where), `${f.id}.where`);
    }
  }
});

test('estado segue o que está ligado: IA na internet x em casa, celular, sincronização', () => {
  const ctx = {
    granted: new Set(['weather', 'updates', 'quotes']),
    aiServers: [{ type: 'gemini', name: '', base: '', on: true }, { type: 'ollama', name: 'Meu Ollama', base: 'http://192.168.0.5:11434', on: true }, { type: 'openai', base: '', on: false }],
    lan: { on: true }, sync: { enabled: false }, settings: { voiceLocalOnly: true },
  };
  const by = Object.fromEntries(resolveFlows(ctx).map((f) => [f.id, f]));
  assert.ok(by['ai-cloud'].on);
  assert.equal(by['ai-cloud'].dest, 'Google Gemini', 'servidor desligado não entra');
  assert.ok(by['ai-local'].on);
  assert.equal(by['ai-local'].where, 'lan');
  assert.equal(by.voice.where, 'local');
  assert.ok(by.phone.on);
  assert.ok(!by.sync.on);
  assert.ok(by.quotes.on && !by.slides.on);
  assert.deepEqual(by.quotes.granted, ['quotes']);
  const sum = flowSummary(resolveFlows(ctx));
  assert.equal(sum.lan, 2);
  assert.ok(sum.cloud >= 4 && sum.off > 0);
});

test('relatório lista cada fluxo com para onde, o que sai e quando', () => {
  const r = flowReport(resolveFlows({}), new Date('2026-12-06T12:00:00Z'));
  assert.match(r, /2026-12-06/);
  assert.equal((r.match(/Para onde:/g) || []).length, FLOWS.length);
  assert.match(flowReport(resolveFlows({}), new Date(), (s) => s === 'Quando:' ? 'When:' : s), /When:/);
});
