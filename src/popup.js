// NeuroTab — popup do ícone: anotar a página, salvar trecho, adicionar atalho.
import { loadData, saveData, uid, hostOf, inspectFavicon, faviconUrl, ACTIVE_KEY } from './lib/store.js';
import { addItem, loadItems, displayTitle, relTime, parseReminder, TYPES } from './lib/brain.js';
import { isConfigured } from './lib/ai.js';
import { configureSpeech } from './lib/speech-engine.js';
import { applyLook } from './lib/theme.js';
import { startIconizer } from './lib/icons.js';
import { micButton, toLocalInput, fromLocalInput, h } from './lib/ui.js';
import { initI18n, t as tr } from './lib/i18n.js';
import { loadNotices, saveNotices, due, act, touch } from './lib/notices.js';
import { noticeCard } from './lib/notices-ui.js';
import { tourState } from './lib/tour.js';

const $ = (s) => document.querySelector(s);
let tab;
let data;

init();

async function init() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  data = await loadData();
  applyLook(data.settings);
  configureSpeech(data.settings, data.settings.voiceLang || navigator.language);
  initI18n(data.settings.lang);
  const url = tab?.url || '';
  const web = /^(https?|file):/i.test(url);
  $('#ptitle').textContent = tab?.title || 'Página';
  $('#phost').textContent = web ? hostOf(url) : 'Página interna do navegador';
  $('#fav').src = tab?.favIconUrl || (web ? faviconUrl(url) : '../icons/icon32.png');
  $('#micSlot').append(micButton($('#note'), { lang: data.settings.voiceLang }));
  setupTabAudio(web);
  startIconizer();
  showNotices().catch(() => {}); // recado do desenvolvedor no topo, quando há (0.9.8.5)

  // Grupos
  const r = await chrome.storage.local.get(ACTIVE_KEY);
  $('#group').replaceChildren(...data.groups.map((g) => new Option(`${g.icon} ${g.name}`, g.id)));
  if (data.groups.some((g) => g.id === r[ACTIVE_KEY])) $('#group').value = r[ACTIVE_KEY];
  const exists = data.links.some((l) => l.url === url);
  $('#already').hidden = !exists;
  if (!web) { $('#addShortcut').disabled = true; $('#savePage').disabled = true; $('#saveMedia').disabled = true; $('#grab').disabled = true; }

  // Seleção atual entra automaticamente como citação
  if (web) {
    const sel = await getSelection();
    if (sel) $('#note').value = `“${sel}”\n\n`;
  }
  $('#note').focus();
  $('#note').setSelectionRange($('#note').value.length, $('#note').value.length);

  await renderExisting();

  $('#grab').onclick = async () => {
    const sel = await getSelection();
    if (!sel) return flash('Selecione um texto na página primeiro');
    $('#note').value = `“${sel}”\n\n` + $('#note').value.replace(/^“[\s\S]*?”\n\n/, '');
    $('#note').focus();
  };
  $('#remind').onclick = () => {
    const w = $('#when');
    w.hidden = !w.hidden;
    if (!w.hidden && !w.value) w.value = toLocalInput(Date.now() + 3600e3);
  };
  $('#saveNote').onclick = saveNote;
  $('#note').addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) saveNote(); });
  $('#savePage').onclick = async () => {
    await capture({ type: 'page', title: tab.title, url, pageTitle: tab.title, source: 'popup' });
    flash('Página salva 🔖');
    renderExisting();
  };
  $('#saveMedia').onclick = async () => {
    $('#saveMedia').disabled = true;
    flash('Lendo e resumindo… 🎬');
    const r = await chrome.runtime.sendMessage({ type: 'media:save', tabId: tab.id }).catch((e) => ({ error: e.message }));
    $('#saveMedia').disabled = false;
    if (r?.error && !r.id) { flash('Não deu: ' + r.error); return; }
    flash(r.status === 'processado' ? 'Salvo com resumo 🎬' : r.existed ? 'Já estava salvo — atualizado 🎬' : 'Salvo 🎬 (resumo pendente)');
    renderExisting();
  };
  $('#addShortcut').onclick = async () => {
    const { favicon, color } = await inspectFavicon(url);
    data.links.push({ id: uid(), groupId: $('#group').value, title: (tab.title || hostOf(url)).slice(0, 80), url, color, favicon });
    await saveData(data);
    $('#already').hidden = false;
    flash('Atalho adicionado ✓');
  };
  $('#openTab').onclick = (e) => { e.preventDefault(); chrome.tabs.create({ url: chrome.runtime.getURL('src/newtab.html') }); window.close(); };
}

async function getSelection() {
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: () => String(window.getSelection() || '').trim() });
    return (res?.result || '').slice(0, 5000);
  } catch {
    return '';
  }
}

async function capture(p) {
  const it = await addItem(p);
  if (data.settings.ai.autoEnrich && isConfigured(data.settings, 'organize')) chrome.runtime.sendMessage({ type: 'enrich', id: it.id }).catch(() => {});
  return it;
}

