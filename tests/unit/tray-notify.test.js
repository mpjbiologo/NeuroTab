import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTrayNotify, trayNote, sendTrayNote, TRAY_NOTIFY_DEFAULT } from '../../src/lib/tray-notify.js';
import { mergeSettings } from '../../src/lib/store.js';

test('avisos na bandeja: desligados por padrão, tipos com padrão sensato', () => {
  assert.deepEqual(sanitizeTrayNotify(undefined), TRAY_NOTIFY_DEFAULT);
  assert.equal(TRAY_NOTIFY_DEFAULT.on, false);
  assert.equal(TRAY_NOTIFY_DEFAULT.prices, false);
  assert.deepEqual(sanitizeTrayNotify({ on: 'sim', weather: false, lixo: 1 }), { ...TRAY_NOTIFY_DEFAULT, weather: false });
  assert.deepEqual(mergeSettings({}).trayNotify, TRAY_NOTIFY_DEFAULT);
  assert.equal(mergeSettings({ trayNotify: { on: true } }).trayNotify.on, true);
});

test('trayNote respeita o que a pessoa escolheu e limpa o conteúdo', () => {
  assert.equal(trayNote({ on: false }, 'weather', { title: 'x' }), null);
  assert.equal(trayNote({ on: true, weather: false }, 'weather', { title: 'x' }), null);
  assert.equal(trayNote({ on: true }, 'prices', { title: 'x' }), null, 'cotações vêm desligadas');
  assert.equal(trayNote({ on: true }, 'qualquer', { title: 'x' }), null);
  assert.equal(trayNote({ on: true }, 'weather', { title: ' ', text: '' }), null);
  const n = trayNote({ on: true }, 'weather', { title: 'Chuva\n forte', text: 'a'.repeat(400), url: 'http://inseguro.com' });
  assert.equal(n.title, 'Chuva forte');
  assert.equal(n.text.length, 200);
  assert.equal(n.url, undefined, 'só https');
  assert.equal(trayNote({ on: true }, 'updates', { title: 'v', url: 'https://github.com/x' }).url, 'https://github.com/x');
});

test('sendTrayNote: sem permissão não chama a Ponte; com ela manda {type:notify}', async () => {
  const sent = [];
  const old = { contains: chrome.permissions.contains, send: chrome.runtime.sendNativeMessage };
  chrome.runtime.sendNativeMessage = async (host, msg) => { sent.push([host, msg]); return { type: 'notify', payload: { shown: true } }; };
  try {
    chrome.permissions.contains = async () => false;
    assert.deepEqual(await sendTrayNote({ on: true }, 'weather', { title: 'x' }), { shown: false, reason: 'permission' });
    assert.equal(sent.length, 0);
    chrome.permissions.contains = async () => true;
    assert.deepEqual(await sendTrayNote({ on: true }, 'weather', { title: 'Alerta', text: 'Chuva' }), { shown: true });
    assert.equal(sent[0][0], 'com.neurotab.ponte');
    assert.deepEqual(sent[0][1], { type: 'notify', payload: { kind: 'weather', title: 'Alerta', text: 'Chuva', url: undefined } });
    chrome.runtime.sendNativeMessage = async () => { throw new Error('Specified native messaging host not found.'); };
    assert.equal((await sendTrayNote({ on: true }, 'weather', { title: 'x' })).shown, false);
  } finally {
    chrome.permissions.contains = old.contains;
    chrome.runtime.sendNativeMessage = old.send;
  }
});
