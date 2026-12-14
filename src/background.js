// NeuroTab — service worker: menus do botão direito, lembretes e notificações.
import { DATA_KEY, BRAIN_KEY, loadData, saveData, uid, hostOf, inspectFavicon } from './lib/store.js';
import { menuPlan } from './lib/menu-actions.js';
import { startSnip as runSnip } from './lib/snip-run.js';
import { loadItems, addItem, updateItem, displayTitle, purgeOldTrash } from './lib/brain.js';
import { enrich, isConfigured } from './lib/ai.js';
import { K as CK, loadAlarms, saveAlarms, nextOccurrence, getTimer, getPomo, nextPhase, phaseMinutes } from './lib/clock.js';
import { checkForUpdate, isStoreInstall, UPDATE_KEY, WHATSNEW_KEY } from './lib/update.js';
import { setLang, t } from './lib/i18n.js';
import { createPlayer } from './lib/sounds.js';
import { saveCapture, downloadAndSave } from './lib/captures.js';
import { grabAndSave } from './lib/page-image.js';
import { findAddress } from './lib/address.js';
import { discardTempCapture } from './lib/captures.js';
import { loadCalendar, eventsBetween, refreshFeeds, CAL_KEY, CAL_CACHE_KEY, GOOGLE_REFRESH_MIN } from './lib/calendar.js';
import { syncNow, syncConfig, WATCHED_KEYS } from './lib/sync.js';
import { addClip, clipConfig, loadClips, pruneClips, CLIP_CFG_KEY, CLIP_KEY } from './lib/clipboard.js';
import { sendTrayNote } from './lib/tray-notify.js';
import { notify } from './lib/notify.js';
import { shareConfig, canReceive, cleanPayload, lanMirrorItems, toPayload, ponteSig, NATIVE_HOST } from './lib/clipboard-share.js';
import { checkMail, mailConfig, notificationsFor, MAIL_CFG_KEY, GMAIL_ORIGIN } from './lib/mail.js';
import { saveMedia, summarizeMedia } from './lib/media-save.js';
import { loadFinance } from './lib/finance/store.js';
import { answerAsk, toBrain } from './lib/connect-run.js';
import { pushPayload, keepOut, phoneAlerts, alertsSig, sanitizePhoneApp, PHONE_OUT_KEY } from './lib/phone-push.js';
import { PHONE_NOTIF_KEY, applyPhone, phoneCmd } from './lib/phone-notifs.js';
import { getQuotes } from './lib/datahub/hub.js';
import { evaluateAlerts, alertText, tomorrowFrom, isWeatherAlert } from './lib/datahub/alerts.js';
import { migrateBrapiToken } from './lib/datahub/keys.js';
import { getWeather } from './lib/weather.js';
import { backoffActive } from './lib/google-backoff.js';
import { refreshCivilAlerts, notifyText, SEVERITY, alertsConfig } from './lib/civil-alerts.js';
import { hasFeature } from './lib/permissions.js';
import { billNotice } from './lib/finance/notices.js';
import { NOTICES_KEY, GRACE, loadNotices, saveNotices, due as noticesDue, refreshRemote, touch as noticesTouch } from './lib/notices.js';
import { sanitizePilot, urgentOnes, usualHour } from './lib/pilot.js';
import { currentSuggestions, savePilotState, loadPilotState } from './lib/pilot-run.js';
import { today as finToday } from './lib/finance/model.js';
import { downloadMedia, cancelDownload, revealDownload } from './lib/media-dl-run.js';
import { sanitizeMediaDl, canDownload } from './lib/media-download.js';
import { NET_KEY, sanitizeNet, sanitizeStore, serverBase, originOf, measureLatency, median, SAMPLES_MAX } from './lib/net.js';
import { dispatchShares, receivePayload, patchState, me as shareMe, setMediaReceiver } from './lib/clipboard-sync.js';
import { migrateShareLanOnly } from './lib/share-migrate.js';
import { pruneCaptureTrash } from './lib/image-index.js';
import { pruneInboxTrash } from './lib/media-inbox.js';
import { pruneCalendarTrash } from './lib/calendar.js';
import { pruneLinksTrash } from './lib/links-trash.js';
import { lanMediaMessages, shareMedia, receiveMedia, removeInbox } from './lib/media-share-run.js';
import { ponteDl } from './lib/media-dl-run.js';
import { sitePatterns } from './lib/media-sites.js';
import { parcelService, loadParcels } from './lib/parcels/service.js';
import { trackUrl } from './lib/parcels/detect.js';

// Janela de análise aberta com uma imagem temporária: quando ela fecha (a conexão cai), o fundo apaga a
// imagem se ninguém a guardou. Mais confiável que apagar de dentro da janela, que pode fechar antes de terminar.
chrome.runtime.onConnect.addListener((port) => {
  const m = /^analyze-temp:(.+)$/.exec(port.name);
  if (m) port.onDisconnect.addListener(() => { discardTempCapture(m[1]).catch(() => {}); });
});

const NEWTAB = chrome.runtime.getURL('src/newtab.html');
loadData().then((d) => setLang(d.settings.lang)).catch(() => {});

// ---------- Menus ----------
async function rebuildMenus() {
  await chrome.contextMenus.removeAll();
  const data = await loadData();
  setLang(data.settings.lang);
  if (!data.settings.showContextMenu) return;
  // Central do botão direito (0.9.0): favoritas no topo, IA e "Mais" em submenus, conforme as Configurações.
  for (const m of menuPlan(data.settings.menu, data.groups, t)) {
    const { dl, ...o } = m;
    if (dl) o.documentUrlPatterns = DL_PAGES;
    try { chrome.contextMenus.create(o, () => void chrome.runtime.lastError); } catch (e) { console.warn('NeuroTab: item do menu', o.id, e); }
  }
}

async function startSnip(tab, opts) {
  const r = await runSnip(tab, { ...opts, openReview });
  if (r.copyFailed) await openReview({ kind: 'image', captureId: r.id, url: tab.url || '', pageTitle: tab.title || '' });
  return r;
}

/** Abre a janelinha de revisão (src/capture.html) com o que foi clicado. */
/** "🧠 Resumir página com o cérebro" (0.9.8.3): janela própria, minimizada por padrão; ela pisca quando o resumo fica pronto. */
async function openSummary(payload) {
  const key = 'sum-' + uid();
  await chrome.storage.session.set({ [key]: payload });
  const { settings } = await loadData();
  const url = chrome.runtime.getURL('src/summary.html#' + key);
  if (settings.summaryWin === 'front') return chrome.windows.create({ url, type: 'popup', width: 560, height: 680, focused: true });
  // minimizada não aceita tamanho nem posição; se o navegador recusar, abre atrás, sem foco
  return chrome.windows.create({ url, type: 'popup', state: 'minimized' })
    .catch(() => chrome.windows.create({ url, type: 'popup', width: 560, height: 680, focused: false }));
}

async function openReview(payload) {
  const key = 'cap-' + uid();
  await chrome.storage.session.set({ [key]: payload });
  await chrome.windows.create({ url: chrome.runtime.getURL('src/capture.html#' + key), type: 'popup', width: 540, height: 680, focused: true });
}

/** Texto da página (para "Resumir a página"); só com o clique da pessoa (activeTab). */
async function pageText(tab) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => (document.querySelector('article, main') || document.body)?.innerText?.slice(0, 40000) || '' });
  return String(r?.result || '').trim();
}

async function searchSelection(text, tab) {
  const { settings } = await loadData();
  // Sempre pelo buscador padrão do navegador (API chrome.search), como pede a Chrome Web Store.
  const q = String(text).trim().slice(0, 300);
  if (!q) return;
  if (settings.searchNewTab !== false) {
    // ao lado da aba de origem; se o navegador recusar a posição (janela diferente, aba fechada), no fim
    const url = 'about:blank';
    const t = await chrome.tabs.create({ url, index: (tab?.index ?? -2) + 1, openerTabId: tab?.id }).catch(() => chrome.tabs.create({ url }));
    await chrome.search.query({ text: q, tabId: t.id });
  }
  else await chrome.search.query({ text: q, tabId: tab.id });
}

const fileName = (u) => { try { return decodeURIComponent(new URL(u).pathname.split('/').pop() || u); } catch { return u; } };

export async function addShortcut({ url, title, groupId }) {
  if (!url || !/^(https?|file|ftp):/i.test(url)) return false;
  const data = await loadData();
  const gid = data.groups.some((g) => g.id === groupId) ? groupId : data.groups[0].id;
  const { favicon, color } = await inspectFavicon(url);
  data.links.push({ id: uid(), groupId: gid, title: (title || hostOf(url)).slice(0, 80), url, color, favicon });
  await saveData(data);
  return true;
}

async function captureAndEnrich(p) {
  const item = await addItem(p);
  const { settings } = await loadData();
  if (settings.ai.autoEnrich && isConfigured(settings, 'organize')) {
    try {
      await updateItem(item.id, await enrich(settings, item));
    } catch (e) {
      console.warn('NeuroTab: IA indisponível', e);
    }
  }
  return item;
}


// Salvar imagem na biblioteca (menu de contexto).
// 1) Download direto pelo endereço da imagem (qualidade original). Precisa de permissão para o domínio dela:
//    o pedido é feito aqui, no clique do menu; se o navegador não aceitar o pedido no service worker,
//    abre uma janelinha onde a pessoa autoriza com um clique.
// 2) Se não der (login, blob:, http:, bloqueio do site, permissão negada), pega a imagem de dentro da
//    própria página (lib/page-image.js), usando a permissão que o clique no menu já dá (activeTab).
/** Janela de análise de uma imagem da biblioteca (src/analyze.html). */
async function openAnalyzer(id) {
  await chrome.windows.create({ url: chrome.runtime.getURL('src/analyze.html?id=' + encodeURIComponent(id)), type: 'popup', width: 560, height: 760 });
}

/** Abre uma nova aba com a rota até o endereço no widget Trânsito (o destino pode ser corrigido lá). */
async function openRouteTo(text) {
  const clean = String(text).replace(/\s+/g, ' ').trim();
  const dest = (findAddress(text) || clean).slice(0, 160);
  if (!dest) throw new Error('Selecione um endereço.');
  await chrome.tabs.create({ url: NEWTAB + '?route=' + encodeURIComponent(dest) });
}

