// NeuroTab — mídias no celular (0.9.3.2, #80; só rede local desde a 0.9.3.3): a parte que age.
// Regras e formato ficam em media-share.js. Os bytes de um arquivo no disco vêm pela NeuroTab Ponte
// (op "read", só dentro de Downloads); as imagens da biblioteca vêm do IndexedDB.
import { loadItems } from './brain.js';
import { listCaptures, getCapture } from './image-index.js';
import { saveCapture, MAX_IMAGE_BYTES } from './captures.js';
import { clipConfig } from './clipboard.js';
import { shareConfig } from './clipboard-share.js';
import { me } from './clipboard-sync.js';
import { ponteDl } from './media-dl-run.js';
import {
  filesOf, entryKey, lanMediaEntries, mediaPayload, cleanMediaPayload, inboxEntries, INBOX_KEY, INBOX_MAX, SHARED_KEY, RECEIVED_DIR, baseName,
} from './media-share.js';

const area = () => chrome.storage.local;
const b64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/** Lê um arquivo do disco pela Ponte (em pedaços, porque a Ponte só devolve 1 MB por mensagem). */
export async function readDiskFile(path, max = 0) {
  const parts = [];
  const done = await ponteDl('read', { path, max }, (ev) => { if (ev.stage === 'chunk' && ev.data) parts.push([+ev.offset || 0, unb64(ev.data)]); });
  const out = new Uint8Array(+done.size || parts.reduce((n, [, b]) => n + b.length, 0));
  for (const [off, b] of parts) out.set(b, off);
  return out;
}

// ---------- O que está guardado ----------
export async function mediaEntries() {
  const [items, caps] = await Promise.all([loadItems(), listCaptures().catch(() => [])]);
  return { items, caps };
}
async function findEntry(kind, id) {
  if (kind === 'image') { const c = await getCapture(id); return c?.blob ? { kind, id, at: c.capturedAt || 0, capture: c } : null; }
  const it = (await loadItems()).find((x) => x.id === id && x.type === 'media');
  return it ? { kind: 'post', id, at: it.createdAt || 0, item: it } : null;
}
/** Arquivos de uma entrada: { name, mime, size, path? , blob? }. */
function entryFiles(e) {
  if (e.kind === 'image') {
    const c = e.capture;
    const ext = (c.blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    const name = /\.[a-z0-9]{2,5}$/i.test(c.fileName || '') ? c.fileName : `${c.fileName || 'imagem'}.${ext}`;
    return [{ name, mime: c.blob.type, size: c.blob.size, blob: c.blob }];
  }
  return filesOf(e.item);
}

export async function sharedMap() { return (await area().get(SHARED_KEY))[SHARED_KEY] || {}; }
async function markShared(key, patch) {
  const all = await sharedMap();
  all[key] = { ...(all[key] || {}), ...patch, at: Date.now() };
  const keep = Object.entries(all).sort((a, b) => b[1].at - a[1].at).slice(0, 300);
  await area().set({ [SHARED_KEY]: Object.fromEntries(keep) });
}

// ---------- 🏠 Rede local: o celular vê as 20 mais recentes ----------
/**
 * Mensagens para a Ponte: primeiro os arquivos ({type:'file'}), depois o envelope ({type:'item'}).
 * `sent` evita mandar de novo o que a Ponte já tem nesta conexão.
 */
export async function lanMediaMessages(share, sent = new Set()) {
  const { items, caps } = await mediaEntries();
  const requested = await sharedMap();
  const who = await me(share);
  const out = [];
  for (const e of lanMediaEntries(items, caps, { requested })) {
    const files = entryFiles(e).map((f, i) => ({ ...f, id: `${e.kind}-${e.id}-${i}`.replace(/[^\w-]/g, '_').slice(0, 100) }));
    const p = mediaPayload(e, who, files);
    const sig = `${p.id}:${files.map((f) => f.path || f.size).join('|')}`; // muda quando o vídeo termina de baixar
    if (sent.has(sig)) continue;
    const msgs = [];
    for (const f of files) {
      if (f.blob) { if (f.blob.size <= MAX_IMAGE_BYTES) msgs.push({ type: 'file', payload: { id: f.id, name: f.name, mime: f.mime, data: b64(new Uint8Array(await f.blob.arrayBuffer())) } }); }
      else msgs.push({ type: 'file', payload: { id: f.id, name: f.name, mime: f.mime, path: f.path } });
    }
    msgs.push({ type: 'item', payload: p });
    out.push({ sig, msgs });
  }
  return out;
}

// ---------- 📤 Mandar para o celular ----------
/**
 * O celular já vê as 20 mais recentes; 📤 põe também uma entrada antiga na página (e no topo dela).
 * Só funciona com a página do celular ligada (Configurações → Celular).
 */
export async function shareMedia(kind, id, { lan = null } = {}) {
  const share = shareConfig(await clipConfig());
  if (!share.enabled || !share.lan.on) throw new Error('Ligue a página do celular em Configurações → Celular.');
  if (share.direction === 'receive') throw new Error('Este computador está só recebendo. Mude em Configurações → Celular.');
  if (share.lan.media === false) throw new Error('As mídias estão desligadas para o celular. Ligue em Configurações → Celular.');
  const e = await findEntry(kind, id);
  if (!e) throw new Error('Esta mídia não existe mais.');
  await markShared(entryKey(e), { via: ['lan'] });
  if (lan) await lan().catch(() => {});
  return { via: ['lan'], ponte: !!lan };
}

// ---------- 📥 Do celular ----------
export async function inbox() { return (await area().get(INBOX_KEY))[INBOX_KEY] || []; }
async function saveInbox(list) { await area().set({ [INBOX_KEY]: list.slice(0, INBOX_MAX) }); }
export async function patchInbox(id, patch) {
  const list = await inbox();
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) { list[i] = { ...list[i], ...patch }; await saveInbox(list); }
  return list[i];
}
export async function removeInbox(id) { await saveInbox((await inbox()).filter((x) => x.id !== id)); }

/** Bytes de um arquivo que chegou do celular (a Ponte já gravou no disco). */
export async function inboxBytes(entry, max = 500 * 1024 * 1024) {
  if (!entry.path) throw new Error('Este arquivo não está mais no computador.');
  return readDiskFile(entry.path, max);
}

/** Uma mídia chegou de outro aparelho: entra na caixa "Do celular"; imagens também na biblioteca. */
export async function receiveMedia(raw, via, { path = '' } = {}) {
  const p = cleanMediaPayload(raw);
  if (!p) return null;
  const list = await inbox();
  const fresh = inboxEntries(p, via, { path }).filter((x) => !list.some((y) => y.id === x.id));
  if (!fresh.length) return null;
  await saveInbox([...fresh, ...list]);
  for (const x of fresh) {
    if (!/^image\//.test(x.mime) || (x.size && x.size > MAX_IMAGE_BYTES)) continue;
    try {
      const bytes = await inboxBytes(x, MAX_IMAGE_BYTES);
      const rec = await saveCapture({ blob: new Blob([bytes], { type: x.mime }), fileName: x.name.replace(/\.[a-z0-9]{2,5}$/i, ''), pageTitle: `${x.from} · ${RECEIVED_DIR}`, source: 'phone' });
      await patchInbox(x.id, { captureId: rec?.id || '', imported: Date.now() });
    } catch (e) { await patchInbox(x.id, { error: e.message }); }
  }
  try { chrome.runtime.sendMessage({ type: 'media:inbox' }).catch(() => {}); } catch { /* sem páginas abertas */ }
  return { media: fresh.length };
}

export { baseName };
