# Armazenamento e migrações

## Onde cada dado fica

| Onde | Chave / store | Conteúdo |
|---|---|---|
| `chrome.storage.local` | `nt_data` | Grupos, atalhos e todas as configurações (`settings`) |
| | `nt_brain` | Notas, tarefas, ideias, páginas e trechos |
| | `nt_trash` | Itens apagados (guardados por 30 dias) |
| | `nt_bg` | Imagem de fundo fixa (data URL) |
| | `nt_alarms`, `nt_timer`, `nt_pomo`, `nt_stopwatch`, `nt_sound` | Relógio |
| | `nt_habits`, `nt_focus` | Widgets Hábitos e Foco do dia |
| | `nt_pilot` | NeuroPilot: sugestões adiadas, dispensadas e silenciadas, e um histórico mínimo (regra, ação e quando; nunca o conteúdo) |
| | `settings.phoneFin` (em `nt_data`) | NeuroTab Connect: lançar nas Finanças o que vem do celular, avisar, e para qual conta ou cartão vai cada banco |
| | `nt_finance.openFinance` | Open Finance (0.9.7): Client ID e Client Secret da Pluggy (o segredo só é gravado com o cofre ligado; sem cofre fica vazio), IDs dos itens com contas e saldos, para qual conta ou cartão vai cada conta, busca automática e a última sincronização |
| | `nt_pluggy_key` (`chrome.storage.session`) | Chave temporária da API da Pluggy (2 h), apagada ao fechar o navegador |
| | `nt_receipts` | Comprovantes achados nas imagens: id da imagem, valor, data, de quem, para quem e a decisão (pendente, lançado, não é comprovante). Até 200 |
| | `nt_study` | Modo Estudante: projetos, tópicos (resumo, mapa e ids das fontes do cérebro), cards com o agendamento SM-2, revisões, questionários, tentativas, glossário, cronograma e meta diária. Entra no backup |
| | `nt_onboarded`, `nt_layout_undo` | Boas-vindas já vistas e o layout de antes do último "Montar meu layout" (para desfazer) |
| | `nt_meta` | Versão do esquema (`schema`) e histórico de migrações |
| | `nt_migration_backup` | Cópia de `nt_data`, `nt_brain` e `nt_trash` antes da última migração |
| | `nt_update`, `nt_whatsnew`, `nt_cache_*`, `nt_wx_*` | Avisos e caches (podem ser apagados sem perda) |
| `chrome.storage.local` | `nt_clipboard_cfg.share.lan.ble` | Bluetooth com o app (0.9.7.3, em teste): a Ponte também se conecta ao celular por Bluetooth LE |
| `chrome.storage.local` | `nt_phone_out` | Do computador para o celular (0.9.7.1): o que foi mandado com "📱 Enviar para o celular" nos últimos 3 dias (até 30), para mandar de novo quando a Ponte reabrir |
| `chrome.storage.local` | `nt_data.settings.phoneApp` | Lembretes no celular (`alerts`) e "Colar direto" (`autoCopy`) |
| `chrome.storage.session` | `nt_phone_notifs` | Celular (0.9.7.2): notificações abertas no celular (até 60, dos apps escolhidos no app), a ligação em curso, o celular e o resultado do último comando. Some ao fechar o navegador |
| `chrome.storage.session` | `nt_phone_nids` | Avisos do computador → notificação do celular (para "Dispensar no celular") |
| `chrome.storage.session` | `nt_connect_log` | NeuroTab Connect: o que chegou do celular nesta sessão (some ao fechar o navegador) |
| IndexedDB `neurotab` (versão 3) | `photos` | Fotos do computador para os slides |
| | `vectors` | Índice da busca por significado (pode ser refeito) |
| | `captures` | Biblioteca de imagens |

As chaves de API ficam em `nt_data.settings.ai.keys` e `nt_data.settings.brapiToken` (ver [SEGURANCA.md](SEGURANCA.md)).

## Versões

- **Esquema dos dados** (`nt_meta.schema`): versão atual em `CURRENT_SCHEMA` (`src/lib/migrations.js`).
- **Banco IndexedDB**: versão em `src/lib/idb.js`; novas stores são criadas em `onupgradeneeded`, sem apagar as existentes.
- **Backup**: o arquivo leva `schema`. Backups de versão mais nova são recusados com mensagem clara; os antigos são normalizados na importação.

## Como funciona uma migração

`migrateIfNeeded()` roda antes da primeira leitura (`loadData` e `loadItems`), uma vez por página, com trava entre abas (`navigator.locks`).

1. Lê `nt_meta.schema`. Sem meta e com dados = versão 1. Sem nada = instalação nova (só marca a versão atual).
2. Aplica em memória cada passo de `MIGRATIONS` com `to` maior que a versão atual.
3. Grava tudo de uma vez: o novo estado, a cópia `nt_migration_backup` e o `nt_meta` novo.
4. Se um passo lançar erro, **nada é gravado** além de `nt_meta.lastError`; os dados ficam como estavam.
5. Dados de uma versão mais nova (extensão voltou de versão) não são tocados.

### Criar uma migração nova

```js
// src/lib/migrations.js
{
  to: 3,
  name: 'O que muda, em uma frase',
  up(state) {            // state = { nt_data, nt_brain, nt_trash } (podem faltar)
    const s = { ...state };
    // transforme sem efeitos colaterais; rodar duas vezes precisa dar o mesmo resultado
    return s;
  },
},
```

E um teste em `tests/unit/migrations.test.js` com dados no formato antigo (fixture em `tests/fixtures/`).

### Recuperar dados depois de uma migração com problema

A cópia anterior fica em `nt_migration_backup.data`. Para restaurar, no console da página de configurações:

```js
const { nt_migration_backup: b } = await chrome.storage.local.get('nt_migration_backup');
await chrome.storage.local.set({ ...b.data, nt_meta: { schema: b.from } });
```
