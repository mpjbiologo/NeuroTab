// Migrações: dados de uma instalação antiga (v0.3) e banco IndexedDB antigo (v2).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { launch, fixtureJSON, waitFor } from './helpers.js';

test('dados da v0.3 são migrados ao abrir a nova aba', async () => {
  const x = await launch();
  try {
    // Grava os dados antigos a partir de uma página neutra (a nova aba reage a mudanças no armazenamento).
    const g = await x.open('src/grant.html', { wait: 200 });
    // Grava antes e só depois apaga o resto: com clear() + set(), o service worker podia ver o nt_data vazio
    // no meio e gravar os padrões por cima dos dados antigos (o teste falhava às vezes).
    const legacy = fixtureJSON('legacy-v0.3-storage.json');
    await g.evaluate(async (v) => {
      await chrome.storage.local.set(v);
      const extra = Object.keys(await chrome.storage.local.get(null)).filter((k) => !(k in v));
      await chrome.storage.local.remove(extra);
    }, legacy);
    await g.close();
    const p = await x.open('src/newtab.html', { wait: 300 });
    // Espera a migração terminar (em vez de um tempo fixo, que falhava com a máquina carregada).
    await waitFor(p, async () => ((await chrome.storage.local.get('nt_meta')).nt_meta?.schema || 0) >= 2, null, { timeout: 10000, polling: 150 });
    await p.waitForFunction(() => document.body.textContent.includes('Ligar para o banco'), null, { timeout: 10000 });
    const meta = await x.storage(p, 'nt_meta');
    assert.ok(meta.schema >= 2);
    const brain = await x.storage(p, 'nt_brain');
    assert.ok(brain.every((i) => Array.isArray(i.tags)));
    assert.ok(brain.some((i) => i.text === 'Comprar café'));
    const s = (await x.storage(p, 'nt_data')).settings;
    assert.equal(s.places[0].name, 'Belo Horizonte');
    assert.ok(await x.storage(p, 'nt_migration_backup'), 'cópia de segurança guardada');
    assert.match(await p.textContent('body'), /Ligar para o banco/);
    assert.deepEqual(x.errors, []);
  } finally {
    await x.close();
  }
});

test('IndexedDB v2 → v4: fotos preservadas, biblioteca de imagens e reuniões criadas', async () => {
  const x = await launch();
  try {
    const p = await x.open('src/grant.html', { wait: 200 });
    const out = await p.evaluate(async () => {
      await new Promise((r) => { const d = indexedDB.deleteDatabase('neurotab'); d.onsuccess = d.onerror = d.onblocked = r; });
      await new Promise((res, rej) => {
        const r = indexedDB.open('neurotab', 2);
        r.onupgradeneeded = () => { r.result.createObjectStore('photos', { keyPath: 'id' }); r.result.createObjectStore('vectors', { keyPath: 'id' }); };
        r.onsuccess = () => { const tx = r.result.transaction('photos', 'readwrite'); tx.objectStore('photos').put({ id: 'p1', name: 'praia.jpg' }); tx.oncomplete = () => { r.result.close(); res(); }; };
        r.onerror = () => rej(r.error);
      });
      const { openDB } = await import('./lib/idb.js');
      const db = await openDB();
      const photo = await new Promise((r) => { const q = db.transaction('photos').objectStore('photos').get('p1'); q.onsuccess = () => r(q.result); });
      return { version: db.version, stores: [...db.objectStoreNames].sort(), photo: photo?.name };
    });
    assert.equal(out.version, 4);
    assert.deepEqual(out.stores, ['captures', 'meeting_audio', 'meetings', 'photos', 'vectors']);
    assert.equal(out.photo, 'praia.jpg');
  } finally {
    await x.close();
  }
});
