// NeuroPilot (0.9.8.3, #138): agenda, encomendas, hábitos, chuva, ações diretas e aprendizado com o histórico.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeSuggestions, sanitizePilot, sanitizeState, applyAction, ignoredRules, usualHour, learnFrom, learnedSummary, habitStreak, rainAt, rainFromForecast, prune, HISTORY_MAX } from '../../src/lib/pilot.js';
import { directActions, tomorrowOf } from '../../src/lib/pilot-actions.js';

const H = 3600e3;
const D = 24 * H;
const NOW = new Date('2026-12-10T18:00:00').getTime();
const ev = (id, start, o = {}) => ({ ev: { id, title: id, ...o }, key: String(start), start, end: start + H, allDay: false });

test('opções novas: horários configuráveis, com padrões', () => {
  const p = sanitizePilot({});
  assert.deepEqual([p.agendaLead, p.agendaUrgent, p.habitHour, p.habitStreak, p.phone, p.learn], [120, 30, 20, 3, false, true]);
  const q = sanitizePilot({ agendaLead: 45, agendaUrgent: 60, habitHour: 3, habitStreak: 7 });
  assert.deepEqual([q.agendaLead, q.agendaUrgent, q.habitHour, q.habitStreak], [120, 60, 17, 7]);
  assert.equal(q.rules.agenda && q.rules.parcels && q.rules.habits && q.rules.weather, true);
});

test('agenda: aparece com a antecedência escolhida e fica urgente perto da hora', () => {
  const events = [ev('reuniao', NOW + 20 * 60e3, { location: 'Sala 2' }), ev('almoco', NOW + 90 * 60e3), ev('longe', NOW + 5 * H), ev('passou', NOW - 10 * 60e3), { ...ev('dia', NOW + H), allDay: true }];
  const s = computeSuggestions({ events, now: NOW }).filter((x) => x.rule === 'agenda');
  assert.deepEqual(s.map((x) => [x.title, x.urgency]), [['reuniao', 3], ['almoco', 2]]);
  assert.match(s[0].why, /Começa em 20 min · Sala 2/);
  const s2 = computeSuggestions({ events, now: NOW, prefs: { agendaLead: 30, agendaUrgent: 15 } }).filter((x) => x.rule === 'agenda');
  assert.deepEqual(s2.map((x) => [x.title, x.urgency]), [['reuniao', 2]]);
});

test('encomendas: taxa, retirar e falha são urgentes; saiu para entrega é atenção', () => {
  const parcels = [
    { id: 'a', code: 'NB1BR', nick: 'Tênis', status: 'transit', last: { t: NOW - H, text: 'Aguardando pagamento de tributos' } },
    { id: 'b', code: 'NB2BR', status: 'pickup', last: { t: NOW - H, text: 'Aguardando retirada' } },
    { id: 'c', code: 'NB3BR', status: 'out', last: { t: NOW - H, text: 'Saiu para entrega' } },
    { id: 'd', code: 'NB4BR', status: 'transit', last: { t: NOW - H, text: 'Em trânsito' } },
    { id: 'e', code: 'NB5BR', status: 'failed', archived: true, last: { t: NOW, text: 'x' } },
  ];
  const s = computeSuggestions({ parcels, now: NOW }).filter((x) => x.rule === 'parcels');
  assert.deepEqual(s.map((x) => [x.title, x.urgency, x.target.id]), [['Tênis', 3, 'a'], ['NB2BR', 3, 'b'], ['NB3BR', 2, 'c']]);
});

