// NeuroTab — NeuroPilot (0.9.4, #8): junta os dados para o motor (lib/pilot.js) e guarda o estado.
// Usado pelo widget "Sugestões", pelo selo do 🧩 e pelo service worker (notificação do urgente).
// As finanças só entram quando estão abertas: com o cofre bloqueado, as regras de contas e
// orçamento ficam quietas (nada é desbloqueado para isso).
import { loadData } from './store.js';
import { loadItems } from './brain.js';
import { loadFinance } from './finance/store.js';
import { loadStudy } from './study/store.js';
import { pendingReceipts } from './finance/receipt-store.js';
import { loadCalendar, eventsBetween } from './calendar.js';
import { PARCELS_KEY } from './parcels/model.js';
import { cachedWeather } from './weather.js';
import { PILOT_KEY, computeSuggestions, visible, applyAction, sanitizeState, prune, sanitizePilot, learnFrom, rainFromForecast } from './pilot.js';

export const HABITS_KEY = 'nt_habits';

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
  // 0.9.8.3 (#138): agenda (próximas 24 h), encomendas, hábitos e chuva (previsão já guardada, sem buscar)
  const r = prefs.rules;
  const events = r.agenda || r.weather ? await loadCalendar().then((cal) => eventsBetween(cal, now, now + 24 * 3600e3)).catch(() => []) : null;
  const local = await chrome.storage.local.get([PARCELS_KEY, HABITS_KEY]);
  const parcels = r.parcels ? local[PARCELS_KEY]?.list || [] : null;
  const habits = r.habits ? local[HABITS_KEY] || null : null;
  const rain = r.weather && events?.some((o) => o.ev?.location) ? rainFromForecast(await cachedWeather(d.settings.places?.[0]).catch(() => null)) : null;
  const all = learnFrom(computeSuggestions({ items: items || await loadItems(), fin, study, receipts, events, parcels, habits, rain, now, prefs, money: d.settings.finance || {} }), state, prefs, now);
  return { list: visible(all, state, now), all, prefs, state, finLocked };
}

/** Aplica uma ação (accept | snooze | dismiss | mute) e salva. */
export async function pilotAct(s, act, opts = {}) {
  const st = applyAction(await loadPilotState(), s, act, opts);
  await savePilotState(st);
  return st;
}
