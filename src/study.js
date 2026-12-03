// NeuroTab — Modo Estudante (0.9.5, #11): projetos, tópicos, fontes ligadas, notas, flashcards com
// revisão espaçada, questionários e simulados, glossário, mapa mental, cronograma, progresso e prática
// com tutor (IA opcional). Tudo funciona sem IA; o que a IA gera guarda a fonte e marca a incerteza.
import { h, toast } from './lib/ui.js';
import { loadData } from './lib/store.js';
import { initI18n, t } from './lib/i18n.js';
import { startIconizer } from './lib/icons.js';
import { applyLook } from './lib/theme.js';
import { loadItems } from './lib/brain.js';
import { isConfigured, complete, parseJson } from './lib/ai.js';
import { confirmReserve } from './lib/ai-ui.js';
import { loadStudy, saveStudy } from './lib/study/store.js';
import {
  STUDY_KEY, sanitizeStudy, uid, today, GRADES, dueCards, answerCard, preview, parseCards, grade, buildSimulado, attemptScore,
  parseOutline, layoutMap, progress, topicProgress, planUntil, genPrompt, readGen, tutorAsk, tutorGrade, sanitizeQuestion,
} from './lib/study/model.js';

const $ = (s) => document.querySelector(s);
let data;
let st;
let items = [];
let saving = false;
const view = () => $('#view');
const dlg = () => $('#dlg');
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);

async function save() {
  saving = true;
  await saveStudy(st);
  setTimeout(() => { saving = false; }, 50);
  renderTree();
}

const topicById = (id) => st.topics.find((x) => x.id === id);
const projectOf = (tp) => st.projects.find((p) => p.id === tp?.projectId);
const itemById = (id) => items.find((i) => i.id === id);
const itemTitle = (it) => it?.title || it?.pageTitle || (it?.text || '').split('\n')[0].slice(0, 80) || t('Sem título');

/** Fontes do tópico para a IA: título e texto de cada item ligado. */
function sourcesOf(tp) {
  return tp.refs.map((id) => itemById(id)).filter(Boolean).map((it) => ({ itemId: it.id, title: itemTitle(it), text: [it.summary, it.text, it.pageText].filter(Boolean).join('\n').slice(0, 8000) }));
}

// ---------- IA ----------
const aiReady = () => isConfigured(data.settings, 'chat');
async function askAI({ system, user }, maxTokens = 2500) {
  const go = (allowCloudReserve) => complete(data.settings, { task: 'chat', allowCloudReserve, system, messages: [{ role: 'user', content: user }], json: true, maxTokens });
  let raw;
  try { raw = await go(false); } catch (err) { if (!confirmReserve(err)) throw err; raw = await go(true); }
  return parseJson(raw);
}
function aiButton(label, run) {
  const b = h('button', { class: 'btn sm', type: 'button', title: aiReady() ? '' : t('Configure uma IA em Configurações → Inteligência artificial.') }, label);
  b.onclick = async () => {
    if (!aiReady()) { toast(t('Configure uma IA em Configurações → Inteligência artificial.')); return; }
    const old = b.textContent;
    b.disabled = true;
    b.textContent = t('Pensando…');
    try { await run(); } catch (e) { toast(`${t('Não deu para usar a IA')}: ${e.message || e}`); } finally { b.disabled = false; b.textContent = old; }
  };
  return b;
}

// ---------- pequenos diálogos ----------
function form(title, fields, { ok = 'Salvar', extra = null } = {}) {
  return new Promise((resolve) => {
    const d = dlg();
    const inputs = {};
    const body = fields.map((f) => {
      let el;
      if (f.type === 'textarea') el = h('textarea', { rows: f.rows || 5, placeholder: f.placeholder || '' }, f.value || '');
      else if (f.type === 'select') { el = h('select', {}, ...f.options.map(([v, l]) => h('option', { value: v }, t(l)))); el.value = f.value ?? f.options[0][0]; }
      else el = h('input', { type: f.type || 'text', value: f.value ?? '', placeholder: f.placeholder || '', maxlength: f.max || 200 });
      inputs[f.k] = el;
      return h('label', { class: 'f' }, t(f.label), el, f.hint ? h('small', { class: 'muted' }, t(f.hint)) : '');
    });
    const done = (v) => { d.close(); resolve(v); };
    d.replaceChildren(h('form', { method: 'dialog', onsubmit: (e) => { e.preventDefault(); done(Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]))); } },
      h('h2', {}, t(title)), ...body, extra || '',
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'submit' }, t(ok)), h('button', { class: 'btn', type: 'button', onclick: () => done(null) }, t('Cancelar')))));
    d.oncancel = () => done(null);
    d.showModal();
    d.querySelector('input, textarea, select')?.focus();
  });
}

function showSource(src) {
  const it = src && itemById(src.itemId);
  if (!it) { toast(t('Essa fonte não está mais no cérebro.')); return; }
  const d = dlg();
  d.replaceChildren(h('form', { method: 'dialog' },
    h('h2', {}, itemTitle(it)),
    it.url ? h('a', { href: it.url, target: '_blank', rel: 'noopener' }, it.url) : '',
    h('div', { style: 'white-space:pre-wrap;max-height:50vh;overflow:auto' }, [it.summary, it.text].filter(Boolean).join('\n\n') || t('(sem texto)')),
    h('div', { class: 'row' }, h('button', { class: 'btn', type: 'submit' }, t('Fechar')))));
  d.showModal();
}
const srcLink = (src) => (src ? h('button', { class: 'src-link', type: 'button', onclick: () => showSource(src) }, `📎 ${itemTitle(itemById(src.itemId)) || t('fonte')}`) : '');
const badges = (x) => [x.ai ? h('span', { class: 'badge ai' }, '✨ IA') : '', x.unsure ? h('span', { class: 'badge unsure', title: t('A fonte não sustenta bem este conteúdo: confira.') }, `⚠️ ${t('confira')}`) : ''];

// ---------- barra lateral ----------
function renderTree() {
  const day = today();
  const sel = location.hash.startsWith('#t=') ? location.hash.slice(3).split('/')[0] : '';
  $('#tree').replaceChildren(...st.projects.map((p) => {
    const topics = st.topics.filter((x) => x.projectId === p.id).sort((a, b) => a.order - b.order);
    return h('div', { class: 'st-proj' },
      h('div', { class: 'row' }, h('b', {}, `${p.icon} ${p.name}`),
        h('span', {}, h('button', { class: 'btn sm icon', type: 'button', title: t('Novo tópico'), 'aria-label': t('Novo tópico'), onclick: () => addTopic(p) }, '＋'),
          h('button', { class: 'btn sm icon', type: 'button', title: t('Editar projeto'), 'aria-label': t('Editar projeto'), onclick: () => editProject(p) }, '✎'))),
      p.examDate ? h('small', { class: 'muted' }, `📅 ${t('Prova')}: ${new Date(`${p.examDate}T12:00:00`).toLocaleDateString()}`) : '',
      ...topics.map((tp) => {
        const due = dueCards(st, { day, topicIds: [tp.id] }).length;
        return h('button', { class: 'st-topic', type: 'button', 'aria-current': String(tp.id === sel), onclick: () => { location.hash = `t=${tp.id}/resumo`; } },
          tp.name, due ? h('span', { class: 'due', title: t('Cards para revisar hoje') }, String(due)) : h('span', { class: 'n' }, pct(topicProgress(st, tp.id).value)));
      }),
      topics.length ? '' : h('small', { class: 'muted' }, t('Sem tópicos ainda.')));
  }));
  const due = dueCards(st).length;
  $('#goReview').textContent = `▶ ${t('Revisar hoje')}${due ? ` (${due})` : ''}`;
}

