// NeuroTab Ponte — leva a área de transferência da NeuroTab para o celular pela rede local (0.7.7.2)
// e faz o diagnóstico de rede do widget Rede (0.7.9) as leituras do widget Sistema (0.7.10) e o download de vídeos da Mídia (0.7.11).
//
// Dois jeitos de rodar:
//   - aberto pela pessoa (duplo clique / terminal): instala e registra no Chrome, Edge, Brave, Chromium e Firefox;
//   - aberto pelo navegador (native messaging): abre um servidor no Wi-Fi com a página do celular, protegido pelo
//     token que a extensão gerou, e fecha sozinho quando o navegador fecha.
package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"strings"
	"time"
)

var version = "dev" // preenchido na compilação (-ldflags "-X main.version=…")

const hostName = "com.neurotab.ponte"

func main() {
	args := os.Args[1:]
	if len(args) > 0 && (args[0] == "--bandeja" || args[0] == "--residente") { // 0.9.7.9: Ponte na bandeja
		os.Exit(runResident(args[0] == "--bandeja"))
	}
	if isNative(args) {
		cleanupOld() // 0.9.6.2: apaga a versão antiga que a atualização deixou como .old
		if err := runNative(os.Stdin, os.Stdout); err != nil {
			fmt.Fprintln(os.Stderr, "neurotab-ponte:", err)
			os.Exit(1)
		}
		return
	}
	os.Exit(runInstaller(args))
}

// O Chrome/Edge chamam com "chrome-extension://…/"; o Firefox com o caminho do manifesto e o id da extensão.
func isNative(args []string) bool {
	for _, a := range args {
		if strings.HasPrefix(a, "chrome-extension://") || strings.HasSuffix(a, ".json") || a == geckoID {
			return true
		}
	}
	return false
}

func runNative(in io.Reader, out io.Writer) error {
	w := &writer{w: out}
	r := bufio.NewReader(in)
	first, err := readMsg(r)
	if err != nil {
		return err
	}
	if first.Type == "sys" { // widget Sistema (0.7.10): uma leitura ou leituras contínuas até a extensão fechar
		return runSys(*first, r, w)
	}
	if first.Type == "dl" { // baixar vídeos da Mídia (0.7.11): progresso até terminar; fechar a conexão cancela
		return runDL(*first, r, w)
	}
	if first.Type == "net" { // diagnóstico de rede: responde e fecha (widget Rede, 0.7.9)
		res, err := handleNet(first.Op, first.Payload)
		if err != nil {
			return w.send(Msg{Type: "net", Op: first.Op, Message: err.Error()})
		}
		b, err := json.Marshal(res)
		if err != nil {
			return err
		}
		return w.send(Msg{Type: "net", Op: first.Op, Payload: b, Version: version})
	}
	if first.Type == "tray" { // 0.9.7.9: bandeja (estado, abrir, fechar, iniciar com o sistema)
		res := handleTray(first.Op, first.On)
		b, _ := json.Marshal(res)
		return w.send(Msg{Type: "tray", Op: first.Op, Payload: b, Version: version})
	}
	if first.Type == "audio" { // 0.9.8.0: fundo animado reagindo ao som do computador (só os níveis)
		return runAudio(r, w)
	}
	if first.Type == "notify" { // 0.9.7.10: aviso da extensão para o ícone da bandeja
		b, _ := json.Marshal(notifyResident(first.Payload))
		return w.send(Msg{Type: "notify", Payload: b, Version: version})
	}
	if first.Type != "hello" || len(first.Token) < 16 {
		_ = w.send(Msg{Type: "error", Message: "a extensão não mandou o token"})
		return fmt.Errorf("sem hello")
	}
	// 0.9.7.9: com a Ponte na bandeja, ela é quem serve o celular; esta conexão só leva as mensagens até lá
	if ok, err := relayToResident(first, r, out); ok {
		return err
	}
	srv, hub, err := startServer(first, func(m Msg) error { return w.send(m) }, nil)
	if err != nil {
		_ = w.send(Msg{Type: "error", Message: err.Error()})
		return err
	}
	_ = w.send(srv.ready)
	msgLoop(hub, r, w)
	_ = srv.http.Close()
	return nil
}

