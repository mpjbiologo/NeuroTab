// NeuroTab — boas-vindas na primeira vez e "Montar meu layout" (0.9.4.3).
// welcome.html abre sozinha depois de instalar; welcome.html#quiz vai direto às perguntas (Configurações).
// Enquanto a pessoa escolhe visual e cor, a própria página já mostra o tema que vai ficar.
import { loadData } from './lib/store.js';
import { initI18n, t } from './lib/i18n.js';
import { applyLook } from './lib/theme.js';
import { themeWallPath } from './lib/palettes.js';
import { h } from './lib/ui.js';
import { QUESTIONS, sanitizeAnswers, themeFor, DEFAULT_ANSWERS } from './lib/onboarding.js';
import { applyLayout, undoLayout, ONBOARDED_KEY } from './lib/layout-apply.js';

const $ = (s) => document.querySelector(s);
const steps = ['stepHello', 'stepQuiz', 'stepSummary', 'stepDone'];
const show = (id) => { for (const s of steps) $('#' + s).hidden = s !== id; $('#' + id).querySelector('h1, h2, button')?.focus?.(); };

let data;
let answers;
let i = 0;

function preview() {
  const theme = themeFor(answers);
  applyLook({ ...data.settings, theme, look: {} });
  $('#wlBg').style.backgroundImage = answers.wall === 'plain' ? 'none' : `url("${chrome.runtime.getURL(themeWallPath(theme))}")`;
}

function paintQuestion() {
  const q = QUESTIONS[i];
  $('#qNum').textContent = `${i + 1} ${t('de')} ${QUESTIONS.length}`;
  $('#qBar').style.width = `${((i + 1) / QUESTIONS.length) * 100}%`;
  $('#qText').textContent = t(q.q);
  $('#qHint').textContent = q.hint ? t(q.hint) : '';
  const cur = answers[q.id];
  $('#qOpts').replaceChildren(...q.options.map((o) => {
    const checked = q.multi ? cur.includes(o.v) : cur === o.v;
    const inp = h('input', { type: q.multi ? 'checkbox' : 'radio', name: 'q-' + q.id, value: o.v, checked });
    inp.addEventListener('change', () => {
      if (q.multi) answers[q.id] = [...document.querySelectorAll(`[name="q-${q.id}"]:checked`)].map((x) => x.value);
      else answers[q.id] = o.v;
      if (q.id === 'mood' || q.id === 'color' || q.id === 'wall') preview();
    });
    return h('label', { class: 'wl-opt' }, inp, h('span', { class: 'ic', 'aria-hidden': 'true' }, o.icon), h('span', {}, t(o.label)));
  }));
  $('#qBack').disabled = i === 0;
  $('#qNext').textContent = i === QUESTIONS.length - 1 ? t('Ver resumo →') : t('Próxima →');
}

function paintSummary() {
  const lab = (q, v) => t(q.options.find((o) => o.v === v)?.label || v);
  $('#sumList').replaceChildren(...QUESTIONS.map((q) => h('li', {}, h('b', {}, t(q.q)), ' ', q.multi ? (answers[q.id].map((v) => lab(q, v)).join(', ') || '—') : lab(q, answers[q.id]))));
}

const next = () => { if (i < QUESTIONS.length - 1) { i++; paintQuestion(); } else { paintSummary(); show('stepSummary'); } };

async function init() {
  data = await loadData();
  initI18n(data.settings.lang);
  answers = sanitizeAnswers(data.settings.layoutPrefs?.answers || DEFAULT_ANSWERS);
  $('#startQuiz').onclick = () => { i = 0; paintQuestion(); show('stepQuiz'); preview(); };
  $('#skipAll').onclick = async () => { await chrome.storage.local.set({ [ONBOARDED_KEY]: Date.now() }); location.href = 'newtab.html'; };
  $('#qBack').onclick = () => { if (i > 0) { i--; paintQuestion(); } };
  $('#qSkip').onclick = () => { answers[QUESTIONS[i].id] = sanitizeAnswers({})[QUESTIONS[i].id]; next(); };
  $('#qNext').onclick = next;
  $('#sumBack').onclick = () => { i = QUESTIONS.length - 1; paintQuestion(); show('stepQuiz'); };
  $('#generate').onclick = async (e) => {
    e.currentTarget.disabled = true;
    const r = await applyLayout(answers);
    const names = (s) => s.replace(/^(\d+ widgets): (.*)$/, (_, n, ids) => `${n}: ${ids.split(', ').map((id) => t(CATALOG_NAMES[id] || id)).join(', ')}`);
    $('#doneList').replaceChildren(...r.summary.map((s) => h('li', {}, t(names(s)))));
    applyLook(r.settings);
    show('stepDone');
  };
  $('#undoLayout').onclick = async () => { if (await undoLayout()) { data = await loadData(); applyLook(data.settings); $('#undoLayout').disabled = true; $('#undoLayout').textContent = t('Desfeito: voltou ao layout de antes'); } };
  if (location.hash === '#quiz') { $('#startQuiz').click(); }
}

// nomes dos widgets (para o resumo), sem carregar os widgets
const CATALOG_NAMES = { pilot: 'Sugestões', capture: 'Captura rápida', reminders: 'Lembretes e tarefas', agenda: 'Agenda', email: 'E-mail', focus: 'Foco do dia', brain: 'Meu cérebro', ask: 'Pergunte ao seu cérebro', calc: 'Calculadora', finance: 'Finanças', quotes: 'Cotações', news: 'Notícias', weather: 'Clima', photos: 'Fotos', habits: 'Hábitos', mood: 'Como foi hoje?', shortcuts: 'Atalhos', clock: 'Relógio' };
init();
