// Widget: Estudar hoje (Modo Estudante, 0.9.5, #11): cards para revisar, meta do dia, sequência,
// próxima prova e o que o cronograma pede hoje. Abre a página do Modo Estudante.
import { h } from '../lib/ui.js';
import { t as tr } from '../lib/i18n.js';
import { STUDY_KEY, progress, today } from '../lib/study/model.js';
import { loadStudy } from '../lib/study/store.js';

const open = (hash = '') => chrome.tabs.create({ url: chrome.runtime.getURL(`src/study.html${hash ? `#${hash}` : ''}`) });

export default {
  id: 'study',
  title: 'Estudar hoje',
  icon: '🎓',
  description: 'Modo Estudante: flashcards para revisar hoje, meta do dia, sequência de dias e próxima prova.',
  defaultW: 4,
  mount(el, ctx) {
    const box = h('div', { class: 'study-w' });
    el.append(box);
    ctx.actions.append(h('button', { title: tr('Abrir o Modo Estudante'), onclick: () => open() }, '↗'));
    async function render() {
      const st = await loadStudy();
      if (!st.projects.length) {
        box.replaceChildren(h('p', { class: 'empty' }, tr('Organize matérias em projetos e tópicos, com flashcards, questões e revisão espaçada.')),
          h('button', { class: 'chip primary', onclick: () => open() }, `🎓 ${tr('Começar a estudar')}`));
        return;
      }
      const p = progress(st);
      const day = today();
      const todo = st.schedule.filter((s) => !s.done && s.date <= day);
      const goal = Math.min(1, p.doneToday / Math.max(1, p.goal));
      box.replaceChildren(
        h('div', { class: 'study-kpis' },
          h('div', {}, h('b', {}, String(p.due)), h('small', {}, tr('para revisar'))),
          h('div', {}, h('b', {}, `${p.doneToday}/${p.goal}`), h('small', {}, tr('meta de hoje'))),
          h('div', {}, h('b', {}, `🔥 ${p.streak}`), h('small', {}, tr('dias seguidos')))),
        h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': String(Math.round(goal * 100)), 'aria-label': tr('Meta de hoje') }, h('i', { style: { width: `${goal * 100}%` } })),
        p.nextExam ? h('p', { class: 'muted small' }, `📅 ${p.nextExam.icon} ${p.nextExam.name}: ${tr('prova em')} ${Math.max(0, Math.round((Date.parse(`${p.nextExam.examDate}T12:00:00`) - Date.parse(`${day}T12:00:00`)) / 864e5))} ${tr('dias')}`) : '',
        todo.length ? h('p', { class: 'small' }, `🗓️ ${todo[0].title}${todo.length > 1 ? ` (+${todo.length - 1})` : ''}`) : '',
        h('div', { class: 'row' },
          h('button', { class: 'chip primary', disabled: !p.due, onclick: () => open('revisar') }, `▶ ${tr('Revisar')}${p.due ? ` (${p.due})` : ''}`),
          h('button', { class: 'chip', onclick: () => open('simulado') }, `📝 ${tr('Simulado')}`)));
    }
    render();
    ctx.every(10 * 60e3, render);
    const onStore = (c, area) => { if (area === 'local' && c[STUDY_KEY]) render(); };
    chrome.storage.onChanged.addListener(onStore);
    ctx.onCleanup(() => chrome.storage.onChanged.removeListener(onStore));
  },
};
