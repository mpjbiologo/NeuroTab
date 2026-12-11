// NeuroTab — Recados do desenvolvedor (0.9.8.5).
// Um "!" acima dos botões do canto (e no ícone da extensão) avisa que há recado. Os recados vêm
// de dois lugares: os que acompanham cada versão (BUILTIN) e, para falar sem lançar versão, um
// arquivo no site do projeto (REMOTE_URL), consultado no máximo uma vez a cada 20 h, sem enviar nada.
// Tipos: 'news' (novidade: some depois de lida), 'ask' (pedido: volta toda semana até "Não mostrar de novo")
// e 'important' (aviso sério: aparece mesmo nos primeiros dias).
// Texto do site é tratado como dado: só texto puro (nada de HTML), links só para endereços conhecidos.

export const NOTICES_KEY = 'nt_notices';
export const REMOTE_URL = 'https://mpjbiologo.github.io/NeuroTab/recados.json';
export const REMOTE_EVERY = 20 * 3600e3;
export const WEEK = 7 * 24 * 3600e3;
export const GRACE = 3 * 24 * 3600e3; // quem acabou de instalar não vê pedidos nos 3 primeiros dias
export const NOTICES_DEFAULT = { on: true, remote: true };
export const KINDS = ['news', 'ask', 'important'];
export const ACTIONS = ['share', 'feedback', 'rate'];
export const FEEDBACK_EMAIL = 'prof.marcosbiologo@gmail.com';
export const SITE = 'https://mpjbiologo.github.io/NeuroTab/';
export const ISSUES = 'https://github.com/mpjbiologo/NeuroTab/issues/new';

/** As três lojas (os mesmos endereços do README). */
export const STORES = {
  chrome: { label: 'Chrome Web Store', url: 'https://chromewebstore.google.com/detail/dbdilojkiedjgjehfjpodbljcnpmljkk/reviews' },
  edge: { label: 'Edge Add-ons', url: 'https://microsoftedge.microsoft.com/addons/detail/mhaainpmhalhhbefceigjmbcdhdeainl' },
  firefox: { label: 'Firefox Add-ons', url: 'https://addons.mozilla.org/firefox/addon/neurotab-secondbrain/reviews/' },
};

// Endereços que um recado pode abrir (inclusive os do site): o projeto, as lojas e o e-mail de feedback.
const LINK_OK = [
  /^https:\/\/mpjbiologo\.github\.io\/NeuroTab(\/|$)/,
  /^https:\/\/github\.com\/mpjbiologo\/NeuroTab(\/|$)/,
  /^https:\/\/chromewebstore\.google\.com\/detail\/dbdilojkiedjgjehfjpodbljcnpmljkk(\/|$)/,
  /^https:\/\/microsoftedge\.microsoft\.com\/addons\/detail\/mhaainpmhalhhbefceigjmbcdhdeainl(\/|$)/,
  /^https:\/\/addons\.mozilla\.org\/([a-z-]+\/)?firefox\/addon\/neurotab-secondbrain(\/|$)/,
];
export const linkOk = (u) => typeof u === 'string' && u.length <= 300 && LINK_OK.some((re) => re.test(u));

/** Recados que vão junto com a extensão. */
export const BUILTIN = [
  {
    id: 'rumo-1-0',
    kind: 'ask',
    start: '2026-12-11',
    maxVersion: '0.9.999', // sai sozinho quando a 1.0 chegar
    actions: ['share', 'feedback', 'rate'],
    sign: true,
    title: { pt: '🚀 Rumo à versão 1.0', en: '🚀 On the way to version 1.0', es: '🚀 Rumbo a la versión 1.0' },
    body: {
      pt: [
        'A NeuroTab está na reta final para a 1.0. Obrigado por instalar e usar no dia a dia: muitas das melhorias até aqui vieram de quem testou e contou o que achou.',
        'Agora, duas coisas ajudam muito:',
        '• Conte para alguém. Se a NeuroTab facilita o seu dia, mande para um amigo.',
        '• Diga o que achou. Um erro, uma ideia ou algo confuso. Leva um minuto.',
      ],
      en: [
        'NeuroTab is in the final stretch to 1.0. Thank you for installing it and using it every day: many of the improvements so far came from people who tried it and said what they thought.',
        'Right now, two things help a lot:',
        '• Tell someone. If NeuroTab makes your day easier, send it to a friend.',
        '• Say what you think. A bug, an idea or something confusing. It takes a minute.',
      ],
      es: [
        'NeuroTab está en la recta final hacia la 1.0. Gracias por instalarla y usarla a diario: muchas de las mejoras hasta ahora vinieron de quienes la probaron y contaron qué les pareció.',
        'Ahora, dos cosas ayudan mucho:',
        '• Cuéntaselo a alguien. Si NeuroTab te facilita el día, envíala a un amigo.',
        '• Di qué te pareció. Un error, una idea o algo confuso. Lleva un minuto.',
      ],
    },
  },
];

