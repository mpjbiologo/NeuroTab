// NeuroTab — boas-vindas e "Montar meu layout" (0.9.4.3).
// Até 10 perguntas de marcar; as respostas viram um layout (tema, fundo, widgets, topo, atalhos,
// sugestões e espaçamento). As respostas ficam guardadas (nas configurações e como uma nota no cérebro),
// para refazer o layout quando a pessoa pedir ("atualize meu layout"). Puro e testável.
import { PALETTE_THEMES } from './palettes.js';

export const PREFS_ITEM_ID = 'pref-layout'; // nota fixa no cérebro com as preferências
export const LAYOUT_UNDO = 'nt_layout_undo';

/** Perguntas: { id, q, multi, options: [{ v, label, icon }] }. Máximo de 10. */
export const QUESTIONS = [
  { id: 'uses', q: 'Para que você vai usar mais a NeuroTab?', hint: 'Pode marcar vários.', multi: true, options: [
    { v: 'work', icon: '💼', label: 'Trabalho' }, { v: 'study', icon: '🎓', label: 'Estudos' }, { v: 'money', icon: '💰', label: 'Finanças pessoais' },
    { v: 'plan', icon: '🗓️', label: 'Organizar o dia' }, { v: 'news', icon: '📰', label: 'Notícias e lazer' }, { v: 'health', icon: '🧘', label: 'Saúde e hábitos' },
  ] },
  { id: 'mood', q: 'Que visual combina com você?', options: [
    { v: 'dark', icon: '🌙', label: 'Escuro e elegante' }, { v: 'light', icon: '☀️', label: 'Claro e leve' },
    { v: 'vivid', icon: '🌈', label: 'Colorido e vibrante' }, { v: 'calm', icon: '🪨', label: 'Sóbrio e discreto' },
  ] },
  { id: 'color', q: 'Uma cor que você gosta', options: [
    { v: 'blue', icon: '🔵', label: 'Azul' }, { v: 'purple', icon: '🟣', label: 'Roxo' }, { v: 'green', icon: '🟢', label: 'Verde' },
    { v: 'orange', icon: '🟠', label: 'Laranja e dourado' }, { v: 'pink', icon: '🩷', label: 'Rosa' }, { v: 'red', icon: '🔴', label: 'Vermelho' }, { v: 'gray', icon: '⚪', label: 'Neutro' },
  ] },
  { id: 'wall', q: 'Como quer o fundo da aba?', options: [
    { v: 'theme', icon: '🎨', label: 'O fundo do tema (já vem com a extensão)' }, { v: 'daily', icon: '📷', label: 'Uma foto nova por dia' },
    { v: 'mine', icon: '🖼️', label: 'Minhas fotos (escolho depois)' }, { v: 'plain', icon: '⬛', label: 'Cor lisa' },
  ] },
  { id: 'amount', q: 'Quanto você quer ver na tela?', options: [
    { v: 'clean', icon: '🧘', label: 'Só o essencial (Modo Clean)' }, { v: 'balanced', icon: '⚖️', label: 'Equilibrado' }, { v: 'full', icon: '🧩', label: 'Tudo à mão' },
  ] },
  { id: 'top', q: 'O que mostrar no topo?', hint: 'Pode marcar vários.', multi: true, options: [
    { v: 'clock', icon: '🕐', label: 'Relógio' }, { v: 'weather', icon: '⛅', label: 'Clima' }, { v: 'search', icon: '🔎', label: 'Barra de pesquisa' }, { v: 'cities', icon: '🌍', label: 'Outras cidades' },
  ] },
  { id: 'links', q: 'Seus sites favoritos: como prefere abrir?', options: [
    { v: 'rail', icon: '📑', label: 'Barra de grupos ao lado' }, { v: 'dock', icon: '🧲', label: 'Dock embaixo, como no celular' },
    { v: 'widget', icon: '🔲', label: 'Bloco de atalhos no meio' }, { v: 'both', icon: '✨', label: 'Barra de grupos e dock' },
  ] },
  { id: 'ai', q: 'E a inteligência artificial?', options: [
    { v: 'yes', icon: '🤖', label: 'Quero usar (configuro a chave depois)' }, { v: 'later', icon: '⏳', label: 'Talvez mais tarde' }, { v: 'no', icon: '🚫', label: 'Prefiro sem IA' },
  ] },
  { id: 'pilot', q: 'Sugestões do que pede atenção (NeuroPilot)', options: [
    { v: 'notify', icon: '🔔', label: 'Sim, e me avise do urgente' }, { v: 'widget', icon: '🧭', label: 'Sim, só no widget' }, { v: 'off', icon: '🙅', label: 'Não quero sugestões' },
  ] },
  { id: 'density', q: 'Tamanho e espaçamento', options: [
    { v: 'compact', icon: '🔹', label: 'Compacto' }, { v: 'normal', icon: '◽', label: 'Normal' }, { v: 'cozy', icon: '⬜', label: 'Espaçoso' },
  ] },
];

