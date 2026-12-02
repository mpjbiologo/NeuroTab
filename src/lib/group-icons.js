// NeuroTab — ícones dos grupos de atalhos (0.9.4.1): coleções por tema, estilos de desenho e sugestão
// do ícone que combina com o nome do grupo (por palavras-chave, sem IA, ou pela IA, se a pessoa quiser).
//
// O ícone continua guardado como emoji em `group.icon` (funciona em qualquer lugar: listas, menus,
// título da aba). O estilo (emoji colorido, traço, traço colorido ou monocromático) é só o desenho.
import { ICONS, EMOJI_ICON } from './icon-data.js';
import { icon } from './icons.js';

/** Coleções de ícones por tema, para escolher. */
export const ICON_THEMES = [
  { id: 'essenciais', name: 'Essenciais', icons: ['🏠', '⭐', '📁', '📌', '🔗', '❤️', '🔥', '✨', '🎯', '🚀', '💡', '🔖'] },
  { id: 'trabalho', name: 'Trabalho', icons: ['💼', '🏢', '📊', '📈', '📅', '📋', '🗂️', '📎', '🖨', '🤝', '📞', '✉️'] },
  { id: 'estudos', name: 'Estudos', icons: ['🎓', '📚', '📖', '📝', '🧠', '🧪', '🔬', '🧬', '🧮', '📐', '🏫', '🌍'] },
  { id: 'financas', name: 'Finanças e compras', icons: ['💰', '💲', '🪙', '🏦', '💳', '🧾', '📉', '🐷', '🛒', '🎁', '📦', '🏷️'] },
  { id: 'saude', name: 'Saúde e bem-estar', icons: ['🥗', '🍎', '🏋️', '🧘', '💊', '🏥', '🩺', '🫀', '💧', '🚴', '🏃', '😴'] },
  { id: 'casa', name: 'Casa e família', icons: ['🏡', '👪', '👶', '🐶', '🐱', '🧺', '🛏️', '🍽️', '🍕', '🌱', '🔧', '🔑'] },
  { id: 'lazer', name: 'Lazer e mídia', icons: ['🎮', '🎬', '📺', '🎵', '🎧', '🎸', '📷', '🎨', '🎲', '🎟️', '🍺', '🏆'] },
  { id: 'tecnologia', name: 'Tecnologia', icons: ['💻', '🖥', '📱', '🤖', '⚙️', '🛠️', '🔌', '🐛', '⌨️', '☁️', '🔐', '🌐'] },
  { id: 'viagem', name: 'Viagem e lugares', icons: ['✈️', '🧳', '🗺', '📍', '🧭', '🚗', '🚌', '🚆', '🏨', '🏖️', '⛰️', '🌎'] },
  { id: 'comunicacao', name: 'Comunicação e notícias', icons: ['💬', '📧', '📰', '📣', '🗣', '👥', '📮', '🔔', '📡', '👕', '⛪', '👤'] },
  { id: 'natureza', name: 'Natureza', icons: ['🌿', '🍃', '🌸', '🌳', '🌊', '☀️', '🌙', '❄️', '🌧️', '🐾', '🌱', '⭐'] },
];

/** Todos os ícones das coleções, sem repetir. */
export const ALL_ICONS = [...new Set(ICON_THEMES.flatMap((t) => t.icons))];

/** Estilos de desenho dos ícones dos grupos. */
export const ICON_STYLES = {
  emoji: 'Emoji colorido',
  line: 'Traço (linhas finas)',
  accent: 'Traço na cor de destaque',
  mono: 'Emoji monocromático',
};

