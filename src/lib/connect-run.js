// NeuroTab Connect (0.9.6, #93): o que o app Android manda pela Ponte.
// - "fin": notificações de bancos → lançamentos nas Finanças (responde quais podem sair da fila do celular);
// - texto com dest "brain": vira nota (ou página, se for um link) no Meu cérebro.
import { loadData } from './store.js';
import { loadFinance, saveFinance, unlockFinance, updateFinanceWith } from './finance/store.js';
import { openVaultPass, vaultGate, vaultTry } from './vault-seal.js';
import { shareConfig } from './clipboard-share.js';
import { clipConfig } from './clipboard.js';
import { applyPhoneItems } from './finance/bank-notif.js';
import { addItem } from './brain.js';
import { t } from './i18n.js';

export const CONNECT_LOG = 'nt_connect_log'; // na sessão: some ao fechar o navegador (valores ficam só nas Finanças)

async function log(entries) {
  if (!entries.length) return;
  const s = chrome.storage.session;
  const cur = (await s.get(CONNECT_LOG))[CONNECT_LOG] || [];
  await s.set({ [CONNECT_LOG]: [...entries.map((e) => ({ ...e, at: Date.now() })), ...cur].slice(0, 60) });
}

/** Responde à pergunta da Ponte. */
export async function answerAsk(payload) {
  if (payload?.kind !== 'fin') return { done: [] };
  const items = Array.isArray(payload.items) ? payload.items.slice(0, 100) : [];
  const { settings } = await loadData();
  if (!settings.phoneFin?.on) return { done: [], off: true };
  let cur = await loadFinance();
  let r = null;
  if (cur.state !== 'open') {
    // 0.9.7.9: a senha do cofre pode vir do app (cifrada com o código do QR), se a pessoa permitir
    const v = payload.vault;
    if (!v?.seal || settings.phoneFin.vaultPass === false) {
      await log([{ status: 'bloqueado', n: items.length }]);
      return { done: [], locked: true, ...(v?.seal ? { refused: true } : {}) };
    }
    const gate = await vaultGate();
    if (gate.wait) return { done: [], locked: true, wait: Math.ceil(gate.wait / 1000) };
    const pass = await openVaultPass(shareConfig(await clipConfig()).lan.token, v.seal);
    try {
      if (pass == null) throw Object.assign(new Error('selo'), { code: 'wrong_key' });
      if (v.mode === 'unlock') {
        await unlockFinance(pass, settings.finance?.lockMin ?? 15);
        cur = await loadFinance();
      } else {
        await updateFinanceWith(pass, (fin) => { r = applyPhoneItems(fin, items, settings.phoneFin); return r.fin; });
      }
      await vaultTry(true);
    } catch (e) {
      if (e.code !== 'wrong_key') throw e;
      const left = await vaultTry(false);
      await log([{ status: 'senha errada', n: items.length }]);
      return { done: [], locked: true, wrong: true, ...(left ? { left } : { wait: 900 }) };
    }
  }
  if (!r) {
    r = applyPhoneItems(cur.fin, items, settings.phoneFin);
    if (r.log.some((l) => l.status === 'lancado')) await saveFinance(r.fin);
  }
  await log(r.log.map(({ status, amount, desc, kind, bank, app, txIds }) => ({ status, amount, desc, kind, bank: bank || app || '', txIds })));
  const added = r.log.filter((l) => l.status === 'lancado');
  if (added.length && settings.phoneFin.notify !== false) {
    const fmt = (c) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: settings.finance?.currency || 'BRL' });
    chrome.notifications?.create(`connect-fin-${Date.now()}`, {
      type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: added.length === 1 ? t('💳 Lançado nas Finanças') : `💳 ${added.length} ${t('lançamentos nas Finanças')}`,
      message: added.slice(0, 3).map((l) => `${l.kind === 'entrada' ? '+' : '−'}${fmt(l.amount)} · ${l.desc}`).join('\n'), priority: 0,
    });
  }
  return { done: r.done };
}

/** Texto compartilhado pelo app com destino "cérebro". */
export async function toBrain(p) {
  const text = String(p?.text || '').trim();
  if (!text) return null;
  const url = /^https?:\/\/\S+$/i.test(text) ? text : '';
  const from = String(p?.from?.name || 'Celular').slice(0, 60);
  return addItem(url
    ? { type: 'page', url, title: '', text: '', tags: ['celular'] }
    : { type: 'note', title: text.split('\n')[0].slice(0, 80), text, tags: ['celular'], source: from });
}