async function captureImage(info, tab, { then = '' } = {}) {
  const sourceUrl = info.srcUrl || '';
  const pageUrl = info.pageUrl || tab?.url || '';
  const meta = { url: sourceUrl, pageUrl, pageTitle: tab?.title || '', source: 'context' };
  const where = { tabId: tab?.id, frameId: info.frameId ?? 0, windowId: tab?.windowId };
  // Só para analisar: guarda na biblioteca conforme Configurações → Mídia (sem await aqui, por causa do pedido de permissão).
  const tempP = then === 'analyze' ? loadData().then((d) => d.settings.media?.save !== 'auto').catch(() => true) : Promise.resolve(false);
  if (sourceUrl.startsWith('data:image/')) {
    meta.temp = await tempP;
    const blob = await (await fetch(sourceUrl)).blob();
    return saveCapture({ ...meta, blob, url: '', fileName: 'imagem' });
  }
  let parsed = null;
  try { parsed = new URL(sourceUrl); } catch { /* endereço estranho: tenta pela página */ }
  if (!parsed || parsed.protocol !== 'https:') { meta.temp = await tempP; return grabAndSave(sourceUrl, meta, where); }

  const permission = { origins: [parsed.origin + '/*'] };
  // IMPORTANTE: nenhum await antes deste pedido, para não perder o gesto do usuário.
  let granted;
  try {
    granted = await chrome.permissions.request(permission);
  } catch {
    granted = null; // o navegador não deixou pedir aqui
  }
  meta.temp = await tempP;
  if (granted === null) {
    const q = new URLSearchParams({ temp: meta.temp ? '1' : '', src: sourceUrl, page: pageUrl, title: meta.pageTitle.slice(0, 300), tab: String(where.tabId ?? ''), frame: String(where.frameId), win: String(where.windowId ?? ''), then });
    await chrome.windows.create({ url: chrome.runtime.getURL('src/grant.html?' + q), type: 'popup', width: 460, height: 300 });
    return null;
  }
  if (!granted) return grabAndSave(sourceUrl, meta, where);
  try {
    return await downloadAndSave(sourceUrl, meta);
  } catch (e) {
    if (/12 MB/.test(e?.message || '')) throw e;
    console.info('NeuroTab: download direto falhou, tentando pela página', e?.message);
    return grabAndSave(sourceUrl, meta, where);
  }
}

async function flashBadge(tabId, ok, detail = '') {
  if (!tabId) return;
  await chrome.action.setBadgeBackgroundColor({ color: ok ? '#2e9d4f' : '#c62828', tabId });
  await chrome.action.setBadgeText({ text: ok ? '✓' : '!', tabId });
  await chrome.action.setTitle({ title: ok ? 'NeuroTab: ação concluída' : `NeuroTab: ${detail || 'falha ao salvar imagem'}`, tabId });
  setTimeout(() => {
    chrome.action.setBadgeText({ text: '', tabId });
    chrome.action.setTitle({ title: 'NeuroTab', tabId });
  }, 6000);
}

/** Aviso depois de salvar uma mídia: resumida, já existia ou esperando (autorização da IA / permissão do site). */
// Baixar vídeos da Mídia (0.7.11): só nestes sites (YouTube nunca).
const DL_PAGES = sitePatterns(); // 0.9.3.1: Instagram, TikTok, X e os outros sites compatíveis (media-sites.js)

function notifyDownloaded(item) {
  notify('media-dl:' + item.id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: t('⬇ Vídeo baixado'), message: (item.title || item.url || '').slice(0, 200) });
}

/** "Baixar junto ao salvar" (Configurações → Mídia): sem perguntar nada; só com as permissões já dadas. */
async function autoDownload(saved, tabId = null) {
  const item = saved?.item;
  if (!canDownload(item) || item.media?.download) return;
  const cfg = sanitizeMediaDl((await loadData()).settings.mediaDl);
  if (!cfg.auto) return;
  const r = await downloadMedia(item.id, { tabId });
  if (r.ok) notifyDownloaded(item);
}

async function mediaSaved({ item, existed, pending }) {
  if (!item) return;
  const m = item.media || {};
  const title = m.status === 'processado' ? t('🎬 Salvo no cérebro') + (m.category ? ` · ${m.category}` : '') : existed ? t('🎬 Já estava salvo — atualizado') : t('🎬 Salvo no cérebro (resumo pendente)');
  const why = m.error === 'cloud' ? t('Para resumir, abra o item no cérebro e clique em Resumir (a IA configurada é na internet).') : m.error || '';
  notify('media:' + item.id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title, message: (m.status === 'processado' ? item.summary || item.title : why || item.title || item.url).slice(0, 250) });
  if (pending) console.info('NeuroTab: mídia pendente', m.error);
}

const QUIET_ACTIONS = new Set(['sel-note', 'sel-task', 'sel-remind', 'sel-join', 'sel-extract', 'ai-summary', 'ai-explain', 'ai-translate', 'page-note', 'page-summary', 'sel-search', 'sel-route', 'img-note', 'img-analyze', 'img-ocr', 'snip', 'snip-full']);

async function onMenuClick(info, tab) {
  const id = String(info.menuItemId);
  let ok = true;
  let failure = '';
  try {
    if (id.startsWith('nt-g-')) {
      const isLink = !!info.linkUrl;
      ok = await addShortcut({
        url: isLink ? info.linkUrl : info.pageUrl,
        title: isLink ? info.selectionText || hostOf(info.linkUrl) : tab?.title,
        groupId: id.slice(5),
      });
    } else {
      const sel = info.selectionText || '';
      const where = { url: info.pageUrl || tab?.url || '', pageTitle: tab?.title || '' };
      switch (id.slice(3)) {
        // Imagem primeiro: o pedido de permissão do site precisa vir antes de qualquer espera.
        case 'img-save': await captureImage(info, tab); break;
        case 'img-analyze':
        case 'img-ocr': {
          // Salva na biblioteca e abre a janela de análise (texto lido no computador; IA só com autorização).
          const rec = await captureImage(info, tab, { then: 'analyze' });
          if (rec) await openAnalyzer(rec.id);
          break;
        }
        case 'img-note': {
          const rec = await captureImage(info, tab);
          if (rec) await openReview({ kind: 'image', captureId: rec.id, ...where });
          break;
        }
        case 'sel-note': await openReview({ kind: 'note', text: sel, ...where }); break;
        case 'sel-task': await openReview({ kind: 'task', text: sel, ...where }); break;
        case 'sel-remind': await openReview({ kind: 'remind', text: sel, ...where }); break;
        case 'sel-join': await openReview({ kind: 'join', text: sel, ...where }); break;
        case 'sel-extract': await openReview({ kind: 'extract', text: sel, ...where }); break;
        case 'ai-summary': await openReview({ kind: 'ai', ai: 'summary', text: sel, ...where }); break;
        case 'ai-explain': await openReview({ kind: 'ai', ai: 'explain', text: sel, ...where }); break;
        case 'ai-translate': await openReview({ kind: 'ai', ai: 'translate', text: sel, ...where }); break;
        case 'page-note': await openReview({ kind: 'page', text: '', ...where }); break;
        case 'page-summary': {
          let text = '';
          try { text = await pageText(tab); } catch { /* página protegida */ }
          if (!text) { ok = false; failure = t('Não deu para ler esta página (o navegador não deixa extensões entrarem aqui).'); break; }
          await openSummary({ text, ...where });
          break;
        }
        case 'sel-search': await searchSelection(sel, tab); break;
        case 'sel-route': await openRouteTo(sel); break;
        case 'page-save': await captureAndEnrich({ type: 'page', title: tab?.title, url: info.pageUrl, pageTitle: tab?.title, source: 'context' }); break;
        case 'link-save': await captureAndEnrich({ type: 'page', title: info.selectionText || '', url: info.linkUrl, source: 'context' }); break;
        case 'link-doc': {
          const name = fileName(info.linkUrl);
          const ext = (name.match(/\.([a-z0-9]{2,5})$/i)?.[1] || '').toUpperCase();
          await captureAndEnrich({ type: 'page', title: name, url: info.linkUrl, pageTitle: tab?.title || '', text: `📄 ${ext || t('Documento')} · ${t('encontrado em')} ${tab?.title || hostOf(info.pageUrl || '')}`, tags: [t('documento')], source: 'context' });
          break;
        }
        case 'page-media': {
          const saved = await saveMedia({ tab });
          await mediaSaved(saved);
          autoDownload(saved, tab?.id).catch(() => {});
          break;
        }
        case 'media-dl': {
          const saved = await saveMedia({ tab });
          await mediaSaved(saved);
          const r = await downloadMedia(saved.item.id, { tabId: tab?.id });
          if (!r.ok) { ok = false; failure = r.need === 'ponte' ? t('Este vídeo precisa da NeuroTab Ponte. Abra o item no cérebro e clique em Baixar vídeo.') : t(r.error || ''); }
          else notifyDownloaded(saved.item);
          break;
        }
        case 'link-media': {
          const saved = await saveMedia({ url: info.linkUrl });
          await mediaSaved(saved);
          autoDownload(saved).catch(() => {});
          break;
        }
        case 'phone-page': await sendToPhone({ title: tab?.title || '', url: info.pageUrl || tab?.url || '' }); break;
        case 'phone-link': await sendToPhone({ title: info.selectionText || info.linkText || '', url: info.linkUrl }); break;
        case 'phone-sel': await sendToPhone({ text: sel }); break;
        case 'sel-parcel': await parcelFromSelection(sel); break;
        case 'snip': await startSnip(tab, { full: false }); break;
        case 'snip-full': await startSnip(tab, { full: true }); break;
        default: return;
      }
    }
  } catch (e) {
    console.error('NeuroTab: falha na captura', e);
    ok = false;
    failure = e?.message || String(e);
  }
  // Ações que abrem uma janela (revisão, análise, recorte, pesquisa) já dão o retorno lá; o ✓ no ícone é para o resto.
  if (!ok || !QUIET_ACTIONS.has(id.slice(3))) flashBadge(tab?.id, ok, failure);
}
chrome.contextMenus.onClicked.addListener(onMenuClick);
// Para os testes de ponta a ponta (o Playwright não clica no menu do navegador).
globalThis.__nt = { onMenuClick, startSnip, rebuildMenus };

// ---------- Lembretes ----------
async function syncAlarms() {
  const items = await loadItems();
  const now = Date.now();
  const existing = await chrome.alarms.getAll();
  const want = new Map();
  for (const it of items) {
    if (it.remindAt && !it.done && !it.notifiedAt) want.set('rem-' + it.id, Math.max(it.remindAt, now + 1000));
  }
  for (const a of existing) {
    if (!a.name.startsWith('rem-')) continue;
    if (!want.has(a.name) || Math.abs(a.scheduledTime - want.get(a.name)) > 1500) await chrome.alarms.clear(a.name);
    else want.delete(a.name);
  }
  for (const [name, when] of want) chrome.alarms.create(name, { when });
  schedulePhoneAlerts();
}

// ---------- Agenda: avisos antes dos compromissos (#26) ----------
const CAL_SENT = 'nt_calendar_sent'; // { "agenda|evento|ocorrência": quando avisou }
const calName = (o) => `cal-${o.calendar.id}|${o.ev.id}|${o.key}`;

async function syncCalAlarms() {
  try {
    const cal = await loadCalendar();
    const now = Date.now();
    const sent = (await chrome.storage.local.get(CAL_SENT))[CAL_SENT] || {};
    const want = new Map();
    for (const o of eventsBetween(cal, now - 864e5, now + 2 * 864e5)) {
      if (o.ev.alarm == null) continue;
      const when = o.start - o.ev.alarm * 60e3;
      const name = calName(o);
      if (sent[name] || when < now - 60e3 || o.start < now) continue;
      want.set(name, Math.max(when, now + 1000));
    }
    for (const a of await chrome.alarms.getAll()) {
      if (!a.name.startsWith('cal-')) continue;
      if (!want.has(a.name) || Math.abs(a.scheduledTime - want.get(a.name)) > 1500) await chrome.alarms.clear(a.name);
      else want.delete(a.name);
    }
    for (const [name, when] of want) chrome.alarms.create(name, { when });
  } catch (e) {
    console.warn('NeuroTab: avisos da agenda', e);
  }
  schedulePhoneAlerts();
}