/** Palavras que ligam o nome de um grupo a um ícone (português, inglês e espanhol, sem acento). */
const KEYWORDS = {
  '🏠': 'inicio home casa principal start inicio', '⭐': 'favorito favoritos favorite destaque top', '📁': 'geral outros misc pasta arquivo',
  '📌': 'fixo fixados pinned importante', '🔗': 'links atalhos enlaces', '🔥': 'hot quente tendencia trending', '🚀': 'projeto projetos startup lancamento produtividade',
  '💡': 'ideia ideias ideas inspiracao', '🔖': 'ler depois read later marcadores bookmarks',
  '💼': 'trabalho work job empresa office escritorio emprego negocio negocios trabajo', '🏢': 'empresa corporativo corporate', '📊': 'dados data relatorio relatorios dashboard analytics metricas',
  '📈': 'vendas marketing crescimento investimento investimentos bolsa acoes', '📅': 'agenda calendario calendar reunioes reuniao', '📋': 'tarefas tasks gestao gerenciamento projeto',
  '🤝': 'clientes cliente parceiros crm', '📞': 'contato contatos telefone ligacoes', '✉️': 'email emails correio mail',
  '🎓': 'faculdade universidade curso cursos estudo estudos escola study university mestrado doutorado pos', '📚': 'livros biblioteca leitura books library', '📖': 'leitura ebook kindle',
  '📝': 'notas anotacoes notes', '🧠': 'cerebro conhecimento aprendizado', '🧪': 'ciencia laboratorio quimica pesquisa', '🔬': 'pesquisa microbiologia biologia science',
  '🧬': 'genetica biologia dna metagenomica bioinformatica', '🧮': 'matematica calculo contas', '🌍': 'idiomas linguas geografia mundo ingles espanhol',
  '💰': 'financas dinheiro finance money banco bancos financas', '💲': 'preco precos cotacao dolar', '🪙': 'cripto bitcoin moedas', '🏦': 'banco bancos bank',
  '💳': 'cartao cartoes pagamentos pix', '🧾': 'contas boletos impostos notas fiscais', '🐷': 'poupanca economia', '🛒': 'compras shopping mercado loja lojas ecommerce',
  '🎁': 'presentes promocoes cupons', '📦': 'entregas rastreio encomendas pedidos',
  '🥗': 'nutricao dieta alimentacao comida saudavel nutrition receitas', '🍎': 'saude fruta alimentacao', '🏋️': 'academia treino gym fitness musculacao', '🧘': 'yoga meditacao bem-estar pilates',
  '💊': 'remedios farmacia medicamentos', '🏥': 'hospital clinica consultorio saude medico medicos', '🩺': 'medicina medico consultas pacientes saude', '🚴': 'bike ciclismo bicicleta', '🏃': 'corrida esporte esportes running',
  '🏡': 'casa lar home familia', '👪': 'familia family filhos', '👶': 'bebe filhos criancas', '🐶': 'pet pets cachorro cao veterinario', '🐱': 'gato gatos',
  '🍽️': 'restaurantes delivery ifood comida', '🍕': 'pizza lanche delivery', '🌱': 'jardim plantas sustentabilidade', '🔧': 'manutencao reparos ferramentas',
  '🎮': 'jogos games game gaming lazer', '🎬': 'filmes series cinema netflix streaming', '📺': 'tv televisao youtube videos', '🎵': 'musica music spotify', '🎧': 'podcast podcasts audio',
  '🎸': 'violao guitarra instrumento', '📷': 'fotos fotografia instagram', '🎨': 'design arte criativo criacao canva', '🎲': 'jogos tabuleiro rpg', '🍺': 'bar cerveja bebidas',
  '🏆': 'esportes futebol campeonato', '💻': 'programacao dev codigo code tecnologia github desenvolvimento ti', '🤖': 'ia ai inteligencia artificial chatgpt claude bots',
  '⚙️': 'configuracoes ferramentas tools sistema admin', '🛠️': 'ferramentas tools utilitarios', '📱': 'celular apps mobile android', '☁️': 'nuvem cloud drive servidor', '🔐': 'senhas seguranca privacidade',
  '🌐': 'sites web internet redes', '✈️': 'viagem viagens travel voos passagens', '🧳': 'viagem bagagem turismo', '🗺': 'mapas mapa', '🚗': 'carro transporte uber',
  '🏨': 'hoteis hospedagem airbnb', '🏖️': 'ferias praia', '💬': 'chat mensagens whatsapp telegram conversa social', '📰': 'noticias news jornal', '📣': 'marketing anuncios redes sociais divulgacao',
  '👥': 'equipe time comunidade grupos social', '🔔': 'avisos alertas notificacoes', '⛪': 'igreja religiao fe', '👤': 'pessoal perfil conta contas eu', '🌿': 'natureza ervas', '☀️': 'clima tempo',
};
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Ícone sugerido para o nome de um grupo pelas palavras-chave (null se nada combina). Puro. */
export function suggestIconLocal(name) {
  const words = norm(name).split(/[^a-z0-9]+/).filter((w) => w.length > 1);
  if (!words.length) return null;
  let best = null;
  let score = 0;
  for (const [emoji, kw] of Object.entries(KEYWORDS)) {
    const keys = kw.split(' ');
    let sc = 0;
    for (const w of words) for (const k of keys) {
      if (k === w) sc += 3;
      else if (w.length > 3 && k.length > 3 && (k.startsWith(w) || w.startsWith(k))) sc += 2;
    }
    if (sc > score) { score = sc; best = emoji; }
  }
  return best;
}

