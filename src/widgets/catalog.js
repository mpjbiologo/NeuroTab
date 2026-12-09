// NeuroTab — catálogo da galeria "＋ Widget" (0.9.3.5, #87): categoria, palavras para a busca, uma prévia
// leve (em texto, sem montar o widget) e o que cada um precisa (permissão, conta, internet ou programa).
// Quem cria um widget novo acrescenta uma linha aqui; sem linha, ele aparece em "Outros".

export const CATEGORIES = [
  { id: 'dia', icon: '🗓', label: 'Meu dia' },
  { id: 'cerebro', icon: '🧠', label: 'Conhecimento' },
  { id: 'info', icon: '🌦', label: 'Informação' },
  { id: 'ferramentas', icon: '🧰', label: 'Ferramentas' },
  { id: 'bem', icon: '💚', label: 'Bem-estar e finanças' },
  { id: 'outros', icon: '🧩', label: 'Outros' },
];

// needs: o que pode ser pedido ao usar (nada é pedido só por adicionar)
export const CATALOG = {
  capture: { cat: 'dia', keys: 'anotar nota ideia tarefa lembrete voz rápida', preview: ['✏️ “me lembre amanhã às 9h de…”', '🎙 falar em vez de digitar'] },
  focus: { cat: 'dia', keys: 'foco prioridade principal hoje meta', preview: ['🎯 A principal coisa de hoje', '☐ marcar quando concluir'] },
  study: { cat: 'cerebro', keys: 'estudante estudar estudo flashcards anki revisão espaçada questionário simulado prova faculdade escola', preview: ['🃏 12 para revisar', '🔥 5 dias seguidos'] },
  pilot: { cat: 'dia', keys: 'neuropilot sugestões proativo atrasado prazo contas vencendo orçamento parado lembrar', preview: ['⚠️ Relatório · atrasado há 2 d', '🧾 Luz · vence em 3 d'] },
  reminders: { cat: 'dia', keys: 'lembretes tarefas atrasado hoje próximos prazos', preview: ['⚠️ Atrasados · 2', '📅 Hoje · 3', '🔜 Próximos dias'] },
  agenda: { cat: 'dia', keys: 'agenda calendário compromissos google outlook icloud ics eventos', preview: ['📅 Hoje 14:00 · Consulta', '📅 Amanhã 09:00 · Reunião'],
    needs: [{ icon: '👤', text: 'Opcional: sua conta Google, ou o link de uma agenda do Outlook ou iCloud' }] },
  email: { cat: 'dia', keys: 'email gmail não lidos mensagens caixa de entrada', preview: ['✉️ 3 não lidos', 'Fulano · Assunto…'],
    needs: [{ icon: '👤', text: 'Sua conta Google (Gmail), só leitura' }] },
  phone: { cat: 'dia', keys: 'celular android notificações whatsapp telegram ligações atender recusar responder mensagens connect', preview: ['📞 Mãe · Atender · Recusar', '💬 WhatsApp · Ana: oi! ↩️'],
    needs: [{ icon: '📲', text: 'O app NeuroTab Connect no Android e a NeuroTab Ponte, no mesmo Wi-Fi' }] },
  parcels: { cat: 'dia', keys: 'encomendas rastreio rastrear correios pacote entrega compras shopee aliexpress mercado livre 17track ship24', preview: ['🚚 Tênis · Em trânsito', '🛵 Fone · Saiu para entrega'],
    needs: [{ icon: '🔑', text: 'Opcional: a sua chave do 17TRACK ou do Ship24 para atualizar sozinho' }] },
  clipboard: { cat: 'dia', keys: 'área de transferência copiar colar histórico clipboard celular', preview: ['📋 o que você copiou', '⭐ fixados · 📤 celular'],
    needs: [{ icon: '🔐', text: 'Opcional: ler a área de transferência e acompanhar o que você copia em sites (o navegador pergunta)' }] },
  brain: { cat: 'cerebro', keys: 'cérebro notas trechos páginas ideias fontes busca lixeira', preview: ['🧠 notas, trechos e fontes', '🔎 busca e filtros'] },
  ask: { cat: 'cerebro', keys: 'perguntar ia chat conversa voz notas', preview: ['💬 “o que eu anotei sobre…?”', '🤖 responde com as suas notas'],
    needs: [{ icon: '🤖', text: 'Uma IA: no seu computador (Ollama) ou na internet (com a sua chave)' }] },
  'image-library': { cat: 'cerebro', keys: 'imagens biblioteca fotos salvas print captura', preview: ['🖼 🖼 🖼', 'imagens salvas da web'] },
  weather: { cat: 'info', keys: 'clima tempo previsão chuva temperatura cidade', preview: ['☀️ 28° · Itaúna', 'amanhã ⛅ 26°'], needs: [{ icon: '🌐', text: 'Internet (Open-Meteo), sem conta' }] },
  quotes: { cat: 'bem', keys: 'cotações ações fii ibovespa dólar moedas cripto selic ipca investimentos', preview: ['📈 IBOV 128.540 ▲0,8%', '💵 USD 5,02'], needs: [{ icon: '🌐', text: 'Internet (fontes públicas de cotações)' }] },
  news: { cat: 'info', keys: 'notícias rss blogs manchetes sites feed', preview: ['📰 Manchete do seu site', '📰 Outra manchete'], needs: [{ icon: '🔐', text: 'Acesso a cada site de notícias que você adicionar (o navegador pergunta)' }] },
  traffic: { cat: 'info', keys: 'trânsito mapa waze rota casa trabalho locais', preview: ['🚗 Casa → Trabalho · 18 min', '🗺 mapa ao vivo'], needs: [{ icon: '🔐', text: 'Acesso ao mapa e às rotas (o navegador pergunta)' }] },
  network: { cat: 'ferramentas', keys: 'rede internet velocidade teste latência jitter dns wifi', preview: ['⬇ 94 Mb/s · ⬆ 38 Mb/s', '📶 12 ms'], needs: [{ icon: '🌐', text: 'Internet para os testes; opcional: a NeuroTab Ponte' }] },
  system: { cat: 'ferramentas', keys: 'sistema processador cpu memória ram disco bateria temperatura gpu', preview: ['🖥 CPU 23% · 54°', '🧠 RAM 61%'], needs: [{ icon: '🔐', text: 'Ver processador e memória (o navegador pergunta); opcional: um programa de sensores' }] },
  clock: { cat: 'ferramentas', keys: 'relógio despertador alarme timer pomodoro cronômetro', preview: ['⏰ 07:00', '⏱ 25:00 pomodoro'] },
  calc: { cat: 'ferramentas', keys: 'calculadora contas porcentagem conversão moedas medidas imc saúde', preview: ['🧮 1.250 × 12% = 150', '📏 10 km = 6,2 mi'] },
  browsing: { cat: 'ferramentas', keys: 'mais visitados abas fechadas histórico reabrir', preview: ['⭐ sites mais visitados', '↩ abas fechadas'], needs: [{ icon: '🔐', text: 'Ver os sites mais visitados e as abas fechadas (o navegador pergunta)' }] },
  shortcuts: { cat: 'ferramentas', keys: 'atalhos links grupo blocos speed dial', preview: ['🟦 🟩 🟧 🟪', 'um grupo de atalhos'] },
  photos: { cat: 'bem', keys: 'fotos slide bing nasa astronomia papel de parede', preview: ['🏞 slide de fotos', 'foto do dia'], needs: [{ icon: '🌐', text: 'Internet para a foto do dia (Bing/NASA); as suas fotos ficam no computador' }] },
  habits: { cat: 'bem', keys: 'hábitos água leitura exercício metas sequência', preview: ['💧 6/8 copos', '🔥 12 dias seguidos'] },
  mood: { cat: 'bem', keys: 'humor energia diário como foi hoje sentimento', preview: ['🙂 Bem · energia 4/5', '“dia produtivo”'] },
  finance: { cat: 'bem', keys: 'finanças dinheiro gastos contas a pagar saldo orçamento', preview: ['💸 Saídas R$ 2.340', '📅 Luz vence em 3 dias'] },
};

export const catalogOf = (id) => CATALOG[id] || { cat: 'outros', keys: '', preview: [] };

const fold = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** Busca por nome, descrição, categoria e palavras-chave (sem acento, todas as palavras). */
export function searchWidgets(defs, q, cat = '', tr = (s) => s) {
  const words = fold(q).split(/\s+/).filter(Boolean);
  return defs.filter((d) => {
    const c = catalogOf(d.id);
    if (cat && c.cat !== cat) return false;
    if (!words.length) return true;
    const label = CATEGORIES.find((x) => x.id === c.cat)?.label || '';
    const hay = fold([d.title, tr(d.title), d.description, tr(d.description), label, tr(label), c.keys].join(' '));
    return words.every((w) => hay.includes(w));
  });
}