async function fireCalAlarm(name) {
  const cal = await loadCalendar();
  const now = Date.now();
  const o = eventsBetween(cal, now - 864e5, now + 2 * 864e5).find((x) => calName(x) === name);
  if (!o) return;
  const store = (await chrome.storage.local.get(CAL_SENT))[CAL_SENT] || {};
  if (store[name]) return;
  for (const [k, v] of Object.entries(store)) if (now - v > 4 * 864e5) delete store[k];
  store[name] = now;
  await chrome.storage.local.set({ [CAL_SENT]: store });
  const fmt = (ts) => new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  const mins = Math.round((o.start - now) / 60e3);
  notify(name, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: '📅 ' + o.ev.title,
    message: [o.allDay ? t('Dia todo') : `${fmt(o.start)}–${fmt(o.end)}${mins > 0 ? ` · ${t('em')} ${mins} min` : ''}`, o.ev.location].filter(Boolean).join(' · '),
    contextMessage: o.calendar.name,
    priority: 2,
  });
  toTray('reminders', { title: '📅 ' + o.ev.title, text: [o.allDay ? t('Dia todo') : `${fmt(o.start)}–${fmt(o.end)}`, o.ev.location].filter(Boolean).join(' · ') });
}

// ---------- Sincronização entre aparelhos (#27) ----------
// Alguns segundos depois de cada mudança, a cada 5 minutos e ao abrir o navegador. Nunca abre janela de login
// sozinha: se a sessão do Google saiu, a situação fica na aba Contas, esperando a pessoa entrar de novo.
let syncTimer;
let syncQuietUntil = 0; // as gravações da própria sincronização não disparam outra
async function backgroundSync() {
  const c = await syncConfig();
  if (!c.enabled || c.paused) return;
  if (await backoffActive('drive')) return; // Google ocupado: esperando (#92)
  syncQuietUntil = Date.now() + 10 * 60e3; // durante a sincronização
  try { await syncNow(); } catch (e) { console.info('NeuroTab: sincronização adiada', e?.message); }
  syncQuietUntil = Date.now() + 4000;
}
function scheduleSync(ms = 15000) {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(backgroundSync, ms);
}

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'ntsync') return backgroundSync();
  if (alarm.name === 'clipwatch') return syncClipboard().catch(() => {});
  if (alarm.name === 'clipprune') return pruneClips().catch(() => {});
  if (alarm.name === 'mail') return runMailCheck().catch((e) => console.warn('NeuroTab: e-mail', e));
  if (alarm.name === 'netmon') return runNetMonitor().catch((e) => console.warn('NeuroTab: rede', e));
  if (alarm.name === 'clipshare') return syncPonte().catch(() => {}); // reabre a Ponte se ela caiu
  if (alarm.name.startsWith('cal-')) return fireCalAlarm(alarm.name);
  if (alarm.name === 'calfeeds') return refreshFeeds().then(syncCalAlarms).catch(() => {});
  if (alarm.name === 'calsync') return syncCalAlarms();
  if (alarm.name.startsWith('clock-')) return fireClockAlarm(alarm.name.slice(6));
  if (alarm.name === 'timer') return fireTimer();
  if (alarm.name === 'pomo') return firePomo();
  if (alarm.name === 'update-check') return runUpdateCheck();
  if (alarm.name === 'notices') return runNotices();
  if (alarm.name === 'daily') return pruneAllTrash();
  if (alarm.name === 'civilalerts') return runCivilAlerts().catch((e) => console.warn('NeuroTab: alertas da Defesa Civil', e));
  if (alarm.name === 'dhalerts') return runDataAlerts().catch((e) => console.warn('NeuroTab: alertas de cotações e clima', e));
  if (alarm.name === 'pilot') return runPilot().catch((e) => console.warn('NeuroTab: NeuroPilot', e));
  if (alarm.name === 'finbills') return runFinBills().catch((e) => console.warn('NeuroTab: contas a pagar', e));
  if (alarm.name === 'parcels') return parcels.run().catch((e) => console.warn('NeuroTab: encomendas', e));
  if (!alarm.name.startsWith('rem-')) return;
  const id = alarm.name.slice(4);
  const it = (await loadItems()).find((x) => x.id === id);
  if (!it || it.done) return;
  const late = Date.now() - it.remindAt > 5 * 60e3;
  notify(alarm.name, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: (late ? t('⏰ Lembrete atrasado —') + ' ' : '⏰ ') + displayTitle(it),
    message: (it.text && it.text !== it.title ? it.text : it.summary || '').slice(0, 250) || 'NeuroTab',
    contextMessage: new Date(it.remindAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }),
    buttons: [{ title: t('✅ Concluir') }, { title: t('😴 Adiar 10 min') }],
    requireInteraction: true,
    priority: 2,
  });
  toTray('reminders', { title: '⏰ ' + displayTitle(it), text: (it.text && it.text !== it.title ? it.text : it.summary || '') || 'NeuroTab' });
  await updateItem(id, { notifiedAt: Date.now() });
});

chrome.notifications.onButtonClicked.addListener(async (nid, btn) => {
  if (nid === 'nt-call') { // 📞 Atender / ✕ Recusar no celular
    chrome.notifications.clear(nid);
    await sendPhoneCmd(btn === 0 ? 'answer' : 'decline').catch((e) => notify('nt-pn-err', { type: 'basic', iconUrl: ICON(), title: t('📱 Celular'), message: e.message }));
    return;
  }
  if (nid.startsWith('nt-pn:')) { // Dispensar no celular
    chrome.notifications.clear(nid);
    const key = ((await chrome.storage.session.get('nt_phone_nids')).nt_phone_nids || {})[nid];
    if (key) await sendPhoneCmd('dismiss', { key }).catch(() => {});
    return;
  }
  if (nid.startsWith('clock-')) {
    await stopSound();
    if (btn === 1) {
      const id = nid.slice(6);
      const a = await loadAlarms();
      const al = a.find((x) => x.id === id);
      if (al) { al.snoozeUntil = Date.now() + 10 * 60e3; al.enabled = true; await saveAlarms(a); }
    }
    chrome.notifications.clear(nid);
    return;
  }
  if (nid === 'timer' || nid === 'pomo') {
    await stopSound();
    if (nid === 'timer' && btn === 0) {
      const tm = await getTimer();
      await chrome.storage.local.set({ [CK.timer]: { ...tm, endAt: Date.now() + (tm.duration || 60e3), pausedLeft: null } });
    }
    chrome.notifications.clear(nid);
    return;
  }
  if (nid === 'update') {
    const u = (await chrome.storage.local.get(UPDATE_KEY))[UPDATE_KEY];
    if (u) chrome.tabs.create({ url: btn === 0 ? u.zip : u.url });
    chrome.notifications.clear(nid);
    return;
  }
  if (!nid.startsWith('rem-')) return;
  const id = nid.slice(4);
  if (btn === 0) await updateItem(id, { done: true });
  else await updateItem(id, { remindAt: Date.now() + 10 * 60e3 });
  chrome.notifications.clear(nid);
});

chrome.notifications.onClosed.addListener((nid) => {
  if (nid.startsWith('clock-') || nid === 'timer') stopSound();
});

chrome.notifications.onClicked.addListener(async (nid) => {
  chrome.notifications.clear(nid);
  if (nid.startsWith('mail:')) {
    // e-mail: abre a mensagem no Gmail (ou a nova aba, no aviso resumido)
    const links = (await chrome.storage.session.get('nt_mail_links')).nt_mail_links || {};
    await chrome.tabs.create({ url: links[nid] || NEWTAB });
    return;
  }
  if (nid.startsWith('clock-') || nid === 'timer' || nid === 'pomo') { stopSound(); return; }
  if (nid.startsWith('dhalert:') || nid.startsWith('nt-pn') || nid === 'nt-call') { await chrome.tabs.create({ url: NEWTAB }); return; }
  if (nid.startsWith('civil:')) { await chrome.tabs.create({ url: chrome.runtime.getURL('src/weather.html#alertas') }); return; }
  if (nid === 'pilot') { await chrome.tabs.create({ url: NEWTAB }); return; }
  if (nid === 'finbills') { await chrome.tabs.create({ url: chrome.runtime.getURL('src/finance.html#pagar') }); return; }
  if (nid.startsWith('nt-parcel:')) { // encomenda: abre o andamento no 17TRACK
    const p = (await parcels.load()).list.find((x) => x.id === nid.slice(10));
    const { settings } = await loadData();
    await chrome.tabs.create({ url: p ? trackUrl(p.code, settings.lang === 'auto' ? chrome.i18n?.getUILanguage?.() : settings.lang) : NEWTAB });
    return;
  }
  if (nid === 'update') { // no Firefox (sem botões) o clique leva às novidades
    const u = (await chrome.storage.local.get(UPDATE_KEY))[UPDATE_KEY];
    await chrome.tabs.create({ url: u?.url || NEWTAB });
    return;
  }
  const item = nid.startsWith('rem-') ? nid.slice(4) : nid.startsWith('media:') ? nid.slice(6) : '';
  await chrome.tabs.create({ url: NEWTAB + (item ? '#item=' + item : '') }); // aviso da agenda: abre a nova aba
});

// ---------- Avisos no ícone da Ponte na bandeja (0.9.7.10) ----------
// Opcional (Configurações → Sistema → Apps externos). Vai junto com a notificação do navegador, não no lugar dela.
async function toTray(kind, content) {
  try {
    const { settings } = await loadData();
    if (!settings.trayNotify?.on) return null;
    return await sendTrayNote(settings.trayNotify, kind, content);
  } catch { return null; }
}
globalThis.__nt.toTray = toTray;

// ---------- Encomendas (0.9.8.1) ----------
// A lista fica em nt_parcels (só neste computador). A consulta automática é opcional e usa a chave da pessoa.
const parcels = parcelService({
  settings: async () => (await loadData()).settings,
  notify: (id, o) => notify(id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), ...o }),
  tray: toTray,
  phone: (what) => sendToPhone(what).catch(() => null), // sem o app ou sem a Ponte: fica só no computador
  t,
});
parcels.load = loadParcels;
async function parcelFromSelection(sel) {
  const r = await parcels.add({ text: sel });
  const n = r.added.length;
  notify('nt-parcel-add', {
    type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: n ? `📦 ${n === 1 ? t('Encomenda adicionada') : t('Encomendas adicionadas') + ': ' + n}` : r.dup.length ? t('📦 Essa encomenda já estava na lista') : t('📦 Nenhum código de rastreio no texto'),
    message: n ? r.added.map((p) => p.nick || p.code).join(', ').slice(0, 200) : t('Selecione o código (ex.: NB123456789BR) e tente de novo.'),
  });
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!String(msg?.type || '').startsWith('parcels:') || sender.id !== chrome.runtime.id) return false;
  const job = {
    'parcels:add': () => parcels.add({ text: msg.text || '', items: Array.isArray(msg.items) ? msg.items : null }),
    'parcels:edit': () => parcels.edit(String(msg.id || ''), msg.patch || {}),
    'summary:ready': () => toTray('summary', { title: '🧠 ' + t('Resumo pronto'), text: String(msg.title || '').slice(0, 120) }),
    'parcels:remove': () => parcels.remove(String(msg.id || '')),
    'parcels:refresh': () => parcels.run({ force: true, ids: Array.isArray(msg.ids) ? msg.ids : null }),
    'parcels:test': () => parcels.test(msg.svc, msg.key),
    'parcels:key': () => parcels.setKey(msg.svc, msg.key),
  }[msg.type];
  if (!job) return false;
  job().then(reply, (e) => reply({ ok: false, error: String(e?.message || e) }));
  return true;
});

