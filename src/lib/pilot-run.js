// NeuroTab — NeuroPilot (0.9.4, #8): junta os dados para o motor (lib/pilot.js) e guarda o estado.
// Usado pelo widget "Sugestões", pelo selo do 🧩 e pelo service worker (notificação do urgente).
// As finanças só entram quando estão abertas: com o cofre bloqueado, as regras de contas e
// orçamento ficam quietas (nada é desbloqueado para isso).
import { loadData } from './store.js';
import { loadItems } from './brain.js';
import { loadFinance } from './finance/store.js';
import { loadStudy } from './study/store.js';
import { pendingReceipts } from './finance/receipt-store.js';
import { PILOT_KEY, computeSuggestions, visible, applyAction, sanitizeState, prune, sanitizePilot } from './pilot.js';

export async function loadPilotState() {
  return sanitizeState((await chrome.storage.local.get(PILOT_KEY))[PILOT_KEY]);
}

export async function savePilotState(st) {
  await chrome.storage.local.set({ [PILOT_KEY]: sanitizeState(st) });
}

/** { list (visíveis), all (antes de filtrar), prefs, state, finLocked } */
export async function currentSuggestions({ now = Date.now(), data = null, items = null } = {}) {
  const d = data || await loadData();
  const prefs = sanitizePilot(d.settings.pilot);
  const state = prune(await loadPilotState(), now);
  if (!prefs.on) return { list: [], all: [], prefs, state, finLocked: false };
  let fin = null;
  let finLocked = false;
  if (prefs.rules.bills || prefs.rules.budget) {
    try {
      const f = await loadFinance();
      if (f.state === 'open' && !f.fresh) fin = f.fin;
      else if (f.state === 'locked') finLocked = true;
    } catch { /* sem finanças: as outras regras seguem */ }
  }
  const study = prefs.rules.study ? await loadStudy().catch(() => null) : null;
  const receipts = prefs.rules.receipts && d.settings.finance?.receipts !== false ? await pendingReceipts().catch(() => []) : [];
  const all = computeSuggestions({ items: items || await loadItems(), fin, study, receipts, now, prefs, money: d.settings.finance || {} });
  return { list: visible(all, state, now), all, prefs, state, finLocked };
}

/** Aplica uma ação (accept | snooze | dismiss | mute) e salva. */
export async function pilotAct(s, act, opts = {}) {
  const st = applyAction(await loadPilotState(), s, act, opts);
  await savePilotState(st);
  return st;
}