async function addProject() {
  const v = await form('Novo projeto de estudo', [{ k: 'name', label: 'Nome (ex.: Bioquímica, ENEM, Inglês)', max: 80 }, { k: 'icon', label: 'Ícone', value: '📚', max: 8 }, { k: 'examDate', label: 'Data da prova (opcional)', type: 'date' }]);
  if (!v || !v.name.trim()) return;
  const p = { id: uid(), name: v.name.trim(), icon: v.icon.trim() || '📚', color: '', examDate: v.examDate || '', createdAt: Date.now() };
  st.projects.push(p);
  await save();
  addTopic(p);
}
async function editProject(p) {
  const del = h('button', { class: 'btn danger', type: 'button' }, `🗑 ${t('Apagar projeto')}`);
  del.onclick = async () => {
    if (!confirm(t('Apagar o projeto com todos os tópicos, cards, questões e glossário? As fontes do cérebro continuam lá.'))) return;
    const tids = new Set(st.topics.filter((x) => x.projectId === p.id).map((x) => x.id));
    st.projects = st.projects.filter((x) => x.id !== p.id);
    st.topics = st.topics.filter((x) => !tids.has(x.id));
    st = sanitizeStudy(st);
    dlg().close();
    await save();
    location.hash = '';
    render();
  };
  const v = await form('Editar projeto', [{ k: 'name', label: 'Nome', value: p.name, max: 80 }, { k: 'icon', label: 'Ícone', value: p.icon, max: 8 }, { k: 'examDate', label: 'Data da prova (opcional)', type: 'date', value: p.examDate }], { extra: del });
  if (!v) return;
  Object.assign(p, { name: v.name.trim() || p.name, icon: v.icon.trim() || p.icon, examDate: v.examDate || '' });
  await save();
  render();
}
async function addTopic(p) {
  const v = await form(`${t('Novo tópico em')} ${p.name}`, [{ k: 'name', label: 'Tópico (ex.: Enzimas)', max: 120 }]);
  if (!v || !v.name.trim()) return;
  const tp = { id: uid(), projectId: p.id, name: v.name.trim(), order: st.topics.filter((x) => x.projectId === p.id).length, notes: '', map: '', refs: [], createdAt: Date.now() };
  st.topics.push(tp);
  await save();
  location.hash = `t=${tp.id}/resumo`;
}

// ---------- visão geral ----------
function kpi(label, value, extra = '') {
  return h('div', { class: 'kpi' }, h('span', {}, t(label)), h('b', {}, value), extra ? h('small', { class: 'muted' }, extra) : '');
}
function spark(p) {
  const max = Math.max(1, ...p.last14.map((d) => d.n));
  return h('div', { class: 'spark', role: 'img', 'aria-label': t('Revisões nos últimos 14 dias') }, ...p.last14.map((d, i) => h('i', { class: i === 13 ? 'today' : '', style: { height: `${Math.max(2, (d.n / max) * 100)}%` }, title: `${new Date(`${d.day}T12:00:00`).toLocaleDateString()}: ${d.n}` })));
}

function renderHome() {
  if (!st.projects.length) {
    view().replaceChildren(h('section', {},
      h('h2', {}, t('Comece um projeto de estudo')),
      h('p', {}, t('Organize as matérias em projetos e tópicos, ligue as fontes do seu cérebro e estude com flashcards, questões, glossário e mapa mental. A revisão espaçada lembra você de revisar no dia certo.')),
      h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: addProject }, `＋ ${t('Criar projeto')}`), h('button', { class: 'btn', type: 'button', onclick: example }, t('Ver um exemplo')))));
    return;
  }
  const p = progress(st);
  const day = today();
  const todays = st.schedule.filter((s) => s.date <= day && !s.done).sort((a, b) => a.date.localeCompare(b.date));
  view().replaceChildren(
    h('section', {}, h('h2', {}, t('Hoje')),
      h('div', { class: 'kpis' },
        kpi('Para revisar', String(p.due), p.due ? '' : t('nada vencido 🎉')),
        kpi('Feitos hoje', `${p.doneToday}/${p.goal}`),
        kpi('Dias seguidos', `🔥 ${p.streak}`),
        kpi('Cards aprendidos', `${p.mature}/${p.cards}`, t('intervalo de 21 dias ou mais')),
        kpi('Acertos (30 dias)', pct(p.accuracy)),
        kpi('Média dos simulados', pct(p.quizAvg))),
      h('div', { class: 'row', style: 'margin-top:10px' }, h('button', { class: 'btn primary', type: 'button', disabled: !p.due, onclick: () => { location.hash = 'revisar'; } }, `▶ ${t('Revisar agora')}`),
        p.nextExam ? h('span', { class: 'muted' }, `📅 ${p.nextExam.icon} ${p.nextExam.name}: ${t('prova em')} ${Math.max(0, Math.round((Date.parse(`${p.nextExam.examDate}T12:00:00`) - Date.parse(`${day}T12:00:00`)) / 864e5))} ${t('dias')}`) : '')),
    todays.length ? h('section', {}, h('h2', {}, t('Do cronograma para hoje')), scheduleList(todays)) : '',
    h('section', {}, h('h2', {}, t('Revisões nos últimos 14 dias')), spark(p)),
    h('section', {}, h('h2', {}, t('Projetos')), h('div', { class: 'list' }, ...st.projects.map((pr) => {
      const tps = st.topics.filter((x) => x.projectId === pr.id);
      const v = tps.length ? tps.reduce((s, x) => s + topicProgress(st, x.id).value, 0) / tps.length : 0;
      return h('div', { class: 'li' }, h('div', { class: 't' }, h('b', {}, `${pr.icon} ${pr.name}`), h('span', { class: 'muted small' }, `${tps.length} ${t('tópicos')} · ${st.cards.filter((c) => tps.some((x) => x.id === c.topicId)).length} cards`)),
        h('div', { class: 'ring', style: `--p:${Math.round(v * 100)}`, title: t('Progresso') }, h('span', {}, pct(v))));
    }))));
}