// ---------- Finanças: contas a pagar (0.9.1, #66) ----------
// Uma vez por hora, depois da hora escolhida, avisa as contas dentro da antecedência de cada uma
// (cada ocorrência no máximo uma vez por dia). Com o cofre bloqueado, espera: não dá para ler.
const FIN_SENT = 'nt_fin_sent';
async function runFinBills({ force = false } = {}) {
  const p = (await loadData()).settings.finance;
  if (!p?.remind) return null;
  if (!force && new Date().getHours() < p.remindHour) return null;
  const st = await loadFinance();
  if (st.state !== 'open' || st.fresh) return null;
  const now = finToday();
  const sent = (await chrome.storage.local.get(FIN_SENT))[FIN_SENT] || {};
  const n = billNotice(st.fin, { now, discreet: p.discreet, sent, currency: p.currency });
  if (!n) return null;
  for (const k of n.keys) sent[k] = now;
  for (const [k, v] of Object.entries(sent)) if (Date.parse(now) - Date.parse(v) > 40 * 864e5) delete sent[k];
  await chrome.storage.local.set({ [FIN_SENT]: sent });
  notify('finbills', { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: t(n.title), message: n.message.slice(0, 250), priority: 1 });
  toTray('finance', { title: t(n.title), text: n.message });
  return n;
}
globalThis.__nt.runFinBills = runFinBills;

// ---------- NeuroPilot (0.9.4, #8) ----------
// Desligado por padrão. Uma vez por dia (a partir das 8h), se houver algo urgente (venceu ou passou
// do limite), um aviso só com a contagem e os títulos; os lembretes continuam avisando na hora.
async function runPilot({ force = false, now = Date.now() } = {}) {
  const data = await loadData();
  const p = sanitizePilot(data.settings.pilot);
  if (!p.on || (!p.notify && !p.phone)) return null;
  const day = new Date(now).toDateString();
  const { list, state } = await currentSuggestions({ data, now });
  // 0.9.8.3 (#138): com 5+ registros, avisa na hora em que você costuma resolver as sugestões
  const hour = (p.learn ? usualHour(state) : null) ?? 8;
  if (!force && new Date(now).getHours() < hour) return null;
  if (!force && state.notified === day) return null;
  const urgent = urgentOnes(list);
  if (!urgent.length) return null;
  // relê na hora de gravar: as contas acima levam tempo, e um "Dispensar" feito nesse meio-tempo não pode se perder (0.9.9.0)
  await savePilotState({ ...(await loadPilotState()), notified: day });
  const n = urgent.length;
  const head = `🧭 NeuroPilot: ${n} ${t(n === 1 ? 'coisa pede atenção' : 'coisas pedem atenção')}`;
  const lines = urgent.slice(0, 3).map((s) => `${s.icon} ${s.title}`).join('\n').slice(0, 250);
  if (p.phone) await sendToPhone({ title: head, text: lines }).catch(() => null); // sem o app ou sem a Ponte: só no computador
  if (!p.notify) return urgent;
  notify('pilot', {
    type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: head,
    message: lines,
    priority: 1,
  });
  return urgent;
}
globalThis.__nt.runPilot = runPilot;

// ---------- Alertas de cotações e clima (0.9.2, #71) ----------
// Desligados por padrão. A cada 30 min (o hub usa o cache e respeita a cota de cada fonte);
// avisa uma vez quando o valor cruza o limite e de novo só depois que ele volta.
async function runDataAlerts() {
  const data = await loadData();
  if (await migrateBrapiToken(data)) await saveData(data);
  const dh = data.settings.datahub;
  if (!dh?.alertsOn || !dh.alerts?.length) return [];
  const items = [...new Set(dh.alerts.filter((a) => !isWeatherAlert(a) && a.item).map((a) => a.item))]
    .map((k) => { const [kind, sym] = k.split(':'); return { kind, sym }; });
  const quotes = items.length ? await getQuotes(items, data.settings) : new Map();
  const place = data.settings.places?.[0];
  const tomorrow = dh.alerts.some(isWeatherAlert) && place ? tomorrowFrom(await getWeather(place)) : null;
  const r = evaluateAlerts(dh.alerts, quotes, tomorrow);
  if (r.changed) {
    const fresh = await loadData();
    fresh.settings.datahub = { ...fresh.settings.datahub, alerts: fresh.settings.datahub.alerts.map((a) => r.alerts.find((x) => x.id === a.id) || a) };
    await saveData(fresh);
  }
  for (const f of r.fired) {
    const n = alertText(f, tomorrow);
    notify('dhalert:' + f.alert.id + ':' + Date.now(), { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: t(n.title), message: n.message, priority: 1 });
    toTray(isWeatherAlert(f.alert) ? 'weather' : 'prices', { title: t(n.title), text: n.message });
  }
  return r.fired.map((f) => alertText(f, tomorrow));
}
globalThis.__nt.runDataAlerts = runDataAlerts;

// ---------- Alertas da Defesa Civil e do INMET (0.9.3.9) ----------
// Desligados por padrão. A cada 15 min com o navegador aberto: lê os feeds nacionais e filtra pela cidade
// principal; notifica cada alerta novo uma vez, a partir do nível escolhido.
async function runCivilAlerts() {
  const data = await loadData();
  const cfg = alertsConfig(data.settings);
  const place = data.settings.places?.[0];
  if (!cfg.on || !place || !(await hasFeature('civilalerts'))) return [];
  const r = await refreshCivilAlerts(place, { idap: cfg.idap, inmet: cfg.inmet });
  const min = SEVERITY[cfg.min]?.n ?? 2;
  const show = cfg.notify ? r.fresh.filter((a) => (SEVERITY[a.severity]?.n ?? 0) >= min) : [];
  for (const a of show.slice(0, 3)) {
    const n = notifyText(a);
    notify(`civil:${String(a.id).slice(0, 80)}`, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: n.title, message: n.message, priority: (SEVERITY[a.severity]?.n ?? 0) >= 3 ? 2 : 1, requireInteraction: (SEVERITY[a.severity]?.n ?? 0) >= 3 });
    toTray('weather', { title: n.title, text: n.message, url: a.url });
  }
  return show;
}
globalThis.__nt.runCivilAlerts = runCivilAlerts;

// ---------- Som (documento offscreen) ----------
const OFF_URL = 'src/offscreen.html';
async function offscreenExists() {
  const offscreen = globalThis.chrome?.offscreen;
  if (!offscreen) return false;
  return offscreen.hasDocument
    ? offscreen.hasDocument()
    : (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
}
async function ensureOffscreen({ clipboard = false, media = false } = {}) {
  // Só existe no Chrome/Edge (no Firefox o som toca direto aqui, ver directPlayer).
  // Um documento só: com a área de transferência ligada, ele é criado com o motivo CLIPBOARD (e não fecha
  // sozinho depois de 30 s sem som, como acontece com AUDIO_PLAYBACK).
  const offscreen = globalThis.chrome?.offscreen;
  if (!offscreen) return;
  if (!clipboard) { const c = await clipConfig(); clipboard = !!(c.monitor && !c.paused && (await hasClipRead())); }
  const KEY = 'nt_offscreen_clip';
  const MKEY = 'nt_offscreen_media';
  const st = await chrome.storage.session.get([KEY, MKEY]);
  const hadClip = !!st[KEY];
  const hadMedia = !!st[MKEY];
  if (hadClip) clipboard = true;
  if (hadMedia && !media) media = !!(await chrome.storage.session.get(AU_TAB_KEY))[AU_TAB_KEY]; // não corta o som de uma aba sendo ouvida
  if (await offscreenExists()) {
    if ((!clipboard || hadClip) && (!media || hadMedia)) return;
    const snd = (await chrome.storage.local.get(CK.sound))[CK.sound];
    if (snd?.playing) return; // não corta um despertador tocando; tenta de novo no próximo minuto
    await offscreen.closeDocument().catch(() => {});
  }
  try {
    const reasons = ['AUDIO_PLAYBACK', ...(clipboard ? ['CLIPBOARD'] : []), ...(media ? ['USER_MEDIA'] : [])];
    const why = ['tocar o som de despertadores e timers da NeuroTab'];
    if (clipboard) why.push('acompanhar a área de transferência (opção ligada pela pessoa)');
    if (media) why.push('medir o volume da aba escolhida pela pessoa para animar o fundo (só os níveis, nada é gravado)');
    await offscreen.createDocument({ url: OFF_URL, reasons, justification: why.join('; ') });
    await chrome.storage.session.set({ [KEY]: clipboard, [MKEY]: media });
    if (clipboard) await chrome.runtime.sendMessage({ target: 'offscreen', type: 'clip-start' }).catch(() => {});
  } catch (e) {
    if (!String(e).includes('single offscreen')) console.warn(e);
  }
}

// ---------- Fundo animado reagindo ao som (0.9.8.0) ----------
// Só os níveis do som (quatro números) chegam às páginas, por um BroadcastChannel. Nada é gravado.
const AU_TAB_KEY = 'nt_au_tab';
const auBus = typeof BroadcastChannel === 'function' ? new BroadcastChannel('nt-audio') : null;

/** Aba do navegador (Chrome/Edge): o popup obtém o id do fluxo com o clique da pessoa e manda para cá. */
async function startTabAudio({ streamId, tabId, title }) {
  if (!globalThis.chrome?.offscreen) throw new Error(t('Ouvir uma aba só funciona no Chrome e no Edge.'));
  await ensureOffscreen({ media: true });
  await chrome.storage.session.set({ [AU_TAB_KEY]: { tabId, title: String(title || '').slice(0, 120), at: Date.now() } });
  const r = await chrome.runtime.sendMessage({ target: 'offscreen', type: 'au-tab', id: streamId });
  if (!r?.ok) { await chrome.storage.session.remove(AU_TAB_KEY); throw new Error(r?.error || t('Não deu para ouvir esta aba.')); }
  return { ok: true };
}
async function stopTabAudio() {
  await chrome.storage.session.remove(AU_TAB_KEY);
  if (await offscreenExists()) await chrome.runtime.sendMessage({ target: 'offscreen', type: 'au-tab-stop' }).catch(() => {});
  auBus?.postMessage({ src: 'tab', b: [0, 0, 0, 0], state: 'waiting' });
}
chrome.tabs.onRemoved.addListener(async (tabId) => {
  const cur = (await chrome.storage.session.get(AU_TAB_KEY))[AU_TAB_KEY];
  if (cur?.tabId === tabId) stopTabAudio();
});

/** Som do computador pela NeuroTab Ponte (Windows): uma conexão só, enquanto alguma nova aba pedir. */
let auPonte = null; let auPonteAt = 0; let auPonteTimer = 0;
async function ponteAudio(on) {
  if (!on) return { ok: true };
  auPonteAt = Date.now();
  if (auPonte) return { ok: true };
  if (!(await chrome.permissions.contains({ permissions: ['nativeMessaging'] }).catch(() => false))) return { ok: false, error: t('Falta permitir a NeuroTab Ponte (botão "Permitir" nas opções do fundo).') };
  try {
    const port = chrome.runtime.connectNative(NATIVE_HOST);
    auPonte = port;
    port.onMessage.addListener((m) => {
      if (m?.type === 'audio' && Array.isArray(m.payload?.b)) auBus?.postMessage({ src: 'ponte', b: m.payload.b.slice(0, 4) });
      else if (m?.type === 'error') auBus?.postMessage({ src: 'ponte', b: [0, 0, 0, 0], state: 'error', message: t(m.message || 'A Ponte não conseguiu ouvir o som do computador.') });
    });
    port.onDisconnect.addListener(() => {
      const err = chrome.runtime.lastError?.message;
      if (auPonte === port) auPonte = null;
      if (err) auBus?.postMessage({ src: 'ponte', b: [0, 0, 0, 0], state: 'error', message: /not found|não encontrado/i.test(err) ? t('A NeuroTab Ponte não está instalada.') : err });
    });
    port.postMessage({ type: 'audio' });
    clearInterval(auPonteTimer);
    auPonteTimer = setInterval(() => {
      if (Date.now() - auPonteAt > 15000) { clearInterval(auPonteTimer); auPonte?.disconnect(); auPonte = null; }
    }, 5000);
    return { ok: true };
  } catch (e) {
    auPonte = null;
    return { ok: false, error: e.message };
  }
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type === 'au:tab-start') {
    if (sender.id !== chrome.runtime.id) return false;
    startTabAudio(msg).then(reply, (e) => reply({ ok: false, error: e.message }));
    return true;
  }
  if (msg?.type === 'au:tab-stop') { stopTabAudio().then(() => reply({ ok: true })); return true; }
  if (msg?.type === 'au:tab-status') { chrome.storage.session.get(AU_TAB_KEY).then((r) => { const c = r[AU_TAB_KEY]; reply({ on: !!c, tabId: c?.tabId, title: c?.title || '' }); }); return true; }
  if (msg?.type === 'au:tab-ended') { chrome.storage.session.remove(AU_TAB_KEY); return false; }
  if (msg?.type === 'au:ponte') { ponteAudio(!!msg.on).then(reply); return true; }
  return false;
});

