// NeuroTab — biblioteca de imagens ligada ao cérebro (#17).
// Cada imagem lida vira um item do tipo "image" no cérebro (com captureId), com a descrição e o texto
// que foi lido. Assim a busca, a busca por significado e as perguntas ao cérebro já encontram as imagens.
// Excluir a imagem exclui o item; o item guarda só o texto, a imagem continua na biblioteca.
import { openDB } from './idb.js';
import { discardTempCapture } from './captures.js';
import { loadItems, saveItems, makeItem, trashItems, loadTrash, restoreFromTrash, purgeTrash, TRASH_DAYS } from './brain.js';
import { readText, describeImage, findAddress, visionNeedsConsent } from './vision.js';
import { checkCaptureText } from './finance/receipt-store.js';

const STORE = 'captures';

async function tx(mode, fn) {
  const db = await openDB();
  if (!db.objectStoreNames.contains(STORE)) throw new Error('Biblioteca de imagens indisponível. Recarregue a extensão.');
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    let out;
    Promise.resolve(fn(t.objectStore(STORE))).then((v) => { out = v; }, reject);
    t.oncomplete = () => resolve(out);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error || new Error('Falha na biblioteca de imagens.'));
  });
}
const req = (r) => new Promise((resolve, reject) => { r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); });

/** Imagens da biblioteca (sem as temporárias, abertas só para análise, e sem as da lixeira, a menos que peça). */
export async function listCaptures({ withTemp = false, withTrash = false } = {}) {
  const all = await tx('readonly', (s) => req(s.getAll()));
  return (all || []).filter((r) => (withTemp || !r.temp) && (withTrash || !r.deletedAt)).sort((a, b) => b.capturedAt - a.capturedAt);
}

// ---------- Lixeira das imagens (0.9.3.4, #86) ----------
// A imagem fica no IndexedDB com `deletedAt` por 30 dias; o que o cérebro leu dela vai para a lixeira do cérebro junto.
export async function listTrashedCaptures() {
  const all = await tx('readonly', (s) => req(s.getAll()));
  return (all || []).filter((r) => r.deletedAt).sort((a, b) => b.deletedAt - a.deletedAt);
}
export async function trashCaptures(ids) {
  const set = new Set(ids);
  const now = Date.now();
  const moved = await tx('readwrite', async (s) => {
    const out = [];
    for (const id of set) {
      const r = await req(s.get(id));
      if (!r || r.deletedAt) continue;
      r.deletedAt = now;
      s.put(r);
      out.push(id);
    }
    return out;
  });
  const linked = (await loadItems()).filter((it) => it.captureId && moved.includes(it.captureId)).map((it) => it.id);
  if (linked.length) await trashItems(linked);
  try { chrome.runtime.sendMessage({ type: 'imageDeleted', ids: moved }).catch(() => {}); } catch { /* sem fundo (testes) */ }
  return moved;
}
export async function restoreCaptures(ids) {
  const set = new Set(ids);
  const back = await tx('readwrite', async (s) => {
    const out = [];
    for (const id of set) {
      const r = await req(s.get(id));
      if (!r?.deletedAt) continue;
      delete r.deletedAt;
      s.put(r);
      out.push(id);
    }
    return out;
  });
  const linked = (await loadTrash()).filter((it) => it.captureId && back.includes(it.captureId)).map((it) => it.id);
  if (linked.length) await restoreFromTrash(linked);
  return back;
}
/** Apaga de vez da lixeira (todas com ids = null). */
export async function purgeCaptures(ids = null) {
  const list = await listTrashedCaptures();
  const gone = (ids ? list.filter((r) => ids.includes(r.id)) : list).map((r) => r.id);
  if (!gone.length) return 0;
  await tx('readwrite', (s) => { for (const id of gone) s.delete(id); });
  const linked = (await loadTrash()).filter((it) => it.captureId && gone.includes(it.captureId)).map((it) => it.id);
  if (linked.length) await purgeTrash(linked);
  return gone.length;
}
export async function pruneCaptureTrash(now = Date.now(), days = TRASH_DAYS) {
  const old = (await listTrashedCaptures()).filter((r) => now - r.deletedAt >= days * 864e5).map((r) => r.id);
  return old.length ? purgeCaptures(old) : 0;
}

