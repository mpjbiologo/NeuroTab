// NeuroTab — fluxo de dados (#28, 0.9.7.6): para cada recurso, o que sai do computador, para onde e quando.
// Tudo aqui é puro (testável): quem monta o contexto é a página Privacidade → Fluxo de dados.
// Regra: toda permissão de lib/permissions.js precisa aparecer em algum fluxo (o teste confere).
import { whereOf } from './ai/catalog.js';

export const WHERE = {
  cloud: { icon: '🌍', label: 'Internet' },
  lan: { icon: '🏠', label: 'Rede de casa' },
  local: { icon: '💻', label: 'Só este computador' },
};

const AI_NAMES = { gemini: 'Google Gemini', openai: 'OpenAI', anthropic: 'Anthropic', openrouter: 'OpenRouter', meta: 'Meta (Muse)', ollama: 'Ollama', lmstudio: 'LM Studio', custom: '' };
const serverName = (s) => s.name || AI_NAMES[s.type] || s.type;
const aiWhere = (ctx, kind) => (ctx.aiServers || []).filter((s) => s.on !== false && (kind === 'cloud' ? whereOf(s.type, s.base) === 'cloud' : whereOf(s.type, s.base) !== 'cloud'));
const any = (ctx, ...ids) => ids.some((id) => ctx.granted?.has(id));
const list = (xs) => [...new Set(xs.filter(Boolean))].join(', ');

/**
 * Campos podem ser valores ou funções do contexto:
 * ctx = { granted: Set<id de permissão>, settings, aiServers, accounts, sync: { enabled, mode }, lan: { on, ble }, sites }
 */