// Firefox: o "background" é um documento, então toca o som direto aqui.
const directPlayer = !chrome.offscreen && typeof AudioContext !== 'undefined' ? createPlayer() : null;

async function playSound(kind, opts) {
  if (directPlayer) {
    directPlayer.play(kind, opts || {});
    await chrome.storage.local.set({ [CK.sound]: { playing: !!opts?.loop, kind, at: Date.now() } });
    return;
  }
  await ensureOffscreen();
  await chrome.runtime.sendMessage({ target: 'offscreen', type: 'play', kind, opts }).catch(() => {});
  await chrome.storage.local.set({ [CK.sound]: { playing: !!opts?.loop, kind, at: Date.now() } });
}

async function stopSound() {
  directPlayer?.stop();
  if (chrome.offscreen) await chrome.runtime.sendMessage({ target: 'offscreen', type: 'stop' }).catch(() => {});
  await chrome.storage.local.set({ [CK.sound]: { playing: false } });
}

// ---------- Despertadores, timer e pomodoro ----------
async function syncClock() {
  const existing = await chrome.alarms.getAll();
  const want = new Map();
  for (const al of await loadAlarms()) {
    if (!al.enabled) continue;
    const when = al.snoozeUntil && al.snoozeUntil > Date.now() ? al.snoozeUntil : nextOccurrence(al);
    if (when) want.set('clock-' + al.id, when);
  }
  const tm = await getTimer();
  if (tm.endAt) want.set('timer', Math.max(tm.endAt, Date.now() + 500));
  const p = await getPomo();
  if (p.running && p.endAt) want.set('pomo', Math.max(p.endAt, Date.now() + 500));
  for (const a of existing) {
    if (!(a.name.startsWith('clock-') || a.name === 'timer' || a.name === 'pomo')) continue;
    if (!want.has(a.name) || Math.abs(a.scheduledTime - want.get(a.name)) > 1500) await chrome.alarms.clear(a.name);
    else want.delete(a.name);
  }
  for (const [name, when] of want) chrome.alarms.create(name, { when });
}

async function fireClockAlarm(id) {
  const a = await loadAlarms();
  const al = a.find((x) => x.id === id);
  if (!al || !al.enabled) return;
  al.snoozeUntil = null;
  if (!al.days?.length) al.enabled = false;
  await saveAlarms(a);
  notify('clock-' + id, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: '⏰ ' + (al.label || t('Despertador')),
    message: t(`São ${al.time}.`),
    buttons: [{ title: t('⏹ Parar') }, { title: t('😴 Soneca 10 min') }],
    requireInteraction: true,
    priority: 2,
  });
  playSound(al.sound, { loop: true, maxSec: 180, crescendo: true });
}

async function fireTimer() {
  const tm = await getTimer();
  if (!tm.endAt) return;
  await chrome.storage.local.set({ [CK.timer]: { ...tm, endAt: null, pausedLeft: null, finishedAt: Date.now() } });
  notify('timer', {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: '⏱ ' + (tm.label || t('Timer concluído')),
    message: t('O tempo acabou.'),
    buttons: [{ title: t('🔁 Repetir') }, { title: t('⏹ Parar') }],
    requireInteraction: true,
    priority: 2,
  });
  const { settings } = await loadData();
  playSound(settings.timerSound || 'sino', { loop: true, maxSec: 60 });
}

async function firePomo() {
  const p = await getPomo();
  if (!p.running) return;
  const n = { ...p, ...nextPhase(p) };
  n.endAt = Date.now() + phaseMinutes(n) * 60e3;
  await chrome.storage.local.set({ [CK.pomo]: n });
  const msg = n.phase === 'focus'
    ? { t: t(`🍅 Foco ${n.cycle}`), m: t(`Pausa terminou. Hora de focar por ${n.focusMin} min.`) }
    : { t: t(n.phase === 'long' ? '🌿 Pausa longa' : '☕ Pausa'), m: t(`Bom trabalho! Descanse ${phaseMinutes(n)} min.`) };
  notify('pomo', { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: msg.t, message: msg.m, priority: 1 });
  playSound(n.phase === 'focus' ? 'digital' : 'suave', { loop: false });
}

// ---------- Atualizações ----------
async function runUpdateCheck() {
  try {
    const { settings } = await loadData();
    if (settings.checkUpdates === false) return;
    if (await isStoreInstall()) return; // a loja já atualiza a extensão sozinha
    const u = await checkForUpdate();
    if (u.available) {
      await chrome.action.setBadgeBackgroundColor({ color: '#7c5cff' });
      await chrome.action.setBadgeText({ text: 'NEW' });
      if (u.notifiedVersion !== u.latest) {
        notify('update', {
          type: 'basic',
          iconUrl: chrome.runtime.getURL('icons/icon128.png'),
          title: t(`NeuroTab ${u.latest} disponível`),
          message: t('Uma nova versão foi lançada. Veja as novidades e baixe.'),
          buttons: [{ title: t('⬇ Baixar') }, { title: t('📄 Ver novidades') }],
        });
        toTray('updates', { title: t(`NeuroTab ${u.latest} disponível`), text: t('Uma nova versão foi lançada. Veja as novidades e baixe.'), url: u.url || 'https://github.com/mpjbiologo/NeuroTab/releases/latest' });
        await chrome.storage.local.set({ [UPDATE_KEY]: { ...u, notifiedVersion: u.latest } });
      }
    } else if (await chrome.action.getBadgeText({}) === 'NEW') {
      await chrome.action.setBadgeText({ text: '' });
      noticesBadge();
    }
  } catch (e) {
    console.warn('NeuroTab: verificação de atualização falhou', e);
  }
}

// ---------- Recados do desenvolvedor (0.9.8.5) ----------
// "!" no ícone da extensão quando há recado; clicar no ícone mostra o recado no topo da janelinha.
// Prioridade do selo: gravação (REC) e versão nova (NEW) vêm antes; o "●" da área de transferência vem depois.
async function noticesBadge() {
  try {
    const { settings } = await loadData();
    const tr = (await chrome.storage.local.get('nt_tour')).nt_tour;
    const n = noticesDue(await loadNotices(), settings.notices, { version: chrome.runtime.getManifest().version, tourDone: !(tr?.auto && !tr?.newtab) }).length;
    const cur = await chrome.action.getBadgeText({});
    if (n && (cur === '' || cur === '●' || cur === '!')) {
      await chrome.action.setBadgeBackgroundColor({ color: '#e0a030' });
      await chrome.action.setBadgeText({ text: '!' });
      await chrome.action.setTitle({ title: t('NeuroTab · recado do desenvolvedor') });
    } else if (!n && cur === '!') {
      await chrome.action.setBadgeText({ text: '' });
      await chrome.action.setTitle({ title: 'NeuroTab' });
      syncClipboard().catch(() => {}); // devolve o ● se a área de transferência está sendo acompanhada
    }
  } catch { /* sem ícone de ação */ }
}
async function runNotices({ force = false } = {}) {
  const { settings } = await loadData();
  const got = await refreshRemote(await loadNotices(), settings.notices, { force });
  // a busca leva tempo: grava só a parte do site sobre o estado atual (um clique feito nesse meio-tempo não se perde)
  const st = await loadNotices();
  st.remote = got.remote;
  await saveNotices(st);
  await noticesBadge();
  return st;
}
chrome.storage.onChanged.addListener((c, area) => {
  if (area === 'local' && (c[NOTICES_KEY] || c.nt_tour || c.nt_data)) noticesBadge();
});

// ---------- Área de transferência (#51) ----------
const CLIP_SCRIPT = 'nt-clip';
const CLIP_SITES = ['https://*/*'];
const hasClipRead = () => chrome.permissions.contains({ permissions: ['clipboardRead'] }).catch(() => false);

async function clipBadge(on) {
  try {
    const cur = await chrome.action.getBadgeText({});
    if (cur === 'NEW' || cur === '!') return; // versão nova e recado do desenvolvedor têm prioridade
    if (on) {
      await chrome.action.setBadgeBackgroundColor({ color: '#22b8c9' });
      await chrome.action.setBadgeText({ text: '●' });
      await chrome.action.setTitle({ title: t('NeuroTab · acompanhando a área de transferência') });
    } else if (cur === '●') {
      await chrome.action.setBadgeText({ text: '' });
      await chrome.action.setTitle({ title: 'NeuroTab' });
    }
  } catch { /* sem ícone de ação */ }
}

