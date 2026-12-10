import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  sanitizeLearn, LEARN_DEFAULT, emptyLearned, sanitizeLearned, diffOrganize, recordOrganize, recordVoice, findVoice, nearest,
  tagVocabulary, organizeHints, voiceHints, correctionsTrend, norm, similarity, cleanIntent, LEARN_MAX,
} from '../../src/lib/learned.js';
import { mergeSettings } from '../../src/lib/store.js';

test('preferências: padrão aprende e manda só título, tags e tipo à IA na internet', () => {
  assert.deepEqual(sanitizeLearn(undefined), LEARN_DEFAULT);
  assert.equal(LEARN_DEFAULT.cloud, 'meta');
  assert.deepEqual(sanitizeLearn({ organize: false, cloud: 'x' }), { organize: false, voice: true, cloud: 'meta' });
  assert.deepEqual(mergeSettings({}).learn, LEARN_DEFAULT);
});

test('organizar: só vira correção quando a pessoa mudou o que a IA deixou', () => {
  const ai = { title: 'Receita de pão', tags: ['culinária', 'pão'], type: 'note' };
  assert.equal(diffOrganize(ai, { title: 'Receita de pão', tags: ['pão', 'culinária'], type: 'note' }), null, 'aceitou (ordem das tags não importa)');
  assert.ok(diffOrganize(ai, { title: 'Receita de pão', tags: ['receitas'], type: 'note' }));
  assert.ok(diffOrganize(ai, { title: 'Pão de fermentação natural', tags: ai.tags, type: 'note' }));
  assert.ok(diffOrganize(ai, { title: 'Receita de pão', tags: ai.tags, type: 'task' }));
  assert.equal(diffOrganize({ title: '', tags: ['a'], type: 'note' }, { title: 'qualquer', tags: ['a'], type: 'note' }), null, 'a IA não mexeu no título');
  const st = emptyLearned();
  assert.equal(recordOrganize(st, { id: 'n1', text: 'Pão com fermento natural, 24 h de fermentação', ai, user: { title: 'Pão', tags: ['receitas'], type: 'note' } }, Date.parse('2026-12-10')), true);
  assert.equal(recordOrganize(st, { id: 'n1', text: 'x', ai, user: { title: 'Pão 2', tags: ['receitas'], type: 'note' } }, Date.parse('2026-12-11')), true);
  assert.equal(st.organize.length, 1, 'uma por nota');
  assert.equal(st.organize[0].user.title, 'Pão 2');
  assert.deepEqual(correctionsTrend(st, Date.parse('2026-12-20')), { prev: 0, cur: 2 });
  assert.ok(st.organize[0].snippet.length <= 120);
});

test('exemplos para a IA: tags da pessoa; na internet sem trecho de nota, a não ser que ela escolha', () => {
  const st = emptyLearned();
  recordOrganize(st, { id: 'a', text: 'Consulta de nutrição com paciente sobre dieta low carb', ai: { title: 'Consulta', tags: ['saúde'], type: 'note' }, user: { title: 'Atendimento low carb', tags: ['nutrição', 'pacientes'], type: 'note' } });
  recordOrganize(st, { id: 'b', text: 'Comprar pneu do carro', ai: { title: 'Pneu', tags: ['carro'], type: 'note' }, user: { title: 'Pneu', tags: ['carro'], type: 'task' } });
  const tags = tagVocabulary([{ tags: ['nutrição', 'pacientes'] }, { tags: ['nutrição'] }, { tags: ['casa'] }]);
  assert.deepEqual(tags, ['nutrição', 'casa', 'pacientes']);
  const text = 'paciente com dieta low carb na consulta de hoje';
  const local = organizeHints(st, { text, tags, cloud: false });
  assert.match(local, /Tags que a pessoa já usa.*nutrição, casa, pacientes/);
  assert.match(local, /Texto: "Consulta de nutrição/);
  assert.match(local, /ela preferiu título "Atendimento low carb", tags nutrição, pacientes/);
  const cloud = organizeHints(st, { text, tags, cloud: true, mode: 'meta' });
  assert.doesNotMatch(cloud, /Texto:|Consulta de nutrição com paciente/, 'sem trecho de nota na internet');
  assert.match(cloud, /Atendimento low carb/);
  assert.match(organizeHints(st, { text, tags, cloud: true, mode: 'snippet' }), /Texto: "Consulta de nutrição/);
  assert.equal(organizeHints(st, { text, tags, cloud: true, mode: 'none' }), '');
  assert.equal(nearest(st.organize, text, 1)[0].id, 'a');
  assert.equal(organizeHints(emptyLearned(), { text, tags: [] }), '');
});

test('voz: frase igual (ou quase) resolvida aqui; exemplos parecidos para a IA', () => {
  const st = emptyLearned();
  assert.equal(recordVoice(st, 'Anota pra mim: ligar pro Carlos amanhã', { action: 'task', text: 'Ligar pro Carlos amanhã' }), true);
  assert.equal(recordVoice(st, 'abre meu email', { action: 'open', target: 'gmail' }), true);
  assert.equal(recordVoice(st, 'x', { action: 'timer', seconds: 60 }), false, 'timer não é aprendido');
  assert.deepEqual(findVoice(st, 'Abre meu e-mail!').intent, { action: 'open', target: 'gmail' }, 'sem acento, hífen e pontuação');
  assert.equal(findVoice(st, 'anota pra mim ligar pro carlos amanha').intent.action, 'task');
  assert.equal(findVoice(st, 'anota pra mim ligar pro carla amanha')?.intent.action, 'task', 'quase igual (1 letra)');
  assert.equal(findVoice(st, 'abre o youtube'), null);
  assert.match(voiceHints(st, 'abre meu calendário', { cloud: true, mode: 'meta' }), /"abre meu email" → \{"action":"open","target":"gmail"\}/);
  assert.equal(voiceHints(st, 'abre meu calendário', { cloud: true, mode: 'none' }), '');
  recordVoice(st, 'abre meu email', { action: 'open', target: 'outlook' });
  assert.equal(st.voice.filter((e) => e.norm === norm('abre meu email')).length, 1, 'a correção nova substitui');
  assert.equal(findVoice(st, 'abre meu email').intent.target, 'outlook');
});

test('limpeza e limites', () => {
  assert.equal(cleanIntent({ action: 'note', text: '' }), null);
  assert.equal(cleanIntent({ action: 'hack', text: 'x' }), null);
  const big = { voice: Array.from({ length: 300 }, (_, i) => ({ phrase: `frase ${i}`, intent: { action: 'note', text: 'x' } })), organize: [{ user: {} }], stats: { '2026-12': 3, lixo: 5 } };
  const s = sanitizeLearned(big);
  assert.equal(s.voice.length, LEARN_MAX);
  assert.equal(s.organize.length, 0);
  assert.deepEqual(s.stats, { '2026-12': 3 });
  assert.ok(similarity('dieta low carb', 'low carb dieta') === 1);
});
