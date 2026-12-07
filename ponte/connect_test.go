package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestFinAskAndAnswer(t *testing.T) {
	h := newHub("0123456789abcdef0123", "PC", nil)
	var got json.RawMessage
	h.asker = newAsker(func(id string, p json.RawMessage) error {
		got = p
		var in struct {
			Items []FinItem `json:"items"`
		}
		_ = json.Unmarshal(p, &in)
		locked := strings.Contains(in.Items[0].Text, "cofre")
		go h.asker.answer(id, json.RawMessage(`{"done":["n1"],"locked":`+map[bool]string{true: "true", false: "false"}[locked]+`}`))
		return nil
	})
	srv := httptest.NewServer(h.routes())
	defer srv.Close()
	post := func(body string, tok string) (*http.Response, map[string]any) {
		req, _ := http.NewRequest("POST", srv.URL+"/api/fin", strings.NewReader(body))
		req.Header.Set("X-NT-Token", tok)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		var out map[string]any
		_ = json.NewDecoder(res.Body).Decode(&out)
		res.Body.Close()
		return res, out
	}
	res, _ := post(`{"items":[]}`, "errado-errado-errado")
	if res.StatusCode != 401 {
		t.Fatalf("sem código: %d", res.StatusCode)
	}
	res, out := post(`{"items":[{"id":"n1","pkg":"com.nu.production","app":"Nubank","title":"Compra aprovada","text":"Compra de R$ 10,00 em LOJA","at":1},{"id":"","text":"x","at":1}]}`, h.token)
	if res.StatusCode != 200 || out["done"].([]any)[0] != "n1" {
		t.Fatalf("lançou: %d %v", res.StatusCode, out)
	}
	if !strings.Contains(string(got), `"kind":"fin"`) || strings.Count(string(got), `"id":`) != 1 {
		t.Fatalf("o item sem id deveria sair: %s", got)
	}
	res, _ = post(`{"items":[{"id":"n2","text":"cofre","at":1}]}`, h.token)
	if res.StatusCode != http.StatusLocked {
		t.Fatalf("cofre bloqueado deveria dar 423: %d", res.StatusCode)
	}
	// 0.9.7.9: a senha do cofre (selada pelo app) só passa adiante; modo desconhecido vira "store"
	_, _ = post(`{"items":[{"id":"n3","text":"R$ 2,00","at":1}],"vault":{"mode":"qualquer","seal":"QUJD"}}`, h.token)
	if !strings.Contains(string(got), `"vault":{"mode":"store","seal":"QUJD"}`) {
		t.Fatalf("o selo deveria ir à extensão: %s", got)
	}
	_, _ = post(`{"items":[{"id":"n4","text":"R$ 2,00","at":1}],"vault":{"mode":"unlock","seal":"`+strings.Repeat("A", 700)+`"}}`, h.token)
	if strings.Contains(string(got), `"vault"`) {
		t.Fatalf("selo grande demais não passa: %s", got)
	}
}

func TestFinWithoutExtensionAndTimeout(t *testing.T) {
	h := newHub("0123456789abcdef0123", "PC", nil)
	srv := httptest.NewServer(h.routes())
	defer srv.Close()
	req, _ := http.NewRequest("POST", srv.URL+"/api/fin", strings.NewReader(`{"items":[{"id":"a","text":"R$ 1,00","at":1}]}`))
	req.Header.Set("X-NT-Token", h.token)
	res, _ := http.DefaultClient.Do(req)
	if res.StatusCode != 503 {
		t.Fatalf("extensão antiga: %d", res.StatusCode)
	}
	a := newAsker(func(string, json.RawMessage) error { return nil })
	if _, err := a.ask(json.RawMessage(`{}`), 50*time.Millisecond); err == nil {
		t.Fatal("deveria desistir")
	}
	// ping
	req, _ = http.NewRequest("GET", srv.URL+"/api/ping", nil)
	req.Header.Set("X-NT-Token", h.token)
	res, _ = http.DefaultClient.Do(req)
	var p map[string]any
	_ = json.NewDecoder(res.Body).Decode(&p)
	if p["name"] != "PC" || p["fin"] != false {
		t.Fatalf("ping: %v", p)
	}
}

func TestSendDestBrain(t *testing.T) {
	var got json.RawMessage
	h := newHub("0123456789abcdef0123", "PC", func(p json.RawMessage) { got = p })
	srv := httptest.NewServer(h.routes())
	defer srv.Close()
	for _, d := range []string{"brain", "qualquer"} {
		req, _ := http.NewRequest("POST", srv.URL+"/api/send", strings.NewReader(`{"text":"oi","dest":"`+d+`"}`))
		req.Header.Set("X-NT-Token", h.token)
		res, _ := http.DefaultClient.Do(req)
		res.Body.Close()
		if has := strings.Contains(string(got), `"dest":"brain"`); has != (d == "brain") {
			t.Fatalf("dest %s: %s", d, got)
		}
	}
}