async function example() {
  const p = { id: uid(), name: 'Exemplo: Bioquímica', icon: '🧪', color: '', examDate: '', createdAt: Date.now() };
  const tp = { id: uid(), projectId: p.id, name: 'Enzimas', order: 0, notes: 'Enzimas são catalisadores biológicos.\nKm é a concentração de substrato em que a velocidade é metade da Vmax.', map: 'Enzimas\n- Cinética\n  - Km\n  - Vmax\n- Inibição\n  - Competitiva\n  - Não competitiva', refs: [], createdAt: Date.now() };
  st.projects.push(p);
  st.topics.push(tp);
  for (const [front, back] of [['O que é uma enzima?', 'Um catalisador biológico'], ['O que é Km?', 'A concentração de substrato em que a velocidade é metade da Vmax'], ['Um inibidor competitivo muda o quê?', 'Aumenta o Km aparente; a Vmax não muda']]) st.cards.push(newCard(tp.id, front, back));
  st.quizzes.push({ id: uid(), topicId: tp.id, title: 'Enzimas: o básico', createdAt: Date.now(), questions: [
    sanitizeQuestion({ kind: 'mc', q: 'O Km indica…', options: ['A afinidade da enzima pelo substrato', 'A temperatura ideal', 'A quantidade de enzima'], answer: 0, explanation: 'Km baixo = alta afinidade.' }),
    sanitizeQuestion({ kind: 'tf', q: 'Inibidores competitivos diminuem a Vmax.', answer: false, explanation: 'Eles aumentam o Km aparente; a Vmax continua a mesma.' }),
  ] });
  st.glossary.push({ id: uid(), topicId: tp.id, term: 'Vmax', def: 'Velocidade máxima da reação quando a enzima está saturada.', src: null, ai: false });
  await save();
  location.hash = `t=${tp.id}/resumo`;
}

const newCard = (topicId, front, back, extra = {}) => ({ id: uid(), topicId, front, back, src: null, ai: false, unsure: false, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today(), createdAt: Date.now(), suspended: false, ...extra });

// ---------- tópico ----------
const TABS = [['resumo', '📝 Resumo'], ['fontes', '📎 Fontes'], ['cards', '🃏 Flashcards'], ['questoes', '❓ Questões'], ['glossario', '📖 Glossário'], ['mapa', '🗺️ Mapa mental'], ['praticar', '🧑‍🏫 Praticar']];

function renderTopic(tp, tab) {
  const pr = projectOf(tp);
  const tg = topicProgress(st, tp.id);
  const head = h('section', {},
    h('div', { class: 'row' }, h('h2', { style: 'margin:0' }, `${pr?.icon || ''} ${tp.name}`), h('span', { class: 'muted small' }, pr?.name || ''), h('span', { class: 'spacer' }),
      h('div', { class: 'ring', style: `--p:${Math.round(tg.value * 100)}`, title: t('Progresso do tópico') }, h('span', {}, pct(tg.value))),
      h('button', { class: 'btn sm', type: 'button', onclick: () => renameTopic(tp) }, `✎ ${t('Renomear')}`),
      h('button', { class: 'btn sm danger', type: 'button', onclick: () => deleteTopic(tp) }, '🗑')),
    h('nav', { class: 'tabs', role: 'tablist' }, ...TABS.map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(id === tab), onclick: () => { location.hash = `t=${tp.id}/${id}`; } }, t(label)))));
  const body = { resumo: tabNotes, fontes: tabSources, cards: tabCards, questoes: tabQuiz, glossario: tabGlossary, mapa: tabMap, praticar: tabPractice }[tab] || tabNotes;
  view().replaceChildren(head, body(tp));
}

async function renameTopic(tp) {
  const v = await form('Renomear tópico', [{ k: 'name', label: 'Nome', value: tp.name, max: 120 }]);
  if (!v?.name.trim()) return;
  tp.name = v.name.trim();
  await save();
  render();
}
async function deleteTopic(tp) {
  if (!confirm(t('Apagar o tópico com os cards, questões e glossário dele?'))) return;
  st.topics = st.topics.filter((x) => x.id !== tp.id);
  st = sanitizeStudy(st); // tira os cards, questões e glossário que eram do tópico
  await save();
  location.hash = '';
}

function tabNotes(tp) {
  let timer = 0;
  const ta = h('textarea', { rows: 14, placeholder: t('Seu resumo do tópico. Dica: linhas no formato "pergunta :: resposta" viram flashcards.') }, tp.notes);
  ta.oninput = () => { clearTimeout(timer); timer = setTimeout(async () => { tp.notes = ta.value; await save(); }, 500); };
  return h('section', {}, h('h3', {}, t('Resumo e anotações')), ta,
    h('div', { class: 'row', style: 'margin-top:8px' },
      h('button', { class: 'btn sm', type: 'button', onclick: async () => {
        const list = parseCards(ta.value);
        if (!list.length) { toast(t('Nenhuma linha "pergunta :: resposta" encontrada.')); return; }
        const have = new Set(st.cards.filter((c) => c.topicId === tp.id).map((c) => c.front));
        const add = list.filter((c) => !have.has(c.front));
        st.cards.push(...add.map((c) => newCard(tp.id, c.front, c.back)));
        await save();
        toast(`${add.length} ${t('cards criados a partir das notas')}`);
      } }, `🃏 ${t('Criar cards das linhas "pergunta :: resposta"')}`),
      h('small', { class: 'muted' }, t('Salvo automaticamente.'))));
}

function tabSources(tp) {
  const list = h('div', { class: 'list' }, ...(tp.refs.length ? tp.refs.map((id) => {
    const it = itemById(id);
    return h('div', { class: 'li' }, h('div', { class: 't' }, h('b', {}, it ? itemTitle(it) : t('(removida do cérebro)')), h('span', { class: 'muted small' }, it ? `${it.type}${it.url ? ` · ${new URL(it.url).hostname}` : ''}` : '')),
      h('div', { class: 'row' }, it ? h('button', { class: 'btn sm', type: 'button', onclick: () => showSource({ itemId: id }) }, t('Abrir')) : '',
        h('button', { class: 'btn sm', type: 'button', onclick: async () => { tp.refs = tp.refs.filter((x) => x !== id); await save(); render(); } }, t('Tirar'))));
  }) : [h('p', { class: 'muted' }, t('Ligue fontes, notas e páginas salvas no cérebro. Elas aparecem aqui e alimentam a IA, quando você pedir.'))]));
  return h('section', {}, h('div', { class: 'row' }, h('h3', {}, t('Fontes ligadas')), h('span', { class: 'spacer' }), h('button', { class: 'btn sm primary', type: 'button', onclick: () => pickSources(tp) }, `＋ ${t('Ligar do cérebro')}`)), list);
}