export const DEFAULT_ANSWERS = { uses: ['plan'], mood: 'dark', color: 'blue', wall: 'theme', amount: 'balanced', top: ['clock', 'weather', 'search'], links: 'rail', ai: 'later', pilot: 'widget', density: 'normal' };

/** Confere respostas vindas do armazenamento ou do formulário. */
export function sanitizeAnswers(a) {
  const r = a && typeof a === 'object' ? a : {};
  const out = {};
  for (const q of QUESTIONS) {
    const ok = new Set(q.options.map((o) => o.v));
    if (q.multi) out[q.id] = Array.isArray(r[q.id]) ? [...new Set(r[q.id].filter((v) => ok.has(v)))] : [...DEFAULT_ANSWERS[q.id]];
    else out[q.id] = ok.has(r[q.id]) ? r[q.id] : DEFAULT_ANSWERS[q.id];
  }
  return out;
}

// cor + visual → tema
const THEME_BY = {
  dark: { blue: 'horizon', purple: 'ultraviolet', green: 'forest', orange: 'amber', pink: 'nebula', red: 'ember', gray: 'monochrome' },
  light: { blue: 'sky', purple: 'pastel', green: 'cotton', orange: 'sunrise', pink: 'peach', red: 'tangerine', gray: 'cotton' },
  vivid: { blue: 'neon', purple: 'cyberpunk', green: 'cyberlime', orange: 'sunset', pink: 'orchid', red: 'lava', gray: 'neonnight' },
  calm: { blue: 'sobria', purple: 'midnight', green: 'mint', orange: 'desert', pink: 'rosegold', red: 'berry', gray: 'steel' },
};
export const themeFor = (a) => THEME_BY[a.mood]?.[a.color] || 'futurista';

// usos → widgets (na ordem de importância)
const WIDGETS_BY = {
  work: ['pilot', 'reminders', 'agenda', 'email', 'focus'],
  study: ['study', 'capture', 'focus', 'brain', 'ask'],
  money: ['finance', 'quotes', 'calc'],
  plan: ['pilot', 'reminders', 'capture', 'agenda', 'habits'],
  news: ['news', 'weather', 'photos'],
  health: ['habits', 'mood', 'focus'],
};

/** Lista de widgets para as respostas (sem repetir, até 8; tamanho por quantidade). */
export function widgetsFor(a, available = null) {
  const want = [];
  const add = (id) => { if (!want.includes(id) && (!available || available.includes(id))) want.push(id); };
  if (a.links === 'widget') add('shortcuts');
  for (const u of a.uses.length ? a.uses : ['plan']) for (const id of WIDGETS_BY[u] || []) add(id);
  if (a.pilot === 'off') { const i = want.indexOf('pilot'); if (i >= 0) want.splice(i, 1); } else if (!want.includes('pilot')) want.unshift('pilot');
  if (a.ai !== 'no' && !want.includes('ask') && want.length < 7) add('ask');
  if (!want.includes('capture')) want.splice(1, 0, 'capture');
  const max = a.amount === 'full' ? 8 : a.amount === 'clean' ? 3 : 6;
  const list = want.filter((id) => !available || available.includes(id)).slice(0, max);
  return list.map((id, i) => ({ id, w: a.amount === 'full' ? 4 : (list.length % 2 && i === list.length - 1 ? 12 : 6) }));
}

