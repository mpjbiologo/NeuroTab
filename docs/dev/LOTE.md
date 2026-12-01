# Seleção múltipla, ações em lote e lixeiras (0.9.3.4, #86)

## Como a pessoa usa (desde a 0.9.3.7)
- **Caixinha sempre à esquerda** de cada item nas listas que aceitam seleção (Meu cérebro, Lembretes e tarefas, Área de transferência, agenda própria na vista Lista, Biblioteca de mídias; Finanças e Lixeira já eram assim). Fica discreta (`opacity`) até passar o mouse; com algo marcado, todas acendem. Em tela de toque, sempre acesas.
- **A barra de ações aparece sozinha** quando algo é marcado e some quando nada está marcado (Cancelar, Esc ou "Desmarcar todos"). Não existe mais o botão ☑ Selecionar.
- **Clique na linha:** sem nada marcado, abre/copia o item como sempre; com algo marcado, marca (Shift = intervalo).
- Nos Lembretes, a caixinha de seleção (cor de destaque) fica antes da de concluir (verde).

## Peças

| Arquivo | O que faz |
|---|---|
| `src/lib/bulk.js` | `selection()` (marcar, Shift = intervalo na ordem visível, `all(visíveis)`, `keepOnly`), `runBulk` (um de cada vez, nunca chama de "tudo certo" o que falhou em parte) e `bulkMessage`. Sem tela. |
| `src/widgets/bulk-ui.js` | `pickBox` (caixinha com Shift), `bulkBar` (contagem, "Selecionar os N visíveis", ações, Cancelar/Esc, confirmação, Tentar de novo, Desfazer) e `openAnalyze`/`analyzeAction` (janela 🧠 Analisar). Estilo em `theme.css` (todas as páginas). |
| `src/lib/bulk-analyze.js` | Modos (Resumir, Temas e ligações, O que fazer, Perguntar), limites (60 itens, 2.000 caracteres cada, 24.000 no total) e o pedido à central de IA (`complete`, com o consentimento e a Reserva de sempre). |
| `src/lib/trash.js` | Lixeira genérica de 30 dias no `chrome.storage` (`put`, `take`, `purge`, `prune`) e `daysLeft`. |
| `src/options-trash.js` | Configurações → Lixeira (todas num lugar só) e Configurações → Atalhos → Gerenciar atalhos. |

## Onde cada lixeira fica

| Módulo | Onde | Chave |
|---|---|---|
| Meu cérebro (inclui posts e vídeos salvos) | `brain.js` (desde a 0.6) | `nt_trash` |
| Imagens da biblioteca | IndexedDB, `deletedAt` no registro; o item do cérebro ligado vai para `nt_trash` junto | — |
| Do celular | `media-inbox.js` | `nt_media_inbox_trash` |
| Área de transferência | `clipboard.js`; segue o prazo do histórico (no máximo 30 dias; "até fechar o navegador" apaga ao abrir); "Limpar tudo" apaga de vez | `nt_clipboard_trash` |
| Agenda própria | `calendar.js` (Google e por link ficam de fora) | `nt_calendar_trash` |
| Atalhos | `links-trash.js` (lembra o grupo) | `nt_links_trash` |
| Finanças | dentro do cofre, `fin.trash` (`trashTx`/`restoreTx`/`purgeTxTrash`/`pruneTxTrash`); tira as marcas de "pago" | — |

O alarme `daily` do fundo apaga o que passou de 30 dias em todas (`pruneAllTrash`); as Finanças limpam ao abrir.

## Testes
- `tests/unit/bulk.test.js`: seleção, falha parcial, lixeira genérica, área de transferência, agenda, atalhos, Finanças, "para amanhã" e a análise.
- `tests/e2e/bulk.test.js`: Meu cérebro (caixinhas sempre à vista, clique na linha abre ou marca, Shift, filtro, analisar com IA simulada, salvar nota, excluir, desfazer, Esc), lembretes, área de transferência, Biblioteca de mídias (aba Lixeira), Configurações (Lixeira e atalhos), Finanças e agenda.
