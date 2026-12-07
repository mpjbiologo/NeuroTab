package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"strings"
	"testing"
	"time"
)

func freePort(t *testing.T) int {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	return l.Addr().(*net.TCPAddr).Port
}

// navegador falso: abre a Ponte como native messaging e conversa pelos pipes
type fakeBrowser struct {
	in  *io.PipeWriter
	out *bufio.Reader
	end chan error
}

func openNative(t *testing.T, hello Msg) (*fakeBrowser, *Msg) {
	inR, inW := io.Pipe()
	outR, outW := io.Pipe()
	fb := &fakeBrowser{in: inW, out: bufio.NewReader(outR), end: make(chan error, 1)}
	go func() { fb.end <- runNative(inR, outW); outW.Close() }()
	if err := writeMsg(inW, &hello); err != nil {
		t.Fatal(err)
	}
	m, err := readMsg(fb.out)
	if err != nil {
		t.Fatal(err)
	}
	return fb, m
}

func TestResidentKeepsThePhonePageAndRelays(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ctlPort = freePort(t)
	rs, l, err := startResident()
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	defer rs.stop()
	if _, err := os.Stat(ctlKeyPath()); err != nil {
		t.Fatal("sem a chave do controle")
	}
	port := freePort(t)
	hello := Msg{Type: "hello", Token: "0123456789abcdef0123", Name: "PC", Port: port, Bind: "127.0.0.1"}

	fb, ready := openNative(t, hello)
	if ready.Type != "ready" || ready.Port != port {
		t.Fatalf("ready pela bandeja: %+v", ready)
	}
	get := func(path string) int {
		req, _ := http.NewRequest("GET", fmt.Sprintf("http://127.0.0.1:%d%s", port, path), nil)
		req.Header.Set("X-NT-Token", hello.Token)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			return -1
		}
		res.Body.Close()
		return res.StatusCode
	}
	send := func() int {
		req, _ := http.NewRequest("POST", fmt.Sprintf("http://127.0.0.1:%d/api/send", port), strings.NewReader(`{"text":"oi"}`))
		req.Header.Set("X-NT-Token", hello.Token)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			return -1
		}
		res.Body.Close()
		return res.StatusCode
	}
	if c := get("/api/items"); c != 200 {
		t.Fatalf("página do celular: %d", c)
	}
	// com a extensão ligada, o texto do celular chega a ela (pela bandeja)
	if c := send(); c != 200 {
		t.Fatalf("enviar com o navegador aberto: %d", c)
	}
	m, err := readMsg(fb.out)
	if err != nil || m.Type != "incoming" {
		t.Fatalf("o texto deveria chegar à extensão: %v %+v", err, m)
	}
	if st := rs.status(); !st.Browser || !st.LAN {
		t.Fatalf("estado: %+v", st)
	}

	// o navegador fecha: a página do celular continua, mas o que precisa da extensão espera (503)
	fb.in.Close()
	<-fb.end
	for i := 0; i < 50 && rs.status().Browser; i++ {
		time.Sleep(20 * time.Millisecond)
	}
	if rs.status().Browser {
		t.Fatal("deveria ver o navegador fechado")
	}
	if c := get("/api/items"); c != 200 {
		t.Fatalf("a página deveria continuar: %d", c)
	}
	if c := send(); c != http.StatusServiceUnavailable {
		t.Fatalf("sem a extensão, o celular espera: %d", c)
	}
	if loadState() == nil {
		t.Fatal("a configuração deveria estar guardada")
	}

	// o navegador volta e a pessoa desliga a página do celular: "bye" fecha e esquece
	fb2, ready2 := openNative(t, hello)
	if ready2.Type != "ready" {
		t.Fatalf("de novo: %+v", ready2)
	}
	_ = writeMsg(fb2.in, &Msg{Type: "bye"})
	<-fb2.end
	for i := 0; i < 50 && rs.status().LAN; i++ {
		time.Sleep(20 * time.Millisecond)
	}
	if rs.status().LAN || get("/api/items") != -1 {
		t.Fatal("bye deveria fechar a página do celular")
	}
	if loadState() != nil {
		t.Fatal("bye deveria apagar a configuração guardada")
	}

	// estado pela extensão (sem bandeja neste sistema: supported=false, mas running=true)
	res := handleTray("status", false)
	if res["running"] != true {
		t.Fatalf("status: %v", res)
	}
	b, _ := json.Marshal(res)
	if !strings.Contains(string(b), `"version"`) {
		t.Fatalf("status sem versão: %s", b)
	}
	// "Fechar a bandeja"
	handleTray("stop", false)
	select {
	case <-rs.quit:
	case <-time.After(2 * time.Second):
		t.Fatal("stop deveria fechar o processo da bandeja")
	}
}

func TestWithoutResidentNativeServesItself(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ctlPort = freePort(t)
	port := freePort(t)
	fb, ready := openNative(t, Msg{Type: "hello", Token: "0123456789abcdef0123", Name: "PC", Port: port, Bind: "127.0.0.1"})
	if ready.Type != "ready" || ready.Port != port {
		t.Fatalf("sem bandeja, a própria cópia abre a página: %+v", ready)
	}
	fb.in.Close()
	if err := <-fb.end; err != nil {
		t.Fatal(err)
	}
}
