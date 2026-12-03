// NeuroTab — Modo Estudante (0.9.5, #11): modelo de dados, revisão espaçada (SM-2), questionários,
// simulados, glossário, mapa mental, cronograma e progresso. Puro e testável; a página (study.js) e o
// widget só leem e gravam por aqui. Tudo funciona sem IA; o que a IA gera guarda a fonte e a incerteza.

export const STUDY_KEY = 'nt_study';
const DAY = 864e5;

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** Data local AAAA-MM-DD. */
export function today(d = new Date()) {
  const z = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export const addDays = (day, n) => { const d = new Date(`${day}T12:00:00`); d.setDate(d.getDate() + n); return today(d); };
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T12:00:00`) - Date.parse(`${a}T12:00:00`)) / DAY);

export const emptyStudy = () => ({ v: 1, projects: [], topics: [], cards: [], reviews: [], quizzes: [], attempts: [], glossary: [], schedule: [], goal: { cardsPerDay: 20 } });

const str = (v, max = 4000) => (typeof v === 'string' ? v.slice(0, max) : '');
const arr = (v) => (Array.isArray(v) ? v : []);
const num = (v, d) => (Number.isFinite(Number(v)) ? Number(v) : d);
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
/** Vínculo com uma fonte do cérebro: { itemId, quote? }. */
const src = (s) => (s && typeof s === 'object' && typeof s.itemId === 'string' ? { itemId: s.itemId, quote: str(s.quote, 300) } : null);

/** Confere tudo o que vem do armazenamento ou de um backup. */
export function sanitizeStudy(o) {
  const r = o && typeof o === 'object' ? o : {};
  const projects = arr(r.projects).filter((p) => p && p.id).map((p) => ({ id: String(p.id), name: str(p.name, 80) || 'Projeto', icon: str(p.icon, 8) || '📚', color: str(p.color, 9), examDate: isDay(p.examDate) ? p.examDate : '', createdAt: num(p.createdAt, Date.now()) }));
  const pids = new Set(projects.map((p) => p.id));
  const topics = arr(r.topics).filter((t) => t && t.id && pids.has(t.projectId)).map((t, i) => ({
    id: String(t.id), projectId: t.projectId, name: str(t.name, 120) || 'Tópico', order: num(t.order, i),
    notes: str(t.notes, 50000), map: str(t.map, 20000), refs: [...new Set(arr(t.refs).filter((x) => typeof x === 'string'))], createdAt: num(t.createdAt, Date.now()),
  }));
  const tids = new Set(topics.map((t) => t.id));
  const cards = arr(r.cards).filter((c) => c && c.id && tids.has(c.topicId)).map((c) => ({
    id: String(c.id), topicId: c.topicId, front: str(c.front, 2000), back: str(c.back, 4000), src: src(c.src), ai: !!c.ai, unsure: !!c.unsure,
    ease: Math.max(1.3, num(c.ease, 2.5)), interval: Math.max(0, num(c.interval, 0)), reps: Math.max(0, num(c.reps, 0)), lapses: Math.max(0, num(c.lapses, 0)),
    due: isDay(c.due) ? c.due : today(), createdAt: num(c.createdAt, Date.now()), suspended: !!c.suspended,
  }));
  const cids = new Set(cards.map((c) => c.id));
  const quizzes = arr(r.quizzes).filter((q) => q && q.id && tids.has(q.topicId)).map((q) => ({
    id: String(q.id), topicId: q.topicId, title: str(q.title, 120) || 'Questionário', createdAt: num(q.createdAt, Date.now()),
    questions: arr(q.questions).filter((x) => x && x.q).map((x) => sanitizeQuestion(x)),
  }));
  const qids = new Set(quizzes.map((q) => q.id));
  return {
    v: 1,
    projects,
    topics,
    cards,
    reviews: arr(r.reviews).filter((x) => x && cids.has(x.cardId) && Number.isFinite(x.at)).map((x) => ({ cardId: x.cardId, at: x.at, grade: Math.max(0, Math.min(3, num(x.grade, 2))) })).slice(-5000),
    quizzes,
    attempts: arr(r.attempts).filter((a) => a && (qids.has(a.quizId) || a.quizId === 'simulado')).map((a) => ({
      id: String(a.id || uid()), quizId: a.quizId, title: str(a.title, 120), at: num(a.at, Date.now()), secs: Math.max(0, num(a.secs, 0)),
      answers: arr(a.answers).map((x) => ({ qid: String(x.qid), topicId: str(x.topicId, 40), given: str(String(x.given ?? ''), 4000), correct: !!x.correct, feedback: str(x.feedback, 2000) })),
      score: Math.max(0, Math.min(1, num(a.score, 0))),
    })).slice(-500),
    glossary: arr(r.glossary).filter((g) => g && g.id && tids.has(g.topicId)).map((g) => ({ id: String(g.id), topicId: g.topicId, term: str(g.term, 120), def: str(g.def, 2000), src: src(g.src), ai: !!g.ai })),
    schedule: arr(r.schedule).filter((s) => s && s.id && isDay(s.date)).map((s) => ({ id: String(s.id), date: s.date, title: str(s.title, 160), topicId: tids.has(s.topicId) ? s.topicId : '', done: !!s.done })),
    goal: { cardsPerDay: Math.max(1, Math.min(500, num(r.goal?.cardsPerDay, 20))) },
  };
}

/** Junta um backup ao que já existe (modo "juntar"): itens com o mesmo id ficam como estão. */
export function mergeStudy(a, b) {
  const out = sanitizeStudy(a);
  for (const k of ['projects', 'topics', 'cards', 'quizzes', 'glossary', 'schedule', 'attempts']) {
    const ids = new Set(out[k].map((x) => x.id));
    out[k].push(...b[k].filter((x) => !ids.has(x.id)));
  }
  const seen = new Set(out.reviews.map((r) => `${r.cardId}:${r.at}`));
  out.reviews.push(...b.reviews.filter((r) => !seen.has(`${r.cardId}:${r.at}`)));
  return sanitizeStudy(out);
}

export function sanitizeQuestion(x) {
  const kind = ['mc', 'tf', 'open'].includes(x.kind) ? x.kind : (arr(x.options).length ? 'mc' : 'open');
  const options = kind === 'mc' ? arr(x.options).map((o) => str(String(o), 500)).filter(Boolean).slice(0, 8) : kind === 'tf' ? ['Verdadeiro', 'Falso'] : [];
  let answer = x.answer;
  if (kind === 'mc') answer = Math.max(0, Math.min(options.length - 1, num(answer, 0)));
  else if (kind === 'tf') answer = answer === true || answer === 0 || answer === 'true' || answer === 'Verdadeiro' ? 0 : 1;
  else answer = str(String(answer ?? ''), 4000);
  return { id: String(x.id || uid()), kind, q: str(x.q, 2000), options, answer, explanation: str(x.explanation, 3000), src: src(x.src), ai: !!x.ai, unsure: !!x.unsure };
}

// ---------- Revisão espaçada (SM-2, como no Anki) ----------
export const GRADES = [
  { v: 0, label: 'Errei', key: '1' }, { v: 1, label: 'Difícil', key: '2' }, { v: 2, label: 'Bom', key: '3' }, { v: 3, label: 'Fácil', key: '4' },
];

/** Novo estado do card depois de uma resposta (0 errei · 1 difícil · 2 bom · 3 fácil). Puro. */
export function schedule(card, grade, day = today()) {
  const c = { ...card };
  if (grade === 0) {
    c.lapses += 1;
    c.reps = 0;
    c.interval = 0;
    c.ease = Math.max(1.3, c.ease - 0.2);
    c.due = day; // volta hoje mesmo, no fim da fila
    return c;
  }
  if (grade === 1) {
    c.interval = Math.max(1, Math.round((c.interval || 1) * 1.2));
    c.ease = Math.max(1.3, c.ease - 0.15);
  } else if (grade === 2) {
    c.interval = c.reps === 0 ? 1 : c.reps === 1 ? 3 : Math.max(c.interval + 1, Math.round(c.interval * c.ease));
  } else {
    c.interval = c.reps === 0 ? 4 : Math.max(c.interval + 1, Math.round(c.interval * c.ease * 1.3));
    c.ease = Math.min(3.5, c.ease + 0.15);
  }
  c.reps += 1;
  c.due = addDays(day, c.interval);
  return c;
}

/** Quando o card volta, para mostrar nos botões ("10 min", "1 d", "3 d"). */
export function preview(card, grade, day = today()) {
  const n = schedule(card, grade, day);
  return grade === 0 ? 'agora' : `${daysBetween(day, n.due)} d`;
}

/** Cards para revisar hoje (vencidos primeiro, novos por último), opcionalmente só de alguns tópicos. */
export function dueCards(st, { day = today(), topicIds = null, limitNew = Infinity } = {}) {
  const set = topicIds ? new Set(topicIds) : null;
  const due = st.cards.filter((c) => !c.suspended && c.due <= day && (!set || set.has(c.topicId)));
  const old = due.filter((c) => c.reps > 0 || c.lapses > 0).sort((a, b) => a.due.localeCompare(b.due));
  const fresh = due.filter((c) => c.reps === 0 && c.lapses === 0).sort((a, b) => a.createdAt - b.createdAt).slice(0, limitNew);
  return [...old, ...fresh];
}

/** Registra a resposta: devolve o estado novo (card reagendado + revisão no histórico). */
export function answerCard(st, cardId, grade, { day = today(), now = Date.now() } = {}) {
  const s = { ...st, cards: st.cards.map((c) => (c.id === cardId ? schedule(c, grade, day) : c)), reviews: [...st.reviews, { cardId, at: now, grade }].slice(-5000) };
  return s;
}

/** Cards de "pergunta :: resposta" (uma por linha) ou "pergunta\tresposta" (colado de planilha). */
export function parseCards(text) {
  return String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
    const m = l.split(/\s*(?:::|\t|\s=\s)\s*/);
    return m.length >= 2 ? { front: m[0], back: m.slice(1).join(' :: ') } : null;
  }).filter((x) => x && x.front && x.back);
}

// ---------- Questionários e simulados ----------
const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();

/**
 * Corrige uma resposta sem IA. mc/tf: confere a alternativa. open: compara com a resposta esperada
 * (palavras importantes em comum); quando não dá para ter certeza, devolve `self: true` para a pessoa marcar.
 */
export function grade(q, given) {
  if (q.kind === 'mc' || q.kind === 'tf') return { correct: Number(given) === Number(q.answer), self: false };
  const a = fold(q.answer);
  const g = fold(given);
  if (!g) return { correct: false, self: false };
  if (a && g === a) return { correct: true, self: false };
  const words = (s) => new Set(s.split(' ').filter((w) => w.length > 3));
  const A = words(a);
  if (!A.size) return { correct: false, self: true };
  const hit = [...words(g)].filter((w) => A.has(w)).length / A.size;
  return hit >= 0.6 ? { correct: true, self: false, partial: hit < 1 } : { correct: false, self: true };
}

/** Questões para um simulado: sorteia de vários tópicos (mistura questionários e, se pedir, flashcards). */
export function buildSimulado(st, { topicIds, count = 10, withCards = true, rnd = Math.random } = {}) {
  const set = new Set(topicIds);
  const pool = [];
  for (const qz of st.quizzes) if (set.has(qz.topicId)) for (const q of qz.questions) pool.push({ ...q, topicId: qz.topicId });
  if (withCards) for (const c of st.cards) if (set.has(c.topicId) && !c.suspended) pool.push({ id: `card:${c.id}`, kind: 'open', q: c.front, answer: c.back, explanation: '', src: c.src, topicId: c.topicId, fromCard: true });
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, count);
}

export function attemptScore(answers) {
  return answers.length ? answers.filter((a) => a.correct).length / answers.length : 0;
}

// ---------- Mapa mental (a partir de um esboço com recuo) ----------
/** "Centro\n  - Ramo\n    - Folha" → árvore { text, children }. Linhas com "-", "*" ou só recuo. */
export function parseOutline(text, fallback = 'Tópico') {
  const lines = String(text || '').split('\n').filter((l) => l.trim());
  const root = { text: fallback, children: [] };
  const stack = [{ depth: -1, node: root }];
  let first = true;
  for (const raw of lines) {
    const depth = raw.match(/^\s*/)[0].replace(/\t/g, '  ').length;
    const txt = raw.trim().replace(/^[-*•]\s*/, '');
    if (first && !/^\s*[-*•]/.test(raw) && depth === 0) { root.text = txt; first = false; continue; }
    first = false;
    while (stack.length > 1 && stack[stack.length - 1].depth >= depth) stack.pop();
    const node = { text: txt, children: [] };
    stack[stack.length - 1].node.children.push(node);
    stack.push({ depth, node });
  }
  return root;
}

/** Posições de um mapa radial: [{ x, y, text, depth, parent: índice | -1 }] num quadro de w × h. */
export function layoutMap(tree, w = 900, h = 600) {
  const out = [{ x: w / 2, y: h / 2, text: tree.text, depth: 0, parent: -1 }];
  const leaves = (n) => (n.children.length ? n.children.reduce((s, c) => s + leaves(c), 0) : 1);
  const total = Math.max(1, leaves(tree));
  const R = Math.min(w, h) / 2 - 60;
  const maxDepth = (n) => (n.children.length ? 1 + Math.max(...n.children.map(maxDepth)) : 0);
  const D = Math.max(1, maxDepth(tree));
  function place(n, parentIdx, depth, a0, a1) {
    let a = a0;
    for (const c of n.children) {
      const span = ((a1 - a0) * leaves(c)) / Math.max(1, leaves(n));
      const mid = a + span / 2;
      const r = (R * depth) / D;
      out.push({ x: w / 2 + r * Math.cos(mid), y: h / 2 + r * Math.sin(mid) * 0.82, text: c.text, depth, parent: parentIdx });
      place(c, out.length - 1, depth + 1, a, a + span);
      a += span;
    }
  }
  place(tree, 0, 1, -Math.PI / 2, (3 * Math.PI) / 2);
  void total;
  return out;
}

// ---------- Progresso e cronograma ----------
/** Números do painel de progresso. */
export function progress(st, { day = today(), now = Date.now() } = {}) {
  const byDay = new Map();
  for (const r of st.reviews) { const d = today(new Date(r.at)); byDay.set(d, (byDay.get(d) || 0) + 1); }
  let streak = 0;
  for (let d = byDay.has(day) ? day : addDays(day, -1); byDay.has(d); d = addDays(d, -1)) streak++;
  const last14 = Array.from({ length: 14 }, (_, i) => { const d = addDays(day, i - 13); return { day: d, n: byDay.get(d) || 0 }; });
  const mature = st.cards.filter((c) => c.interval >= 21).length;
  const recent = st.reviews.filter((r) => now - r.at < 30 * DAY);
  const accuracy = recent.length ? recent.filter((r) => r.grade >= 2).length / recent.length : null;
  const due = dueCards(st, { day }).length;
  const doneToday = byDay.get(day) || 0;
  const scores = st.attempts.slice(-10).map((a) => a.score);
  return {
    cards: st.cards.length, due, doneToday, goal: st.goal.cardsPerDay, streak, mature, accuracy, last14,
    quizAvg: scores.length ? scores.reduce((s, x) => s + x, 0) / scores.length : null,
    nextExam: st.projects.filter((p) => p.examDate && p.examDate >= day).sort((a, b) => a.examDate.localeCompare(b.examDate))[0] || null,
    pendingSchedule: st.schedule.filter((s) => !s.done && s.date <= day).length,
  };
}

/** Progresso de um tópico (0–1): cards já aprendidos (intervalo ≥ 7 dias) e acertos nos questionários. */
export function topicProgress(st, topicId) {
  const cards = st.cards.filter((c) => c.topicId === topicId);
  const learned = cards.length ? cards.filter((c) => c.interval >= 7).length / cards.length : null;
  const att = st.attempts.flatMap((a) => a.answers.filter((x) => x.topicId === topicId));
  const quiz = att.length ? att.filter((x) => x.correct).length / att.length : null;
  const parts = [learned, quiz].filter((x) => x != null);
  return { cards: cards.length, learned, quiz, value: parts.length ? parts.reduce((s, x) => s + x, 0) / parts.length : 0 };
}

/**
 * Cronograma até a prova: distribui os tópicos do projeto nos dias que faltam, com uma revisão geral
 * nos 2 últimos dias. Devolve itens { date, title, topicId } (a página grava em `schedule`).
 */
export function planUntil(st, projectId, { day = today() } = {}) {
  const p = st.projects.find((x) => x.id === projectId);
  if (!p?.examDate || p.examDate <= day) return [];
  const topics = st.topics.filter((t) => t.projectId === projectId).sort((a, b) => a.order - b.order);
  if (!topics.length) return [];
  const days = daysBetween(day, p.examDate);
  const studyDays = Math.max(1, days - 2);
  const out = [];
  topics.forEach((t, i) => {
    const d = addDays(day, Math.floor((i * studyDays) / topics.length));
    out.push({ id: uid(), date: d, title: `Estudar: ${t.name}`, topicId: t.id, done: false });
  });
  for (let k = Math.max(1, days - 2); k < days; k++) out.push({ id: uid(), date: addDays(day, k), title: `Revisão geral: ${p.name}`, topicId: '', done: false });
  return out;
}

// ---------- IA (opcional) ----------
/**
 * Pedido para a IA gerar material de estudo a partir das fontes e notas do tópico.
 * kind: cards | quiz | glossary | map. sources: [{ itemId, title, text }]. Cada item volta com o
 * índice da fonte usada (para manter o vínculo) e "incerto" quando a fonte não sustenta bem.
 */
export function genPrompt(kind, topic, sources, { count = 8 } = {}) {
  const what = {
    cards: `${count} flashcards {"frente","verso","fonte","incerto"}`,
    quiz: `${count} questões {"tipo":"mc"|"tf"|"open","pergunta","alternativas":[…] (só em mc),"resposta" (índice em mc; true/false em tf; texto em open),"explicacao","fonte","incerto"}`,
    glossary: `até ${count} termos {"termo","definicao","fonte","incerto"}`,
    map: 'um mapa mental como esboço em texto: primeira linha é o tema central e cada ramo começa com "- ", com recuo de 2 espaços por nível (máximo 3 níveis, até 25 ramos)',
  }[kind];
  const key = { cards: 'cards', quiz: 'questoes', glossary: 'termos', map: 'esboco' }[kind];
  return {
    system: 'Você é um tutor que cria material de estudo em português, fiel às fontes dadas. Use só o que as fontes dizem; quando precisar completar com conhecimento geral ou a fonte for ambígua, marque "incerto": true. Em "fonte", ponha o número da fonte usada (1, 2…). Responda só com JSON.',
    user: `Tópico: ${topic.name}\n\nGere ${what}. Formato: {"${key}": ${kind === 'map' ? '"…"' : '[…]'}}\n\n${sources.map((s, i) => `[Fonte ${i + 1}] ${s.title}\n${String(s.text || '').slice(0, 6000)}`).join('\n\n') || '(sem fontes: use as notas do tópico)'}\n\nNotas do tópico:\n${String(topic.notes || '').slice(0, 4000) || '(vazias)'}`,
  };
}

/** Lê a resposta da IA e devolve itens prontos (com src e unsure). */
export function readGen(kind, obj, sources, topicId) {
  const pickSrc = (n) => { const s = sources[Number(n) - 1]; return s ? { itemId: s.itemId, quote: '' } : null; };
  if (kind === 'map') return typeof obj?.esboco === 'string' ? obj.esboco : '';
  if (kind === 'cards') return arr(obj?.cards).filter((c) => c?.frente && c?.verso).map((c) => ({ id: uid(), topicId, front: str(c.frente, 2000), back: str(c.verso, 4000), src: pickSrc(c.fonte), ai: true, unsure: !!c.incerto, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: today(), createdAt: Date.now(), suspended: false }));
  if (kind === 'glossary') return arr(obj?.termos).filter((g) => g?.termo && g?.definicao).map((g) => ({ id: uid(), topicId, term: str(g.termo, 120), def: str(g.definicao, 2000), src: pickSrc(g.fonte), ai: true, unsure: !!g.incerto }));
  return arr(obj?.questoes).filter((q) => q?.pergunta).map((q) => sanitizeQuestion({ kind: q.tipo, q: q.pergunta, options: q.alternativas, answer: q.resposta, explanation: q.explicacao, src: pickSrc(q.fonte), ai: true, unsure: !!q.incerto }));
}

/** Aprendizagem ativa: a IA faz uma pergunta sobre o tópico. */
export function tutorAsk(topic, sources, history = []) {
  return {
    system: 'Você é um tutor socrático. Faça UMA pergunta por vez sobre o tópico, baseada nas fontes, variando entre lembrar, explicar e aplicar. Não dê a resposta. Responda só com JSON {"pergunta","fonte"}.',
    user: `Tópico: ${topic.name}\nPerguntas já feitas: ${history.map((h) => h.q).join(' | ') || '(nenhuma)'}\n\n${sources.map((s, i) => `[Fonte ${i + 1}] ${s.title}\n${String(s.text || '').slice(0, 5000)}`).join('\n\n') || `Notas:\n${String(topic.notes || '').slice(0, 4000)}`}`,
  };
}

/** Aprendizagem ativa: a IA corrige a resposta do estudante e explica. */
export function tutorGrade(topic, question, answer, sources) {
  return {
    system: 'Você é um tutor gentil e exato. Corrija a resposta do estudante usando as fontes. Diga o que está certo, o que falta ou está errado, e explique em poucas frases. Se as fontes não bastarem para ter certeza, diga isso. Responda só com JSON {"correto": true|false|"parcial", "explicacao", "fonte", "incerto"}.',
    user: `Tópico: ${topic.name}\nPergunta: ${question}\nResposta do estudante: ${answer}\n\n${sources.map((s, i) => `[Fonte ${i + 1}] ${s.title}\n${String(s.text || '').slice(0, 5000)}`).join('\n\n') || `Notas:\n${String(topic.notes || '').slice(0, 4000)}`}`,
  };
}
