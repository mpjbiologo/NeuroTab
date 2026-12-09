# NeuroTab Ponte

Programinha opcional que leva a **área de transferência da NeuroTab** para o celular pela **rede local** (mesmo Wi-Fi), sem internet e sem conta, e faz o **diagnóstico de rede** do widget Rede (0.7.9): ping de verdade (roteador e internet), DNS clássico por UDP (inclusive o da operadora), aparelhos na rede local (tabela ARP, com varredura opcional da /24), programas com conexões abertas e o uso total da placa de rede.

Desde a 0.7.10, alimenta também o **widget Sistema** (`{"type":"sys","op":"snapshot|stream"}`): uso do processador (total e por núcleo), memória e troca, discos, bateria, programas que mais gastam e temperaturas (Linux pelo `hwmon`; NVIDIA pelo `nvidia-smi`). No modo `stream` a Ponte fica aberta mandando uma leitura a cada intervalo até a extensão fechar a conexão. No Windows as temperaturas não ficam acessíveis a programas comuns: o widget as lê do LibreHardwareMonitor.

Desde a 0.7.11, **baixa vídeos da Mídia** (`{"type":"dl","op":"tools|install|get|reveal"}`): roda o [yt-dlp](https://github.com/yt-dlp/yt-dlp) (e o ffmpeg, para juntar áudio e vídeo) só para endereços `https` do Instagram, do TikTok e do X — o YouTube é recusado — e grava em `Downloads/<pasta escolhida>`. Os argumentos são montados sem shell, com o endereço depois de `--`. Os cookies do site, quando a pessoa permite, vão num arquivo temporário (0600) apagado no fim. `install` baixa o yt-dlp (todos os sistemas) e o ffmpeg (Windows) das releases oficiais no GitHub para a pasta de cache do usuário (`neurotab-ponte/bin`) e só grava se o SHA-256 bater com a lista de somas da mesma release. `reveal` só abre arquivos dentro da pasta Downloads. Fechar a conexão cancela o download.

No diagnóstico, cada pedido chega por native messaging (`{"type":"net","op":"info|ping|dns|devices|procs|usage"}`), é respondido e o programa fecha. Usa só comandos do sistema (`ping`, `arp`, `ss`/`lsof`/PowerShell) com endereços validados; nada sai do computador além dos próprios pings e consultas de DNS.

- **Instalar:** baixe o arquivo do seu sistema na [última release](https://github.com/mpjbiologo/NeuroTab/releases/latest) e abra (no macOS/Linux, `chmod +x` antes). Ele se copia para uma pasta da NeuroTab e se registra no Chrome, Edge, Chromium, Brave e Firefox.
- **Usar:** na NeuroTab, widget Área de transferência → 📤 → ligue **Rede local** e salve. O navegador abre a Ponte sozinho quando precisa; o QR "Abrir no celular" leva o celular à página.
- **Antivírus/SmartScreen:** por ser um programa novo, sem reputação nem assinatura paga, o Windows e alguns antivírus podem avisar. Na NeuroTab, *Configurações → Sistema → Apps externos* explica como seguir e como conferir a soma SHA-256 (`neurotab-ponte-SHA256SUMS.txt` na release). O executável do Windows leva nome, versão, descrição e ícone (`winres/winres.json`, embutidos pelo `go-winres` na release). Assinatura digital: veja `docs/CODE_SIGNING_POLICY.md`.
- **Remover:** rode o programa com `--uninstall`.
- **Desenvolvimento:** `--extension-id=ID` libera uma extensão carregada sem empacotar.

Segurança: a página e a API ficam só na rede local, protegidas por um código de acesso de 192 bits que vai no QR. A conexão na rede local é HTTP simples: use em redes de confiança.

Compilar: `go build .` · Testar: `go test ./...` (detalhes em `docs/dev/AREA-DE-TRANSFERENCIA.md`).

## Na bandeja (0.9.7.9, Windows, opcional)

`neurotab-ponte.exe --bandeja` deixa a Ponte com um ícone perto do relógio. Ela passa a servir a página do celular
mesmo com o navegador fechado (o que precisa da extensão responde 503 e o celular tenta de novo depois). Quando o
navegador abre a Ponte, essa cópia só leva as mensagens até a da bandeja (controle em 127.0.0.1:41399 com a chave
de `ponte-ctl.key`). Menu: estado, **Mostrar o QR do celular** (página só neste computador), Pausar/Retomar,
**Iniciar com o Windows** e Sair. A extensão liga e desliga em Configurações → Sistema → Apps externos.

**0.9.7.10:** o menu ganhou **Configurações da Ponte…** (página só neste computador, com a chave na URL: estado,
pausar, avisos no ícone, iniciar com o Windows, versão nova e o registro dos últimos acontecimentos). A extensão
pode mostrar avisos no ícone (`{type:"notify"}`, repassado à bandeja pela operação `notify` do controle). A Ponte
na bandeja procura versão nova no GitHub 2 minutos depois de abrir e a cada 12 horas (desliga nas configurações);
o clique em "clique aqui para atualizar" baixa a versão, confere a soma em `neurotab-ponte-SHA256SUMS.txt`, troca o
programa e reabre a bandeja. Preferências em `ponte-config.json`.

**0.9.7.11:** os avisos sobem numa janelinha própria (`toast_windows.go`, GDI puro) no canto de baixo à direita,
sem roubar o foco e sem depender das notificações do Windows; até 3 empilhadas, tema claro/escuro, som opcional
(`sound` em `ponte-config.json`). Em tela cheia ou apresentação não aparece nada. Se a janelinha não puder ser
criada, cai no balão do ícone.
**0.9.8.0:** conexão `{type:"audio"}`: a Ponte ouve o som do computador (WASAPI em modo loopback, `audio_windows.go`,
só syscall) e manda cerca de 30 vezes por segundo só quatro números (`{type:"audio", payload:{b:[volume, graves,
médios, agudos]}}`), calculados com FFT de 1024 pontos como o AnalyserNode do navegador (`audio.go`). Nada é gravado.
Termina quando a extensão fecha a porta. Fora do Windows, responde um erro explicando.

Sem dependências: o ícone usa chamadas diretas ao Windows (`tray_windows.go`).
