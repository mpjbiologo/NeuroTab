// NeuroTab — lê, sem pressa, o texto das imagens novas da biblioteca (#17), só no computador.
// Uma por vez, quando a página está à toa. A descrição pela IA é sempre pedida pela pessoa (analyze.html).
import { S } from './state.js';
import { pendingCaptures, analyzeCapture, pruneOrphans, purgeTemp, checkOldReceipts } from '../lib/image-index.js';
import { toast } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { closeReader } from '../lib/vision.js';

let busy = false;
let timer = null;
const idle = (fn) => (globalThis.requestIdleCallback ? requestIdleCallback(fn, { timeout: 5000 }) : setTimeout(fn, 500));

// Com várias abas abertas, só uma lê por vez (Web Locks).
const withLock = (fn) => (navigator.locks ? navigator.locks.request('nt-image-read', { ifAvailable: true }, (lock) => (lock ? fn() : null)) : fn());

function work() {
  if (busy || S.data.settings.imageOcr === false || document.hidden) return;
  return withLock(readPending);
}

async function readPending() {
  busy = true;
  try {
    const list = await pendingCaptures();
    for (const rec of list.slice(0, 20)) {
      if (S.data.settings.imageOcr === false || document.hidden) break;
      try {
        const r = await analyzeCapture(S.data.settings, rec.id, { ocr: true });
        if (r?.receipt) askReceipt(r.receipt);
      } catch (e) {
        console.info('NeuroTab: não deu para ler a imagem', rec.id, e?.message);
        if (/baixar o pacote|não abriu/.test(e?.message || '')) break; // sem internet ou sem suporte: tenta outra hora
      }
    }
    if (list.length) closeReader(); // libera a memória do leitor
    // 0.9.6.3: imagens lidas antes também podem ser comprovantes (só olha o texto já lido)
    const old = await checkOldReceipts(S.data.settings).catch(() => []);
    if (old.length === 1) askReceipt(old[0]);
    else if (old.length > 1) toast(`💳 ${old.length} ${t('comprovantes achados nas suas imagens')}`, t('Ver'), () => openFinance('comprovantes'));
  } catch (e) {
    console.info('NeuroTab: leitura das imagens adiada', e?.message);
  } finally {
    busy = false;
  }
}

const openFinance = (hash) => chrome.tabs.create({ url: chrome.runtime.getURL(`src/finance.html#${hash}`) });

/** "Parece um comprovante: lançar nas Finanças?" (a decisão fica guardada; o NeuroPilot lembra depois). */
function askReceipt(r) {
  const cur = S.data.settings.finance?.currency || 'BRL';
  const money = (r.amount / 100).toLocaleString(undefined, { style: 'currency', currency: cur });
  const who = r.desc && r.desc !== r.label ? ` · ${r.desc}` : '';
  toast(`💳 ${t('Parece um comprovante')}: ${r.unsure ? '' : r.kind === 'entrada' ? '+' : '−'}${money}${who}. ${t('Lançar nas Finanças?')}`, t('Lançar'), () => openFinance(`recibo=${r.captureId}`));
}

/** Agenda uma rodada de leitura (ao abrir a aba, ao salvar imagem nova, ao voltar para a aba). */
export function scheduleImageRead(ms = 4000) {
  clearTimeout(timer);
  timer = setTimeout(() => idle(work), ms);
}

export function setupImageReader() {
  scheduleImageRead(6000);
  pruneOrphans().catch(() => {});
  purgeTemp().catch(() => {}); // temporárias de análises esquecidas
  window.addEventListener('nt-image-captured', () => scheduleImageRead(800));
  chrome.runtime.onMessage.addListener((msg) => { if (msg?.type === 'imageCaptured') scheduleImageRead(1500); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleImageRead(3000); });
}
