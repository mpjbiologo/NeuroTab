# Bluetooth LE entre o app e a Ponte (em teste)

**Por que pela Ponte e não pelo navegador:** o Web Bluetooth funciona em páginas de extensão do Chromium, mas não
no service worker; a conexão cairia sempre que a NeuroTab fechasse, e o Firefox não tem a API. A Ponte fica de pé com o
navegador, então a conexão também fica.

**Onde se liga (0.9.7.7):** *Configurações → Celular → Bluetooth* (`src/options-ble.js`). A chave grava
`nt_clipboard_cfg.share.lan.ble`; a extensão reabre a Ponte com `hello.ble=true` e a Ponte conta o estado em mensagens
`{type:"ble", message:"scan|connect|discover|notify|on|off", name, error}` (0.9.7.8: passos do meio, último erro em português e prazo de 20 s por passo), guardadas em `nt_clipshare_state.lan.ble` (zeradas ao desligar, ao reabrir
e quando a Ponte fecha). `bleDiagnosis()` monta a lista "Para funcionar" a partir disso, da versão da Ponte
(mínimo 0.9.7.3) e do sistema (`runtime.getPlatformInfo`).

**App (0.9.7.8):** anuncia só depois do `onServiceAdded`, volta a anunciar a cada desconexão (o Android para o
anúncio quando alguém conecta) e, se um computador conectar e não pedir os avisos em 20 s, anuncia de novo.
O `device` da Ponte é quem escreve no CCCD (outros aparelhos conectados ao celular, como um relógio, não confundem).

**Papéis:** o celular é o periférico (anuncia o serviço; servidor GATT no `NotificationListenerService`, que o Android
mantém de pé); a Ponte é a central (procura, conecta, assina as notificações). Biblioteca: `tinygo.org/x/bluetooth`
v0.17.0, sem cgo no Windows (WinRT) e no Linux (BlueZ). **macOS ainda não** (a biblioteca precisa de cgo lá): `ble_none.go`.

**Túnel:** o app manda os mesmos pedidos da rede local (`/api/send`, `/api/notif`, `/api/cmds`, `/api/ping`…) e a
Ponte os atende com o próprio servidor (`Hub.serveBLE`). O `/api/events` não passa (o app usa `/api/cmds`, que espera).
O `/api/upload` não passa: arquivos esperam o Wi-Fi. A `Api` do app tenta o Wi-Fi e, se falhar, vai pelo Bluetooth
por 1 minuto antes de tentar o Wi-Fi de novo.

| | |
|---|---|
| Serviço | `6e740001-4e54-4f4e-8b0a-6e6575726f74` |
| Celular → computador (notify) | `6e740002-…` |
| Computador → celular (write without response) | `6e740003-…` |
| Pedaço | `[id 2][seq 2][flags 1][dados]`, `flags&1` = último; tamanho ≤ MTU−3 |
| Mensagem | `nonce(12)` + AES-256-GCM; AAD = sentido (`'P'` do celular, `'C'` do computador) |
| Chave | HMAC-SHA256(código do QR, `"neurotab-ble-v1"`) |
| Pedido | `{"m","p","h":{cabeçalhos},"b":base64}` → resposta `{"s","h","b"}` |

Quem não tem o código do QR não lê nem escreve. Três mensagens que não abrem: a Ponte larga a conexão e ignora o
aparelho por 10 min. O anúncio leva só o serviço (o nome do celular não vai para o ar). O app manda `/api/ping` a cada
30 s; a Ponte larga a conexão depois de 90 s sem nada e procura de novo.

**Testes:** `ponte/ble_test.go` (vetor fixo, pedaços, túnel com um celular de mentira, código errado) e o mesmo vetor
em `ConnectTest.kt`; conferido também com Python. Sem rádio no CI: o e2e `connect-phone` só confere que a Ponte abre
com o Bluetooth pedido e conta o estado. **Falta testar com um celular e um computador de verdade.**

**Sem acesso ao proxy do Go** (alguns ambientes): `go test -modfile=go.noble.mod -tags noble ./...` compila sem a
biblioteca (`buildPonte` dos testes e2e faz isso sozinho).
