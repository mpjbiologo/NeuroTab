// NeuroTab — a IA aprende com as suas correções (0.9.8.3, #137). Sem treinar modelo nenhum:
// quando a pessoa corrige o que a IA sugeriu (título, tags e tipo de uma nota; a ação de um comando de voz),
// a correção fica guardada AQUI (nt_learned) e vira exemplo nas próximas vezes.
//
// - Organizar: até 4 correções parecidas vão no pedido como exemplos, mais as tags que a pessoa usa.
// - Voz: a mesma frase (ou quase) é resolvida aqui mesmo, antes das regras e da IA; frases diferentes
//   vão à IA com as correções parecidas como exemplo.
// - IA na internet: a pessoa escolhe o que vai nos exemplos (settings.learn.cloud):
//   'meta' (só título, tags e tipo; padrão), 'snippet' (+ trecho curto da nota) ou 'none' (nada).
// As partes puras (sem chrome.*) ficam acima de "armazenamento", para os testes.

export const LEARNED_KEY = 'nt_learned';
export const LEARN_MAX = 200; // por área
export const SNIPPET = 120;
export const LEARN_DEFAULT = { organize: true, voice: true, cloud: 'meta' };
const CLOUD = ['meta', 'snippet', 'none'];

export function sanitizeLearn(x) {
  const o = x && typeof x === 'object' ? x : {};
  return {
    organize: o.organize !== false,
    voice: o.voice !== false,
    cloud: CLOUD.includes(o.cloud) ? o.cloud : LEARN_DEFAULT.cloud,
  };
}

