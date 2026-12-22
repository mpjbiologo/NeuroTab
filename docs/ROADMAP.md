# Caminho até a 1.0

Cada versão grande é um marco no GitHub, com as issues que entram nela. As versões grandes saem em atualizações menores (0.7.0, 0.7.1…) para as revisões das lojas serem rápidas. Muitas atualizações já saíram desde a 0.7.0 (veja os ✅ abaixo e o [CHANGELOG](../CHANGELOG.md)); faltam 4 antes da 1.0.

## O que a 1.0 promete

A 1.0 não é "ter todos os recursos". É poder dizer: **pode confiar seus dados à NeuroTab**.

- **Seus dados vão com você:** sincronização opcional e criptografada entre computadores.
- **Transparência:** um painel mostra o que sai do computador, para onde e por quê.
- **Base estável:** módulos com contratos claros, que crescem sem quebrar o resto.
- **Sem surpresas por navegador:** Chrome, Edge e Firefox passam pela mesma lista de testes a cada versão.

## Marcos

### [v0.7 — Base modular e painel](https://github.com/mpjbiologo/NeuroTab/milestone/3) · 9 atualizações
Primeiro a base, depois os recursos.
- ✅ **0.7.0 — Arquitetura modular:** `newtab.js` dividido em módulos (#14); botões flutuantes sem cobrir widgets (#38).
- ✅ **0.7.1:** barramento de eventos (#5) e contrato dos widgets (#6); o cérebro lê o widget de mapas (#43); maximizar, minimizar e restaurar widgets (#18).
- ✅ **0.7.2 — Assistente com nome e janelas organizadas:** nome do assistente, frase de ativação composta ("Acorde Verônica"), sinal sonoro e estados da escuta (#15); camadas centralizadas e nenhum painel fora da tela ou sobreposto sem querer (#35).
  - ✅ 0.7.2.1 a 0.7.2.3: rotas e trânsito ao vivo dentro do widget Trânsito, favoritos salvos ali (#43).
- ✅ **0.7.3 — Voz local:** voz transcrita no próprio computador (reconhecimento local do navegador ou Whisper local, com o Ollama respondendo) e modo "somente local" (#49); janelas lembram o estado, maximizado incluído (#50).
- ✅ **0.7.4 — Novo visual:** sistema de design com três temas (Futurista, Sóbria, Calorosa), ícones desenhados, acessibilidade e o site no mesmo visual (#53).
- ✅ **0.7.5 — O cérebro lê as imagens:** texto das imagens lido no computador e imagens no cérebro (#17); "Analisar imagem" e "Traçar rota" no botão direito (#54); o Enter da barra de pesquisa faz o que a pessoa escolher (#57).
- ✅ **0.7.5.2 / 0.7.5.3 — Aba Mídia:** guardar ou não a imagem analisada e IA própria para imagens (a 0.7.5.3 leva às lojas a 0.7.5.2, que não chegou a ser enviada).
- ✅ **0.7.5.1 — Correções:** a barra de organizar não fica mais atrás dos widgets (#60); a descrição de imagens só usa modelos que enxergam.
- ✅ **0.7.6 — Agenda:** agenda própria (próximos, dia, semana, mês, repetição, avisos), Google Agenda, Outlook e iCloud por link, importar/exportar `.ics` e o cérebro respondendo sobre compromissos (#26).
- ✅ **0.7.6.1 — Contas e sincronização:** várias contas Google e sincronização criptografada das notas, atalhos, configurações, agenda e hábitos pelo Google Drive (#27, adiantada da v1.0).
- ✅ **0.7.6.2 — Agenda pela conta Google:** todos os calendários, criar e editar eventos lá (#26). A verificação do Google para tirar o aviso de "app não verificado" está em andamento.
- ✅ **0.7.7 — Área de transferência:** widget com histórico do que você copia, só neste computador: colar no widget, ao copiar em sites e acompanhar tudo o que você copia; pausa, proteção de senhas e códigos, e apagar ao desligar o computador por padrão (#51). Já preparada para compartilhar com outros computadores e o celular numa versão seguinte.
- ✅ **0.7.7.2 — Área de transferência entre aparelhos:** QR code, sua nuvem (Google Drive), ntfy, Telegram e rede local (NeuroTab Ponte), com regras de cada pessoa (#51).
- ✅ **0.7.7.3 — Configurações de cara nova:** categorias na lateral esquerda com sub-abas (11 categorias, 27 páginas), conteúdo ocupando a tela com as opções lado a lado, busca nas configurações e gaveta no celular; os endereços antigos continuam funcionando (#46, adiantada da v1.0).
- ✅ **0.7.7.4 — E-mail:** widget com os e-mails novos das contas conectadas (Gmail e, depois da Microsoft, Outlook), várias contas no mesmo lugar (#20).
- ✅ **0.7.8 — Do seu jeito:** barra de atalhos que se esconde (sempre visível, esconder sozinha ou recolhida com alça; teclado, toque e 📌) (#64); atalhos com formato (bloco, quadrado, círculo, pílula), tamanho, cores, 6 estilos prontos e ícone próprio por atalho (imagem enviada, emoji ou letra), com reserva quando o site não tem ícone (#59); editor visual como sub-aba de Aparência, sobre os três temas: cores, transparência, cantos, sombras, densidade e estilo dos widgets, com prévia, aplicar/cancelar/restaurar, temas salvos e arquivo de tema; e o widget "Como foi hoje?" (humor, energia e uma frase por dia, só no computador) (#58).
- ✅ **0.7.9 — Salvar mídia e rede:** Reels, TikTok, X, YouTube e artigos no cérebro com resumo, pontos-chave, categoria e tags, adaptado do [Kora](https://github.com/Joaovitor12j/kora) (MIT, com créditos) (#67); e widget **Rede**: velocidade, latência, jitter e travadas, o melhor DNS para a sua conexão e alertas e, com a NeuroTab Ponte, ping de verdade, aparelhos no Wi-Fi e programas usando a rede, tudo configurável (#52, adiantada da 1.x). A transcrição do áudio de vídeos sem legenda fica para a 0.8, com o modelo de transcrição da central de IA.
- ✅ **0.7.9.1 — Ícones nítidos:** ícones dos atalhos guardados em 96 px, com a opção de buscá-los em alta resolução no Google ou no DuckDuckGo.
- ✅ **0.7.10 — Sistema:** widget com uso e temperatura do processador e da placa de vídeo, memória, discos, bateria e os programas que mais gastam, com gráficos e alertas; pela NeuroTab Ponte, com temperaturas no Windows pelo LibreHardwareMonitor e só processador e memória pelo navegador quando não há Ponte.
- ✅ **0.7.10.1 — LibreHardwareMonitor mais claro:** o widget diz qual arquivo baixar e como abrir.
- ✅ **0.7.11 — Baixar vídeos da Mídia:** o vídeo dos posts salvos (Instagram, TikTok e X) vai para a pasta Downloads, pelo navegador ou pela NeuroTab Ponte com o yt-dlp e o ffmpeg, usando o login do site quando preciso; configurável em Configurações → Mídia. YouTube fica de fora (regra das lojas).
- ✅ **0.7.11.1 — Apps externos:** página que explica cada programa externo (Ponte, yt-dlp, ffmpeg, LibreHardwareMonitor, Ollama), com o aviso do antivírus; metadados no executável da Ponte para Windows e pedido de assinatura digital gratuita.
- **Depois — Microsoft:** Outlook (agenda e e-mail) e OneDrive (sincronização), com as mesmas contas. Fica para quando o app estiver registrado no Microsoft Entra; ganha o número da versão em que entrar.

### [v0.8 — Assistente de voz e modo reunião](https://github.com/mpjbiologo/NeuroTab/milestone/4) · 4 atualizações
- ✅ **0.8.0 — Primeiro, uma central de IA:** vários provedores, servidores e modelos ao mesmo tempo, com um modelo para cada tarefa (conversa, cérebro, busca por significado, imagens, transcrição, reuniões…), regras claras de prioridade e nenhuma troca silenciosa do computador para a internet (#63, que absorve a #7). A voz da v0.8 precisa disso: um modelo para transcrever e outro para responder.
- ✅ **0.8.1 — Depois, a IA certa para o computador:** "Qual é a melhor IA para o meu computador?" nas Configurações de IA, com o que o navegador detecta, o que a pessoa completa à mão, modelos do Ollama recomendados e o passo a passo para instalar e ligar (#61). É a base da voz local da v0.8.
- ✅ **0.8.2 — Voz que responde:** responder falando ao ser chamado e conversar até 1 minuto de silêncio (#40), com o visual futurista da voz (#39).
- ✅ **0.8.3 — Reunião, conversa e armazenamento:** modo reunião (gravar, transcrever, resumo, pontos importantes e tarefas, botão 📋 perto do microfone) (#41) e modo conversa (microfone sempre ligado e o cérebro responde a tudo, botão 💬) (#44), mais a página de Armazenamento (espaço usado, pastas e limpeza) (#68).

### [v0.9 — Conhecimento e captura](https://github.com/mpjbiologo/NeuroTab/milestone/5) · captura primeiro, conhecimento depois
- ✅ **0.9.0 — Central do botão direito** (#55): o menu entende o contexto e manda o conteúdo ao lugar certo. Reúne salvar trecho como nota, tarefa ou lembrete (#56), captura de imagens e arquivos (#12) e recorte de tela para a biblioteca (#37), mais o Modo Clean (#69), a voz da saudação e as pesquisas em nova aba (#70).
- ✅ **0.9.1 — Finanças pessoais** (#66): entradas e saídas, contas e cartões, contas a pagar, orçamento e importação de extratos e faturas (OFX, CSV e PDF), só no computador e com cofre opcional. O conector de Open Finance chegou na 0.9.7 (#74) e saiu na 0.9.7.5.
- ✅ **0.9.2 — Data Hub** (#71): uma camada única de dados externos com cache, limites de uso e fonte e horário em cada dado. BrAPI, Banco Central e HG Brasil (com a chave de cada pessoa) entram como fontes; o widget Cotações vira lista de acompanhamento (ações, FIIs, moedas, cripto, índices e SELIC/CDI/IPCA), com alertas opcionais. O Open-Meteo continua o clima padrão.
- ✅ **0.9.2.1 — Teclado e páginas** (#75): atalhos de teclado editáveis (Sistema → Teclado) e várias páginas de widgets na página inicial.
- ✅ **0.9.2.2 — Layout automático e QR da rede local:** modo ✨ Automático (linhas completas e simétricas), ✨ Organizar no modo livre, e o QR da Ponte apontando para o Wi-Fi certo (sem VPN e adaptadores virtuais), com liberação do Firewall do Windows.
- ✅ **0.9.2.3 — Teste por modelo** (#76): cada modelo de IA testado com uma chamada mínima e o estado ao lado (Conectado, Não autorizado, Limite excedido…); "Usar ntfy em vez disso" quando a rede local não abre.
- ✅ **0.9.2.4 — Ajustes:** Automático ocupando a tela toda, celular vendo a área de transferência do computador pela rede local, e a roda do mouse rolando só o widget.
- ✅ **0.9.3 — Fontes e documentos** (#9): fonte como item próprio (título, tipo, URL de origem, data, projeto, anotações), aba Fontes no Meu cérebro, busca sem IA, busca por significado opcional e reconstruível, backup com os metadados.
- ✅ **0.9.3.1 — Biblioteca de mídias** (resto da #45): imagens, posts salvos e arquivos baixados numa tela só; pasta de destino; outros sites de áudio e vídeo (Kora), sem contornar DRM nem restrições.
- ✅ **0.9.3.2 — Mídias nos seus aparelhos** (#80): mídias pelos caminhos da área de transferência (rede local com o arquivo inteiro, nuvem e ntfy cifrados, Telegram), aba Mídias na página do celular, do celular para o PC.
- ✅ **0.9.3.3 — Celular só pela rede local:** nuvem, ntfy e Telegram saíram do compartilhamento (nada passa por servidores de terceiros); nova seção Configurações → 📱 Celular com QR, endereço e porta manuais, troca do código e senha opcional que nunca passa pela rede.
- ✅ **0.9.3.4 — Seleção e ações em lote** (#86): ☑ Selecionar no Meu cérebro, lembretes e tarefas, área de transferência, agenda própria, Biblioteca de mídias, atalhos e Finanças, com Shift para intervalos, "selecionar os visíveis", confirmação, falhas parciais com Tentar de novo, 🧠 Analisar com o cérebro e lixeira de 30 dias em todos (página Configurações → Lixeira).
- ✅ **0.9.3.5 — Travar o layout e galeria de widgets** (#87, partes 1 e 2): 🔒 Travar na barra de organizar (nada se move nem muda de tamanho, o conteúdo funciona, vale por layout salvo) e a galeria ＋ Widget com busca, categorias, prévia, o que cada widget precisa e Remover.
- ✅ **0.9.3.6 — Ajustes da Chrome Web Store:** pesquisas pelo buscador padrão do navegador (API chrome.search) e Tesseract sem endereços de CDN; idioma do leitor de texto baixado do GitHub.
- ✅ **0.9.3.7 — Detalhes:** caixinha de seleção sempre à esquerda dos itens (a barra de ações aparece sozinha) e 🧹 Limpar tudo agora em Armazenamento.
- ✅ **0.9.3.8 — Calculadora completa:** teclado; abas Básica, Científica (graus/radianos, complexos, matrizes, memória, estatística, bases, constantes), Financeira (HP 12C, SAC/Price, VPL/TIR, taxas, descontos, markup/margem, inflação), Gráficos (funções, polares, paramétricas e dados, com raízes/extremos/intersecções e exportação PNG/SVG/CSV), Livre (a IA monta, a calculadora calcula) e Saúde fixa; tela cheia. Motor: math.js no pacote.
- ✅ **0.9.3.12 — Ajustes de layout:** canto numa coluna só, dock com "Desaparecer", esmaecida sobre widgets e encostada na borda sem a barra de grupos.
- ✅ **0.9.3.13 — Dock e clima do relógio:** pasta com o mesmo fundo da dock, abertura em janela larga e escolha do que o clima mostra, também nas outras cidades.
- ✅ **0.9.3.14 — Fundo dos widgets como o da dock:** vidro, sólido ou sem fundo, opacidade, cor própria e borda, com cópia entre dock e widgets.
- ✅ **0.9.3.11 — Botões no canto e barra de grupos opcional:** ⚙ e 🧩 ao lado da voz, botões do canto escondíveis (inclui a foto do dia) e barra desativável.
- ✅ **0.9.3.10 — Dock também no modo normal** e efeito de aumentar sem tremida.
- ✅ **0.9.3.9 — Clima completo, alertas e dock:** widget Clima com 48 h, 14 dias, Sol, fases da Lua (calculadas aqui), qualidade do ar e alertas oficiais da Defesa Civil (IDAP, CAP) e do INMET; texto que se adapta ao papel de parede; dock de atalhos no Modo Clean (#87, parte 3); salvaguardas do Google Workspace (#92).
- ✅ **0.9.4 — NeuroPilot** (#8): sugestões locais, sem IA (tarefas atrasadas, prazos, contas a vencer, orçamento e itens parados), no widget "Sugestões", com origem e motivo, abrir, adiar, dispensar e "não sugerir mais", selo no 🧩 e aviso diário opcional do urgente.
- ✅ **0.9.4.1 — Atalhos por categoria, ícones dos grupos e caixas de texto:** organizar atalhos em grupos por categoria (com IA ou pelos sites conhecidos, com prévia e desfazer), coleções de ícones por tema, quatro estilos de desenho, sugestão pelo nome ou por IA, e campos de texto que combinam com o papel de parede.
- ✅ **0.9.4.2 — Favoritos e restaurar:** importar favoritos do navegador (por categoria com IA, pelos sites conhecidos, pelas pastas ou num grupo próprio, com desfazer), restaurar ao original e ajustes no menu das Configurações.
- ✅ **0.9.4.3 — Temas e boas-vindas:** 33 temas de paleta com papel de parede que vem com a extensão, tela de boas-vindas e "Montar meu layout" (10 perguntas, layout automático, preferências no cérebro e comando de voz).
- ✅ **0.9.5 — Modo Estudante** (#11): projetos e tópicos com fontes do cérebro, resumos, flashcards com revisão espaçada (SM-2), questionários e simulados com correção e histórico, glossário, mapa mental, cronograma até a prova, progresso, tutor com IA (opcional), widget "Estudar hoje", regra no NeuroPilot e backup.
- ✅ **0.9.6 — NeuroTab Connect, parte 1** (#93): app Android (APK pelo GitHub) que se liga à NeuroTab Ponte pela rede local, **Compartilhar → NeuroTab** de qualquer app (inclusive WhatsApp) com fila offline, e **gastos e recebimentos lidos das notificações de mais de 40 bancos e carteiras** (cartão, Pix, TED, boleto), lançados nas Finanças na conta ou cartão certos, sem duplicar.
- ✅ **0.9.6.1 — Ajustes:** como instalar o app quando o Play Protect bloqueia o APK, e GitHub Sponsors na aba Apoie.
- ✅ **0.9.6.2 — Ajustes:** a Ponte nova instala por cima da antiga, e o app ganhou leitor de QR e visual novo em Material 3.
- ✅ **0.9.6.3 — Comprovantes nas imagens:** o cérebro percebe quando uma imagem é um comprovante (Pix, transferência, boleto, cartão, cupom fiscal) e pergunta se lança nas Finanças, já com valor, data, de quem e para quem.
- ✅ **0.9.7 — Open Finance pelo Meu Pluggy** (#74): os lançamentos dos bancos chegavam pela mesma prévia da importação. Removido na 0.9.7.5 (custo e privacidade).
- ✅ **0.9.7.1 — NeuroTab Connect nos dois sentidos** (#93): "📱 Enviar para o celular" no botão direito, área de transferência nos dois sentidos, lembretes e agenda tocando no celular (mesmo com o computador desligado), captura rápida (nota, voz, foto e copiado) com widget na tela inicial e atalho no painel rápido, e o app se atualizando pelo GitHub.
- ✅ **0.9.7.2 — Notificações e ligações do celular na NeuroTab** (#93): widget 📱 Celular com Responder, Dispensar, Copiar e Cérebro; ligações com Atender, Recusar e Encerrar (a voz fica no celular); códigos e senhas escondidos; conteúdo só na sessão do navegador.
- ✅ **0.9.7.3 — Bluetooth com o app (em teste)** (#93): a Ponte se conecta ao celular por Bluetooth LE quando o Wi-Fi não alcança; túnel cifrado com o código do QR; Windows e Linux (macOS depois).
- ✅ **0.9.7.4 — Meta (Muse) como servidor de IA:** endereço e link da chave prontos, Muse Spark com leitura de imagens, só os modelos que conversam.
- ✅ **0.9.7.5 — Finanças sem Open Finance:** os lançamentos vêm só da própria pessoa (manual, voz, importação de extratos, comprovantes) e do app no Android; a versão passa a ter uma fonte só (manifest.json).
- ✅ **0.9.7.6 — Fluxo de dados** (#28): Configurações → Privacidade → Fluxo de dados mostra, recurso por recurso, o que sai do computador, para onde e quando, com o que está ligado agora, filtros, atalho para desligar e relatório para copiar.
- ✅ **0.9.7.7 — Bluetooth com página própria:** Celular → Bluetooth, com a chave, o estado ao vivo e a lista do que falta para funcionar (ligação, Ponte, sistema, adaptador, app). Conserta o aviso de versão nova com versões de 4 números.
- ✅ **0.9.7.8 — Bluetooth com diagnóstico:** a Ponte conta cada passo (conectar, ler o serviço, ligar os avisos) com o último erro e prazo de 20 s por passo; o app volta a anunciar depois de uma falha e tem "Testar pelo Bluetooth agora".
- ✅ **0.9.7.9 — Widget de Finanças com seções, senha do cofre pelo app, tour e Ponte na bandeja (fase 1):** o Bluetooth (0.9.7.3–0.9.7.8) saiu; a ligação com o celular é só pela rede de casa.
- ✅ **0.9.7.10 — Ponte na bandeja, fases 2 e 3:** avisos da NeuroTab no ícone (opcionais, por tipo), página de configurações da Ponte com registro, e atualização da Ponte com um clique, conferida pela soma SHA-256, que reabre a bandeja sozinha.
- ✅ **0.9.7.11 — Avisos da Ponte em janelinha própria:** sobem perto do relógio mesmo com as notificações do Windows silenciadas, com som opcional.
- ✅ **0.9.7.12 — Dock de atalhos com contraste automático:** uma cor de ícone para a barra toda pelo pior pedaço do papel de parede, reforço do vidro só quando precisa e contadores sempre legíveis.
- ✅ **0.9.7.13 — Matriz de navegadores (#13), primeira rodada:** notificações voltam a aparecer no Firefox, Configurações sem erro no Firefox 140 ESR e testes no Firefox atual e no 140 ESR a cada mudança. Falta o roteiro manual no Edge.
- ✅ **0.9.8.3 — A NeuroTab aprende:** correções ao organizar e na voz viram exemplo (#137), NeuroPilot com agenda, encomendas, hábitos e chuva, ações no card e aprendizado (#138), e "🧠 Resumir página com o cérebro" em janela minimizada que pisca quando fica pronta.
- ✅ **0.9.8.2 — Correção no Modo Clean:** o aviso da palavra de ativação não fica mais atrás da busca; a situação nas lojas mostra o que está em revisão no Edge.
- ✅ **0.9.8.1 — Encomendas, qualidade e monitores:** widget Encomendas com vários rastreios (17TRACK e Ship24 com a chave da pessoa, avisos no navegador, na Ponte e no celular), fundo animado até 4K com a opção Qualidade e configurações por monitor (com panorâmica).
- ✅ **0.9.8.0 — Fundo animado:** 30 estilos (com 5 fractais), fórmulas seguras no estilo Winamp, vídeo de fundo e o fundo reagindo ao som (microfone, aba do navegador ou som do computador pela Ponte).

### [v1.0 — Estável e completa](https://github.com/mpjbiologo/NeuroTab/milestone/6) · 1 a 2 atualizações
- ✅ Painel de privacidade, permissões e fluxo de dados (#28): *Permissões e sites* e *Apps externos* (0.7.11.1) e *Fluxo de dados* (0.9.7.6), com o que sai, para onde e quando, por recurso.
- ✅ **0.9.9.1 — Correções do teste noturno:** NeuroPilot não deixa mais um cartão dispensado na tela, widget de e-mail não trava em erro e o teste noturno passa a contar rodadas seguidas.
- ✅ **0.9.9.0 — Testes confiáveis:** esperas reais nos testes, teste noturno com contagem de noites verdes e três correções que os testes revelaram (prévias das Configurações, NeuroPilot, barra de organizar em tela estreita).
- ✅ **0.9.8.5 — Recados do desenvolvedor:** "!" acima dos botões do canto e no ícone da extensão, recados de dentro e do site, com o primeiro "Rumo à 1.0" (compartilhar, feedback por GitHub ou e-mail e avaliar nas três lojas).
- ✅ **0.9.8.4 — Configurações reorganizadas:** 9 categorias (Fundos como submenu de Aparência), abas no topo, básico e avançado, busca que leva à opção, selo "Novo" e links antigos funcionando.
- **0.9.9.2 — Revisão geral:** segurança, acessibilidade automática (axe-core), desempenho, traduções e documentos, com relatório em docs/dev/REVISAO-1.0.md, e o botão "Informações para o suporte".
- **0.9.9.3 — Teste em aparelhos reais (#13):** roteiro manual no Windows 11 (Chrome, Edge e Firefox) e Android, e o recado do site "🧪 Ajude a testar a 1.0".
- **0.9.9.4+ — Congelamento:** só correções. A 1.0 sai com 7 rodadas noturnas verdes seguidas, revisão sem pendência grave, roteiro completo e uma semana publicada sem erro novo.

### [1.x — Depois da 1.0](https://github.com/mpjbiologo/NeuroTab/milestone/7)
**NeuroTab Connect (#93):** a central de notificações e as ligações (0.9.7.2) já saíram; o Bluetooth foi testado e removido (0.9.7.9). **Ponte na bandeja:** fase 1 na 0.9.7.9; fases 2 e 3 (configurações, avisos e atualização com um clique) na 0.9.7.10. Faltam SMS, bateria e encontrar o celular, junto com a publicação do app na Google Play (o guia já está em `docs/store/PLAY.md`). Por enquanto, o app segue pelo link direto do APK.

Cadernos de pesquisa nativos, sem servidor próprio (#10, no lugar do adaptador do Open Notebook), Modo Investigação (#23), mapa de conhecimento (#22), automações visuais (#24), espaços de trabalho (#25), diálogo entre dois modelos de IA (#21), linha do tempo e métricas (#30, #31), widgets de terceiros (#32), versão desktop (#33), perfis independentes para computadores compartilhados (#47), canais compartilhados com outras pessoas (#81), central de entretenimento por voz (#48) navegador para Android baseado em Chromium com atualizações pelo GitHub (#42) e Saúde da mulher com Modo feminino (#73, formato ainda em estudo).

### [2.x — Plataforma](https://github.com/mpjbiologo/NeuroTab/milestone/8)
A NeuroTab como plataforma: construtor de widgets próprios, privados ou publicados (#72), sobre a API de extensibilidade e o catálogo da #32. Conector opcional para quem já tem uma instância do Open Notebook.

## Regras do caminho

- **Uma versão grande pode virar várias pequenas** se crescer demais: é melhor para quem usa e para as revisões das lojas.
- **Permissão nova só com justificativa** pronta para as três lojas (ex.: gravar o áudio de uma aba no modo reunião).
- **Cada atualização** passa nos testes do Chromium e do Firefox antes de ir para as lojas, e entra no [CHANGELOG](../CHANGELOG.md) (que aparece na seção Novidades do site).
- **Chrome é a loja principal.** A Edge publica no ritmo dela; as versões seguem normalmente e ela alcança quando a análise andar.
- A ordem dentro de cada marco pode mudar conforme o uso e as sugestões nas [Issues](https://github.com/mpjbiologo/NeuroTab/issues).
