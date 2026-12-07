package main

// NeuroTab Connect (0.9.6, #93): o app Android manda gastos e recebimentos lidos das notificações dos bancos.
// A Ponte entrega à extensão e espera a confirmação: o celular só apaga da fila o que a extensão lançou.
// Com o cofre das Finanças bloqueado, a resposta é 423 e o celular tenta de novo depois.

import (
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"sync"
	"time"
)

const (
	finMaxItems = 100
	finWait     = 15 * time.Second
)

type FinItem struct {
	ID    string `json:"id"`
	Pkg   string `json:"pkg"`
	App   string `json:"app"`
	Title string `json:"title"`
	Text  string `json:"text"`
	At    int64  `json:"at"`
}

type finAck struct {
	Done    []string `json:"done"`
	Locked  bool     `json:"locked"`
	Off     bool     `json:"off"`
	Wrong   bool     `json:"wrong,omitempty"`   // 0.9.7.9: a senha do cofre vinda do app não abriu
	Left    int      `json:"left,omitempty"`    // tentativas que sobram antes de esperar
	Wait    int      `json:"wait,omitempty"`    // segundos até aceitar senha de novo
	Refused bool     `json:"refused,omitempty"` // a extensão não aceita senha do celular
}

// finVault: a senha do cofre (cifrada pelo app com a chave do QR; a Ponte só repassa, não abre).
type finVault struct {
	Mode string `json:"mode"` // "store" (só guardar) ou "unlock" (desbloquear por um tempo)
	Seal string `json:"seal"`
}

// asker: pergunta à extensão e espera a resposta com o mesmo id.
type asker struct {
	mu      sync.Mutex
	pending map[string]chan json.RawMessage
	send    func(id string, p json.RawMessage) error
}

func newAsker(send func(id string, p json.RawMessage) error) *asker {
	return &asker{pending: map[string]chan json.RawMessage{}, send: send}
}

func (a *asker) ask(p json.RawMessage, wait time.Duration) (json.RawMessage, error) {
	id := newID()
	c := make(chan json.RawMessage, 1)
	a.mu.Lock()
	a.pending[id] = c
	a.mu.Unlock()
	defer func() { a.mu.Lock(); delete(a.pending, id); a.mu.Unlock() }()
	if err := a.send(id, p); err != nil {
		return nil, err
	}
	select {
	case r := <-c:
		return r, nil
	case <-time.After(wait):
		return nil, errors.New("a extensão não respondeu")
	}
}

func (a *asker) answer(id string, p json.RawMessage) {
	a.mu.Lock()
	c := a.pending[id]
	a.mu.Unlock()
	if c != nil {
		select {
		case c <- p:
		default:
		}
	}
}

func cleanFin(in []FinItem) []FinItem {
	out := make([]FinItem, 0, len(in))
	for _, it := range in {
		it.ID = cleanPart(it.ID, 80)
		it.Pkg = cleanPart(it.Pkg, 120)
		it.App = cleanPart(it.App, 60)
		it.Title = cleanPart(it.Title, 200)
		it.Text = strings.TrimSpace(it.Text)
		if len(it.Text) > 1000 {
			it.Text = it.Text[:1000]
		}
		if it.ID == "" || it.Text == "" || it.At <= 0 {
			continue
		}
		out = append(out, it)
		if len(out) == finMaxItems {
			break
		}
	}
	return out
}

// /api/fin: POST {items: [...]} → {done: [ids]}; 423 com o cofre bloqueado; 503 sem a extensão; 409 desligado.
func (h *Hub) finHandler(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST", http.StatusMethodNotAllowed)
		return
	}
	if !h.ok(r) {
		h.deny(w, r)
		return
	}
	r.Body = http.MaxBytesReader(w, r.Body, 1<<20)
	var in struct {
		Items []FinItem      `json:"items"`
		From  map[string]any `json:"from"`
		Vault *finVault      `json:"vault"`
	}
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "pedido inválido", http.StatusBadRequest)
		return
	}
	items := cleanFin(in.Items)
	w.Header().Set("Content-Type", "application/json")
	if len(items) == 0 {
		_, _ = w.Write([]byte(`{"done":[]}`))
		return
	}
	if h.asker == nil {
		http.Error(w, "extensão", http.StatusServiceUnavailable)
		return
	}
	ask := map[string]any{"kind": "fin", "items": items, "from": in.From}
	if v := in.Vault; v != nil && v.Seal != "" && len(v.Seal) <= 600 {
		mode := "store"
		if v.Mode == "unlock" {
			mode = "unlock"
		}
		ask["vault"] = map[string]string{"mode": mode, "seal": v.Seal}
	}
	b, _ := json.Marshal(ask)
	raw, err := h.asker.ask(b, finWait)
	if err != nil {
		http.Error(w, err.Error(), http.StatusServiceUnavailable)
		return
	}
	var ack finAck
	if json.Unmarshal(raw, &ack) != nil {
		http.Error(w, "resposta inválida", http.StatusBadGateway)
		return
	}
	switch {
	case ack.Off:
		w.WriteHeader(http.StatusConflict)
	case ack.Locked:
		w.WriteHeader(http.StatusLocked)
	}
	if ack.Done == nil {
		ack.Done = []string{}
	}
	_ = json.NewEncoder(w).Encode(map[string]any{"done": ack.Done, "locked": ack.Locked, "off": ack.Off, "wrong": ack.Wrong, "left": ack.Left, "wait": ack.Wait, "refused": ack.Refused})
}

// /api/ping: o app confere se o código (e a sessão) valem e qual Ponte responde.
func (h *Hub) pingHandler(w http.ResponseWriter, r *http.Request) {
	if !h.ok(r) {
		h.deny(w, r)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(map[string]any{"name": h.name, "version": version, "fin": h.asker != nil, "alerts": true, "phone": true})
}
