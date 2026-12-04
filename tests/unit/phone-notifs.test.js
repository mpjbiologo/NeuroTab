import { test } from 'node:test';
import assert from 'node:assert/strict';
import { applyPhone, phoneCmd, phoneOnline, emptyPhone, MAX_NOTIFS } from '../../src/lib/phone-notifs.js';

const from = { id: 'android-1', name: 'Moto G' };
const NOW = 1_000_000;

test('notificações: entra, atualiza sem repetir aviso, sai', () => {
  let { state, effect } = applyPhone(emptyPhone(), { kind: 'notif', from, key: 'k1', app: 'WhatsApp', title: 'Ana', text: 'oi', canReply: true, icon: 'data:image/png;base64,AAAA' }, NOW);
  assert.equal(state.list.length, 1);
  assert.equal(effect.type, 'notif');
  assert.equal(state.list[0].icon, 'data:image/png;base64,AAAA');
  assert.equal(state.device.name, 'Moto G');
  ({ state, effect } = applyPhone(state, { kind: 'notif', from, key: 'k1', app: 'WhatsApp', title: 'Ana', text: 'oi' }, NOW + 1));
  assert.equal(effect, null, 'a mesma notificação atualizada não avisa de novo');
  ({ state, effect } = applyPhone(state, { kind: 'notif', from, key: 'k1', app: 'WhatsApp', title: 'Ana', text: 'oi\ntudo bem?' }, NOW + 2));
  assert.equal(effect.type, 'notif');
  assert.equal(state.list.length, 1);
  ({ state } = applyPhone(state, { kind: 'notif', from, key: 'k2', app: 'Gmail', title: 'Banco', text: 'Fatura', icon: 'javascript:alert(1)' }, NOW + 3));
  assert.deepEqual(state.list.map((n) => n.key), ['k2', 'k1']);
  assert.equal(state.list[0].icon, '', 'só imagem de verdade');
  ({ state, effect } = applyPhone(state, { kind: 'removed', from, key: 'k1' }, NOW + 4));
  assert.deepEqual(state.list.map((n) => n.key), ['k2']);
  assert.equal(effect.type, 'removed');
  // vazia não entra
  assert.equal(applyPhone(state, { kind: 'notif', key: 'k9', title: '', text: '' }).state.list.length, 1);
  // limite
  let s = emptyPhone();
  for (let i = 0; i < MAX_NOTIFS + 10; i++) s = applyPhone(s, { kind: 'notif', key: 'n' + i, title: 't', text: 'x' + i }).state;
  assert.equal(s.list.length, MAX_NOTIFS);
});

test('estado completo e celular ligado', () => {
  const { state } = applyPhone({ ...emptyPhone(), list: [{ key: 'velha', title: 'x', text: 'y', at: 1 }] },
    { kind: 'state', from, notifs: [{ key: 'a', title: 'A', text: '1', at: 5 }, { key: 'b', title: 'B', text: '2', at: 9 }], call: null }, NOW);
  assert.deepEqual(state.list.map((n) => n.key), ['b', 'a']);
  assert.equal(phoneOnline(state, NOW + 60e3), true);
  assert.equal(phoneOnline(state, NOW + 20 * 60e3), false);
  assert.equal(phoneOnline(emptyPhone()), false);
});

test('ligações: tocar, atender, terminar', () => {
  let { state, effect } = applyPhone(emptyPhone(), { kind: 'call', from, state: 'ringing', name: 'Mãe', key: 'c1' }, NOW);
  assert.equal(effect.type, 'ring');
  assert.equal(state.call.name, 'Mãe');
  ({ state, effect } = applyPhone(state, { kind: 'call', from, state: 'ringing', name: 'Mãe', key: 'c1' }, NOW + 1));
  assert.equal(effect, null, 'tocando de novo não repete o aviso');
  ({ state, effect } = applyPhone(state, { kind: 'call', from, state: 'active', name: 'Mãe' }, NOW + 2));
  assert.equal(effect.type, 'unring');
  assert.equal(state.call.state, 'active');
  ({ state, effect } = applyPhone(state, { kind: 'call', from, state: 'ended' }, NOW + 3));
  assert.equal(state.call, null);
  assert.equal(effect.type, 'unring');
  assert.equal(applyPhone(emptyPhone(), { kind: 'call', state: 'ringing' }).state.call.name, 'Número desconhecido');
});

test('resultado dos comandos e comandos válidos', () => {
  const r = applyPhone(emptyPhone(), { kind: 'result', cmd: 'c1', action: 'reply', ok: false, error: 'O app não aceita resposta' }, NOW);
  assert.equal(r.effect.error, 'O app não aceita resposta');
  assert.equal(applyPhone(emptyPhone(), { kind: 'result', cmd: 'c1', ok: true }).effect, null);
  const c = phoneCmd('reply', { key: 'k1', text: 'já vou', to: 'android-1' });
  assert.deepEqual([c.action, c.key, c.text, c.to], ['reply', 'k1', 'já vou', 'android-1']);
  assert.match(c.id, /^cmd-/);
  assert.equal(phoneCmd('reply', { key: 'k1', text: ' ' }), null);
  assert.equal(phoneCmd('dismiss', {}), null);
  assert.equal(phoneCmd('rm -rf', {}), null);
  assert.equal(phoneCmd('answer').action, 'answer');
});