async function pickSources(tp) {
  items = await loadItems();
  const d = dlg();
  const search = h('input', { type: 'search', placeholder: t('Buscar no cérebro…') });
  const box = h('div', { class: 'pick' });
  const paint = () => {
    const q = search.value.toLowerCase();
    box.replaceChildren(...items.filter((it) => !q || `${itemTitle(it)} ${it.text || ''} ${(it.tags || []).join(' ')}`.toLowerCase().includes(q)).slice(0, 200).map((it) => h('label', {},
      h('input', { type: 'checkbox', value: it.id, checked: tp.refs.includes(it.id) }), h('span', {}, h('b', {}, itemTitle(it)), ' ', h('small', { class: 'muted' }, it.type)))));
  };
  search.oninput = paint;
  paint();
  d.replaceChildren(h('form', { method: 'dialog', onsubmit: async (e) => {
    e.preventDefault();
    const on = new Set([...box.querySelectorAll('input:checked')].map((x) => x.value));
    const off = new Set([...box.querySelectorAll('input:not(:checked)')].map((x) => x.value));
    tp.refs = [...new Set([...tp.refs.filter((x) => !off.has(x)), ...on])];
    d.close();
    await save();
    render();
  } }, h('h2', {}, t('Ligar fontes do cérebro')), search, box, h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'submit' }, t('Ligar')), h('button', { class: 'btn', type: 'button', onclick: () => d.close() }, t('Cancelar')))));
  d.showModal();
  search.focus();
}

function tabCards(tp) {
  const cards = st.cards.filter((c) => c.topicId === tp.id);
  const front = h('input', { type: 'text', placeholder: t('Frente (pergunta)'), maxlength: 2000 });
  const back = h('input', { type: 'text', placeholder: t('Verso (resposta)'), maxlength: 4000 });
  const add = async () => {
    if (!front.value.trim() || !back.value.trim()) return;
    st.cards.push(newCard(tp.id, front.value.trim(), back.value.trim()));
    front.value = back.value = '';
    await save();
    render();
    document.querySelector('input[placeholder]')?.focus();
  };
  back.onkeydown = (e) => { if (e.key === 'Enter') add(); };
  const bulk = h('textarea', { rows: 4, placeholder: t('Vários de uma vez: uma linha por card, "pergunta :: resposta" (ou colado de planilha).') });
  return h('section', {},
    h('div', { class: 'row' }, h('h3', {}, `${t('Flashcards')} (${cards.length})`), h('span', { class: 'spacer' }),
      h('button', { class: 'btn sm primary', type: 'button', disabled: !dueCards(st, { topicIds: [tp.id] }).length, onclick: () => { location.hash = `revisar=${tp.id}`; } }, `▶ ${t('Revisar este tópico')}`),
      aiButton(`✨ ${t('Gerar com IA')}`, async () => {
        const srcs = sourcesOf(tp);
        const got = readGen('cards', await askAI(genPrompt('cards', tp, srcs, { count: 10 })), srcs, tp.id);
        st.cards.push(...got);
        await save();
        toast(`${got.length} ${t('cards gerados; confira os marcados com ⚠️')}`);
        render();
      })),
    h('div', { class: 'row' }, front, back, h('button', { class: 'btn', type: 'button', onclick: add }, t('Adicionar'))),
    h('details', {}, h('summary', {}, t('Adicionar vários')), bulk, h('button', { class: 'btn sm', type: 'button', onclick: async () => {
      const list = parseCards(bulk.value);
      st.cards.push(...list.map((c) => newCard(tp.id, c.front, c.back)));
      await save();
      toast(`${list.length} ${t('cards adicionados')}`);
      render();
    } }, t('Adicionar todos'))),
    h('div', { class: 'list', style: 'margin-top:10px' }, ...cards.map((c) => h('div', { class: 'li' },
      h('div', { class: 't' }, h('b', {}, c.front), h('span', {}, c.back), h('small', { class: 'muted' }, ...badges(c), c.suspended ? `⏸ ${t('pausado')} · ` : '', `${t('próxima revisão')}: ${new Date(`${c.due}T12:00:00`).toLocaleDateString()}`, ' ', srcLink(c.src))),
      h('div', { class: 'row' },
        h('button', { class: 'btn sm icon', type: 'button', title: t('Editar'), 'aria-label': t('Editar'), onclick: async () => {
          const v = await form('Editar card', [{ k: 'front', label: 'Frente', value: c.front, max: 2000 }, { k: 'back', label: 'Verso', type: 'textarea', value: c.back }]);
          if (!v) return;
          Object.assign(c, { front: v.front.trim() || c.front, back: v.back.trim() || c.back, unsure: false });
          await save();
          render();
        } }, '✎'),
        h('button', { class: 'btn sm icon', type: 'button', title: c.suspended ? t('Voltar a revisar') : t('Pausar'), 'aria-label': t('Pausar'), onclick: async () => { c.suspended = !c.suspended; await save(); render(); } }, c.suspended ? '▶' : '⏸'),
        h('button', { class: 'btn sm icon', type: 'button', title: t('Apagar'), 'aria-label': t('Apagar'), onclick: async () => { st.cards = st.cards.filter((x) => x.id !== c.id); await save(); render(); } }, '🗑'))))));
}

// ---------- revisão ----------
function renderReview(topicIds = null) {
  const queue = dueCards(st, { topicIds });
  const total = queue.length;
  let shown = false;
  let done = 0;
  const counts = [0, 0, 0, 0];
  const box = h('section', { class: 'rv' });
  const paint = () => {
    const c = queue[0];
    if (!c) {
      box.replaceChildren(h('h2', {}, total ? `🎉 ${t('Revisão concluída')}` : `✅ ${t('Nada para revisar agora')}`),
        total ? h('p', {}, `${done} ${t('cards')} · ${t('Errei')} ${counts[0]} · ${t('Difícil')} ${counts[1]} · ${t('Bom')} ${counts[2]} · ${t('Fácil')} ${counts[3]}`) : h('p', { class: 'muted' }, t('Volte amanhã, ou crie mais cards.')),
        h('button', { class: 'btn primary', type: 'button', onclick: () => { location.hash = ''; } }, t('Voltar à visão geral')));
      document.onkeydown = null;
      return;
    }
    const tp = topicById(c.topicId);
    const card = h('div', { class: 'rv-card' }, h('div', {}, c.front),
      shown ? h('div', { class: 'back' }, c.back, c.src ? h('div', {}, srcLink(c.src)) : '') : '');
    box.replaceChildren(
      h('div', { class: 'rv-prog', role: 'progressbar', 'aria-valuenow': String(done), 'aria-valuemax': String(total) }, h('i', { style: { width: `${(done / Math.max(1, total)) * 100}%` } })),
      h('small', { class: 'muted' }, `${tp?.name || ''} · ${done + 1}/${total}`, ' ', ...badges(c)), card,
      shown ? h('div', { class: 'rv-grades' }, ...GRADES.map((g) => h('button', { class: `btn g${g.v}`, type: 'button', onclick: () => answer(g.v) }, h('b', {}, t(g.label)), h('small', {}, `${g.key} · ${preview(c, g.v) === 'agora' ? t('agora') : preview(c, g.v)}`))))
        : h('button', { class: 'btn primary', type: 'button', onclick: () => { shown = true; paint(); } }, `${t('Mostrar resposta')} (${t('espaço')})`));
  };
  const answer = async (g) => {
    const c = queue.shift();
    st = answerCard(st, c.id, g);
    counts[g]++;
    done++;
    if (g === 0) queue.push(st.cards.find((x) => x.id === c.id)); // errou: volta no fim da fila de hoje
    shown = false;
    await save();
    paint();
  };
  document.onkeydown = (e) => {
    if (dlg().open || /input|textarea/i.test(e.target.tagName)) return;
    if (!shown && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); shown = true; paint(); } else if (shown && /^[1-4]$/.test(e.key)) answer(Number(e.key) - 1);
  };
  paint();
  view().replaceChildren(box);
}

