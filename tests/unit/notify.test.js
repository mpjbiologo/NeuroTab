import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { notifOptions, clickHint } from '../../src/lib/notify.js';

const base = { type: 'basic', iconUrl: 'x.png', title: 'Lembrete', message: 'Comprar pão', priority: 2 };

test('Chrome/Edge: opções intactas', () => {
  const o = { ...base, buttons: [{ title: 'A' }], requireInteraction: true, silent: true };
  assert.deepEqual(notifOptions('rem-1', o, false), o);
});

test('Firefox: tira botões, "ficar na tela" e "sem som"; diz o que o clique faz', () => {
  const o = notifOptions('rem-1', { ...base, buttons: [{ title: 'A' }], requireInteraction: true, silent: false }, true);
  assert.equal('buttons' in o, false);
  assert.equal('requireInteraction' in o, false);
  assert.equal('silent' in o, false);
  assert.equal(o.message, 'Comprar pão\n' + clickHint('rem-1'));
  assert.equal(o.priority, 2);
  // sem botões: a mensagem fica igual
  assert.equal(notifOptions('civil:x', { ...base, requireInteraction: false }, true).message, 'Comprar pão');
  assert.match(clickHint('timer'), /parar/);
  assert.match(clickHint('clock-a1'), /parar/);
  assert.match(clickHint('update'), /novidades/);
});

test('nenhuma notificação passa por fora do adaptador', () => {
  const files = readdirSync('src', { recursive: true }).filter((f) => f.endsWith('.js') && !f.startsWith('vendor') && f !== join('lib', 'notify.js')).map((f) => join('src', f));
  assert.ok(files.length > 100);
  for (const f of files) {
    assert.doesNotMatch(readFileSync(f, 'utf8'), /chrome\.notifications\.create\(/, f);
  }
});
