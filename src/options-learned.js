// NeuroTab — Configurações → IA → O que a NeuroTab aprendeu (0.9.8.3, #137).
import { h } from './lib/ui.js';
import { t, LOCALE } from './lib/i18n.js';
import { LEARNED_KEY, loadLearned, updateLearned, correctionsTrend, VOICE_LABEL, VOICE_FIELD } from './lib/learned.js';

const $ = (s) => document.querySelector(s);
const TYPE = { note: 'Nota', task: 'Tarefa', idea: 'Ideia', clip: 'Trecho', page: 'Página' };
const day = (ts) => new Date(ts).toLocaleDateString(LOCALE, { day: '2-digit', month: '2-digit' });

export function setupLearned({ toast }) {
  const orgBox = $('#learnOrganize');
  if (!orgBox) return { paint() {} };
  const voiceBox = $('#learnVoice');

  const del = (area, key) => h('button', { class: 'btn sm', type: 'button', title: t('Esquecer'), 'aria-label': t('Esquecer'), onclick: async () => {
    await updateLearned((st) => { st[area] = st[area].filter((e) => (area === 'voice' ? e.norm : e.id + e.t) !== key); });
    paint();
  } }, '🗑');

  async function paint() {
    const st = await loadLearned();
    const tr = correctionsTrend(st);
    $('#learnTrend').textContent = `${t('Correções')}: ${tr.prev} ${t('no mês passado')} → ${tr.cur} ${t('neste mês')}. ${t('Se a IA está aprendendo, o número cai.')}`;
    orgBox.replaceChildren(...(st.organize.length ? st.organize.slice(0, 60).map((e) => h('div', { class: 'learn-row', 'data-learn': 'organize' },
      h('small', { class: 'muted' }, day(e.t)),
      h('span', {},
        e.ai.title || e.ai.tags.length ? h('s', { class: 'muted' }, [e.ai.title, e.ai.tags.map((x) => '#' + x).join(' ')].filter(Boolean).join(' · ')) : null,
        ' → ', h('b', {}, [e.user.title, e.user.tags.map((x) => '#' + x).join(' '), t(TYPE[e.user.type] || '')].filter(Boolean).join(' · '))),
      del('organize', e.id + e.t))) : [h('p', { class: 'muted small' }, t('Nada ainda. Quando você mudar o título, as tags ou o tipo que a IA sugeriu, aparece aqui.'))]));
    voiceBox.replaceChildren(...(st.voice.length ? st.voice.slice(0, 60).map((e) => h('div', { class: 'learn-row', 'data-learn': 'voice' },
      h('small', { class: 'muted' }, day(e.t)),
      h('span', {}, `“${e.phrase}” → `, h('b', {}, `${t(VOICE_LABEL[e.intent.action])}: ${e.intent[VOICE_FIELD[e.intent.action]]}`)),
      del('voice', e.norm))) : [h('p', { class: 'muted small' }, t('Nada ainda. Depois de um comando de voz, use "Não era isso" para ensinar.'))]));
  }

  $('#learnClear').addEventListener('click', async () => {
    if (!confirm(t('Apagar tudo o que a NeuroTab aprendeu com as suas correções?'))) return;
    await chrome.storage.local.remove(LEARNED_KEY);
    toast(t('Aprendizado apagado.'));
    paint();
  });
  chrome.storage.onChanged.addListener((c, area) => { if (area === 'local' && c[LEARNED_KEY]) paint(); });
  paint();
  return { paint };
}
