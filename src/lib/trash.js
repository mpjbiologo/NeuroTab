// NeuroTab — lixeira genérica de 30 dias (0.9.3.4, #86) para listas guardadas no chrome.storage.
// O Meu cérebro tem a sua (brain.js, desde a 0.6); a área de transferência, a agenda, os atalhos e a caixa
// "Do celular" usam esta. As imagens da biblioteca ficam no IndexedDB (image-index.js, com deletedAt) e os
// lançamentos das Finanças dentro do cofre (finance/model.js).
export const TRASH_DAYS = 30;
const DAY = 864e5;

/**
 * Lixeira guardada em `key` (lista de { item, deletedAt, ...extra }).
 * `area` devolve a área do chrome.storage (padrão: local).
 */
export function trashStore(key, { area = () => chrome.storage.local, days = TRASH_DAYS, max = 2000 } = {}) {
  const read = async () => { const r = (await area().get(key))[key]; return Array.isArray(r) ? r : []; };
  const write = (list) => area().set({ [key]: list.slice(0, max) });
  return {
    key,
    list: read,
    /** Guarda itens apagados. `extra(item)` acrescenta dados para restaurar (ex.: grupo do atalho). */
    async put(items, extra = () => ({})) {
      if (!items.length) return 0;
      const now = Date.now();
      const ids = new Set(items.map((i) => i.id));
      await write([...items.map((item) => ({ ...extra(item), item, deletedAt: now })), ...(await read()).filter((e) => !ids.has(e.item?.id))]);
      return items.length;
    },
    /** Tira da lixeira e devolve as entradas ({ item, ...extra }) para o módulo pôr de volta. */
    async take(ids) {
      const set = new Set(ids);
      const all = await read();
      const out = all.filter((e) => set.has(e.item?.id));
      if (out.length) await write(all.filter((e) => !set.has(e.item?.id)));
      return out;
    },
    /** Apaga de vez (todos com ids = null). */
    async purge(ids = null) {
      if (!ids) { await write([]); return; }
      const set = new Set(ids);
      await write((await read()).filter((e) => !set.has(e.item?.id)));
    },
    /** Apaga o que passou do prazo. */
    async prune(now = Date.now()) {
      const all = await read();
      const keep = all.filter((e) => now - (e.deletedAt || 0) < days * DAY);
      if (keep.length !== all.length) await write(keep);
      return all.length - keep.length;
    },
  };
}

/** Dias que ainda faltam para sair da lixeira. */
export const daysLeft = (deletedAt, now = Date.now(), days = TRASH_DAYS) => Math.max(0, Math.ceil((deletedAt + days * DAY - now) / DAY));
