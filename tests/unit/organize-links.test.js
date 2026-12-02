// 0.9.4.1: organizar atalhos em grupos por categoria (sem IA e pela IA), com prévia e aplicação.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { localCategory, localPlan, orgPrompt, readOrg, applyPlan, chunks } from '../../src/lib/organize-links.js';

const groups = [{ id: 'g1', name: 'Geral', icon: '📁' }, { id: 'g2', name: 'Redes sociais', icon: '👥' }];
const L = (id, title, url, groupId = 'g1') => ({ id, title, url, groupId });
const links = [
  L('a', 'Gmail', 'https://mail.google.com/mail/u/0/#inbox?secret=1'),
  L('b', 'Instagram', 'https://www.instagram.com/'),
  L('c', 'YouTube', 'https://youtube.com/'),
  L('d', 'Drive', 'https://drive.google.com/drive/my-drive'),
  L('e', 'Meu blog', 'https://exemplo-pessoal.net/'),
  L('f', 'Nubank', 'https://app.nubank.com.br/'),
];

test('sites conhecidos viram categorias', () => {
  assert.equal(localCategory('https://mail.google.com/x').name, 'E-mail e comunicação');
  assert.equal(localCategory('https://app.nubank.com.br/').name, 'Finanças');
  assert.equal(localCategory('https://exemplo-pessoal.net'), null);
  const p = localPlan(links, groups);
  const by = Object.fromEntries(p.groups.map((g) => [g.name, g]));
  assert.deepEqual(by['Redes sociais'].linkIds, ['b']);
  assert.equal(by['Redes sociais'].existingId, 'g2', 'reaproveita o grupo com o mesmo nome');
  assert.equal(by['Vídeos e música'].existingId, null);
  assert.deepEqual(p.unknown, ['e']);
});

test('IA: só título e domínio, e resposta conferida', () => {
  const p = orgPrompt(links, groups);
  assert.match(p.user, /a · Gmail · mail\.google\.com/);
  assert.doesNotMatch(p.user, /secret|https?:|inbox/);
  assert.match(p.user, /"Redes sociais"/);
  const plan = readOrg([
    { grupos: [{ nome: 'Trabalho', icone: '💼', atalhos: ['a', 'd', 'zzz'] }, { nome: 'redes SOCIAIS', icone: '👥', atalhos: ['b'] }] },
    { grupos: [{ nome: 'Trabalho', icone: '🦄', atalhos: ['f', 'a'] }, { nome: 'Lazer', icone: '🦄', atalhos: ['c'] }, { nome: 'Vazio', atalhos: [] }] },
  ], links, groups);
  const by = Object.fromEntries(plan.groups.map((g) => [g.name, g]));
  assert.deepEqual(by.Trabalho.linkIds, ['a', 'd', 'f'], 'junta lotes, sem repetir nem ids inventados');
  assert.equal(by.Trabalho.icon, '💼');
  assert.equal(by['Redes sociais'].existingId, 'g2');
  assert.equal(by.Lazer.icon, '🎮', 'ícone fora da lista: sugerido pelo nome');
  assert.equal(by.Vazio, undefined);
  assert.deepEqual(plan.unknown, ['e']);
  assert.equal(chunks([1, 2, 3, 4, 5], 2).length, 3);
});

test('aplicar: cria grupos, move atalhos, respeita os desmarcados e apaga vazios se pedido', () => {
  const data = { groups, links };
  const plan = localPlan(links, groups);
  let n = 0;
  const keep = plan.groups.filter((g) => g.name !== 'Finanças').map((g) => g.key);
  const r = applyPlan(data, plan, { keys: keep, newId: () => `n${++n}` });
  assert.equal(r.data.links.find((l) => l.id === 'f').groupId, 'g1', 'grupo desmarcado não muda');
  assert.equal(r.data.links.find((l) => l.id === 'b').groupId, 'g2');
  assert.ok(r.created >= 3);
  assert.equal(data.links[0].groupId, 'g1', 'não mexe nos dados originais');
  const r2 = applyPlan({ groups, links: links.filter((l) => l.id !== 'e') }, localPlan(links.filter((l) => l.id !== 'e'), groups), { newId: () => `m${++n}`, removeEmpty: true });
  assert.equal(r2.data.groups.some((g) => g.id === 'g1'), false, 'Geral ficou vazio e saiu');
  assert.equal(r2.removed, 1);
});