/** Guarda na biblioteca uma imagem aberta só para análise (e já leva o que foi lido para o cérebro). */
export async function keepCapture(id) {
  const rec = await tx('readwrite', async (s) => {
    const r = await req(s.get(id));
    if (!r) return null;
    delete r.temp;
    r.capturedAt = Date.now();
    s.put(r);
    return r;
  });
  if (!rec) throw new Error('Imagem não encontrada.');
  await syncBrainItem(rec);
  try { chrome.runtime.sendMessage({ type: 'imageCaptured', id }).catch(() => {}); } catch { /* sem fundo (testes) */ }
  return rec;
}

/** Descarta uma imagem temporária (a janela de análise foi fechada sem guardar). */
export const discardTemp = (id) => discardTempCapture(id);

/** Limpa temporárias esquecidas (ex.: o navegador fechou com a janela de análise aberta). */
export async function purgeTemp(maxAgeMs = 6 * 3600e3) {
  const old = (await listCaptures({ withTemp: true })).filter((r) => r.temp && Date.now() - r.capturedAt > maxAgeMs);
  if (old.length) await tx('readwrite', (s) => { for (const r of old) s.delete(r.id); });
  return old.length;
}

export const getCapture = (id) => tx('readonly', (s) => req(s.get(id)));

export async function updateCapture(id, patch) {
  return tx('readwrite', async (s) => {
    const rec = await req(s.get(id));
    if (!rec) return null;
    Object.assign(rec, patch);
    s.put(rec);
    return rec;
  });
}

/** Exclui a imagem e o que o cérebro sabia dela. */
export async function deleteCapture(id) {
  await tx('readwrite', (s) => { s.delete(id); });
  const items = await loadItems();
  const left = items.filter((it) => it.captureId !== id);
  if (left.length !== items.length) await saveItems(left);
  try { chrome.runtime.sendMessage({ type: 'imageDeleted', id }).catch(() => {}); } catch { /* sem fundo (testes) */ }
}

/** Situação da leitura: 'pending' (ainda não lida), 'done', 'empty' (sem texto) ou 'error'. */
export function captureStatus(rec) {
  if (rec.analyzeError) return 'error';
  if (!rec.analyzedAt) return 'pending';
  return rec.ocrText || rec.ai?.description || rec.ai?.text ? 'done' : 'empty';
}

/** Imagens que ainda não foram lidas (nem deram erro). */
export async function pendingCaptures() {
  return (await listCaptures()).filter((r) => captureStatus(r) === 'pending');
}

/** Texto que o cérebro guarda para a imagem. */
export function captureText(rec) {
  const ai = rec.ai || {};
  const read = ai.text || rec.ocrText || '';
  return [
    ai.description && `Descrição: ${ai.description}`,
    read && `Texto da imagem:\n${read}`,
    rec.address && `Endereço: ${rec.address}`,
    ai.answer && ai.question && `Pergunta: ${ai.question}\nResposta: ${ai.answer}`,
  ].filter(Boolean).join('\n\n');
}

function captureTitle(rec) {
  const first = (rec.ocrText || '').split('\n').find((l) => l.length > 3) || '';
  return rec.ai?.title || (first.length <= 60 ? first : '') || rec.pageTitle || rec.fileName || 'Imagem';
}

