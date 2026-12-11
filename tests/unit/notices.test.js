// Recados do desenvolvedor (0.9.8.5).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  BUILTIN, STORES, sanitizeNotice, parseRemote, sanitizeState, allNotices, active, due, act, touch, textOf, storeFor, browserName,
  feedbackUrl, feedbackMail, refreshRemote, linkOk, cmpVersion, WEEK, GRACE, REMOTE_EVERY, FEEDBACK_EMAIL,
} from '../../src/lib/notices.js';

const NOW = new Date('2026-12-20T10:00:00').getTime();
const D = 24 * 3600e3;
const old = { firstSeen: NOW - 10 * D };

test('o recado "Rumo à 1.0" é válido nos 3 idiomas e sai na 1.0', () => {
  const n = sanitizeNotice(BUILTIN[0]);
  assert.equal(n.id, 'rumo-1-0');
  assert.equal(n.kind, 'ask');
  for (const l of ['pt', 'en', 'es']) { assert.ok(n.title[l]); assert.equal(n.body[l].length, 4); }
  assert.deepEqual(n.actions, ['share', 'feedback', 'rate']);
  assert.equal(active(n, { now: NOW, version: '0.9.8.5' }), true);
  assert.equal(active(n, { now: NOW, version: '1.0' }), false);
  assert.equal(active(n, { now: new Date('2026-12-10T12:00').getTime(), version: '0.9.8.5' }), false, 'antes do início');
  assert.ok(cmpVersion('0.9.10', '0.9.9') > 0);
});

test('quando aparece: 3 dias de carência e tour; pedido volta toda semana; "não mostrar" é para sempre', () => {
  const v = { version: '0.9.8.5' };
  assert.deepEqual(due({}, {}, { now: NOW, ...v }).map((n) => n.id), [], 'nunca vista: começa a contar');
  assert.deepEqual(due({ firstSeen: NOW - D }, {}, { now: NOW, ...v }), [], 'primeiros dias');
  assert.deepEqual(due(old, {}, { now: NOW, ...v, tourDone: false }), [], 'tour ainda não feito');
  assert.deepEqual(due(old, {}, { now: NOW, ...v }).map((n) => n.id), ['rumo-1-0']);
  assert.deepEqual(due(old, { on: false }, { now: NOW, ...v }), [], 'desligado');
  let st = act(old, 'rumo-1-0', 'later', NOW);
  assert.deepEqual(due(st, {}, { now: NOW + 6 * D, ...v }), []);
  assert.equal(due(st, {}, { now: NOW + WEEK + 1, ...v }).length, 1, 'volta na semana seguinte');
  st = act(st, 'rumo-1-0', 'never', NOW);
  assert.deepEqual(due(st, {}, { now: NOW + 30 * D, ...v }), []);
  st = act(st, 'rumo-1-0', 'reset', NOW);
  assert.equal(due(st, {}, { now: NOW, ...v }).length, 1, 'ver de novo');
  assert.equal(touch({}, NOW).firstSeen, NOW);
  assert.equal(touch({ firstSeen: 5 }, NOW).firstSeen, 5);
  assert.ok(GRACE === 3 * D);
});

test('recados do site: só texto, links só do projeto e das lojas; novidade some depois de lida; importante fura a carência', () => {
  const json = { version: 1, notices: [
    { id: 'manutencao-x', kind: 'important', title: { pt: 'Aviso' }, body: { pt: ['Texto <b>sem</b> HTML'] }, links: [{ label: { pt: 'Ler' }, url: 'https://github.com/mpjbiologo/NeuroTab/issues/1' }, { label: { pt: 'Ruim' }, url: 'https://evil.example/' }] },
    { id: 'novidade-y', kind: 'news', title: { pt: 'Novidade', en: 'News' }, body: { pt: 'Um parágrafo' }, until: '2026-12-31' },
    { id: 'rumo-1-0', kind: 'news', title: { pt: 'Duplicado' }, body: { pt: ['x'] } },
    { id: 'X', title: { pt: 'id ruim' }, body: { pt: ['x'] } },
    { id: 'sem-pt', title: { en: 'only en' }, body: { en: ['x'] } },
  ] };
  const list = parseRemote(json);
  assert.deepEqual(list.map((n) => n.id), ['manutencao-x', 'novidade-y', 'rumo-1-0']);
  assert.equal(list[0].links.length, 1, 'link de fora descartado');
  assert.equal(list[0].body.pt[0], 'Texto <b>sem</b> HTML', 'guardado como texto (mostrado com textContent)');
  assert.deepEqual(parseRemote({ version: 2, notices: [] }), []);
  assert.deepEqual(parseRemote('lixo'), []);
  const st = sanitizeState({ firstSeen: NOW - D, remote: { at: NOW, list } });
  assert.deepEqual(allNotices(st).map((n) => n.id), ['rumo-1-0', 'manutencao-x', 'novidade-y'], 'id repetido fica com o de dentro');
  assert.equal(allNotices(st).find((n) => n.id === 'rumo-1-0').title.pt, '🚀 Rumo à versão 1.0');
  assert.deepEqual(due(st, {}, { now: NOW, version: '0.9.8.5' }).map((n) => n.id), ['manutencao-x'], 'só o importante nos primeiros dias');
  const st2 = { ...st, firstSeen: NOW - 10 * D };
  assert.deepEqual(due(st2, {}, { now: NOW, version: '0.9.8.5' }).map((n) => n.id), ['rumo-1-0', 'manutencao-x', 'novidade-y']);
  assert.deepEqual(due(st2, { remote: false }, { now: NOW, version: '0.9.8.5' }).map((n) => n.id), ['rumo-1-0'], 'sem os do site');
  const read = act(st2, 'novidade-y', 'read', NOW);
  assert.equal(due(read, {}, { now: NOW + 9 * D, version: '0.9.8.5' }).some((n) => n.id === 'novidade-y'), false);
  assert.equal(due(st2, {}, { now: new Date('2027-01-02').getTime(), version: '0.9.8.5' }).some((n) => n.id === 'novidade-y'), false, 'passou da data');
  assert.equal(textOf(list[1], 'en-US').title, 'News');
  assert.equal(textOf(list[1], 'es').title, 'Novidade', 'sem espanhol: português');
});