export const FLOWS = [
  {
    id: 'ai-cloud', icon: '🤖', label: 'IA na internet', where: 'cloud', perms: ['ai'], page: 'ia',
    dest: (c) => list(aiWhere(c, 'cloud').map(serverName)) || 'Os serviços que você cadastrar (Gemini, OpenAI, Anthropic, OpenRouter, Meta)',
    sends: (c) => 'Só o que cada recurso precisa: a pergunta, o trecho ou os itens que você escolheu. De atalhos e favoritos, só o título e o domínio, nunca o endereço completo.'
      + ({ meta: ' Ao organizar e nos comandos de voz, vão junto as suas tags e algumas correções suas como exemplo (só título, tags e tipo; nas de voz, a frase e a ação).', snippet: ' Ao organizar e nos comandos de voz, vão junto as suas tags e algumas correções suas como exemplo, com um trecho curto de cada nota.', none: ' As suas correções não vão como exemplo.' }[c.settings?.learn?.cloud || 'meta'] || ''),
    when: 'Só quando você usa um recurso de IA (perguntar, resumir, organizar, analisar, estudar).',
    on: (c) => aiWhere(c, 'cloud').length > 0,
  },
  {
    id: 'ai-local', icon: '🖥️', label: 'IA no computador ou na rede de casa', perms: ['local'], page: 'ia',
    where: (c) => (aiWhere(c, 'local').some((s) => whereOf(s.type, s.base) === 'lan') ? 'lan' : 'local'),
    dest: (c) => list(aiWhere(c, 'local').map(serverName)) || 'Ollama, LM Studio ou outro servidor seu',
    sends: 'O mesmo que a IA na internet, mas não sai da sua casa.',
    when: 'Só quando você usa um recurso de IA.',
    on: (c) => aiWhere(c, 'local').length > 0,
  },
  {
    id: 'voice', icon: '🎙️', label: 'Ditado e comandos de voz', perms: [], page: 'voz',
    where: (c) => (c.settings?.voiceLocalOnly ? 'local' : 'cloud'),
    dest: (c) => (c.settings?.voiceLocalOnly ? 'Nenhum: a voz é reconhecida neste computador' : 'O reconhecimento de voz do navegador (no Chrome e no Edge, pode passar pelos servidores do fabricante)'),
    sends: 'O áudio enquanto você dita ou fala um comando. Nada é gravado.',
    when: 'Só enquanto o microfone está aberto.',
    on: () => true,
  },
  {
    id: 'wake', icon: '👂', label: 'Palavra de ativação', perms: [], page: 'voz-ativacao',
    where: (c) => (c.settings?.voiceLocalOnly ? 'local' : 'cloud'),
    dest: 'O reconhecimento de voz escolhido',
    sends: 'Áudio contínuo, para perceber quando você chama.',
    when: 'Enquanto a nova aba está aberta e em foco; desliga sozinha depois de um tempo sem uso.',
    on: (c) => !!c.settings?.wakeWord,
  },
  {
    id: 'phone', icon: '📱', label: 'Celular (Ponte e app Android)', where: 'lan', perms: [], page: 'celular',
    dest: 'Só a rede de casa, até o seu celular',
    sends: 'O que você manda para o celular, a área de transferência compartilhada e os lembretes. Do celular para cá: o que você compartilha e as notificações dos apps que você escolheu.',
    when: 'Enquanto a ligação com o celular estiver ligada.',
    on: (c) => !!c.lan?.on,
  },
  {
    id: 'google', icon: '👤', label: 'Conta Google', where: 'cloud', perms: [], page: 'contas',
    dest: 'Google (login e Agenda)',
    sends: 'O login é feito na página do Google. A NeuroTab lê as agendas que você escolher e só cria ou muda eventos quando você faz isso no widget.',
    when: 'Ao entrar e ao atualizar a Agenda.',
    on: (c) => (c.accounts || 0) > 0,
  },
  {
    id: 'sync', icon: '☁️', label: 'Sincronização', where: 'cloud', perms: [], page: 'sync',
    dest: 'O seu Google Drive, numa pasta oculta só da NeuroTab',
    sends: (c) => (c.sync?.mode === 'key'
      ? 'As categorias escolhidas, cifradas aqui com a sua senha antes de sair: nem o Google consegue ler.'
      : 'As categorias escolhidas (notas, atalhos, configurações, agenda, hábitos), sem senha de sincronização.'),
    when: 'Quando algo muda e de tempos em tempos.',
    on: (c) => !!c.sync?.enabled,
  },
  {
    id: 'weather', icon: '🌦️', label: 'Clima e fusos horários', where: 'cloud', perms: ['weather'], page: 'relogio',
    dest: 'Open-Meteo', sends: 'Só as coordenadas das cidades que você escolheu.',
    when: 'Para atualizar a previsão.', on: () => true,
  },
  {
    id: 'airquality', icon: '🌫️', label: 'Qualidade do ar', where: 'cloud', perms: ['airquality'], page: 'relogio',
    dest: 'Open-Meteo (qualidade do ar)', sends: 'Só as coordenadas da sua cidade principal.',
    when: 'Junto com o clima.', on: (c) => any(c, 'airquality'),
  },
  {
    id: 'civilalerts', icon: '🚨', label: 'Alertas da Defesa Civil e do INMET', where: 'cloud', perms: ['civilalerts'], page: 'relogio',
    dest: 'Defesa Civil e INMET', sends: 'Nada sobre você: a lista do Brasil inteiro é baixada e filtrada aqui.',
    when: 'De tempos em tempos, com o widget Clima.', on: (c) => any(c, 'civilalerts'),
  },
  {
    id: 'quotes', icon: '💱', label: 'Cotações e moedas', where: 'cloud', perms: ['quotes', 'hgbrasil'], page: 'fontes-dados',
    dest: (c) => list([...(any(c, 'quotes') ? ['AwesomeAPI', 'brapi.dev', 'Banco Central'] : []), any(c, 'hgbrasil') && 'HG Brasil']) || 'AwesomeAPI, brapi.dev, Banco Central e HG Brasil',
    sends: 'Só os códigos dos ativos. Na HG Brasil, também a sua chave e as coordenadas da cidade (o IP só quando você pede a cidade por ele).',
    when: 'Para atualizar os widgets e os alertas de preço.', on: (c) => any(c, 'quotes', 'hgbrasil'),
  },
  {
    id: 'maps', icon: '🚗', label: 'Trânsito e rotas', where: 'cloud', perms: ['traffic', 'routing'], page: '',
    dest: 'OpenStreetMap (Nominatim, OSRM e Valhalla)', sends: 'Os endereços e os pontos da rota que você digitou.',
    when: 'Quando o widget Trânsito calcula uma rota.', on: (c) => any(c, 'traffic', 'routing'),
  },
  {
    id: 'slides', icon: '🖼️', label: 'Fotos do dia', where: 'cloud', perms: ['slides'], page: 'slides',
    dest: 'Bing e NASA', sends: 'Só o pedido da foto do dia.', when: 'Uma vez por dia, com os slides ligados.', on: (c) => any(c, 'slides'),
  },
  {
    id: 'siteIcons', icon: '🔣', label: 'Ícones dos atalhos', where: 'cloud', perms: ['siteIcons'], page: 'estilo-atalhos',
    dest: 'Google (gstatic) e DuckDuckGo', sends: 'O domínio dos seus atalhos, para buscar o ícone.',
    when: 'Quando um atalho novo precisa de ícone.', on: (c) => any(c, 'siteIcons'),
  },
  {
    id: 'media', icon: '🎞️', label: 'Salvar e baixar mídia', where: 'cloud', perms: ['mediaLinks', 'mediaDownload'], page: 'salvar-midia',
    dest: 'O site do link (Instagram, TikTok, YouTube, X)', sends: 'O endereço que você mandou salvar ou baixar.',
    when: 'Só quando você salva ou baixa.', on: (c) => any(c, 'mediaLinks', 'mediaDownload'),
  },
  {
    id: 'network', icon: '📶', label: 'Widget Rede', where: 'cloud', perms: ['network'], page: '',
    dest: 'Cloudflare e servidores de DNS públicos', sends: 'Testes de velocidade e consultas de DNS de exemplo.',
    when: 'Quando o widget mede.', on: (c) => any(c, 'network'),
  },
  {
    id: 'gmail', icon: '✉️', label: 'E-mail (Gmail)', where: 'local', perms: ['gmail'], page: '',
    dest: 'Nenhum: lê o Gmail com a sessão já aberta neste navegador', sends: 'Nada sai. Só a lista de não lidos é mostrada aqui.',
    when: 'Enquanto o widget E-mail está na tela.', on: (c) => any(c, 'gmail'),
  },
  {
    id: 'sites', icon: '🌐', label: 'Sites liberados um a um', where: 'cloud', perms: ['sites'], page: 'permissoes',
    dest: (c) => (c.sites ? `${c.sites} site(s): feeds, imagens e IA com endereço próprio` : 'Feeds, imagens e IA com endereço próprio'),
    sends: 'O pedido do conteúdo daquele endereço.', when: 'Quando o recurso que usa o site atualiza.', on: (c) => (c.sites || 0) > 0,
  },
  {
    id: 'search', icon: '🔎', label: 'Pesquisa na internet', where: 'cloud', perms: [], page: 'pesquisa',
    dest: 'O buscador padrão do seu navegador', sends: 'Só o texto que você pesquisa, entregue pelo próprio navegador.',
    when: 'Quando você pesquisa.', on: () => true,
  },
  {
    id: 'updates', icon: '🔄', label: 'Aviso de versão nova', where: 'cloud', perms: ['updates'], page: 'atualizacoes',
    dest: 'GitHub', sends: 'Só a consulta da última versão. Não é usado quando a extensão vem de uma loja.',
    when: 'De tempos em tempos.', on: () => true,
  },
  {
    id: 'notices', icon: '📣', label: 'Recados do desenvolvedor', where: 'cloud', perms: [], page: 'atualizacoes',
    dest: 'Site do projeto (mpjbiologo.github.io, no GitHub Pages)',
    sends: 'Nada seu: só busca um arquivo de texto público com os recados. O site vê o endereço da sua conexão, como em qualquer visita.',
    when: 'No máximo uma vez por dia, enquanto "Buscar recados no site do projeto" estiver ligado.',
    on: (c) => c.settings?.notices?.remote !== false,
  },
  {
    id: 'ponteTray', icon: '🕒', label: 'Ponte na bandeja: versão nova e avisos', where: 'cloud', perms: [], page: 'apps',
    dest: 'GitHub (pela própria Ponte)',
    sends: 'Só a consulta da última versão da Ponte e, quando você clica para atualizar, o download do programa conferido pela soma SHA-256. Os avisos da NeuroTab no ícone ficam neste computador.',
    when: 'Com a Ponte na bandeja: 2 minutos depois de abrir e a cada 12 horas. Desliga nas configurações da Ponte.',
    on: (c) => !!c.settings?.trayNotify?.on,
  },
  {
    id: 'animAudio', icon: '🎵', label: 'Fundo animado reagindo ao som', where: 'local', perms: ['tabAudio'], page: 'fundo-animado',
    dest: 'Nenhum: o som é medido neste computador',
    sends: 'Nada sai. Do microfone, da aba escolhida ou do som do computador (pela Ponte) só são medidos o volume, os graves, os médios e os agudos; nada é gravado.',
    when: 'Só com o fundo animado e uma fonte de som escolhida por você.', on: (c) => c.settings?.bgMode === 'anim' && c.settings?.anim?.audio?.source !== 'off',
  },
  {
    id: 'parcels', icon: '📦', label: 'Encomendas: atualização automática', where: 'cloud', perms: ['parcels17', 'parcelsShip24'], page: 'encomendas',
    dest: (c) => ({ '17track': '17TRACK', ship24: 'Ship24', both: '17TRACK e Ship24' }[c.settings?.parcels?.service] || '17TRACK e Ship24') + ' (com a sua chave)',
    sends: 'Só os códigos de rastreio das encomendas a caminho. Os apelidos e a lista ficam neste computador.',
    when: (c) => `Com a atualização automática ligada: no máximo a cada ${c.settings?.parcels?.every || 3} horas por encomenda, e quando você clica em atualizar. O botão "Abrir rastreio" abre o site do 17TRACK só quando você clica.`,
    on: (c) => !!c.settings?.parcels?.auto && any(c, 'parcels17', 'parcelsShip24'),
  },
  {
    id: 'device', icon: '🧰', label: 'Favoritos, Sistema e área de transferência nos sites', where: 'local', perms: ['bookmarks', 'systemInfo', 'clipboardSites'], page: 'permissoes',
    dest: 'Nenhum: tudo é lido e fica neste computador', sends: 'Nada sai (os favoritos só vão para a IA se você escolher distribuí-los com ela).',
    when: 'Só quando você usa o recurso.', on: (c) => any(c, 'bookmarks', 'systemInfo', 'clipboardSites'),
  },
];

