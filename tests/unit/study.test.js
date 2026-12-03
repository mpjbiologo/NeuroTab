// Modo Estudante (0.9.5, #11): revisão espaçada, questões, simulado, mapa, progresso, cronograma e IA.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeStudy, emptyStudy, schedule, dueCards, answerCard, parseCards, grade, buildSimulado, attemptScore,
  parseOutline, layoutMap, progress, topicProgress, planUntil, genPrompt, readGen, addDays, sanitizeQuestion, preview,
} from '../../src/lib/study/model.js';

const DAY = '2026-12-03';
const base = () => sanitizeStudy({
  projects: [{ id: 'p1', name: 'Bioquímica', examDate: '2026-12-13' }],
  topics: [{ id: 't1', projectId: 'p1', name: 'Enzimas', order: 0 }, { id: 't2', projectId: 'p1', name: 'Vitaminas', order: 1 }, { id: 'tx', projectId: 'nope', name: 'Órfão' }],
  cards: [
    { id: 'c1', topicId: 't1', front: 'O que é Km?', back: 'Concentração de substrato na metade da Vmax', due: DAY, createdAt: 1 },
    { id: 'c2', topicId: 't1', front: 'Inibidor competitivo', back: 'Aumenta o Km aparente', due: '2026-12-01', reps: 2, interval: 3, createdAt: 2 },
    { id: 'c3', topicId: 't2', front: 'Vitamina C', back: 'Ácido ascórbico', due: '2026-12-20', createdAt: 3 },
    { id: 'c4', topicId: 'tx', front: 'x', back: 'y' },
  ],
  quizzes: [{ id: 'q1', topicId: 't1', title: 'Enzimas', questions: [{ id: 'a', kind: 'mc', q: 'Km mede', options: ['afinidade', 'cor'], answer: 0 }, { id: 'b', kind: 'tf', q: 'Enzimas são proteínas', answer: true }, { id: 'c', kind: 'open', q: 'Defina enzima', answer: 'Catalisador biológico que acelera reações' }] }],
});

test('dados conferidos: órfãos saem e valores ficam dentro dos limites', () => {
  const st = base();
  assert.deepEqual(st.topics.map((t) => t.id), ['t1', 't2']);
  assert.deepEqual(st.cards.map((c) => c.id), ['c1', 'c2', 'c3']);
  assert.equal(st.cards[0].ease, 2.5);
  assert.deepEqual(sanitizeStudy(null), emptyStudy());
  assert.equal(sanitizeQuestion({ kind: 'tf', q: 'x', answer: 'Falso' }).answer, 1);
  assert.equal(sanitizeQuestion({ q: 'x', options: ['a', 'b'], answer: 9 }).answer, 1);
});

test('revisão espaçada (SM-2)', () => {
  const c = base().cards[0];
  const g = schedule(c, 2, DAY);
  assert.deepEqual([g.interval, g.due, g.reps], [1, '2026-12-04', 1]);
  const g2 = schedule(g, 2, '2026-12-04');
  assert.equal(g2.interval, 3);
  const g3 = schedule(g2, 2, '2026-12-07');
  assert.equal(g3.interval, Math.round(3 * 2.5));
  const easy = schedule(c, 3, DAY);
  assert.equal(easy.interval, 4);
  assert.ok(easy.ease > c.ease);
  const lapse = schedule(g3, 0, DAY);
  assert.deepEqual([lapse.interval, lapse.reps, lapse.lapses, lapse.due], [0, 0, 1, DAY]);
  assert.ok(lapse.ease < g3.ease && lapse.ease >= 1.3);
  assert.equal(schedule({ ...c, ease: 1.3 }, 1, DAY).ease, 1.3, 'facilidade nunca abaixo de 1,3');
  assert.equal(preview(c, 0, DAY), 'agora');
  assert.equal(preview(c, 3, DAY), '4 d');
});

test('fila de hoje e resposta', () => {
  let st = base();
  assert.deepEqual(dueCards(st, { day: DAY }).map((c) => c.id), ['c2', 'c1'], 'vencidos antes dos novos');
  assert.deepEqual(dueCards(st, { day: DAY, topicIds: ['t2'] }), []);
  st = answerCard(st, 'c2', 2, { day: DAY, now: Date.parse(`${DAY}T10:00:00`) });
  assert.deepEqual(dueCards(st, { day: DAY }).map((c) => c.id), ['c1']);
  assert.equal(st.reviews.length, 1);
  assert.deepEqual(parseCards('Km :: metade da Vmax\nATP\tenergia\nsem resposta\nA = B'), [{ front: 'Km', back: 'metade da Vmax' }, { front: 'ATP', back: 'energia' }, { front: 'A', back: 'B' }]);
});