test('busca do site: a cada 20 h, sem cookies, e falha não apaga o que tinha', async () => {
  const calls = [];
  const ok = async (url, opts) => { calls.push([url, opts]); return { ok: true, text: async () => JSON.stringify({ version: 1, notices: [{ id: 'oi-tudo', title: { pt: 'Oi' }, body: { pt: ['x'] } }] }) }; };
  let st = await refreshRemote({}, {}, { now: NOW, fetchFn: ok });
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1].credentials, 'omit');
  assert.match(calls[0][0], /^https:\/\/mpjbiologo\.github\.io\/NeuroTab\/recados\.json$/);
  assert.deepEqual(st.remote.list.map((n) => n.id), ['oi-tudo']);
  st = await refreshRemote(st, {}, { now: NOW + REMOTE_EVERY - 1, fetchFn: ok });
  assert.equal(calls.length, 1, 'cedo demais');
  st = await refreshRemote(st, {}, { now: NOW + REMOTE_EVERY + 1, fetchFn: async () => { throw new Error('offline'); } });
  assert.deepEqual(st.remote.list.map((n) => n.id), ['oi-tudo'], 'manteve');
  st = await refreshRemote(st, { remote: false }, { now: NOW + 3 * REMOTE_EVERY, fetchFn: ok });
  assert.equal(calls.length, 1, 'desligado: não busca');
  // o arquivo publicado no site é válido
  const site = JSON.parse(readFileSync(new URL('../../docs/recados.json', import.meta.url), 'utf8'));
  assert.equal(site.version, 1);
  assert.equal(parseRemote(site).length, site.notices.length, 'todo recado do site passa na validação');
});

test('lojas, feedback e e-mail', () => {
  assert.equal(storeFor('Mozilla/5.0 ... Firefox/140.0'), 'firefox');
  assert.equal(storeFor('... Chrome/130.0 Safari/537.36 Edg/130.0'), 'edge');
  assert.equal(storeFor('... Chrome/130.0 Safari/537.36 OPR/115'), 'chrome');
  assert.equal(browserName('... Chrome/131.0 Safari/537.36 Edg/131.0'), 'Edge 131');
  for (const s of Object.values(STORES)) assert.ok(linkOk(s.url), s.url);
  const readme = readFileSync(new URL('../../README.md', import.meta.url), 'utf8');
  for (const id of ['dbdilojkiedjgjehfjpodbljcnpmljkk', 'mhaainpmhalhhbefceigjmbcdhdeainl', 'neurotab-secondbrain']) assert.ok(readme.includes(id) && Object.values(STORES).some((s) => s.url.includes(id)), id);
  const f = new URL(feedbackUrl({ version: '0.9.8.5', ua: 'Firefox/140.0' }));
  assert.equal(f.searchParams.get('template'), 'feedback.yml');
  assert.equal(f.searchParams.get('versao'), '0.9.8.5');
  assert.equal(f.searchParams.get('navegador'), 'Firefox 140');
  const m = feedbackMail({ version: '0.9.8.5', ua: 'Chrome/131.0' });
  assert.ok(m.startsWith(`mailto:${FEEDBACK_EMAIL}?subject=Feedback%20NeuroTab%200.9.8.5`));
  const tpl = readFileSync(new URL('../../.github/ISSUE_TEMPLATE/feedback.yml', import.meta.url), 'utf8');
  assert.match(tpl, /id: versao/);
  assert.match(tpl, /id: navegador/);
  assert.equal(linkOk('https://github.com/outro/repo'), false);
});
