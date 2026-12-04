package main

// Lembretes no celular (0.9.7.1): a extensão manda a lista dos próximos lembretes e compromissos
// (substitui a anterior, não acumula) e o app Android agenda cada um no próprio celular.
// Assim eles tocam na hora mesmo com o computador desligado.

import (
	"encoding/json"
	"net/http"
	"sort"
	"strings"
	"time"
)

const maxAlerts = 200

type Alert struct {
	ID    string `json:"id"`
	At    int64  `json:"at"`
	Title string `json:"title"`
	Text  string `json:"text,omitempty"`
	Kind  string `json:"kind,omitempty"` // "remind" ou "event"
}

type alertsSnap struct {
	At     int64   `json:"at"`
	Alerts []Alert `json:"alerts"`
}

func cleanAlerts(raw json.RawMessage, now time.Time) alertsSnap {
	var in alertsSnap
	_ = json.Unmarshal(raw, &in)
	out := alertsSnap{At: now.UnixMilli(), Alerts: []Alert{}}
	seen := map[string]bool{}
	min := now.Add(-time.Hour).UnixMilli()
	max := now.Add(8 * 24 * time.Hour).UnixMilli()
	for _, a := range in.Alerts {
		a.ID = cleanPart(a.ID, 120)
		a.Title = cleanPart(a.Title, 200)
		a.Text = strings.TrimSpace(a.Text)
		if len(a.Text) > 500 {
			a.Text = a.Text[:500]
		}
		if a.Kind != "event" {
			a.Kind = "remind"
		}
		if a.ID == "" || a.Title == "" || a.At < min || a.At > max || seen[a.ID] {
			continue
		}
		seen[a.ID] = true
		out.Alerts = append(out.Alerts, a)
	}
	sort.Slice(out.Alerts, func(i, j int) bool { return out.Alerts[i].At < out.Alerts[j].At })
	if len(out.Alerts) > maxAlerts {
		out.Alerts = out.Alerts[:maxAlerts]
	}
	return out
}

func (h *Hub) setAlerts(raw json.RawMessage) {
	s := cleanAlerts(raw, time.Now())
	h.mu.Lock()
	h.alerts = &s
	h.mu.Unlock()
}

// /api/alerts: GET → {at, alerts:[...]}; "known": false enquanto a extensão ainda não mandou a lista.
func (h *Hub) alertsHandler(w http.ResponseWriter, r *http.Request) {
	if !h.ok(r) {
		h.deny(w, r)
		return
	}
	h.mu.Lock()
	s := h.alerts
	h.mu.Unlock()
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if s == nil {
		_, _ = w.Write([]byte(`{"known":false,"alerts":[]}`))
		return
	}
	_ = json.NewEncoder(w).Encode(map[string]any{"known": true, "at": s.At, "alerts": s.Alerts})
}
