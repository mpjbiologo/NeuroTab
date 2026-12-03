# Publicar o NeuroTab Connect na Google Play

Por que a Play Store: desde 2024, o **Play Protect** bloqueia no Brasil a instalação de APKs baixados pelo navegador, WhatsApp ou gerenciador de arquivos quando o app pede **acesso às notificações** (o NeuroTab Connect pede, para ler os gastos dos bancos). Instalado pela Play Store, não há bloqueio.

Material pronto:

| Item | Onde |
|---|---|
| Pacote para enviar (`.aab`) | Release no GitHub (`neurotab-connect.aab`) ou artefato do workflow **Android** |
| Ícone 512×512 | `docs/store/play/icon-512.png` |
| Recurso gráfico 1024×500 | `docs/store/play/feature-1024x500-pt.png` (e `-en`) |
| Política de privacidade | https://mpjbiologo.github.io/NeuroTab/privacy-android.html |
| Capturas de tela do celular | **Você tira** depois de instalar pelo teste interno (mínimo 2; ideal 4, em pé) |

---

## 1. Conta de desenvolvedor (uma vez)

1. https://play.google.com/console → criar conta com a conta Google que vai cuidar dos apps (taxa única de **US$ 25**).
2. Escolha **Pessoal** (ou **Organização**, se tiver CNPJ e número D-U-N-S).
3. Faça a verificação de identidade e do celular que o Console pedir.

> ⚠️ **Contas pessoais criadas depois de 13/11/2023** só podem publicar para todos depois de um **teste fechado com pelo menos 12 testadores, inscritos por 14 dias seguidos** (passo 5). Contas de organização não têm essa exigência. O **teste interno** (passo 4) funciona desde o primeiro dia e já resolve o seu uso.

## 2. Criar o app

**Criar app** →
- Nome: `NeuroTab Connect`
- Idioma padrão: **Português (Brasil)**
- App ou jogo: **App** · Gratuito ou pago: **Gratuito**
- Marque as declarações (políticas e leis de exportação dos EUA).

**Assinatura:** deixe o **Play App Signing** ligado (padrão). A chave que você guardou (`neurotab-connect.jks`) vira a **chave de envio**: o `.aab` do CI já sai assinado com ela.

## 3. Configurar o app (Painel → "Configure seu app")

| Formulário | Resposta |
|---|---|
| **Política de privacidade** | `https://mpjbiologo.github.io/NeuroTab/privacy-android.html` |
| **Acesso ao app** | "Todas ou algumas funcionalidades são restritas" → instruções abaixo |
| **Anúncios** | Não, o app não tem anúncios |
| **Classificação do conteúdo** | Categoria **Utilitário, produtividade, comunicação ou outro**; responda **Não** a tudo (violência, sexo, drogas, apostas, interação entre usuários, compartilhamento de localização, compras) |
| **Público-alvo** | **18 anos ou mais** |
| **App de notícias** | Não |
| **Apps de saúde** | Nenhum recurso de saúde |
| **Apps governamentais** | Não |
| **Recursos financeiros** | O app **não oferece serviços financeiros** (não movimenta dinheiro, não faz empréstimos, não é banco). Se houver a opção de controle de finanças pessoais / orçamento, marque só ela; senão, "Meu app não oferece nenhum desses recursos" |
| **Segurança dos dados** | Tabela abaixo |

### Acesso ao app (instruções para a revisão)

Cole no campo de instruções:

