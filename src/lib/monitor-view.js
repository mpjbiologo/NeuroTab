// NeuroTab — vários monitores (0.9.8.1): o lado da página. Descobre em qual monitor a aba está, registra a "visão"
// dos dados (store.setDataView) e avisa quando a janela muda de monitor. As regras ficam em lib/monitors.js.
//
// Sem pedir nada: tamanho, escala e posição da tela (Chrome, Edge e Firefox). Com a permissão do navegador
// "Gerenciamento de janelas" (Chrome e Edge, pedida só no clique em "Detectar monitores"): o nome real de cada
// monitor, qual é o principal e a posição de todos de uma vez (para a panorâmica).
import { setDataView, DATA_KEY, ACTIVE_KEY, BG_KEY, normalize } from './store.js';
import { monitorSig, monitorId, matchMonitor, registerMonitor, applyView, splitView, activeKeyFor, bgKeyFor, sanitizeMonitors } from './monitors.js';

let details = null; // ScreenDetails, quando a permissão já existe
let sig = null;
let monitors = null; // configurações de monitores como estão guardadas
let lastId = '';

// O zoom da aba muda devicePixelRatio (e, no Firefox, o tamanho da tela em pixels da página): sem descontar,
// dar zoom pareceria trocar de monitor.
// tabZoom = zoom desta aba (chrome.tabs.getZoom), mantido em dia por onZoomChange.
const FIREFOX = (() => { try { return chrome.runtime.getURL('').startsWith('moz-extension:'); } catch { return false; } })();
let tabZoom = 1; let tabId = null;
async function readZoom() {
  try {
    if (tabId == null) tabId = (await chrome.tabs.getCurrent())?.id ?? -1;
    if (tabId < 0) return;
    tabZoom = (await chrome.tabs.getZoom(tabId)) || 1;
  } catch { tabZoom = 1; }
}

export function screenSig() {
  const s = globalThis.screen || {};
  const cs = details?.currentScreen;
  const z = tabZoom || 1;
  // Firefox também mede a tela em pixels da página (com o zoom); o Chrome, não
  const k = FIREFOX ? z : 1;
  const sc = (v) => (v == null ? v : v * k);
  return monitorSig({
    w: sc(s.width), h: sc(s.height), dpr: (globalThis.devicePixelRatio || 1) / z,
    left: cs ? cs.availLeft : sc(s.availLeft ?? s.left), top: cs ? cs.availTop : sc(s.availTop ?? s.top),
    label: cs?.label || '', primary: cs?.isPrimary === true,
  });
}

/** Id do monitor em que a página está agora (o registrado, se reconhecido). */
export function currentMonitorId() {
  if (!sig) sig = screenSig();
  return matchMonitor(monitors, sig)?.id || monitorId(sig);
}
export const currentMonitor = () => sanitizeMonitors(monitors).list[currentMonitorId()] || null;
export const currentSig = () => sig || screenSig();

const readBase = async () => normalize((await chrome.storage.local.get(DATA_KEY))[DATA_KEY]);

/** Guarda (no padrão) que este monitor foi visto. Só com "Configurações por monitor" ligado. */
export async function registerHere({ force = false } = {}) {
  const base = await readBase();
  const ms = sanitizeMonitors(base.settings.monitors);
  if (!ms.on && !force) return null;
  const known = matchMonitor(ms, sig || screenSig());
  const s0 = sig || screenSig();
  const stale = !known || Date.now() - known.seen > 3600e3 || (s0.left != null && (known.left !== s0.left || known.top !== s0.top)) || (s0.label && known.label !== s0.label);
  if (!stale) return known;
  const r = registerMonitor(ms, s0, base.settings);
  base.settings.monitors = r.monitors;
  monitors = r.monitors;
  await chrome.storage.local.set({ [DATA_KEY]: base });
  return r.mon;
}

/** "Detectar monitores": pede a permissão do navegador e registra todos de uma vez. Devolve quantos achou. */
export async function detectAll() {
  if (typeof globalThis.getScreenDetails !== 'function') throw new Error('Este navegador não informa os monitores. Abra a nova aba em cada monitor para a NeuroTab conhecer cada um.');
  details = await globalThis.getScreenDetails();
  const base = await readBase();
  let ms = sanitizeMonitors(base.settings.monitors);
  for (const sc of details.screens) {
    ms = registerMonitor(ms, monitorSig({ w: sc.width, h: sc.height, dpr: sc.devicePixelRatio, left: sc.availLeft, top: sc.availTop, label: sc.label, primary: sc.isPrimary }), base.settings).monitors;
  }
  base.settings.monitors = ms;
  monitors = ms;
  sig = screenSig();
  await chrome.storage.local.set({ [DATA_KEY]: base });
  return details.screens.length;
}

/**
 * Liga a visão por monitor nesta página. onChange() é chamado quando a janela passa para outro monitor
 * (a página recarrega os dados pela visão nova).
 */
export async function installMonitorView({ onChange = () => {} } = {}) {
  monitors = (await readBase()).settings.monitors;
  // permissão já dada antes: usa os nomes reais sem perguntar de novo
  try {
    const st = await navigator.permissions?.query?.({ name: 'window-management' });
    if (st?.state === 'granted' && typeof globalThis.getScreenDetails === 'function') {
      details = await globalThis.getScreenDetails();
      details.addEventListener?.('currentscreenchange', () => check());
    }
  } catch { /* navegador sem essa permissão */ }
  await readZoom();
  try {
    chrome.tabs?.onZoomChange?.addListener((z) => { if (z.tabId === tabId) { tabZoom = z.newZoomFactor || 1; check(); } });
  } catch { /* sem a API de zoom */ }
  sig = screenSig();
  lastId = currentMonitorId();
  setDataView({
    load: (d) => { monitors = d.settings.monitors; return applyView(d, currentMonitorId()); },
    save: (eff, base) => splitView(eff, base, currentMonitorId()),
    bgKey: () => bgKeyFor(BG_KEY, monitors, currentMonitorId()),
    activeKey: () => activeKeyFor(ACTIVE_KEY, monitors, currentMonitorId()),
    videoSuffix: () => (bgKeyFor('', monitors, currentMonitorId()) ? '@' + currentMonitorId() : ''),
    monitorId: () => currentMonitorId(),
  });
  await registerHere().catch(() => null);
  lastId = currentMonitorId();

  async function check() {
    await readZoom(); // o zoom pode ter acabado de mudar (o "resize" chega antes do aviso de zoom)
    const next = screenSig();
    const same = sig && next.w === sig.w && next.h === sig.h && next.dpr === sig.dpr && next.left === sig.left && next.top === sig.top && next.label === sig.label;
    if (same) return;
    sig = next;
    await registerHere().catch(() => null);
    const id = currentMonitorId();
    if (id !== lastId) { lastId = id; onChange(id); }
  }
  // mudar de monitor nem sempre dispara "resize" (dois monitores iguais): confere de tempos em tempos
  setInterval(() => { if (!document.hidden) check(); }, 2000);
  addEventListener('resize', () => check());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
  return { check };
}
