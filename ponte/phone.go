package main

// Notificações e ligações do celular na NeuroTab (0.9.7.2, #93).
// - celular → extensão: POST /api/notif {kind: notif|removed|call|result|state, ...} vira a mensagem nativa "phone".
// - extensão → celular: a mensagem nativa "cmd" {id, action, key, text, to} entra numa fila curta; o app espera por
//   ela em GET /api/cmds?wait=25 (o serviço de notificações do Android fica de pé, então chega em segundos).
// Os comandos vencem depressa (atender uma ligação que já parou de tocar não faz sentido).

import (
	"encoding/json"
	"net/http"
	"strconv"
	"strings"
	"time"
)

var phoneKinds = map[string]bool{"notif": true, "removed": true, "call": true, "result": true, "state": true}
var cmdActions = map[string]time.Duration{"reply": 2 * time.Minute, "dismiss": 2 * time.Minute, "answer": 40 * time.Second, "decline": 40 * time.Second, "hangup": time.Minute, "sync": time.Minute}

type phoneCmd struct {
	ID     string `json:"id"`
	Action string `json:"action"`
	Key    string `json:"key,omitempty"`
	Text   string `json:"text,omitempty"`
	To     string `json:"to,omitempty"`
	At     int64  `json:"at"`
}

type cmdQueue struct {
	list []phoneCmd
	wake chan struct{}
}

func (h *Hub) cmdq() *cmdQueue {
	if h.cq == nil {
		h.cq = &cmdQueue{wake: make(chan struct{})}
	}
	return h.cq
}

// addCmd: vem da extensão. Inválido é descartado em silêncio.
func (h *Hub) addCmd(raw json.RawMessage) {
	var c phoneCmd
	if json.Unmarshal(raw, &c) != nil {
		return
	}
	c.ID = cleanPart(c.ID, 80)
	c.Key = strings.TrimSpace(c.Key)
	if len(c.Key) > 400 {
		return
	}
	if len(c.Text) > 4000 {
		c.Text = c.Text[:4000]
	}
	c.To = cleanPart(c.To, 80)
	if _, ok := cmdActions[c.Action]; !ok || c.ID == "" || (c.Action == "reply" && strings.TrimSpace(c.Text) == "") {
		return
	}
	c.At = time.Now().UnixMilli()
	h.mu.Lock()
	q := h.cmdq()
	q.list = append(q.list, c)
	if len(q.list) > 50 {
		q.list = q.list[len(q.list)-50:]
	}
	close(q.wake) // acorda quem está esperando
	q.wake = make(chan struct{})
	h.mu.Unlock()
}

// takeCmds: tira da fila o que é para este celular e ainda vale.
func (h *Hub) takeCmds(device string, now time.Time) ([]phoneCmd, chan struct{}) {
	h.mu.Lock()
	defer h.mu.Unlock()
	q := h.cmdq()
	out := []phoneCmd{}
	rest := q.list[:0]
	for _, c := range q.list {
		if now.Sub(time.UnixMilli(c.At)) > cmdActions[c.Action] {
			continue // venceu
		}
		if c.To == "" || c.To == device {
			out = append(out, c)
		} else {
			rest = append(rest, c)
		}
	}
	q.list = rest
	return out, q.wake
}

func (h *Hub) cmdsHandler(w http.ResponseWriter, r *http.Request) {
	if !h.ok(r) {
		h.deny(w, r)
		return
	}
	device := cleanPart(r.URL.Query().Get("device"), 80)
	wait, _ := strconv.Atoi(r.URL.Query().Get("wait"))
	if wait < 0 {
		wait = 0
	}
	if wait > 30 {
		wait = 30
	}
	deadline := time.NewTimer(time.Duration(wait) * time.Second)
	defer deadline.Stop()
	var out []phoneCmd
	for {
		var wake chan struct{}
		out, wake = h.takeCmds(device, time.Now())
		if len(out) > 0 || wait == 0 {
			break
		}
		select {
		case <-wake:
			continue
		case <-deadline.C:
		case <-r.Context().Done():
			return
		}
		out, _ = h.takeCmds(device, time.Now())
		break
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	_ = json.NewEncoder(w).Encode(map[string]any{"cmds": out})
}

// /api/notif: o que o celular conta (notificação nova ou tirada, ligação, resultado de um comando).
func (h *Hub) notifHandler(w http.ResponseWriter, r *http.Request) {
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
	r.Body = http.MaxBytesReader(w, r.Body, 512<<10)
	var in map[string]any
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "json", http.StatusBadRequest)
		return
	}
	kind, _ := in["kind"].(string)
	if !phoneKinds[kind] {
		http.Error(w, "kind", http.StatusBadRequest)
		return
	}
	if _, ok := in["at"].(float64); !ok {
		in["at"] = time.Now().UnixMilli()
	}
	if h.phone == nil {
		http.Error(w, "sem extensão", http.StatusServiceUnavailable)
		return
	}
	b, _ := json.Marshal(in)
	h.phone(b)
	w.Header().Set("Content-Type", "application/json")
	_, _ = w.Write([]byte(`{"ok":true}`))
}
