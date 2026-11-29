// Seleção múltipla, ações em lote, lixeiras e "Analisar com o cérebro" (0.9.3.4, #86).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resetStorage, memory } from './setup.js';

const B = await import('../../src/lib/bulk.js');
const T = await import('../../src/lib/trash.js');
const A = await import('../../src/lib/bulk-analyze.js');

test('seleção: marcar, intervalo com Shift, visíveis, filtro tira o escondido', () => {
  const s = B.selection();
  const order = ['a', 'b', 'c', 'd', 'e'];
  s.toggle('b', { order });
  s.toggle('d', { range: true, order });
  assert.deepEqual(s.ids().sort(), ['b', 'c', 'd'], 'Shift marca o intervalo');
  s.toggle('c', { on: false, order });
  assert.deepEqual(s.ids().sort(), ['b', 'd']);
  assert.equal(s.allOn(['b', 'd']), true);
  assert.equal(s.allOn([]), false, 'lista vazia não é "todos"');
  s.all(['a', 'e']);
  assert.equal(s.size, 4);
  s.keepOnly(['a', 'b']);
  assert.deepEqual(s.ids().sort(), ['a', 'b'], 'o que o filtro escondeu sai da seleção');
  s.clear();
  assert.equal(s.size, 0);
});

test('lote: nunca chama de "tudo certo" o que falhou em parte', async () => {
  const res = await B.runBulk(['1', '2', '3', '4'], async (id) => {
    if (id === '2') throw new Error('sem permissão');
    if (id === '4') return false;
    return true;
  });
  assert.deepEqual(res.ok, ['1', '3']);
  assert.deepEqual(res.failed.map((f) => f.id), ['2', '4']);
  assert.match(B.bulkMessage(res, 'na lixeira'), /^2 de 4 na lixeira; 2 não deu \(sem permissão; não encontrado\)$/);
  assert.equal(B.bulkMessage({ ok: ['1'], failed: [] }, 'na lixeira'), '1 na lixeira');
});

test('lixeira genérica: guardar, tirar, apagar de vez e o prazo de 30 dias', async () => {
  resetStorage({});
  const bin = T.trashStore('nt_x_trash');
  await bin.put([{ id: 'a', v: 1 }, { id: 'b', v: 2 }], (i) => ({ group: 'g' + i.v }));
  let list = await bin.list();
  assert.equal(list.length, 2);
  assert.equal(list[0].group, 'g1');
  const back = await bin.take(['a']);
  assert.deepEqual(back.map((e) => e.item.id), ['a']);
  assert.deepEqual((await bin.list()).map((e) => e.item.id), ['b']);
  await bin.put([{ id: 'b', v: 3 }]);
  assert.equal((await bin.list()).length, 1, 'o mesmo item não fica duas vezes');
  memory.nt_x_trash[0].deletedAt = Date.now() - 31 * 864e5;
  assert.equal(await bin.prune(), 1);
  assert.equal((await bin.list()).length, 0);
  await bin.put([{ id: 'c' }]);
  await bin.purge();
  assert.equal((await bin.list()).length, 0);
  assert.equal(T.daysLeft(Date.now() - 10 * 864e5), 20);
});

test('área de transferência: excluir vai para a lixeira, restaura e segue o prazo do histórico', async () => {
  resetStorage({});
  const C = await import('../../src/lib/clipboard.js');
  await C.setClipConfig({ retention: '7d', protect: false });
  const a = (await C.addClip({ text: 'primeiro', via: 'manual', force: true })).item;
  const b = (await C.addClip({ text: 'segundo', via: 'manual', force: true })).item;
  const moved = await C.trashClips([a.id, b.id, 'nada']);
  assert.equal(moved.length, 2);
  assert.equal((await C.loadClips()).length, 0);
  assert.equal((await C.loadClipTrash()).length, 2);
  await C.restoreClips([a.id]);
  assert.deepEqual((await C.loadClips()).map((i) => i.text), ['primeiro']);
  await C.removeClip(a.id); // o ✕ de um item também vai para a lixeira
  assert.equal((await C.loadClipTrash()).length, 2);
  // "até fechar o navegador": a lixeira some ao abrir de novo
  await C.setClipConfig({ retention: 'session' });
  await C.pruneClips({ startup: true });
  assert.equal((await C.loadClipTrash()).length, 0);
  // "Limpar tudo" apaga de vez, inclusive a lixeira
  await C.setClipConfig({ retention: '7d' });
  const c = (await C.addClip({ text: 'terceiro', via: 'manual', force: true })).item;
  await C.trashClips([c.id]);
  await C.clearClips({ keepPinned: false });
  assert.equal((await C.loadClipTrash()).length, 0);
});

test('agenda própria: lixeira e restauração', async () => {
  resetStorage({});
  const Cal = await import('../../src/lib/calendar.js');
  const ev = await Cal.saveEvent({ title: 'Consulta', start: '2026-12-01T10:00', end: '2026-12-01T11:00', calendarId: 'local' });
  const ev2 = await Cal.saveEvent({ title: 'Reunião', start: '2026-12-02T10:00', end: '2026-12-02T11:00', calendarId: 'local' });
  assert.equal((await Cal.trashEvents([ev.id, ev2.id])).length, 2);
  assert.equal((await Cal.loadCalendar()).events.length, 0);
  await Cal.restoreEvents([ev.id]);
  assert.deepEqual((await Cal.loadCalendar()).events.map((e) => e.title), ['Consulta']);
  assert.equal((await Cal.calendarTrash()).length, 1);
});

