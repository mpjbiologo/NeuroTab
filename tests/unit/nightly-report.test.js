// Teste noturno (0.9.9.0): histórico, sequência verde e texto da issue.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readRuns, addNight, renderBody, parseState, GOAL } from '../../scripts/nightly-report.mjs';

test('lê as rodadas: status e falhas; rodada sem status conta como falha', () => {
  const dir = mkdtempSync(join(tmpdir(), 'noturno-'));
  const mk = (name, status, fails = '') => { mkdirSync(join(dir, name)); if (status) writeFileSync(join(dir, name, 'status.txt'), status + '\n'); writeFileSync(join(dir, name, 'falhas.txt'), fails); };
  mk('chromium-1', 'ok');
  mk('chromium-2', 'falhou', 'not ok 118 - NeuroPilot 0.9.8.3: agenda\nnot ok 132 - nova aba abre (pt-BR)\n');
  mk('firefox-atual', '');
  const runs = readRuns(dir);
  assert.deepEqual(runs.map((r) => [r.name, r.ok, r.fails.length]), [['chromium-1', true, 0], ['chromium-2', false, 2], ['firefox-atual', false, 0]]);
  assert.equal(runs[1].fails[0], 'NeuroPilot 0.9.8.3: agenda');
});

test('sequência verde, histórico de 14 noites e texto da issue', () => {
  let st = {};
  const green = [{ name: 'chromium-1', ok: true, fails: [] }];
  for (let d = 1; d <= 3; d++) st = addNight(st, { date: `2026-12-0${d}`, runs: green, url: `u${d}` }).state;
  assert.equal(st.streak, 3);
  const bad = addNight(st, { date: '2026-12-04', runs: [{ name: 'chromium-2', ok: false, fails: ['x'] }], url: 'u4' });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.fails, ['chromium-2: x']);
  assert.equal(bad.state.streak, 0);
  assert.equal(bad.state.best, 3);
  st = bad.state;
  for (let d = 5; d <= 25; d++) st = addNight(st, { date: `2026-12-${String(d).padStart(2, '0')}`, runs: green, url: `u${d}` }).state;
  assert.equal(st.nights.length, 14);
  assert.equal(st.streak, 21, 'a sequência passa das 14 rodadas mostradas');
  const body = renderBody(st);
  assert.match(body, /🎉 \*\*21 rodadas noturnas verdes seguidas\*\*/);
  assert.deepEqual(parseState(body), st, 'o estado volta do texto');
  assert.match(renderBody({ nights: [], streak: 2, best: 5 }), new RegExp(`2 de ${GOAL}`));
  assert.equal(addNight({}, { date: 'd', runs: [], url: '' }).ok, false, 'sem rodada nenhuma: não é verde');
  // duas rodadas no mesmo dia (o GitHub atrasa o agendamento): contam as duas
  const two = addNight(st, { date: '2026-12-25', runs: green, url: 'u-extra' }).state;
  assert.equal(two.streak, 22);
  assert.equal(two.nights.filter((n) => n.date === '2026-12-25').length, 2);
  // a mesma rodada relatada de novo: substitui
  const again = addNight(two, { date: '2026-12-25', runs: [{ name: 'c', ok: false, fails: ['y'] }], url: 'u-extra' }).state;
  assert.equal(again.nights.filter((n) => n.url === 'u-extra').length, 1);
  assert.equal(again.streak, 0);
});