/** O que nunca sai do computador (a não ser pela sincronização ou pelo backup, que você liga). */
export const LOCAL_ONLY = [
  { icon: '🧠', label: 'Meu cérebro: notas, tarefas, lembretes e fontes', note: 'só vai para a nuvem se você ligar a sincronização' },
  { icon: '💰', label: 'Finanças', note: 'nunca sincroniza nem entra no backup comum; com o cofre, fica cifrado' },
  { icon: '📋', label: 'Área de transferência', note: 'só vai ao celular se você ligar o compartilhamento' },
  { icon: '🎞️', label: 'Vídeo de fundo e fórmulas do fundo animado', note: 'o vídeo fica só neste computador e não entra no backup; as fórmulas vão no backup' },
  { icon: '🖼️', label: 'Recortes, biblioteca de imagens e leitura de texto em imagens' },
  { icon: '🎓', label: 'Modo Estudante: projetos, cards e resultados' },
  { icon: '🧠', label: 'O que a NeuroTab aprendeu com as suas correções', note: 'com IA na internet, só vai como exemplo o que você escolher' },
  { icon: '📦', label: 'Lista de encomendas, apelidos e histórico', note: 'só os códigos vão ao serviço de rastreio, se você ligar a atualização automática' },
  { icon: '🔑', label: 'Chaves de API e senhas dos cofres', note: 'só entram num backup exportado se você marcar essa opção' },
];

