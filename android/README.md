# NeuroTab Connect (Android)

App que liga o celular à NeuroTab pela **NeuroTab Ponte**, só na rede local (#93).

- **Compartilhar → NeuroTab:** textos e links vão para o Meu cérebro ou a área de transferência; fotos, vídeos, áudios e documentos para `Downloads/NeuroTab/Do celular` no computador. Fila offline: o que não chegou fica guardado e vai quando o computador estiver no mesmo Wi-Fi.
- **Gastos e recebimentos:** lê as notificações dos apps de banco que a pessoa marcar. Só saem as que têm um valor em reais e não são códigos ou senhas. Quem decide se é gasto ou recebimento e em qual conta lançar é a NeuroTab (`src/lib/finance/bank-notif.js`).
- **Do computador (0.9.7.1):** o que a NeuroTab manda com "📱 Enviar para o celular" chega com notificação (Copiar e Abrir); a área de transferência do computador aparece no app; os lembretes e avisos da agenda dos próximos 7 dias são agendados no `AlarmManager` e tocam mesmo com o computador desligado. O app busca na Ponte a cada 15 min (`FetchWorker`) e a cada 5 s com a tela aberta.
- **Captura rápida (0.9.7.1):** nota, voz (reconhecimento do Android), foto (app de câmera do Android, sem permissão de câmera) e "copiado", pelo app, pelo `CaptureTile` (painel rápido) e pelo `CaptureWidget` (tela inicial).
- **Atualização (0.9.7.1):** `Updater` consulta `releases/latest` uma vez por dia, baixa `neurotab-connect.apk`, confere com o `.sha256` da release e pede ao Android para instalar (mesma assinatura obrigatória).
- **Ligar:** o app lê o QR de Configurações → Celular com o leitor do Google Play services (sem permissão de câmera). Também dá para colar o link ou tocar em "Ligar o app a este computador" na página do celular (`neurotab://pair?u=…&t=…`). A senha opcional da Ponte é provada como na página (PBKDF2 + HMAC), sem passar pela rede.

## Interface

Jetpack Compose com Material 3, nas cores da NeuroTab (claro e escuro). O workflow **Android (telas)** abre o app num emulador e fotografa as telas principais (rode pelo Actions ou faça push num ramo `screens-*`).

## Compilar

Precisa do JDK 17, do Android SDK (35) e do Gradle 8.14:

```sh
cd android
gradle testDebugUnitTest assembleRelease
```

O CI (`.github/workflows/android.yml`) faz o mesmo. Na release, o APK é assinado com a chave guardada nos segredos `NT_KEYSTORE` (base64), `NT_KEYSTORE_PASSWORD` e `NT_KEY_ALIAS`. **Guarde uma cópia da chave**: sem ela, uma versão nova não instala por cima da antiga.

A versão vem do `manifest.json` da extensão (0.9.6 → `versionName` 0.9.6, `versionCode` 90600).

## Notificações e ligações no computador (0.9.7.2)

`BankNotificationService` (o nome fica: o acesso dado no Android está ligado a ele) também chama `Mirror`:
- espelha as notificações dos apps escolhidos (`BanksActivity` com `mode=notif`; os de mensagem vêm marcados) em `POST /api/notif`, com o texto escondido quando `Filter.isSecret` acha um código ou senha;
- ligações pela categoria `call` da notificação do discador (`EXTRA_CALL_TYPE` no Android 12+);
- espera os comandos em `GET /api/cmds?wait=25` numa linha própria do serviço: `reply` (RemoteInput da notificação), `dismiss`, `answer`/`decline`/`hangup` (`TelecomManager` com `ANSWER_PHONE_CALLS`, ou a ação da notificação), `sync` (manda tudo o que está aberto). A cada 5 min manda o estado (é o sinal de "ligado" na NeuroTab).


## Senha do cofre das Finanças (0.9.7.9)

Com o cofre bloqueado no computador, `/api/fin` responde 423 e o app avisa ("🔒 Cofre das Finanças bloqueado"). A
`VaultActivity` pede a senha (ou usa a salva) e reenvia com `vault: { mode: "store" | "unlock", seal }`. O selo é
AES-256-GCM com a chave HMAC-SHA256(código do QR, "neurotab-vault-v1") — o mesmo de `src/lib/vault-seal.js` (vetor nos
dois testes). Salvar é opcional: Keystore do Android e, se a pessoa quiser, digital/rosto/PIN (`androidx.biometric`)
antes de usar. A extensão pode recusar (Celular → App Android) e recusa por 15 min depois de 5 erros.