// lanServer: o servidor do celular aberto a partir de um "hello".
type lanServer struct {
	http  *http.Server
	ready Msg
}

// startServer abre a página do celular com a configuração do hello. emit leva as mensagens à extensão
// (erro = extensão fora, e o celular espera); online diz se há extensão agora (nil = sempre).
func startServer(first *Msg, emit func(Msg) error, online func() bool) (*lanServer, *Hub, error) {
	port := first.Port
	if port < 1024 || port > 65535 {
		port = 41414
	}
	hub := newHub(first.Token, first.Name, func(p json.RawMessage) { _ = emit(Msg{Type: "incoming", Payload: p}) })
	hub.uploaded = func(p json.RawMessage, path string) { _ = emit(Msg{Type: "incoming", Payload: p, Path: path}) }
	hub.phone = func(p json.RawMessage) { _ = emit(Msg{Type: "phone", Payload: p}) }
	hub.online = online
	if first.Connect {
		hub.asker = newAsker(func(id string, p json.RawMessage) error { return emit(Msg{Type: "ask", ID: id, Payload: p}) })
	}
	if first.PassKey != "" {
		if hub.auth = newPassAuth(first.PassSalt, first.PassKey); hub.auth == nil {
			return nil, nil, fmt.Errorf("a senha veio num formato que a Ponte não entende")
		}
	}
	bind := ""
	if first.Bind != "" {
		if !ownIP(first.Bind) {
			return nil, nil, fmt.Errorf("o endereço %s não é deste computador (a rede mudou?)", first.Bind)
		}
		bind = first.Bind
	}
	l, real, err := listen(bind, port)
	if err != nil {
		return nil, nil, fmt.Errorf("não consegui abrir a porta %d: %v", port, err)
	}
	srv := &http.Server{Handler: hub.routes(), ReadHeaderTimeout: 10 * time.Second}
	go func() { _ = srv.Serve(l) }()
	addrs := lanAddrs(real)
	if bind != "" {
		addrs = onlyIP(addrs, bind, real)
	}
	urls := make([]string, 0, len(addrs))
	for _, a := range addrs {
		urls = append(urls, a.URL)
	}
	return &lanServer{http: srv, ready: Msg{Type: "ready", URLs: urls, Addrs: addrs, Port: real, Version: version, Auth: hub.auth != nil}}, hub, nil
}

// msgLoop: as mensagens da extensão para a página do celular, até a conexão fechar ou chegar "bye".
// Devolve true se foi "bye" (a pessoa desligou), false se a conexão só caiu (navegador fechado).
func msgLoop(hub *Hub, r *bufio.Reader, w *writer) bool {
	for {
		m, err := readMsg(r)
		if err != nil { // navegador fechou a conexão
			return false
		}
		switch m.Type {
		case "item":
			if len(m.Payload) > 0 {
				hub.add(m.Payload)
			}
		case "file": // 0.9.3.2: arquivo que o celular pode pedir em /api/file/<id>
			if err := hub.registerFromMsg(m.Payload); err != nil {
				_ = w.send(Msg{Type: "file-error", Message: err.Error()})
			}
		case "cmd": // 0.9.7.2: responder, dispensar, atender e recusar no celular
			hub.addCmd(m.Payload)
		case "alerts": // 0.9.7.1: próximos lembretes e compromissos, para o app agendar no celular
			hub.setAlerts(m.Payload)
		case "answer": // 0.9.6: resposta a uma pergunta (ex.: gastos do celular lançados)
			if hub.asker != nil {
				hub.asker.answer(m.ID, m.Payload)
			}
		case "bye":
			return true
		}
	}
}