test('atalhos: lixeira lembra o grupo; restaurar volta ao grupo (ou ao primeiro)', async () => {
  resetStorage({});
  const L = await import('../../src/lib/links-trash.js');
  const data = { groups: [{ id: 'g1', name: 'Principal' }, { id: 'g2', name: 'Trabalho' }], links: [{ id: 'l1', groupId: 'g2', url: 'https://a.test', title: 'A' }, { id: 'l2', groupId: 'g1', url: 'https://b.test', title: 'B' }] };
  await L.trashLinks(data, ['l1', 'l2']);
  assert.equal(data.links.length, 0);
  assert.equal((await L.linksTrash()).find((e) => e.item.id === 'l1').groupName, 'Trabalho');
  data.groups = data.groups.filter((g) => g.id !== 'g2'); // o grupo foi apagado
  await L.restoreLinks(data, ['l1', 'l2']);
  assert.deepEqual(data.links.map((l) => [l.id, l.groupId]).sort(), [['l1', 'g1'], ['l2', 'g1']]);
});

test('finanças: lixeira dentro do cofre, sem perder a ligação com as contas a pagar sem querer', async () => {
  const F = await import('../../src/lib/finance/model.js');
  let fin = F.sanitizeFinance({ ...F.emptyFinance(), tx: [{ id: 't1', date: '2026-11-01', amount: 1000, desc: 'Luz', kind: 'saida' }, { id: 't2', date: '2026-11-02', amount: 500, desc: 'Água', kind: 'saida' }],
    bills: [{ id: 'b1', name: 'Luz', amount: 1000, day: 1, paid: { '2026-11': 't1' } }] });
  fin = F.trashTx(fin, ['t1']);
  assert.deepEqual(fin.tx.map((t) => t.id), ['t2']);
  assert.equal(fin.trash.length, 1);
  assert.deepEqual(fin.bills[0].paid, {}, 'a conta volta a aparecer como não paga');
  fin = F.sanitizeFinance(fin);
  assert.equal(fin.trash[0].tx.desc, 'Luz', 'a lixeira passa pela limpeza do cofre');
  fin = F.restoreTx(fin, ['t1']);
  assert.deepEqual(fin.tx.map((t) => t.id).sort(), ['t1', 't2']);
  assert.equal(fin.trash.length, 0);
  fin = F.trashTx(fin, ['t1', 't2'], Date.now() - 31 * 864e5);
  assert.equal(F.pruneTxTrash(fin).trash.length, 0, 'passou de 30 dias: sai de vez');
  assert.equal(F.purgeTxTrash(F.trashTx(fin, []), null).trash.length, 0);
});

test('lembretes: "Para amanhã" mantém o horário; sem horário, amanhã às 9h', async () => {
  const { snoozeTomorrow } = await import('../../src/widgets/reminders.js');
  const now = new Date(2026, 10, 29, 15, 0).getTime();
  const at = new Date(2026, 10, 29, 18, 30).getTime();
  assert.equal(new Date(snoozeTomorrow({ remindAt: at }, now)).getDate(), 30);
  assert.equal(new Date(snoozeTomorrow({ remindAt: at }, now)).getHours(), 18);
  const d = new Date(snoozeTomorrow({}, now));
  assert.deepEqual([d.getDate(), d.getHours(), d.getMinutes()], [30, 9, 0]);
  const late = new Date(snoozeTomorrow({ remindAt: new Date(2026, 10, 20, 8, 0).getTime() }, now));
  assert.equal(late.getDate(), 30, 'atrasado: conta a partir de agora');
});

test('analisar: só os selecionados, com limites, citações e pergunta obrigatória', async () => {
  const many = Array.from({ length: 80 }, (_, i) => ({ title: `Nota ${i + 1}`, text: 'x'.repeat(3000), meta: 'nota' }));
  const c = A.analyzeContext(many);
  assert.ok(c.used < 80 && c.used >= 10, 'corta pelo limite de texto');
  assert.ok(c.text.length <= A.MAX_TOTAL + 400);
  assert.match(c.text, /^\[1\] Nota 1 \(nota\)\nx{2000}\n\n\[2\]/, 'cada item corta em 2000 caracteres');
  const p = A.analyzePrompt('themes', '', '[1] A', 'pt-BR');
  assert.match(p.system, /SOMENTE os itens/);
  assert.match(p.user, /Agrupe os itens por tema/);
  assert.equal(A.analyzePrompt('ask', 'Qual o prazo?', '[1] A').user, 'Qual o prazo?');
  await assert.rejects(A.analyzeSelected({}, [], {}), /Selecione/);
  await assert.rejects(A.analyzeSelected({}, [{ title: 'a' }], { mode: 'ask', question: ' ' }), /pergunta/);
});