/**
 * Configurações novas a partir das respostas (só as que o layout decide; o resto fica).
 * Devolve { settings, summary: ['Tema Horizon', …] }.
 */
export function buildLayout(answers, settings, { available = null } = {}) {
  const a = sanitizeAnswers(answers);
  const s = structuredClone(settings);
  const summary = [];
  // tema e fundo
  s.theme = themeFor(a);
  s.look = { ...(s.look || {}), accent: '', bg: '', surface: '', text: '', border: '', density: a.density === 'normal' ? 'normal' : a.density };
  summary.push(`Tema ${PALETTE_THEMES[s.theme]?.label || s.theme[0].toUpperCase() + s.theme.slice(1)}`);
  s.bgEnabled = a.wall !== 'plain';
  s.themeWall = a.wall === 'theme';
  s.bgMode = a.wall === 'daily' ? 'slides' : 'image';
  if (a.wall === 'daily') { s.slideSource = 'bing'; s.slideInterval = 1440; }
  summary.push({ theme: 'Fundo do tema', daily: 'Uma foto nova por dia', mine: 'Suas fotos (escolha em Imagem de fundo)', plain: 'Fundo de cor lisa' }[a.wall]);
  // quanto mostrar
  s.clean = { ...(s.clean || {}), on: a.amount === 'clean' };
  if (a.amount === 'clean') summary.push('Modo Clean ligado');
  // topo
  s.showClock = a.top.includes('clock');
  s.heroWeather = a.top.includes('weather');
  s.showSearch = a.top.includes('search');
  s.heroPlaces = a.top.includes('cities');
  // atalhos
  s.dockMode = a.links === 'dock' ? 'off' : 'always';
  s.clean.dock = { ...(s.clean.dock || {}), normal: a.links === 'dock' || a.links === 'both', on: a.links === 'dock' || a.links === 'both' || !!s.clean.dock?.on };
  summary.push({ rail: 'Atalhos na barra de grupos', dock: 'Atalhos na dock', widget: 'Atalhos num bloco no meio', both: 'Atalhos na barra e na dock' }[a.links]);
  // widgets (uma página)
  s.widgets = widgetsFor(a, available);
  s.pages = [];
  summary.push(`${s.widgets.length} widgets: ${s.widgets.map((w) => w.id).join(', ')}`);
  // NeuroPilot
  s.pilot = { ...(s.pilot || {}), on: a.pilot !== 'off', notify: a.pilot === 'notify' };
  // IA: só a preferência; nenhuma chave é criada aqui
  if (a.ai === 'no' && s.ai) s.ai = { ...s.ai, autoEnrich: false };
  s.layoutPrefs = { answers: a, at: Date.now() };
  return { settings: s, summary, answers: a };
}

/** Texto da nota do cérebro com as preferências (em português, legível pela pessoa e pela IA). */
export function prefsText(a) {
  const A = sanitizeAnswers(a);
  const lab = (q, v) => q.options.find((o) => o.v === v)?.label || v;
  return [
    'Minhas preferências de layout da NeuroTab (usadas por "Montar meu layout"; diga "atualize meu layout" para aplicar de novo).',
    '',
    ...QUESTIONS.map((q) => `- ${q.q} ${q.multi ? (A[q.id].map((v) => lab(q, v)).join(', ') || '—') : lab(q, A[q.id])}`),
  ].join('\n');
}
