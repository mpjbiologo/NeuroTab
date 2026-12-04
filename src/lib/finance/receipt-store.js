// NeuroTab — comprovantes achados nas imagens (0.9.6.3).
// Uma lista curta em nt_receipts diz quais imagens parecem comprovantes e o que a pessoa decidiu
// (lançar, não é comprovante, depois). O NeuroPilot, a nova aba e as Finanças leem daqui.
import { parseReceipt } from './receipt.js';

export const RECEIPTS_KEY = 'nt_receipts';
const MAX = 200;

/** Nomes da pessoa nos comprovantes: o nome das Configurações e os que ela confirmou nas Finanças. */
export function myNamesOf(settings) {
  const list = [settings?.userName, ...String(settings?.finance?.myNames || '').split(/[,;\n]/)];
  return [...new Set(list.map((s) => String(s || '').trim()).filter((s) => s.length >= 3))].slice(0, 8);
}

export async function listReceipts() {
  const l = (await chrome.storage.local.get(RECEIPTS_KEY))[RECEIPTS_KEY];
  return Array.isArray(l) ? l : [];
}
export const pendingReceipts = async () => (await listReceipts()).filter((r) => r.status === 'pending');

async function put(entry) {
  const list = (await listReceipts()).filter((r) => r.captureId !== entry.captureId);
  await chrome.storage.local.set({ [RECEIPTS_KEY]: [entry, ...list].slice(0, MAX) });
}

/** Marca a decisão: 'done' (lançado, com os ids), 'dismissed' (não é comprovante) ou 'later'. */
export async function markReceipt(captureId, status, txIds = []) {
  const list = await listReceipts();
  const i = list.findIndex((r) => r.captureId === captureId);
  if (i < 0) return null;
  list[i] = { ...list[i], status, txIds, decidedAt: Date.now() };
  await chrome.storage.local.set({ [RECEIPTS_KEY]: list });
  return list[i];
}

export const findReceipt = async (captureId) => (await listReceipts()).find((r) => r.captureId === captureId) || null;

/**
 * Olha o texto de uma imagem lida. Se parecer comprovante e ainda não houver decisão sobre ela,
 * guarda como pendente. Devolve a entrada nova (ou null).
 */
export async function checkCaptureText(settings, rec) {
  if (!rec?.id || rec.temp || settings?.finance?.receipts === false) return null;
  const text = rec.ai?.text || rec.ocrText || '';
  const r = parseReceipt(text, { myNames: myNamesOf(settings) });
  if (!r) return null;
  const old = await findReceipt(rec.id);
  if (old && old.status !== 'pending') return null;
  const entry = { captureId: rec.id, status: 'pending', at: Date.now(), kind: r.kind, amount: r.amount, date: r.date, desc: r.desc, payer: r.payer, payee: r.payee, method: r.method, txid: r.txid, unsure: r.unsure, label: r.label, source: rec.source || '' };
  await put(entry);
  return old ? null : entry;
}