> NeuroTab Connect is a companion app for the NeuroTab browser extension (Chrome/Edge/Firefox). All features require the extension and its local helper "NeuroTab Ponte" running on a computer on the same Wi-Fi network; there is no login and no server. To test: 1) install NeuroTab on a desktop browser (https://mpjbiologo.github.io/NeuroTab/), 2) in Settings → Phone, turn on the phone page and install NeuroTab Ponte, 3) scan the QR with the phone and tap "Ligar o app a este computador". Notification access is optional and only reads notifications from bank apps the user selects, to record expenses in the extension's Finances. Demo video: (link do vídeo)

> 💡 Grave um vídeo curto (1 a 2 min, pode ser não listado no YouTube) mostrando: o pareamento, um Compartilhar → NeuroTab e o aviso de leitura das notificações. Isso reduz muito a chance de recusa.

### Segurança dos dados

**Visão geral**
- O app coleta ou compartilha algum dos tipos de dados exigidos? **Sim**
- Todos os dados coletados são criptografados em trânsito? **Não** (a conversa é por HTTP na rede local, entre o celular e o computador da própria pessoa)
- Você oferece um jeito de pedir a exclusão dos dados? **Sim** ("Desligar deste computador" no app, ou desinstalar; no computador, os dados ficam na extensão da própria pessoa)

**Tipos de dados** (todos: **coletados**, **não compartilhados**, **opcionais**, finalidade **Funcionalidade do app**, **não processados de forma efêmera**):

| Categoria | Tipo | Por quê |
|---|---|---|
| Informações financeiras | Histórico de compras; Outras informações financeiras | Valor, estabelecimento e meio (cartão, Pix…) lidos das notificações dos bancos escolhidos |
| Mensagens | Outras mensagens no app | Título e texto das notificações dos apps de banco escolhidos |
| Fotos e vídeos | Fotos; Vídeos | Só os que a pessoa compartilha com o app |
| Arquivos e documentos | Arquivos e documentos | Só os que a pessoa compartilha |
| Áudio | Gravações de voz ou som; Outros arquivos de áudio | Só os que a pessoa compartilha |
| Informações e desempenho do app | — | Não |
| Identificadores do dispositivo ou outros | Identificadores do dispositivo ou outros | Um identificador aleatório criado pelo app para o computador saber de qual celular veio |

> "Compartilhado" na Play quer dizer enviado a terceiros. Aqui tudo vai para o computador da própria pessoa, então a resposta é **não compartilhado**.

## 4. Teste interno (use no seu celular hoje)

1. **Testar → Teste interno → Criar nova versão** → envie `neurotab-connect.aab`.
2. Nome da versão: o da extensão (ex.: `0.9.6`). Notas: "Primeira versão".
3. **Testadores** → crie uma lista com o seu e-mail (e de quem mais quiser, até 100) → **Salvar**.
4. Copie o **link de participação**, abra no celular com a mesma conta Google, aceite e instale pela Play Store.
5. Tire as **capturas de tela** (tela principal ligada ao computador, escolha dos bancos, menu Compartilhar e o aviso) para a ficha da loja.

> Se o APK baixado do site estiver instalado, desinstale antes: a assinatura da Play é outra e o Android não instala por cima.

## 5. Teste fechado (12 testadores × 14 dias), só para conta pessoal nova

1. **Testar → Teste fechado → Criar faixa** → envie o mesmo `.aab` → **Enviar para revisão**.
2. Testadores: uma lista de e-mails (Gmail) com **12 pessoas ou mais**. Mande o link de participação; cada uma precisa **aceitar pelo link e instalar pela Play Store**, e continuar inscrita por **14 dias seguidos**.
3. Depois dos 14 dias, o Console libera **Solicitar acesso à produção**: responda contando como foi o teste (quantas pessoas, o que mudou, por que o app está pronto). Respostas genéricas costumam ser recusadas.

## 6. Ficha da loja (Crescimento → Presença na loja → Ficha principal)

**Nome (até 30):** `NeuroTab Connect`

**Descrição curta (até 80):**
- pt-BR: `Compartilhe do celular para a NeuroTab e leve os gastos dos bancos às Finanças`
- en-US: `Share from your phone to NeuroTab and send bank expenses to Finances`

**Descrição completa (pt-BR):**

```
O NeuroTab Connect liga o seu Android à NeuroTab, a nova aba com segundo cérebro para Chrome, Edge e Firefox. Tudo pela sua rede Wi-Fi: sem conta, sem servidor e sem nada passando pela internet.

📤 COMPARTILHAR → NEUROTAB
Em qualquer app (WhatsApp, Galeria, navegador, YouTube…), toque em Compartilhar → NeuroTab:
• textos e links vão para o Meu cérebro ou para a área de transferência do computador
• fotos, vídeos, áudios e documentos chegam inteiros na pasta Downloads/NeuroTab/Do celular
• fora de casa? Fica tudo numa fila no celular e vai sozinho quando você voltar ao Wi-Fi

💳 GASTOS E RECEBIMENTOS NAS FINANÇAS
Escolha os apps de banco e o Connect leva às Finanças da NeuroTab as compras no cartão, Pix enviados e recebidos, transferências, boletos, saques e estornos avisados nas notificações. Funciona com mais de 40 bancos e carteiras: Nubank, Itaú, Bradesco, Banco do Brasil, Caixa, Santander, Inter, C6, Mercado Pago, PicPay, PagBank, Neon, Sicoob, Sicredi e outros.
• cada banco vai para a conta ou o cartão que você escolher
• categoria automática, final do cartão e compras parceladas
• nada é lançado duas vezes
• compras recusadas, faturas, Pix agendado, ofertas e códigos são ignorados

🔒 PRIVACIDADE
• só as notificações dos apps de banco que você marcar são lidas, e só saem do celular as que têm um valor em reais
• códigos, tokens e senhas são descartados no próprio celular
• os dados vão só para o seu computador, nunca para a internet ou para terceiros
• senha opcional, que não passa pela rede
• sem anúncios e sem análise de uso

Precisa da extensão NeuroTab (gratuita) e da NeuroTab Ponte no computador: https://mpjbiologo.github.io/NeuroTab/
```

**Full description (en-US):**

```
NeuroTab Connect links your Android to NeuroTab, the new tab with a second brain for Chrome, Edge and Firefox. Everything over your Wi-Fi: no account, no server, nothing goes over the internet.

📤 SHARE → NEUROTAB
From any app, tap Share → NeuroTab:
• texts and links go to My brain or to your computer's clipboard
• photos, videos, audio and documents arrive in full in Downloads/NeuroTab/Do celular
• away from home? Everything waits in a queue on the phone and goes when you're back on Wi-Fi

💳 EXPENSES AND INCOME IN FINANCES (BRAZIL)
Pick your bank apps and Connect sends card purchases, Pix sent and received, transfers, bills, withdrawals and refunds from their notifications to NeuroTab Finances. Works with 40+ Brazilian banks and wallets.
• each bank goes to the account or card you choose
• automatic category, card digits and installments
• nothing is recorded twice
• declined purchases, statements, scheduled Pix, offers and codes are ignored

🔒 PRIVACY
• only notifications from the bank apps you pick are read, and only those with an amount in reais leave the phone
• codes, tokens and passwords are discarded on the phone
• data goes only to your computer, never to the internet or third parties
• optional password that never crosses the network
• no ads, no analytics

Requires the free NeuroTab extension and NeuroTab Ponte on your computer: https://mpjbiologo.github.io/NeuroTab/
```

**Gráficos:** ícone `play/icon-512.png`, recurso gráfico `play/feature-1024x500-pt.png` (en: `-en`), 2 a 8 capturas do celular.

**Categoria:** Produtividade · **E-mail de contato:** prof.marcosbiologo@gmail.com · **Site:** https://mpjbiologo.github.io/NeuroTab/

## 7. Novas versões

O `versionCode` vem da versão da extensão (0.9.6 → 90600), e a Play só aceita um número maior que o anterior. A cada release, baixe o `neurotab-connect.aab` e envie numa versão nova da faixa (teste ou produção).
