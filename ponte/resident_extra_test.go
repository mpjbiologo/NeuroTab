package main

import (
	"bufio"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"
)

func TestCmpVer(t *testing.T) {
	cases := []struct {
		a, b string
		want int
	}{
		{"0.9.7.10", "0.9.7.9", 1},
		{"v0.9.7.9", "0.9.7.10", -1},
		{"0.9.8", "0.9.7.10", 1},
		{"0.9.7", "0.9.7.0", 0},
		{"1.0", "0.9.9.9", 1},
		{"0.9.7.9", "v0.9.7.9", 0},
	}
	for _, c := range cases {
		if got := cmpVer(c.a, c.b); got != c.want {
			t.Errorf("cmpVer(%q,%q)=%d, queria %d", c.a, c.b, got, c.want)
		}
	}
}

func TestCleanNote(t *testing.T) {
	n, ok := cleanNote(TrayNote{Title: "  Chuva forte  ", Text: strings.Repeat("a", 300), URL: "javascript:alert(1)"})
	if !ok || n.Title != "Chuva forte" || len([]rune(n.Text)) != 200 || n.URL != "" {
		t.Fatalf("aviso mal limpo: %+v", n)
	}
	if _, ok := cleanNote(TrayNote{Title: " ", Text: ""}); ok {
		t.Fatal("aviso vazio passou")
	}
	if n, _ := cleanNote(TrayNote{Title: "x", URL: "https://neurotab.app"}); n.URL == "" {
		t.Fatal("perdeu o link https")
	}
}

type shown struct {
	mu   sync.Mutex
	list []string
	last func()
}

func fakeTray(rs *resident) *shown {
	s := &shown{}
	rs.balloon = func(title, text string, click func()) {
		s.mu.Lock()
		defer s.mu.Unlock()
		s.list = append(s.list, title+"|"+text)
		s.last = click
	}
	return s
}

func (s *shown) count() int { s.mu.Lock(); defer s.mu.Unlock(); return len(s.list) }

func TestTrayNotifyFromExtension(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ctlPort = freePort(t)
	rs, l, err := startResident()
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	defer rs.stop()
	got := fakeTray(rs)

	// a extensão manda {type:"notify"} pela cópia que o navegador abre
	fb, reply := openNative(t, Msg{Type: "notify", Payload: json.RawMessage(`{"kind":"weather","title":"Alerta de chuva","text":"Tempestade às 18h","url":"https://example.com"}`)})
	fb.in.Close()
	<-fb.end
	var out map[string]any
	_ = json.Unmarshal(reply.Payload, &out)
	if reply.Type != "notify" || out["shown"] != true {
		t.Fatalf("aviso não mostrado: %+v %v", reply, out)
	}
	if got.count() != 1 || got.list[0] != "Alerta de chuva|Tempestade às 18h" || got.last == nil {
		t.Fatalf("balão errado: %v", got.list)
	}

	// som: ligado por padrão (também para quem já tinha o ponte-config.json da 0.9.7.10), desliga na página
	if !loadConfig().Sound {
		t.Fatal("o som devia vir ligado")
	}
	rs.doOp("sound", false)
	if loadConfig().Sound || !loadConfig().Notify {
		t.Fatal("som não salvo")
	}

	// a pessoa desliga os avisos na página da Ponte: não mostra mais, e isso fica salvo
	rs.doOp("notify", false)
	if loadConfig().Notify {
		t.Fatal("configuração não salva")
	}
	if r := notifyResident(json.RawMessage(`{"title":"x"}`)); r["shown"] != false {
		t.Fatalf("mostrou com os avisos desligados: %v", r)
	}
	if got.count() != 1 {
		t.Fatal("balão a mais")
	}
}

func TestOldConfigKeepsSoundOn(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	_ = os.MkdirAll(residentDir(), 0o700)
	_ = os.WriteFile(configPath(), []byte(`{"notify":true,"updates":false}`), 0o600)
	if c := loadConfig(); !c.Sound || c.Updates {
		t.Fatalf("config antiga mal lida: %+v", c)
	}
}

func TestNotifyWithoutTray(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ctlPort = freePort(t)
	r := notifyResident(json.RawMessage(`{"title":"x"}`))
	if r["shown"] != false || !strings.Contains(fmt.Sprint(r["reason"]), "bandeja") {
		t.Fatalf("sem bandeja devia dizer o motivo: %v", r)
	}
}

