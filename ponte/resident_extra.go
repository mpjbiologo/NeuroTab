package main

// Ponte na bandeja, fases 2 e 3 (0.9.7.10):
//   - avisos no ícone (balões do Windows) mandados pela extensão: clima, atualizações, lembretes, Finanças, preços;
//   - página de configurações da Ponte (só neste computador): estado, pausar, avisos, iniciar com o Windows,
//     versão nova e registro do que aconteceu;
//   - atualização da própria Ponte: procura versão nova no GitHub (2 vezes por dia), avisa com
//     "clique aqui para atualizar", baixa conferindo a soma SHA-256 oficial e reabre na versão nova.

import (
	"bufio"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"time"
)

// ---------- configurações da Ponte (appDir/ponte-config.json) ----------

type ponteConfig struct {
	Notify  bool `json:"notify"`  // mostrar os avisos da extensão no ícone
	Updates bool `json:"updates"` // procurar e avisar versão nova da Ponte
	Sound   bool `json:"sound"`   // tocar o som de aviso do Windows com a janelinha (0.9.7.11)
}

func configPath() string { return filepath.Join(residentDir(), "ponte-config.json") }

func loadConfig() ponteConfig {
	c := ponteConfig{Notify: true, Updates: true, Sound: true}
	if b, err := os.ReadFile(configPath()); err == nil {
		_ = json.Unmarshal(b, &c)
	}
	return c
}

func saveConfig(c ponteConfig) {
	b, _ := json.Marshal(c)
	_ = os.MkdirAll(residentDir(), 0o700)
	_ = os.WriteFile(configPath(), b, 0o600)
}

// ---------- registro (os últimos 100 acontecimentos, só na memória) ----------

type logEntry struct {
	At   int64  `json:"at"`
	Text string `json:"text"`
}

type ringLog struct {
	mu   sync.Mutex
	list []logEntry
}

func (l *ringLog) add(format string, a ...any) {
	l.mu.Lock()
	defer l.mu.Unlock()
	l.list = append(l.list, logEntry{At: time.Now().UnixMilli(), Text: fmt.Sprintf(format, a...)})
	if len(l.list) > 100 {
		l.list = l.list[len(l.list)-100:]
	}
}

func (l *ringLog) all() []logEntry {
	l.mu.Lock()
	defer l.mu.Unlock()
	return append([]logEntry(nil), l.list...)
}

// ---------- avisos ----------

// TrayNote: um aviso da extensão para o ícone.
type TrayNote struct {
	Kind  string `json:"kind"` // weather, update, reminder, finance, price, other
	Title string `json:"title"`
	Text  string `json:"text"`
	URL   string `json:"url,omitempty"` // ao clicar (só http/https)
}

func cleanNote(n TrayNote) (TrayNote, bool) {
	cut := func(s string, max int) string {
		s = strings.TrimSpace(strings.ReplaceAll(s, "\x00", ""))
		if r := []rune(s); len(r) > max {
			s = string(r[:max-1]) + "…"
		}
		return s
	}
	n.Title, n.Text = cut(n.Title, 60), cut(n.Text, 200)
	if n.URL != "" && !strings.HasPrefix(n.URL, "https://") && !strings.HasPrefix(n.URL, "http://") {
		n.URL = ""
	}
	if len(n.URL) > 2000 {
		n.URL = ""
	}
	return n, n.Title != "" || n.Text != ""
}

// showNote mostra o aviso (se a pessoa deixou) e devolve se mostrou.
func (rs *resident) showNote(n TrayNote) (bool, string) {
	n, ok := cleanNote(n)
	if !ok {
		return false, "vazio"
	}
	if !rs.pcfg().Notify {
		return false, "avisos desligados na Ponte"
	}
	if rs.balloon == nil {
		return false, "sem bandeja neste sistema"
	}
	var click func()
	if n.URL != "" {
		u := n.URL
		click = func() { openURL(u) }
	}
	rs.balloon(n.Title, n.Text, click)
	rs.log.add("Aviso: %s", n.Title)
	return true, ""
}

