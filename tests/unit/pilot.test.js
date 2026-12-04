// NeuroPilot (0.9.4, #8): regras locais, adiar, dispensar e silenciar.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeSuggestions, visible, applyAction, sanitizePilot, sanitizeState, PILOT_DEFAULT, muteKey, unmute, urgentOnes, prune, span, emptyState } from '../../src/lib/pilot.js';
import { sanitizeFinance } from '../../src/lib/finance/model.js';
import { DEFAULT_SETTINGS, mergeSettings } from '../../src/lib/store.js';

const H = 3600e3;
const D = 24 * H;
const NOW = new Date('2026-11-10T10:00:00').getTime();
const item = (o) => ({ id: o.id, type: 'task', title: o.id, text: '', done: false, remindAt: null, createdAt: NOW - D, updatedAt: NOW - D, ...o });

test('padrões e conferência das opções', () => {
  assert.deepEqual(DEFAULT_SETTINGS.pilot, sanitizePilot(PILOT_DEFAULT));
  const p = sanitizePilot({ on: 'x', dueHours: 30, staleDays: 2, rules: { stale: false, hack: true } });
  assert.equal(p.on, true);
  assert.equal(p.dueHours, 24);
  assert.equal(p.staleDays, 7);
  assert.equal(p.rules.stale, false);
  assert.equal('hack' in p.rules, false);
  assert.equal(mergeSettings({ pilot: { notify: true } }).pilot.notify, true);
  assert.equal(span(NOW - 2 * D, NOW), '2 d');
  assert.equal(span(NOW + 5 * H, NOW), '5 h');
});

test('tarefas: atrasadas, prazos, sem data e paradas', () => {
  const items = [
    item({ id: 'late', remindAt: NOW - 2 * D }),
    item({ id: 'late-1h', remindAt: NOW - H }),
    item({ id: 'today', remindAt: NOW + 3 * H }),
    item({ id: 'tomorrow', remindAt: NOW + 20 * H }),
    item({ id: 'far', remindAt: NOW + 5 * D }),
    item({ id: 'done', remindAt: NOW - D, done: true }),
    item({ id: 'nodate', createdAt: NOW - 5 * D }),
    item({ id: 'fresh-nodate', createdAt: NOW - H }),
    item({ id: 'old-note', type: 'note', createdAt: NOW - 40 * D, updatedAt: NOW - 40 * D }),
    item({ id: 'ancient', type: 'note', createdAt: NOW - 400 * D, updatedAt: NOW - 400 * D }),
    item({ id: 'recent-note', type: 'note', createdAt: NOW - 3 * D, updatedAt: NOW - 3 * D }),
  ];
  const s = computeSuggestions({ items, now: NOW });
  const by = Object.fromEntries(s.map((x) => [x.target.id, x]));
  assert.equal(by.late.rule, 'overdue');
  assert.equal(by.late.urgency, 3);
  assert.equal(by['late-1h'].urgency, 2);
  assert.equal(by.today.rule, 'due');
  assert.match(by.today.why, /hoje/);
  assert.equal(by.tomorrow.rule, 'due', 'dentro de 24 h');
  assert.equal(by.far, undefined);
  assert.equal(by.done, undefined);
  assert.equal(by.nodate.rule, 'noTime');
  assert.equal(by['fresh-nodate'], undefined, 'tarefa nova sem data ainda não incomoda');
  assert.equal(by['old-note'].rule, 'stale');
  assert.equal(by.ancient, undefined, 'muito antiga não volta a cada dia');
  assert.equal(by['recent-note'], undefined);
  assert.equal(s[0].target.id, 'late', 'o mais urgente primeiro');
  for (const x of s) assert.ok(x.why && x.from && x.key, 'toda sugestão explica o motivo e a origem');

  const s48 = computeSuggestions({ items: [item({ id: 'x', remindAt: NOW + 40 * H })], now: NOW, prefs: { dueHours: 48 } });
  assert.equal(s48.length, 1);
  assert.equal(computeSuggestions({ items, now: NOW, prefs: { on: false } }).length, 0);
  assert.equal(computeSuggestions({ items, now: NOW, prefs: { rules: { overdue: false } } }).some((x) => x.rule === 'overdue'), false);
});

test('finanças: contas vencendo e orçamento, respeitando o modo discreto', () => {
  const fin = sanitizeFinance({
    bills: [{ id: 'luz', name: 'Luz', amount: 18000, day: 12, every: 'month', remind: 3, start: '2026-11-01' }, { id: 'agua', name: 'Água', amount: 9000, day: 25, every: 'month', remind: 3, start: '2026-11-01' }],
    budgets: { mercado: 50000 },
    tx: [{ date: '2026-11-05', amount: 45000, desc: 'Super', cat: 'mercado', kind: 'saida', account: 'acc-main' }],
  });
  const s = computeSuggestions({ fin, now: NOW });
  const bill = s.find((x) => x.rule === 'bills');
  assert.equal(bill.target.id, 'luz');
  assert.match(bill.title, /Luz · R\$\s?180,00/);
  assert.match(bill.why, /vence em 2 d/);
  assert.equal(s.some((x) => x.target.id === 'agua'), false);
  const bud = s.find((x) => x.rule === 'budget');
  assert.match(bud.title, /90%/);
  assert.equal(bud.urgency, 2);
  const hidden = computeSuggestions({ fin, now: NOW, money: { discreet: true } });
  assert.doesNotMatch(hidden.find((x) => x.rule === 'bills').title, /180/);
});

