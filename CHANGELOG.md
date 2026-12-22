# Changelog

## v0.9.9.1
**Correções encontradas pelo teste noturno.**

- 🧭 **NeuroPilot:** às vezes, ao clicar em "Dispensar" logo depois de abrir a nova aba, o cartão continuava na tela (a ação era gravada, mas o widget deixava de se redesenhar). Agora um pedido de redesenho que chega no meio de outro nunca se perde
- 📧 **E-mail:** se a verificação das contas desse erro, o widget podia ficar preso em "Verificando…". Agora ele mostra o erro e continua funcionando
- 🌙 **Teste noturno:**
  - conta **rodadas** seguidas, não datas (o GitHub atrasa o horário agendado em horas, e duas rodadas chegaram a cair no mesmo dia)
  - tenta de novo a instalação do navegador de teste quando ela falha por problema do servidor
  - o teste do alerta de cotações do Data Hub não depende mais da cotação real da PETR4 no dia

## v0.9.9.0
**Começa a preparação para a 1.0: testes confiáveis e três correções que eles revelaram.**

- ⚙️ **Configurações mais leves:** as prévias do fundo animado e da fórmula agora param quando você vai para outra página das Configurações. Antes elas continuavam rodando escondidas e, em computador sem placa de vídeo, deixavam a página toda lenta
- 🧭 **NeuroPilot não perde mais um "Dispensar":** se você dispensava uma sugestão no mesmo instante em que o NeuroPilot conferia os avisos do dia, a sua ação podia ser desfeita. Agora ele relê o estado antes de gravar
- 📱 **Tela estreita:** ao organizar os widgets, "＋ Widget" e "Concluir" vêm primeiro na barra, sem sumir quando ela quebra em várias linhas
- 🧪 **Testes de verdade:** 61 esperas dos testes que passavam sem esperar nada foram trocadas por esperas reais, e uma trava impede que voltem
- 🌙 **Teste noturno:** toda noite a bateria completa roda 3 vezes no Chromium e também no Firefox atual e no 140 ESR. O resultado fica na issue "🌙 Teste noturno", com a contagem de noites verdes seguidas (a 1.0 pede 7)

## v0.9.8.5
**Recados do desenvolvedor: um "!" acima dos botões do canto e no ícone da extensão, com o primeiro recado rumo à 1.0.**

- 📣 **Recados do desenvolvedor:** quando há recado, aparece um **"!"** no topo da coluna de botões do canto (acima de ⚙, 🧩 e 🎙, também no Modo Clean) e no **ícone da extensão**. Clicar abre o recado; no ícone, ele aparece no topo da janelinha
- 🚀 **Primeiro recado, "Rumo à versão 1.0":** um agradecimento e dois pedidos, com botões para:
  - **📣 Compartilhar** (compartilhamento do sistema ou texto com o link copiado)
  - **💬 Mandar feedback** pelo GitHub, num formulário novo e simples, já com a versão e o navegador; ou **✉️ por e-mail**
  - **⭐ Avaliar** na **Chrome Web Store, Edge Add-ons ou Firefox Add-ons**, com a loja do seu navegador em destaque
- 🗓️ **Sem incomodar:** "Lembrar na próxima semana" (fechar vale isso), "Não mostrar de novo" e nada nos 3 primeiros dias de quem acabou de instalar nem antes do tour. Novidades somem depois de lidas; avisos importantes aparecem sempre
- 🌐 **Recados também do site do projeto,** para avisar algo sem lançar versão: a extensão consulta um arquivo de texto público no máximo uma vez por dia, sem enviar nada seu. Só texto puro e links do próprio projeto e das lojas
- ⚙️ Em **Configurações → Privacidade e sistema → Atualizações**: desligar o "!", desligar a busca no site e ver todos os recados, com "Ver de novo"

## v0.9.8.4
**Configurações reorganizadas: menos categorias, Fundos como submenu de Aparência, abas no topo, básico e avançado, busca que leva direto à opção e selo "Novo".**

- 🗂️ **De 13 para 9 categorias** (mais o ❤ Apoie):
  - 🎨 **Aparência**, com o submenu **🖼️ Fundos** (imagem, slides, animado, fórmula, som e vídeo)
  - 🏠 **Nova aba**: pesquisa, atalhos, páginas, relógio e timer
  - 🧩 **Widgets** (nova): NeuroPilot, Modo Estudante, Finanças, Encomendas e fontes de dados
  - 🤖 **IA**, 🎙️ **Voz** e 📱 **Celular**, como antes
  - 📥 **Captura e notas**: junta Captura, Mídia e Notas
  - ☁️ **Contas, sincronização e backup**: junta as duas
  - ⚙️ **Privacidade e sistema**: junta as duas
- 📑 **Abas no topo** de cada seção, para trocar de página sem voltar à lateral (também pelas setas do teclado). Na Aparência, uma aba leva ao submenu Fundos
- ⚙ **Básico e avançado:** cada página mostra primeiro o essencial; as opções finas aparecem em **"Mostrar avançado"**, e a escolha fica lembrada
- 🔎 **A busca leva direto à opção:** Enter abre a página, rola até a opção e a destaca; se ela for avançada, as avançadas aparecem sozinhas
- 🆕 **Selo "Novo"** nas opções das duas últimas versões que trouxeram opções. Ele some da lateral depois que você visita a página
- 🔗 **Links antigos continuam funcionando:** endereços de antes (como `#midia`, `#backup`, `#notas`) e as categorias de antes levam ao lugar novo; nenhuma configuração mudou de valor
- 🧭 O tour das Configurações e os textos que citam caminhos ("Configurações → …") foram atualizados

## v0.9.8.3
**A NeuroTab aprende com as suas correções, o NeuroPilot fica mais esperto e o botão direito ganha "🧠 Resumir página com o cérebro".**

- 🧠 **A IA aprende com as suas correções** (Configurações → IA → O que a NeuroTab aprendeu), sem treinar nenhum modelo:
  - ao **organizar o cérebro**, se você muda o título, as tags ou o tipo que a IA sugeriu, a correção vira exemplo nas próximas vezes; a IA também passa a usar **as tags que você já usa**
  - nos **comandos de voz**, o novo botão **"Não era isso"** deixa você escolher a ação certa; da próxima vez, a mesma frase (ou quase igual) é resolvida aqui mesmo, **sem passar pela IA**
  - você escolhe o que vai como exemplo para uma **IA na internet**: só título, tags e tipo (padrão), também um trecho curto da nota, ou nada. Com a IA no computador, os exemplos vão completos
  - a página mostra tudo o que foi aprendido, com 🗑 para esquecer cada item, "Apagar tudo" e a tendência de correções (mês passado → este mês)
- 🧭 **NeuroPilot com regras novas, ações no card e aprendizado:**
  - **Agenda:** compromisso chegando, com antecedência (30 min, 1, 2 ou 4 h) e ponto de urgência (15, 30 ou 60 min) que você escolhe
  - **Encomendas:** taxa a pagar, retirada e falha na entrega são urgentes; "saiu para entrega" pede atenção
  - **Hábitos:** a sequência que termina hoje se você não marcar, a partir da hora (17h–23h) e da sequência mínima (1, 3 ou 7 dias) que você escolhe
  - **Clima:** chance de chuva na hora de um compromisso com local (usa a previsão já guardada da cidade principal)
  - **ações direto no card, com Desfazer:** ✅ Feito, ⏭ Amanhã, 💸 Paguei (com o cofre aberto) e 📦 Recebi
  - **aprende com o que você faz:** a regra que você quase sempre dispensa fica menos urgente (e a página sugere desligar); o aviso do urgente vai na hora em que você costuma resolver as sugestões. Tudo aparece em "O que o NeuroPilot aprendeu", com Esquecer
  - o urgente pode ir também para o **celular** (NeuroTab Connect), opcional
  - o histórico guarda até 300 ações dos últimos 60 dias, só com a regra, a ação e quando
- 🧠 **Resumir página com o cérebro** (botão direito → NeuroTab, direto no primeiro nível):
  - abre uma janela **minimizada** que resume a página; quando fica pronta, ela **pisca na barra de tarefas**, o título muda de "⏳ Resumindo…" para "✅ Resumo pronto" e, com a Ponte, aparece um aviso perto do relógio (novo tipo "Resumo de página pronto")
  - botões **🔊 Ouvir**, **🧠 Salvar no cérebro** e **📋 Copiar**
  - os resumos salvos ficam na nova aba **🧠 Resumos** do widget Meu cérebro
  - dá para abrir a janela na frente em vez de minimizada (Configurações → Menu do botão direito). O ícone na barra de tarefas é o do navegador

## v0.9.8.2
**Modo Clean: o aviso da palavra de ativação aparece inteiro.**

- 🎙️ No **Modo Clean**, o aviso "Ouvindo…" da palavra de ativação ficava em parte escondido atrás da barra de busca. Agora ele fica no canto de cima, logo abaixo da engrenagem, sem cobrir nada
- 📦 A situação nas lojas mostra qual versão está de fato em revisão no Edge e qual vai depois dela

## v0.9.8.1
**Rastreador de encomendas, fundo animado mais nítido (até 4K) e vários monitores.**

- 📦 **Widget Encomendas:** acompanhe várias encomendas de uma vez
  - cole uma lista de códigos ou **o texto inteiro do e-mail da loja**: a NeuroTab acha os códigos, reconhece a transportadora (Correios, correios de outros países, Shopee, AliExpress/Cainiao, YunExpress, J&T, Jadlog e Mercado Envios) e usa o resto da linha como apelido
  - abas **A caminho**, **Entregues** e **Todas**; barra de etapas (postado → em trânsito → saiu para entrega → entregue), histórico completo e destaque para o que pede ação (**taxa a pagar**, **retirada**, **problema na entrega**)
  - as entregues vão para o arquivo depois de **7 dias** (dá para mudar)
  - **sem chave já funciona:** o botão 🔗 abre todas de uma vez no site do 17TRACK
  - **atualização automática opcional** com a **sua** chave do **17TRACK** ou do **Ship24**, ou dos dois: se o principal não reconhecer o código ou a cota acabar, a NeuroTab usa o outro; a tela mostra quanto da cota foi usado
  - avisos quando o andamento muda: notificação, **janelinha da Ponte** (novo tipo "Encomendas") e **celular** pelo NeuroTab Connect; dá para avisar de tudo ou só do importante
  - **botão direito** num código em qualquer site → "Rastrear encomenda na NeuroTab"; a **captura rápida** oferece 📦 Rastrear; e por **voz**: "rastrear NB123456789BR fone", "onde está minha encomenda?"
  - privacidade: só os códigos vão ao serviço escolhido (os apelidos ficam aqui), as chaves ficam só neste computador e fora do backup comum, e o acesso ao serviço é pedido só quando você liga a atualização
- 🖼️ **Fundo animado mais nítido**, com a nova opção **Qualidade**: Automática, Econômica (540p), Normal (720p), HD (1080p), QHD (1440p), 4K UHD (2160p) e Nativa
  - a conta agora usa os pixels reais do monitor: uma tela 4K com escala de 150% deixa de parecer 1080p
  - nenhuma opção passa da resolução do monitor (a tela avisa); se uma opção alta pesar, os quadros por segundo caem primeiro e um aviso sugere uma menor
  - sem placa de vídeo, os fractais e as fórmulas ficam no máximo em HD
  - suas fotos e a imagem de fundo agora são guardadas em até 4K (antes, 2560 px)
- 🖥️ **Vários monitores** (Configurações → Aparência → Vários monitores):
  - cada monitor pode ter os seus itens: **fundo**, **qualidade do fundo animado**, **widgets e posições**, **tamanho (zoom)**, **dock** e **grupo de atalhos inicial**; o que você não marcar vem do padrão
  - a NeuroTab reconhece o monitor pelo tamanho, pela escala e pela posição; ao arrastar a janela para outro monitor, a nova aba troca sozinha
  - no Chrome e no Edge, "Detectar monitores" mostra o nome real de cada um (o navegador pede a permissão)
  - monitor **vertical** ou **ultrawide** ganha uma arrumação própria dos widgets na primeira vez (dá para desligar)
  - **panorâmica** (opcional): uma imagem de fundo esticada entre os monitores, cada um mostrando o seu pedaço
  - as Configurações também seguem o monitor em que estão abertas, com um aviso no topo quando você está mudando os itens próprios dele
  - novo **Tamanho da nova aba** (zoom da aba), que também pode ser próprio de cada monitor

## v0.9.8.0
**Fundo animado: 30 estilos, fórmulas no estilo Winamp, vídeo de fundo e o fundo dançando com o som.** Atualize a extensão (e a Ponte, para ouvir o som do computador).

- 🌌 **Fundo animado** (Configurações → Aparência → Fundo animado), com **30 estilos** em uma galeria com miniaturas:
  - **Suaves:** Aurora, Malha de cores, Lava suave, Nebulosa, Céu do dia (acompanha a hora), Fitas de seda e Raios de luz
  - **Natureza:** Ondas, Chuva, Neve, Bolhas, Vaga-lumes e Estrelas
  - **Geométricos:** Hexágonos, Grade retrô, Túnel, Gotas na água, Pontos em onda, Formas flutuantes e Galáxia
  - **Tecnologia:** Partículas, Chuva de código, Linhas de fluxo, Plasma e Circuito
  - **Fractais:** Mandelbrot (mergulho contínuo), Julia, Árvore fractal, Samambaia de Barnsley e Triângulo de Sierpinski
  - cores do tema, da cor de destaque ou três suas; velocidade, intensidade e fluidez (30 ou 60 quadros por segundo); alguns estilos reagem ao mouse
- 🧮 **Minha fórmula**, como nos visualizadores do Winamp: escreva uma conta com posição, distância, ângulo, tempo e som, e ela vira desenho, com prévia enquanto você digita
  - 10 exemplos prontos; salve até 30 fórmulas com nome; exporte e importe para trocar com outras pessoas
  - **segura:** só matemática é aceita (números, as variáveis e as funções da lista); qualquer outra coisa é recusada com uma explicação, então uma fórmula recebida de alguém não faz nada além de desenhar
- 🎵 **O fundo dança com o som** (desligado por padrão): pelo **microfone**, pelo som de **uma aba** (clique no ícone da NeuroTab na aba do YouTube ou do Spotify Web, no Chrome e no Edge) ou pelo **som do computador** com a NeuroTab Ponte (Windows)
  - só o volume, os graves, os médios e os agudos são medidos, neste computador; nada é gravado nem enviado
  - as fórmulas também podem usar `som`, `graves`, `medios` e `agudos`
- 🎞️ **Vídeo de fundo:** um vídeo seu, em loop e sem som, guardado só neste computador (fora do backup)
- 🪶 **Leve de verdade:** desenha na placa de vídeo quando dá, para com a aba escondida, respeita "reduzir movimento" do sistema, pode pausar com o notebook na bateria (Chrome e Edge) e se alivia sozinho se o computador sofrer
- O contraste automático do relógio, da saudação e da dock passa a medir também o fundo animado e o vídeo

