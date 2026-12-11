// NeuroTab — o "!" dos recados do desenvolvedor na nova aba (0.9.8.5).
// Fica no topo da coluna de botões do canto (acima de ⚙ 🧩 🎙), também no Modo Clean.
// Só aparece quando há recado que pede atenção; o clique abre a janelinha com o(s) recado(s).
import { h, $, toast } from '../lib/ui.js';
import { t } from '../lib/i18n.js';
import { S } from './state.js';
import { NOTICES_KEY, loadNotices, saveNotices, due, act, touch } from '../lib/notices.js';
import { noticeCard } from '../lib/notices-ui.js';
import { tourState } from '../lib/tour.js';

const version = () => chrome.runtime.getManifest().version;
const tourDone = (tr) => !(tr?.auto && !tr?.newtab); // quem instalou agora: espera o tour da nova aba

let list = [];
let idx = 0;

let prefs = null; // configurações mais novas vindas de outra aba (Configurações)
async function compute() {
  let st = await loadNotices();
  if (!st.firstSeen) { st = touch(st); await saveNotices(st); }
  list = due(st, prefs || S.data.settings.notices, { version: version(), tourDone: tourDone(await tourState()) });
  return list;
}

function paintBtn() {
  const b = $('#noticeBtn');
  if (!b) return;
  b.hidden = !list.length;
  b.querySelector('.nb-n').textContent = list.length > 1 ? String(list.length) : '';
  b.setAttribute('aria-label', list.length > 1 ? `${t('Recados do desenvolvedor')}: ${list.length}` : t('Recado do desenvolvedor'));
  b.classList.toggle('important', list.some((n) => n.kind === 'important'));
}

function dialog() {
  let d = $('#noticeDlg');
  if (!d) {
    d = h('dialog', { id: 'noticeDlg', class: 'notice-dlg', 'aria-label': t('Recados do desenvolvedor') });
    // fechar (✕, Esc ou fora) vale "lembrar na próxima semana" para pedidos; novidades continuam até "Entendi"
    d.addEventListener('cancel', (e) => { e.preventDefault(); close('later'); });
    d.addEventListener('click', (e) => { if (e.target === d) close('later'); });
    document.body.append(d);
  }
  return d;
}

async function record(n, what) {
  const st = act(await loadNotices(), n.id, what);
  await saveNotices(st);
}

async function close(what) {
  const d = $('#noticeDlg');
  const n = list[idx];
  if (n && what === 'later' && n.kind === 'ask') await record(n, 'later');
  d?.close();
  await compute();
  paintBtn();
}

function paint() {
  const d = dialog();
  const n = list[idx];
  if (!n) { d.close(); return; }
  d.replaceChildren(
    h('button', { type: 'button', class: 'icon-btn notice-x', 'aria-label': t('Fechar'), onclick: () => close('later') }, '✕'),
    noticeCard(n, {
      version: version(), toast, index: idx, total: list.length,
      onNav: (dlt) => { idx = Math.max(0, Math.min(list.length - 1, idx + dlt)); paint(); },
      onAct: async (what) => {
        await record(n, what);
        if (what === 'never') toast(t('Pronto: este recado não aparece mais. Ele fica em Configurações → Privacidade e sistema → Atualizações.'));
        if (what === 'later') toast(t('Combinado: lembro na próxima semana.'));
        list.splice(idx, 1);
        idx = Math.min(idx, list.length - 1);
        if (list.length) paint(); else { d.close(); }
        paintBtn();
      },
    }));
  if (!d.open) d.showModal();
  d.querySelector('h2')?.focus?.();
}

export async function openNotices() {
  await compute();
  idx = 0;
  if (list.length) paint();
}

export function setupNotices() {
  const stack = $('#cornerStack');
  if (!stack || $('#noticeBtn')) return;
  const b = h('button', { id: 'noticeBtn', class: 'notice-fab', type: 'button', hidden: true, title: t('Recado do desenvolvedor'), onclick: openNotices },
    h('span', { class: 'nb-ic', 'aria-hidden': 'true' }, '!'), h('span', { class: 'nb-n', 'aria-hidden': 'true' }));
  stack.prepend(b);
  compute().then(paintBtn).catch(() => {});
  chrome.storage.onChanged.addListener((c, area) => {
    if (area !== 'local') return;
    if (c.nt_data?.newValue?.settings) prefs = c.nt_data.newValue.settings.notices;
    if (c[NOTICES_KEY] || c.nt_tour || c.nt_data) compute().then(paintBtn).catch(() => {});
  });
  // o ícone da extensão pode pedir para abrir os recados aqui (popup → "ver na nova aba")
  if (location.hash === '#recados') { history.replaceState(null, '', location.pathname); openNotices(); }
}
