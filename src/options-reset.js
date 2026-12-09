// NeuroTab — Configurações → Sistema → Restaurar ao original (0.9.4.2).
// "Restaurar as configurações": só as opções voltam ao padrão (atalhos, notas, Finanças e mídia ficam),
// com desfazer. "Apagar tudo": baixa um backup e limpa o armazenamento deste navegador (não a sincronização).
import { t } from './lib/i18n.js';
import { mergeSettings } from './lib/store.js';

const UNDO = 'nt_reset_undo';

/** Configurações padrão, mantendo o idioma e (se pedido) as chaves de API. Puro. */
export function resetSettings(old, { keepKeys = true } = {}) {
  const fresh = mergeSettings({});
  fresh.lang = old?.lang || fresh.lang;
  if (keepKeys && old) {
    fresh.ai = { ...fresh.ai, keys: { ...(old.ai?.keys || {}) } };
    if (old.brapiToken) fresh.brapiToken = old.brapiToken;
  }
  return fresh;
}

export function setupReset({ data, save, toast }) {
  const undoBtn = document.getElementById('resetUndo');
  const paintUndo = async () => { if (undoBtn) undoBtn.hidden = !(await chrome.storage.local.get(UNDO))[UNDO]; };
  document.getElementById('resetSettings')?.addEventListener('click', async () => {
    if (!confirm(t('Voltar todas as configurações ao padrão? Atalhos, notas, Finanças e mídia ficam como estão.'))) return;
    const d = data();
    await chrome.storage.local.set({ [UNDO]: { at: Date.now(), settings: d.settings } });
    d.settings = resetSettings(d.settings, { keepKeys: document.getElementById('resetKeepKeys')?.checked !== false });
    await save(d);
    toast(t('Configurações restauradas. Dá para desfazer nesta página.'));
    setTimeout(() => location.reload(), 900);
  });
  undoBtn?.addEventListener('click', async () => {
    const u = (await chrome.storage.local.get(UNDO))[UNDO];
    if (!u) return;
    const d = data();
    d.settings = mergeSettings(u.settings);
    await save(d);
    await chrome.storage.local.remove(UNDO);
    toast(t('Configurações de antes de volta.'));
    setTimeout(() => location.reload(), 900);
  });
  document.getElementById('resetAll')?.addEventListener('click', async () => {
    const word = t('APAGAR');
    const typed = prompt(`${t('Isso apaga deste navegador todos os atalhos, notas, Finanças, mídia, chaves e configurações. Antes, a NeuroTab baixa um backup.')}\n\n${t('Para confirmar, digite')} ${word}:`);
    if ((typed || '').trim().toUpperCase() !== word.toUpperCase()) { if (typed !== null) toast(t('Nada foi apagado.')); return; }
    // backup antes (sem as chaves)
    const incl = document.getElementById('inclKeys');
    if (incl) incl.checked = false;
    document.getElementById('exportBtn')?.click();
    await new Promise((r) => setTimeout(r, 1500));
    await chrome.storage.local.clear();
    await chrome.storage.session?.clear?.().catch(() => {});
    try { localStorage.clear(); } catch { /* sem localStorage */ }
    try { for (const db of (await indexedDB.databases?.()) || []) if (db.name) indexedDB.deleteDatabase(db.name); } catch { /* navegador sem databases() */ }
    try { for (const k of await caches.keys()) await caches.delete(k); } catch { /* sem cache */ }
    try { const d = await navigator.storage?.getDirectory?.(); if (d) for await (const name of d.keys()) await d.removeEntry(name, { recursive: true }); } catch { /* sem OPFS (vídeo de fundo) */ }
    toast(t('Tudo apagado. Reiniciando a NeuroTab…'));
    setTimeout(() => chrome.runtime.reload(), 800);
  });
  addEventListener('nt-page', (e) => { if (e.detail === 'restaurar') paintUndo(); });
  paintUndo();
}