const clip = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const tagList = (xs) => [...new Set((Array.isArray(xs) ? xs : []).map((t) => clip(t, 40).toLowerCase().replace(/^#/, '')).filter(Boolean))].slice(0, 8);

/** Texto normalizado para comparar frases: minúsculas, sem acento, sem pontuação. */
export function norm(s) {
  return String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
}
const words = (s) => new Set(norm(s).split(' ').filter((w) => w.length > 2));

/** Semelhança entre dois textos (0 a 1), pelas palavras em comum. */
export function similarity(a, b) {
  const A = words(a); const B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0;
  for (const w of A) if (B.has(w)) n++;
  return n / (A.size + B.size - n); // Jaccard
}

/** Distância de edição (para "quase a mesma frase"). */
function lev(a, b) {
  if (a === b) return 0;
  const m = a.length; const n = b.length;
  if (!m || !n) return m || n;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[n];
}

// Ações de voz que podem ser aprendidas (as que não dependem de números: timer e alarme ficam de fora).
export const VOICE_ACTIONS = ['note', 'idea', 'task', 'reminder', 'open', 'search', 'route', 'ask', 'parcel'];
export const VOICE_LABEL = {
  note: 'Nota', idea: 'Ideia', task: 'Tarefa', reminder: 'Lembrete', open: 'Abrir site',
  search: 'Pesquisar na web', route: 'Rota até', ask: 'Perguntar ao cérebro', parcel: 'Rastrear encomenda',
};
/** O campo de texto de cada ação. */
export const VOICE_FIELD = { note: 'text', idea: 'text', task: 'text', reminder: 'text', open: 'target', search: 'query', route: 'target', ask: 'query', parcel: 'text' };

export function cleanIntent(x) {
  if (!x || !VOICE_ACTIONS.includes(x.action)) return null;
  const f = VOICE_FIELD[x.action];
  const v = clip(x[f], 300);
  if (!v) return null;
  return { action: x.action, [f]: v };
}

export function emptyLearned() { return { organize: [], voice: [], stats: {} }; }

export function sanitizeLearned(x) {
  const o = x && typeof x === 'object' ? x : {};
  const org = (Array.isArray(o.organize) ? o.organize : []).map((e) => {
    if (!e || typeof e !== 'object') return null;
    const user = { title: clip(e.user?.title, 90), tags: tagList(e.user?.tags), type: clip(e.user?.type, 12) };
    const ai = { title: clip(e.ai?.title, 90), tags: tagList(e.ai?.tags), type: clip(e.ai?.type, 12) };
    if (!user.title && !user.tags.length) return null;
    return { id: clip(e.id, 40), t: Number(e.t) || 0, snippet: clip(e.snippet, SNIPPET), ai, user };
  }).filter(Boolean).slice(0, LEARN_MAX);
  const voice = (Array.isArray(o.voice) ? o.voice : []).map((e) => {
    const intent = cleanIntent(e?.intent);
    const phrase = clip(e?.phrase, 200);
    return intent && phrase ? { t: Number(e.t) || 0, phrase, norm: norm(phrase), intent, uses: Math.max(0, Number(e.uses) || 0) } : null;
  }).filter(Boolean).slice(0, LEARN_MAX);
  const stats = {};
  for (const [k, v] of Object.entries(o.stats && typeof o.stats === 'object' ? o.stats : {})) if (/^\d{4}-\d{2}$/.test(k) && Number(v) > 0) stats[k] = Math.round(Number(v));
  return { organize: org, voice, stats };
}

export const monthOf = (t = Date.now()) => new Date(t).toISOString().slice(0, 7);
const bump = (st, now) => { const k = monthOf(now); st.stats[k] = (st.stats[k] || 0) + 1; };

/**
 * Compara o que a IA sugeriu com o que a pessoa deixou. Devolve a correção, ou null se ela aceitou.
 * ai = { title, tags, type } (o que a IA disse); user = { title, tags, type } (o que ficou).
 */
export function diffOrganize(ai, user) {
  if (!ai) return null;
  const a = { title: clip(ai.title, 90), tags: tagList(ai.tags), type: clip(ai.type, 12) };
  const u = { title: clip(user?.title, 90), tags: tagList(user?.tags), type: clip(user?.type, 12) };
  const sameTags = a.tags.length === u.tags.length && a.tags.every((x) => u.tags.includes(x));
  const titleChanged = !!a.title && norm(a.title) !== norm(u.title);
  if (!titleChanged && sameTags && (!a.type || a.type === u.type)) return null;
  return { ai: a, user: u };
}

/** Guarda a correção de uma nota (uma por nota: a mais recente vale). */
export function recordOrganize(state, { id = '', text = '', ai, user }, now = Date.now()) {
  const d = diffOrganize(ai, user);
  if (!d) return false;
  state.organize = state.organize.filter((e) => !id || e.id !== id);
  state.organize.unshift({ id: clip(id, 40), t: now, snippet: clip(text, SNIPPET), ...d });
  state.organize = state.organize.slice(0, LEARN_MAX);
  bump(state, now);
  return true;
}

/** Guarda "esta frase quer dizer esta ação". */
export function recordVoice(state, phrase, intent, now = Date.now()) {
  const it = cleanIntent(intent);
  const p = clip(phrase, 200);
  if (!it || !p) return false;
  const n = norm(p);
  state.voice = [{ t: now, phrase: p, norm: n, intent: it, uses: 0 }, ...state.voice.filter((e) => e.norm !== n)].slice(0, LEARN_MAX);
  bump(state, now);
  return true;
}

/** Frase aprendida igual (ou quase: até 2 letras de diferença em frases de 12+ letras). */
export function findVoice(state, phrase) {
  const n = norm(phrase);
  if (!n) return null;
  const exact = state.voice.find((e) => e.norm === n);
  if (exact) return exact;
  if (n.length < 12) return null;
  return state.voice.find((e) => Math.abs(e.norm.length - n.length) <= 2 && lev(e.norm, n) <= 2) || null;
}

/** As correções mais parecidas com um texto (para exemplos). */
export function nearest(list, text, n = 4, key = (e) => e.snippet || e.user?.title || e.phrase) {
  return list.map((e) => ({ e, s: similarity(text, key(e)) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || b.e.t - a.e.t).slice(0, n).map((x) => x.e);
}

/** As tags que a pessoa mais usa nas notas. */
export function tagVocabulary(items, n = 40) {
  const c = new Map();
  for (const it of items || []) for (const t of it.tags || []) { const k = String(t).toLowerCase().trim(); if (k) c.set(k, (c.get(k) || 0) + 1); }
  return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, n).map(([k]) => k);
}

const TYPE_PT = { note: 'nota', task: 'tarefa', idea: 'ideia', clip: 'trecho', page: 'pagina' };

/**
 * O que acrescentar ao pedido de organizar. cloud = a IA é na internet; mode = settings.learn.cloud.
 * Na internet, nunca vai trecho de outra nota, a não ser que a pessoa escolha 'snippet'.
 */
export function organizeHints(state, { text = '', tags = [], cloud = false, mode = 'meta' } = {}) {
  if (cloud && mode === 'none') return '';
  const out = [];
  if (tags.length) out.push(`Tags que a pessoa já usa (prefira estas quando servirem, com a mesma grafia): ${tags.join(', ')}`);
  const ex = nearest(state.organize, text, 4);
  if (ex.length) {
    const withSnippet = !cloud || mode === 'snippet';
    out.push('Correções que a pessoa fez antes (siga o jeito dela):');
    for (const e of ex) {
      const tipo = TYPE_PT[e.user.type] || e.user.type || '';
      const sug = [e.ai.title && `título "${e.ai.title}"`, e.ai.tags.length && `tags ${e.ai.tags.join(', ')}`].filter(Boolean).join(', ');
      const ok = [e.user.title && `título "${e.user.title}"`, e.user.tags.length && `tags ${e.user.tags.join(', ')}`, tipo && `tipo ${tipo}`].filter(Boolean).join(', ');
      out.push(`- ${withSnippet && e.snippet ? `Texto: "${e.snippet}" → ` : ''}${sug ? `em vez de ${sug}, ` : ''}ela preferiu ${ok}.`);
    }
  }
  return out.length ? `\n\n${out.join('\n')}` : '';
}

/** Exemplos de voz para a IA (frases parecidas que a pessoa corrigiu). */
export function voiceHints(state, phrase, { cloud = false, mode = 'meta' } = {}) {
  if (cloud && mode === 'none') return '';
  const ex = nearest(state.voice, phrase, 4, (e) => e.phrase);
  if (!ex.length) return '';
  return `\n\nComo esta pessoa usa os comandos (correções dela):\n${ex.map((e) => `"${e.phrase}" → ${JSON.stringify(e.intent.action === 'reminder' ? { action: 'reminder', text: e.intent.text } : e.intent)}`).join('\n')}`;
}

/** Correções no mês atual e no anterior (mostra se está funcionando: devem cair). */
export function correctionsTrend(state, now = Date.now()) {
  const cur = monthOf(now);
  const d = new Date(now); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1);
  const prev = monthOf(d.getTime());
  return { prev: state.stats[prev] || 0, cur: state.stats[cur] || 0 };
}

// ---------- armazenamento ----------
export async function loadLearned() {
  return sanitizeLearned((await chrome.storage.local.get(LEARNED_KEY))[LEARNED_KEY]);
}
export async function saveLearned(state) {
  await chrome.storage.local.set({ [LEARNED_KEY]: sanitizeLearned(state) });
}
/** Lê, muda e grava (as páginas mexem pouco nisto; uma fila simples evita perder uma gravação). */
let q = Promise.resolve();
export function updateLearned(fn) {
  const p = q.then(async () => { const st = await loadLearned(); const r = await fn(st); await saveLearned(st); return r; });
  q = p.catch(() => {});
  return p;
}