test('correção de questões e simulado', () => {
  const [mc, tf, open] = base().quizzes[0].questions;
  assert.equal(grade(mc, 0).correct, true);
  assert.equal(grade(tf, 1).correct, false);
  assert.equal(grade(open, 'catalisador biologico que acelera as reacoes').correct, true);
  assert.deepEqual(grade(open, 'não sei'), { correct: false, self: true });
  const sim = buildSimulado(base(), { topicIds: ['t1', 't2'], count: 50, rnd: () => 0.5 });
  assert.equal(sim.length, 6, '3 questões + 3 cards');
  assert.ok(sim.some((q) => q.fromCard));
  assert.equal(buildSimulado(base(), { topicIds: ['t1'], withCards: false }).length, 3);
  assert.equal(attemptScore([{ correct: true }, { correct: false }]), 0.5);
});

test('mapa mental a partir do esboço', () => {
  const tree = parseOutline('Enzimas\n- Cinética\n  - Km\n  - Vmax\n- Inibição\n  - competitiva', 'X');
  assert.equal(tree.text, 'Enzimas');
  assert.deepEqual(tree.children.map((c) => c.text), ['Cinética', 'Inibição']);
  assert.deepEqual(tree.children[0].children.map((c) => c.text), ['Km', 'Vmax']);
  const pts = layoutMap(tree, 900, 600);
  assert.equal(pts.length, 6);
  assert.equal(pts[2].parent, 1);
  assert.equal(parseOutline('- a\n- b', 'Centro').text, 'Centro');
});

test('progresso, sequência de dias e cronograma até a prova', () => {
  let st = base();
  const at = (d) => Date.parse(`${d}T10:00:00`);
  for (const d of ['2026-12-01', '2026-12-02', DAY]) st = answerCard(st, 'c1', 2, { day: d, now: at(d) });
  const p = progress(st, { day: DAY, now: at(DAY) });
  assert.equal(p.streak, 3);
  assert.equal(p.doneToday, 1);
  assert.equal(p.last14.length, 14);
  assert.equal(p.nextExam.id, 'p1');
  assert.equal(p.accuracy, 1);
  assert.equal(topicProgress(st, 't2').cards, 1);
  const plan = planUntil(st, 'p1', { day: DAY });
  assert.equal(plan.filter((x) => x.topicId).length, 2);
  assert.ok(plan.every((x) => x.date >= DAY && x.date < '2026-12-13'));
  assert.ok(plan.some((x) => /Revisão geral/.test(x.title)));
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('IA: pedido com as fontes e resposta com vínculo e incerteza', () => {
  const t = base().topics[0];
  const srcs = [{ itemId: 'n1', title: 'Apostila', text: 'Km é a concentração de substrato...' }];
  const p = genPrompt('cards', t, srcs, { count: 5 });
  assert.match(p.user, /\[Fonte 1\] Apostila/);
  assert.match(p.system, /incerto/);
  const cards = readGen('cards', { cards: [{ frente: 'Km?', verso: 'metade', fonte: 1 }, { frente: 'x', verso: 'y', fonte: 9, incerto: true }, { frente: 'sem verso' }] }, srcs, 't1');
  assert.equal(cards.length, 2);
  assert.deepEqual(cards[0].src, { itemId: 'n1', quote: '' });
  assert.equal(cards[1].src, null);
  assert.equal(cards[1].unsure, true);
  const qs = readGen('quiz', { questoes: [{ tipo: 'mc', pergunta: 'Km?', alternativas: ['a', 'b'], resposta: 1, explicacao: 'porque', fonte: 1 }] }, srcs, 't1');
  assert.equal(qs[0].answer, 1);
  assert.equal(qs[0].ai, true);
  assert.equal(readGen('map', { esboco: 'Enzimas\n- Km' }, srcs, 't1'), 'Enzimas\n- Km');
});

test('backup: o estudo vai e volta; juntar não duplica (0.9.5)', async () => {
  const { toBackup, parseBackup, normalize } = await import('../../src/lib/store.js');
  const { mergeStudy, sanitizeStudy } = await import('../../src/lib/study/model.js');
  const st = sanitizeStudy({ projects: [{ id: 'p1', name: 'Bio' }], topics: [{ id: 't1', projectId: 'p1', name: 'X' }], cards: [{ id: 'c1', topicId: 't1', front: 'a', back: 'b' }], reviews: [{ cardId: 'c1', at: 5, grade: 2 }] });
  const back = parseBackup(JSON.parse(JSON.stringify(toBackup(normalize({}), null, [], null, { study: st }))));
  assert.equal(sanitizeStudy(back.study).cards[0].front, 'a');
  const other = sanitizeStudy({ projects: [{ id: 'p1', name: 'Bio' }, { id: 'p2', name: 'Quím' }], topics: [{ id: 't1', projectId: 'p1', name: 'X' }], cards: [{ id: 'c1', topicId: 't1', front: 'a', back: 'b' }], reviews: [{ cardId: 'c1', at: 5, grade: 2 }, { cardId: 'c1', at: 9, grade: 3 }] });
  const m = mergeStudy(st, other);
  assert.deepEqual(m.projects.map((p) => p.id), ['p1', 'p2']);
  assert.equal(m.reviews.length, 2);
  assert.equal(mergeStudy(m, st).cards.length, 1);
});