/** Cria ou atualiza o item do cérebro ligado à imagem. Sem nenhum texto, não cria nada. */
export async function syncBrainItem(rec) {
  if (rec.temp) return null; // só entra no cérebro depois de guardada
  const items = await loadItems();
  const text = captureText(rec);
  const i = items.findIndex((it) => it.captureId === rec.id);
  if (!text) {
    if (i >= 0) { items.splice(i, 1); await saveItems(items); }
    return null;
  }
  const tags = [...new Set([...(items[i]?.tags || []), ...(rec.ai?.tags || []), ...(rec.isReceipt ? ['comprovante'] : [])])].slice(0, 6);
  if (i >= 0) {
    Object.assign(items[i], { title: captureTitle(rec), text, tags, updatedAt: Date.now() });
    await saveItems(items);
    return items[i];
  }
  const it = makeItem({ type: 'image', captureId: rec.id, title: captureTitle(rec), text, url: rec.pageUrl || '', pageTitle: rec.pageTitle || '', tags, source: rec.source || 'context', createdAt: rec.capturedAt, enriched: true });
  items.unshift(it);
  await saveItems(items);
  return it;
}

/**
 * Lê uma imagem da biblioteca.
 *  • ocr: lê o texto no computador (padrão).
 *  • ai: também descreve pela IA configurada. Para IA na internet, precisa de `allowed: true`
 *    (a pessoa confirmou) ou da autorização permanente nas configurações.
 * Devolve { rec, item }.
 */
export async function analyzeCapture(settings, id, { ocr = true, ai = false, allowed = false, question = '', onProgress, override = null, allowCloudReserve = false } = {}) {
  const rec = await getCapture(id);
  if (!rec) throw new Error('Imagem não encontrada na biblioteca.');
  const patch = { analyzeError: '' };
  try {
    if (ocr && settings.imageOcr !== false) {
      onProgress?.({ step: 'ocr' });
      const r = await readText(rec.blob, { onProgress: (m) => onProgress?.({ step: 'ocr', ...m }) });
      patch.ocrText = r.text;
      patch.ocrConf = r.confidence;
    }
    if (ai) {
      if (visionNeedsConsent(settings, { override }) && !allowed) throw new Error('Envio da imagem à IA não autorizado.');
      onProgress?.({ step: 'ai' });
      const d = await describeImage(settings, rec.blob, { question, ocrText: patch.ocrText ?? rec.ocrText ?? '', pageTitle: rec.pageTitle, override, allowCloudReserve });
      patch.ai = { ...d, question };
    }
    patch.address = patch.ai?.address || findAddress(patch.ai?.text || patch.ocrText || rec.ocrText || '') || rec.address || '';
    patch.analyzedAt = Date.now();
  } catch (e) {
    patch.analyzeError = e?.message || String(e);
    if (!rec.analyzedAt) patch.analyzedAt = 0;
    await updateCapture(id, patch);
    throw e;
  }
  patch.receiptChecked = Date.now();
  const saved = await updateCapture(id, patch);
  // 0.9.6.3: parece comprovante? fica pendente para a pessoa decidir se lança nas Finanças
  const receipt = await checkCaptureText(settings, saved).catch(() => null);
  if (receipt) { saved.isReceipt = true; await updateCapture(id, { isReceipt: true }); }
  const item = await syncBrainItem(saved);
  return { rec: saved, item, receipt };
}

/** Imagens lidas antes da 0.9.6.3: procura comprovantes no texto que já foi lido (sem ler a imagem de novo). */
export async function checkOldReceipts(settings, limit = 300) {
  const found = [];
  for (const rec of (await listCaptures()).filter((r) => r.analyzedAt && !r.receiptChecked).slice(0, limit)) {
    const e = await checkCaptureText(settings, rec).catch(() => null);
    if (e) found.push(e);
    await updateCapture(rec.id, { receiptChecked: Date.now() });
  }
  return found;
}

/** Remove do cérebro itens de imagens que não existem mais (ex.: biblioteca limpa por fora). */
export async function pruneOrphans() {
  const ids = new Set((await listCaptures({ withTemp: true, withTrash: true })).map((r) => r.id));
  const items = await loadItems();
  const left = items.filter((it) => it.type !== 'image' || !it.captureId || ids.has(it.captureId));
  if (left.length !== items.length) await saveItems(left);
  return items.length - left.length;
}
