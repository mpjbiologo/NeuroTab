# NeuroTab Connect (Android)

App que liga o celular à NeuroTab pela **NeuroTab Ponte**, só na rede local (#93).

- **Compartilhar → NeuroTab:** textos e links vão para o Meu cérebro ou a área de transferência; fotos, vídeos, áudios e documentos para `Downloads/NeuroTab/Do celular` no computador. Fila offline: o que não chegou fica guardado e vai quando o computador estiver no mesmo Wi-Fi.
- **Gastos e recebimentos:** lê as notificações dos apps de banco que a pessoa marcar. Só saem as que têm um valor em reais e não são códigos ou senhas. Quem decide se é gasto ou recebimento e em qual conta lançar é a NeuroTab (`src/lib/finance/bank-notif.js`).
- **Ligar:** na página do celular (QR em Configurações → Celular), o botão "Ligar o app a este computador" abre `neurotab://pair?u=…&t=…`. A senha opcional da Ponte é provada como na página (PBKDF2 + HMAC), sem passar pela rede.

## Compilar

Precisa do JDK 17, do Android SDK (35) e do Gradle 8.14:

```sh
cd android
gradle testDebugUnitTest assembleRelease
```

O CI (`.github/workflows/android.yml`) faz o mesmo. Na release, o APK é assinado com a chave guardada nos segredos `NT_KEYSTORE` (base64), `NT_KEYSTORE_PASSWORD` e `NT_KEY_ALIAS`. **Guarde uma cópia da chave**: sem ela, uma versão nova não instala por cima da antiga.

A versão vem do `manifest.json` da extensão (0.9.6 → `versionName` 0.9.6, `versionCode` 90600).
