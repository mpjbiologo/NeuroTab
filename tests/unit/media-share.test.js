// Mídias no celular (0.9.3.2, #80; só rede local desde a 0.9.3.3): regras, formato e a caixa "Do celular".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import './setup.js';
import { memory, resetStorage } from './setup.js';

const M = await import('../../src/lib/media-share.js');

const post = (id, at, media = {}) => ({ id, type: 'media', createdAt: at, url: 'https://x.com/a/status/1', title: 'Post ' + id, summary: 'Resumo ' + id, media: { platform: 'x', ...media } });
const cap = (id, at, size = 10) => ({ id, capturedAt: at, fileName: 'foto ' + id, pageUrl: 'https://site.test/p', blob: new Blob([new Uint8Array(size)], { type: 'image/png' }) });

test('rede local: as 20 mais recentes, mais as mandadas com 📤 (mesmo antigas), do mais antigo ao mais novo', () => {
  const items = Array.from({ length: 25 }, (_, i) => post('p' + i, 1000 + i));
  items.push({ ...post('apagado', 9999), deletedAt: 1 }, { id: 'nota', type: 'note', createdAt: 9999 });
  const caps = [cap('c1', 2000), cap('c2', 500)];
  const list = M.lanMediaEntries(items, caps, { requested: { 'post:p0': { at: 1 } } });
  assert.equal(list.length, 21);
  assert.equal(list.at(-1).id, 'c1', 'imagem nova no fim (mais nova)');
  assert.ok(list.some((e) => e.id === 'p0'), 'pedida com 📤 entra mesmo antiga');
  assert.ok(!list.some((e) => e.id === 'apagado' || e.id === 'nota' || e.id === 'c2'));
  assert.ok(list.every((e, i) => i === 0 || list[i - 1].at <= e.at || e.id === 'p0'));
});

test('arquivos do item: vídeo, áudio e fotos baixados, com tipo pelo nome', () => {
  const it = post('v', 1, { download: { file: '/home/u/Downloads/NeuroTab/Videos/a b.mp4', size: 5 }, audio: { file: 'C:\\Users\\u\\Downloads\\NeuroTab\\Audios\\a.m4a' }, photos: { files: ['/d/1.jpg', '/d/2.webp'] } });
  const fs = M.filesOf(it);
  assert.deepEqual(fs.map((f) => [f.name, f.mime]), [['a b.mp4', 'video/mp4'], ['a.m4a', 'audio/mp4'], ['1.jpg', 'image/jpeg'], ['2.webp', 'image/webp']]);
  assert.equal(fs[0].size, 5);
  assert.deepEqual(M.filesOf({ media: {} }), []);
});

test('envelope: título e link no texto (página antiga do celular mostra), arquivos só com o básico', () => {
  const p = M.mediaPayload({ kind: 'post', id: 'v', at: 5, item: post('v', 5) }, { id: 'pc', name: 'Notebook' }, [{ id: '0', name: 'a.mp4', mime: 'video/mp4', size: 3, path: '/d/a.mp4', drive: 'x' }]);
  assert.equal(p.kind, 'media');
  assert.match(p.text, /^📎 Post v\nhttps:\/\/x\.com/);
  assert.equal(p.media.summary, 'Resumo v');
  assert.deepEqual(p.files, [{ id: '0', name: 'a.mp4', mime: 'video/mp4', size: 3 }], 'o caminho no disco nunca vai para o celular');
});

test('envelope recebido é validado (nunca confia no formato)', () => {
  assert.equal(M.cleanMediaPayload({ kind: 'text' }), null);
  const p = M.cleanMediaPayload({ kind: 'media', id: 'x', from: { id: 'cel', name: 'Pixel' }, media: { title: 'T', url: 'javascript:alert(1)' }, files: [
    { id: '0', name: 'a.jpg', mime: 'image/jpeg', size: 3, drive: '1AbCdEfGhIjK' }, { name: 'sem id' }] });
  assert.equal(p.media.url, '', 'só http(s)');
  assert.equal(p.files.length, 1);
  assert.deepEqual(Object.keys(p.files[0]).sort(), ['id', 'mime', 'name', 'size']);
});

test('caixa "Do celular": entrada por arquivo, sem repetir', () => {
  resetStorage({});
  const p = M.cleanMediaPayload({ kind: 'media', id: 'up1', at: 9, from: { id: 'cel', name: 'Pixel' }, media: { title: 'foto.jpg' }, files: [{ id: '0', name: 'foto.jpg', mime: 'image/jpeg', size: 4 }] });
  const [e] = M.inboxEntries(p, 'Rede local', { path: '/home/u/Downloads/NeuroTab/Do celular/foto.jpg' });
  assert.equal(e.id, 'up1:0');
  assert.equal(e.from, 'Pixel');
  assert.ok(e.savedAt, 'pela rede local já chega salvo na pasta');
  assert.ok(memory);
});
