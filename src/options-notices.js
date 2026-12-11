// NeuroTab — Configurações → Privacidade e sistema → Atualizações → Recados do desenvolvedor (0.9.8.5).
// Lista todos os recados (lidos, adiados e escondidos) com "Ver de novo".
import { h } from './lib/ui.js';
import { t, LANG, LOCALE } from './lib/i18n.js';
import { NOTICES_KEY, loadNotices, saveNotices, allNotices, active, act, textOf } from './lib/notices.js';

export function setupNoticesOptions({ getData, toast }) {
  const box = document.getElementById('noticeList');
  if (!box) return;
  const day = (ts) => new Date(ts).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' });
  async function paint() {
    const st = await loadNotices();
    const now = Date.now();
    const version = chrome.runtime.getManifest().version;
    const list = allNotices(st, getData().settings.notices).filter((n) => active(n, { now, version }));
    box.replaceChildren(...(list.length ? list.map((n) => {
      const status = st.hidden[n.id] ? t('escondido') : st.snooze[n.id] > now ? `${t('volta em')} ${day(st.snooze[n.id])}` : st.read[n.id] ? `${t('lido em')} ${day(st.read[n.id])}` : t('ainda não lido');
      return h('div', { class: 'learn-row', 'data-notice': n.id },
        h('span', { 'aria-hidden': 'true' }, n.kind === 'important' ? '⚠️' : n.kind === 'ask' ? '🙏' : '✨'),
        h('span', {}, h('b', { class: 'no-tr' }, textOf(n, LANG).title), ' ', h('small', { class: 'muted' }, `· ${status}${n.remote ? ' · ' + t('do site') : ''}`)),
        h('button', { class: 'btn sm', type: 'button', onclick: async () => {
          await saveNotices(act(await loadNotices(), n.id, 'reset'));
          toast(t('Pronto: o "!" aparece de novo na nova aba.'));
        } }, t('Ver de novo')));
    }) : [h('p', { class: 'muted small' }, t('Nenhum recado no momento.'))]));
  }
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && (c[NOTICES_KEY] || c.nt_data)) paint(); });
  paint();
}
