// 0.9.4.2: importar favoritos (árvore do navegador e arquivo .html), sem repetidos, por pasta.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flattenTree, parseBookmarksHtml, dedupe, urlKey, folderName, folders, folderBuckets } from '../../src/lib/bookmarks-import.js';

const tree = [{ id: '0', children: [
  { id: '1', title: 'Barra de favoritos', children: [
    { id: '3', title: 'Gmail', url: 'https://mail.google.com/' },
    { id: '4', title: 'Trabalho', children: [{ id: '5', title: 'Drive', url: 'https://drive.google.com' }, { id: '6', title: 'Script', url: 'javascript:alert(1)' }] },
  ] },
  { id: '2', title: 'Outros favoritos', children: [{ id: '7', title: 'Receitas', children: [{ id: '8', title: 'Panelinha', url: 'https://www.panelinha.com.br/#topo' }] }] },
] }];

const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
  <DT><H3 ADD_DATE="1" PERSONAL_TOOLBAR_FOLDER="true">Barra de favoritos</H3>
  <DL><p>
    <DT><A HREF="https://mail.google.com/" ADD_DATE="1">Gmail</A>
    <DT><H3>Estudos &amp; Pesquisa</H3>
    <DL><p>
      <DT><A HREF="https://scholar.google.com/?hl=pt&amp;as_sdt=0">Google Acadêmico</A>
      <DT><A HREF="place:sort=8">Recentes</A>
    </DL><p>
    <DT><A HREF='https://github.com'>GitHub &#128512;</A>
  </DL><p>
</DL><p>`;

test('árvore do navegador: só páginas, com o caminho das pastas', () => {
  const f = flattenTree(tree);
  assert.deepEqual(f.map((x) => x.title), ['Gmail', 'Drive', 'Panelinha']);
  assert.deepEqual(f[1].folder, ['Barra de favoritos', 'Trabalho']);
  assert.equal(folderName(f[0]), '', 'raiz do navegador não é pasta');
  assert.equal(folderName(f[1]), 'Trabalho');
  assert.equal(folderName(f[2]), 'Receitas');
});

test('arquivo .html exportado (Chrome, Edge, Firefox, Safari)', () => {
  const f = parseBookmarksHtml(html);
  assert.deepEqual(f.map((x) => x.title), ['Gmail', 'Google Acadêmico', 'GitHub 😀']);
  assert.equal(f[1].url, 'https://scholar.google.com/?hl=pt&as_sdt=0');
  assert.equal(folderName(f[1]), 'Estudos & Pesquisa');
  assert.equal(folderName(f[2]), '', 'depois de fechar a pasta, volta para a raiz');
  assert.deepEqual(parseBookmarksHtml(''), []);
});

test('repetidos ficam de fora, e os grupos por pasta', () => {
  assert.equal(urlKey('https://www.Panelinha.com.br/#topo'), urlKey('https://panelinha.com.br'));
  const items = [...flattenTree(tree), { title: 'Gmail 2', url: 'https://mail.google.com', folder: [] }];
  const { fresh, dupes } = dedupe(items, [{ url: 'https://drive.google.com/' }]);
  assert.deepEqual(fresh.map((x) => x.title), ['Gmail', 'Panelinha']);
  assert.equal(dupes, 2);
  assert.deepEqual(folders(flattenTree(tree), 'Sem pasta').map((x) => x.name).sort(), ['Receitas', 'Sem pasta', 'Trabalho']);
  const links = [{ id: 'a', folderName: 'Trabalho' }, { id: 'b', folderName: '' }, { id: 'c', folderName: 'Trabalho' }];
  assert.deepEqual(folderBuckets(links), [{ name: 'Trabalho', linkIds: ['a', 'c'] }, { name: 'Favoritos do navegador', linkIds: ['b'] }]);
  assert.deepEqual(folderBuckets(links, { single: true }), [{ name: 'Favoritos do navegador', linkIds: ['a', 'b', 'c'] }]);
});
