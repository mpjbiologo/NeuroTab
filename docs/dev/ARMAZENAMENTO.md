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
| | `nt_pilot` | NeuroPilot: sugestões adiadas, dispensadas e silenciadas, e um histórico mínimo (regra, ação e quando; nunca o conteúdo; até 300 ações dos últimos 60 dias, usado para aprender a hora do aviso e as regras dispensadas, 0.9.8.3) |
| | `nt_notices` | Recados do desenvolvedor (0.9.8.5): quando a NeuroTab foi vista pela primeira vez (os 3 dias de carência), recados lidos, adiados (até quando) e escondidos, e a última lista buscada no site com a hora da busca. Só neste computador |
| | `nt_options_ui` | Configurações (0.9.8.4): se as opções avançadas estão à mostra e quais páginas com novidade você já visitou (para o selo "Novo" sumir). Só neste computador |
| | `nt_learned` | O que a NeuroTab aprendeu com as correções (0.9.8.3, #137): `organize` (até 200: id da nota, trecho de até 120 letras, o que a IA sugeriu e o que a pessoa deixou: título, tags e tipo), `voice` (até 200: frase, frase normalizada, ação escolhida, usos) e `stats` (correções por mês). Só neste computador; não sincroniza nem entra no backup |
| | `settings.phoneFin` (em `nt_data`) | NeuroTab Connect: lançar nas Finanças o que vem do celular, avisar, e para qual conta ou cartão vai cada banco |
| | `nt_receipts` | Comprovantes achados nas imagens: id da imagem, valor, data, de quem, para quem e a decisão (pendente, lançado, não é comprovante). Até 200 |
| | `nt_study` | Modo Estudante: projetos, tópicos (resumo, mapa e ids das fontes do cérebro), cards com o agendamento SM-2, revisões, questionários, tentativas, glossário, cronograma e meta diária. Entra no backup |
| | `nt_onboarded`, `nt_layout_undo` | Boas-vindas já vistas e o layout de antes do último "Montar meu layout" (para desfazer) |
| | `nt_meta` | Versão do esquema (`schema`) e histórico de migrações |
| | `nt_migration_backup` | Cópia de `nt_data`, `nt_brain` e `nt_trash` antes da última migração |
| | `nt_update`, `nt_whatsnew`, `nt_cache_*`, `nt_wx_*` | Avisos e caches (podem ser apagados sem perda) |
| `chrome.storage.local` | `nt_phone_out` | Do computador para o celular (0.9.7.1): o que foi mandado com "📱 Enviar para o celular" nos últimos 3 dias (até 30), para mandar de novo quando a Ponte reabrir |
| `chrome.storage.local` | `nt_data.settings.phoneApp` | Lembretes no celular (`alerts`) e "Colar direto" (`autoCopy`) |
| `chrome.storage.local` | `nt_data.settings.anim` | Fundo animado (0.9.8.0): `style`, `palette`, `colors`, `speed`, `intensity`, `fps`, `battery`, `mouse`, `formula`, `formulas` (até 30, com nome) e `audio` (`source`: off, mic, tab, ponte; `sens`; `react`) |
| `chrome.storage.local` | `nt_data.settings.video` | Vídeo de fundo (0.9.8.0): `rate`, `name`, `size` (o arquivo em si fica no OPFS) |
| `chrome.storage.local` | `nt_parcels` | Encomendas (0.9.8.1): `list` (código, transportadora, apelido, situação, histórico de até 60 andamentos, entrega, arquivo, `ext` com o registro no 17TRACK e o trackerId do Ship24), `usage` (cota do 17TRACK e envios do mês no Ship24), `err`, `lastRun`. Só neste computador; não sincroniza nem entra no backup |
| `chrome.storage.local` | `nt_data.settings.parcels` | Preferências das encomendas: `auto`, `service`, `primary`, `every`, `archiveDays`, `notify` |
| `chrome.storage.local` | `nt_datahub_keys` → `17track`, `ship24` | Chaves dos serviços de rastreio (só no backup com "incluir chaves") |
| `chrome.storage.local` | `nt_data.settings.anim.quality` | Qualidade do fundo animado (0.9.8.1): `auto`, `low`, `sd`, `hd`, `qhd`, `uhd`, `native` |
| `chrome.storage.local` | `nt_data.settings.monitors` | Vários monitores (0.9.8.1): `on`, `autoArrange`, `panorama`, `list` (até 12: tamanho, escala, posição, nome, `own` = itens próprios, `over` = valores próprios) |
| `chrome.storage.local` | `nt_data.settings.uiZoom` | Tamanho da nova aba (zoom da aba, 67–175%) |
| `chrome.storage.local` | `nt_bg@<monitor>`, `nt_active_group@<monitor>` | Papel de parede e grupo aberto de um monitor com fundo ou grupo próprio |
| OPFS | `wallpaper-video@<monitor>` | Vídeo de fundo próprio de um monitor (sem ele, vale o vídeo do padrão) |
| OPFS (`navigator.storage.getDirectory()`) | `wallpaper-video` | O vídeo de fundo escolhido (até 300 MB). Fora do backup; apagado em "Apagar tudo" |
| `chrome.storage.session` | `nt_au_tab`, `nt_offscreen_media` | Aba sendo ouvida pelo fundo animado (id e título) e se o documento invisível foi criado com o motivo USER_MEDIA |
| `chrome.storage.local` | `nt_data.settings.trayNotify` | Avisos no ícone da Ponte na bandeja (0.9.7.10): `on` e os tipos `weather`, `updates`, `reminders`, `finance`, `prices` |
| `chrome.storage.session` | `nt_phone_notifs` | Celular (0.9.7.2): notificações abertas no celular (até 60, dos apps escolhidos no app), a ligação em curso, o celular e o resultado do último comando. Some ao fechar o navegador |
| `chrome.storage.session` | `nt_phone_nids` | Avisos do computador → notificação do celular (para "Dispensar no celular") |
| `chrome.storage.local` | `nt_tour` | Tour (0.9.7.9): `newtab`/`options` = `done` ou `skipped`; `auto` (instalou agora), `invite` (já usava), `invited`, `off` |
| `chrome.storage.local` | `nt_data.settings.finance.widget` | Widget de Finanças (0.9.7.9): seções `{ id, on }` na ordem |
| `chrome.storage.local` | `nt_data.settings.phoneFin.vaultPass` | Aceitar a senha do cofre vinda do app (0.9.7.9, padrão ligado) |
| `chrome.storage.session` | `nt_vault_tries` | Senha do cofre pelo app: erros seguidos e até quando recusar (5 erros → 15 min) |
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

## NeuroTab Ponte na bandeja (0.9.7.9, Windows)

Na pasta da Ponte (`%LOCALAPPDATA%\NeuroTab`):

| Arquivo | Conteúdo |
|---|---|
| `ponte-ctl.key` | Chave aleatória do controle local (127.0.0.1:41399), recriada a cada início; só o usuário lê |
| `ponte-config.json` | Preferências da página de configurações da Ponte (0.9.7.10): `notify` (mostrar os avisos da NeuroTab no ícone), `updates` (procurar versão nova da Ponte) e `sound` (som com a janelinha de aviso, 0.9.7.11) |
| `ponte-state.json` | O último "hello" da extensão (código do QR, porta, senha derivada, endereço), para abrir a página do celular ao ligar o computador. Apagado quando a pessoa desliga a página do celular ("bye") |

"Iniciar com o Windows" grava `HKCU\Software\Microsoft\Windows\CurrentVersion\Run\NeuroTab Ponte`.