func (rs *resident) pcfg() ponteConfig {
	rs.mu.Lock()
	defer rs.mu.Unlock()
	return rs.conf
}

func (rs *resident) setCfg(f func(*ponteConfig)) ponteConfig {
	rs.mu.Lock()
	f(&rs.conf)
	c := rs.conf
	rs.mu.Unlock()
	saveConfig(c)
	return c
}

// ---------- versão nova da Ponte ----------

const releasesAPI = "https://api.github.com/repos/mpjbiologo/NeuroTab/releases/latest"
const releasesDL = "https://github.com/mpjbiologo/NeuroTab/releases/download/"

// cmpVer compara versões como 0.9.7.10 (todas as partes; "v" opcional). -1, 0 ou 1.
func cmpVer(a, b string) int {
	pa := strings.Split(strings.TrimPrefix(strings.TrimSpace(a), "v"), ".")
	pb := strings.Split(strings.TrimPrefix(strings.TrimSpace(b), "v"), ".")
	for i := 0; i < len(pa) || i < len(pb) || i < 3; i++ {
		var x, y int
		if i < len(pa) {
			x, _ = strconv.Atoi(pa[i])
		}
		if i < len(pb) {
			y, _ = strconv.Atoi(pb[i])
		}
		if x != y {
			if x < y {
				return -1
			}
			return 1
		}
	}
	return 0
}

var latestURL = releasesAPI // os testes trocam

// latestVersion pergunta ao GitHub qual é a última versão publicada (só o número; nada seu vai junto).
func latestVersion(ctx context.Context) (string, error) {
	req, err := http.NewRequestWithContext(ctx, "GET", latestURL, nil)
	if err != nil {
		return "", err
	}
	req.Header.Set("Accept", "application/vnd.github+json")
	req.Header.Set("User-Agent", "NeuroTab-Ponte/"+version)
	res, err := (&http.Client{Timeout: 20 * time.Second}).Do(req)
	if err != nil {
		return "", err
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return "", fmt.Errorf("o GitHub respondeu %d", res.StatusCode)
	}
	var v struct {
		Tag string `json:"tag_name"`
	}
	if err := json.NewDecoder(io.LimitReader(res.Body, 1<<20)).Decode(&v); err != nil {
		return "", err
	}
	return strings.TrimPrefix(v.Tag, "v"), nil
}

// UpdateInfo: o que a página de configurações mostra.
type UpdateInfo struct {
	Latest  string `json:"latest,omitempty"`
	Newer   bool   `json:"newer"`
	Checked int64  `json:"checked,omitempty"`
	Busy    bool   `json:"busy"`
	Error   string `json:"error,omitempty"`
}

