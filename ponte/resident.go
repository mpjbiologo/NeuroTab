package main

// Ponte na bandeja (0.9.7.9, fase 1). Um processo da Ponte fica de pé (ícone perto do relógio no Windows) e é ele
// quem serve a página do celular, mesmo com o navegador fechado. Quando o navegador abre a Ponte (native messaging),
// essa outra cópia só leva as mensagens até o processo da bandeja (relayToResident).
//
// Controle: TCP em 127.0.0.1 (porta ctlPort) com uma chave aleatória guardada só para este usuário
// (appDir/ponte-ctl.key). Primeira linha = chave; segunda = "session" (depois vêm as mensagens no formato do
// native messaging), "status" ou "quit".
// A última configuração (o hello da extensão) fica em appDir/ponte-state.json para abrir a página do celular
// sozinha ao ligar o computador. "bye" (a pessoa desligou a página do celular) fecha a página e apaga essa cópia.

import (
	"bufio"
	"crypto/subtle"
	_ "embed"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"
)

//go:embed web/qrcode.js
var qrJS []byte

var ctlPort = 41399 // os testes trocam

func residentDir() string {
	home, _ := os.UserHomeDir()
	return appDir(home)
}

func ctlKeyPath() string { return filepath.Join(residentDir(), "ponte-ctl.key") }
func statePath() string  { return filepath.Join(residentDir(), "ponte-state.json") }
func helloSig(m *Msg) string {
	return strings.Join([]string{m.Token, m.Name, fmt.Sprint(m.Port), m.Bind, m.PassSalt, m.PassKey, fmt.Sprint(m.Connect)}, "\x00")
}

type resident struct {
	mu      sync.Mutex
	key     string
	cfg     *Msg       // último hello
	srv     *lanServer // página do celular (nil = fechada)
	hub     *Hub
	link    *writer // extensão ligada agora (nil = navegador fechado)
	paused  bool
	qrKey   string
	qrPort  int
	changed func() // avisa a bandeja (ícone e dica) que o estado mudou
	quit    chan struct{}
	once    sync.Once
	// 0.9.7.10 (fases 2 e 3)
	conf       ponteConfig
	log        ringLog
	upd        UpdateInfo
	announced  string                                 // versão nova já avisada
	balloon    func(title, text string, click func()) // aviso no ícone (só com bandeja)
	restartExe string                                 // ao fechar, reabrir este programa (atualização)
}

// ResidentStatus: o que a bandeja e a extensão mostram.
type ResidentStatus struct {
	Running bool     `json:"running"`
	Version string   `json:"version"`
	LAN     bool     `json:"lan"`
	Port    int      `json:"port,omitempty"`
	URLs    []string `json:"urls,omitempty"`
	Browser bool     `json:"browser"`
	Paused  bool     `json:"paused"`
}

func (rs *resident) status() ResidentStatus {
	rs.mu.Lock()
	defer rs.mu.Unlock()
	st := ResidentStatus{Running: true, Version: version, Browser: rs.link != nil, Paused: rs.paused}
	if rs.srv != nil {
		st.LAN, st.Port, st.URLs = true, rs.srv.ready.Port, rs.srv.ready.URLs
	}
	return st
}

func (rs *resident) emit(m Msg) error {
	rs.mu.Lock()
	l := rs.link
	rs.mu.Unlock()
	if l == nil {
		return errors.New("navegador fechado")
	}
	return l.send(m)
}

func (rs *resident) online() bool {
	rs.mu.Lock()
	defer rs.mu.Unlock()
	return rs.link != nil
}

func (rs *resident) notify() {
	if rs.changed != nil {
		go rs.changed()
	}
}

// apply abre (ou reabre, se a configuração mudou) a página do celular. Chamado com rs.mu livre.
func (rs *resident) apply(cfg *Msg) (Msg, error) {
	rs.mu.Lock()
	same := rs.cfg != nil && rs.srv != nil && helloSig(rs.cfg) == helloSig(cfg)
	old := rs.srv
	paused := rs.paused
	if same {
		ready := rs.srv.ready
		rs.mu.Unlock()
		return ready, nil
	}
	rs.cfg, rs.srv, rs.hub = cfg, nil, nil
	rs.mu.Unlock()
	if old != nil {
		_ = old.http.Close()
	}
	saveState(cfg)
	if paused {
		return Msg{Type: "error", Message: "a NeuroTab Ponte está pausada na bandeja"}, errors.New("pausada")
	}
	srv, hub, err := startServer(cfg, rs.emit, rs.online)
	if err != nil {
		rs.log.add("Não abriu a página do celular: %v", err)
		return Msg{Type: "error", Message: err.Error()}, err
	}
	rs.log.add("Página do celular aberta (porta %d)", srv.ready.Port)
	rs.mu.Lock()
	rs.srv, rs.hub = srv, hub
	rs.mu.Unlock()
	rs.notify()
	return srv.ready, nil
}

