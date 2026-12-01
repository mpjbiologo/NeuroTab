# Calculadora (0.9.3.8)

O widget (`src/widgets/calc.js`) e a página em tela cheia (`src/calc.html` + `src/calc-page.js`) usam as **mesmas telas**, de `src/widgets/calc-views.js`. Cada tela recebe um `env`:

| Campo | Widget | Página |
|---|---|---|
| `compact` | `true` (menos linhas de histórico, tabela curta, gráfico em uma coluna) | `false` |
| `state` / `save()` | `settings.widgets[].calc` (com pausa de 600 ms) | `nt_calc_page` no `chrome.storage.local` |
| `openPage(aba, params)` | abre `calc.html#aba?p=…` com `chrome.tabs.create` (com `window.open` a página nasce sem as APIs da extensão) | troca de aba na própria página |

## Peças

| Arquivo | O que faz |
|---|---|
| `src/lib/calc.js` | Aba **Básica** (de antes): contas com a regra brasileira de porcentagem, conversões de moeda/medida/temperatura, datas e as fórmulas de **Saúde**. |
| `src/lib/calc-engine.js` | Motor da **Científica**, **Gráficos** e **Livre** sobre o math.js: `toMathExpr` (vírgula decimal fora de parênteses, ×, ÷, −, π, √, ², sen/tg/raiz, log = base 10, ln = natural), `createEngine` (graus/radianos/grados, Ans, memória, variáveis, `compile` para gráficos), `formatValue` (número, complexo, matriz, unidade), `stats`, `bases`, `CONSTANTS`. |
| `src/lib/calc-fin.js` | Matemática financeira pura (taxas em % por período, sinais da HP 12C): `tvm`, `amortization` (SAC/Price), `npv`, `irr`, `payback`, conversões de taxa, juros, descontos, markup/margem, inflação. `FIN_FUNCS` expõe tudo às expressões (nomes em português e inglês). |
| `src/lib/plot.js` | `parseSeries` (y = f(x), r = f(θ), (x(t), y(t)), x = …; y = …), `parseData`, `linearFit`, `prepare`/`sample`, `analyze` (raízes, extremos, intersecções), `autoView`, `toSVG`, `toCSV`. |
| `src/lib/calc-free.js` | Modo **Livre**: prompt que pede JSON com passos (`nome`, `rotulo`, `expr`); `runPlan` avalia cada passo no motor local. **A IA nunca dá o número**, só a expressão. |
| `src/vendor/mathjs/math.mjs` | math.js 15.3.0 (Apache-2.0) embrulhado como módulo ES por `scripts/vendor-mathjs.mjs`. Não usa `eval`/`Function`. |
| `src/calc.css` | Estilo do widget e da página (só tokens do tema). |

## Regras
- Vírgula: fora de parênteses, entre dígitos, é decimal (`3,5*2`); dentro, separa argumentos (`nCr(5, 2)`); o botão `,` da científica insere ponto quando o cursor está dentro de parênteses.
- Gráficos sempre em **radianos**; a científica guarda o modo de ângulo escolhido.
- Modo Livre usa a central de IA (`complete`, tarefa `chat`, consentimento e Reserva de sempre). Sem IA configurada, a aba mostra aviso e link para Configurações → IA.
- Históricos: `nt_calc_history` (básica) e `nt_calc_sci_history` (científica), ambos na categoria "Históricos" do Armazenamento.

## Testes
- `tests/unit/calc-pro.test.js`: motor (escrita brasileira, ângulos, complexos, matrizes, unidades, bases, estatística), financeira (HP 12C nos cinco sentidos, SAC/Price, VPL/TIR, taxas…), gráficos (tipos, análise, SVG/CSV, ajuste) e o modo Livre.
- `tests/e2e/calc.test.js`: teclado, científica, estatística/bases, saúde fixa, financeira (com CSV), Livre com e sem IA, tela cheia com gráficos e exportação PNG/SVG/CSV.