/** Ícones que combinam com uma busca (nome de tema ou palavra), para o seletor. */
export function searchIcons(q) {
  const n = norm(q).trim();
  if (!n) return ALL_ICONS;
  const out = new Set();
  for (const t of ICON_THEMES) if (norm(t.name).includes(n)) t.icons.forEach((i) => out.add(i));
  for (const [emoji, kw] of Object.entries(KEYWORDS)) if (kw.split(' ').some((k) => k.startsWith(n))) out.add(emoji);
  for (const e of ALL_ICONS) if (EMOJI_ICON[e] && EMOJI_ICON[e].includes(n)) out.add(e);
  return [...out];
}

/** Nome do desenho de traço para o emoji (null se não houver: aí mostra o emoji mesmo). */
export const lineIconName = (emoji) => {
  const e = String(emoji || '').trim();
  const name = EMOJI_ICON[e] || EMOJI_ICON[e.replace(/️/g, '')] || EMOJI_ICON[`${e}️`];
  return name && ICONS[name] ? name : null;
};

/**
 * Pedido para a IA escolher, para cada grupo, um ícone da lista. Devolve { system, user }.
 * groups: [{ id, name, links: ['título do atalho', …] }] — só nomes, nunca endereços completos.
 */
export function aiIconPrompt(groups) {
  return {
    system: 'Você escolhe ícones para grupos de atalhos de uma página inicial. Para cada grupo, escolha o emoji da lista permitida que melhor representa o assunto, olhando o nome do grupo e os títulos dos atalhos. Responda só com JSON no formato {"grupos":[{"id":"…","icone":"…"}]}, usando apenas emojis da lista permitida.',
    user: `Lista permitida: ${ALL_ICONS.join(' ')}\n\nGrupos:\n${groups.map((g) => `- id ${g.id}: "${g.name}"${g.links?.length ? ` (atalhos: ${g.links.slice(0, 8).join(', ')})` : ''}`).join('\n')}`,
  };
}

/** Lê a resposta da IA e fica só com ícones permitidos de grupos que existem: { id: emoji }. */
export function readAiIcons(obj, groupIds) {
  const list = Array.isArray(obj?.grupos) ? obj.grupos : Array.isArray(obj?.groups) ? obj.groups : [];
  const ok = new Set(groupIds);
  const allowed = new Set(ALL_ICONS.map((e) => e.replace(/️/g, '')));
  const out = {};
  for (const g of list) {
    const id = String(g?.id ?? '');
    const ic = String(g?.icone ?? g?.icon ?? '').trim();
    if (ok.has(id) && allowed.has(ic.replace(/️/g, ''))) out[id] = ALL_ICONS.find((e) => e.replace(/️/g, '') === ic.replace(/️/g, ''));
  }
  return out;
}

/** Desenho do ícone do grupo no estilo escolhido (span.gicon). Sem desenho de traço, usa o emoji. */
export function groupIconEl(emoji, style = 'emoji', { label = '' } = {}) {
  const e = String(emoji || '📁');
  const span = document.createElement('span');
  const name = (style === 'line' || style === 'accent') ? lineIconName(e) : null;
  span.className = `gicon gi-${name ? style : style === 'mono' ? 'mono' : 'emoji'}`;
  span.dataset.emoji = e;
  if (label) { span.setAttribute('role', 'img'); span.setAttribute('aria-label', label); } else span.setAttribute('aria-hidden', 'true');
  if (name) span.append(icon(name));
  else span.textContent = e;
  return span;
}