// stopLAN fecha a página do celular. forget apaga a configuração guardada (a pessoa desligou na extensão).
func (rs *resident) stopLAN(forget bool) {
	rs.mu.Lock()
	old := rs.srv
	rs.srv, rs.hub = nil, nil
	if forget {
		rs.cfg = nil
	}
	rs.mu.Unlock()
	if old != nil {
		_ = old.http.Close()
		rs.log.add("Página do celular fechada")
	}
	if forget {
		_ = os.Remove(statePath())
	}
	rs.notify()
}

func (rs *resident) setPaused(p bool) {
	rs.mu.Lock()
	rs.paused = p
	cfg := rs.cfg
	rs.mu.Unlock()
	if p {
		rs.stopLAN(false)
		return
	}
	if cfg != nil {
		_, _ = rs.apply(cfg)
	}
	rs.notify()
}

// session: uma cópia da Ponte aberta pelo navegador trouxe a extensão até aqui.
func (rs *resident) session(conn net.Conn, r *bufio.Reader) {
	defer conn.Close()
	first, err := readMsg(r)
	if err != nil || first.Type != "hello" || len(first.Token) < 16 {
		return
	}
	w := &writer{w: conn}
	rs.mu.Lock()
	prev := rs.link
	rs.link = w // a conexão mais nova manda (outro navegador ou a extensão reabrindo)
	rs.mu.Unlock()
	if prev != nil {
		_ = prev.send(Msg{Type: "error", Message: "outra janela da NeuroTab assumiu a Ponte"})
	}
	rs.log.add("Navegador conectado")
	rs.notify()
	ready, err := rs.apply(first)
	_ = w.send(ready)
	bye := false
	if err == nil {
		rs.mu.Lock()
		hub := rs.hub
		rs.mu.Unlock()
		if hub != nil {
			bye = msgLoop(hub, r, w)
		}
	}
	rs.mu.Lock()
	if rs.link == w {
		rs.link = nil
	}
	rs.mu.Unlock()
	if bye {
		rs.stopLAN(true)
	}
	rs.log.add("%s", map[bool]string{true: "A NeuroTab desligou a página do celular", false: "Navegador fechado"}[bye])
	rs.notify()
}

func saveState(cfg *Msg) {
	b, err := json.Marshal(cfg)
	if err != nil {
		return
	}
	_ = os.MkdirAll(residentDir(), 0o700)
	_ = os.WriteFile(statePath(), b, 0o600)
}

func loadState() *Msg {
	b, err := os.ReadFile(statePath())
	if err != nil {
		return nil
	}
	var m Msg
	if json.Unmarshal(b, &m) != nil || len(m.Token) < 16 {
		return nil
	}
	return &m
}

// startResident abre o controle e (se houver configuração guardada) a página do celular.
func startResident() (*resident, net.Listener, error) {
	var l net.Listener
	var err error
	for i := 0; i < 40; i++ { // depois de uma atualização, a versão antiga leva um instante para soltar a porta
		if l, err = net.Listen("tcp", fmt.Sprintf("127.0.0.1:%d", ctlPort)); err == nil {
			break
		}
		if _, alive := residentStatus(); alive {
			break
		}
		time.Sleep(250 * time.Millisecond)
	}
	if err != nil {
		return nil, nil, fmt.Errorf("a NeuroTab Ponte já está na bandeja (ou a porta %d está ocupada)", ctlPort)
	}
	rs := &resident{key: randHex(32), qrKey: randHex(16), quit: make(chan struct{}), conf: loadConfig()}
	rs.log.add("NeuroTab Ponte %s na bandeja", version)
	_ = os.MkdirAll(residentDir(), 0o700)
	if err := os.WriteFile(ctlKeyPath(), []byte(rs.key), 0o600); err != nil {
		l.Close()
		return nil, nil, err
	}
	if cfg := loadState(); cfg != nil {
		_, _ = rs.apply(cfg)
	}
	rs.startQR()
	go rs.serveCtl(l)
	return rs, l, nil
}