// ---------- questionários e simulados ----------
function tabQuiz(tp) {
  const quizzes = st.quizzes.filter((q) => q.topicId === tp.id);
  const history = st.attempts.filter((a) => quizzes.some((q) => q.id === a.quizId)).slice(-8).reverse();
  return h('section', {},
    h('div', { class: 'row' }, h('h3', {}, t('Questionários')), h('span', { class: 'spacer' }),
      h('button', { class: 'btn sm', type: 'button', onclick: async () => {
        const v = await form('Novo questionário', [{ k: 'title', label: 'Título', value: tp.name, max: 120 }]);
        if (!v) return;
        st.quizzes.push({ id: uid(), topicId: tp.id, title: v.title.trim() || tp.name, createdAt: Date.now(), questions: [] });
        await save();
        render();
      } }, `＋ ${t('Questionário')}`),
      aiButton(`✨ ${t('Gerar questões com IA')}`, async () => {
        const srcs = sourcesOf(tp);
        const qs = readGen('quiz', await askAI(genPrompt('quiz', tp, srcs, { count: 8 })), srcs, tp.id);
        st.quizzes.push({ id: uid(), topicId: tp.id, title: `${tp.name} (IA)`, createdAt: Date.now(), questions: qs });
        await save();
        toast(`${qs.length} ${t('questões geradas; confira as marcadas com ⚠️')}`);
        render();
      })),
    quizzes.length ? '' : h('p', { class: 'muted' }, t('Crie um questionário com questões de múltipla escolha, verdadeiro ou falso e abertas.')),
    h('div', { class: 'list' }, ...quizzes.map((qz) => h('div', { class: 'li' },
      h('div', { class: 't' }, h('b', {}, qz.title), h('span', { class: 'muted small' }, `${qz.questions.length} ${t('questões')}`),
        h('details', {}, h('summary', {}, t('Ver e editar questões')), h('div', { class: 'list' }, ...qz.questions.map((q) => h('div', { class: 'li' },
          h('div', { class: 't' }, h('span', {}, q.q), h('small', { class: 'muted' }, ...badges(q), t({ mc: 'Múltipla escolha', tf: 'Verdadeiro ou falso', open: 'Aberta' }[q.kind]), ' ', srcLink(q.src))),
          h('div', { class: 'row' }, h('button', { class: 'btn sm icon', type: 'button', 'aria-label': t('Editar'), onclick: () => questionDialog(qz, q) }, '✎'),
            h('button', { class: 'btn sm icon', type: 'button', 'aria-label': t('Apagar'), onclick: async () => { qz.questions = qz.questions.filter((x) => x.id !== q.id); await save(); render(); } }, '🗑'))))),
        h('button', { class: 'btn sm', type: 'button', onclick: () => questionDialog(qz) }, `＋ ${t('Questão')}`))),
      h('div', { class: 'row' }, h('button', { class: 'btn sm primary', type: 'button', disabled: !qz.questions.length, onclick: () => runQuiz(qz.questions.map((q) => ({ ...q, topicId: tp.id })), { title: qz.title, quizId: qz.id }) }, `▶ ${t('Fazer')}`),
        h('button', { class: 'btn sm icon', type: 'button', 'aria-label': t('Apagar questionário'), onclick: async () => { if (!confirm(t('Apagar este questionário?'))) return; st.quizzes = st.quizzes.filter((x) => x.id !== qz.id); await save(); render(); } }, '🗑'))))),
    history.length ? h('div', {}, h('h3', {}, t('Últimos resultados')), h('div', { class: 'list' }, ...history.map((a) => h('div', { class: 'li' }, h('span', {}, `${a.title} · ${new Date(a.at).toLocaleString()}`), h('b', {}, pct(a.score)))))) : '');
}

async function questionDialog(qz, q = null) {
  const v = await form(q ? 'Editar questão' : 'Nova questão', [
    { k: 'kind', label: 'Tipo', type: 'select', value: q?.kind || 'mc', options: [['mc', 'Múltipla escolha'], ['tf', 'Verdadeiro ou falso'], ['open', 'Aberta']] },
    { k: 'q', label: 'Pergunta', type: 'textarea', rows: 3, value: q?.q || '' },
    { k: 'options', label: 'Alternativas (uma por linha; marque a certa com * no começo)', type: 'textarea', rows: 4, value: q?.kind === 'mc' ? q.options.map((o, i) => (i === q.answer ? `*${o}` : o)).join('\n') : '', hint: 'Só para múltipla escolha.' },
    { k: 'answer', label: 'Resposta (aberta: o texto esperado; V/F: "verdadeiro" ou "falso")', type: 'textarea', rows: 2, value: q ? (q.kind === 'open' ? q.answer : q.kind === 'tf' ? (q.answer === 0 ? 'verdadeiro' : 'falso') : '') : '' },
    { k: 'explanation', label: 'Explicação (aparece depois de responder)', type: 'textarea', rows: 3, value: q?.explanation || '' },
  ]);
  if (!v || !v.q.trim()) return;
  const lines = v.options.split('\n').map((l) => l.trim()).filter(Boolean);
  const nq = sanitizeQuestion({
    id: q?.id, kind: v.kind, q: v.q.trim(), explanation: v.explanation.trim(), src: q?.src || null,
    options: lines.map((l) => l.replace(/^\*\s*/, '')),
    answer: v.kind === 'mc' ? Math.max(0, lines.findIndex((l) => l.startsWith('*'))) : v.kind === 'tf' ? /^v|^t|true|verdad/i.test(v.answer.trim()) : v.answer.trim(),
  });
  if (q) Object.assign(q, nq, { ai: q.ai, unsure: false }); else qz.questions.push(nq);
  await save();
  render();
}

