package main

// Servidor na rede local: a página do celular, a lista de itens, o envio e o "ao vivo" (SSE).
// Tudo em /api exige o token que a extensão gerou (vai no QR, depois do "#", e o celular manda no cabeçalho).

import (
	"crypto/rand"
	_ "embed"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net"
	"net/http"
	"strings"
	"sync"
	"time"
)

//go:embed web/index.html
var page []byte

const keep = 50

type Payload struct {
	V     int             `json:"v"`
	ID    string          `json:"id"`
	At    int64           `json:"at"`
	From  map[string]any  `json:"from"`
	Kind  string          `json:"kind,omitempty"`
	Dest  string          `json:"dest,omitempty"` // NeuroTab Connect (0.9.6): "brain" = vai para o cérebro
	Text  string          `json:"text"`
	Image json.RawMessage `json:"image,omitempty"`
}

type Hub struct {
	mu       sync.Mutex
	token    string
	name     string
	items    []json.RawMessage // mais novo primeiro
	subs     map[chan json.RawMessage]bool
	incoming func(json.RawMessage) // vai para a extensão
	files    map[string]*hubFile   // mídias que o celular pode pedir (0.9.3.2)
	uploaded func(p json.RawMessage, path string)
	auth     *passAuth             // senha opcional (0.9.3.3); nil = só o código do QR
	asker    *asker                // pergunta e espera a resposta da extensão (0.9.6)
	alerts   *alertsSnap           // próximos lembretes para o app agendar no celular (0.9.7.1)
	phone    func(json.RawMessage) // notificações e ligações do celular → extensão (0.9.7.2)
	cq       *cmdQueue             // comandos da extensão para o celular (0.9.7.2)
	online   func() bool           // 0.9.7.9 (bandeja): há extensão ligada agora? nil = sempre
}

// ext: sem a extensão (Ponte na bandeja com o navegador fechado), o que precisa dela espera no celular (503).
func (h *Hub) ext(w http.ResponseWriter) bool {
	if h.online == nil || h.online() {
		return true
	}
	http.Error(w, "o navegador está fechado: tente de novo depois", http.StatusServiceUnavailable)
	return false
}

func newHub(token, name string, incoming func(json.RawMessage)) *Hub {
	return &Hub{token: token, name: name, subs: map[chan json.RawMessage]bool{}, incoming: incoming}
}

func (h *Hub) add(p json.RawMessage) {
	h.mu.Lock()
	h.items = append([]json.RawMessage{p}, h.items...)
	if len(h.items) > keep {
		h.items = h.items[:keep]
	}
	for c := range h.subs {
		select {
		case c <- p:
		default: // celular lento: perde o "ao vivo", mas vê na próxima lista
		}
	}
	h.mu.Unlock()
}

func newID() string {
	b := make([]byte, 12)
	_, _ = rand.Read(b)
	return "lan-" + hex.EncodeToString(b)
}

func (h *Hub) routes() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) {
		if r.URL.Path != "/" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("Referrer-Policy", "no-referrer")
		_, _ = w.Write(page)
	})
	mux.HandleFunc("/api/items", func(w http.ResponseWriter, r *http.Request) {
		if !h.ok(r) {
			h.deny(w, r)
			return
		}
		h.mu.Lock()
		out := map[string]any{"name": h.name, "items": h.items}
		h.mu.Unlock()
		w.Header().Set("Content-Type", "application/json")
		w.Header().Set("Cache-Control", "no-store")
		_ = json.NewEncoder(w).Encode(out)
	})
	mux.HandleFunc("/api/send", func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodPost {
			http.Error(w, "POST", http.StatusMethodNotAllowed)
			return
		}
		if !h.ok(r) {
			h.deny(w, r)
			return
		}
		if !h.ext(w) {
			return
		}
		r.Body = http.MaxBytesReader(w, r.Body, 12<<20)
		var in struct {
			Text  string          `json:"text"`
			Image json.RawMessage `json:"image"`
			From  map[string]any  `json:"from"`
			Dest  string          `json:"dest"`
		}
		if err := json.NewDecoder(r.Body).Decode(&in); err != nil || (strings.TrimSpace(in.Text) == "" && len(in.Image) == 0) {
			http.Error(w, "vazio", http.StatusBadRequest)
			return
		}
		if in.From == nil {
			in.From = map[string]any{"id": "", "name": "Celular"}
		}
		kind := "text"
		if len(in.Image) > 0 {
			kind = "image"
		}
		b, _ := json.Marshal(Payload{V: 1, ID: newID(), At: time.Now().UnixMilli(), From: in.From, Kind: kind, Text: in.Text, Image: in.Image, Dest: cleanDest(in.Dest)})
		h.add(b)
		if h.incoming != nil {
			h.incoming(b)
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"ok":true}`))
	})
	mux.HandleFunc("/api/auth", h.authHandler)
	mux.HandleFunc("/api/fin", h.finHandler)
	mux.HandleFunc("/api/ping", h.pingHandler)
	mux.HandleFunc("/api/alerts", h.alertsHandler)
	mux.HandleFunc("/api/notif", h.notifHandler)
	mux.HandleFunc("/api/cmds", h.cmdsHandler)
	mux.HandleFunc("/api/file/", h.serveFile)
	mux.HandleFunc("/api/upload", h.upload)
	mux.HandleFunc("/api/events", func(w http.ResponseWriter, r *http.Request) {
		if !h.ok(r) {
			h.deny(w, r)
			return
		}
		fl, okf := w.(http.Flusher)
		if !okf {
			http.Error(w, "stream", http.StatusInternalServerError)
			return
		}
		w.Header().Set("Content-Type", "text/event-stream")
		w.Header().Set("Cache-Control", "no-store")
		c := make(chan json.RawMessage, 8)
		h.mu.Lock()
		h.subs[c] = true
		h.mu.Unlock()
		defer func() { h.mu.Lock(); delete(h.subs, c); h.mu.Unlock() }()
		fmt.Fprint(w, ": ok\n\n")
		fl.Flush()
		ping := time.NewTicker(25 * time.Second)
		defer ping.Stop()
		for {
			select {
			case <-r.Context().Done():
				return
			case p := <-c:
				fmt.Fprintf(w, "data: %s\n\n", p)
				fl.Flush()
			case <-ping.C:
				fmt.Fprint(w, ": ping\n\n")
				fl.Flush()
			}
		}
	})
	return mux
}

// listen tenta a porta pedida e as 9 seguintes.
func listen(bind string, port int) (net.Listener, int, error) {
	if bind == "" {
		bind = "0.0.0.0"
	}
	var last error
	for p := port; p < port+10; p++ {
		l, err := net.Listen("tcp", net.JoinHostPort(bind, fmt.Sprint(p)))
		if err == nil {
			return l, p, nil
		}
		last = err
	}
	return nil, 0, last
}

func cleanDest(d string) string {
	if d == "brain" {
		return d
	}
	return ""
}
