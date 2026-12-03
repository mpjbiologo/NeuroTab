// NeuroTab — importar favoritos do navegador (0.9.4.2): da árvore do navegador (permissão "bookmarks",
// pedida só ao clicar) ou de um arquivo .html exportado (formato Netscape, usado por Chrome, Edge,
// Firefox e Safari). Tudo puro e testável; quem chama mostra a prévia e grava.

/** Endereço só de páginas (http/https); javascript:, place:, about: etc. ficam de fora. */
export const usable = (url) => /^https?:\/\//i.test(String(url || ''));

/** Chave para achar repetidos: sem www., sem "/" no fim e sem #âncora. */
export function urlKey(url) {
  try {
    const u = new URL(url);
    u.hash = '';
    return `${u.protocol}//${u.hostname.replace(/^www\./, '')}${u.port ? `:${u.port}` : ''}${u.pathname.replace(/\/+$/, '')}${u.search}`.toLowerCase();
  } catch { return String(url || '').toLowerCase(); }
}

/** Árvore do chrome.bookmarks.getTree() → [{ title, url, folder: ['Barra de favoritos', 'Trabalho'] }]. */
export function flattenTree(nodes, path = []) {
  const out = [];
  for (const n of nodes || []) {
    if (n.url) { if (usable(n.url)) out.push({ title: String(n.title || '').trim(), url: n.url, folder: path }); continue; }
    const name = String(n.title || '').trim();
    out.push(...flattenTree(n.children, name ? [...path, name] : path));
  }
  return out;
}

const decode = (s) => String(s || '')
  .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&#x27;/g, "'")
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;/g, '&');

/** Arquivo .html de favoritos (formato Netscape) → mesma lista de flattenTree. */
export function parseBookmarksHtml(html) {
  const out = [];
  const stack = [];
  let pending = null; // nome da pasta que abre no próximo <DL>
  const re = /<h3[^>]*>([\s\S]*?)<\/h3>|<dl[^>]*>|<\/dl>|<a\s([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(String(html || '')))) {
    const tag = m[0].slice(0, 3).toLowerCase();
    if (m[1] !== undefined) pending = decode(m[1].replace(/<[^>]+>/g, '')).trim();
    else if (tag === '<dl') { stack.push(pending); pending = null; }
    else if (tag === '</d') stack.pop();
    else if (m[2] !== undefined) {
      const href = /href\s*=\s*"([^"]*)"|href\s*=\s*'([^']*)'/i.exec(m[2]);
      const url = decode(href?.[1] ?? href?.[2] ?? '');
      if (usable(url)) out.push({ title: decode(m[3].replace(/<[^>]+>/g, '')).trim(), url, folder: stack.filter(Boolean) });
    }
  }
  return out;
}

/** Tira os repetidos (entre si e com os atalhos que já existem). Devolve { fresh, dupes }. */
export function dedupe(items, existingLinks = []) {
  const seen = new Set(existingLinks.map((l) => urlKey(l.url)));
  const fresh = [];
  let dupes = 0;
  for (const it of items) {
    const k = urlKey(it.url);
    if (seen.has(k)) { dupes++; continue; }
    seen.add(k);
    fresh.push(it);
  }
  return { fresh, dupes };
}

// Pastas-raiz que todo navegador tem: não viram nome de grupo.
const ROOTS = /^(barra de favoritos|favoritos|bookmarks bar|bookmarks toolbar|bookmarks menu|menu de favoritos|outros favoritos|other bookmarks|other favorites|mobile bookmarks|favoritos do celular|favoritos para dispositivos m[oó]veis|barra de marcadores|marcadores|toolbar|menu|unsorted bookmarks|marcadores n[aã]o organizados|barra de ferramentas de favoritos|marcadores m[oó]veis|favorites bar|barra de favoritos do edge|other favourites)$/i;

/** Pasta "de verdade" de um favorito (a mais funda que não é raiz do navegador), ou ''. */
export function folderName(item) {
  const f = (item.folder || []).filter((x) => x && !ROOTS.test(x.trim()));
  return f.length ? f[f.length - 1] : '';
}

/** Pastas encontradas, com quantos favoritos cada uma tem (para escolher o que importar). */
export function folders(items, fallback = 'Sem pasta') {
  const m = new Map();
  for (const it of items) { const f = folderName(it) || fallback; m.set(f, (m.get(f) || 0) + 1); }
  return [...m].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
}

/**
 * Plano "manter as pastas" ou "tudo num grupo": [{ name, linkIds }]. links: [{ id, folderName }].
 * Favoritos fora de pasta vão para `fallback`.
 */
export function folderBuckets(links, { single = false, fallback = 'Favoritos do navegador' } = {}) {
  const m = new Map();
  for (const l of links) {
    const name = single ? fallback : (l.folderName || fallback);
    if (!m.has(name)) m.set(name, []);
    m.get(name).push(l.id);
  }
  return [...m].map(([name, linkIds]) => ({ name, linkIds }));
}