/** Resolve um questionário ou simulado: tudo numa página, corrige ao enviar e grava o resultado. */
function runQuiz(questions, { title, quizId }) {
  const started = Date.now();
  const blocks = questions.map((q, i) => {
    const name = `q${i}`;
    const input = q.kind === 'open' ? h('textarea', { name, placeholder: t('Sua resposta') })
      : h('div', { class: 'list' }, ...q.options.map((o, k) => h('label', { class: 'opt' }, h('input', { type: 'radio', name, value: String(k) }), h('span', {}, t(o)))));
    return h('div', { class: 'qz-q', 'data-i': String(i) }, h('b', {}, `${i + 1}. ${q.q}`), h('small', { class: 'muted' }, ...badges(q)), input, h('div', { class: 'qz-fb' }));
  });
  const send = h('button', { class: 'btn primary', type: 'submit' }, t('Corrigir'));
  const result = h('div', {});
  const f = h('form', { class: 'qz', onsubmit: async (e) => {
    e.preventDefault();
    send.disabled = true;
    const answers = [];
    for (const [i, q] of questions.entries()) {
      const el = blocks[i];
      const given = q.kind === 'open' ? el.querySelector('textarea').value : el.querySelector('input:checked')?.value ?? '';
      const g = grade(q, given);
      const ans = { qid: q.id, topicId: q.topicId, given: String(given), correct: g.correct, feedback: '' };
      answers.push(ans);
      const fb = el.querySelector('.qz-fb');
      const right = q.kind === 'open' ? q.answer : q.options[q.answer];
      const paintFb = () => {
        el.classList.toggle('ok', ans.correct);
        el.classList.toggle('bad', !ans.correct);
        fb.replaceChildren(ans.correct ? `✅ ${t('Certo')}` : `❌ ${t('Resposta esperada')}: ${right}`, q.explanation ? `\n${q.explanation}` : '', ans.feedback ? `\n🧑‍🏫 ${ans.feedback}` : '', q.src ? h('div', {}, srcLink(q.src)) : '');
      };
      paintFb();
      if (g.self && given.trim()) {
        // aberta sem certeza: a pessoa decide (ou pede a correção da IA)
        const row = h('div', { class: 'row' }, h('small', {}, t('Compare com a resposta esperada:')),
          h('button', { class: 'btn sm', type: 'button', onclick: () => { ans.correct = true; finish(); paintFb(); row.remove(); } }, `✅ ${t('Acertei')}`),
          h('button', { class: 'btn sm', type: 'button', onclick: () => { ans.correct = false; finish(); paintFb(); row.remove(); } }, `❌ ${t('Errei')}`),
          aiReady() ? aiButton(`🧑‍🏫 ${t('Corrigir com IA')}`, async () => {
            const tp = topicById(q.topicId) || { name: title, notes: '' };
            const r = await askAI(tutorGrade(tp, q.q, given, sourcesOf(tp).length ? sourcesOf(tp) : [{ itemId: '', title: t('Resposta esperada'), text: String(q.answer) }]), 800);
            ans.correct = r?.correto === true || r?.correto === 'parcial';
            ans.feedback = `${r?.correto === 'parcial' ? `${t('Em parte')}. ` : ''}${r?.explicacao || ''}${r?.incerto ? ` ⚠️ ${t('(a IA não tem certeza)')}` : ''}`;
            finish();
            paintFb();
            row.remove();
          }) : '');
        fb.append(row);
      }
    }
    const finish = () => {
      const score = attemptScore(answers);
      result.replaceChildren(h('section', {}, h('h2', {}, `${t('Resultado')}: ${pct(score)}`), h('p', {}, `${answers.filter((a) => a.correct).length} ${t('de')} ${answers.length} · ${Math.round((Date.now() - started) / 60000)} min`)));
      const at = st.attempts.find((a) => a.id === attempt.id);
      if (at) Object.assign(at, { answers, score }); else st.attempts.push({ ...attempt, answers, score });
      save();
    };
    const attempt = { id: uid(), quizId, title, at: Date.now(), secs: Math.round((Date.now() - started) / 1000) };
    finish();
    result.scrollIntoView({ behavior: 'smooth' });
  } }, h('h2', {}, title), ...blocks, h('div', { class: 'row' }, send, h('button', { class: 'btn', type: 'button', onclick: () => history.back() }, t('Sair'))));
  view().replaceChildren(f, result);
}

function renderSim() {
  const checks = st.projects.map((p) => h('fieldset', { class: 'panel' }, h('legend', {}, `${p.icon} ${p.name}`),
    ...st.topics.filter((x) => x.projectId === p.id).map((tp) => h('label', { class: 'row' }, h('input', { type: 'checkbox', value: tp.id, checked: true }), tp.name))));
  const count = h('input', { type: 'number', min: 1, max: 100, value: 10, style: 'width:90px' });
  const withCards = h('input', { type: 'checkbox', checked: true });
  view().replaceChildren(h('section', {}, h('h2', {}, `📝 ${t('Simulado')}`),
    h('p', { class: 'muted' }, t('Sorteia questões dos tópicos escolhidos (e, se quiser, dos flashcards, como perguntas abertas).')),
    st.topics.length ? h('div', { class: 'list' }, ...checks) : h('p', {}, t('Crie tópicos com questões ou cards primeiro.')),
    h('div', { class: 'row', style: 'margin-top:10px' }, h('label', { class: 'row' }, t('Questões:'), count), h('label', { class: 'row' }, withCards, t('Incluir flashcards')),
      h('button', { class: 'btn primary', type: 'button', onclick: () => {
        const topicIds = [...view().querySelectorAll('fieldset input:checked')].map((x) => x.value);
        const qs = buildSimulado(st, { topicIds, count: Number(count.value) || 10, withCards: withCards.checked });
        if (!qs.length) { toast(t('Não há questões nem cards nesses tópicos.')); return; }
        runQuiz(qs, { title: `${t('Simulado')} · ${new Date().toLocaleDateString()}`, quizId: 'simulado' });
      } }, `▶ ${t('Começar')}`))));
}