func (rs *resident) checkUpdate(notify bool) UpdateInfo {
	if version == "dev" {
		return UpdateInfo{Error: "versão de desenvolvimento: sem atualização automática"}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	latest, err := latestVersion(ctx)
	rs.mu.Lock()
	rs.upd.Checked = time.Now().UnixMilli()
	if err != nil {
		rs.upd.Error = err.Error()
	} else {
		rs.upd.Error, rs.upd.Latest = "", latest
		rs.upd.Newer = cmpVer(latest, version) > 0
	}
	info := rs.upd
	announce := notify && info.Newer && rs.announced != latest
	if announce {
		rs.announced = latest
	}
	rs.mu.Unlock()
	if err != nil {
		rs.log.add("Não deu para procurar versão nova: %v", err)
		return info
	}
	if announce && rs.balloon != nil && rs.pcfg().Updates {
		rs.log.add("Versão nova da Ponte: %s", latest)
		rs.balloon("NeuroTab Ponte "+latest+" disponível", "Clique aqui para atualizar agora (leva alguns segundos).", func() { go rs.selfUpdate() })
	}
	return info
}

// assetName: o arquivo da Ponte deste sistema na release.
func assetName() string {
	name := "neurotab-ponte-" + runtime.GOOS + "-" + runtime.GOARCH
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	return name
}

// selfUpdate baixa a versão nova, confere a soma SHA-256 oficial, troca o programa e reabre a bandeja.
func (rs *resident) selfUpdate() error {
	rs.mu.Lock()
	if rs.upd.Busy {
		rs.mu.Unlock()
		return errors.New("já está atualizando")
	}
	latest := rs.upd.Latest
	rs.upd.Busy = true
	rs.mu.Unlock()
	fail := func(err error) error {
		rs.mu.Lock()
		rs.upd.Busy, rs.upd.Error = false, err.Error()
		rs.mu.Unlock()
		rs.log.add("A atualização falhou: %v", err)
		if rs.balloon != nil {
			rs.balloon("Não deu para atualizar a Ponte", err.Error(), nil)
		}
		return err
	}
	if latest == "" || cmpVer(latest, version) <= 0 {
		return fail(errors.New("não há versão nova"))
	}
	rs.log.add("Atualizando para a %s…", latest)
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	defer cancel()
	data, err := fetchVerified(ctx, releasesDL+"v"+latest+"/", assetName(), "neurotab-ponte-SHA256SUMS.txt", nil)
	if err != nil {
		return fail(err)
	}
	dst := installedExe()
	tmp := dst + ".new"
	if err := os.WriteFile(tmp, data, 0o755); err != nil {
		return fail(err)
	}
	if err := swapInto(tmp, dst); err != nil {
		return fail(err)
	}
	rs.log.add("Ponte %s instalada; reabrindo", latest)
	rs.restart(dst)
	return nil
}

func installedExe() string {
	home, _ := os.UserHomeDir()
	name := "neurotab-ponte"
	if runtime.GOOS == "windows" {
		name += ".exe"
	}
	return filepath.Join(appDir(home), name)
}

// restart: fecha esta bandeja e abre a do programa em exe (a nova espera as portas soltarem).
func (rs *resident) restart(exe string) {
	rs.mu.Lock()
	rs.restartExe = exe
	rs.mu.Unlock()
	rs.stop()
}

// ---------- ctl: "notify" e "restart" ----------

func (rs *resident) ctlExtra(op string, r *bufio.Reader, w io.Writer) bool {
	switch op {
	case "notify":
		line, _ := r.ReadString('\n')
		var n TrayNote
		shown, why := false, "aviso inválido"
		if json.Unmarshal([]byte(line), &n) == nil {
			shown, why = rs.showNote(n)
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"shown": shown, "reason": why})
		return true
	case "config":
		_, _ = fmt.Fprintln(w, rs.configURL())
		return true
	case "restart": // o instalador trocou o programa: reabre na versão nova
		_, _ = w.Write([]byte("ok\n"))
		rs.restart(installedExe())
		return true
	}
	return false
}

// notifyResident: um aviso da extensão (pela cópia da Ponte que o navegador abriu) até a bandeja.
func notifyResident(raw json.RawMessage) map[string]any {
	c, r, err := dialResident("notify")
	if err != nil {
		return map[string]any{"shown": false, "reason": "a Ponte não está na bandeja"}
	}
	defer c.Close()
	_ = c.SetDeadline(time.Now().Add(5 * time.Second))
	one := strings.ReplaceAll(string(raw), "\n", " ")
	if _, err := fmt.Fprintln(c, one); err != nil {
		return map[string]any{"shown": false, "reason": err.Error()}
	}
	var out map[string]any
	if json.NewDecoder(r).Decode(&out) != nil {
		return map[string]any{"shown": false, "reason": "sem resposta da bandeja"}
	}
	return out
}

// ---------- página de configurações ----------

func (rs *resident) configURL() string {
	if rs.qrPort == 0 {
		return ""
	}
	return fmt.Sprintf("http://127.0.0.1:%d/config?k=%s", rs.qrPort, rs.qrKey)
}

func (rs *resident) state() map[string]any {
	rs.mu.Lock()
	upd := rs.upd
	rs.mu.Unlock()
	return map[string]any{
		"status": rs.status(), "config": rs.pcfg(), "autostart": autostartOn(), "tray": traySupported,
		"update": upd, "log": rs.log.all(), "qr": rs.qrURL(),
	}
}