/** Liga ou desliga cada nível conforme a configuração e as permissões concedidas. */
async function syncClipboard({ injectOpenTabs = false } = {}) {
  const cfg = await clipConfig();
  // nível 2: captura nos sites
  let sitesOn = false;
  try {
    sitesOn = cfg.sites && !cfg.paused && (await chrome.permissions.contains({ origins: CLIP_SITES }));
    const reg = await chrome.scripting.getRegisteredContentScripts({ ids: [CLIP_SCRIPT] });
    if (sitesOn && !reg.length) {
      const def = { id: CLIP_SCRIPT, matches: CLIP_SITES, js: ['src/clip-content.js'], runAt: 'document_start', allFrames: true };
      await chrome.scripting.registerContentScripts([{ ...def, persistAcrossSessions: true }]).catch(() => chrome.scripting.registerContentScripts([def]));
    }
    if (!sitesOn && reg.length) await chrome.scripting.unregisterContentScripts({ ids: [CLIP_SCRIPT] });
    if (sitesOn && injectOpenTabs) {
      // abas já abertas passam a capturar sem precisar recarregar
      for (const tab of await chrome.tabs.query({ url: CLIP_SITES })) {
        if (!tab.incognito) chrome.scripting.executeScript({ target: { tabId: tab.id, allFrames: true }, files: ['src/clip-content.js'] }).catch(() => {});
      }
    }
  } catch (e) {
    console.warn('NeuroTab: captura nos sites', e);
  }
  // nível 3: acompanhamento contínuo (Chrome/Edge)
  const monitorOn = !!(cfg.monitor && !cfg.paused && chrome.offscreen && (await hasClipRead()));
  if (monitorOn) {
    await ensureOffscreen({ clipboard: true });
    await chrome.runtime.sendMessage({ target: 'offscreen', type: 'clip-start' }).catch(() => {});
    chrome.alarms.create('clipwatch', { periodInMinutes: 1 }); // reabre o documento se o navegador o fechar
  } else {
    chrome.alarms.clear('clipwatch');
    if (await offscreenExists()) await chrome.runtime.sendMessage({ target: 'offscreen', type: 'clip-stop' }).catch(() => {});
  }
  await clipBadge(monitorOn || sitesOn);
}

// ---------- Compartilhar com outros aparelhos (0.7.7.2) ----------
let ponte = null; // conexão com a NeuroTab Ponte (rede local)
let lanSent = new Set(); // ids já entregues à Ponte nesta conexão (ela guarda só na memória)
const lanTransport = { images: true, async send(p) {
  if (!ponte) throw new Error('A Ponte não está conectada.');
  if (lanSent.has(p.id)) return {};
  ponte.postMessage({ type: 'item', payload: p });
  lanSent.add(p.id);
  return {};
} };

// ---------- Do computador para o celular (0.9.7.1, #93) ----------
/** "📱 Enviar para o celular": guarda na caixa de saída (a Ponte só guarda na memória) e entrega à Ponte. */
async function sendToPhone(what) {
  const share = shareConfig(await clipConfig());
  if (!share.enabled || !share.lan.on) throw new Error(t('Ligue a página do celular em Configurações → Celular e o app NeuroTab Connect.'));
  if (share.direction === 'receive') throw new Error(t('Em Configurações → Celular, o sentido está como "só receber".'));
  const p = pushPayload(what, await shareMe(share));
  if (!p) throw new Error(t('Nada para enviar.'));
  const out = keepOut([p, ...((await chrome.storage.local.get(PHONE_OUT_KEY))[PHONE_OUT_KEY] || [])]);
  await chrome.storage.local.set({ [PHONE_OUT_KEY]: out });
  if (!ponte) throw new Error(t('A Ponte não está aberta agora. O celular recebe quando ela abrir.'));
  ponte.postMessage({ type: 'item', payload: p });
  lanSent.add(p.id);
  return p;
}
async function mirrorPhoneOut() {
  if (!ponte) return;
  const list = keepOut((await chrome.storage.local.get(PHONE_OUT_KEY))[PHONE_OUT_KEY] || []);
  for (const p of [...list].reverse()) {
    if (lanSent.has(p.id)) continue;
    ponte.postMessage({ type: 'item', payload: p });
    lanSent.add(p.id);
  }
}

/** Lembretes e compromissos dos próximos dias, para o app agendar no celular (manda só quando a lista muda). */
let alertsSent = '';
let phoneAlertsTimer = null;
function schedulePhoneAlerts() { clearTimeout(phoneAlertsTimer); phoneAlertsTimer = setTimeout(() => pushPhoneAlerts().catch((e) => console.warn('NeuroTab: lembretes no celular', e)), 800); }
async function pushPhoneAlerts({ force = false } = {}) {
  if (!ponte) return;
  const { settings } = await loadData();
  let alerts = [];
  if (sanitizePhoneApp(settings.phoneApp).alerts) {
    const now = Date.now();
    const occurrences = eventsBetween(await loadCalendar(), now - 864e5, now + 8 * 864e5);
    alerts = phoneAlerts({ items: await loadItems(), occurrences, now, titleOf: displayTitle, locale: settings.lang === 'en' ? 'en-US' : settings.lang === 'es' ? 'es' : 'pt-BR' });
  }
  const sig = alertsSig(alerts);
  if (!force && sig === alertsSent) return;
  ponte.postMessage({ type: 'alerts', payload: { alerts } });
  alertsSent = sig;
}

// ---------- Notificações e ligações do celular (0.9.7.2, #93) ----------
// O conteúdo fica só na sessão do navegador. Uma fila serializa as mensagens (chegam várias juntas).
const ICON = () => chrome.runtime.getURL('icons/icon128.png');
const nidOf = (key) => { let x = 0; for (const c of String(key)) x = (x * 31 + c.charCodeAt(0)) | 0; return 'nt-pn:' + (x >>> 0).toString(36); };
let phoneQ = Promise.resolve();
function onPhone(msg) { phoneQ = phoneQ.then(() => handlePhone(msg)).catch((e) => console.warn('NeuroTab: celular', e)); }
async function handlePhone(msg) {
  const cur = (await chrome.storage.session.get(PHONE_NOTIF_KEY))[PHONE_NOTIF_KEY];
  const { state, effect } = applyPhone(cur, msg);
  await chrome.storage.session.set({ [PHONE_NOTIF_KEY]: state });
  if (!effect) return;
  const where = state.device?.name ? ` · ${state.device.name}` : '';
  if (effect.type === 'ring') {
    notify('nt-call', {
      type: 'basic', iconUrl: ICON(), title: `📞 ${effect.call.name}`, message: t('Ligando no seu celular') + where,
      contextMessage: t('A voz fica no celular.'), buttons: effect.call.canAnswer ? [{ title: t('📞 Atender') }, { title: t('✕ Recusar') }] : [],
      requireInteraction: true, priority: 2,
    });
  } else if (effect.type === 'unring') chrome.notifications.clear('nt-call');
  else if (effect.type === 'removed') chrome.notifications.clear(nidOf(effect.key));
  else if (effect.type === 'error') notify('nt-pn-err', { type: 'basic', iconUrl: ICON(), title: t('📱 O celular não conseguiu'), message: effect.error || t('Tente de novo no celular.') });
  else if (effect.type === 'notif') {
    const { settings } = await loadData();
    if (!sanitizePhoneApp(settings.phoneApp).desk) return;
    const n = effect.notif;
    const nid = nidOf(n.key);
    const map = (await chrome.storage.session.get('nt_phone_nids')).nt_phone_nids || {};
    map[nid] = n.key;
    await chrome.storage.session.set({ nt_phone_nids: Object.fromEntries(Object.entries(map).slice(-80)) });
    notify(nid, {
      type: 'basic', iconUrl: n.icon || ICON(), title: n.title || n.app, message: n.text.slice(0, 300), contextMessage: `📱 ${n.app}${where}`,
      buttons: [{ title: t('Dispensar no celular') }], priority: 0, silent: false,
    });
  }
}

/** Manda um comando ao celular pela Ponte (responder, dispensar, atender, recusar, encerrar, sincronizar). */
async function sendPhoneCmd(action, opts = {}) {
  if (!ponte) throw new Error(t('A NeuroTab Ponte não está aberta. Ligue a página do celular em Configurações → Celular.'));
  const state = (await chrome.storage.session.get(PHONE_NOTIF_KEY))[PHONE_NOTIF_KEY];
  const cmd = phoneCmd(action, { to: opts.to ?? (action === 'sync' ? '' : state?.device?.id || ''), ...opts });
  if (!cmd) throw new Error(t('Comando inválido.'));
  ponte.postMessage({ type: 'cmd', payload: cmd });
  return cmd;
}

/** Opcional: o que o celular mandou para a área de transferência entra direto na do computador. */
async function copyFromPhone(p) {
  const { settings } = await loadData();
  if (!sanitizePhoneApp(settings.phoneApp).autoCopy || !p?.text || p.image) return;
  if (!(await chrome.permissions.contains({ permissions: ['clipboardWrite'] }).catch(() => false))) return;
  try {
    if (globalThis.chrome?.offscreen) {
      await ensureOffscreen({ clipboard: true });
      await chrome.runtime.sendMessage({ target: 'offscreen', type: 'clip-write', text: p.text });
    } else await navigator.clipboard.writeText(p.text); // Firefox: o fundo da extensão tem página
  } catch (e) { console.warn('NeuroTab: copiar o que veio do celular', e); }
}

/** O celular vê a área de transferência deste computador (0.9.2.4): manda à Ponte o que ela ainda não tem. */
async function mirrorLan() {
  if (!ponte) return;
  const share = shareConfig(await clipConfig());
  const items = lanMirrorItems(await loadClips(), share);
  if (!items.length) return;
  const who = await shareMe(share);
  for (const it of items) {
    if (lanSent.has(it.id)) continue;
    ponte.postMessage({ type: 'item', payload: toPayload(it, who) });
    lanSent.add(it.id);
  }
}

/** As 20 mídias mais recentes (e as mandadas com 📤) aparecem sozinhas no celular da rede local (0.9.3.2). */
let lanMediaSent = new Set();
let mirroringMedia = null;
function mirrorLanMedia() {
  if (!mirroringMedia) mirroringMedia = (async () => {
    if (!ponte) return;
    const share = shareConfig(await clipConfig());
    if (!share.lan.mirror || share.lan.media === false || share.direction === 'receive') return;
    for (const { sig, msgs } of await lanMediaMessages(share, lanMediaSent)) {
      if (!ponte) return;
      for (const m of msgs) ponte.postMessage(m);
      lanMediaSent.add(sig);
    }
  })().catch((e) => console.warn('NeuroTab: mídias na rede local', e)).finally(() => { mirroringMedia = null; });
  return mirroringMedia;
}
let mediaMirrorTimer = null;
function scheduleMediaMirror() { clearTimeout(mediaMirrorTimer); mediaMirrorTimer = setTimeout(() => mirrorLanMedia(), 1500); }

setMediaReceiver((p, via) => receiveMedia(p, via));

/** Lixeiras (0.9.3.4): o que passou de 30 dias sai de vez, em todos os módulos. */
async function pruneAllTrash() {
  await Promise.allSettled([purgeOldTrash(), pruneCaptureTrash(), pruneInboxTrash(), pruneCalendarTrash(), pruneLinksTrash(), pruneClips()]);
}

