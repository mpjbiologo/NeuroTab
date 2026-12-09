# Matriz de navegadores

Versões mínimas: **Chrome/Edge 116+** (Manifest V3 com service worker, `offscreen`, `navigator.locks`) e **Firefox 140+** (`strict_min_version` no pacote do Firefox; é a versão que controla o consentimento de dados e a ESR que empresas usam).

Legenda: ✅ automatizado no CI · 🖐 testar à mão antes de publicar · ➖ não se aplica / limitação conhecida

No CI (`.github/workflows/ci.yml`):
- **Chromium** (Playwright, `tests/e2e`, ~160 testes): a suíte toda. Para rodar noutra versão do Chromium, `NT_CHROME=/caminho/do/chrome npm run test:e2e` (precisa ser um Chrome com suporte a extensões, não o "headless shell").
- **Firefox atual** e **Firefox 140 ESR** (Selenium + geckodriver, `tests/firefox`): `smoke.test.js` e `matrix.test.js`. Localmente: `./scripts/build.sh && npm run test:firefox`; outra versão com `FIREFOX_BIN=/caminho/do/firefox`.

| Recurso | Chromium (CI) | Firefox (CI: atual + 140 ESR) | Edge | Chrome | Observações |
|---|---|---|---|---|---|
| Instalar e abrir nova aba, configurações, popup e todas as páginas | ✅ | ✅ | 🖐 | 🖐 | Firefox: as 13 páginas e as 44 páginas das Configurações, sem erro de JavaScript |
| Interface em pt/en/es | ✅ | ✅ | 🖐 | 🖐 | |
| Atalhos, grupos, busca (Ctrl+K), calculadora | ✅ | ✅ (busca) | 🖐 | 🖐 | |
| Captura rápida com lembrete (alarme criado) | ✅ | ✅ | 🖐 | 🖐 | |
| Todos os widgets juntos, nos três temas | ✅ | ✅ | 🖐 | 🖐 | |
| Dock com contraste automático sobre o papel de parede | ✅ | ✅ | 🖐 | 🖐 | |
| Fundo animado (30 estilos + fórmula) e vídeo de fundo | ✅ | ✅ (estilos) | 🖐 | 🖐 | Estilos de ponto (fractais, plasma, fórmula) usam WebGL; sem ele, o processador |
| Fundo animado com o som: microfone | ✅ (microfone simulado) | 🖐 | 🖐 | 🖐 | |
| Fundo animado com o som: aba do navegador | ➖ | ➖ | 🖐 | 🖐 | `tabCapture` + offscreen: só Chrome/Edge; o clique no ícone da NeuroTab não é automatizável |
| Fundo animado com o som: computador (Ponte) | ➖ | ➖ | 🖐 | 🖐 | WASAPI loopback: só Windows; as contas (FFT, faixas) têm teste em Go |
| Pausar o fundo animado na bateria | ➖ | ➖ | 🖐 | 🖐 | `navigator.getBattery` não existe no Firefox |
| Consentimento de dados (localização, conteúdo para IA) | ➖ | 🖐 | ➖ | ➖ | Só no Firefox: pedido ao adicionar cidade, buscar endereço ou salvar a IA |
| Backup e restauração (com e sem chaves) | ✅ | 🖐 | 🖐 | 🖐 | |
| Migração de dados antigos e IndexedDB | ✅ | ✅ | 🖐 | 🖐 | |
| Uso do armazenamento | ✅ | ✅ | 🖐 | 🖐 | `storage.local.getBytesInUse` só existe no Firefox 145+; antes, estimativa |
| Biblioteca de imagens: colar | ✅ | 🖐 | 🖐 | 🖐 | |
| Biblioteca de imagens: menu "Salvar imagem" | ➖ | 🖐 | 🖐 | 🖐 | O pedido de permissão no menu não é automatizável; há janela de reserva |
| Leitura de texto em imagens (Tesseract) | ✅ | ✅ | 🖐 | 🖐 | Baixa o idioma da internet na primeira vez |
| IA (Gemini etc.) e busca por significado | ✅ (simulada) | 🖐 | 🖐 | 🖐 | Testar com uma chave real |
| Comandos de voz e palavra de ativação | ✅ (simulada) | 🖐 | 🖐 | 🖐 | Firefox até a 159 não tem reconhecimento de voz (a opção some); a partir da 160 tem |
| Leitura em voz alta | ✅ (simulada) | 🖐 | 🖐 | 🖐 | |
| Notificações (lembretes, despertador, timer, Defesa Civil, atualização, celular) | ➖ | ✅ (criação) | 🖐 | 🖐 | Firefox: sem botões; o clique faz a ação principal (ver abaixo) |
| Som de lembretes e alarmes | ➖ | 🖐 | 🖐 | 🖐 | offscreen (Chromium) / página de fundo (Firefox) |
| Permissões opcionais (Permitir/Remover) | ✅ (painel) | ✅ (painel) | 🖐 | 🖐 | O clique em "Permitir" do navegador é manual |
| Mapa do Waze, Bing, NASA, RSS reais | ➖ | 🖐 | 🖐 | 🖐 | Dependem de serviços externos |

## Limitações conhecidas (e como a NeuroTab lida)

- **Notificações no Firefox** (`src/lib/notify.js`): o Firefox recusa a notificação inteira quando ela traz botões, `requireInteraction` ou `silent`. O adaptador tira essas opções só no Firefox e acrescenta a dica do clique; o clique faz a ação principal:
  - lembrete → abre a nota;
  - despertador e timer → param o som;
  - atualização → abre as novidades;
  - ligação e notificações do celular → abrem a nova aba.

  Ações secundárias (Adiar, Soneca, Repetir, Recusar, Dispensar no celular) ficam só no Chrome e no Edge. Toda notificação passa pelo adaptador (um teste unitário garante).
- **`storage.local.getBytesInUse`**: só no Chrome/Edge e no Firefox 145+. Antes disso, `localBytes()`/`localUsage()` estimam pelo tamanho dos dados.
- **`offscreen`** (som contínuo e área de transferência em segundo plano): só Chrome/Edge. No Firefox, o som toca na página de fundo e a área de transferência só é lida com uma nova aba aberta.
- **`system.cpu`/`system.memory`**: só Chrome/Edge; no Firefox, o widget Sistema usa a Ponte.

## Roteiro rápido de teste manual (10 min)

Para o Edge e o Chrome reais, e o que no Firefox não é automatizável:

1. Instalar o zip; abrir uma nova aba; conferir relógio, clima e saudação.
2. Configurações → Geral → Idioma: trocar para English e Español e voltar.
3. Captura rápida: salvar uma nota com "me lembre em 1 minuto de testar"; esperar a notificação e o som. Clicar nela.
4. Colar uma imagem (Ctrl+V) e salvar; botão direito numa imagem de um site → NeuroTab → Salvar imagem.
5. Widget Cotações → Permitir; Trânsito → buscar um endereço.
6. IA e voz: salvar uma chave, "Testar", ligar a busca por significado e indexar.
7. 🎙 (Alt+Shift+V): "o que eu tenho que fazer?" e "timer de 1 minuto".
8. Backup com chaves e senha; apagar a chave; importar o backup.

Anote o navegador e a versão no texto da release ("Testado em: Edge 1xx, Firefox 1xx").