func TestConfigPageAndAPI(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ctlPort = freePort(t)
	rs, l, err := startResident()
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	defer rs.stop()
	fakeTray(rs)

	// a extensão pega o endereço da página pelo controle
	u := residentConfigURL()
	if u == "" || !strings.Contains(u, "/config?k=") {
		t.Fatalf("sem endereço da página: %q", u)
	}
	res, err := http.Get(u)
	if err != nil || res.StatusCode != 200 {
		t.Fatalf("página não abriu: %v %v", err, res)
	}
	res.Body.Close()
	base := fmt.Sprintf("http://127.0.0.1:%d", rs.qrPort)
	if res, _ := http.Get(base + "/config?k=errada"); res.StatusCode != 403 {
		t.Fatal("abriu sem a chave")
	}
	if res, _ := http.Get(base + "/api/state?k=errada"); res.StatusCode != 403 {
		t.Fatal("estado sem a chave")
	}
	do := func(origin, body string) *http.Response {
		req, _ := http.NewRequest("POST", base+"/api/do?k="+rs.qrKey, strings.NewReader(body))
		if origin != "" {
			req.Header.Set("Origin", origin)
		}
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		return res
	}
	if res := do("https://evil.example", `{"op":"pause","on":true}`); res.StatusCode != 403 {
		t.Fatal("aceitou pedido de outro site")
	}
	res = do(base, `{"op":"pause","on":true}`)
	var st map[string]any
	_ = json.NewDecoder(res.Body).Decode(&st)
	res.Body.Close()
	if !rs.status().Paused {
		t.Fatal("não pausou")
	}
	if _, ok := st["log"]; !ok {
		t.Fatalf("estado sem registro: %v", st)
	}
	res = do(base, `{"op":"test"}`)
	_ = json.NewDecoder(res.Body).Decode(&st)
	if st["error"] != nil {
		t.Fatalf("teste de aviso falhou: %v", st)
	}
	res = do(base, `{"op":"nada"}`)
	_ = json.NewDecoder(res.Body).Decode(&st)
	if st["error"] == nil {
		t.Fatal("aceitou pedido desconhecido")
	}
}

func TestUpdateCheckAnnouncesOnce(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ctlPort = freePort(t)
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		_, _ = io.WriteString(w, `{"tag_name":"v99.0.0.1"}`)
	}))
	defer srv.Close()
	oldURL, oldVer := latestURL, version
	latestURL, version = srv.URL, "0.9.7.10"
	defer func() { latestURL, version = oldURL, oldVer }()

	rs, l, err := startResident()
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	defer rs.stop()
	got := fakeTray(rs)
	info := rs.checkUpdate(true)
	if !info.Newer || info.Latest != "99.0.0.1" {
		t.Fatalf("não viu a versão nova: %+v", info)
	}
	rs.checkUpdate(true)
	if got.count() != 1 || !strings.Contains(got.list[0], "99.0.0.1") || got.last == nil {
		t.Fatalf("devia avisar uma vez, com clique para atualizar: %v", got.list)
	}
	// desligar o aviso de versão nova
	rs.doOp("updates", false)
	rs.mu.Lock()
	rs.announced = ""
	rs.mu.Unlock()
	rs.checkUpdate(true)
	if got.count() != 1 {
		t.Fatal("avisou com a opção desligada")
	}
}

func TestRestartOpAsksToReopen(t *testing.T) {
	t.Setenv("HOME", t.TempDir())
	t.Setenv("LOCALAPPDATA", t.TempDir())
	ctlPort = freePort(t)
	rs, l, err := startResident()
	if err != nil {
		t.Fatal(err)
	}
	defer l.Close()
	c, r, err := dialResident("restart")
	if err != nil {
		t.Fatal(err)
	}
	line, _ := bufio.NewReader(r).ReadString('\n')
	c.Close()
	if strings.TrimSpace(line) != "ok" {
		t.Fatalf("resposta: %q", line)
	}
	<-rs.quit
	rs.mu.Lock()
	exe := rs.restartExe
	rs.mu.Unlock()
	if exe != installedExe() {
		t.Fatalf("devia reabrir o programa instalado, veio %q", exe)
	}
}
