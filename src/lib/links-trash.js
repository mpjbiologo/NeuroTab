// NeuroTab — lixeira dos atalhos (0.9.3.4, #86). Guarda o atalho e o grupo dele por 30 dias;
// ao restaurar, volta para o mesmo grupo (ou para o primeiro, se o grupo não existe mais).
import { trashStore } from './trash.js';

export const LINKS_TRASH_KEY = 'nt_links_trash';
const bin = () => trashStore(LINKS_TRASH_KEY, { max: 1000 });

/** Tira os atalhos de `data` (muda o objeto) e guarda na lixeira. Quem chama salva `data`. */
export async function trashLinks(data, ids) {
  const set = new Set(ids);
  const moved = data.links.filter((l) => set.has(l.id));
  if (!moved.length) return [];
  const groupName = (gid) => data.groups.find((g) => g.id === gid)?.name || '';
  await bin().put(moved, (l) => ({ groupName: groupName(l.groupId) }));
  data.links = data.links.filter((l) => !set.has(l.id));
  return moved;
}
/** Põe de volta em `data` (muda o objeto). Quem chama salva `data`. */
export async function restoreLinks(data, ids) {
  const back = await bin().take(ids);
  const have = new Set(data.links.map((l) => l.id));
  const out = [];
  for (const e of back) {
    if (have.has(e.item.id)) continue;
    const gid = data.groups.some((g) => g.id === e.item.groupId) ? e.item.groupId : data.groups[0]?.id;
    out.push({ ...e.item, groupId: gid });
  }
  data.links.push(...out);
  return out;
}
export const linksTrash = () => bin().list();
export const purgeLinksTrash = (ids = null) => bin().purge(ids);
export const pruneLinksTrash = (now) => bin().prune(now);
