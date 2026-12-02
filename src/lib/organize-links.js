// NeuroTab — organizar os atalhos em grupos por categoria (0.9.4.1).
// Dois jeitos, os dois com prévia antes de mudar qualquer coisa:
//  • pela IA da pessoa (opcional): recebe só o título e o domínio de cada atalho (nunca o endereço completo)
//    e os nomes dos grupos que já existem; devolve grupos com nome, ícone e atalhos;
//  • sem IA: pelos sites conhecidos (lista própria de domínios → categoria).
// O plano é puro (testável): quem chama mostra a prévia e aplica com applyPlan.
import { ALL_ICONS, suggestIconLocal } from './group-icons.js';

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim();
export const domainOf = (url) => { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; } };
const plain = (e) => String(e || '').replace(/️/g, '');
const allowedIcon = (e) => ALL_ICONS.find((x) => plain(x) === plain(e)) || null;

/** Categorias dos sites conhecidos (sem IA). Nome, ícone e domínios (termina com). */
export const LOCAL_CATEGORIES = [
  { name: 'E-mail e comunicação', icon: '💬', domains: ['mail.google.com', 'outlook.live.com', 'outlook.office.com', 'web.whatsapp.com', 'whatsapp.com', 'telegram.org', 'web.telegram.org', 'discord.com', 'slack.com', 'teams.microsoft.com', 'meet.google.com', 'zoom.us', 'proton.me', 'mail.yahoo.com'] },
  { name: 'Redes sociais', icon: '👥', domains: ['instagram.com', 'facebook.com', 'x.com', 'twitter.com', 'linkedin.com', 'tiktok.com', 'threads.net', 'reddit.com', 'pinterest.com', 'bsky.app'] },
  { name: 'Vídeos e música', icon: '🎬', domains: ['youtube.com', 'netflix.com', 'primevideo.com', 'disneyplus.com', 'max.com', 'globoplay.globo.com', 'twitch.tv', 'spotify.com', 'open.spotify.com', 'music.youtube.com', 'deezer.com', 'crunchyroll.com', 'vimeo.com'] },
  { name: 'Trabalho e documentos', icon: '💼', domains: ['drive.google.com', 'docs.google.com', 'sheets.google.com', 'calendar.google.com', 'notion.so', 'trello.com', 'asana.com', 'office.com', 'onedrive.live.com', 'dropbox.com', 'canva.com', 'figma.com', 'miro.com', 'clickup.com', 'monday.com'] },
  { name: 'Inteligência artificial', icon: '🤖', domains: ['chatgpt.com', 'chat.openai.com', 'claude.ai', 'gemini.google.com', 'perplexity.ai', 'copilot.microsoft.com', 'huggingface.co', 'poe.com', 'deepseek.com', 'notebooklm.google.com'] },
  { name: 'Programação', icon: '💻', domains: ['github.com', 'gitlab.com', 'stackoverflow.com', 'developer.mozilla.org', 'npmjs.com', 'vercel.com', 'netlify.com', 'codepen.io', 'replit.com', 'bitbucket.org'] },
  { name: 'Compras', icon: '🛒', domains: ['amazon.com', 'amazon.com.br', 'mercadolivre.com.br', 'shopee.com.br', 'aliexpress.com', 'magazineluiza.com.br', 'americanas.com.br', 'shein.com', 'casasbahia.com.br', 'kabum.com.br', 'olx.com.br', 'ebay.com'] },
  { name: 'Finanças', icon: '💰', domains: ['nubank.com.br', 'itau.com.br', 'bb.com.br', 'bradesco.com.br', 'caixa.gov.br', 'santander.com.br', 'inter.co', 'bancointer.com.br', 'c6bank.com.br', 'paypal.com', 'mercadopago.com.br', 'picpay.com', 'xpi.com.br', 'statusinvest.com.br', 'investidor10.com.br', 'b3.com.br'] },
  { name: 'Notícias', icon: '📰', domains: ['g1.globo.com', 'globo.com', 'uol.com.br', 'folha.uol.com.br', 'estadao.com.br', 'cnnbrasil.com.br', 'bbc.com', 'news.google.com', 'nytimes.com', 'theguardian.com', 'terra.com.br', 'metropoles.com'] },
  { name: 'Estudos', icon: '🎓', domains: ['scholar.google.com', 'wikipedia.org', 'coursera.org', 'udemy.com', 'khanacademy.org', 'duolingo.com', 'alura.com.br', 'edx.org', 'scielo.br', 'pubmed.ncbi.nlm.nih.gov', 'ncbi.nlm.nih.gov', 'lattes.cnpq.br', 'researchgate.net', 'classroom.google.com'] },
  { name: 'Viagem e mapas', icon: '✈️', domains: ['maps.google.com', 'google.com/maps', 'booking.com', 'airbnb.com', 'airbnb.com.br', 'decolar.com', 'latamairlines.com', 'voegol.com.br', 'voeazul.com.br', 'waze.com', 'tripadvisor.com', 'uber.com', '99app.com'] },
  { name: 'Saúde', icon: '🩺', domains: ['gov.br/saude', 'conectesus', 'unimed.coop.br', 'drogasil.com.br', 'drogaraia.com.br', 'myfitnesspal.com', 'strava.com'] },
  { name: 'Governo e serviços', icon: '📋', domains: ['gov.br', 'receita.fazenda.gov.br', 'detran', 'inss.gov.br'] },
];