func (rs *resident) stop() {
	rs.once.Do(func() {
		rs.stopLAN(false)
		_ = os.Remove(ctlKeyPath())
		close(rs.quit)
	})
}

func (rs *resident) serveCtl(l net.Listener) {
	for {
		c, err := l.Accept()
		if err != nil {
			return
		}
		go rs.ctl(c)
	}
}

func (rs *resident) ctl(c net.Conn) {
	_ = c.SetReadDeadline(time.Now().Add(10 * time.Second))
	r := bufio.NewReader(c)
	key, _ := r.ReadString('\n')
	op, _ := r.ReadString('\n')
	if subtle.ConstantTimeCompare([]byte(strings.TrimSpace(key)), []byte(rs.key)) != 1 {
		c.Close()
		return
	}
	switch strings.TrimSpace(op) {
	case "session":
		_ = c.SetReadDeadline(time.Time{})
		rs.session(c, r)
	case "status":
		_ = json.NewEncoder(c).Encode(rs.status())
		c.Close()
	case "quit":
		_, _ = c.Write([]byte("ok\n"))
		c.Close()
		rs.stop()
	default:
		rs.ctlExtra(strings.TrimSpace(op), r, c)
		c.Close()
	}
}

// dialResident: conecta ao processo da bandeja, se ele estiver de pé.
func dialResident(op string) (net.Conn, *bufio.Reader, error) {
	key, err := os.ReadFile(ctlKeyPath())
	if err != nil {
		return nil, nil, err
	}
	c, err := net.DialTimeout("tcp", fmt.Sprintf("127.0.0.1:%d", ctlPort), 800*time.Millisecond)
	if err != nil {
		return nil, nil, err
	}
	if _, err := fmt.Fprintf(c, "%s\n%s\n", strings.TrimSpace(string(key)), op); err != nil {
		c.Close()
		return nil, nil, err
	}
	return c, bufio.NewReader(c), nil
}

func residentStatus() (ResidentStatus, bool) {
	c, r, err := dialResident("status")
	if err != nil {
		return ResidentStatus{}, false
	}
	defer c.Close()
	_ = c.SetReadDeadline(time.Now().Add(3 * time.Second))
	var st ResidentStatus
	if json.NewDecoder(r).Decode(&st) != nil {
		return ResidentStatus{}, false
	}
	return st, true
}

// relayToResident: se a Ponte estiver na bandeja, leva esta conexão do navegador até ela e devolve true.
func relayToResident(first *Msg, in *bufio.Reader, out io.Writer) (bool, error) {
	c, cr, err := dialResident("session")
	if err != nil {
		return false, nil
	}
	defer c.Close()
	if err := writeMsg(c, first); err != nil {
		return false, nil
	}
	done := make(chan error, 2)
	go func() { _, err := io.Copy(out, cr); done <- err }() // bandeja → navegador
	go func() { _, err := io.Copy(c, in); done <- err }()   // navegador → bandeja
	<-done
	return true, nil
}

func writeMsg(w io.Writer, m *Msg) error {
	return (&writer{w: w}).send(*m)
}

// Página do QR (só neste computador, com uma chave na URL): o mesmo QR que as Configurações mostram.
func (rs *resident) startQR() {
	l, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return
	}
	rs.qrPort = l.Addr().(*net.TCPAddr).Port
	mux := http.NewServeMux()
	ok := func(r *http.Request) bool {
		return subtle.ConstantTimeCompare([]byte(r.URL.Query().Get("k")), []byte(rs.qrKey)) == 1
	}
	mux.HandleFunc("/qrcode.js", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
		_, _ = w.Write([]byte(strings.Replace(string(qrJS), "export default qrcode;", "", 1)))
	})
	rs.configRoutes(mux, ok)
	mux.HandleFunc("/qr", func(w http.ResponseWriter, r *http.Request) {
		if !ok(r) {
			http.Error(w, "não", http.StatusForbidden)
			return
		}
		st := rs.status()
		urls, _ := json.Marshal(st.URLs)
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		fmt.Fprintf(w, qrPage, urls, version)
	})
	go func() { _ = http.Serve(l, mux) }()
}

func (rs *resident) qrURL() string {
	if rs.qrPort == 0 {
		return ""
	}
	return fmt.Sprintf("http://127.0.0.1:%d/qr?k=%s", rs.qrPort, rs.qrKey)
}