func (rs *resident) doOp(op string, on bool) map[string]any {
	switch op {
	case "pause":
		rs.setPaused(on)
		rs.log.add("%s", map[bool]string{true: "Pausada", false: "Retomada"}[on])
	case "notify":
		rs.setCfg(func(c *ponteConfig) { c.Notify = on })
	case "updates":
		rs.setCfg(func(c *ponteConfig) { c.Updates = on })
	case "sound":
		rs.setCfg(func(c *ponteConfig) { c.Sound = on })
	case "autostart":
		if err := setAutostart(on); err != nil {
			return map[string]any{"error": err.Error()}
		}
	case "check":
		rs.checkUpdate(false)
	case "update":
		go rs.selfUpdate()
	case "test":
		if ok, why := rs.showNote(TrayNote{Kind: "other", Title: "NeuroTab Ponte", Text: "Os avisos da bandeja estão funcionando ✓"}); !ok {
			return map[string]any{"error": why}
		}
	case "quit":
		go func() { time.Sleep(300 * time.Millisecond); rs.stop() }()
	default:
		return map[string]any{"error": "pedido desconhecido"}
	}
	return rs.state()
}

func (rs *resident) configRoutes(mux *http.ServeMux, ok func(*http.Request) bool) {
	sameOrigin := func(r *http.Request) bool {
		o := r.Header.Get("Origin")
		return o == "" || o == fmt.Sprintf("http://127.0.0.1:%d", rs.qrPort)
	}
	mux.HandleFunc("/config", func(w http.ResponseWriter, r *http.Request) {
		if !ok(r) {
			http.Error(w, "não", http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'")
		_, _ = w.Write([]byte(configPage))
	})
	mux.HandleFunc("/api/state", func(w http.ResponseWriter, r *http.Request) {
		if !ok(r) {
			http.Error(w, "não", http.StatusForbidden)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(rs.state())
	})
	mux.HandleFunc("/api/do", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost || !ok(r) || !sameOrigin(r) {
			http.Error(w, "não", http.StatusForbidden)
			return
		}
		var in struct {
			Op string `json:"op"`
			On bool   `json:"on"`
		}
		if json.NewDecoder(io.LimitReader(r.Body, 4096)).Decode(&in) != nil {
			http.Error(w, "pedido inválido", http.StatusBadRequest)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(rs.doOp(in.Op, in.On))
	})
}

const configPage = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>NeuroTab Ponte — Configurações</title>
<style>
:root{color-scheme:light dark;--bg:#f4f5f8;--card:#fff;--text:#14161c;--muted:#5b6070;--line:#e3e5ec;--accent:#6b4fe0;--ok:#1d8a4e;--bad:#c33}
@media (prefers-color-scheme:dark){:root{--bg:#121318;--card:#1b1d24;--text:#eceef4;--muted:#9aa0b0;--line:#2b2e38;--accent:#9b85ff;--ok:#4cc38a;--bad:#ff6b6b}}
body{font:15px system-ui,sans-serif;margin:0;background:var(--bg);color:var(--text)}
main{max-width:720px;margin:24px auto;padding:0 16px;display:grid;gap:14px}
h1{font-size:22px;margin:0}h2{font-size:15px;margin:0 0 8px;color:var(--muted);text-transform:uppercase;letter-spacing:.04em}
section{background:var(--card);border:1px solid var(--line);border-radius:14px;padding:16px 18px}
.row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin:6px 0}.row label{flex:1}
button{font:inherit;padding:7px 14px;border-radius:9px;border:1px solid var(--line);background:var(--card);color:var(--text);cursor:pointer}
button.primary{background:var(--accent);border-color:var(--accent);color:#fff}button:disabled{opacity:.5;cursor:default}
.muted{color:var(--muted)}.ok{color:var(--ok)}.bad{color:var(--bad)}
ul{list-style:none;padding:0;margin:0;max-height:260px;overflow:auto;font-size:13px}li{padding:3px 0;border-bottom:1px solid var(--line)}
code{font-size:13px}
</style>
<main>
<h1>🌉 NeuroTab Ponte</h1>
<section><h2>Estado</h2><div id="st" class="muted">Carregando…</div>
<div class="row"><button id="pause"></button><button id="qr">📱 Mostrar o QR do celular</button></div></section>
<section><h2>Avisos no ícone</h2>
<div class="row"><label><input type="checkbox" id="notify"> Mostrar os avisos da NeuroTab numa janelinha perto do relógio</label><button id="test">Testar</button></div>
<div class="row"><label><input type="checkbox" id="sound"> Tocar o som de aviso do Windows</label></div>
<p class="muted">Quais avisos chegam (clima, atualizações, lembretes, Finanças, preços) você escolhe na extensão: Configurações → Sistema → Apps externos.</p></section>
<section><h2>Atualização da Ponte</h2><div id="upd" class="muted"></div>
<div class="row"><label><input type="checkbox" id="updates"> Procurar versão nova e avisar no ícone</label></div>
<div class="row"><button id="check">Procurar agora</button><button id="update" class="primary" hidden>Atualizar agora</button></div></section>
<section><h2>Sistema</h2>
<div class="row"><label><input type="checkbox" id="autostart"> Iniciar com o Windows</label></div>
<div class="row"><button id="quit">Fechar a bandeja</button></div></section>
<section><h2>Registro</h2><ul id="log"></ul></section>
</main>
<script>
const k=new URLSearchParams(location.search).get('k');const $=(s)=>document.getElementById(s);let S=null;
async function load(){const r=await fetch('/api/state?k='+encodeURIComponent(k));if(!r.ok){$('st').textContent='Esta página só abre pelo ícone da Ponte.';return}S=await r.json();paint()}
async function act(op,on){const r=await fetch('/api/do?k='+encodeURIComponent(k),{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,on:!!on})});const j=await r.json();if(j.error)alert(j.error);else{S=j;paint()}}
function paint(){const s=S.status;
$('st').innerHTML=(s.paused?'⏸️ Pausada':s.lan?'🟢 Página do celular ligada (porta '+s.port+')':'⚪ Página do celular desligada')+'<br>'+(s.browser?'🧩 Navegador conectado':'🧩 Navegador fechado')+'<br><span class="muted">Versão '+s.version+'</span>';
$('pause').textContent=s.paused?'▶️ Retomar':'⏸️ Pausar';$('qr').disabled=!s.lan;
$('notify').checked=S.config.notify;$('sound').checked=S.config.sound;$('sound').disabled=!S.config.notify;$('updates').checked=S.config.updates;$('autostart').checked=S.autostart;$('autostart').disabled=!S.tray;$('test').disabled=!S.config.notify;
const u=S.update;$('upd').innerHTML=u.busy?'⏳ Atualizando…':u.error?'<span class="bad">'+u.error.replace(/</g,'&lt;')+'</span>':u.newer?'🆕 Versão nova: <b>'+u.latest+'</b>':u.latest?'<span class="ok">✓ Está na versão mais nova ('+u.latest+')</span>':'Ainda não procurou.';
$('update').hidden=!u.newer||u.busy;
$('log').innerHTML=S.log.slice().reverse().map((e)=>'<li><span class="muted">'+new Date(e.at).toLocaleString()+'</span> · '+e.text.replace(/</g,'&lt;')+'</li>').join('')||'<li class="muted">Nada ainda.</li>'}
$('pause').onclick=()=>act('pause',!S.status.paused);$('qr').onclick=()=>open(S.qr,'_blank');
$('notify').onchange=(e)=>act('notify',e.target.checked);$('sound').onchange=(e)=>act('sound',e.target.checked);$('updates').onchange=(e)=>act('updates',e.target.checked);
$('autostart').onchange=(e)=>act('autostart',e.target.checked);$('test').onclick=()=>act('test');
$('check').onclick=()=>act('check');$('update').onclick=()=>act('update');
$('quit').onclick=()=>{if(confirm('Fechar a Ponte da bandeja? A página do celular só volta com o navegador aberto.'))act('quit')};
load();setInterval(load,4000);
</script></html>`
