# Publicar a NeuroTab nas lojas

Material pronto nesta pasta:

| Arquivo | Uso |
|---|---|
| `screenshot-1/2/3-{pt,en,es}.png` | Capturas 1280×800 (todas as lojas) |
| `promo-small-440x280.png` | Bloco promocional pequeno (Chrome / Edge) |
| `promo-marquee-1400x560.png` | Banner grande (opcional) |
| `../icon.png` | Ícone 128×128 |
| Política de privacidade | https://mpjbiologo.github.io/NeuroTab/privacy.html |

Pacotes (gerados por `./scripts/build.sh` ou baixados da release no GitHub):
- `neurotab.zip`: Edge, Chrome, Opera, Brave
- `neurotab-firefox.zip`: Firefox

---

## 1. Microsoft Edge Add-ons (gratuito, recomendado primeiro)

1. Acesse https://partner.microsoft.com/dashboard/microsoftedge e entre com uma conta Microsoft.
2. Cadastre-se como desenvolvedor (individual; sem custo).
3. **Create new extension** → envie `neurotab.zip`.
4. **Availability**: Public, todos os mercados.
5. **Properties**: categoria *Productivity*; URL da política de privacidade (acima); site `https://mpjbiologo.github.io/NeuroTab/`; suporte `https://github.com/mpjbiologo/NeuroTab/issues`.
6. **Store listings**: adicione Português (Brasil), English e Español com os textos abaixo, as capturas do idioma e o bloco 440×280.
7. **Submit**. A revisão costuma levar de 1 a 7 dias úteis.

## 2. Firefox Add-ons (AMO, gratuito)

Passo a passo completo, com atualizações automáticas pelo GitHub: **[FIREFOX.md](FIREFOX.md)**.

## 3. Opera Add-ons (gratuito)

1. https://addons.opera.com/developer/ → *Upload new extension* → envie `neurotab.zip`.
2. Mesmos textos e capturas. A revisão é manual e pode demorar algumas semanas.

## 4. Chrome Web Store (taxa única de US$ 5)

Passo a passo completo, com os textos para colar, em [`CHROME.md`](CHROME.md). Atenção: na aba **Privacy**, marque **Location** e **Website content** em *Data usage*, porque o Chrome conta como coleta qualquer dado enviado a serviços externos, mesmo os escolhidos pelo usuário.

> Depois de publicada, a loja atualiza a extensão sozinha. O aviso de atualização via GitHub continua útil para quem instalou pelo zip.

---

## Textos da listagem

### Português (Brasil)

**Nome:** NeuroTab — nova aba com segundo cérebro

**Resumo (até 132 caracteres):**
Atalhos, notas, lembretes, IA, clima, trânsito e voz numa nova aba bonita e privada. Sucessora moderna do Speed Dial.

**Descrição:**
A NeuroTab troca a nova aba do navegador por um painel pessoal: seus atalhos numa barra lateral e, no centro, um "segundo cérebro" com o que importa no seu dia.

• Atalhos em grupos, com importação do backup do Speed Dial (.spd)
• Notas, ideias e tarefas com busca, tags e lixeira de 30 dias; importação do Google Keep e exportação em Markdown
• Lembretes com linguagem natural ("amanhã às 9h") e notificações
• IA opcional (Gemini, OpenAI, Claude, OpenRouter ou Ollama local): organiza notas e responde perguntas sobre elas
• Comandos de voz em português, inglês e espanhol, palavra de ativação opcional e leitura em voz alta
• Busca por significado: encontra notas pelo sentido, não só pelas palavras
• Relógio e clima juntos, com outras cidades e fusos horários
• Trânsito com seus locais e rotas favoritas (Waze e Google Maps)
• Widgets: cotações, despertador, timer, pomodoro, calculadora, hábitos, notícias RSS, foco do dia, slides de fotos
• Widgets redimensionáveis, em grade ou soltos em qualquer lugar da tela
• Em português, inglês e espanhol

Privacidade: sem conta, sem servidor, sem analytics. Seus dados ficam no navegador. Código aberto no GitHub.

### English

**Name:** NeuroTab — new tab with a second brain

**Summary:**
Shortcuts, notes, reminders, AI, weather, traffic and voice in a beautiful, private new tab. A modern Speed Dial successor.

**Description:**
NeuroTab replaces your browser's new tab with a personal dashboard: shortcuts in a side bar and, in the center, a "second brain" with what matters in your day.

• Grouped shortcuts, with import from Speed Dial backups (.spd)
• Notes, ideas and tasks with search, tags and a 30-day trash; Google Keep import and Markdown export
• Reminders with notifications
• Optional AI (Gemini, OpenAI, Claude, OpenRouter or local Ollama): organizes notes and answers questions about them
• Voice commands in English, Portuguese and Spanish, an optional wake word, and read-aloud
• Search by meaning: find notes by what they mean, not just the words
• Clock and weather together, with other cities and time zones
• Traffic with your favorite places and routes (Waze and Google Maps)
• Widgets: quotes, alarm, timer, pomodoro, calculator, habits, RSS news, daily focus, photo slideshow
• Resizable widgets, in a grid or placed anywhere on the screen
• In English, Portuguese and Spanish

