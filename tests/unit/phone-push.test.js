import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pushPayload, keepOut, phoneAlerts, alertsSig, sanitizePhoneApp } from '../../src/lib/phone-push.js';
import { menuPlan, actionsFor } from '../../src/lib/menu-actions.js';

const NOW = Date.parse('2026-12-04T15:00:00Z');
const me = { id: 'pc-1', name: 'Notebook' };

test('o que vai ao celular', () => {
  const page = pushPayload({ title: 'Receita de bolo', url: 'https://ex.com/bolo' }, me, NOW, 'x1');
  assert.deepEqual([page.id, page.text, page.url, page.push, page.kind, page.from.name], ['x1', 'Receita de bolo\nhttps://ex.com/bolo', 'https://ex.com/bolo', true, 'text', 'Notebook']);
  assert.equal(pushPayload({ title: 'https://ex.com', url: 'https://ex.com' }, me, NOW).text, 'https://ex.com', 'título igual ao link não repete');
  const sel = pushPayload({ text: 'Rua das Flores, 10\nApto 3' }, me, NOW);
  assert.equal(sel.title, 'Rua das Flores, 10');
  assert.equal(sel.url, '');
  assert.equal(pushPayload({ url: 'javascript:alert(1)' }, me, NOW), null);
  assert.equal(pushPayload({ text: '   ' }, me, NOW), null);
});

test('caixa de saída: 3 dias e no máximo 30', () => {
  const list = [...Array(40)].map((_, i) => ({ id: 'p' + i, at: NOW - i * 3600e3 }));
  assert.equal(keepOut(list, NOW).length, 30);
  assert.deepEqual(keepOut([{ id: 'a', at: NOW - 4 * 864e5 }, { id: 'b', at: NOW }], NOW).map((x) => x.id), ['b']);
});

test('lembretes e compromissos para o celular agendar', () => {
  const items = [
    { id: 'r1', title: 'Pagar a luz', text: 'boleto no app', remindAt: NOW + 3600e3 },
    { id: 'r2', title: 'Feito', remindAt: NOW + 3600e3, done: true },
    { id: 'r3', title: 'Passou', remindAt: NOW - 3600e3 },
    { id: 'r4', title: 'Longe', remindAt: NOW + 30 * 864e5 },
  ];
  const occurrences = [
    { start: NOW + 2 * 3600e3, key: 'k1', calendar: { id: 'local' }, ev: { id: 'e1', title: 'Dentista', location: 'Centro', alarm: 15 } },
    { start: NOW + 2 * 3600e3, key: 'k2', calendar: { id: 'local' }, ev: { id: 'e2', title: 'Sem aviso', alarm: null } },
  ];
  const list = phoneAlerts({ items, occurrences, now: NOW });
  assert.deepEqual(list.map((a) => a.id), [`rem-r1-${NOW + 3600e3}`, 'cal-local|e1|k1']);
  assert.equal(list[0].title, '⏰ Pagar a luz');
  assert.equal(list[0].text, 'boleto no app');
  assert.equal(list[1].at, NOW + 2 * 3600e3 - 15 * 60e3);
  assert.match(list[1].text, /Centro$/);
  assert.equal(list[1].kind, 'event');
  assert.notEqual(alertsSig(list), alertsSig(list.slice(1)));
});

test('opções e menu', () => {
  assert.deepEqual(sanitizePhoneApp(undefined), { alerts: true, autoCopy: false, desk: true });
  assert.deepEqual(sanitizePhoneApp({ alerts: false, autoCopy: true, desk: false }), { alerts: false, autoCopy: true, desk: false });
  assert.ok(actionsFor({}, 'link').some((a) => a.id === 'phone-link'));
  assert.ok(menuPlan({}).some((m) => m.id === 'nt-phone-page' && m.parentId === 'nt-more'));
});