let ponteOn = ''; // assinatura do que a Ponte aberta está usando (código, porta, endereço, senha)
async function syncPonte() {
  const share = shareConfig(await clipConfig());
  const allowed = await chrome.permissions.contains({ permissions: ['nativeMessaging'] }).catch(() => false);
  if (!(share.enabled && share.lan.on && allowed && share.lan.token)) {
    // 0.9.7.9: "bye" avisa a Ponte da bandeja que a pessoa desligou (fecha a página do celular de lá também)
    if (ponte) { const old = ponte; ponte = null; try { old.postMessage({ type: 'bye' }); } catch { /* já fechou */ } setTimeout(() => { try { old.disconnect(); } catch { /* já fechou */ } }, 400); }
    await patchState('lan', { status: 'off', urls: [], addrs: [] });
    return;
  }
  const sig = ponteSig(share);
  if (ponte && sig === ponteOn) return;
  if (ponte) { ponte.disconnect(); ponte = null; } // mudou o código, a porta, o endereço ou a senha: reabre
  ponteOn = sig;
  try {
    ponte = chrome.runtime.connectNative(NATIVE_HOST);
    lanSent = new Set();
    lanMediaSent = new Set();
  } catch (e) {
    await patchState('lan', { status: 'off', error: String(e.message || e) });
    return;
  }
  ponte.onMessage.addListener(async (m) => {
    if (m?.type === 'ready') {
      if (share.lan.pass.on && !m.auth) {
        // Ponte antiga: não sabe de senha. Melhor não abrir do que abrir sem a senha que a pessoa pediu.
        ponte?.disconnect(); ponte = null; ponteOn = '';
        await patchState('lan', { status: 'off', urls: [], addrs: [], error: 'Atualize a NeuroTab Ponte para usar a senha (a versão instalada não sabe de senha).' });
        return;
      }
      await patchState('lan', { status: 'on', urls: (m.urls || []).slice(0, 8), addrs: (m.addrs || []).slice(0, 8), port: m.port, version: m.version || '', auth: !!m.auth, bind: share.lan.mode === 'manual' ? share.lan.bind : '', error: '' });
      await mirrorLan().catch((e) => console.warn('NeuroTab: rede local', e));
      await mirrorPhoneOut().catch(() => {});
      await pushPhoneAlerts({ force: true }).catch(() => {});
      sendPhoneCmd('sync').catch(() => {}); // o celular manda o que está aberto agora
      await mirrorLanMedia();
    }
    if (m?.type === 'phone') { onPhone(m.payload); return; } // notificações e ligações do celular (0.9.7.2)
    if (m?.type === 'ask') { // NeuroTab Connect (0.9.6): a Ponte espera a resposta (ex.: gastos lançados)
      const payload = await answerAsk(m.payload).catch((e) => ({ done: [], error: String(e.message || e) }));
      try { ponte?.postMessage({ type: 'answer', id: m.id, payload }); } catch { /* Ponte fechou */ }
      return;
    }
    if (m?.type === 'incoming' && m.payload?.dest === 'brain') { await toBrain(m.payload).catch(() => null); return; }
    if (m?.type === 'incoming') { const id = m.payload?.id; if (id) lanSent.add(String(id)); }
    if (m?.type === 'incoming' && m.payload?.kind === 'media') {
      // foto ou vídeo do celular: a Ponte já gravou em Downloads/NeuroTab/Do celular
      if (canReceive(shareConfig(await clipConfig()))) await receiveMedia(m.payload, 'Rede local', { path: String(m.path || '') });
      return;
    }
    if (m?.type === 'incoming' && canReceive(shareConfig(await clipConfig()))) {
      const got = await receivePayload(cleanPayload(m.payload), 'Rede local');
      if (got) await copyFromPhone(m.payload);
    }
    if (m?.type === 'error') await patchState('lan', { error: String(m.message || '') });
  });
  const me = ponte;
  ponte.onDisconnect.addListener(async () => {
    const err = chrome.runtime.lastError?.message || '';
    if (ponte !== me) return; // já foi trocada por uma nova
    ponte = null;
    ponteOn = '';
    await patchState('lan', { status: 'off', urls: [], addrs: [], error: /not found|no such native|not registered/i.test(err) ? 'A NeuroTab Ponte não está instalada neste computador.' : err || 'A Ponte foi fechada.' });
  });
  const who = await shareMe(share);
  ponte.postMessage({
    type: 'hello', token: share.lan.token, port: share.lan.port, name: who.name, deviceId: who.id, connect: true,
    ...(share.lan.mode === 'manual' && share.lan.bind ? { bind: share.lan.bind } : {}),
    ...(share.lan.pass.on ? { passSalt: share.lan.pass.salt, passKey: share.lan.pass.key } : {}),
  });
}

async function syncShareAlarm() {
  const share = shareConfig(await clipConfig());
  if (share.enabled && share.lan.on) chrome.alarms.create('clipshare', { periodInMinutes: 1 });
  else chrome.alarms.clear('clipshare');
}

let dispatchTimer = null;
function scheduleDispatch() {
  clearTimeout(dispatchTimer);
  dispatchTimer = setTimeout(() => {
    dispatchShares({ lan: ponte ? lanTransport : null }).catch((e) => console.warn('NeuroTab: compartilhar', e));
    mirrorLan().catch((e) => console.warn('NeuroTab: rede local', e));
  }, 400);
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab?.url?.startsWith('http')) return;
  if (msg?.type === 'snip') {
    // botão ✂️ do popup (o clique no ícone deu o activeTab da aba atual)
    chrome.tabs.query({ active: true, lastFocusedWindow: true }).then(([tab]) => startSnip(tab, { full: !!msg.full }))
      .then((r) => reply(r), (e) => { reply({ ok: false, error: e.message }); });
    return true;
  }
  if (msg?.type === 'clipshare:sync') { Promise.all([syncPonte(), syncShareAlarm()]).then(() => reply({ ok: true })); return true; }
  if (msg?.type === 'phone:cmd') { // widget 📱 Celular
    sendPhoneCmd(String(msg.action || ''), { key: msg.key || '', text: msg.text || '' }).then((c) => reply({ ok: true, id: c.id }), (e) => reply({ ok: false, error: e.message }));
    return true;
  }
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'clip:copy') {
    // do content script, numa aba normal (nunca anônima)
    if (!sender.tab || sender.tab.incognito || sender.id !== chrome.runtime.id) return;
    clipConfig().then((cfg) => {
      if (!cfg.sites || cfg.paused) return;
      return addClip({ text: msg.text, via: 'site', source: { url: sender.url || sender.tab.url || msg.url, title: sender.tab.title || msg.title } });
    }).catch((e) => console.warn('NeuroTab: área de transferência', e));
  }
  if (msg?.type === 'clip:monitor') {
    // só do documento oculto da própria extensão
    if (sender.tab || sender.id !== chrome.runtime.id || !String(sender.url || '').includes('/src/offscreen.html')) return;
    clipConfig().then((cfg) => {
      if (!cfg.monitor || cfg.paused) return;
      return addClip({ text: msg.text || '', image: msg.image || null, via: 'monitor' });
    }).catch((e) => console.warn('NeuroTab: área de transferência', e));
  }
});
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local') return;
  if (changes[CLIP_CFG_KEY]) {
    const before = changes[CLIP_CFG_KEY].oldValue || {};
    const after = changes[CLIP_CFG_KEY].newValue || {};
    syncClipboard({ injectOpenTabs: after.sites && !before.sites }).catch(() => {});
    if (JSON.stringify(before.share || {}) !== JSON.stringify(after.share || {})) { syncPonte().then(() => mirrorLan()).then(() => mirrorLanMedia()).catch(() => {}); syncShareAlarm().catch(() => {}); }
  }
  if (changes[CLIP_KEY]) scheduleDispatch();
  if (changes[BRAIN_KEY] && ponte) scheduleMediaMirror();
});
chrome.permissions.onAdded?.addListener(() => { syncClipboard().catch(() => {}); syncMailAlarm().catch(() => {}); syncNetAlarm().catch(() => {}); });
chrome.permissions.onRemoved?.addListener(() => { syncClipboard().catch(() => {}); syncMailAlarm().catch(() => {}); syncNetAlarm().catch(() => {}); });

// ---------- E-mail (#20) ----------
async function syncMailAlarm() {
  const cfg = await mailConfig();
  const ok = cfg.enabled && (await chrome.permissions.contains({ origins: [GMAIL_ORIGIN] }).catch(() => false));
  if (ok) chrome.alarms.create('mail', { delayInMinutes: 0.5, periodInMinutes: Math.max(1, +cfg.interval || 5) });
  else chrome.alarms.clear('mail');
}
async function runMailCheck(opts = {}) {
  const { fresh, cfg } = await checkMail(opts);
  const notes = notificationsFor(fresh, cfg);
  if (!notes.length) return fresh.length;
  const links = (await chrome.storage.session.get('nt_mail_links')).nt_mail_links || {};
  for (const n of notes) {
    links[n.id] = n.url;
    notify(n.id, { type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'), title: t(n.title), message: n.message, contextMessage: n.context || '', priority: 0 });
  }
  await chrome.storage.session.set({ nt_mail_links: Object.fromEntries(Object.entries(links).slice(-50)) });
  return fresh.length;
}
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg?.type !== 'mail:check' || sender.id !== chrome.runtime.id || sender.tab?.url?.startsWith('http')) return;
  runMailCheck({ rediscover: !!msg.rediscover }).then((n) => reply({ fresh: n }), (e) => reply({ error: e.message }));
  return true;
});
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== 'local' || !changes[MAIL_CFG_KEY]) return;
  const a = changes[MAIL_CFG_KEY].oldValue || {};
  const b = changes[MAIL_CFG_KEY].newValue || {};
  if (a.enabled !== b.enabled || a.interval !== b.interval) syncMailAlarm().catch(() => {});
});

// ---------- Salvar mídia pela nova aba (Captura rápida, botão Resumir) ----------
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (sender.id !== chrome.runtime.id || sender.tab?.url?.startsWith('http')) return;
  if (msg?.type === 'media:save' && (Number.isInteger(msg.tabId) || /^https?:\/\//.test(msg.url || ''))) {
    (Number.isInteger(msg.tabId) ? saveMedia({ tab: { id: msg.tabId } }) : saveMedia({ url: String(msg.url || '') })).then((r) => { autoDownload(r, Number.isInteger(msg.tabId) ? msg.tabId : null).catch(() => {}); return r; }).then((r) => reply({ id: r.item?.id, existed: r.existed, pending: r.pending, status: r.item?.media?.status, error: r.item?.media?.error }), (e) => reply({ error: e.message }));
    return true;
  }
  if (msg?.type === 'media:download' && typeof msg.id === 'string') {
    downloadMedia(msg.id, { via: msg.via === 'ponte' ? 'ponte' : null, tabId: Number.isInteger(msg.tabId) ? msg.tabId : null, what: ['audio', 'photos'].includes(msg.what) ? msg.what : 'video' }).then(reply, (e) => reply({ error: e.message }));
    return true;
  }
  // 📤 Mandar para o celular (0.9.3.2)
  if (msg?.type === 'media:share' && ['post', 'image'].includes(msg.kind) && typeof msg.id === 'string') {
    shareMedia(msg.kind, msg.id, { lan: ponte ? mirrorLanMedia : null }).then(reply, (e) => reply({ error: e.message }));
    return true;
  }
  // 📥 Do celular: mostrar na pasta, tirar da lista
  if (msg?.type === 'media:inbox-remove' && typeof msg.id === 'string') { removeInbox(msg.id).then(() => reply({ ok: true })); return true; }
  if (msg?.type === 'media:reveal-path' && typeof msg.path === 'string') {
    ponteDl('reveal', { path: msg.path, open: !!msg.open }).then(() => reply({ ok: true }), (e) => reply({ error: e.message }));
    return true;
  }
  if (msg?.type === 'media:download-cancel') { reply({ ok: cancelDownload(String(msg.key || msg.id || '')) }); return; }
  if (msg?.type === 'media:reveal') {
    revealDownload(String(msg.id || ''), { open: !!msg.open, what: ['audio', 'photos'].includes(msg.what) ? msg.what : 'video' }).then(reply, (e) => reply({ error: e.message }));
    return true;
  }
  if (msg?.type === 'media:summarize') {
    summarizeMedia(String(msg.id || ''), { allowCloud: !!msg.allowCloud, allowCloudReserve: !!msg.allowCloudReserve, override: msg.override?.server ? { server: String(msg.override.server), model: String(msg.override.model || '') } : null }).then(reply, (e) => reply({ error: e.message }));
    return true;
  }
});