const val = (x, ctx) => (typeof x === 'function' ? x(ctx) : x);

/** Lista resolvida para o contexto: { id, icon, label, where, dest, sends, when, on, perms, page }. */
export function resolveFlows(ctx = {}) {
  return FLOWS.map((f) => ({
    id: f.id, icon: f.icon, label: f.label, perms: f.perms, page: f.page,
    where: val(f.where, ctx), dest: val(f.dest, ctx), sends: val(f.sends, ctx), when: val(f.when, ctx), on: !!val(f.on, ctx),
    granted: f.perms.filter((p) => ctx.granted?.has(p)),
  }));
}

/** Contagem para o topo da página. */
export function flowSummary(flows) {
  const on = flows.filter((f) => f.on);
  return {
    cloud: on.filter((f) => f.where === 'cloud').length,
    lan: on.filter((f) => f.where === 'lan').length,
    local: on.filter((f) => f.where === 'local').length,
    off: flows.length - on.length,
  };
}

/** Texto simples, para copiar ou guardar (um relatório do que sai, para onde e quando). `tr` traduz cada frase. */
export function flowReport(flows, now = new Date(), tr = (x) => x) {
  const lines = [`NeuroTab — ${tr('fluxo de dados')} (${now.toISOString().slice(0, 10)})`, ''];
  for (const f of flows) {
    lines.push(`${f.on ? '●' : '○'} ${tr(f.label)} — ${tr(f.on ? 'ligado' : 'desligado')} · ${tr(WHERE[f.where]?.label || f.where)}`);
    lines.push(`   ${tr('Para onde:')} ${tr(f.dest)}`, `   ${tr('O que sai:')} ${tr(f.sends)}`, `   ${tr('Quando:')} ${tr(f.when)}`);
  }
  return lines.join('\n');
}
