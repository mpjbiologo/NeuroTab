// Paradas do tour (0.9.7.9). Alvos que não estiverem na tela são pulados.
export const NEWTAB_TOUR = [
  { title: '👋 Bem-vindo à NeuroTab', text: 'Um passeio rápido pelo que tem nesta aba. Dá para pular a qualquer momento (Esc) e refazer depois em Configurações → Sistema → Sobre.' },
  { target: '#omniWrap', title: '🔎 Pesquisa e comandos', text: 'Pesquise na internet, nos seus atalhos e no Meu cérebro. Comece com / para ver os comandos, ou use o microfone para falar.' },
  { target: '#hero', title: '🕐 Relógio, saudação e clima', text: 'Toque no clima para ver a previsão. Outras cidades e o formato do relógio ficam nas Configurações.' },
  { target: '#railGroups', title: '📑 Grupos de atalhos', text: 'Seus sites organizados em grupos. Arraste para mudar a ordem; o + cria um grupo novo.' },
  { target: '#dock', title: '🧲 Dock', text: 'Os sites de sempre, embaixo, como no celular.' },
  { target: '#widgets', title: '🧩 Widgets', text: 'Cada bloco é um widget: Finanças, Agenda, Notas, Meu cérebro, Clima e muitos outros. Os botões no topo de cada um mostram as opções dele.' },
  { target: '#editLayout', title: '✏️ Editar o layout', text: 'Mude o tamanho e o lugar dos widgets, acrescente novos e guarde layouts diferentes.' },
  { target: '#cornerTools', title: '🧰 Atalhos da página', text: 'Recortar a tela, capturar, a IA e outras ferramentas rápidas ficam neste canto.' },
  { target: '#openSettings', title: '⚙️ Configurações', text: 'Tudo se ajusta aqui: aparência, IA, voz, celular, privacidade e backup. Na primeira vez, as Configurações também têm um tour.' },
  { title: '✨ Pronto!', text: 'Seus dados ficam neste computador. Para refazer o tour: Configurações → Sistema → Sobre.' },
];

const cat = (id) => `.side-group[data-cat="${id}"] .side-cat`;
export const OPTIONS_TOUR = [
  { title: '⚙️ As Configurações', text: 'Um passeio pelas categorias. Cada uma tem páginas dentro; abra a que quiser depois.' },
  { target: '#setSearch', title: '🔎 Buscar', text: 'Não sabe onde fica? Digite aqui (ex.: "senha", "fundo", "voz") e vá direto.' },
  { target: cat('aparencia'), title: '🎨 Aparência', text: 'Temas, Modo Clean, cores, layout, estilo dos atalhos, fundo e slides.' },
  { target: cat('novaaba'), title: '🏠 Nova aba', text: 'Pesquisa, atalhos, páginas, relógio, timer, NeuroPilot, Modo Estudante, Finanças e fontes de dados.' },
  { target: cat('ia'), title: '🤖 Inteligência artificial', text: 'Escolha os serviços de IA (na internet ou no seu computador) e o que cada tarefa usa.' },
  { target: cat('voz'), title: '🎙️ Voz', text: 'Ditado, leitura em voz alta, palavra de ativação, conversa e comandos.' },
  { target: cat('midia'), title: '🎞️ Mídia', text: 'Imagens (com leitura de texto) e salvar vídeos e fotos dos sites.' },
  { target: cat('captura'), title: '📥 Captura', text: 'O que aparece no botão direito do mouse em qualquer página.' },
  { target: cat('notas'), title: '📝 Notas', text: 'Google Keep, exportar, limpeza e integrações das notas.' },
  { target: cat('celular'), title: '📱 Celular', text: 'Ligue o celular pela rede de casa: área de transferência, fotos, notificações e o app NeuroTab Connect.' },
  { target: cat('contas'), title: '☁️ Contas e sincronização', text: 'Conta Google (Agenda) e sincronização entre computadores, com senha opcional.' },
  { target: cat('privacidade'), title: '🔒 Privacidade', text: 'O que sai deste computador, para onde e quando, e as permissões de cada recurso.' },
  { target: cat('backup'), title: '💾 Backup', text: 'Importar e exportar tudo (inclusive de outras extensões de nova aba).' },
  { target: cat('sistema'), title: '⚙️ Sistema', text: 'Atalhos de teclado, armazenamento, lixeira, atualizações, apps externos (a Ponte) e restaurar.' },
  { title: '✅ Pronto!', text: 'Para refazer o tour: Sistema → Sobre e créditos.' },
];