Privacy: no account, no server, no analytics. Your data stays in your browser. Open source on GitHub.

### Español

**Nombre:** NeuroTab — nueva pestaña con segundo cerebro

**Resumen:**
Accesos directos, notas, recordatorios, IA, clima, tráfico y voz en una nueva pestaña bonita y privada. Sucesora de Speed Dial.

**Descripción:**
NeuroTab cambia la nueva pestaña del navegador por un panel personal: tus accesos directos en una barra lateral y, en el centro, un "segundo cerebro" con lo importante de tu día.

• Accesos directos en grupos, con importación de copias de Speed Dial (.spd)
• Notas, ideas y tareas con búsqueda, etiquetas y papelera de 30 días; importación de Google Keep y exportación en Markdown
• Recordatorios y notificaciones
• IA opcional (Gemini, OpenAI, Claude, OpenRouter u Ollama local): organiza notas y responde preguntas sobre ellas
• Comandos de voz en español, portugués e inglés, palabra de activación opcional y lectura en voz alta
• Búsqueda por significado: encuentra notas por su sentido, no solo por las palabras
• Reloj y clima juntos, con otras ciudades y husos horarios
• Tráfico con tus lugares y rutas favoritas (Waze y Google Maps)
• Widgets: cotizaciones, alarma, temporizador, pomodoro, calculadora, hábitos, noticias RSS, foco del día, presentación de fotos
• Widgets redimensionables, en cuadrícula o en cualquier lugar de la pantalla
• En español, portugués e inglés

Privacidad: sin cuenta, sin servidor, sin analítica. Tus datos se quedan en el navegador. Código abierto en GitHub.

---

## Justificativas de permissão (Chrome / Edge, em inglês)

**Single purpose:** Replaces the new tab page with a personal dashboard of shortcuts, notes, reminders and widgets.

| Permission | Justification |
|---|---|
| storage, unlimitedStorage | Stores the user's shortcuts, notes, tasks, settings and background photos locally. |
| contextMenus | "Save to NeuroTab" right-click menu for selected text, links and pages. |
| activeTab, scripting | Reads the title, URL and selected text of the current tab when the user saves it from the popup or menu, and the image the user right-clicks (from inside the page, or cropped from a capture of the visible tab when needed). Only on user action; everything stays local. |
| favicon | Shows site icons for shortcuts. |
| alarms | Fires reminders, alarms, timers and pomodoro, and the periodic update check. |
| notifications | Shows reminder, alarm and timer notifications. |
| search | Sends web searches to the user's default search engine (chrome.search.query), respecting the browser's settings. |
| offscreen | Plays the alarm/timer sound from the background. |
| topSites, sessions, tabs (optional) | "Browsing" widget: most-visited sites and recently closed tabs. Requested only when the user enables the widget. |
| Host: open-meteo.com | Weather and city search. |
| Optional host: awesomeapi.com.br, brapi.dev | Currency and stock quotes widget. Requested when the user enables the widget. |
| Optional host: nominatim.openstreetmap.org | Address search for saved places in the traffic widget. Requested on first search. |
| Optional hosts: routing.openstreetmap.de, valhalla1.openstreetmap.de, router.project-osrm.org | Free OpenStreetMap routers (tried in order, so one being down does not break it): draws the route, distance and travel time inside the traffic widget when the user asks for a route. Only the two points of the trip are sent. Requested on first use. |
| Optional host: bing.com, api.nasa.gov | Photo-of-the-day background slideshow. Requested when the user picks that source. |
| Host: api.github.com | Checks GitHub for new releases. |
| Optional hosts (AI providers, https://*/*) | Requested only when the user configures an AI provider or adds an RSS feed. |

**Remote code:** No. All code is included in the package.

**Data usage:** The extension does not collect or transmit user data to the developer. User content is sent only to third-party services the user explicitly configures (e.g., their own AI provider key).

## Acompanhar a revisão nas lojas

As lojas não avisam quando aprovam. O fluxo **Situação nas lojas** (`.github/workflows/lojas-situacao.yml`) consulta as três a cada 3 horas, e também 15 minutos depois de cada release. Ele mantém a issue **📦 Situação nas lojas** com a versão publicada e a versão em revisão de cada loja.

Quando algo muda (uma loja publicou, recusou ou começou a revisar), entra um comentário na issue mencionando o dono do repositório, e o GitHub avisa por e-mail e no app. Para tirar a dúvida na hora: Actions → *Situação nas lojas* → **Run workflow**.

No Edge, só dá para ver a versão publicada: a API da Microsoft não informa a revisão.

- **Google Play (app Android NeuroTab Connect):** passo a passo, textos e respostas dos formulários em [PLAY.md](PLAY.md).