// ---------- glossário ----------
function tabGlossary(tp) {
  const list = st.glossary.filter((g) => g.topicId === tp.id).sort((a, b) => a.term.localeCompare(b.term));
  const term = h('input', { type: 'text', placeholder: t('Termo'), maxlength: 120 });
  const def = h('input', { type: 'text', placeholder: t('Definição'), maxlength: 2000, style: 'flex:1' });
  const add = async () => {
    if (!term.value.trim() || !def.value.trim()) return;
    st.glossary.push({ id: uid(), topicId: tp.id, term: term.value.trim(), def: def.value.trim(), src: null, ai: false, unsure: false });
    await save();
    render();
  };
  def.onkeydown = (e) => { if (e.key === 'Enter') add(); };
  return h('section', {},
    h('div', { class: 'row' }, h('h3', {}, `${t('Glossário')} (${list.length})`), h('span', { class: 'spacer' }),
      h('button', { class: 'btn sm', type: 'button', disabled: !list.length, onclick: async () => {
        const have = new Set(st.cards.filter((c) => c.topicId === tp.id).map((c) => c.front));
        const add2 = list.filter((g) => !have.has(g.term)).map((g) => newCard(tp.id, g.term, g.def, { src: g.src, ai: g.ai, unsure: g.unsure }));
        st.cards.push(...add2);
        await save();
        toast(`${add2.length} ${t('cards criados do glossário')}`);
      } }, `🃏 ${t('Virar flashcards')}`),
      aiButton(`✨ ${t('Gerar com IA')}`, async () => {
        const srcs = sourcesOf(tp);
        const got = readGen('glossary', await askAI(genPrompt('glossary', tp, srcs, { count: 12 })), srcs, tp.id);
        st.glossary.push(...got);
        await save();
        render();
      })),
    h('div', { class: 'row' }, term, def, h('button', { class: 'btn', type: 'button', onclick: add }, t('Adicionar'))),
    h('div', { class: 'list', style: 'margin-top:10px' }, ...list.map((g) => h('div', { class: 'li' },
      h('div', { class: 't' }, h('b', {}, g.term), h('span', {}, g.def), h('small', {}, ...badges(g), srcLink(g.src))),
      h('button', { class: 'btn sm icon', type: 'button', 'aria-label': t('Apagar'), onclick: async () => { st.glossary = st.glossary.filter((x) => x.id !== g.id); await save(); render(); } }, '🗑')))));
}