async function saveNote() {
  const text = $('#note').value.trim();
  if (!text) return $('#note').focus();
  const url = /^(https?|file):/i.test(tab?.url || '') ? tab.url : '';
  const remindAt = $('#when').hidden ? parseReminder(text) : fromLocalInput($('#when').value);
  const isClip = /^“/.test(text) && text.replace(/^“[\s\S]*?”\s*/, '').length === 0;
  await capture({ type: remindAt ? 'task' : isClip ? 'clip' : 'note', text, url, pageTitle: url ? tab.title : '', remindAt, source: 'popup' });
  $('#note').value = '';
  $('#when').hidden = true;
  flash(remindAt ? 'Salvo com lembrete ⏰' : 'Anotação salva 🧠');
  renderExisting();
}

async function renderExisting() {
  const url = tab?.url;
  if (!url) return;
  const mine = (await loadItems()).filter((i) => i.url === url).slice(0, 10);
  $('#existing').hidden = !mine.length;
  $('#list').replaceChildren(...mine.map((it) => h('div', { class: 'li' },
    h('div', {}, `${TYPES[it.type]?.icon || '📝'} ${displayTitle(it)}`),
    h('small', {}, relTime(it.createdAt)))));
}

let t;
function flash(msg) {
  $('#msg').textContent = msg;
  clearTimeout(t);
  t = setTimeout(() => { $('#msg').textContent = ''; }, 2500);
}

// ✂️ Recortar área / página inteira (0.9.0, #37): o fundo tira a foto e mostra a camada de seleção na página.
for (const [id, full] of [['snip', false], ['snipFull', true]]) {
  document.getElementById(id)?.addEventListener('click', () => {
    chrome.runtime.sendMessage({ type: 'snip', full }).catch(() => {});
    setTimeout(() => window.close(), 150);
  });
}

// ---------- Fundo animado com o som desta aba (0.9.8.0, Chrome/Edge) ----------
async function setupTabAudio(web) {
  if (!globalThis.chrome?.offscreen || !web || data.settings.bgMode !== 'anim') return;
  const btn = $('#auTab');
  const msg = $('#auMsg');
  $('#auBar').hidden = false;
  const paint = async () => {
    const st = await chrome.runtime.sendMessage({ type: 'au:tab-status' }).catch(() => null);
    const here = st?.on && st.tabId === tab.id;
    btn.textContent = here ? tr('⏹ Parar de ouvir esta aba') : tr('🎵 Animar o fundo com o som desta aba');
    btn.dataset.on = here ? '1' : '';
    msg.textContent = st?.on && !here ? tr(`Ouvindo outra aba: ${st.title}`) : '';
  };
  await paint();
  btn.addEventListener('click', async () => {
    msg.textContent = '';
    try {
      if (btn.dataset.on) { await chrome.runtime.sendMessage({ type: 'au:tab-stop' }); await paint(); return; }
      if (!(await chrome.permissions.request({ permissions: ['tabCapture'] }))) { msg.textContent = tr('Sem a permissão, o fundo não ouve a aba.'); return; }
      const streamId = await chrome.tabCapture.getMediaStreamId({ targetTabId: tab.id });
      const r = await chrome.runtime.sendMessage({ type: 'au:tab-start', streamId, tabId: tab.id, title: tab.title });
      if (!r?.ok) throw new Error(r?.error || tr('Não deu para ouvir esta aba.'));
      const d = await loadData();
      if (d.settings.anim.audio.source !== 'tab') { d.settings.anim.audio.source = 'tab'; await saveData(d); }
      await paint();
      msg.textContent = tr('Pronto: abra uma nova aba para ver o fundo dançar.');
    } catch (e) {
      msg.textContent = e.message;
    }
  });
}


// ---------- Recados do desenvolvedor (0.9.8.5): o "!" no ícone abre o recado aqui no topo ----------
async function showNotices() {
  const box = $('#noticeBox');
  let st = await loadNotices();
  if (!st.firstSeen) { st = touch(st); await saveNotices(st); }
  const tr0 = await tourState();
  const list = due(st, data.settings.notices, { version: chrome.runtime.getManifest().version, tourDone: !(tr0?.auto && !tr0?.newtab) });
  let i = 0;
  const paint = () => {
    const n = list[i];
    box.hidden = !n;
    if (!n) { box.replaceChildren(); return; }
    box.replaceChildren(noticeCard(n, {
      version: chrome.runtime.getManifest().version, index: i, total: list.length,
      toast: flash,
      onNav: (d) => { i = Math.max(0, Math.min(list.length - 1, i + d)); paint(); },
      onAct: async (what) => {
        await saveNotices(act(await loadNotices(), n.id, what));
        list.splice(i, 1);
        i = Math.min(i, list.length - 1);
        paint();
      },
    }));
  };
  paint();
}
