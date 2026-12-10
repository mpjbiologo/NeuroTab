// NeuroTab — NeuroPilot: ações diretas nos cartões, com desfazer (0.9.8.3, #138).
// ✅ Feito (tarefa, lembrete, hábito) · ⏭ Amanhã (tarefa, lembrete) · 💸 Paguei (conta, cofre aberto) · 📦 Recebi (encomenda).
// Cada ação devolve uma função que desfaz exatamente o que ela fez.
import { loadItems, updateItem } from './brain.js';
import { updateFinance } from './finance/store.js';
import { payBill, removeTx } from './finance/model.js';
import { HABITS_KEY } from './pilot-run.js';

const ITEM_RULES = new Set(['overdue', 'due', 'noTime']);

/** Quais ações diretas o cartão mostra: [{ act, icon, label }]. */
export function directActions(s) {
  const k = s.target.kind;
  if (k === 'item' && ITEM_RULES.has(s.rule)) return [{ act: 'done', icon: '✅', label: 'Feito' }, { act: 'tomorrow', icon: '⏭', label: 'Amanhã' }];
  if (k === 'habit') return [{ act: 'done', icon: '✅', label: 'Feito' }];
  if (k === 'bill') return [{ act: 'paid', icon: '💸', label: 'Paguei' }];
  if (k === 'parcel') return [{ act: 'received', icon: '📦', label: 'Recebi' }];
  return [];
}

const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** Amanhã, na mesma hora do lembrete (ou às 9h, se não tinha). */
export function tomorrowOf(remindAt, now = Date.now()) {
  const d = new Date(now + 24 * 3600e3);
  const src = remindAt ? new Date(remindAt) : null;
  d.setHours(src ? src.getHours() : 9, src ? src.getMinutes() : 0, 0, 0);
  return d.getTime();
}

/** Faz a ação e devolve { msg, undo }. */
export async function runDirect(s, act, { now = Date.now() } = {}) {
  const k = s.target.kind;
  if (k === 'item') {
    const it = (await loadItems()).find((i) => i.id === s.target.id);
    if (!it) throw new Error('O item não existe mais.');
    if (act === 'done') {
      await updateItem(it.id, { done: true });
      return { msg: 'Marcado como feito', undo: () => updateItem(it.id, { done: false }) };
    }
    if (act === 'tomorrow') {
      const before = it.remindAt || null;
      await updateItem(it.id, { remindAt: tomorrowOf(before, now) });
      return { msg: 'Passou para amanhã', undo: () => updateItem(it.id, { remindAt: before }) };
    }
  }
  if (k === 'habit' && act === 'done') {
    const st = (await chrome.storage.local.get(HABITS_KEY))[HABITS_KEY];
    const hb = st?.habits?.find((x) => x.id === s.target.id);
    if (!hb) throw new Error('O hábito não existe mais.');
    const day = dayKey(new Date(now));
    const before = st.log?.[day]?.[hb.id] || 0;
    const setTo = async (v) => {
      const cur = (await chrome.storage.local.get(HABITS_KEY))[HABITS_KEY] || st;
      cur.log = cur.log || {};
      cur.log[day] = { ...(cur.log[day] || {}), [hb.id]: v };
      await chrome.storage.local.set({ [HABITS_KEY]: cur });
    };
    await setTo(Math.max(before, hb.target || 1));
    return { msg: `${hb.icon || ''} ${hb.name}: meta de hoje cumprida`.trim(), undo: () => setTo(before) };
  }
  if (k === 'bill' && act === 'paid') {
    let txId = null;
    await updateFinance((fin) => { const r = payBill(fin, s.target.id, s.target.key); txId = r.tx?.id || null; return r.fin; });
    if (!txId) throw new Error('Não achei esta conta nas Finanças.');
    return { msg: 'Conta marcada como paga', undo: () => updateFinance((fin) => removeTx(fin, txId)) };
  }
  if (k === 'parcel' && act === 'received') {
    const edit = (delivered) => chrome.runtime.sendMessage({ type: 'parcels:edit', id: s.target.id, patch: { delivered } });
    await edit(true);
    return { msg: 'Encomenda marcada como entregue', undo: () => edit(false) };
  }
  throw new Error('Ação não disponível.');
}
