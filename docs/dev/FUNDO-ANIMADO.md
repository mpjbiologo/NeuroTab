# Fundo animado (0.9.8.0)

Código em `src/lib/anim/`:

| Arquivo | O que faz |
|---|---|
| `styles.js` | Os 30 estilos e a "Minha fórmula". Tipo `2d` (canvas comum) ou `pixel` (uma conta por ponto: GLSL na placa de vídeo e versão `cpu` de reserva). `trail` = não apaga a tela a cada quadro |
| `engine.js` | O motor: resolução reduzida, limite de quadros, pausa com a aba escondida (requestAnimationFrame), "reduzir movimento" (um quadro parado), bateria, freio automático (resolução → quadros → quase parado), WebGL com reserva no processador, `renderStill` para as miniaturas |
| `formula.js` | Analisador das fórmulas: só números, as variáveis e as funções da lista; vira árvore, que roda em JS (`toJS`) ou GLSL (`toGLSL`). Nunca usa `eval` |
| `audio.js` | Faixas do som (`bandsFrom`), ganho automático (`createLeveler`) e as fontes: microfone (na página), aba e Ponte (pelo `BroadcastChannel` `nt-audio`) |
| `settings.js` | Opções (`sanitizeAnim`, `sanitizeVideo`), cores (`paletteFor`) e exportar/importar fórmulas |
| `video-store.js` | O vídeo de fundo no OPFS (fora do backup) |

Na nova aba, `src/newtab/anim-bg.js` liga o motor ou o vídeo dentro de `#bg` e entrega um quadro ao contraste automático (`setLiveWall` em `wall-contrast.js`) a cada 8 s e logo depois de trocar o estilo.

## Som

- **Microfone:** `getUserMedia` na própria página (sem tocar de volta).
- **Aba (Chrome/Edge):** o popup pede `tabCapture` e `getMediaStreamId` com o clique da pessoa; o fundo da extensão recria o documento invisível com o motivo `USER_MEDIA`; o `offscreen.js` captura o som da aba, devolve-o à saída (a aba continua tocando) e publica só os níveis no canal.
- **Ponte (Windows):** o fundo da extensão abre `connectNative` com `{type:"audio"}` enquanto alguma nova aba pedir (sinal a cada 5 s; fecha depois de 15 s sem sinal) e repassa os níveis ao canal.

## Fórmula: segurança

A fórmula é texto de outra pessoa (exportar/importar). Por isso:
- o analisador recusa qualquer símbolo fora de `+ - * / ^ % ( ) , ; =`, nomes fora das listas (inclusive `constructor`, `__proto__`) e funções com o número errado de valores;
- limites de tamanho (600 caracteres, 400 nós, 24 passos, 30 parênteses);
- o GLSL é gerado só a partir da árvore validada; divisão e `mod` por zero dão 0.

Testes: `tests/unit/anim-formula.test.js`, `anim-settings.test.js`, `tests/e2e/anim-bg.test.js`, `anim-options.test.js`, `tests/firefox/matrix.test.js` e `ponte/audio_test.go`.

## Qualidade (0.9.8.1)

`lib/anim/quality.js` (`renderPlan`): o tamanho do canvas segue a opção **Qualidade** (`auto`, `low` 540p, `sd` 720p,
`hd` 1080p, `qhd` 1440p, `uhd` 2160p, `native`) sobre os pixels reais (página × `devicePixelRatio`), nunca acima do monitor.
Os desenhos 2D continuam num tamanho lógico (metade da página) e o motor aplica `setTransform` para ampliar: o visual
não muda com a resolução, só fica mais nítido. Na Automática, o freio reduz a resolução (até 25%); nas opções fixas,
reduz os quadros por segundo e chama `onHeavy` (a nova aba avisa uma vez). Sem WebGL, os estilos de ponto ficam em até 1080p.
