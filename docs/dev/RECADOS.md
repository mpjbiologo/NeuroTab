# Recados do desenvolvedor (0.9.8.5)

O "!" acima dos botões do canto da nova aba (e no ícone da extensão) mostra recados do desenvolvedor.

## De onde vêm

1. **Dentro da extensão** — `BUILTIN` em `src/lib/notices.js`. Chegam com cada versão.
2. **Do site** — `docs/recados.json`, publicado em `https://mpjbiologo.github.io/NeuroTab/recados.json`.
   A extensão busca no máximo uma vez a cada 20 h (alarme `notices`, a cada 6 h), sem cookies e sem enviar nada.
   Serve para avisar algo **sem lançar versão**: edite o arquivo, faça commit na `main` e o GitHub Pages publica.
   Desligável em Configurações → Privacidade e sistema → Atualizações → "Buscar recados no site do projeto".

## Formato

```json
{
  "version": 1,
  "notices": [
    {
      "id": "manutencao-sync",
      "kind": "important",
      "start": "2027-01-10",
      "until": "2027-01-20",
      "minVersion": "0.9.8.5",
      "maxVersion": "0.9.999",
      "title": { "pt": "⚠️ Sincronização em manutenção", "en": "⚠️ Sync under maintenance", "es": "⚠️ Sincronización en mantenimiento" },
      "body": { "pt": ["Parágrafo.", "• item de lista"], "en": ["..."], "es": ["..."] },
      "links": [{ "label": { "pt": "Saiba mais", "en": "Learn more" }, "url": "https://github.com/mpjbiologo/NeuroTab/issues/150" }],
      "actions": ["share", "feedback", "rate"]
    }
  ]
}
```

- **id**: minúsculas, números e hífen (3 a 40). Um id do site igual a um de dentro é ignorado.
- **kind**: `news` (some depois de "Entendi"), `ask` (volta toda semana até "Não mostrar de novo"), `important` (aparece até nos 3 primeiros dias de quem instalou agora).
- **title** e **body** precisam ter `pt`; `en` e `es` são opcionais (sem eles, aparece o português). `body` é uma lista de parágrafos; os que começam com `• ` viram lista.
- Só **texto puro**: HTML aparece como texto. Até 10 recados, 64 KB.
- **links**: até 3, só para o site do projeto, o repositório e as páginas da NeuroTab nas lojas.
- **actions**: `share` (compartilhar), `feedback` (GitHub e e-mail), `rate` (as três lojas, a do navegador em destaque).
- **start/until**: datas `AAAA-MM-DD` no fuso de quem usa. **minVersion/maxVersion**: faixa de versões.

## Quando o "!" aparece

- Nunca nos 3 primeiros dias depois de instalar, nem antes do tour da nova aba (exceto `important`).
- Quem já usava quando a 0.9.8.5 chegou entra sem carência.
- Fechar a janelinha (✕, Esc, clique fora) vale "Lembrar na próxima semana".
- Configurações → Privacidade e sistema → Atualizações lista todos, com "Ver de novo".