const qrPage = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>NeuroTab Ponte — QR do celular</title>
<style>body{font:16px system-ui,sans-serif;margin:0;display:grid;place-items:center;min-height:100vh;background:#f4f5f8;color:#14161c}
main{background:#fff;padding:28px 32px;border-radius:16px;box-shadow:0 10px 30px #0002;max-width:420px;text-align:center}
#qr svg{width:280px;height:280px}small{color:#555}code{word-break:break-all}</style>
<main><h1>📱 Ligar o celular</h1><div id="qr"></div><p id="msg"></p><small>NeuroTab Ponte %[2]s · esta página só abre neste computador</small></main>
<script src="/qrcode.js"></script><script>
const urls=%[1]s;const msg=document.getElementById('msg');
if(!urls||!urls.length){msg.textContent='A página do celular está fechada. Ligue em NeuroTab → Configurações → Celular (ou retome a Ponte na bandeja).';}
else{const q=qrcode(0,'M');q.addData(urls[0]);q.make();document.getElementById('qr').innerHTML=q.createSvgTag({cellSize:6,margin:2,scalable:true});
msg.innerHTML='Aponte a câmera do celular (ou o app NeuroTab Connect) para o QR. Mesmo Wi-Fi deste computador.<br><code>'+urls[0].replace(/#.*/,'')+'</code>';}
</script></html>`

// runResident: o processo que fica de pé. tray=true mostra o ícone (Windows); false é só para testes e Linux.
func runResident(tray bool) int {
	rs, l, err := startResident()
	if err != nil {
		fmt.Fprintln(os.Stderr, "neurotab-ponte:", err)
		return 1
	}
	if tray && traySupported {
		go rs.updateLoop()
		runTray(rs) // volta quando a pessoa escolhe Sair (ou ao atualizar)
		rs.stop()
	} else {
		<-rs.quit
	}
	l.Close()
	rs.mu.Lock()
	exe := rs.restartExe
	rs.mu.Unlock()
	if exe != "" { // atualizou: abre a bandeja da versão nova (ela espera esta soltar as portas)
		if err := spawnResidentAt(exe); err != nil {
			fmt.Fprintln(os.Stderr, "neurotab-ponte: não reabri a bandeja:", err)
		}
	}
	return 0
}

// updateLoop procura versão nova da Ponte 2 minutos depois de abrir e depois a cada 12 horas.
func (rs *resident) updateLoop() {
	t := time.NewTimer(2 * time.Minute)
	defer t.Stop()
	for {
		select {
		case <-rs.quit:
			return
		case <-t.C:
			if rs.pcfg().Updates {
				rs.checkUpdate(true)
			}
			t.Reset(12 * time.Hour)
		}
	}
}

// handleTray: pedidos da extensão sobre a bandeja (estado, abrir, fechar, iniciar com o sistema).
func handleTray(op string, on bool) map[string]any {
	out := map[string]any{"supported": traySupported}
	switch op {
	case "start":
		if _, ok := residentStatus(); !ok && traySupported {
			if err := spawnResidentAt(""); err != nil {
				out["error"] = err.Error()
			}
			for i := 0; i < 30; i++ { // espera ficar de pé (até ~3 s)
				if _, ok := residentStatus(); ok {
					break
				}
				time.Sleep(100 * time.Millisecond)
			}
		}
	case "stop":
		if c, r, err := dialResident("quit"); err == nil {
			_ = c.SetReadDeadline(time.Now().Add(3 * time.Second))
			_, _ = r.ReadString('\n')
			c.Close()
		}
	case "autostart":
		if err := setAutostart(on); err != nil {
			out["error"] = err.Error()
		}
	}
	st, ok := residentStatus()
	out["running"] = ok
	if ok {
		out["status"] = st
		if u := residentConfigURL(); u != "" {
			out["config"] = u
		}
	}
	out["autostart"] = autostartOn()
	return out
}

// residentConfigURL: o endereço da página de configurações da bandeja (com a chave), para a extensão abrir.
func residentConfigURL() string {
	c, r, err := dialResident("config")
	if err != nil {
		return ""
	}
	defer c.Close()
	_ = c.SetReadDeadline(time.Now().Add(3 * time.Second))
	line, _ := r.ReadString('\n')
	return strings.TrimSpace(line)
}