// ---------- versões e datas ----------
export function cmpVersion(a, b) {
  const x = String(a).split('.').map(Number);
  const y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0);
  return 0;
}
const VER = /^\d+(\.\d+){0,3}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
/** "2026-12-11" no fuso de quem usa: começa à 0h, termina às 23h59. */
const dayStart = (d) => new Date(`${d}T00:00:00`).getTime();
const dayEnd = (d) => new Date(`${d}T23:59:59`).getTime();

// ---------- limpeza ----------
const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').trim().slice(0, max) : '');
function texts(v, max, many) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  for (const lang of ['pt', 'en', 'es']) {
    const x = v[lang];
    if (many) {
      const arr = (Array.isArray(x) ? x : typeof x === 'string' ? [x] : []).map((p) => str(p, max)).filter(Boolean).slice(0, 8);
      if (arr.length) out[lang] = arr;
    } else if (str(x, max)) out[lang] = str(x, max);
  }
  return out;
}

/** Um recado válido, ou null. Serve para os de dentro e (sobretudo) para os do site. */
export function sanitizeNotice(n) {
  if (!n || typeof n !== 'object') return null;
  const id = str(n.id, 40);
  if (!/^[a-z0-9][a-z0-9-]{2,39}$/.test(id)) return null;
  const title = texts(n.title, 90, false);
  const body = texts(n.body, 400, true);
  if (!title.pt || !body.pt) return null;
  const links = (Array.isArray(n.links) ? n.links : []).slice(0, 3)
    .map((l) => ({ label: texts(l?.label, 40, false), url: str(l?.url, 300) }))
    .filter((l) => l.label.pt && linkOk(l.url));
  return {
    id,
    kind: KINDS.includes(n.kind) ? n.kind : 'news',
    title,
    body,
    links,
    actions: [...new Set((Array.isArray(n.actions) ? n.actions : []).filter((a) => ACTIONS.includes(a)))],
    sign: n.sign === true,
    start: DAY.test(n.start) ? n.start : '',
    until: DAY.test(n.until) ? n.until : '',
    minVersion: VER.test(n.minVersion) ? n.minVersion : '',
    maxVersion: VER.test(n.maxVersion) ? n.maxVersion : '',
    remote: n.remote === true,
  };
}

/** O arquivo do site: { version: 1, notices: [...] } (até 10 recados). */
export function parseRemote(json) {
  if (!json || typeof json !== 'object' || json.version !== 1 || !Array.isArray(json.notices)) return [];
  return json.notices.slice(0, 10).map((n) => sanitizeNotice({ ...n, remote: true })).filter(Boolean);
}

export const sanitizeNoticesPrefs = (v) => ({ on: v?.on !== false, remote: v?.remote !== false });

export function sanitizeState(v) {
  const s = v && typeof v === 'object' ? v : {};
  const map = (o, ok) => Object.fromEntries(Object.entries(o && typeof o === 'object' ? o : {}).filter(([k, x]) => /^[a-z0-9-]{3,40}$/.test(k) && ok(x)).slice(0, 200));
  const num = (x) => Number.isFinite(x) && x > 0;
  return {
    firstSeen: num(s.firstSeen) ? s.firstSeen : 0,
    read: map(s.read, num),
    snooze: map(s.snooze, num),
    hidden: map(s.hidden, (x) => x === true),
    remote: { at: num(s.remote?.at) ? s.remote.at : 0, list: (Array.isArray(s.remote?.list) ? s.remote.list : []).map(sanitizeNotice).filter(Boolean).slice(0, 10) },
  };
}

/** Recados de dentro + os do site (um id repetido fica com o de dentro). */
export function allNotices(state, prefs = NOTICES_DEFAULT) {
  const st = sanitizeState(state);
  const own = BUILTIN.map(sanitizeNotice).filter(Boolean);
  const ids = new Set(own.map((n) => n.id));
  const far = sanitizeNoticesPrefs(prefs).remote ? st.remote.list.filter((n) => !ids.has(n.id)) : [];
  return [...own, ...far];
}

/** Está valendo agora, nesta versão? */
export function active(n, { now = Date.now(), version = '0' } = {}) {
  if (n.start && now < dayStart(n.start)) return false;
  if (n.until && now > dayEnd(n.until)) return false;
  if (n.minVersion && cmpVersion(version, n.minVersion) < 0) return false;
  if (n.maxVersion && cmpVersion(version, n.maxVersion) > 0) return false;
  return true;
}

/**
 * Os recados que pedem atenção agora (o "!" aparece se houver algum).
 * ctx: { now, version, tourDone } — nos primeiros 3 dias e antes do tour, só os importantes.
 */