## v0.9.7.13
**Correções para o Firefox, vindas da matriz de testes nos navegadores (#13).**

- 🔔 **Firefox: lembretes, despertador, timer, alertas da Defesa Civil, aviso de atualização e notificações do celular voltam a aparecer.** O Firefox recusava a notificação inteira quando ela tinha botões ou a opção de ficar na tela
  - agora essas opções saem só no Firefox e **o clique na notificação faz a ação principal**: abre a nota do lembrete, para o som do despertador e do timer, abre as novidades da atualização e abre a nova aba para as notificações do celular
  - a notificação diz o que o clique faz; no Chrome e no Edge, nada muda (os botões continuam)
- 🧮 **Firefox 140 a 144 (ESR):** as Configurações davam erro ao abrir, porque a medição do espaço usado só existe a partir do Firefox 145; agora a NeuroTab estima o espaço nessas versões
- 🧪 **Mais testes no Firefox de verdade**, que agora rodam no Firefox atual **e no 140 ESR** a cada mudança:
  - todas as páginas e as 44 páginas das Configurações abrem sem erro;
  - os três idiomas;
  - todos os widgets juntos nos três temas;
  - a busca (Ctrl+K);
  - todos os tipos de notificação;
  - o banco de dados local, o uso do armazenamento e o contraste da dock
- 📋 A matriz de navegadores (`docs/dev/NAVEGADORES.md`) foi atualizada com o que agora é automático e as limitações conhecidas de cada navegador

## v0.9.7.12
**A dock de atalhos agora se adapta ao papel de parede.** Os ícones não somem mais sobre fotos claras (como o céu da foto do dia do Bing).

- 🎨 **Contraste automático na dock** (normal e do Modo Clean): mede a imagem atrás da barra, soma o vidro da própria dock e escolhe **uma** cor de ícone para a barra toda, clara ou escura, pelo pedaço mais difícil do fundo
  - mínimo de contraste de 3:1 para ícones e 4,5:1 com os nomes à mostra (com "mais contraste" ligado no sistema, 4,5:1 e 7:1)
- 🪟 **Reforço só quando precisa:** em fundos misturados (nuvem branca com prédio escuro), o vidro fica mais opaco só até chegar ao mínimo e volta ao normal quando a imagem muda
- ✏️ **Contorno sutil nos ícones** e **contadores sólidos** quando a cor de destaque se confunde com o fundo; ícones "na cor de destaque" passam a usar a tinta legível nesses casos
- 🌫️ Por cima dos widgets, a dock esmaece menos (55% em vez de 32%)
- 🛟 Se a imagem não puder ser lida (site sem permissão), modo seguro: vidro mais opaco e sombra
- Continua valendo "Texto sobre o papel de parede" (Automático, Claro, Escuro) e a cor própria da dock (aí só a opacidade se ajusta, se precisar)

## v0.9.7.11
**Os avisos da Ponte agora sobem numa janelinha.** Atualize a Ponte (pelo aviso de versão nova da bandeja ou baixando de novo); a extensão também foi atualizada.

- 🪟 **Janelinha de aviso própria da Ponte:** os avisos (inclusive o **Testar aviso**) sobem no canto de baixo à direita, acima da barra de tarefas, sem tirar o foco do que você está fazendo
  - não depende mais das notificações do Windows: antes, o balão do ícone podia ficar escondido na central de notificações ou no "Não incomodar"
  - some sozinha depois de alguns segundos e espera enquanto o mouse estiver em cima; clique para abrir (ou atualizar a Ponte), ✕ para fechar
  - até 3 de uma vez, empilhadas; acompanha o tema claro ou escuro do Windows e o zoom da tela
  - em tela cheia, jogo ou apresentação, não sobe nada por cima (fica no registro da Ponte)
- 🔔 **Som de aviso** (o do próprio Windows), que dá para desligar nas configurações da Ponte

## v0.9.7.10
**A Ponte na bandeja ganha avisos, página de configurações e atualização com um clique.** Atualize a extensão e a Ponte.

- 🔔 **Avisos da NeuroTab no ícone da bandeja (opcional, desligado por padrão):** clima e Defesa Civil, atualizações da NeuroTab, lembretes e agenda, contas a pagar e alertas de cotações aparecem perto do relógio, além da notificação do navegador
  - você escolhe quais em Sistema → Apps externos → "Avisos no ícone da bandeja", com o botão **Testar aviso**
  - vai só o título e um texto curto, direto para a Ponte neste computador
- ⚙ **Configurações da Ponte:** página própria (só neste computador), aberta pelo ícone ou pelo botão em Apps externos
  - estado, pausar e retomar, QR do celular, avisos no ícone (com teste), iniciar com o Windows, fechar a bandeja
  - **registro** dos últimos acontecimentos (navegador conectado, página do celular aberta, avisos, atualizações)
- 🆕 **Versão nova da Ponte com "clique aqui para atualizar":** a Ponte na bandeja procura versão nova 2 minutos depois de abrir e a cada 12 horas, e avisa no ícone
  - um clique no aviso (ou em "Atualizar para a …" no menu) baixa a versão nova do GitHub, confere a soma SHA-256 oficial, troca o programa e reabre a bandeja sozinha
  - dá para desligar a procura nas configurações da Ponte
- 🔁 **A bandeja reabre sozinha depois de instalar** uma Ponte nova por cima (antes ela fechava e só voltava ao reiniciar o computador)

## v0.9.7.9
**Finanças mais completas no widget, senha do cofre pelo celular, tour para quem chega e a Ponte na bandeja do Windows. O Bluetooth saiu.** Atualize a extensão, a Ponte e o app no celular.

- 💰 **Widget de Finanças com seções:** resumo do mês, lançamento rápido, saldo das contas, cartões (fatura e limite), gastos por categoria, orçamento, contas a pagar, últimos lançamentos (com a origem: 📱 celular, ✍️ manual, 📄 extrato), últimos 6 meses e previsão do fim do mês
  - você escolhe o que aparece e a ordem pelo **⚙ do widget** ou em Configurações → Nova aba → Finanças
  - o modo discreto (👁) continua escondendo todos os valores
- 🔐 **Senha do cofre pelo app NeuroTab Connect:** com o cofre bloqueado no computador, o app avisa e manda os gastos com a senha
  - dois modos: **só guardar** (as Finanças continuam bloqueadas) ou **desbloquear por um tempo**
  - salvar a senha no celular é opcional, cifrada pelo chip de segurança do Android, com **digital, rosto ou PIN** se você quiser
  - a senha viaja cifrada com o código do QR; depois de 5 erros, o computador recusa por 15 minutos
  - dá para desligar na extensão: Celular → App Android → "Aceitar a senha do cofre enviada pelo app"
- 🧭 **Tour:** na primeira vez, a nova aba e as Configurações mostram o que cada parte faz, com **Pular**, Esc e setas do teclado. Quem já usava recebe só um convite. Para refazer: Sistema → Sobre e créditos
- 🕒 **NeuroTab Ponte na bandeja (Windows, opcional):** ícone perto do relógio, e a página do celular continua ligada **mesmo com o navegador fechado**
  - menu: estado, **Mostrar o QR do celular**, pausar e retomar, **Iniciar com o Windows** (desligado por padrão) e sair
  - liga e desliga em Sistema → Apps externos
- 📶 **Bluetooth removido** da extensão, da Ponte e do app: a ligação com o celular é só pela rede de casa, mais simples e segura. O app não pede mais as permissões de Bluetooth e a Ponte ficou sem dependências externas

## v0.9.7.8
**Bluetooth: diagnóstico passo a passo e consertos na ligação.** Atualize a extensão, a Ponte e o app no celular.

- 🔍 **A página Celular → Bluetooth mostra em que passo a ligação está:**
  - procurando
  - conectando ao celular
  - lendo o serviço da NeuroTab
  - ligando os avisos
  - ligado

  Quando algo falha, aparece a **última tentativa** com o motivo em português (por exemplo: "conectou, mas não leu o serviço da NeuroTab no celular")
- 🖥️ **Ponte:**
  - nenhum passo espera mais para sempre: cada um tem 20 segundos e, se passar, a Ponte desconecta e tenta de novo
  - lê o serviço do celular até 3 vezes (o Windows às vezes erra a primeira)
  - avisa quando o celular usa outro código do QR e quantos aparelhos Bluetooth viu quando não acha a NeuroTab
- 📱 **App NeuroTab Connect:**
  - volta a anunciar depois que uma ligação cai ou falha (antes, o celular "sumia" depois da primeira tentativa)
  - um computador que conecta e não termina em 20 segundos não trava mais o app em "Conectando…"
  - só começa a anunciar depois que o Android registra o serviço
  - mostra o motivo das falhas com palavras, e a linha do Bluetooth atualiza sozinha
  - botão **Testar pelo Bluetooth agora**, que manda um sinal ao computador pelo Bluetooth mesmo com o Wi-Fi funcionando

## v0.9.7.7
**Bluetooth com o app: agora com página própria e diagnóstico.**

- 📶 Nova página **Configurações → Celular → Bluetooth**:
  - a chave **Usar o Bluetooth do computador com o app** (antes escondida no meio da página do App Android)
  - o estado ao vivo: desligado, procurando o celular, ligado ao celular, ou o motivo de não funcionar
  - **Para funcionar**: uma lista conferida na hora, com ✅ e ❌:
    - ligação com o celular ligada
    - NeuroTab Ponte instalada e numa versão com Bluetooth
    - sistema compatível (Windows ou Linux)
    - Bluetooth do computador ligado
    - app com o Bluetooth ligado
  - cada item que falta tem um botão para a página onde se resolve
  - **Como funciona e segurança**: cifrado com o código do QR, sem parear no Windows, alcance de uns 10 metros, fotos e arquivos só pelo Wi-Fi
- 🧹 O estado do Bluetooth não fica mais "preso" depois de desligar ou de a Ponte fechar
- 🔔 **Aviso de versão nova consertado:** ele só comparava os 3 primeiros números da versão, então da 0.9.7.1 em diante não avisava das versões novas de 4 números (quem instala pelo GitHub)

## v0.9.7.6
**Fluxo de dados: o que sai do seu computador, para onde e quando.**

- 🔒 Página nova em Configurações → Privacidade → **Fluxo de dados** (#28):
  - cada recurso que fala com a internet ou com a rede de casa (IA, voz, celular, conta Google, sincronização, clima, cotações, mapas, mídia…) num cartão com **Para onde**, **O que sai** e **Quando**
  - o estado de agora, lido do seu navegador: ligado ou desligado, e quais servidores de IA estão cadastrados (internet ou casa)
  - filtros: Internet, Rede de casa, Só este computador e Desligados
  - **Remover o acesso** direto no cartão e **Configurar** para ir à página do recurso
  - a lista do que **fica só neste computador** (cérebro, Finanças, área de transferência, imagens, Modo Estudante, chaves)
  - **📋 Copiar o relatório**, em texto, para guardar ou mostrar a alguém
- 🌐 **Traduções que não apareciam:** cerca de 1.660 textos em inglês e espanhol, de várias versões recentes (Celular, Finanças, Meta, Bluetooth e outros), estavam num lugar do dicionário que só traduz textos com formatação. Agora aparecem traduzidos, e um teste impede que isso volte a acontecer
- 🧪 Um teste garante que toda permissão nova da extensão venha com a sua explicação no fluxo de dados
- 📝 Ajustes nos documentos: o ROADMAP volta à ordem das versões e não diz mais que o Bluetooth e as ligações estão adiados; o CHANGELOG da 0.9.7.5 diz quando os dados antigos do Open Finance somem (ao abrir as Finanças)

## v0.9.7.5
**O Open Finance sai das Finanças. Os lançamentos chegam agora só de duas formas: você mesmo ou o app no Android.**

- 🏦 A aba **Bancos (Open Finance pelo Meu Pluggy)** foi removida. O plano gratuito da Pluggy é limitado e o serviço depende de mandar os seus dados bancários a uma empresa de fora
- ✍️ Continuam: lançamento manual (também por voz e captura), importação de extratos e faturas (OFX, CSV e PDF, lidos só no navegador), comprovantes nas imagens e o **NeuroTab Connect**, que lança sozinho os gastos e recebimentos das notificações dos bancos no celular
- 🧹 Ao atualizar:
  - o Client ID, o Client Secret e os IDs dos bancos que estavam no cofre são apagados na primeira vez que você abrir as Finanças (com o cofre desbloqueado)
  - a permissão para `api.pluggy.ai` sai da extensão
  - os lançamentos que já tinham vindo do Open Finance ficam onde estão
- 🔢 A versão passa a ter uma fonte só, o `manifest.json`. O `package.json` não guarda mais versão própria (estava parado na 0.7.6) e um teste confere se o site e o CHANGELOG mostram a mesma versão do manifest

## v0.9.7.4
**A IA da Meta (Muse) entra na lista de servidores.**

- 🤖 **Meta (Muse)** em Configurações → IA → Adicionar servidor:
  - o endereço já vem preenchido, e há o link para criar a chave em dev.meta.ai
  - o **Muse Spark** é reconhecido como um modelo que lê imagens (comprovantes, biblioteca de imagens, Analisar)
  - "Carregar modelos" mostra só os modelos que conversam (o Muse Image e o Muse Voice ficam de fora)
- 🔎 A Meta não tem modelo para a busca por significado no cérebro. Para ela, a NeuroTab continua usando outro servidor (Gemini, OpenAI, Ollama…)
- 🛡️ O acesso a `api.meta.ai` é pedido só quando você cadastra a Meta

## v0.9.7.3
**Em teste: o app NeuroTab Connect também se liga ao computador por Bluetooth, para quando o Wi-Fi não alcança.**

- 📶 **Bluetooth com o app (em teste):** quando o celular não alcança o computador pelo Wi-Fi (rede da empresa, roteador que isola os aparelhos, Wi-Fi desligado), as mensagens, as notificações, Responder, Atender e Recusar e os lembretes passam pelo Bluetooth
  - o app tenta o Wi-Fi primeiro e usa o Bluetooth quando o Wi-Fi falha
  - fotos e arquivos esperam o Wi-Fi (o Bluetooth de baixo consumo é lento para eles)
- 🔐 **Seguro:** tudo vai cifrado com o código do QR, e quem não tem o código não lê nem escreve. O nome do celular não é anunciado pelo ar
- ⚙️ **Desligado até você ligar:**
  - na NeuroTab: Configurações → Celular → App Android → "Bluetooth com o app"
  - no app: cartão Computador → "Bluetooth (em teste)"
- 💻 **Por enquanto no Windows e no Linux.** No macOS fica para uma próxima versão
- 🌉 **NeuroTab Ponte 0.9.7.3:** é ela que se conecta ao celular pelo Bluetooth. Atualize a Ponte e o app para usar

## v0.9.7.2
**As notificações e as ligações do celular na NeuroTab: responda, dispense, atenda e recuse pelo computador.**

- 📱 **Widget novo "Celular"**: as notificações dos apps que você escolher no celular (WhatsApp, Telegram, e-mail e outros) aparecem na NeuroTab, com o ícone do app. Em cada uma, dá para:
  - ↩️ **Responder** (quando o app deixa responder pela notificação)
  - ✕ **Dispensar** (some também do celular)
  - 📋 **Copiar** e 🧠 **guardar no Meu cérebro**
- 📞 **Ligações:** quem está ligando aparece no widget e num aviso do computador, com **Atender** e **Recusar**. Durante a ligação, **Encerrar**. A voz fica no celular, no viva-voz quando o Android permitir
- 🔔 **Avisos no computador** quando chega uma notificação do celular, com "Dispensar no celular". Dá para desligar no ⚙️ do widget
- 🔒 **Privacidade:**
  - só os apps que você marcar no celular
  - códigos de verificação e senhas ficam escondidos
  - no computador, o conteúdo fica só até fechar o navegador
  - tudo pela rede local, sem internet
- 📲 **No app NeuroTab Connect:** cartão "Notificações no computador", com a escolha dos apps e a permissão de atender e recusar ligações
- 🌉 **NeuroTab Ponte 0.9.7.2:** leva as notificações para a NeuroTab e os comandos de volta para o celular, que responde em segundos. Atualize a Ponte e o app para usar

## v0.9.7.1
**NeuroTab Connect nos dois sentidos: o computador manda para o celular, a área de transferência vai e volta, e o app ganhou captura rápida, widget e atualização sozinho.**

- 📱 **Enviar para o celular:** botão direito numa página, num link ou num texto → NeuroTab → Mais → "Enviar … para o celular". Chega no app com uma notificação, com os botões Copiar e Abrir
- 📋 **Área de transferência nos dois sentidos:**
  - o app mostra o que você copiou no computador, e um toque copia no celular
  - o botão "Enviar o que copiei aqui" (também no widget) manda para o computador o que você copiou no celular
  - com a opção nova **Colar direto**, isso entra também na área de transferência do sistema, pronto para colar
- ⏰ **Lembretes e agenda no celular:** os lembretes e os avisos da agenda dos próximos 7 dias vão para o app, que os agenda no próprio celular. Eles tocam na hora mesmo com o computador desligado. Dá para desligar em Configurações → Celular → App Android
- ⚡ **Captura rápida no app:** nota, ditado por voz, foto (fotos de comprovantes são reconhecidas nas Finanças) e "copiado", direto para o Meu cérebro
- 🧩 **Widget na tela inicial e atalho no painel rápido:** os quatro botões da captura rápida e o último item do computador (um toque copia)
- 🔄 **O app se atualiza:**
  - avisa quando sai uma versão nova e baixa do GitHub da NeuroTab
  - confere o arquivo antes de instalar
  - o Android pede a sua confirmação
- 🌉 **NeuroTab Ponte 0.9.7.1:** guarda a lista de lembretes para o celular. Atualize a Ponte para os lembretes; o resto funciona com a Ponte anterior

## v0.9.7
**Open Finance nas Finanças: os lançamentos dos seus bancos chegam sozinhos, pelo Meu Pluggy.**

- 🏦 **Aba Bancos nas Finanças:** conecte os seus bancos no **Meu Pluggy** (gratuito, para uso pessoal), crie uma aplicação de desenvolvimento no painel da Pluggy e cole o *Client ID*, o *Client Secret* e os IDs dos bancos. Um guia passo a passo está na própria aba
- 🔐 **Sem chave nossa e sem servidor no meio:** a NeuroTab fala direto com a Pluggy, com as **suas** credenciais. O *Client Secret* só é guardado com o **cofre** das Finanças ligado, cifrado neste computador. Ele nunca entra no backup comum e é apagado se o cofre for desligado
- 🔗 **Cada conta no lugar certo:** contas correntes e cartões aparecem com o saldo do banco; você escolhe para qual conta ou cartão da NeuroTab vai cada uma (a NeuroTab sugere pelo nome), ou marca "Não importar"
- 👀 **Mesma prévia da importação:**
  - categorias sugeridas pelas suas regras e, quando não há regra, pela categoria do banco
  - repetidos desmarcados e nada importado duas vezes
  - parcelas do cartão reconhecidas
  - nome de quem recebeu ou mandou o Pix, e o meio de pagamento na observação
  - **Desfazer** a qualquer momento
- 🧾 **Sem bagunça:** lançamentos pendentes esperam até serem confirmados pelo banco, e o pagamento da fatura não entra de novo pelo cartão (ele já sai pela conta)
- 🔄 **Uma vez por dia, sozinho (opcional):** com as Finanças abertas e desbloqueadas, a NeuroTab busca as novidades e mostra um aviso para você revisar antes de lançar. Também dá para tocar em "Sincronizar agora"
- 🛡️ O acesso a `api.pluggy.ai` é uma permissão opcional, pedida só quando você salva as credenciais

## v0.9.6.3
**O cérebro reconhece comprovantes nas imagens e pergunta se lança nas Finanças.**

- 📄 **Comprovantes nas imagens:** quando uma imagem lida pelo cérebro parece um comprovante, a NeuroTab pergunta *"Lançar nas Finanças?"*. Vale para print, foto, imagem que chegou do celular ou foi salva de uma página, e reconhece:
  - Pix e transferências enviados ou recebidos
  - boletos
  - compras no cartão
  - cupons fiscais
- 📝 **Formulário já preenchido**, com a imagem ao lado: valor, data, **de quem** e **para quem**, descrição, categoria sugerida, conta ou cartão e uma observação com o meio de pagamento e o ID da transação. É só conferir e lançar
- 🔁 **Pagou ou recebeu?** Quando o comprovante não diz (por exemplo, o comprovante que um paciente ou cliente manda), a NeuroTab pergunta, e **aprende o seu nome** para decidir sozinha nas próximas. Também dá para escrever os seus nomes em Configurações → Finanças
- ♻️ **Sem lançar duas vezes:** avisa quando o mesmo valor já foi lançado em datas próximas, por exemplo, porque veio da notificação do banco no celular
- ✨ **Conferir com a IA (opcional):** com uma IA com visão configurada, um botão lê o comprovante de novo pela IA. Se a IA for de um serviço na internet, a imagem só é enviada depois de você autorizar
- 🔍 Onde a pergunta aparece:
  - na nova aba, assim que a imagem é lida
  - no **NeuroPilot**, até você decidir (regra nova, que pode ser desligada)
  - num aviso no topo das **Finanças**
  - na janela **Analisar imagem**
- 🗂️ As imagens já lidas antes desta versão também são conferidas, só pelo texto já lido, sem ler a imagem de novo
- 🔒 A leitura é feita **neste computador**. Nada vai para a internet sem você pedir
- 🏷️ No cérebro, o comprovante ganha a etiqueta `comprovante`
- 🌐 Tudo em português, inglês e espanhol. **Não precisa atualizar a Ponte nem o app**

## v0.9.6.2
**A Ponte atualiza de verdade, e o app ganha leitor de QR e visual novo.**

- 🔌 **NeuroTab Ponte:** a versão nova agora instala por cima da antiga. Antes, no Windows, a troca falhava porque o navegador mantinha a Ponte antiga aberta. Agora o instalador troca o arquivo mesmo com ela em uso e fecha a antiga, e a NeuroTab passa para a nova sozinha em até 1 minuto
- 📷 **App Android: leitor de QR.** Toque em "Escanear o QR do computador" e aponte para o QR de Configurações → Celular. A câmera abre pelo leitor do Google Play services, sem o app pedir permissão de câmera. Colar o link continua como alternativa
- 🎨 **App Android com visual novo**, em Material 3:
  - topo com as cores da NeuroTab e o status da ligação
  - cartões para o Computador, os Gastos e recebimentos, a Fila e o Compartilhar
  - tema escuro automático
  - escolha dos bancos com busca e ícones dos apps
  - painel de baixo para escolher entre Meu cérebro e área de transferência ao compartilhar
- 📦 O APK ficou menor, com o código otimizado pelo R8

## v0.9.6.1
**Ajustes: instalar o app Android apesar do Play Protect e GitHub Sponsors.**

- 📲 **App Android:** em Configurações → Celular → App Android, na página do celular e no site, um passo a passo para quando o Android mostra *"O app foi bloqueado para proteger seu dispositivo"*. No Brasil, o Play Protect bloqueia APKs baixados fora da Play Store que pedem acesso às notificações. O jeito é desligar por um momento a verificação do Play Protect, instalar e ligar de novo. O passo a passo também cobre a *Configuração restrita* do Android. A publicação na Play Store fica para depois
- 📲 **APK novo:** mira o Android 16; mostra um aviso antes de pedir o acesso às notificações, e sem esse aceite não lê nenhuma notificação; tem ícone mais nítido e telas que respeitam as barras do sistema
- 💜 **GitHub Sponsors** na aba ❤ Apoie, junto com Pix, Ko-fi e PayPal (#113)
- 🗺️ Roadmap: as partes 2 e 3 do NeuroTab Connect (central de notificações, Bluetooth e ligações) passam para depois da 1.0

## v0.9.6
**NeuroTab Connect: o app Android que liga o celular à NeuroTab pela rede local.**

- 📲 **App NeuroTab Connect para Android** (APK no GitHub, em Configurações → Celular → App Android, com QR para baixar). Liga à NeuroTab Ponte pelo Wi-Fi, com o mesmo código do QR e a senha opcional, que não passa pela rede. Nada vai para a internet
- 🔗 **Ligar em um toque:** na página do celular, no Android, o botão "Ligar o app a este computador" abre o app já configurado
- 📤 **Compartilhar → NeuroTab** em qualquer app, inclusive o WhatsApp:
  - textos e links vão para o **Meu cérebro** (nota ou página) ou para a **área de transferência**, você escolhe na hora
  - fotos, vídeos, áudios e documentos vão inteiros para `Downloads/NeuroTab/Do celular`
  - **fila offline:** fora de casa ou com o computador desligado, fica tudo guardado no celular e vai sozinho quando der
- 💳 **Gastos e recebimentos dos bancos nas Finanças:** o app lê as notificações dos apps de banco que você marcar (os bancos instalados já vêm sugeridos) e manda só as que têm um valor em reais. A NeuroTab entende:
  - compras no cartão de crédito e no débito, Pix enviado e recebido, transferências, boletos, saques e estornos
  - **mais de 40 bancos e carteiras:** Nubank, Itaú, Bradesco, Banco do Brasil, Caixa, Santander, Inter, C6, Mercado Pago, PicPay, PagBank, Neon, Next, BTG, XP, Original, Pan, Digio, Will, Agibank, BMG, Safra, Sicoob, Sicredi, Banrisul, BRB e outros, mais um leitor genérico para os demais
  - quem pagou ou recebeu, o final do cartão, parcelas ("em 3x") e a categoria (iFood → Alimentação)
  - ignora o que não é gasto já feito: compras recusadas, fatura fechada, Pix agendado, códigos, ofertas e cobranças
- 🏦 **Na conta certa:** cada banco vai para a conta ou o cartão que você escolher. No automático, a NeuroTab procura pelo nome do banco ou pelo final do cartão
- ♻️ **Sem duplicar:** a mesma notificação reenviada, ou o mesmo gasto já lançado à mão ou importado, não entra de novo
- 🔒 **Cofre das Finanças:** com o cofre bloqueado, nada é lançado; o celular guarda e manda depois
- 🔔 Aviso opcional no computador a cada lançamento, e a lista do que chegou nesta sessão em Configurações → Celular → App Android
- 🔌 **Atualize a NeuroTab Ponte** (Configurações → Celular) para usar o app
- 🌐 Tudo em português, inglês e espanhol; política de privacidade e documentação atualizadas

## v0.9.5
**Modo Estudante: estude com projetos, flashcards, questões, simulados, glossário, mapa mental e cronograma, com ou sem IA.**

- 🎓 **Página do Modo Estudante** (Configurações → Nova aba → Modo Estudante, ou o widget novo): projetos (com ícone e data da prova) e tópicos numa barra lateral, com uma visão geral do dia
- 📎 **Fontes ligadas:** cada tópico liga notas, páginas e fontes do cérebro. Elas abrem ali mesmo e alimentam a IA quando você pede
- 📝 **Resumo e anotações** por tópico, salvos sozinhos. Linhas "pergunta :: resposta" viram flashcards com um clique
- 🃏 **Flashcards com revisão espaçada (SM-2):** adicionar um por um ou vários de uma vez (colados de planilha também), editar, pausar. A revisão mostra a frente, a resposta e quando cada botão (Errei, Difícil, Bom, Fácil) vai trazer o card de volta. Teclado: espaço e 1 a 4. O que você errou volta no fim da fila do dia
- ❓ **Questionários** com múltipla escolha, verdadeiro ou falso e questões abertas, explicação depois de responder e histórico de resultados
- 📝 **Simulado:** sorteia questões dos tópicos escolhidos (e, se quiser, dos flashcards). As abertas são corrigidas por palavras-chave, por você ("Acertei"/"Errei") ou pela IA
- 📖 **Glossário** por tópico, que vira flashcards com um clique
- 🗺️ **Mapa mental** desenhado a partir de um esboço com recuo, com download em SVG
- 📈 **Progresso e cronograma:** dias seguidos, meta de cards por dia, cards aprendidos, acertos dos últimos 30 dias, média dos simulados, gráfico de 14 dias e progresso por tópico. O cronograma recebe itens à mão ou é montado sozinho até a data da prova
- ✨ **IA opcional, sempre com a fonte:** gera cards, questões, glossário e mapa a partir das fontes ligadas. Cada item mostra de qual fonte veio e aparece com ⚠️ quando a fonte não sustenta bem. O **tutor** faz uma pergunta por vez, corrige a sua resposta e explica, e a pergunta pode virar card. Sem IA, a prática usa os seus próprios cards e questões
- 🎓 **Widget "Estudar hoje":** cards para revisar, meta do dia, dias seguidos, próxima prova e o item do cronograma de hoje
- 🧭 **NeuroPilot:** nova regra de estudos (revisões do dia, cronograma atrasado e prova chegando), que pode ser desligada
- 🗣️ **Voz:** "abrir o modo estudante", "revisar os flashcards", "fazer um simulado"
- 💾 **Backup:** os estudos entram no backup e voltam na importação (substituir ou juntar, sem duplicar)
- 🌐 Tudo em português, inglês e espanhol

## v0.9.4.3
**33 temas novos com papel de parede e boas-vindas com "Montar meu layout".**

- 🎨 **33 temas de paleta** (Aparência → Tema), escuros e claros, separados por seção:
  - Sunset, Sky, Amber, Neon, Orchid, Horizon, Ember, Ultraviolet, Tangerine, Peach, Blush, Nebula
  - Forest, Oceanic, Cyberpunk, Desert, Mint, Midnight, Lava, Cotton, Royal, Grape, Steel, Sunrise
  - Deep Sea, Berry Smoothie, Earthy, Neon Night, Pastel Dream, Toxic, Rose Gold, Monochrome, Cyber Lime

  Cada um nasce das 4 cores da paleta, com o contraste do texto e dos botões conferido. O Editor visual continua funcionando por cima
- 🖼️ **Papel de parede do tema (opcional):** cada tema, inclusive os 3 clássicos, tem um fundo que combina com ele. Os fundos já vêm com a extensão (36 imagens, menos de 0,5 MB no total) e nada é baixado
- 👋 **Boas-vindas na primeira vez:** uma tela que apresenta a NeuroTab e oferece **"Montar meu layout"**, com 10 perguntas de marcar:
  - usos e visual
  - cor e fundo
  - quanto mostrar e o que fica no topo
  - atalhos, IA, sugestões e espaçamento

  A página já mostra o tema enquanto você escolhe. No fim, **✨ Gerar meu layout** define tema, fundo, widgets, topo, atalhos e NeuroPilot, com **desfazer**
- 🧠 **Preferências no cérebro:** as respostas ficam na nota "Minhas preferências de layout". Em Aparência → Layout dá para responder de novo ou **🔄 atualizar com as preferências guardadas**, e por voz basta dizer **"atualize meu layout"**

## v0.9.4.2
**Importar favoritos do navegador, restaurar ao original e ajustes nas Configurações.**

- ⭐ **Importar favoritos** (Configurações → Nova aba → Atalhos): direto do navegador, com a permissão pedida só na hora, ou de um arquivo .html exportado (Chrome, Edge, Firefox, Safari). Escolha as pastas e como organizar:
  - 🧠 **distribuir pelas categorias com IA** (vão só o título e o domínio)
  - 🗂️ **pelos sites conhecidos**, sem IA
  - 📁 **mantendo as pastas como grupos**
  - ⭐ **tudo num grupo próprio**, "Favoritos do navegador"

  Repetidos ficam de fora. Há prévia por grupo, e "↩ Desfazer" remove o que foi importado
- ↺ **Restaurar ao original** (Configurações → Sistema):
  - **restaurar só as configurações**, mantendo atalhos, notas, Finanças, mídia, idioma e, se quiser, as chaves. Dá para desfazer
  - **apagar tudo e começar do zero**, com confirmação e backup baixado antes. A sincronização com outros aparelhos não é apagada
- 🧭 **Menu das Configurações:** clicar numa categoria já abre a primeira opção dela
- 🧲 **"⬆ Levar para a dock"** agora leva até as opções da dock e avisa se ela está desligada

## v0.9.4.1
**Atalhos organizados por categoria, ícones dos grupos por tema e caixas de texto que combinam com o papel de parede.**

- 🗂️ **Troque o ícone de cada grupo nas Configurações** (Nova aba → Atalhos → Ícones dos grupos), escolhendo entre **11 coleções por tema**: Essenciais, Trabalho, Estudos, Finanças e compras, Saúde e bem-estar, Casa e família, Lazer e mídia, Tecnologia, Viagem e lugares, Comunicação e notícias, Natureza. Também dá para buscar ou digitar qualquer emoji
- ✏️ **Estilo dos ícones:** emoji colorido, traço (linhas finas), traço na cor de destaque ou emoji monocromático. Vale na barra de grupos e na dock
- 🪄 **Sugerir pelo nome:** a NeuroTab propõe o ícone que combina com cada grupo, sem IA. Grupos novos já ganham o ícone que combina com o nome
- ✨ **Escolher com IA (opcional):** vão só os nomes dos grupos e os títulos dos atalhos, nunca os endereços. Nas duas formas, você vê a prévia e escolhe o que trocar
- 🧠 **Organizar atalhos por categoria** (Nova aba → Atalhos): cada atalho vai para o grupo da sua categoria (E-mail, Redes sociais, Trabalho, Compras, Finanças…), e os grupos que faltarem são criados com ícone. Funciona **com IA (opcional)**, que recebe só o título e o domínio de cada atalho, ou **sem IA**, pelos sites conhecidos. Antes de mudar, aparece uma prévia: você desmarca o que não quiser e pode apagar os grupos que ficarem vazios. Dá para **desfazer** depois
- 🔍 **Caixas de texto que combinam com o fundo:** em widgets e barras translúcidas, os campos pegam um pouco da cor do papel de parede e escolhem letra clara ou escura pelo que aparece atrás deles. Em widgets quase sem fundo, o texto do widget também se ajusta. Dá para desligar em Aparência

## v0.9.4
**NeuroPilot: sugestões do que pede atenção, calculadas no seu computador, sem IA.**

- 🧭 **Widget novo "Sugestões"** (＋ Widget → Meu dia). Ele avisa sobre:
  - ⚠️ tarefas e lembretes atrasados
  - ⏰ prazos de hoje e do dia seguinte
  - 🧾 contas a pagar vencendo
  - 📊 orçamento perto do limite ou estourado
  - 🕓 tarefas sem data
  - 🗂️ notas, ideias e fontes paradas há 30 dias
- 💡 **Cada sugestão explica de onde veio e por quê**, com quatro ações: **Abrir** · **Adiar** (1 hora, amanhã às 9h ou uma semana) · **Dispensar** · **Não sugerir mais isso**. Se o prazo de uma tarefa mudar, a sugestão volta
- 🔴 **Selo no 🧩** com quantas sugestões há, em vermelho quando alguma é urgente
- ⚙️ **Configurações → Nova aba → NeuroPilot:** escolha as regras, a antecedência dos prazos (12 horas a 3 dias), quando um item conta como parado e o selo. Também dá para voltar a sugerir o que foi silenciado
- 🔔 **Notificação do urgente (opcional, desligada por padrão):** no máximo uma por dia, só com o que venceu ou passou do limite
- 🔒 **Privacidade:** tudo fica neste computador. O histórico guarda só a regra, a ação e quando, nunca o conteúdo. Com o cofre das Finanças bloqueado, contas e orçamento ficam de fora

## v0.9.3.14
**Widgets com as mesmas opções de fundo e cor da dock.**

- 🎨 **Fundo dos widgets como o da dock:** em Aparência → Layout → Fundo dos widgets, escolha vidro (desfocado), sólido ou sem fundo, a opacidade, uma cor própria e borda/sombra. Desligado, continua valendo o "Estilo dos widgets" do Editor visual
- 🖌️ **Cor própria também na dock** (Modo Clean → Dock de atalhos). Com uma cor clara ou escura, o texto, os campos e os botões se ajustam para continuar legíveis
- 🔁 **Copiar entre dock e widgets:** "Igual à dock" e "Levar para a dock" deixam os dois com o mesmo visual num clique

## v0.9.3.13
**Pasta da dock com o mesmo fundo, janela larga e clima do relógio do seu jeito.**

- 🪟 **A pasta aberta na dock usa o mesmo fundo da dock:** vidro, sólido ou sem fundo, com a mesma opacidade e a mesma borda
- 📂 **Nova forma de abrir uma pasta: "Janela larga"**, do tamanho da dock (no mínimo 420 px), com ícones grandes em grade. Fica em Modo Clean → Dock de atalhos → Ao abrir uma pasta, junto de "Lista (leque)" e "Painel em grade"
- 🌡️ **Escolha o que o clima mostra ao lado do relógio:** ícone, temperatura, máxima e mínima, sensação térmica, chance de chuva, umidade, vento, índice UV, nascer e pôr do sol, fase da Lua e um ⚠️ quando há alerta da Defesa Civil ativo (em Relógio e clima)
- 🌍 **As outras cidades mostram as mesmas informações**, ou só ícone e temperatura, se preferir

## v0.9.3.12
**Ajustes de layout: canto organizado e dock mais esperta.**

- 🧱 **Canto inferior direito numa coluna só:** de cima para baixo ficam 🧩 Organizar widgets, ⚙ Configurações, 📋 reunião, 💬 conversa e 🎙 voz, um logo acima do outro. Nada fica em cima do botão de voz, e o crédito da foto do dia fica logo acima da coluna
- 🫥 **Dock com opção "Desaparecer":** some de todo, sem a faixa, e aparece quando o mouse passa na borda. Continua existindo "Esconder sozinha", que deixa uma faixa fina
- 🌫️ **Dock esmaecida por cima dos widgets:** no modo normal, quando a dock fica sobre um widget ela fica transparente, e volta ao normal ao passar o mouse
- ⬇️ **Dock encostada na borda quando a barra de grupos está oculta ou desativada:** ela não guarda mais o espaço da barra que não aparece, e deixa livre a faixa da coluna do canto
- 📱 Em tela estreita, os botões do canto ficam menores e discretos até o toque. No Modo Clean somem ⚙ e 🧩 do canto, porque ele já tem a própria engrenagem e organizar widgets não se aplica

## v0.9.3.11
**Botões no canto e barra de grupos opcional.**

- ⚙🧩 **Configurações e Organizar widgets no canto inferior direito**, ao lado do botão de voz, fora da barra de grupos
- 👁️ **Escolha quais botões do canto aparecem:** Configurações, Organizar widgets, crédito da foto do dia (Bing/NASA) e comando de voz (em Aparência → Layout → Botões do canto). Se esconder ⚙ ou 🧩, eles voltam para a barra de grupos, para não sumirem
- 🚫 **Barra de grupos desativável:** nova opção "Desativada" em Exibição da barra. Combina com a dock de atalhos no modo normal
- ⌨️ **Ctrl+,** abre as Configurações (muda em Sistema → Teclado)
- A barra de "Organizando" não cobre mais os botões do canto

## v0.9.3.10
**Dock de atalhos também no modo normal e sem tremida.**

- 🧲 **Dock no modo normal:** em Configurações → Modo Clean → Dock de atalhos, ligue "Mostrar também no modo normal". É a mesma dock, com as mesmas opções (grupos, posição, tamanho, fundo…). Ela fica longe da barra de grupos quando as duas estão na mesma borda e reserva espaço no fim da página
- 🫨 **Sem tremida:** o efeito de aumentar o ícone sob o mouse fazia a dock "tremer" ao passar pelos atalhos. Agora o aumento é calculado pela posição fixa de cada ícone, fica mais suave e não mexe a barra

## v0.9.3.9
**Clima completo com alertas da Defesa Civil, texto que se adapta ao fundo e dock de atalhos no Modo Clean.**

- 🌤️ **Widget Clima completo** (o resumo no relógio continua igual):
  - Agora: sensação, umidade, vento com direção e rajadas, índice UV, pressão, visibilidade, nuvens e ponto de orvalho
  - **Hora a hora:** gráfico das próximas 24 horas (48 na tela cheia) com temperatura e chance de chuva
  - **14 dias:** máxima e mínima numa barra, chance de chuva e milímetros, e vento
  - **☀️ Sol:** nascer, pôr, duração do dia (e quanto muda amanhã), hora dourada e posição do Sol no céu
  - **🌙 Lua:** fase com desenho (como se vê do hemisfério da sua cidade), % iluminada e as próximas fases, com data e hora, calculadas aqui com precisão de minutos
  - **Qualidade do ar** (opcional): índice europeu, PM2,5, PM10, ozônio e NO₂ (e pólen, onde houver)
  - **⤢ Tela cheia** com tudo e atualização manual
- ⚠️ **Alertas oficiais da Defesa Civil e do INMET** (opcional): os mesmos alertas do SMS 40199 e do WhatsApp, pelo feed público da Defesa Civil (IDAP), e os avisos meteorológicos do INMET. Aparecem no Clima e como notificação, uma vez cada, a partir do nível que você escolher. Nada sobre você é enviado: a lista é nacional e o filtro pela sua cidade é feito no seu computador. Não substitui o SMS nem o alerta do celular
- 🔤 **Texto que se adapta ao papel de parede:** relógio, saudação e Modo Clean ficam com letra clara ou escura conforme a parte da imagem atrás deles, inclusive nos slides. Em Aparência → Imagem de fundo dá para forçar letra clara ou escura
- 🧲 **Dock de atalhos no Modo Clean:** seus grupos de atalhos viram pastas numa barra (como no macOS), com leque ou painel ao abrir. Dá para escolher os grupos e a ordem, deixar um grupo com os atalhos soltos, a posição (embaixo, em cima, lados), o alinhamento, esconder sozinha, tamanho, espaçamento, fundo, opacidade, borda, efeito de aumentar e nomes. Tem prévia nas Configurações e "restaurar o padrão"
- 🛡️ **Google (#92):** quando o Google responde "ocupado", a agenda e a sincronização esperam cada vez mais antes de tentar de novo (até 4 h) e voltam ao normal no primeiro sucesso. Um teste garante que dados das contas Google nunca entram num pedido à IA
- 📄 Política de privacidade atualizada (pt, en, es)

## v0.9.3.8
**Calculadora completa: com teclado, científica, financeira, gráficos e um modo livre em que você descreve o problema.**

- 🧮 **Teclado de calculadora** (números, operações, %, √, potência, ±, ⌫) em cima da linha de texto de sempre: dá para clicar ou digitar
- 🔬 **Científica:** seno, cosseno e tangente (e inversas e hiperbólicas) em graus, radianos ou grados; log, ln, potências e raízes; n!, arranjos e combinações; memória (M+, M−, MR, MC) e Ans; **números complexos** (2+3i), **matrizes** ([1,2;3,4], det, inv, transposta), funções e variáveis (f(x) = x² e depois f(3)), unidades (5 km to mi) e constantes físicas. Sub-abas de **estatística** (média, mediana, moda, desvio padrão, quartis) e **bases** (decimal, hexadecimal, octal, binário). Aceita vírgula decimal e sen/tg/raiz
- 💰 **Financeira:** valor do dinheiro no tempo no estilo da **HP 12C** (resolve n, i, PV, PMT ou FV), **financiamento SAC e Price** com tabela completa e exportação CSV, juros simples e compostos, conversão de taxas, **VPL, TIR e payback**, desconto de títulos, preço por markup ou margem e inflação com taxa real
- 📈 **Gráficos:** várias funções ao mesmo tempo, **polares** (r = 1 + cos θ), **paramétricas** ((cos t, sin t)) e **dados colados** de uma planilha, com reta de ajuste. Mostra raízes, máximos e mínimos e intersecções; zoom com a roda do mouse, arrastar para mover. **Exporta em PNG, SVG e CSV**
- 🧠 **Livre:** descreva o problema ("financiamento de 300 mil em 30 anos a 10% ao ano pelo SAC") e a sua IA **monta** as contas, passo a passo; quem **calcula** é a calculadora, no seu computador. Sem IA configurada, a aba mostra um aviso
- ❤️ **Saúde** virou aba fixa (IMC, taxa metabólica, gasto energético e água)
- ⤢ **Tela cheia:** a Calculadora abre numa página própria, com mais espaço para teclado, tabelas e gráficos
- Por dentro: o motor é o **math.js**, que vem dentro da extensão (nada é baixado). O histórico da científica entra na limpeza de "Históricos" do Armazenamento

## v0.9.3.7
**Detalhes: seleção mais rápida e limpeza de uma vez.**

- ☑️ **Caixinha de seleção sempre à esquerda** de cada item no Meu cérebro, Lembretes e tarefas, Área de transferência, Agenda (lista, compromissos da agenda própria) e Biblioteca de mídias. Não precisa mais apertar ☑ antes: marcou um, a barra de ações aparece; desmarcou tudo, ela some. As caixinhas ficam discretas até você passar o mouse
- 🖱️ Sem nada marcado, clicar no item abre (ou copia) como sempre; com algo marcado, o clique marca, e Shift marca um intervalo
- ✅ Nos Lembretes, a caixinha de seleção fica antes da de concluir, com cores diferentes
- 🧹 **Limpar tudo agora** em Configurações → Armazenamento: uma janela com tudo o que dá para limpar e quanto cada um ocupa. Já vêm marcados só os descartáveis (lixeira, caches, imagens abertas só para análise, cópia da última atualização); históricos, índice da busca, fotos dos slides e áudios de reuniões ficam desmarcados

## v0.9.3.6
**Ajustes pedidos pela Chrome Web Store: pesquisa pelo buscador do navegador e leitor de texto 100% no pacote.**

- 🔎 **As pesquisas na internet usam o buscador padrão do seu navegador** (barra da nova aba, comandos de voz e "Pesquisar" no botão direito). A NeuroTab não escolhe mais o buscador: para trocar entre Google, Bing, DuckDuckGo etc., use as configurações do próprio navegador. A opção "Buscador padrão" das Configurações saiu; "Pesquisas em nova aba" continua valendo
- 🔤 **Leitor de texto em imagens sem código de fora:** o motor (Tesseract.js) já vinha no pacote, mas o código copiado ainda citava endereços de CDN que a NeuroTab nunca usava. Foram removidos. Só o **pacote do idioma** (dados, não código) é baixado uma vez, agora do repositório público de dados do Tesseract.js no **GitHub**, em vez do jsDelivr
- 🔐 Nova permissão **"search"** (sem aviso na instalação), usada só para entregar a pesquisa ao buscador do navegador
- 📄 Política de privacidade atualizada (pt, en, es)

## v0.9.3.5
**Layout travado e uma galeria de widgets de verdade.**

- 🔒 **Travar o layout**, na barra de organizar (🧩):
  - Com o layout travado, nada se move, arrasta ou muda de tamanho sem querer, nem no modo Livre. Somem as alças e os botões de tamanho e de remover
  - Os widgets continuam funcionando normalmente: escrever, marcar, abrir, minimizar
  - Um 🔒 no botão 🧩 mostra que está travado; destrava na própria barra, com um clique
  - Vale **por layout salvo**: o "Trabalho" pode ficar travado e o "Casa" solto
- ➕ **Galeria nova do ＋ Widget**:
  - **Busca** por nome, para que serve, categoria ou palavras ("pomodoro", "gmail", "cotações"); Enter adiciona o primeiro
  - **Categorias:** Meu dia, Conhecimento, Informação, Ferramentas e Bem-estar e finanças, mais "Na tela"
  - **Cartões** com ícone, descrição, uma **prévia** do que aparece e **o que o widget precisa** (permissão, conta, IA ou internet). Nada é pedido só por adicionar
  - Mostra o que **já está na tela**, com **Remover** ali mesmo
  - Uma coluna no celular, sem ocupar a tela toda no computador

## v0.9.3.4
**Selecionar vários: excluir, organizar e analisar de uma vez, com lixeira em tudo.**

- ☑ **Selecionar** em todas as listas: Meu cérebro, lembretes e tarefas, área de transferência, agenda própria, Biblioteca de mídias, atalhos (Configurações → Atalhos) e Finanças
  - **Shift+clique** marca um intervalo; **Esc** ou **Cancelar** sai sem mudar nada
  - "**Selecionar os N visíveis**" pega só o que o filtro e a busca mostram. O que ficou escondido sai da seleção, para nada sumir sem você ver
  - Excluir pede confirmação com o número. Se algo falhar, a mensagem diz quantos deram certo, o motivo e oferece **Tentar de novo**
- 🧩 **Ações de cada lista:** concluir, reabrir e "para amanhã" (lembretes); fixar, tag, mover para um projeto e baixar em Markdown (Meu cérebro); fixar, mandar para o celular e juntar numa nota (área de transferência); salvar e mandar para o celular (mídias); mover de grupo (atalhos); mudar a categoria (Finanças)
- 🧠 **Analisar com o cérebro:** os selecionados vão para a IA para **resumir**, achar **temas e ligações**, listar **o que fazer** ou responder **uma pergunta**, citando [1], [2]. Só eles vão, e só quando você clica. O resultado pode virar nota
- 🗑 **Lixeira de 30 dias em todos os módulos**, com Desfazer na hora:
  - Imagens da biblioteca, área de transferência (segue o prazo do histórico), agenda, atalhos, Do celular e Finanças (dentro do cofre) ganharam lixeira, como o Meu cérebro já tinha
  - Nova página **Configurações → Lixeira** com todas num lugar só: restaurar ou apagar de vez, um por um ou vários
  - Aba **🗑 Lixeira** na Biblioteca de mídias e nas Finanças
- 📄 Política de privacidade atualizada (a análise e a lixeira)

## v0.9.3.3
**Celular só pela rede local: mais privacidade, menos caminhos.**

- 🔒 **Nuvem, ntfy e Telegram saíram do compartilhamento.** A área de transferência e as mídias vão para o celular só pelo Wi-Fi da sua casa ou do trabalho, pela NeuroTab Ponte. Nada passa por servidores de terceiros
- 📱 **Nova seção Configurações → Celular**, com três abas:
  - **Automático:** ligar a página do celular, o QR code na própria tela (com o endereço recomendado e os outros para escolher), o que o celular vê (área de transferência e mídias) e as regras de sempre
  - **Manual:** escolher o endereço e a porta à mão e **trocar o código de acesso**, que desconecta na hora os celulares que leram o QR antigo
  - **Senha (opcional, desligada por padrão):** o celular pede uma senha além do QR. A senha **nunca é guardada nem passa pela rede**: o celular prova que sabe sem enviá-la. Depois de 5 tentativas erradas, espera 5 minutos. Dá para "Lembrar neste celular"
- 📤 O botão 📤 do widget Área de transferência mostra o QR (com a Ponte ligada) ou abre a seção Celular
- 🧹 **Para quem usava nuvem, ntfy ou Telegram:** esses caminhos foram desligados, os tokens e chaves apagados do computador, as permissões desses sites devolvidas, e os arquivos que a NeuroTab deixou no seu Google Drive são apagados sozinhos. Um aviso aparece uma vez
- 🌐 A página do celular no site (`/cola/`) saiu
- 📄 Política de privacidade, site e documentação atualizados
- 🔌 **Atualize a NeuroTab Ponte** para usar a senha e o endereço manual. Com a senha ligada e a Ponte antiga, a página do celular não abre (melhor do que abrir sem a senha)

## v0.9.3.2
**Mídias nos seus aparelhos: fotos, vídeos e áudios entre o computador e o celular, como a área de transferência.**

- 📎 **Aba Mídias na página do celular** (rede local): o celular vê sozinho as **20 mídias mais recentes** da Biblioteca de mídias, com miniatura, título, resumo e origem. Abra a imagem, ouça o áudio e assista ao vídeo **sem baixar tudo antes**, ou baixe com ⬇️
- 📤 **Mandar para o celular:** botão em cada imagem e post da Biblioteca de mídias e na janela do item Mídia. Pela internet vai só o que você manda:
  - ☁️ **Nuvem** (Google Drive, pasta oculta): cifrado com a senha da sincronização, até **25 MB** e apagado depois de **7 dias** (os dois você muda em Área de transferência → 📤)
  - 🔔 **ntfy:** anexo cifrado com a chave do QR, até 15 MB (o ntfy.sh guarda por 3 horas)
  - ✈️ **Telegram:** até 50 MB (o Telegram lê o conteúdo)
  - Maior que o limite: vai só o **link e o resumo**
- 📥 **Do celular para o computador:** foto, vídeo ou áudio da galeria ou da câmera. Pela rede local vai **inteiro** (até 500 MB) para **Downloads/NeuroTab/Do celular**, sem nunca sobrescrever; pela nuvem ou ntfy também funciona. As **fotos entram na biblioteca** de imagens, e tudo aparece na nova aba **📥 Do celular** da Biblioteca de mídias
- 🔒 **Segurança:** a Ponte só entrega arquivos que a extensão indicou, só dentro de Downloads, nunca lista pastas, recusa `..` e exige o código de acesso. A cifra é a mesma da área de transferência
- 📱 Páginas do celular com a versão antiga mostram as mídias como texto com o link: nada quebra
- 📄 Política de privacidade e site atualizados; detalhes técnicos em `docs/dev/AREA-DE-TRANSFERENCIA.md`
- 🔌 **Atualize a NeuroTab Ponte** para ter a aba Mídias e o envio do celular pela rede local

## v0.9.3.1
**Biblioteca de mídias: imagens, posts e vídeos numa tela só, com mais sites, fotos e só o áudio.**

- 🎞️ **Biblioteca de mídias** (nova página): imagens da biblioteca, posts e vídeos salvos e o que já foi baixado, com abas **Tudo · Imagens · Posts e vídeos · No computador**, busca por título, legenda, resumo ou site e filtro por categoria
  - Salve imagens da biblioteca no computador, uma ou várias de uma vez; baixe vídeo, áudio ou fotos de cada post; mostre na pasta; mande para a lixeira com confirmação
  - Abre pelo widget Biblioteca de imagens (🎞️ Biblioteca completa), pela janela de um item Mídia e por Configurações → Mídia
- 🖼 **Fotos do post:** baixe as fotos (e carrosséis) do **Instagram, TikTok e X** pelo próprio navegador, na resolução original, sem instalar nada — ideia adaptada do [Kora](https://github.com/Joaovitor12j/kora) (Joao V Santos, MIT)
- 🎧 **Só o áudio:** de vídeos e do SoundCloud, pela NeuroTab Ponte, em **MP3**, **M4A** ou no formato original do site
- 🌐 **Mais sites:** além de Instagram, TikTok e X, vídeos do **Reddit, Facebook, Threads, Bluesky, Vimeo, Dailymotion, Twitch, Kwai, Pinterest, LinkedIn e Rumble** (pela Ponte), e links diretos para arquivos (.mp4, .mp3, .jpg…) em qualquer site, pelo navegador
  - Tabela dos sites compatíveis em Configurações → Mídia. **YouTube continua de fora** (regra das lojas) e serviços com **DRM** (Netflix, Spotify, Globoplay…) são recusados com aviso claro
- 📁 **Uma pasta para cada tipo:** vídeos, imagens e áudios, cada um na sua pasta dentro de Downloads (com subpasta por categoria, se quiser). Nome repetido não apaga nada: o arquivo novo ganha um número
- 📄 Levantamento técnico dos sites e métodos em `docs/dev/MIDIA-SITES.md`; política de privacidade atualizada (e com as seções de Cotações e Finanças também em inglês e espanhol)
- 🔌 **Atualize a NeuroTab Ponte** (botão ⬇ em Configurações → Mídia → Baixar vídeos) para ter os sites novos e o áudio

## v0.9.3
**Fontes e documentos: saiba de onde veio cada coisa que você guardou.**

- 📚 **Aba Fontes no Meu cérebro:** páginas e mídias salvas aparecem como fontes, junto com o que você cadastrar — livro, artigo, artigo científico, vídeo, post, áudio, PDF, documento ou arquivo
  - Cada fonte guarda **tipo, autores, data de publicação, editora/revista, projeto e DOI/ISBN**, além do link de origem e da data em que foi salva
  - **Filtros por tipo e por projeto**, e busca sem IA por título, autor, projeto, DOI e texto. Com a busca por significado ligada, ela também vale aqui
  - Trechos e notas **se ligam sozinhos** à fonte pelo mesmo link (🔗 mostra quantos); nos outros itens dá para escolher a fonte em "Fonte deste item"
  - **Links citados sem fonte:** os links que aparecem em trechos e notas viram fonte com um clique
  - Cadastrar um link que já tem fonte abre a que já existe, sem duplicar
- 📎 **Fonte a partir de um arquivo:** PDF (com título, autor, data e texto lidos do próprio PDF), texto, Markdown, CSV, HTML, áudio, vídeo… O **arquivo não é copiado**: ficam os dados e, quando dá, o texto para a busca
- 🗑 **Apagar uma fonte pede confirmação**, avisa quantos trechos e notas ligados continuam no cérebro e manda para a lixeira (30 dias)
- 💾 Fontes entram na **sincronização e no backup** com todos os metadados (os arquivos em si ficam de fora — veja `docs/dev/FONTES.md`)
- 🔎 A busca geral do cérebro também passou a ler autor, projeto, editora e DOI

## v0.9.2.4
**Ajustes pedidos depois da 0.9.2.3.**

- ✨ **Automático ocupa a tela toda:** antes ficava preso no centro (no máximo 1240 px), sobrando espaço nas laterais. Agora usa a largura inteira e, em telas largas, cabem **mais widgets por linha** (ex.: 3 em vez de 2 numa tela Full HD) — as linhas continuam completas e simétricas, e se refazem ao redimensionar a janela. O **✨ Organizar** do modo livre segue a mesma regra
- 📱 **O celular vê a área de transferência do computador:** pela rede local (NeuroTab Ponte), a página do celular só recebia o que fosse marcado para compartilhar — e nada do que foi copiado antes de a Ponte abrir. Agora ela mostra os **30 itens mais recentes** deste computador, ao abrir e ao vivo, mesmo com "só o que eu mandar" nos outros caminhos
  - Opção nova na tela 📤 → Rede local: **"O celular vê a área de transferência deste computador"** (ligada por padrão). O que parece senha nunca é guardado, os itens vindos de outros aparelhos não voltam, e a regra de imagens vale
  - Funciona com a Ponte que você já tem; não precisa baixar de novo
- 🖱️ **Roda do mouse dentro de um widget rola só o widget:** ao chegar ao fim da lista, a página não continua rolando junto. Fora dos widgets, a roda rola a página normalmente

## v0.9.2.3
**Saiba quais modelos de IA funcionam de verdade com a sua chave.**

- 🧪 **Teste por modelo (#76):** em Configurações → IA → Editar servidor, cada modelo mostra o estado ao lado: **Conectado**, **Não autorizado**, **Indisponível**, **Limite excedido**, **Incompatível**, **Erro de conexão**, **Inconclusivo** ou **Não testado**
  - Aparecer na lista do provedor não basta: cada modelo recebe **uma chamada mínima** (texto curtíssimo, ou embeddings para modelos de busca por significado), com tempo-limite
  - **▶** testa um, **Testar todos** e **Testar marcados** testam vários — **2 de cada vez**, parando sozinho se o provedor avisar limite de uso (o que faltou fica "Não testado", com o motivo) — e **Parar teste** interrompe
  - Filtro **Conectados / Com problema / Não testados**, resumo com o **horário do último teste**, **detalhes técnicos** (código HTTP e mensagem) ao clicar no estado e **Marcar só os conectados**
  - O cartão do servidor mostra o estado de cada modelo escolhido. Nada é testado sozinho; os resultados ficam só neste navegador e nunca guardam a chave
- 🔔 **Rede local bloqueada? Use o ntfy:** a tela do QR da rede local ganhou **"Usar ntfy em vez disso"**, que liga o ntfy e já mostra o QR de pareamento — funciona em Wi-Fi público, rede de convidados e de empresa
- 🧩 A barra de organizar acompanha a própria altura quando muda (os widgets nunca ficam atrás dela)

## v0.9.2.2
**Página organizada sozinha e celular conectando de primeira pela rede local.**

- ✨ **Layout automático:** no modo de edição (🧩), o novo botão **✨ Automático** (ao lado de Grade e Livre) arruma os widgets em **linhas completas e simétricas** — 12 · 6+6 · 8+4 · 4+4+4 · 3+3+3+3 — com **a mesma altura em cada linha** e sem buracos
  - Mantém a ordem (arraste para trocar) e as larguras que você escolheu servem de preferência: os botões − e + continuam valendo. Não sobra um widget sozinho e estreito na última linha
  - Voltar para **Grade** devolve as larguras e alturas que você tinha; cada página e cada layout salvo guarda o seu modo
- ✨ **Organizar no modo livre** (antes "🧲 Reorganizar"): relógio e busca centralizados no topo e os widgets embaixo, em linhas simétricas e alinhadas. Dá para mover tudo de novo depois
- 📱 **QR da rede local (NeuroTab Ponte) corrigido:** o QR mostrava o endereço de uma VPN ou de um adaptador virtual (ex.: **Cloudflare WARP 172.16.0.2**, Hyper-V/WSL, Docker, VirtualBox), que o celular não alcança
  - A Ponte agora **ordena os endereços**: Wi-Fi e Ethernet primeiro; VPN e adaptadores virtuais por último, marcados. O QR leva **um endereço só**, o recomendado, com o link para copiar
  - **"Não abriu? Escolha outro endereço"** troca o QR na hora, e **"Ainda não abre? Confira"** lista o que costuma bloquear (rede de convidados, VPN, isolamento do roteador)
  - **Windows:** a instalação agora pede (Sim/Não) para **liberar a Ponte no Firewall** em redes privadas, nas portas 41414–41423, e apaga o bloqueio antigo criado quando o aviso do Windows foi cancelado. Se o Wi-Fi estiver como **Rede pública**, a tela do QR avisa. Para refazer: abra a Ponte de novo ou rode com `--firewall`
  - Atualize a Ponte (botão ⬇️ na tela 📤) para ter a ordem certa e o firewall; com a Ponte antiga, a extensão já prefere o endereço 192.168.x

## v0.9.2.1
**Atalhos de teclado que você escolhe e várias páginas de widgets.**

- ⌨️ **Configurações → Sistema → Teclado (#75):** todos os atalhos da nova aba numa lista — **Mudar** (pressione a combinação nova), **Desligar** e **Padrão**
  - Avisa quando a combinação já é usada por outra ação, pelo navegador (Ctrl+T, Alt+←…) ou por programas conhecidos: **Alt+Z abre o painel da NVIDIA** e Alt+R o da AMD — troque aqui
  - A tecla é lida pela posição física, então funciona no Mac e em teclados ABNT2
  - Os atalhos que valem em qualquer aba (Alt+Shift+V, Alt+Shift+S…) aparecem também: no Firefox dá para mudar ali mesmo; no Chrome e no Edge, pelo botão que abre a página de atalhos do navegador
- 📑 **Várias páginas na página inicial:** organize os widgets em páginas (ex.: Início, Trabalho, Estudos); relógio, busca e atalhos continuam os mesmos
  - **Pontinhos discretos sob o relógio** (ou abas com o nome), setas que aparecem ao passar o mouse, **deslizar para o lado** no touchpad ou na tela, **Alt+1…9** e **Alt+[ / Alt+]**, e pela voz: "ir para a página Trabalho"
  - No modo de edição (🧩): ＋ Página, renomear com emoji, reordenar, apagar (levando os widgets para a primeira) e **⇄ mover um widget para outra página**
  - Configurações → Nova aba → **Páginas**: estilo do indicador, abrir sempre na primeira ou na última usada, deslizar e relógio em todas as páginas ou só na primeira
  - Com uma página só, nada muda

## v0.9.2
**Data Hub: cotações, indicadores e clima de várias fontes, sempre com a fonte e o horário.**

- 📈 **Cotações viram uma lista de acompanhamento (#71):** ações e FIIs, Ibovespa, moedas, cripto, **SELIC, CDI e IPCA**, em grupos, com a variação do dia
  - Cada valor mostra **de onde veio, a que horas e o atraso** ("BrAPI · 14:05 · atraso de ~30 min"); sem resposta, aparece o último valor marcado como **desatualizado** — nunca um valor inventado
  - O que precisa de chave ou de plano pago aparece marcado (🔑 / 🔒), em vez de sumir
  - Adicionar ativos digitando ("petr4", "mxrf11", "usd", "btc", "selic"), reordenar e escolher de quanto em quanto tempo atualizar, com a **estimativa de consumo do mês**
- 🔌 **Configurações → Nova aba → Fontes de dados:** BrAPI, AwesomeAPI, Banco Central e HG Brasil, cada uma com o que o plano grátis cobre, **o passo a passo para conseguir a sua chave grátis**, botão **Testar** e o consumo do dia e do mês. Ordem das fontes por dado (a próxima é reserva) e limites próprios para quem tem plano pago
  - **SELIC, CDI e IPCA** vêm dos dados abertos do Banco Central, de graça e sem chave
  - As chaves são de cada pessoa e ficam só neste computador. **Correção:** o token da brapi, que antes sincronizava junto com as configurações, agora fica só no computador
- 🌦️ **Clima com a HG Brasil (opcional):** chance de chuva, nascer e pôr do sol e fase da lua; o Open-Meteo continua o padrão e a reserva. **📍 Sugerir pela minha internet** acha a sua cidade pelo IP, só quando você clica
- 🔔 **Alertas (desligados por padrão):** preço acima ou abaixo, variação do dia, chuva e temperatura de amanhã. Avisam uma vez quando o valor passa do limite; não são instantâneos
- 🗣️ **Voz e IA:** "quanto está o dólar?", "qual a SELIC?", "como estão minhas ações?" e "vai chover amanhã em Itaúna?" respondem com a fonte e o horário; a IA recebe a lista com fonte e horário e não recomenda investimentos

## v0.9.1
**Finanças pessoais: entradas e saídas, cartões, contas a pagar, orçamento e importação de extratos, tudo só no seu computador.**

- 💰 **Widget Finanças (#66):** entradas, saídas e saldo do mês, **lançamento rápido** ("45 mercado", "+1200 salário", "300 tênis 3x no nubank") com categoria sugerida, barra do orçamento e as próximas contas a pagar
- 📊 **Página Finanças:** resumo com gastos por categoria e 12 meses de entradas e saídas; lançamentos com busca, filtros, edição e ações em vários de uma vez; exportar CSV e OFX
  - **Contas e cartões:** saldo de cada conta; cartões com fechamento, vencimento, limite usado e faturas (aberta, fechada, vencida, paga). A compra cai na fatura certa e o **pagamento da fatura** não conta o gasto duas vezes
  - **Parcelas:** o valor total vira parcelas que somam exatamente o total, cada uma na sua fatura
  - **Contas a pagar:** mensais, anuais ou semanais, com **lembrete por notificação** dentro da antecedência de cada uma e "✓ Paga", que já cria o lançamento
  - **Orçamento** por categoria, com aviso em 80% e ao passar do limite, e a média dos últimos 3 meses
  - **Categorias que aprendem:** corrigiu a categoria de "Mercearia do Zé"? Os próximos lançamentos parecidos vão para ela
- 📥 **Importar extratos e faturas:** **OFX**, **CSV** (Nubank, Inter, C6, planilhas — com débito e crédito separados) e **PDF**
  - Prévia antes de salvar, com **duplicados marcados** (pelo identificador do banco ou por valor, data e descrição) e categorias editáveis
  - O leitor de PDF acha "data, descrição, valor" em qualquer banco; você **ensina** o resto (sinais, posição da data, linhas a ignorar) e ele lembra para o mesmo banco. PDF com senha (a senha não é guardada) e PDF escaneado (lido no computador)
  - **Desfazer importação** apaga tudo o que veio daquele arquivo
- 🔐 **Privacidade:** tudo fica só neste computador — não sincroniza, não entra no backup comum e não vai para a IA
  - **Cofre opcional com senha** (AES-256): bloqueia sozinho depois de alguns minutos sem uso; **modo discreto** esconde os valores (••••) até tocar no 👁
  - Backup próprio das finanças (cifrado, com o cofre ligado) e "apagar tudo"
- 🗣️ **Voz e Captura rápida:** "gastei 45 no mercado", "recebi 1200 reais de salário" e "quanto gastei este mês?"; na Captura rápida aparece o botão **💰 Lançar nas finanças**
- ✉️ **E-mail:** um e-mail com "fatura", "vencimento" ou "boleto" no assunto vira um aviso no widget (só o assunto, nunca o conteúdo)
- ⚙️ Configurações → Nova aba → **Finanças** (moeda, discreto, bloqueio, lembretes); a página Armazenamento mostra o espaço das Finanças

## v0.9.0
**Botão direito inteligente, recorte de tela, Modo Clean e a voz certa desde a primeira fala.**

- 🖱️ **Central do botão direito (#55, #56, #12):** o menu "NeuroTab" mostra só o que serve para onde você clicou
  - **Texto:** salvar como nota (com comentário e #etiquetas, que servem de projeto), criar tarefa, criar lembrete (a data do texto já vem sugerida), juntar a uma nota existente, extrair dados (telefone, e-mail, datas, preços — sem IA), pesquisar em nova aba e traçar rota
  - **IA:** resumir, explicar e traduzir o trecho, e **resumir a página**; mostra se roda 🔒 no seu computador ou ☁ na internet e pede confirmação na primeira vez
  - **Imagem:** salvar na biblioteca, analisar, extrair o texto e salvar com anotação. **Link:** salvar, salvar com resumo e salvar **documentos (PDF, Word, planilhas…)** sem baixar
  - Tudo passa por uma **janelinha de revisão** antes de salvar; endereço, título e data da origem vão junto
  - **Configurações → Captura → Menu do botão direito:** ⭐ favoritar, ocultar e reordenar as ações, com prévia
- ✂️ **Recorte de tela (#37):** pelo botão direito, por **Alt+Shift+S** ou pelo popup: escolha uma área e salve na biblioteca, copie ou salve com anotação. **Página inteira:** rola e junta tudo numa imagem só
- 🧼 **Modo Clean (#69):** tela limpa com data, saudação, relógio grande, barra do dia, pesquisa e atalhos com ícone e nome ou **só ícones**. Liga em Aparência → Modo Clean ou com **Alt+Z**; fonte do relógio personalizável (Playfair Display e outras), desfoque do fundo e mais. Nada do layout normal se perde
- 🗣️ **Voz da saudação (#70):** a primeira fala depois de abrir a aba agora usa a voz escolhida (antes caía na voz robótica do sistema); dá para escolher uma voz só para a saudação
- 🔎 **Pesquisas em nova aba (#70):** a barra de pesquisa, a voz e a IA abrem a pesquisa numa aba nova e a NeuroTab continua aberta (dá para desligar em Configurações → Pesquisa)

## v0.8.3
**Modo conversa, modo reunião e uma página para ver e limpar o espaço da NeuroTab.**

- 💬 **Modo conversa (#44):** o botão 💬 (ou Alt+C, ou "NeuroTab, modo conversa") deixa o microfone ligado e o cérebro responde a tudo, **lembrando o que já foi dito** ("e amanhã?", "explica melhor")
  - Comandos continuam valendo no meio da conversa ("timer de 10 minutos", "me lembra amanhã às 9h"); **"anota isso"** guarda a última resposta
  - Desliga com 💬, "pode parar", Esc, trocando de aba ou depois de 10 minutos sem ninguém falar, e oferece **salvar a conversa como nota**
  - Aviso na primeira vez sobre custo e privacidade; sem IA, só aceita comandos. Opção de interromper falando por cima
- 📋 **Modo reunião (#41):** o botão 📋 (ou Alt+R, ou "NeuroTab, iniciar reunião") abre uma aba própria que grava e transcreve
  - **Presencial** (microfone) ou **online** — Meet, Zoom, Teams: microfone + **áudio da aba da reunião**, para pegar todos os participantes mesmo com fone, **sem permissão nova**
  - Durante: transcrição com horário, cronômetro, **Pausar**, **⭐ Marcar ponto importante** (ou dizer "marca isso") e Encerrar. Ponto vermelho no ícone da extensão e 📋 vermelho com o tempo na nova aba
  - No fim, a sua IA entrega **resumo, pontos importantes, decisões, tarefas** (com botão para criar na NeuroTab) e **perguntas em aberto**; tudo vira uma nota "Reunião — data e hora" no cérebro
  - Guardar o áudio é opcional (com player e download); exportar a ata em Markdown; retomar ou finalizar uma reunião interrompida; aviso para informar os participantes (LGPD)
- 🗂️ **Armazenamento (#68):** Configurações → Sistema → Armazenamento mostra quanto ocupa cada parte (notas, lixeira, caches, índice da busca, fotos, reuniões, áudios…), com **limpar** e confirmação — nada das suas notas é apagado por aqui
  - **Vídeos baixados** pela NeuroTab: pasta, tamanho, mostrar na pasta e apagar do computador (também os baixados pela NeuroTab Ponte)
  - Limpeza automática opcional de caches e de áudios de reuniões antigos

## v0.8.2
**Voz que responde: o assistente conversa com você, com um visual novo.**

- 🗣️ **Conversa por voz (#40):** diga "NeuroTab" e ele responde falando — **"Olá, Marcos, em que posso ajudar?"** — e só então abre o microfone (não ouve a própria voz). Depois de cada resposta volta a ouvir; para sozinho depois de **1 minuto sem ninguém falar** (ou 30 s / 2 min), com "Até mais!" e um bipe curto
  - Encerre quando quiser dizendo **"obrigado", "pode parar" ou "tchau"** (também em inglês e espanhol), com Esc ou clicando fora
  - Chamou já com o pedido ("NeuroTab, anotar comprar café")? Executa direto, sem a saudação — e continua ouvindo
  - Frase de saudação personalizável com {nome}, ou desligada; o botão 🎙 e o Alt+M continuam com um pedido só, ou abrem a conversa se você preferir
- ✨ **Visual futurista da voz (#39):** o círculo agora mostra o que está acontecendo — **ondas que seguem o volume do microfone** ao ouvir, um **anel girando** ao pensar e **pulsos a cada palavra** ao falar; âmbar quando falta o microfone
  - 5 estilos em Configurações → Voz → **Conversa e visual**, com prévia: Orbe com ondas, Barras de equalizador, Linha de onda, Partículas e Clássico. A cor segue o destaque do tema
  - O microfone do visual só fica aberto com a tela de voz aberta; nada é gravado nem enviado. Quem pede "menos movimento" no sistema vê só uma variação suave de brilho
- O indicador da palavra de ativação mostra "ouvindo" durante toda a conversa

## v0.8.1
**Qual é a melhor IA para o meu computador? A NeuroTab descobre e indica os modelos certos.**

- 🧭 **Configurações → IA → Servidores e modelos → "Avaliar este computador":** uma página que verifica a memória, o processador, a placa de vídeo e a memória dela, o sistema e o espaço livre em disco e indica os modelos do **Ollama** que rodam bem aqui — de graça, sem internet e sem enviar nada para fora
  - **Com a NeuroTab Ponte** (e o LibreHardwareMonitor, se você usa), mede com precisão; **sem ela**, estima pelo navegador e você completa à mão. Cada dado mostra de onde veio (✅ detectado, ⚠️ estimado, ✍️ informado por você, ❓ não disponível), com dica de onde achar no Windows, no macOS e no Linux, e a opção "não sei". Se o que você escrever for diferente do detectado, vale o seu, com aviso
  - **Recomendações por finalidade:** conversa e cérebro, imagens, busca por significado e comandos de voz, cada uma com a **Recomendada**, uma **Mais leve** e uma **Mais forte**, dizendo a memória necessária, o tamanho do download, se roda na placa de vídeo, no processador ou dividido, a velocidade esperada e a nota em português
  - **Ollama:** mostra se está respondendo e quais modelos já estão instalados; **⬇ Baixar este modelo** direto pela página (com progresso e Cancelar), **✅ Usar no NeuroTab** (como Padrão, só para a finalidade ou só adicionar) e **⏱ Testar no meu computador** (palavras por segundo e quanto rodou na placa de vídeo)
  - **Guia de instalação** para Windows, macOS e Linux, com os comandos prontos para copiar (instalar, liberar a NeuroTab no Ollama, baixar, testar, atualizar e remover) e os problemas mais comuns
  - **Computador fraco?** Sugere IA na internet (Gemini, OpenRouter), deixando claro o que seria enviado
  - **Recomendações atualizáveis:** a lista de modelos é conferida no GitHub no máximo uma vez por semana (ou pelo botão "Atualizar recomendações"), sem precisar de versão nova. O diagnóstico fica só neste navegador e pode ser apagado. Nenhuma permissão nova

## v0.8.0
**Central de IA: vários servidores e modelos ao mesmo tempo, um para cada tarefa.**

- 🤖 **Configurações → IA → Servidores e modelos:** cadastre quantos servidores quiser — Ollama no computador ou em outro computador da rede de casa, Gemini, OpenAI, Anthropic, OpenRouter ou qualquer compatível com OpenAI. Cada um mostra **onde os dados vão** (🖥️ este computador, 🏠 rede de casa, ☁️ internet), se está respondendo e o que cada modelo sabe fazer (👁 imagens, 🔎 busca por significado), detectado sozinho quando o servidor informa. Testar, Editar, Ligar/Desligar (sem apagar) e Remover
- ⭐ **Padrão e Reserva:** o Padrão é o que tudo usa; a Reserva, opcional, só entra quando o escolhido não responde. **Nunca troca sem avisar:** se a Reserva for na internet e a IA principal for local, a NeuroTab pergunta antes e diz o que seria enviado
- 🧩 **Modelo por tarefa:** conversa, organizar o cérebro, comandos de voz, resumir mídia, imagens e busca por significado podem herdar o Padrão ou ter o seu próprio modelo. A tabela mostra de onde cada uma herda e avisa quando o modelo não serve para a tarefa
- 🔁 **Trocar só desta vez:** um selo discreto ("🖥️ Ollama · llama3.2") aparece no widget Perguntar, no Resumir da mídia e na análise de imagens; escolha outro modelo só para aquela ação
- 📤 **Exportar e importar** a configuração de IA, **sem as chaves**
- **Erros mais claros:** sem conexão, chave recusada, limite de uso, modelo inexistente, modelo que não sabe fazer aquilo e resposta inválida
- **Nada se perde:** a configuração antiga vira a central sozinha (o provedor atual vira o Padrão, as chaves e o índice da busca continuam valendo, e a "IA para imagens" da aba Mídia vira a regra da tarefa Imagens). Nenhuma permissão nova
- Por dentro (#7): um adaptador por tipo de provedor com o mesmo contrato, a escolha do modelo separada e testada, e os textos enviados à IA separados por assunto e com versão (`docs/dev/IA.md`)

## v0.7.11.1
**Apps externos: o que cada programa faz e por que a NeuroTab precisa dele.**

- ⚙️ **Configurações → Sistema → Apps externos:** NeuroTab Ponte, yt-dlp, ffmpeg, LibreHardwareMonitor e Ollama, cada um com o que é, a licença, **por que existe** e em quais recursos é usado. Para a Ponte, o yt-dlp e o ffmpeg, mostra se estão instalados e a versão (e avisa quando a Ponte está desatualizada)
- 🛡️ **Aviso do antivírus:** explica por que o Windows (SmartScreen), o Edge/Chrome ou antivírus como o Avast podem reclamar da Ponte (programa novo, sem reputação nem assinatura paga), por que é seguro e como seguir passo a passo, inclusive como conferir a soma SHA-256. O aviso também aparece ao lado de cada botão de baixar a Ponte
- **NeuroTab Ponte no Windows:** o executável agora traz nome, descrição, versão, ícone e manifesto (aba *Detalhes* nas propriedades do arquivo), o que ajuda os antivírus a reconhecê-lo
- Pedido de assinatura digital gratuita (SignPath Foundation) em preparação: política em `docs/CODE_SIGNING_POLICY.md`

## v0.7.11
**Baixe para o computador o vídeo dos posts que você salvou.**

- ⬇ **Baixar vídeo** na janela de um item 🎬 Mídia do cérebro, ou pelo botão direito na página do post → *NeuroTab → ⬇ Baixar o vídeo (e salvar no cérebro)*
  - Funciona com **Instagram, TikTok e X**. O vídeo vai para `Downloads/NeuroTab` (com uma pasta por categoria, se quiser)
  - **Pelo navegador**, quando o site entrega o vídeo inteiro (X, TikTok e parte do Instagram): sem instalar nada
  - **Pela NeuroTab Ponte**, quando o vídeo vem com o áudio separado (o normal no Instagram): ela usa o [yt-dlp](https://github.com/yt-dlp/yt-dlp) e o [ffmpeg](https://ffmpeg.org) para baixar na melhor qualidade e juntar tudo num .mp4. Se você não tiver os dois, a Ponte baixa as versões oficiais e confere a assinatura (SHA-256) antes de usar (o ffmpeg automático é só no Windows; no macOS e no Linux, pelo `brew` ou `apt`)
  - **Usa o seu login** no site, quando ele exige (o Instagram quase sempre exige): só os cookies do site do vídeo, entregues à Ponte num arquivo temporário apagado logo depois
  - Andamento na janela do item, com Cancelar; depois, *Mostrar na pasta* e *Abrir*
  - Se o post já estiver aberto numa aba, lê de lá, sem abrir outra
- ⚙️ **Configurações → Mídia → Baixar vídeos:** baixar junto ao salvar, navegador ou Ponte, qualidade (até 1080p, 720p ou 480p), pasta, uma pasta por categoria, perguntar onde salvar, usar o login, permissões e o estado do yt-dlp e do ffmpeg (com Instalar e Atualizar)
- 🚫 **YouTube fica de fora:** as lojas de extensões não permitem baixar vídeos do YouTube
- **NeuroTab Ponte:** ganhou o download de vídeos. Baixe a versão nova na release

## v0.7.10.1
**Passo a passo do LibreHardwareMonitor mais claro.**

- 🌡 O widget Sistema agora diz qual arquivo baixar: **`LibreHardwareMonitor.zip`** (funciona em qualquer Windows 10/11), e não o `LibreHardwareMonitor.NET.10.zip`, que só abre com o .NET 10 instalado
- Também explica abrir como administrador (sem isso, a temperatura do processador costuma ficar vazia) e como fazê-lo abrir junto com o Windows

## v0.7.10
**Veja o que o seu computador está fazendo: temperaturas, memória, discos e os programas que mais gastam.**

- 🖥️ **Novo widget Sistema:**
  - **Processador:** uso agora, gráfico dos últimos minutos, uso de cada núcleo, frequência e temperatura
  - **Placa de vídeo:** uso, memória de vídeo e temperatura (NVIDIA pelo `nvidia-smi`, AMD no Linux, qualquer uma pelo LibreHardwareMonitor)
  - **Memória:** em uso, livre e troca (swap), com gráfico
  - **Discos:** espaço livre e ocupado de cada um, com cor de alerta quando está acabando
  - **Bateria** (notebooks) e há quanto tempo o computador está ligado
  - **Programas que mais gastam**, por processador ou por memória
  - Todos os sensores de temperatura numa lista que abre
  - Atualiza a cada 2 s (configurável) **só enquanto o widget está na tela**; parado, não gasta nada
  - **Alertas** opcionais: processador ou placa de vídeo quente, disco quase cheio e memória cheia por mais de 1 minuto (no máximo um aviso de cada tipo a cada 15 min)
  - No ⚙️: o que mostrar, °C ou °F, intervalo, limites dos alertas e as fontes
- 🌡 **Temperaturas no Windows:** o Windows não entrega as temperaturas a programas comuns, então o widget lê do **[LibreHardwareMonitor](https://github.com/LibreHardwareMonitor/LibreHardwareMonitor)** (gratuito): abra-o, em *Options → Remote Web Server* marque *Run* (porta 8085) e ligue a opção no ⚙️ do widget. O passo a passo aparece no próprio widget
- Sem a NeuroTab Ponte, no Chrome e no Edge o widget mostra pelo menos o processador e a memória pelo próprio navegador (permissão pedida no widget)
- **NeuroTab Ponte:** ganhou a leitura do sistema (Windows, macOS e Linux). Baixe a versão nova na release para usar o widget completo

## v0.7.9.1
**Ícones dos atalhos nítidos.**

- 🔲 Os ícones dos sites agora são guardados em 96 px (antes 32 px). Em Aparência → Estilo dos atalhos → *Ícones dos sites*, escolha **Google — alta resolução** (ou DuckDuckGo) e clique em *Atualizar ícones* para trocar os que já existem. Ícones que você escolheu e as cores não mudam
- Mesmo sem mudar a fonte, a NeuroTab pede ao navegador o maior ícone que ele tiver de cada site

## v0.7.9
**Salve Reels, TikToks, vídeos e artigos com resumo, e descubra o que acontece com a sua internet.**

- 🎬 **Salvar no cérebro com resumo (#67):** botão direito na página → NeuroTab → *🎬 Salvar no cérebro com resumo*, o novo botão no ícone da extensão, ou cole o link na Captura rápida
  - Funciona com Instagram, TikTok, X, YouTube e artigos. A NeuroTab lê a legenda, a transcrição que o próprio site oferece (YouTube, TikTok) ou o texto do artigo **na página aberta**, com o seu login
  - A IA devolve título, resumo, pontos-chave, **categoria** e tags, reaproveitando as tags que você já usa. As categorias são editáveis em Configurações → Mídia
  - Vira um item **🎬 Mídia** no cérebro (com filtro próprio): plataforma, autor, categoria, pontos-chave, legenda e transcrição, e os botões Reprocessar, Abrir original e exportar a nota
  - Mesmo link com outro rastreio não duplica; links do `youtu.be`, `/shorts` e do Twitter são padronizados
  - IA no computador (Ollama): resume na hora. IA na internet: só com a sua autorização (botão Resumir), ou ligue "resumir sem perguntar"
  - **Exportar para o Obsidian:** uma nota .md por item, numa pasta por categoria
  - Adaptado do **[Kora](https://github.com/Joaovitor12j/kora)**, de Joao V Santos (licença MIT). Créditos em Configurações → Sistema → Sobre e créditos
- 📶 **Novo widget Rede (#52):**
  - **Velocidade:** download, upload, latência, jitter e falhas, com o volume de dados mostrado antes, histórico e "para que serve" (navegar, vídeo, chamadas, jogos, lives) com o motivo
  - **Travadas:** monitor opcional com gráfico, limite configurável e registro dos picos; pode vigiar em segundo plano e avisar quando a internet travar
  - **Melhor DNS:** compara Cloudflare, Google, Quad9, AdGuard, OpenDNS e NextDNS e mostra como usar o vencedor no navegador, no Windows, no macOS, no Android e no roteador
  - **Com a NeuroTab Ponte:** ping de verdade separando roteador e operadora ("o lag é no Wi-Fi ou na internet?"), DNS da operadora pelo jeito clássico, **aparelhos no Wi-Fi** (com nomes que você dá e aviso de aparelho novo), **programas com conexões** e o uso da rede do computador agora
  - Tudo configurável no ⚙️ do widget: servidor de teste, tamanho, endereços extras, intervalo, limite das travadas e quais DNS comparar. Nenhum teste roda sem você pedir
- **NeuroTab Ponte:** ganhou o diagnóstico de rede. Baixe a versão nova na release para usar o ping, os aparelhos e os programas
- Nova página **Sobre e créditos** nas configurações, com os projetos de código aberto usados e as licenças

## v0.7.8
**Do seu jeito: a barra some quando você quer, os atalhos ganham forma e ícone, e as cores são suas.**

- 🫥 **Barra de atalhos que se esconde (#64):** em Aparência → Layout, escolha *Sempre visível*, *Esconder sozinha* (volta ao levar o mouse até a borda) ou *Recolhida* (abre pela alça). A barra passa por cima, então os widgets não pulam
  - Fica aberta enquanto o mouse ou o foco do teclado estiver nela e some depois do tempo que você escolher
  - **Ctrl+.** abre pelo teclado e Esc fecha; o 📌 segura a barra aberta sem mudar a configuração
  - No celular e no tablet abre com um toque na alça; quem pede menos movimento no sistema vê sem animação
- 🔲 **Estilo dos atalhos (#59):** nova página Aparência → Estilo dos atalhos, com prévia
  - Formatos bloco, quadrado, círculo e pílula; tamanho, cantos, espaço, contorno e sombra
  - Fundo com a cor de cada site, uma cor só ou transparente, com opacidade
  - 6 estilos prontos: Clássico, Suave, Minimal, Vidro, Bolha e Cápsula
  - **Cada atalho pode ter o seu:** ícone do site, imagem enviada (reduzida para 64 px), emoji ou letra, e formato próprio. Em Editar → "Ícone e formato deste atalho"
  - Site sem ícone ou com ícone quebrado mostra a inicial colorida; "Restaurar" volta o visual sem mexer nos atalhos
- 🎨 **Editor visual (#58):** nova página Aparência → Editor visual, sobre o tema escolhido
  - Cores de destaque, fundo, painéis, texto e bordas; transparência, cantos, sombras, densidade e estilo dos widgets (translúcido, sólido, contorno ou minimalista)
  - 5 paletas prontas e uma **prévia da nova aba** que muda na hora; nada muda de verdade até você clicar em **Aplicar**
  - Avisa antes de aplicar quando o texto fica difícil de ler. Se algo der errado, `options.html#reset-tema` volta tudo ao padrão
  - **Seus temas:** salvar, duplicar, excluir, exportar e importar como arquivo
- 🌤️ **Novo widget "Como foi hoje?" (#58):** humor em 5 carinhas, energia em 5 níveis e uma frase, um registro por dia
  - Histórico com gráfico de 7, 30 ou 90 dias, médias e calendário; dá para editar ou apagar qualquer dia
  - Exportar em planilha (CSV) e apagar tudo
  - **Privado:** fica só neste computador, não sincroniza e nunca vai para a IA. Sem notificações nem cobranças
- A integração com a Microsoft (Outlook e OneDrive) ficou para depois

## v0.7.7.4 — em preparação
**E-mail: os não lidos de todas as suas contas do Gmail na nova aba, com aviso quando chega um novo.**

- ✉️ **Novo widget E-mail (#20):** remetente, assunto, um trecho e a hora de cada e-mail não lido, de todas as contas do Gmail abertas no navegador, com a contagem de cada uma. Um clique abre a mensagem no Gmail; ✏️ escreve um e-mail; ☑️ cria a tarefa "Responder"
- 🔔 **Avisos de e-mail novo**, sem repetir: por conta, só os importantes ou só a aba Principal, verificação de 2 a 60 minutos e silenciar por 1 hora, 4 horas ou até amanhã
- 🔒 **Sem senha e sem dar acesso aos seus e-mails:** usa a sessão do Gmail que já está aberta no navegador e guarda só a lista, neste computador. "Desconectar e apagar" tira tudo
- Outlook / Microsoft 365 chega com a conta Microsoft (0.7.7.5)

## v0.7.7.3 — em preparação
**Configurações de cara nova: tudo na lateral, com sub-abas, e a tela inteira para as opções.**

- 🧭 **Menu na lateral esquerda (#46):** 11 categorias (Aparência, Nova aba, Inteligência artificial, Voz, Mídia, Notas, Contas e sincronização, Privacidade, Backup, Sistema e Apoie), cada uma com suas sub-abas: 27 páginas no lugar das 8 abas no topo. Só a categoria atual fica aberta
- 🖥️ **Mais espaço:** o conteúdo ocupa a largura da tela, com as opções simples lado a lado em duas colunas; uma página por vez, sem rolar por tudo
- 🔎 **Busca nas configurações:** filtra a lateral enquanto você digita, Enter abre o primeiro resultado. Atalho: tecla **/** ou **Ctrl+K**
- 📱 **No celular ou janela estreita:** a lateral vira uma gaveta (botão ☰)
- O caminho aparece no topo (ex.: Voz › Leitura em voz alta), o botão voltar do navegador funciona e os links antigos (como "Configurações → IA") continuam levando ao lugar certo
- IA e Voz foram divididas em partes menores: Provedor e modelo, Organização e busca; Fala e reconhecimento, Leitura em voz alta, Palavra de ativação, Atalhos e comandos

## v0.7.7.2 — em preparação
**Área de transferência entre computador e celular, do jeito que você escolher.**

- 📤 **Compartilhar com outros aparelhos:** no widget Área de transferência, escolha por onde e o quê. Pode ligar vários caminhos ao mesmo tempo:
  - 📷 **QR code:** cada item mostra um QR para a câmera do celular. Nada sai do computador
  - ☁️ **Minha nuvem:** pela pasta oculta do Google Drive, com a criptografia da sincronização. No celular, uma página do site entra com a sua conta (sem instalar nada)
  - 🔔 **ntfy:** quase instantâneo, cifrado com uma chave que só vai no QR de pareamento (servidor ntfy.sh ou próprio)
  - ✈️ **Telegram:** chega numa conversa com o seu bot; o que você manda para ele vem para o computador
  - 🏠 **Rede local:** com o programinha **NeuroTab Ponte** (Windows, macOS e Linux), o celular abre uma página no mesmo Wi-Fi, sem internet e sem conta
- Regras: enviar só o que você mandar (botão 📤), os fixados ou tudo; imagens (não, pequenas ou todas); enviar e receber, só enviar ou só receber; nome de cada aparelho
- O que chega de outro aparelho aparece com 📥 e o nome dele, e nunca é reenviado
- A proteção de senhas ficou mais precisa: palavras como "Recebido!" não são mais confundidas com senha

## v0.7.7 — em preparação
**Área de transferência: o que você copia fica guardado, só no seu computador.**

- 📋 **Novo widget Área de transferência (#51):** histórico do que você copia, com tipo (texto, link, e-mail, telefone, cor, código, imagem), de onde veio e há quanto tempo. Um clique copia de novo; ★ fixa; pesquisa e filtro; vira nota, tarefa (com lembrete) ou imagem da biblioteca. Também aparece na busca Ctrl+K
- Três jeitos de capturar, você escolhe:
  - **Colar no widget** (sempre ligado)
  - **Ao copiar em sites:** guarda também o site de origem
  - **Acompanhar tudo o que você copia**, de qualquer programa (Word, PDF, WhatsApp…), com o navegador aberto. No Chrome e no Edge funciona com a nova aba fechada; no Firefox, com ela aberta. O ícone da extensão mostra um ● enquanto está ligado
- 🔒 **Privado por padrão:** fica só neste computador (não sincroniza, não vai para o backup nem para a IA), ignora campos de senha, bancos e o que parece senha, código ou cartão, e **apaga sozinho quando o navegador fecha ou o computador desliga** (ou em 1 hora, 1 dia, 7 dias, 30 dias, ou nunca). Os fixados ficam. Dá para pausar a qualquer momento
- Preparada para, numa próxima versão, compartilhar o que você copia entre seus computadores e o celular

## v0.7.6.2 — em preparação
**Agenda pela conta Google: todas as suas agendas na nova aba, com criar e editar compromissos lá.**

- 📅 **Agendas da conta Google (#26):** no widget Agenda (⚙️), conecte a conta e escolha quais agendas aparecem (a sua, as compartilhadas, feriados…). Várias contas ao mesmo tempo
- ✏️ **Criar, editar e excluir** compromissos nas suas agendas do Google direto da NeuroTab, com aviso (lembrete do Google), dia inteiro e repetição. Na repetição, dá para mudar ou excluir só uma data
- 🎥 Link da reunião (Google Meet) e "Abrir no Google Agenda" em cada compromisso
- Atualiza a cada 10 minutos. As agendas escolhidas entram também no "o que tenho amanhã" e no contexto da IA
- Os avisos continuam sendo os do próprio Google (a NeuroTab não duplica)
- A agenda por link (.ics) continua para Outlook, iCloud e quem não quiser conectar a conta

## v0.7.6.1 — 20 de novembro de 2026
**Contas e sincronização: suas notas iguais em todos os navegadores, criptografadas no seu Google Drive.**

- ☁️ **Nova aba "Contas e sincronização" (#27):** conecte uma ou mais contas Google. O acesso fica só no navegador; nada passa por servidores da NeuroTab. "Desconectar" revoga o acesso no Google
- 🔄 **Sincronização:** cérebro (notas, tarefas, trechos e lixeira), atalhos e grupos, configurações, agenda e hábitos, pela pasta oculta da NeuroTab no seu Google Drive (não aparece nos seus arquivos; a NeuroTab não vê os outros arquivos do Drive). Você escolhe o que sincroniza
  - **Com senha (recomendado):** tudo é criptografado no computador antes de sair; nem o Google consegue ler. **Sem senha:** mais simples, mas o conteúdo fica legível na sua conta
  - Acontece sozinha depois de cada mudança, a cada 5 minutos e ao abrir o navegador. Dá para pausar, sincronizar agora, desligar num aparelho ou apagar tudo da nuvem
  - Nada some sem querer: o que foi editado num aparelho e excluído no outro fica; se a mesma nota mudou nos dois, as duas versões ficam no cérebro
  - Chaves de API e imagens da biblioteca não sincronizam
- A agenda pela conta Google (criar e editar eventos lá) e a Microsoft (Outlook e OneDrive) vêm nas próximas versões

## v0.7.6 — 2026-11-20
**Agenda: seus compromissos na nova aba, com o Google Agenda, o Outlook e o iCloud.**

- 📅 **Widget Agenda (#26):** visualizações Próximos (14 dias), Dia, Semana e Mês. Crie, edite e exclua compromissos com local, notas, aviso e repetição (todo dia, dias úteis, toda semana, todo mês, todo ano). Numa repetição, dá para excluir só uma ocorrência ou todas
- 🔗 **Google Agenda, Outlook e iCloud por link:** cole o "endereço secreto no formato iCal" (Google), o link ICS publicado (Outlook) ou o link de agenda pública (iCloud). A agenda aparece com a cor que você escolher, só leitura, e se atualiza sozinha a cada 30 minutos, mesmo com a nova aba fechada. Cada evento tem "Abrir no serviço" e "Copiar para minha agenda". Se o link parar de funcionar, o widget diz o motivo
  - Entende repetições, exceções, eventos movidos ou cancelados, dia inteiro, eventos de vários dias e fusos horários, inclusive horário de verão e os nomes de fuso do Outlook
- 📂 **Importar e exportar .ics:** importe um arquivo para "Minha agenda" (sem duplicar ao importar de novo) e exporte a sua agenda para levar a outro serviço
- 🔔 **Avisos:** notificação antes do compromisso (padrão: 10 minutos), também para os eventos das agendas por link que têm aviso
- 🧠 **O cérebro conhece sua agenda:** "o que tenho amanhã?" e "minha agenda de hoje", por voz ou na pergunta rápida, respondem com os compromissos e as tarefas do dia, mesmo sem IA. Nas perguntas à IA, a agenda dos próximos 14 dias vai junto ("tenho algo livre na quinta?")
- Criar e editar eventos direto na conta do Google ou da Microsoft (com login) fica para uma próxima versão

## v0.7.5.3 — 2026-11-19
Leva às lojas tudo da 0.7.5.2, que não chegou a ser enviada: um teste falhou na hora da release e o envio foi pulado.
- 🔧 **Análise de imagem:** a imagem não guardada é apagada pelo fundo da extensão quando a janela de análise fecha. Antes, a própria janela tentava apagar e às vezes fechava antes de terminar (a imagem sobrava até a limpeza da nova aba)
- 📦 **Situação nas lojas:** a issue de acompanhamento agora avisa quando uma release nem chega às lojas

## v0.7.5.2 — 2026-11-19
- 🎞️ **Nova aba Mídia nas configurações:** reúne tudo de análise de imagens, e vai receber as opções de vídeos e áudios
  - **Guardar a imagem analisada na biblioteca:** "Perguntar a cada vez" (padrão), "Guardar sempre" ou "Não guardar". Antes, toda imagem analisada pelo botão direito ia para a biblioteca. Agora, sem guardar, ela não aparece na biblioteca nem no cérebro e some quando a janela de análise fecha; a janela tem o botão **💾 Guardar** para mudar de ideia
  - **IA para imagens:** escolha uma IA só para descrever imagens (por exemplo, o Ollama no computador), sem trocar a IA da conversa. Usa a chave daquele provedor, configurada na aba IA e voz
  - "Modelo para imagens", "Enviar imagens à IA sem perguntar" e "Ler o texto das imagens salvas" saíram da aba IA e voz e vieram para cá

## v0.7.5.1 — 2026-11-19
- 🧩 **Barra de organizar sempre à vista (#60):** no modo Livre, a barra com "＋ Widget", "Salvar layout" e "Concluir" ficava atrás dos widgets. Agora ela fica fixa no rodapé, por cima de tudo, nos modos Grade e Livre. A página ganha uma folga embaixo enquanto você organiza, para nenhum widget ficar escondido atrás da barra. No celular, ela se ajusta à largura da tela
- 🔧 **Descrição de imagens pela IA:** no Ollama, o modelo padrão (llama3.2) só entende texto. Ele recebia a imagem, ignorava e "descrevia" só pelo texto lido. Agora a NeuroTab confere se o modelo enxerga imagens. Se não enxergar, usa outro modelo com visão já instalado (gemma3, llava, qwen2.5vl…) ou explica o que instalar (`ollama pull gemma3`), sem enviar nada ao modelo errado. A janela de análise mostra qual modelo descreveu a imagem
  - Nova opção em Configurações → IA e voz → Imagens: **Modelo para imagens**, para escolher o modelo das imagens sem trocar o da conversa
  - Mais folga de resposta para modelos que "pensam" antes de responder (Gemini, GPT-5), que podiam devolver a descrição cortada

## v0.7.5 — 2026-11-19
**O cérebro lê as imagens, e a barra de pesquisa faz o que você escolher no Enter.**

- 🖼️ **O cérebro lê as imagens da biblioteca (#17):** o texto de cada imagem salva é lido no próprio computador, sem enviar a imagem a lugar nenhum. A imagem lida vira um item do cérebro (filtro 🖼️ Imagens): a busca, a busca por significado e as perguntas ao cérebro passam a encontrá-la, e o item tem um botão para abrir a imagem original. Excluir a imagem tira o item do cérebro. Cada imagem da biblioteca mostra se já foi lida, se não tem texto ou se deu erro
  - Na primeira vez, a NeuroTab baixa o pacote do idioma do leitor de texto (de 1,4 a 3 MB), que fica guardado. Dá para desligar em Configurações → IA e voz → Imagens
- 🔍 **Analisar imagem (#54):** no botão direito sobre uma imagem, ou no botão Analisar da biblioteca. Mostra o texto lido (com botão de copiar), o endereço encontrado e, pela IA configurada, uma descrição e a resposta a uma pergunta sobre a imagem
  - Com o Ollama (ou outra IA no computador), a descrição sai sem perguntar e nada sai do computador
  - Com IA na internet (Gemini, OpenAI, Claude…), a imagem só é enviada depois de você clicar em "Enviar e descrever". Dá para marcar "Não perguntar de novo"
- 🧭 **Traçar rota pelo botão direito (#54):** selecione um endereço numa página → NeuroTab → Traçar rota. A nova aba abre com o trajeto no widget Trânsito, com o destino no campo para corrigir se precisar. Na análise de imagem, o endereço encontrado também tem o botão Traçar rota
- ⏎ **Enter da barra de pesquisa (#57):** em Configurações → Geral → Pesquisa, escolha o que o Enter faz: pesquisar na internet (padrão), abrir o primeiro resultado, perguntar ao cérebro, salvar como nota ou salvar como tarefa. As setas ↑↓ continuam escolhendo outro item, Shift+Enter continua salvando nota, e a lista mostra "Enter" ao lado da ação que vai acontecer
  - Nova ação na lista: **Salvar como tarefa**, que já entende datas ("pagar a luz amanhã às 9h" vira tarefa com lembrete)
- O leitor de texto (Tesseract.js, Apache-2.0) vai dentro da extensão; o pacote ficou com 1,6 MB

## v0.7.4 — 2026-11-18
**Novo visual: três temas, ícones desenhados e mais fácil de usar.**

- 🎨 **Três temas** em Configurações → Geral → Aparência, com prévia (#53):
  - **Futurista** (padrão): noite índigo, ciano elétrico e letras geométricas.
  - **Sóbria**: grafite e azul, limpa como um app de trabalho.
  - **Calorosa**: carvão quente, âmbar, títulos com serifa e cantos mais redondos.
  O tema vale para a nova aba, as configurações, o botão da extensão e a página de permissão, e já aparece certo ao abrir a aba, sem piscar.
- ✏️ **Ícones desenhados** no lugar dos emojis dos botões, títulos dos widgets, abas e menus, iguais em qualquer sistema. Os emojis que você escolhe (grupos, atalhos) continuam como estão
- 🧹 **Menos poluição nos cartões:** os botões de cada widget aparecem ao passar o mouse ou ao navegar pelo teclado. Estados vazios viraram uma linha curta
- ♿ **Acessibilidade:** contraste mínimo AA em todos os temas (o botão azul antigo ficava abaixo), foco do teclado sempre visível, respeito ao "reduzir movimento" do sistema, avisos lidos por leitores de tela e nome em todo botão que só tem ícone
- ⚙️ **Configurações e popup** no mesmo visual escuro da nova aba (antes eram claras e genéricas)
- 🎙 Tela de voz: não mostra mais "Não ouvi nada" junto com o erro do microfone, e o selo 🔒/☁ ficou dentro do cartão
- 🌐 **Site** no mesmo visual: sem texto em degradê e sem brilhos, versão atual automática e títulos que faltavam traduzidos em inglês e espanhol
- Fontes (Inter, Space Grotesk, Fraunces) e ícones (Lucide) vão dentro da extensão, sem buscar nada na internet
- Regras do visual em `docs/dev/DESIGN.md`

## v0.7.3.1 — 2026-11-17
**Correção: baixar o reconhecimento de voz no computador.**

- O Edge não oferece português do Brasil no computador (só de Portugal), então o download falhava. Agora a NeuroTab usa o idioma parecido que o navegador tem (pt-BR → pt-PT, es-MX → es-ES, en-GB → en-US) e avisa nas opções. O português de Portugal entende bem a fala brasileira (#49)
- Se o download falhar, a mensagem diz o motivo (o navegador recusou, pediu outro clique ou não respondeu), o próximo clique tenta o idioma parecido e o Whisper local aparece como alternativa
- "Testar conexão" do Whisper explica que o Whisper é um programa à parte, que precisa estar instalado e aberto no computador

## v0.7.3 — 2026-11-17
**Voz no seu computador e janelas que lembram como estavam.**

- 🔒 **Voz local (#49):** em Opções → IA e voz, escolha onde a fala é reconhecida:
  - **Automático** (padrão): no computador quando o idioma já está baixado; senão, como antes.
  - **No computador**: o reconhecimento do próprio Chrome/Edge (139+), sem mandar áudio. Um botão baixa o pacote do idioma uma vez (cerca de 60 MB).
  - **Whisper local**: um servidor Whisper no seu computador (whisper.cpp, Speaches ou LocalAI), com botão para testar a conexão. Funciona também no Firefox. Junto com o Ollama, a voz inteira fica no computador.
  - **Serviço do navegador**: o de sempre (o áudio vai para o Google ou a Microsoft).
- **Somente local:** a voz nunca vai para a internet, nem para ouvir, nem para ler as respostas (só vozes instaladas no computador). Sem um jeito local de ouvir, o microfone avisa o que fazer em vez de usar a nuvem. Se a IA for de nuvem, as opções avisam
- 🔒 / ☁ na tela de voz e no indicador da palavra de ativação mostram onde a voz está sendo processada
- 🪟 **Janelas lembram o estado (#50):** um widget maximizado continua maximizado numa aba nova, ao recarregar e ao reabrir o navegador (minimizado já ficava salvo). Esc, o botão ou um clique fora desfazem. Só um widget fica maximizado por vez, e as outras abas abertas acompanham
- Correção: salvar algo num widget (minimizar, mover, maximizar) redesenhava todos os widgets da aba, apagando o que estava sendo digitado. O navegador devolve os dados com as chaves em outra ordem e a NeuroTab achava que o layout tinha mudado

## v0.7.2.3 — 2026-11-16
**Rotas que funcionam e trânsito ao vivo pelo cérebro.**

- Rotas: o servidor de rotas do OpenStreetMap recusava os pedidos e toda rota terminava em "Não achei um caminho pela rua". Agora a NeuroTab tenta três servidores gratuitos em ordem (FOSSGIS OSRM, FOSSGIS Valhalla e o servidor de demonstração do OSRM); se todos falharem, a mensagem diz o motivo de cada um. Na primeira rota depois da atualização, o navegador pede a permissão de novo, por causa dos servidores novos (#43)
- "Como está o trânsito no centro de BH?", no cérebro ou por voz, abre o mapa ao vivo do Waze no lugar citado, com o widget Trânsito maximizado, em vez de a IA dizer que não tem acesso ao trânsito. Sem lugar ("como está o trânsito?"), mostra perto de casa
- O lugar procurado pode virar favorito ali mesmo: "⭐ Salvar centro de BH"
- Siglas de cidades viram o nome inteiro na busca de endereços: BH, SP, RJ, POA, BSB, JF… ("centro de BH" vira "Centro, Belo Horizonte")
- A IA é avisada de que a NeuroTab mostra o trânsito ao vivo e traça rotas, para não responder que não consegue

## v0.7.2.2 — 2026-11-16
**A rota aparece no widget Trânsito, sem abrir outro site.**

- "Traçar rota para…" (no cérebro ou por voz) agora desenha o trajeto no próprio widget Trânsito, que se maximiza sozinho. Se o widget não estiver na tela, ele é acrescentado, sem apagar a conversa com o cérebro. Esc volta ao tamanho normal (#43)
- Mapa próprio com o caminho pelas ruas (OpenStreetMap): distância, tempo sem o trânsito de agora e passo a passo. Arraste para mover, roda do mouse ou ＋/－ para aproximar, ⟲ para enquadrar
- Novo botão 🧭 no widget: escolha a origem, digite o destino (local salvo, endereço ou nome do lugar) e o modo (carro, a pé ou bicicleta)
- Favoritos no próprio widget: botão "⭐ Salvar local" sempre à vista, "⭐ Salvar destino" depois de traçar uma rota e "🧭 Salvar rota" quando origem e destino são favoritos. Rotas salvas ganham o botão "🧭 Traçar"
- Google Maps e Waze continuam disponíveis, mas só abrem se você clicar
- O mapa usa ladrilhos do OpenStreetMap e troca de servidor sozinho se um deles recusar o acesso

## v0.7.2.1 — 2026-11-16
**Correção: o cérebro traça rotas de novo.**

- Com uma IA configurada, "traçar rota para…" era enviado à IA, que respondia que não consegue traçar rotas. Agora o pedido de rota é resolvido na própria NeuroTab, com ou sem IA: a resposta traz o trajeto e os botões do Google Maps e do Waze (#43)
- Entende mais jeitos de pedir: "qual a rota para…", "abre o mapa até…", "quero ir para…", "de casa até o centro" (origem e destino pelo texto) e o nome do assistente antes da vírgula ("Verônica, traça a rota pro trabalho"). "Traçar rota" sem destino pergunta para onde
- Voz: rota para um lugar que não está salvo no widget de mapas também abre o Google Maps, em vez de cair na IA
- "A melhor rota para emagrecer" continua indo para a IA: destino que começa com verbo não é lugar

## v0.7.2 — 2026-11-15
**O assistente ganha nome e as janelas param de se atropelar.**

- Voz: dê um nome ao assistente (ex.: Verônica) e escolha a frase de ativação, só o nome ou algo como "Acorde Verônica", com sugestões prontas em português, inglês e espanhol. A frase entende pequenos erros do reconhecimento ("Berônica", "acorda") e frases curtas só valem exatas, para não disparar à toa (#15)
- Voz: bipe curto ao ouvir a frase (opcional), "cancelar" desiste do pedido e a escuta do comando encerra sozinha se ninguém falar (5, 8 ou 15 segundos)
- Voz: o indicador mostra sempre o estado: aguardando a frase, ouvindo o comando, processando, pausada ou microfone bloqueado
- Janelas: a ordem das camadas não muda mais com o uso (antes, clicar no 🎙, num aviso ou num menu podia deixá-los por cima de janelas importantes); menus e a previsão do tempo nunca saem da tela e viram para cima quando falta espaço; Esc fecha uma coisa de cada vez, a de cima primeiro (#35)
- Documentação: `docs/dev/VOZ.md` (como a voz funciona e limites de cada navegador) e regras de camadas em `docs/dev/ARQUITETURA.md`

## v0.7.1 — 2026-11-13
**O cérebro conhece seus locais e trajetos, e os widgets ganham maximizar e minimizar.**

- Mapas: o cérebro responde sobre os locais e rotas salvos no widget 🚦 Trânsito, como "quanto tempo até o trabalho?", "qual o endereço da academia?" e "quais rotas eu tenho?". Endereço, distância em linha reta e listas funcionam até sem IA; as respostas trazem botões do Google Maps e do Waze (trânsito ao vivo) e "🛣 Tempo pela rua" (OpenStreetMap, sem trânsito, pede permissão na primeira vez). Também por voz, em português, inglês e espanhol (#43)
- Privacidade: nova opção "Enviar locais salvos à IA" (ligada por padrão; os endereços só vão quando a pergunta é sobre lugares)
- Widgets: botões para maximizar (ocupa a área útil; Esc ou clique fora restauram), minimizar (fica só o cabeçalho, sem perder nada; o estado fica salvo) e restaurar, no modo grade e no livre (#18)
- Por dentro: barramento de eventos entre as partes da nova aba (#5) e contrato dos widgets com limpeza automática ao desmontar (#6); documentação em `docs/dev/WIDGETS.md`

## v0.7.0 — 2026-11-12
**Arquitetura modular: a nova aba dividida em partes independentes, base para as próximas versões.**

- Nova aba: o arquivo principal (1.868 linhas) foi dividido em 14 módulos em `src/newtab/`, um para cada parte da tela (barra de atalhos, busca, widgets, modo livre, voz, palavra de ativação…). Nada muda no uso; mapa em `docs/dev/ARQUITETURA.md` (#14)
- Botões flutuantes: o 🎙 e o 📷 não cobrem mais a borda dos widgets no modo grade (ex.: o "Enviar" do widget "Pergunte ao seu cérebro") (#38)
- Palavra de ativação: regras separadas em `lib/wake-word.js`, com testes (base para a v0.8)
- Layout: geometria do painel (colunas, espaço livre, encaixe) separada em `lib/layout-geometry.js`, com testes

## v0.6.3 — 2026-11-12
**Manutenção: mais segurança no que aparece na tela e base pronta para as próximas versões.**

- Segurança: todo HTML que a NeuroTab coloca na página (respostas da IA, textos traduzidos, QR Code do Pix) agora passa por uma limpeza que remove scripts, eventos e links `javascript:` antes de aparecer
- Firefox: o validador da loja não aponta mais nenhum aviso (antes eram 8)
- Release: componentes do GitHub atualizados para o Node 24 (sem avisos de versão antiga)
- Testes: Firefox 160 tem reconhecimento de voz; o teste da palavra de ativação acompanha o navegador

## v0.6.2 — 2026-11-12
**Salvar imagens de qualquer site e novos jeitos de apoiar.**

- Biblioteca de imagens: "Salvar imagem na biblioteca" agora funciona com imagens que só abrem logado (ChatGPT, Gemini, Google Fotos, Drive, webmail…), endereços `blob:` e `http:`, sites que bloqueiam cópia (hotlink) e servidores que não informam o tipo da imagem. Quando o download direto não dá, a NeuroTab pega a imagem de dentro da própria página (seu login não sai do navegador) e, em último caso, recorta a imagem da parte visível da tela
- Biblioteca de imagens: o tipo da imagem é descoberto pelos primeiros bytes (PNG, JPEG, GIF, WebP, AVIF, BMP, ICO, SVG)
- Mensagens de erro com a dica de copiar e colar quando o site não deixa extensões lerem a página
- Plano de fundo: o crédito da foto do Bing/NASA não fica mais por cima dos widgets. Virou um botão 📷 acima do botão de voz; o nome e o link aparecem ao passar o mouse (#38)
- Apoie: nova chave Pix, Ko-fi e PayPal
- Lojas: a NeuroTab está publicada no Edge, no Chrome e no Firefox; quem instala pela loja recebe as atualizações sozinho
- Release: envio automático para as lojas do Firefox, do Edge e do Chrome (e conferência das credenciais sem publicar)

## v0.6.1 — 2026-11-09
**Pronta para a loja do Firefox.**

- Firefox: declaração de dados exigida pela Mozilla desde 03/11/2026: nada é obrigatório; localização (clima e Trânsito) e envio de conteúdo à IA são opcionais e pedidos na hora de usar. Sem consentimento, nada é enviado
- Firefox: corrigido o pedido de permissão da IA, que não aparecia (o Firefox exige o pedido direto no clique)
- Firefox: versão mínima passa a ser a 140
- CI: testes num **Firefox de verdade** (Selenium) a cada push, além do Chromium
- Release: envio automático para a loja do Firefox quando as credenciais `AMO_JWT_ISSUER`/`AMO_JWT_SECRET` estiverem configuradas
- Guia de publicação: `docs/store/FIREFOX.md`

## v0.6.0 — 2026-11-09
**Fundação: testes automáticos, migrações de dados, permissões sob demanda e chaves mais protegidas.**

**Testes e CI** (#1, #16)
- 37 testes de unidade (`node:test`) e 18 de ponta a ponta (Playwright, com a extensão carregada num Chromium de verdade), sem depender de internet
- Cobrem backup e restauração, migrações, criptografia, datas e comandos de voz nos três idiomas, busca por significado, palavra de ativação, biblioteca de imagens, modo livre, camadas e permissões
- Workflow "Testes" roda a cada push e pull request; a release só é empacotada se todos passarem
- Documentação em `docs/dev/` (testes, armazenamento, segurança, permissões e matriz de navegadores)

**Migrações de dados** (#2)
- Versão do esquema em `nt_meta`; migrações sequenciais, idempotentes, gravadas de uma vez e com cópia de segurança do estado anterior
- Primeira migração: notas e tarefas antigas ganham os campos obrigatórios (tags, tipo, datas) — corrige travamentos com dados de versões antigas; clima e widgets da v0.3 convertidos
- Backups de versão mais nova são recusados com mensagem clara; os antigos são normalizados ao importar

**Permissões** (#3)
- Cotações, endereços do Trânsito e fotos do Bing/NASA deixam de ser pedidos na instalação: o acesso é pedido só quando você usa o recurso
- Novo painel **Configurações → Geral → Permissões**: o que cada acesso faz, com botões Permitir/Remover, e a lista de sites liberados individualmente
- Teste automático garante que o manifest e o mapa de permissões batem

**Chaves de API** (#4)
- Mensagens de erro dos provedores nunca mostram a chave (nem trechos dela)
- Botão 🗑 para apagar a chave salva de um provedor
- Documento `docs/dev/SEGURANCA.md` com o caminho da chave e os limites de proteção

## v0.5.7 — 2026-11-09
**Voz mais útil, colar imagens e permissões mais enxutas.**

**Voz** (#36)
- "O que eu tenho que fazer?", "o que tenho pra hoje", "quais são minhas pendências" (e equivalentes em inglês e espanhol) agora leem suas tarefas: atrasadas, de hoje e algumas sem data, em vez de irem para a IA
- Respostas longas da IA ficam numa caixa com rolagem, com listas e negrito formatados (sem asteriscos), e só fecham quando você fecha
- Corrigido erro "Cannot read properties of undefined (reading 'join')" ao perguntar à IA quando alguma nota não tinha tags

**Captura rápida** (#34)
- Cole uma imagem com **Ctrl+V**: aparece uma prévia para salvar na Biblioteca de imagens ou cancelar
- Se a área de transferência tiver texto e imagem, o texto é colado normalmente e a imagem vai para a prévia
- Validação de tipo e de tamanho (até 12 MB) e proteção contra colagem duplicada

**Biblioteca de imagens e permissões**
- Removida a permissão opcional `http://*/*`: só imagens de endereços `https://` (ou embutidas na página) podem ser salvas pelo menu; para as outras, a dica é copiar e colar na Captura rápida
- Se o navegador não aceitar o pedido de permissão direto do menu, abre uma janelinha para autorizar o site com um clique
- Código da biblioteca centralizado em `src/lib/captures.js`, usado pelo menu, pela Captura rápida e pelo widget
- Biblioteca e janela de permissão traduzidas para inglês e espanhol

## v0.5.6 — 2026-11-08
**Correção da hierarquia visual.**

- Isolado o contexto de empilhamento do conteúdo principal para impedir que widgets em modo livre ultrapassem overlays e painéis globais.
- Mantida a prioridade visual do assistente de voz, dock e notificações sobre os widgets.

## v0.5.2 — 2026-11-06
**Correção da captura de imagens.**

- Corrigida a solicitação de permissão do domínio: agora ocorre diretamente no clique do menu de contexto, preservando o gesto do usuário exigido pelo Manifest V3.
- A captura agora mostra um indicador de sucesso ou falha no ícone da extensão; ao passar o mouse, o título informa o resultado.
- Mantidas as imagens e os dados existentes na biblioteca.

## v0.5.1 — 2026-11-06
**Biblioteca visual e captura de imagens.**

- Novo comando no menu de contexto: salvar imagens diretamente na biblioteca da NeuroTab.
- Nova área/widget **Biblioteca de imagens**, com pré-visualização, data, tamanho e origem.
- Imagens armazenadas localmente no IndexedDB do navegador.
- Permissão de acesso ao domínio da imagem solicitada sob demanda (HTTP/HTTPS).
- Validação do conteúdo e limite de 12 MB por imagem.
- Exclusão de imagens salvas e liberação dos recursos temporários de visualização.
- Banco IndexedDB atualizado para a versão 3, preservando os dados existentes.

**Teste:** esta versão é destinada à avaliação funcional da captura e da biblioteca visual. Ainda é necessário validar o comportamento em Chrome, Edge e Firefox.


## v0.5.0 — 2026-11-05
**Mais inteligente e fala sua língua.**

**Busca por significado**
- Notas viram vetores (embeddings) gerados pelo seu provedor de IA: Gemini (`gemini-embedding-001`), OpenAI e OpenRouter (`text-embedding-3-small`), Ollama (`nomic-embed-text`) ou outro compatível
- Busca híbrida (palavras + significado) no widget Meu cérebro e no Ctrl+K; resultados achados pelo sentido ganham ✨
- "Pergunte ao cérebro" escolhe as notas de contexto pelo significado; com Anthropic (sem embeddings), a própria IA escolhe as notas
- Índice no IndexedDB, atualizado sozinho ao abrir uma nova aba; botões "Indexar minhas notas" e "Refazer índice"
- Desligada por padrão (Configurações → IA e voz)

**Voz**
- Comandos de voz em **inglês e espanhol**, além do português, com respostas faladas no mesmo idioma
- Lembretes e durações entendem datas e números nos três idiomas ("tomorrow at 9am", "mañana a las 9", "ten minutes")
- Conversões aceitam nomes de unidades em inglês e espanhol ("10 km to miles")
- Plano B com IA: frases fora do padrão são interpretadas pela IA e executadas
- **Palavra de ativação** (experimental, desligada por padrão): "NeuroTab, …" sem apertar nada; escuta só com a nova aba visível e em foco, desliga sozinha após 5–60 min sem uso, indicador na tela para pausar

**Backup**
- Opção "Incluir chaves de API da IA", com aviso
- Senha opcional: as chaves são criptografadas (AES-256-GCM, PBKDF2) dentro do arquivo; sem a senha, o resto do backup é restaurado sem as chaves

## v0.4.0 — 2026-11-05
**O mundo na sua nova aba.**

**Relógio e clima**
- O clima agora fica ao lado da saudação (sem widget separado); clique para ver a previsão de 5 dias
- Várias cidades: cada uma mostra hora local, diferença de fuso e temperatura; reordene e escolha a principal
- O antigo ajuste de cidade do clima é migrado automaticamente

**Novos widgets**
- 🗺 **Trânsito**: mapa do Waze, locais favoritos com ícone (casa, trabalho…) buscados por endereço, rotas salvas que abrem no Google Maps ou no Waze (carro, transporte, a pé, bicicleta); comando de voz "rota para o trabalho"
- 🖼 **Fotos**: miniatura do slide atual; o fundo pode virar **slides** com fotos do PC (guardadas no navegador), foto do dia do Bing ou da NASA
- ✅ **Hábitos**: metas diárias, sequência de dias e semana em pontinhos
- 📰 **Notícias**: feeds RSS/Atom com sugestões (g1, BBC Brasil, Agência Brasil, Tecnoblog…)
- 🎯 **Foco do dia**: uma tarefa principal que reinicia a cada dia

**Idiomas**
- Extensão em português, inglês e espanhol, conforme o idioma do navegador (Configurações → Geral → Idioma)
- A IA responde no idioma escolhido; datas e números seguem o formato local
- Site do projeto também traduzido, com seletor PT/EN/ES
- Comandos de voz continuam só em português

**Firefox e lojas**
- Pacote para Firefox 128+ gerado automaticamente (`neurotab-firefox.zip`)
- Política de privacidade, textos, capturas e guia para publicar no Edge, Firefox, Opera e Chrome (`docs/store`)

## v0.3.1 — 2026-11-05
- **Modo livre**: widgets podem ser colocados em qualquer lugar da tela (arraste pelo título), com sobreposição e camadas
- Encaixe magnético nas bordas de outros widgets e no centro da tela, com guias visuais (Alt desliga o encaixe)
- Relógio e busca também podem ser movidos e redimensionados no modo 🧩
- Ao ativar o modo livre, a posição atual da grade é preservada; "🧲 Reorganizar" refaz a grade
- Layouts salvos guardam o modo e as posições
- Em janelas estreitas (< 700 px) volta automaticamente à grade

## v0.3.0 — 2026-11-05
**Organização e voz.**

**Layout**
- Widgets **redimensionáveis**: puxe o canto ↘ (largura em colunas, altura livre; duplo clique volta à altura automática)
- **Responsivo**: 12, 6 ou 1 coluna conforme a largura; em janelas estreitas a barra de atalhos vai para o rodapé
- **Layouts salvos** (ex.: Trabalho, Casa) no modo 🧩

**Novos widgets**
- ⏱ **Relógio**: despertador (dias da semana, soneca, 5 sons), timer, pomodoro e cronômetro — com notificação e som
- 🧮 **Calculadora**: porcentagem ("200 + 10%", "15% de 200"), conversões de moedas, medidas, temperatura e datas; histórico; calculadoras de saúde opcionais (IMC, TMB/GET, água)
- 🕘 **Navegação**: sites mais visitados e abas fechadas recentemente (permissão pedida só ao usar)

**Notas e tarefas**
- **Lixeira de 30 dias** (filtro 🗑): restaurar, apagar de vez, esvaziar
- **Seleção múltipla**: concluir, adicionar tag, exportar .md ou excluir vários de uma vez
- 🧹 **Limpar concluídas** no widget de lembretes; limpeza geral nas configurações

**Voz**
- **Comandos de voz** com **Alt+Shift+V** em qualquer aba (ou Alt+M / botão 🎙 na nova aba): anotar, lembretes, timer, pomodoro, despertador, abrir atalhos, pesquisar, horas, clima, cotações, tarefas do dia, contas — e perguntas à IA
- **Escolha da voz** de leitura, velocidade e tom

**Outros**
- 🔔 **Aviso de atualização** (consulta o GitHub) e janela de **novidades** após atualizar
- Busca Ctrl+K calcula na hora ("2^10 + 5", "100 usd em brl")

## v0.2.0 — 2026-11-04
O centro da nova aba virou um **segundo cérebro**.

**Novo layout**
- Atalhos numa barra de grupos (esquerda, direita, topo ou rodapé); os atalhos abrem num painel ao passar o mouse ou clicar
- 📌 Fixar o painel aberto (posições laterais)
- Centro com relógio, saudação e **widgets** que você escolhe, reordena (arrastar) e redimensiona (P/M/G) pelo botão 🧩
- Busca universal **Ctrl+K**: atalhos, notas, web, perguntar à IA e Shift+Enter para salvar como nota

**Widgets**
- ⚡ Captura rápida (texto ou voz) com detecção de lembretes em português ("me lembre amanhã às 9h…")
- 🧠 Meu cérebro: notas, trechos, páginas, tarefas e ideias, com busca, filtros, tags e fixados
- ⏰ Lembretes e tarefas: atrasados, hoje, próximos
- 🤖 Pergunte ao seu cérebro: chat com as notas, com citações; ditado e leitura em voz alta
- 🌤️ Clima (Open-Meteo) · 📈 Cotações (moedas, cripto e B3) · 🔲 Atalhos em blocos

**Captura em qualquer página**
- Ícone da extensão abre um painel para anotar a página (com o texto selecionado já citado), salvar para ler depois e adicionar aos atalhos (atalho: Alt+Shift+N)
- Botão direito → NeuroTab → salvar trecho, página ou link no cérebro

**IA (opcional, com a sua chave)**
- Google Gemini (padrão), OpenAI, Anthropic, OpenRouter, Ollama (local) e qualquer API compatível com OpenAI
- Organiza automaticamente: título, resumo, tags, tipo e lembrete
- Chaves ficam só no navegador e não entram no backup

**Lembretes**
- Notificações do sistema com "Concluir" e "Adiar 10 min"; lembretes perdidos avisam ao abrir o navegador

**Integrações**
- Importar notas do Google Keep (via Google Takeout)
- Exportar notas em Markdown (Obsidian, Notion, Logseq…)
- Backup agora inclui as notas

**Apoie**
- Pix com QR Code e "copia e cola" gerados na extensão
- Página do projeto em GitHub Pages (`docs/`)

## v0.1.0 — 2026-11-02
Primeira versão: Speed Dial com grupos, blocos coloridos, plano de fundo, arrastar e soltar, menu do botão direito e importação do backup `.spd`.
