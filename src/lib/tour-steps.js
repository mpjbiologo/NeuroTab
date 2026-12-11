// Paradas do tour (0.9.7.9). Alvos que não estiverem na tela são pulados.
export const NEWTAB_TOUR = [
  { title: '👋 Bem-vindo à NeuroTab', text: 'Um passeio rápido pelo que tem nesta aba. Dá para pular a qualquer momento (Esc) e refazer depois em Configurações → Privacidade e sistema → Sobre.' },
  { target: '#omniWrap', title: '🔎 Pesquisa e comandos', text: 'Pesquise na internet, nos seus atalhos e no Meu cérebro. Comece com / para ver os comandos, ou use o microfone para falar.' },
  { target: '#hero', title: '🕐 Relógio, saudação e clima', text: 'Toque no clima para ver a previsão. Outras cidades e o formato do relógio ficam nas Configurações.' },
  { target: '#railGroups', title: '📑 Grupos de atalhos', text: 'Seus sites organizados em grupos. Arraste para mudar a ordem; o + cria um grupo novo.' },
  { target: '#dock', title: '🧲 Dock', text: 'Os sites de sempre, embaixo, como no celular.' },
  { target: '#widgets', title: '🧩 Widgets', text: 'Cada bloco é um widget: Finanças, Agenda, Notas, Meu cérebro, Clima e muitos outros. Os botões no topo de cada um mostram as opções dele.' },
  { target: '#editLayout', title: '✏️ Editar o layout', text: 'Mude o tamanho e o lugar dos widgets, acrescente novos e guarde layouts diferentes.' },
  { target: '#cornerTools', title: '🧰 Atalhos da página', text: 'Recortar a tela, capturar, a IA e outras ferramentas rápidas ficam neste canto.' },
  { target: '#openSettings', title: '⚙️ Configurações', text: 'Tudo se ajusta aqui: aparência, IA, voz, celular, privacidade e backup. Na primeira vez, as Configurações também têm um tour.' },
  { title: '✨ Pronto!', text: 'Seus dados ficam neste computador. Para refazer o tour: Configurações → Privacidade e sistema → Sobre.' },
];

const cat = (id) => `.side-group[data-cat="${id}"] .side-cat`;
export const OPTIONS_TOUR = [
  { title: '⚙️ As Configurações', text: 'Um passeio pelas categorias. Cada uma tem páginas dentro; abra a que quiser depois.' },
  { target: '#setSearch', title: '🔎 Buscar', text: 'Não sabe onde fica? Digite aqui (ex.: "senha", "fundo", "voz") e vá direto.' },
  { target: cat('aparencia'), title: '🎨 Aparência', text: 'Temas, Modo Clean, cores, layout, estilo dos atalhos e vários monitores. Dentro dela, o submenu 🖼️ Fundos: imagem, slides, animado, fórmula, som e vídeo.' },
  { target: cat('novaaba'), title: '🏠 Nova aba', text: 'Pesquisa, atalhos, páginas, relógio e timer.' },
  { target: cat('widgets'), title: '🧩 Widgets', text: 'NeuroPilot, Modo Estudante, Finanças, Encomendas e fontes de dados (clima e alertas).' },
  { target: cat('ia'), title: '🤖 Inteligência artificial', text: 'Escolha os serviços de IA (na internet ou no seu computador), o que cada tarefa usa e o que a NeuroTab aprendeu com você.' },
  { target: cat('voz'), title: '🎙️ Voz', text: 'Ditado, leitura em voz alta, palavra de ativação, conversa e comandos.' },
  { target: cat('captura'), title: '📥 Captura e notas', text: 'Botão direito, imagens, salvar vídeos e fotos dos sites, Google Keep, exportar e limpar notas.' },
  { target: cat('celular'), title: '📱 Celular', text: 'Ligue o celular pela rede de casa: área de transferência, fotos, notificações e o app NeuroTab Connect.' },
  { target: cat('contas'), title: '☁️ Contas, sincronização e backup', text: 'Conta Google (Agenda), sincronização entre computadores e importar ou exportar tudo.' },
  { target: cat('sistema'), title: '⚙️ Privacidade e sistema', text: 'O que sai deste computador e para onde, permissões, teclado, armazenamento, lixeira, atualizações, a Ponte e restaurar.' },
  { target: '#advToggle', title: '⚙ Básico e avançado', text: 'Cada página mostra primeiro o essencial. As opções finas aparecem em "Mostrar avançado" (a escolha fica lembrada).' },
  { title: '✅ Pronto!', text: 'Para refazer o tour: Privacidade e sistema → Sobre e créditos.' },
];