export function due(state, prefs = NOTICES_DEFAULT, { now = Date.now(), version = '0', tourDone = true } = {}) {
  const p = sanitizeNoticesPrefs(prefs);
  if (!p.on) return [];
  const st = sanitizeState(state);
  const fresh = !st.firstSeen || now - st.firstSeen < GRACE || !tourDone;
  return allNotices(st, p).filter((n) => {
    if (!active(n, { now, version }) || st.hidden[n.id]) return false;
    if (fresh && n.kind !== 'important') return false;
    if (n.kind === 'news' || n.kind === 'important') return !st.read[n.id];
    return !(st.snooze[n.id] > now); // 'ask': volta quando a semana passa
  });
}

/**
 * Registra o que a pessoa fez: 'later' (lembrar na próxima semana; fechar vale isso), 'never' (não mostrar de novo),
 * 'read' (leu uma novidade), 'reset' (ver de novo). Devolve o estado novo.
 */
export function act(state, id, what, now = Date.now()) {
  const st = sanitizeState(state);
  if (what === 'reset') { delete st.read[id]; delete st.snooze[id]; delete st.hidden[id]; return st; }
  st.read[id] = now;
  if (what === 'later') st.snooze[id] = now + WEEK;
  if (what === 'never') st.hidden[id] = true;
  return st;
}

/** Marca a primeira vez que a NeuroTab foi vista (começa a contar os 3 dias). */
export function touch(state, now = Date.now()) {
  const st = sanitizeState(state);
  if (!st.firstSeen) st.firstSeen = now;
  return st;
}

// ---------- texto ----------
export const langOf = (lang = 'pt') => (/^en/i.test(lang) ? 'en' : /^es/i.test(lang) ? 'es' : 'pt');
export function textOf(n, lang = 'pt') {
  const l = langOf(lang);
  return {
    title: n.title[l] || n.title.pt,
    body: n.body[l] || n.body.pt,
    links: n.links.map((x) => ({ label: x.label[l] || x.label.pt, url: x.url })),
  };
}

// ---------- lojas, feedback e compartilhar ----------
/** Qual loja destacar: Edge pelo "Edg/", Firefox pelo "Firefox/"; os outros baseados no Chrome usam a do Chrome. */
export function storeFor(ua = '') {
  if (/Firefox\//.test(ua)) return 'firefox';
  if (/Edg\//.test(ua)) return 'edge';
  return 'chrome';
}
export function browserName(ua = '') {
  if (/Firefox\/(\d+)/.test(ua)) return `Firefox ${RegExp.$1}`;
  if (/Edg\/(\d+)/.test(ua)) return `Edge ${RegExp.$1}`;
  if (/OPR\/(\d+)/.test(ua)) return `Opera ${RegExp.$1}`;
  if (/Chrome\/(\d+)/.test(ua)) return `Chrome ${RegExp.$1}`;
  return 'outro';
}

/** Formulário de feedback no GitHub, já com versão e navegador (nenhum dado pessoal). */
export function feedbackUrl({ version, ua }) {
  const q = new URLSearchParams({ template: 'feedback.yml', labels: 'feedback', title: '[Feedback] ', versao: version, navegador: browserName(ua) });
  return `${ISSUES}?${q}`;
}
export function feedbackMail({ version, ua }) {
  const q = new URLSearchParams({ subject: `Feedback NeuroTab ${version}`, body: `\n\n—\nNeuroTab ${version} · ${browserName(ua)}` });
  return `mailto:${FEEDBACK_EMAIL}?${q.toString().replace(/\+/g, '%20')}`;
}
export const SHARE_TEXT = {
  pt: 'Uso a NeuroTab: uma nova aba com atalhos, notas e um "segundo cérebro" com IA. Gratuita e sem anúncios:',
  en: 'I use NeuroTab: a new tab with shortcuts, notes and an AI "second brain". Free and ad-free:',
  es: 'Uso NeuroTab: una nueva pestaña con accesos directos, notas y un "segundo cerebro" con IA. Gratis y sin anuncios:',
};

// ---------- busca do site ----------
/** Busca os recados do site se já passou o intervalo. fetchFn é injetável (testes). Devolve o estado novo. */
export async function refreshRemote(state, prefs, { now = Date.now(), fetchFn = fetch, force = false } = {}) {
  const st = sanitizeState(state);
  if (!sanitizeNoticesPrefs(prefs).remote) return st;
  if (!force && now - st.remote.at < REMOTE_EVERY) return st;
  st.remote.at = now; // mesmo se falhar: tenta de novo só depois do intervalo
  try {
    const r = await fetchFn(REMOTE_URL, { credentials: 'omit', cache: 'no-cache', referrerPolicy: 'no-referrer' });
    if (!r.ok) return st;
    const txt = await r.text();
    if (txt.length > 64 * 1024) return st;
    st.remote.list = parseRemote(JSON.parse(txt));
  } catch { /* sem internet ou arquivo inválido: fica com a lista que já tinha */ }
  return st;
}

export async function loadNotices() {
  return sanitizeState((await chrome.storage.local.get(NOTICES_KEY))[NOTICES_KEY]);
}
export async function saveNotices(st) {
  await chrome.storage.local.set({ [NOTICES_KEY]: sanitizeState(st) });
}
