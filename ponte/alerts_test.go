package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

func TestAlertsSnapshot(t *testing.T) {
	h := newHub("0123456789abcdef0123", "PC", nil)
	srv := httptest.NewServer(h.routes())
	defer srv.Close()
	get := func(tok string) (int, map[string]any) {
		req, _ := http.NewRequest("GET", srv.URL+"/api/alerts", nil)
		req.Header.Set("X-NT-Token", tok)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		var out map[string]any
		_ = json.NewDecoder(res.Body).Decode(&out)
		return res.StatusCode, out
	}
	if c, _ := get("errado-errado-errado"); c != 401 {
		t.Fatalf("sem código: %d", c)
	}
	if _, out := get(h.token); out["known"] != false {
		t.Fatalf("antes da extensão mandar: %v", out)
	}
	now := time.Now().UnixMilli()
	h.setAlerts(json.RawMessage(`{"alerts":[
		{"id":"b","at":` + i64(now+7200000) + `,"title":"Dentista","kind":"event"},
		{"id":"a","at":` + i64(now+600000) + `,"title":"Pagar a luz","text":"boleto"},
		{"id":"a","at":` + i64(now+900000) + `,"title":"repetido"},
		{"id":"old","at":` + i64(now-3*3600000) + `,"title":"passou"},
		{"id":"far","at":` + i64(now+30*86400000) + `,"title":"longe"},
		{"id":"","at":` + i64(now+60000) + `,"title":"sem id"}]}`))
	_, out := get(h.token)
	list := out["alerts"].([]any)
	if len(list) != 2 || list[0].(map[string]any)["id"] != "a" || list[1].(map[string]any)["kind"] != "event" {
		t.Fatalf("lista limpa e em ordem: %v", list)
	}
	if list[0].(map[string]any)["kind"] != "remind" {
		t.Fatalf("tipo padrão: %v", list[0])
	}
	h.setAlerts(json.RawMessage(`{"alerts":[]}`))
	if _, out := get(h.token); len(out["alerts"].([]any)) != 0 || out["known"] != true {
		t.Fatalf("a lista nova substitui a antiga: %v", out)
	}
}


func i64(n int64) string { b, _ := json.Marshal(n); return string(b) }