/** Categoria conhecida para um endereço (null se não souber). */
export function localCategory(url) {
  let host = '';
  let path = '';
  try { const u = new URL(url); host = u.hostname.replace(/^www\./, ''); path = u.pathname; } catch { return null; }
  const full = host + path;
  for (const c of LOCAL_CATEGORIES) {
    for (const d of c.domains) {
      if (d.includes('/') ? full.startsWith(d) : (host === d || host.endsWith(`.${d}`) || (!d.includes('.') && host.includes(d)))) return c;
    }
  }
  return null;
}

/**
 * Plano: { groups: [{ key, name, icon, existingId|null, linkIds: [] }], unknown: [linkIds] }.
 * Grupos com o mesmo nome (sem acento/maiúscula) de um grupo existente reaproveitam esse grupo.
 */
function finishPlan(buckets, groups, links) {
  const byName = new Map(groups.map((g) => [norm(g.name), g]));
  const out = [];
  const seen = new Set();
  for (const b of buckets) {
    const ids = b.linkIds.filter((id) => !seen.has(id) && links.some((l) => l.id === id));
    ids.forEach((id) => seen.add(id));
    if (!ids.length) continue;
    const ex = byName.get(norm(b.name));
    const key = ex ? ex.id : `new:${norm(b.name)}`;
    const same = out.find((x) => x.key === key);
    if (same) { same.linkIds.push(...ids); continue; }
    out.push({ key, name: ex ? ex.name : b.name.trim().slice(0, 40), icon: ex ? ex.icon : (allowedIcon(b.icon) || suggestIconLocal(b.name) || '📁'), existingId: ex ? ex.id : null, linkIds: ids });
  }
  return { groups: out, unknown: links.filter((l) => !seen.has(l.id)).map((l) => l.id) };
}

/** Plano sem IA, pelos sites conhecidos. */
export function localPlan(links, groups) {
  const buckets = new Map();
  for (const l of links) {
    const c = localCategory(l.url);
    if (!c) continue;
    if (!buckets.has(c.name)) buckets.set(c.name, { name: c.name, icon: c.icon, linkIds: [] });
    buckets.get(c.name).linkIds.push(l.id);
  }
  return finishPlan([...buckets.values()], groups, links);
}

/** Pedido para a IA (um lote). Só título e domínio de cada atalho; nada de endereço completo. */
export function orgPrompt(links, groups, { known = [] } = {}) {
  const names = [...new Set([...groups.map((g) => g.name), ...known])];
  return {
    system: 'Você organiza atalhos (sites favoritos) de uma página inicial em grupos por categoria. Use poucos grupos claros (de 4 a 12, conforme a quantidade), com nomes curtos em português. Prefira os nomes de grupos que já existem quando servirem. Escolha um ícone para cada grupo, só da lista permitida. Todo atalho deve ir para exatamente um grupo. Responda só com JSON no formato {"grupos":[{"nome":"…","icone":"…","atalhos":["id", …]}]}.',
    user: `Ícones permitidos: ${ALL_ICONS.join(' ')}\n\nGrupos que já existem: ${names.length ? names.map((n) => `"${n}"`).join(', ') : '(nenhum)'}\n\nAtalhos (id · título · site):\n${links.map((l) => `${l.id} · ${String(l.title || '').slice(0, 60)} · ${domainOf(l.url)}`).join('\n')}`,
  };
}

/** Lê a resposta da IA (vários lotes juntos) e monta o plano, só com atalhos e ícones válidos. */
export function readOrg(answers, links, groups) {
  const buckets = [];
  for (const obj of [].concat(answers)) {
    const list = Array.isArray(obj?.grupos) ? obj.grupos : Array.isArray(obj?.groups) ? obj.groups : [];
    for (const g of list) {
      const name = String(g?.nome ?? g?.name ?? '').trim();
      const ids = (Array.isArray(g?.atalhos) ? g.atalhos : Array.isArray(g?.links) ? g.links : []).map(String);
      if (name && ids.length) buckets.push({ name, icon: String(g?.icone ?? g?.icon ?? ''), linkIds: ids });
    }
  }
  return finishPlan(buckets, groups, links);
}

/** Divide os atalhos em lotes para a IA (cada lote cabe numa resposta). */
export const chunks = (arr, n = 120) => Array.from({ length: Math.ceil(arr.length / n) }, (_, i) => arr.slice(i * n, i * n + n));

/**
 * Aplica o plano (só os grupos marcados) num cópia dos dados. Devolve { data, moved, created, removed }.
 * newId: gerador de id para grupos novos. removeEmpty: apaga grupos que ficarem vazios (nunca o último).
 */
export function applyPlan(data, plan, { keys = null, newId, removeEmpty = false } = {}) {
  const d = structuredClone(data);
  let moved = 0;
  let created = 0;
  for (const g of plan.groups) {
    if (keys && !keys.includes(g.key)) continue;
    let gid = g.existingId;
    if (!gid || !d.groups.some((x) => x.id === gid)) {
      gid = newId();
      d.groups.push({ id: gid, name: g.name, icon: g.icon });
      created++;
    }
    for (const id of g.linkIds) {
      const l = d.links.find((x) => x.id === id);
      if (l && l.groupId !== gid) { l.groupId = gid; moved++; }
    }
  }
  let removed = 0;
  if (removeEmpty) {
    const used = new Set(d.links.map((l) => l.groupId));
    const keep = d.groups.filter((g) => used.has(g.id));
    removed = d.groups.length - keep.length;
    if (keep.length) d.groups = keep; else removed = 0;
  }
  return { data: d, moved, created, removed };
}