test('hábitos: sequência em risco depois da hora escolhida', () => {
  const day = (k) => { const d = new Date(NOW - k * D); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const log = {};
  for (let k = 1; k <= 4; k++) log[day(k)] = { agua: 8, ler: 1 };
  log[day(1)].run = 1;
  log[day(0)] = { ler: 1 };
  const habits = { habits: [{ id: 'agua', name: 'Água', icon: '💧', target: 8 }, { id: 'ler', name: 'Leitura', target: 1 }, { id: 'run', name: 'Correr', target: 1 }], log };
  assert.equal(habitStreak(habits, habits.habits[0], NOW), 4);
  const s = computeSuggestions({ habits, now: NOW + 2 * H }).filter((x) => x.rule === 'habits');
  assert.deepEqual(s.map((x) => x.title), ['Água'], 'leitura já feita; correr só tem 1 dia');
  assert.match(s[0].why, /sequência de 4 dias/);
  assert.equal(computeSuggestions({ habits, now: NOW }).filter((x) => x.rule === 'habits').length, 0, 'antes das 20h');
  assert.equal(computeSuggestions({ habits, now: NOW + 2 * H, prefs: { habitStreak: 1 } }).filter((x) => x.rule === 'habits').length, 2);
});

test('chuva: só para compromisso com local, com a previsão já guardada', () => {
  const off = -3 * 3600;
  const t0 = new Date(NOW + H);
  const iso = (ms) => new Date(ms + off * 1000).toISOString().slice(0, 13) + ':00';
  const fc = { utc_offset_seconds: off, hourly: { time: [iso(NOW + H - (t0.getMinutes() * 60e3)), iso(NOW + 2 * H)], precipitation_probability: [80, 10] } };
  const rain = rainFromForecast(fc);
  assert.equal(rainAt(rain, NOW + H), 80);
  assert.equal(rainAt(rain, NOW + 30 * H), 0);
  const events = [ev('jogo', NOW + H, { location: 'Estádio' }), ev('call', NOW + H)];
  const s = computeSuggestions({ events, rain, now: NOW }).filter((x) => x.rule === 'weather');
  assert.deepEqual(s.map((x) => x.title), ['jogo']);
  assert.match(s[0].why, /80%.*Estádio/);
});

test('ações diretas e "amanhã"', () => {
  assert.deepEqual(directActions({ rule: 'overdue', target: { kind: 'item' } }).map((a) => a.act), ['done', 'tomorrow']);
  assert.deepEqual(directActions({ rule: 'stale', target: { kind: 'item' } }), []);
  assert.deepEqual(directActions({ rule: 'bills', target: { kind: 'bill' } }).map((a) => a.act), ['paid']);
  assert.deepEqual(directActions({ rule: 'parcels', target: { kind: 'parcel' } }).map((a) => a.act), ['received']);
  assert.deepEqual(directActions({ rule: 'habits', target: { kind: 'habit' } }).map((a) => a.act), ['done']);
  const tm = new Date(tomorrowOf(new Date('2026-12-09T14:30:00').getTime(), NOW));
  assert.deepEqual([tm.getDate(), tm.getHours(), tm.getMinutes()], [11, 14, 30]);
  assert.equal(new Date(tomorrowOf(null, NOW)).getHours(), 9);
});

test('aprende: regra quase sempre dispensada desce; hora em que você resolve', () => {
  let st = sanitizeState({});
  const s = { key: 'k', rule: 'stale', target: { kind: 'item', id: 'x' } };
  for (let i = 0; i < 9; i++) st = applyAction(st, { ...s, key: 'k' + i }, 'dismiss', { now: NOW - i * H });
  st = applyAction(st, s, 'accept', { now: NOW });
  assert.deepEqual(ignoredRules(st, NOW), { stale: { n: 10, ignored: 9, pct: 90 } });
  const list = [{ rule: 'stale', urgency: 1, at: 1 }, { rule: 'overdue', urgency: 2, at: 2 }, { rule: 'stale', urgency: 2, at: 0 }];
  const out = learnFrom(list, st, {}, NOW);
  assert.deepEqual(out.map((x) => [x.rule, x.urgency, !!x.demoted]), [['overdue', 2, false], ['stale', 1, true], ['stale', 1, true]]);
  assert.equal(learnFrom(list, st, { learn: false }, NOW), list);
  assert.equal(usualHour(st), null, 'pouco registro');
  const at = (h, d) => new Date(`2026-12-0${d}T${String(h).padStart(2, '0')}:10:00`).getTime();
  for (const [h, d] of [[7, 1], [9, 2], [9, 3], [10, 4], [9, 5]]) st = applyAction(st, { ...s, rule: 'overdue', key: 'o' + d }, 'done', { now: at(h, d) });
  assert.equal(usualHour(st), 9);
  assert.equal(learnedSummary(st, NOW).hour, 9);
  // histórico: até 300 ações e 60 dias
  let big = sanitizeState({});
  for (let i = 0; i < 400; i++) big = applyAction(big, { ...s, key: 'b' + i }, 'accept', { now: NOW - i * 1000 });
  assert.equal(big.history.length, HISTORY_MAX);
  const old = prune({ history: [{ rule: 'stale', act: 'dismiss', at: NOW - 70 * D }, { rule: 'stale', act: 'dismiss', at: NOW - D }] }, NOW);
  assert.equal(old.history.length, 1);
});
