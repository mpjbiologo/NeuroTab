// NeuroTab — aplica o layout do "Montar meu layout" (0.9.4.3): guarda o antes (para desfazer), grava as
// configurações novas e atualiza a nota de preferências no cérebro. Usado pelas boas-vindas, pelas
// Configurações e pelo comando "atualize meu layout".
import { loadData, saveData, mergeSettings } from './store.js';
import { loadItems, saveItems, makeItem } from './brain.js';
import { CATALOG } from '../widgets/catalog.js';
import { buildLayout, prefsText, PREFS_ITEM_ID, LAYOUT_UNDO, sanitizeAnswers } from './onboarding.js';

export const ONBOARDED_KEY = 'nt_onboarded';

/** Grava (ou atualiza) a nota fixa do cérebro com as preferências. */
export async function savePrefsNote(answers) {
  const items = await loadItems();
  const text = prefsText(answers);
  const it = items.find((x) => x.id === PREFS_ITEM_ID);
  if (it) Object.assign(it, { text, updatedAt: Date.now() });
  else items.unshift({ ...makeItem({ type: 'note', title: 'Minhas preferências de layout', text, tags: ['preferencias', 'neurotab'], source: 'manual' }), id: PREFS_ITEM_ID });
  await saveItems(items);
}

/** Gera e aplica. Devolve { summary, settings }. */
export async function applyLayout(answers) {
  const data = await loadData();
  await chrome.storage.local.set({ [LAYOUT_UNDO]: { at: Date.now(), settings: data.settings } });
  const r = buildLayout(answers, data.settings, { available: Object.keys(CATALOG) });
  data.settings = mergeSettings(r.settings);
  await saveData(data);
  await savePrefsNote(r.answers);
  await chrome.storage.local.set({ [ONBOARDED_KEY]: Date.now() });
  return { summary: r.summary, settings: data.settings };
}

/** Refaz o layout com as preferências guardadas (null se não houver). */
export async function reapplyLayout() {
  const data = await loadData();
  const a = data.settings.layoutPrefs?.answers;
  return a ? applyLayout(sanitizeAnswers(a)) : null;
}

export async function hasLayoutUndo() {
  return !!(await chrome.storage.local.get(LAYOUT_UNDO))[LAYOUT_UNDO];
}

/** Volta às configurações de antes do último layout gerado. */
export async function undoLayout() {
  const u = (await chrome.storage.local.get(LAYOUT_UNDO))[LAYOUT_UNDO];
  if (!u) return false;
  const data = await loadData();
  data.settings = mergeSettings({ ...u.settings, layoutPrefs: data.settings.layoutPrefs });
  await saveData(data);
  await chrome.storage.local.remove(LAYOUT_UNDO);
  return true;
}
