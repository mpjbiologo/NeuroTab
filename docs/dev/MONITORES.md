# Vários monitores (0.9.8.1)

## Como a NeuroTab sabe em qual monitor está

`lib/monitor-view.js` lê `screen.width/height`, `devicePixelRatio` (descontado o zoom da aba) e `screen.availLeft/availTop`.
Com a permissão "Gerenciamento de janelas" (Chrome e Edge, pedida só em "Detectar monitores"), usa `getScreenDetails()`:
nome real, principal e a posição de todos de uma vez. O id do monitor é um hash de tamanho, escala e posição.

Reconhecimento (`matchMonitor`): mesmo id → mesmo nome e tamanho (mudou de lugar) → sem posição, o único com o mesmo tamanho.
Dois monitores iguais lado a lado têm posições diferentes e por isso continuam separados.

A página confere a cada 2 s (e no `resize`) se mudou de monitor; se mudou, recarrega os dados.

## Itens próprios

`settings.monitors.list[id]` = `{ own: [...], over: {...} }`. Itens: `bg`, `quality`, `widgets`, `zoom`, `dock`, `group`
(campos de cada um em `MON_GROUPS`). O papel de parede e o grupo aberto de um monitor com fundo/grupo próprio ficam em
`nt_bg@id` e `nt_active_group@id`; o vídeo, em `wallpaper-video@id` no OPFS (sem ele, vale o do padrão).

## A visão dos dados

A nova aba e as Configurações registram `store.setDataView(...)`:

- `loadData()` devolve `applyView(dados, monitor)`: os itens próprios por cima do padrão.
- `saveData()` chama `splitView(efetivo, guardado, monitor)`: o que é próprio volta para o perfil do monitor; o resto vai para o padrão. A lista de monitores vem sempre do que está guardado (outra aba pode ter registrado um monitor).
- O service worker e o popup não registram visão: veem o padrão.

As fórmulas salvas do fundo animado continuam no padrão mesmo com o fundo próprio.

## Panorâmica

`panoramaSlice` cobre o retângulo de todos os monitores conhecidos com a imagem (como `cover`) e devolve o tamanho e
a posição do fundo para o monitor atual. Vale só para a imagem do padrão.