test('adiar, dispensar e "não sugerir mais isso"', () => {
  const items = [item({ id: 'a', title: 'Relatório secreto', remindAt: NOW - 2 * D }), item({ id: 'b', remindAt: NOW - 3 * D })];
  const all = computeSuggestions({ items, now: NOW });
  const [a, b] = [all.find((x) => x.target.id === 'a'), all.find((x) => x.target.id === 'b')];
  let st = applyAction(emptyState(), a, 'snooze', { now: NOW, until: 'hour' });
  assert.deepEqual(visible(all, st, NOW).map((x) => x.target.id), ['b']);
  assert.equal(visible(all, st, NOW + 2 * H).length, 2, 'volta quando o adiamento acaba');
  st = applyAction(st, b, 'dismiss', { now: NOW });
  assert.equal(visible(all, st, NOW + 2 * H).length, 1);
  // mudou o prazo: a chave muda e a sugestão volta
  const moved = computeSuggestions({ items: [item({ id: 'b', remindAt: NOW - D - H })], now: NOW });
  assert.equal(visible(moved, st, NOW).length, 1);
  st = applyAction(st, moved[0], 'mute', { now: NOW });
  assert.equal(st.muted[muteKey(moved[0])], NOW);
  assert.equal(visible(moved, st, NOW).length, 0, 'silenciada mesmo com o prazo mudado');
  assert.equal(visible(moved, unmute(st), NOW).length, 1);
  // histórico mínimo: sem título nem texto
  assert.deepEqual(Object.keys(st.history[0]).sort(), ['act', 'at', 'rule']);
  assert.equal(JSON.stringify(st).includes(a.title), false);
  // limpeza e conferência
  const pr = prune({ ...st, snoozed: { x: NOW - 1 }, dismissed: { y: NOW - 100 * D } }, NOW);
  assert.deepEqual([Object.keys(pr.snoozed).length, 'y' in pr.dismissed], [0, false]);
  assert.deepEqual(sanitizeState({ snoozed: { k: 'x' }, history: [{ foo: 1 }] }), { ...emptyState() });
  assert.deepEqual(urgentOnes(all).map((x) => x.target.id).sort(), ['a', 'b']);
});

test('Modo Estudante no NeuroPilot: revisões, cronograma atrasado e prova chegando (0.9.5)', () => {
  const day = (n) => { const d = new Date(NOW + n * D); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const study = {
    cards: [{ id: 'c1', due: day(0), suspended: false }, { id: 'c2', due: day(-5), suspended: false }, { id: 'c3', due: day(2), suspended: false }],
    schedule: [{ id: 's1', date: day(-1), title: 'Estudar: Enzimas', topicId: 't1', done: false }, { id: 's2', date: day(-1), title: 'feito', done: true }],
    projects: [{ id: 'p1', name: 'Bioquímica', examDate: day(2) }, { id: 'p2', name: 'Longe', examDate: day(30) }],
  };
  const s = computeSuggestions({ study, now: NOW }).filter((x) => x.rule === 'study');
  assert.equal(s.find((x) => x.target.id === 'revisar').title, '2 cards para revisar');
  assert.equal(s.find((x) => x.target.id === 'revisar').urgency, 2, 'atrasado há mais de 3 dias');
  assert.equal(s.filter((x) => x.icon === '🗓️').length, 1);
  assert.equal(s.filter((x) => x.icon === '📅').map((x) => x.title).join(), 'Prova: Bioquímica');
  assert.equal(computeSuggestions({ study, now: NOW, prefs: { rules: { study: false } } }).some((x) => x.rule === 'study'), false);
});

test('comprovantes nas imagens viram sugestão para lançar (0.9.6.3)', () => {
  const receipts = [
    { captureId: 'c1', status: 'pending', kind: 'saida', amount: 15000, desc: 'Maria Souza', at: NOW },
    { captureId: 'c2', status: 'done', kind: 'entrada', amount: 100, desc: 'X', at: NOW },
    { captureId: 'c3', status: 'pending', kind: 'entrada', amount: 22000, desc: '', label: 'Pix recebido', unsure: true, at: NOW },
  ];
  const s = computeSuggestions({ receipts, now: NOW }).filter((x) => x.rule === 'receipts');
  assert.deepEqual(s.map((x) => x.target.id), ['c1', 'c3']);
  assert.match(s[0].title, /^−R\$\s?150,00 · Maria Souza$/);
  assert.match(s[1].title, /^R\$\s?220,00 · Pix recebido$/, 'incerto: sem sinal');
  assert.equal(computeSuggestions({ receipts, now: NOW, prefs: { rules: { receipts: false } } }).some((x) => x.rule === 'receipts'), false);
});