// ---------- Monitor de travadas em segundo plano (widget Rede, #52) ----------
// Só quando a pessoa liga "vigiar também com a nova aba fechada": 3 pedidos mínimos por minuto.
async function netSettings() { return sanitizeNet((await loadData()).settings.net); }
async function syncNetAlarm() {
  const n = await netSettings();
  const ok = n.monitor.on && n.monitor.background && (await chrome.permissions.contains({ origins: [originOf(serverBase(n))] }).catch(() => false));
  if (ok) chrome.alarms.create('netmon', { delayInMinutes: 1, periodInMinutes: 1 });
  else chrome.alarms.clear('netmon');
}
async function runNetMonitor() {
  const n = await netSettings();
  if (!n.monitor.on || !n.monitor.background) return syncNetAlarm();
  const samples = await measureLatency({ url: `${serverBase(n)}/__down?bytes=0`, count: 3, gap: 300 });
  const ok = samples.filter(Number.isFinite);
  const s = { t: Date.now(), ms: ok.length ? median(ok) : null, bg: 1 };
  const store = sanitizeStore((await chrome.storage.local.get(NET_KEY))[NET_KEY]);
  store.samples.push(s);
  store.samples = store.samples.slice(-SAMPLES_MAX);
  await chrome.storage.local.set({ [NET_KEY]: store });
  const lag = !Number.isFinite(s.ms) || s.ms > n.monitor.lagMs;
  if (!lag || !n.monitor.notify) return;
  const { nt_net_notified: last = 0 } = await chrome.storage.session.get('nt_net_notified');
  if (Date.now() - last < 10 * 60e3) return;
  await chrome.storage.session.set({ nt_net_notified: Date.now() });
  notify('net:lag', {
    type: 'basic', iconUrl: chrome.runtime.getURL('icons/icon128.png'),
    title: t('Sua internet travou'),
    message: Number.isFinite(s.ms) ? `${t('Latência de')} ${Math.round(s.ms)} ms (${t('limite')}: ${n.monitor.lagMs} ms).` : t('Sem resposta do servidor de teste.'),
  });
}
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'net:monitor' && sender.id === chrome.runtime.id) syncNetAlarm().catch(() => {});
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local' || !changes[DATA_KEY]) return;
  const a = changes[DATA_KEY].oldValue?.settings?.net?.monitor || {};
  const b = changes[DATA_KEY].newValue?.settings?.net?.monitor || {};
  if (a.on !== b.on || a.background !== b.background) syncNetAlarm().catch(() => {});
});

// ---------- Eventos ----------
function setupPeriodic() {
  chrome.alarms.create('update-check', { delayInMinutes: 1, periodInMinutes: 12 * 60 });
  chrome.alarms.create('notices', { delayInMinutes: 2, periodInMinutes: 6 * 60 }); // recados do site (a busca em si respeita 20 h)
  chrome.alarms.create('daily', { delayInMinutes: 2, periodInMinutes: 24 * 60 });
  chrome.alarms.create('calfeeds', { delayInMinutes: 3, periodInMinutes: GOOGLE_REFRESH_MIN }); // agendas por link (30 min) e do Google (10 min)
  chrome.alarms.create('calsync', { delayInMinutes: 5, periodInMinutes: 6 * 60 }); // avisos das próximas 48 h
  chrome.alarms.create('ntsync', { delayInMinutes: 1, periodInMinutes: 5 }); // sincronização entre aparelhos
  chrome.alarms.create('clipprune', { delayInMinutes: 10, periodInMinutes: 30 }); // prazo dos itens copiados
  chrome.alarms.create('pilot', { delayInMinutes: 4, periodInMinutes: 60 }); // NeuroPilot: urgente, no máximo 1 aviso por dia (só se ligado)
  chrome.alarms.create('finbills', { delayInMinutes: 2, periodInMinutes: 60 }); // contas a pagar (finanças, #66)
  chrome.alarms.create('parcels', { delayInMinutes: 3, periodInMinutes: 30 }); // encomendas (0.9.8.1): cada uma no máximo a cada X horas
  chrome.alarms.create('dhalerts', { delayInMinutes: 3, periodInMinutes: 30 }); // alertas de cotações e clima (#71); o hub respeita a cota
  chrome.alarms.create('civilalerts', { delayInMinutes: 2, periodInMinutes: 15 }); // Defesa Civil e INMET (só faz algo se ligado)
}

chrome.runtime.onInstalled.addListener(async (details) => {
  loadData().then(async (d) => { if (await migrateBrapiToken(d)) await saveData(d); }).catch(() => {});
  rebuildMenus();
  syncAlarms();
  syncCalAlarms();
  syncClock();
  setupPeriodic();
  syncClipboard().catch(() => {});
  syncPonte().catch(() => {});
  migrateShareLanOnly().catch(() => {}).then(() => syncShareAlarm()).catch(() => {});
  syncMailAlarm().catch(() => {});
  syncNetAlarm().catch(() => {});
  // primeira vez: boas-vindas e "Montar meu layout" (0.9.4.3)
  // Tour (0.9.7.9): abre sozinho para quem instalou agora; quem já usava recebe só um convite
  const tourNow = (await chrome.storage.local.get('nt_tour')).nt_tour;
  if (!tourNow) await chrome.storage.local.set({ nt_tour: details.reason === 'install' ? { auto: true } : { invite: true } });
  if (details.reason === 'install' && !(await chrome.storage.local.get('nt_onboarded')).nt_onboarded) {
    chrome.tabs.create({ url: chrome.runtime.getURL('src/welcome.html') }).catch(() => {});
  }
  if (details.reason === 'update') {
    await chrome.storage.local.set({ [WHATSNEW_KEY]: chrome.runtime.getManifest().version });
    await chrome.action.setBadgeText({ text: '' });
  }
  // recados (0.9.8.5): quem instalou agora espera 3 dias; quem já usava pode ver já
  const ns = await loadNotices();
  if (!ns.firstSeen) await saveNotices(noticesTouch(ns, details.reason === 'install' ? Date.now() : Date.now() - GRACE));
  runNotices().catch(() => {});
});
chrome.runtime.onStartup.addListener(async () => {
  noticesBadge();
  rebuildMenus(); syncAlarms(); syncCalAlarms(); syncClock(); setupPeriodic(); scheduleSync(5000);
  // "apagar quando o computador desligar": o navegador abriu de novo, o histórico (menos os fixados) começa vazio
  await pruneClips({ startup: true }).catch(() => {});
  syncClipboard().catch(() => {});
  syncPonte().catch(() => {});
  migrateShareLanOnly().catch(() => {}).then(() => syncShareAlarm()).catch(() => {});
  syncMailAlarm().catch(() => {});
  syncNetAlarm().catch(() => {});
});

// Comando de teclado global: abrir a NeuroTab ouvindo um comando de voz.
chrome.commands.onCommand.addListener(async (cmd, tab) => {
  if (cmd === 'snip') {
    // ✂️ Recortar área (Alt+Shift+S): o atalho dá o activeTab da aba atual.
    const target = tab || (await chrome.tabs.query({ active: true, currentWindow: true }))[0];
    try { await startSnip(target, { full: false }); } catch (e) { flashBadge(target?.id, false, e.message); }
    return;
  }
  if (cmd !== 'voice-command') return;
  const url = chrome.runtime.getURL('src/newtab.html');
  const [cur] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (cur?.url?.startsWith(url) || cur?.url === 'chrome://newtab/' || cur?.url === 'edge://newtab/') {
    chrome.runtime.sendMessage({ type: 'startVoice' }).catch(() => {});
  } else {
    chrome.tabs.create({ url: url + '#voice' });
  }
});

let menuTimer;
let alarmTimer;
let calTimer;
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes[DATA_KEY]) {
    clearTimeout(menuTimer);
    menuTimer = setTimeout(rebuildMenus, 300);
    if (ponte) schedulePhoneAlerts(); // lembretes no celular ligados ou desligados
  }
  if (changes[BRAIN_KEY]) {
    clearTimeout(alarmTimer);
    alarmTimer = setTimeout(syncAlarms, 300);
  }
  if (changes[CK.alarms] || changes[CK.timer] || changes[CK.pomo]) syncClock();
  if (Date.now() > syncQuietUntil && WATCHED_KEYS.some((k) => changes[k])) scheduleSync();
  if (changes[CAL_KEY] || changes[CAL_CACHE_KEY]) {
    clearTimeout(calTimer);
    calTimer = setTimeout(syncCalAlarms, 500);
  }
});

// Mensagens da página/popup (ex.: organizar com IA em segundo plano).
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.target === 'offscreen') return false;
  if (msg?.type === 'stopSound') { stopSound().then(() => reply({ ok: true })); return true; }
  if (msg?.type === 'previewSound') { playSound(msg.kind, { loop: false }).then(() => reply({ ok: true })); return true; }
  if (msg?.type === 'grabImage') {
    // Pedido da janelinha de permissão (grant.html) quando o download direto falhou.
    grabAndSave(msg.src, msg.meta || {}, { tabId: msg.tabId, frameId: msg.frameId || 0, windowId: msg.windowId })
      .then((rec) => { flashBadge(msg.tabId, true); reply({ ok: true, id: rec?.id }); })
      .catch((e) => { flashBadge(msg.tabId, false, e?.message); reply({ ok: false, error: e?.message || String(e) }); });
    return true;
  }
  if (msg?.type === 'checkUpdate') {
    checkForUpdate()
      .then(async () => { await runUpdateCheck(); reply({ ok: true, u: (await chrome.storage.local.get(UPDATE_KEY))[UPDATE_KEY] }); })
      .catch((e) => reply({ ok: false, error: e.message }));
    return true;
  }
  if (msg?.type === 'enrich' && msg.id) {
    (async () => {
      try {
        const { settings } = await loadData();
        const it = (await loadItems()).find((x) => x.id === msg.id);
        if (it && isConfigured(settings, 'organize')) await updateItem(it.id, await enrich(settings, it));
        reply({ ok: true });
      } catch (e) {
        reply({ ok: false, error: e.message });
      }
    })();
    return true;
  }
  return false;
});