// ---------- mapa mental ----------
const SVGNS = 'http://www.w3.org/2000/svg';
function drawMap(text, fallback) {
  const pts = layoutMap(parseOutline(text, fallback), 900, 560);
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('viewBox', '0 0 900 560');
  svg.setAttribute('class', 'mm');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', t('Mapa mental'));
  const el = (n, a) => { const e = document.createElementNS(SVGNS, n); for (const [k, v] of Object.entries(a)) e.setAttribute(k, v); return e; };
  for (const p of pts) if (p.parent >= 0) svg.append(el('line', { x1: pts[p.parent].x, y1: pts[p.parent].y, x2: p.x, y2: p.y }));
  for (const p of pts) {
    const g = el('g', { class: `d${Math.min(p.depth, 3)}` });
    const label = p.text.length > 28 ? `${p.text.slice(0, 26)}…` : p.text;
    const w = Math.max(50, label.length * 7.2 + 18);
    g.append(el('rect', { x: p.x - w / 2, y: p.y - 14, width: w, height: 28, rx: 14 }));
    const tx = el('text', { x: p.x, y: p.y + 4.5, 'text-anchor': 'middle' });
    tx.textContent = label;
    const tt = document.createElementNS(SVGNS, 'title');
    tt.textContent = p.text;
    g.append(tx, tt);
    svg.append(g);
  }
  return svg;
}
function tabMap(tp) {
  const ta = h('textarea', { rows: 10, placeholder: `${tp.name}\n- ${t('Ramo')}\n  - ${t('Detalhe')}` }, tp.map);
  const holder = h('div', {}, drawMap(tp.map, tp.name));
  let timer = 0;
  ta.oninput = () => {
    holder.replaceChildren(drawMap(ta.value, tp.name));
    clearTimeout(timer);
    timer = setTimeout(async () => { tp.map = ta.value; await save(); }, 500);
  };
  return h('section', {},
    h('div', { class: 'row' }, h('h3', {}, t('Mapa mental')), h('span', { class: 'spacer' }),
      aiButton(`✨ ${t('Gerar com IA')}`, async () => {
        const out = readGen('map', await askAI(genPrompt('map', tp, sourcesOf(tp)), 1200), [], tp.id);
        if (!out) { toast(t('A IA não devolveu um mapa.')); return; }
        tp.map = out;
        await save();
        render();
      }),
      h('button', { class: 'btn sm', type: 'button', onclick: () => {
        const svg = holder.querySelector('svg').outerHTML.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"');
        const a = h('a', { href: URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' })), download: `mapa-${tp.name}.svg` });
        a.click();
      } }, `⬇ ${t('Baixar SVG')}`)),
    h('p', { class: 'muted small' }, t('Escreva um esboço: a primeira linha é o centro; cada ramo começa com "- " e o recuo (2 espaços) diz o nível.')),
    ta, holder);
}

// ---------- praticar (tutor) ----------
function tabPractice(tp) {
  const box = h('div', { class: 'tutor' });
  const hist = [];
  if (!aiReady()) {
    // sem IA: pergunta um card ou uma questão ao acaso e a pessoa confere
    const pool = [...st.cards.filter((c) => c.topicId === tp.id).map((c) => ({ q: c.front, a: c.back, src: c.src })), ...st.quizzes.filter((q) => q.topicId === tp.id).flatMap((qz) => qz.questions.map((q) => ({ q: q.q, a: q.kind === 'open' ? q.answer : q.options[q.answer], src: q.src })))];
    const ask = () => {
      if (!pool.length) { box.replaceChildren(h('p', { class: 'muted' }, t('Crie cards ou questões neste tópico para praticar. Com uma IA configurada, o tutor faz perguntas a partir das fontes.'))); return; }
      const it = pool[Math.floor(Math.random() * pool.length)];
      const ans = h('textarea', { rows: 3, placeholder: t('Responda com as suas palavras…') });
      box.replaceChildren(h('div', { class: 'bubble' }, `🧑‍🏫 ${it.q}`), ans,
        h('div', { class: 'row' }, h('button', { class: 'btn primary', type: 'button', onclick: () => { box.append(h('div', { class: 'bubble' }, `${t('Resposta esperada')}: ${it.a}`, it.src ? h('div', {}, srcLink(it.src)) : '')); } }, t('Conferir')),
          h('button', { class: 'btn', type: 'button', onclick: ask }, t('Outra pergunta'))));
    };
    ask();
    return h('section', {}, h('h3', {}, t('Praticar')), h('p', { class: 'muted small' }, t('Sem IA: perguntas dos seus cards e questões. Com IA, um tutor pergunta, corrige e explica a partir das fontes.')), box);
  }
  const ask = async () => {
    const srcs = sourcesOf(tp);
    const r = await askAI(tutorAsk(tp, srcs, hist), 500);
    const q = String(r?.pergunta || '').trim();
    if (!q) { toast(t('A IA não devolveu uma pergunta.')); return; }
    const src = srcs[Number(r?.fonte) - 1] ? { itemId: srcs[Number(r.fonte) - 1].itemId } : null;
    hist.push({ q });
    const ans = h('textarea', { rows: 3, placeholder: t('Responda com as suas palavras…') });
    const slot = h('div', { class: 'tutor' });
    box.append(h('div', { class: 'bubble' }, `🧑‍🏫 ${q}`, src ? h('div', {}, srcLink(src)) : ''), ans, h('div', { class: 'row' },
      aiButton(t('Enviar resposta'), async () => {
        if (!ans.value.trim()) return;
        const g = await askAI(tutorGrade(tp, q, ans.value, srcs), 900);
        ans.replaceWith(h('div', { class: 'bubble me' }, ans.value));
        const mark = g?.correto === true ? '✅' : g?.correto === 'parcial' ? '🟡' : '❌';
        slot.replaceChildren(h('div', { class: 'bubble' }, `${mark} ${g?.explicacao || ''}`, g?.incerto ? h('div', { class: 'badge unsure' }, `⚠️ ${t('a IA não tem certeza: confira na fonte')}`) : ''),
          h('div', { class: 'row' }, aiButton(t('Próxima pergunta'), ask),
            h('button', { class: 'btn sm', type: 'button', onclick: async () => { st.cards.push(newCard(tp.id, q, g?.explicacao || ans.value, { src, ai: true, unsure: !!g?.incerto })); await save(); toast(t('Virou flashcard')); } }, `🃏 ${t('Guardar como card')}`)));
      }), slot));
  };
  return h('section', {}, h('h3', {}, `🧑‍🏫 ${t('Praticar com o tutor')}`),
    h('p', { class: 'muted small' }, t('A IA faz uma pergunta por vez, a partir das fontes ligadas. Você responde com as suas palavras e ela corrige e explica.')),
    box, h('div', { class: 'row' }, aiButton(`▶ ${t('Começar')}`, ask)));
}

// ---------- progresso e cronograma ----------
function scheduleList(list) {
  return h('div', { class: 'list' }, ...list.map((s) => h('label', { class: 'li' },
    h('span', { class: 'row' }, h('input', { type: 'checkbox', checked: s.done, onchange: async (e) => { s.done = e.target.checked; await save(); } }),
      h('span', {}, h('b', {}, new Date(`${s.date}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })), ' · ', s.topicId ? h('a', { href: `#t=${s.topicId}/cards` }, s.title) : s.title)),
    h('button', { class: 'btn sm icon', type: 'button', 'aria-label': t('Apagar'), onclick: async (e) => { e.preventDefault(); st.schedule = st.schedule.filter((x) => x.id !== s.id); await save(); render(); } }, '🗑'))));
}

function renderPlan() {
  const p = progress(st);
  const goal = h('input', { type: 'number', min: 1, max: 500, value: st.goal.cardsPerDay, style: 'width:90px' });
  goal.onchange = async () => { st.goal.cardsPerDay = Math.max(1, Number(goal.value) || 20); await save(); };
  const upcoming = st.schedule.filter((s) => s.date >= today() || !s.done).sort((a, b) => a.date.localeCompare(b.date));
  view().replaceChildren(
    h('section', {}, h('h2', {}, `📈 ${t('Progresso')}`),
      h('div', { class: 'kpis' }, kpi('Dias seguidos', `🔥 ${p.streak}`), kpi('Feitos hoje', `${p.doneToday}/${p.goal}`), kpi('Cards aprendidos', `${p.mature}/${p.cards}`), kpi('Acertos (30 dias)', pct(p.accuracy)), kpi('Média dos simulados', pct(p.quizAvg))),
      h('h3', {}, t('Revisões nos últimos 14 dias')), spark(p),
      h('div', { class: 'row' }, h('label', { class: 'row' }, t('Meta de cards por dia:'), goal)),
      h('h3', {}, t('Por tópico')),
      h('div', { class: 'bars' }, ...st.topics.map((tp) => { const g = topicProgress(st, tp.id); return h('div', { class: 'bar-row' }, h('span', {}, tp.name), h('div', { class: 'bar' }, h('i', { style: { width: `${Math.round(g.value * 100)}%` } })), h('span', {}, pct(g.value))); }))),
    h('section', {}, h('div', { class: 'row' }, h('h2', {}, `🗓️ ${t('Cronograma')}`), h('span', { class: 'spacer' }),
      h('button', { class: 'btn sm', type: 'button', onclick: async () => {
        const v = await form('Novo item do cronograma', [{ k: 'date', label: 'Dia', type: 'date', value: today() }, { k: 'title', label: 'O que estudar', max: 160 }]);
        if (!v || !v.title.trim() || !v.date) return;
        st.schedule.push({ id: uid(), date: v.date, title: v.title.trim(), topicId: '', done: false });
        await save();
        render();
      } }, `＋ ${t('Item')}`)),
      h('div', { class: 'row' }, ...st.projects.filter((pr) => pr.examDate).map((pr) => h('button', { class: 'btn sm', type: 'button', onclick: async () => {
        const plan = planUntil(st, pr.id);
        if (!plan.length) { toast(t('A prova já passou ou o projeto não tem tópicos.')); return; }
        if (!confirm(`${t('Distribuir os tópicos de')} ${pr.name} ${t('até a prova')} (${plan.length} ${t('itens')})?`)) return;
        const tids = new Set(st.topics.filter((x) => x.projectId === pr.id).map((x) => x.id));
        st.schedule = [...st.schedule.filter((s) => s.done || !(tids.has(s.topicId) || s.title.endsWith(pr.name))), ...plan];
        await save();
        render();
      } }, `✨ ${t('Montar cronograma até a prova de')} ${pr.name}`)),
      st.projects.some((pr) => pr.examDate) ? '' : h('small', { class: 'muted' }, t('Dica: ponha a data da prova no projeto (✎) para montar o cronograma automaticamente.'))),
      upcoming.length ? scheduleList(upcoming) : h('p', { class: 'muted' }, t('Nada no cronograma ainda.'))));
}

// ---------- rotas ----------
function render() {
  const hsh = decodeURIComponent(location.hash.slice(1));
  document.onkeydown = null;
  renderTree();
  if (hsh === 'revisar') return renderReview();
  if (hsh.startsWith('revisar=')) return renderReview([hsh.slice(8)]);
  if (hsh === 'simulado') return renderSim();
  if (hsh === 'progresso') return renderPlan();
  if (hsh.startsWith('t=')) {
    const [id, tab] = hsh.slice(2).split('/');
    const tp = topicById(id);
    if (tp) return renderTopic(tp, tab || 'resumo');
  }
  return renderHome();
}

async function init() {
  data = await loadData();
  initI18n(data.settings.lang);
  applyLook(data.settings);
  startIconizer();
  [st, items] = await Promise.all([loadStudy(), loadItems()]);
  $('#goHome').onclick = () => { location.hash = ''; };
  $('#addProject').onclick = addProject;
  $('#goReview').onclick = () => { location.hash = 'revisar'; };
  $('#goSim').onclick = () => { location.hash = 'simulado'; };
  $('#goPlan').onclick = () => { location.hash = 'progresso'; };
  addEventListener('hashchange', render);
  chrome.storage.onChanged.addListener(async (c, area) => {
    if (area !== 'local') return;
    if (c[STUDY_KEY] && !saving) { st = await loadStudy(); render(); }
    if (c.nt_brain) items = await loadItems();
  });
  render();
}
init();
