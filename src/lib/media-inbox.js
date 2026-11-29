// NeuroTab — caixa "📥 Do celular" da Biblioteca de mídias (0.9.3.2) e a lixeira dela (0.9.3.4).
// Tirar da lista não apaga o arquivo do computador (ele continua em Downloads/NeuroTab/Do celular).
import { INBOX_KEY, INBOX_MAX } from './media-share.js';
import { trashStore } from './trash.js';

export const INBOX_TRASH_KEY = 'nt_media_inbox_trash';
const area = () => chrome.storage.local;
const bin = () => trashStore(INBOX_TRASH_KEY, { max: 500 });

export async function inbox() { return (await area().get(INBOX_KEY))[INBOX_KEY] || []; }
export async function saveInbox(list) { await area().set({ [INBOX_KEY]: list.slice(0, INBOX_MAX) }); }
export async function patchInbox(id, patch) {
  const list = await inbox();
  const i = list.findIndex((x) => x.id === id);
  if (i >= 0) { list[i] = { ...list[i], ...patch }; await saveInbox(list); }
  return list[i];
}
/** Vai para a lixeira (30 dias). */
export async function trashInbox(ids) {
  const set = new Set(ids);
  const list = await inbox();
  const moved = list.filter((x) => set.has(x.id));
  if (!moved.length) return [];
  await bin().put(moved);
  await saveInbox(list.filter((x) => !set.has(x.id)));
  return moved;
}
export const removeInbox = (id) => trashInbox([id]);
export async function restoreInbox(ids) {
  const back = (await bin().take(ids)).map((e) => e.item);
  if (back.length) {
    const list = await inbox();
    const have = new Set(list.map((x) => x.id));
    await saveInbox([...back.filter((x) => !have.has(x.id)), ...list].sort((a, b) => (b.at || 0) - (a.at || 0)));
  }
  return back;
}
export const inboxTrash = () => bin().list();
export const purgeInboxTrash = (ids = null) => bin().purge(ids);
export const pruneInboxTrash = (now) => bin().prune(now);
