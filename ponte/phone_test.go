package main

import (
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestPhoneNotifAndCmds(t *testing.T) {
	var got []string
	h := newHub("0123456789abcdef0123", "PC", nil)
	h.phone = func(p json.RawMessage) { got = append(got, string(p)) }
	srv := httptest.NewServer(h.routes())
	defer srv.Close()
	do := func(method, path, body, tok string) (int, string) {
		req, _ := http.NewRequest(method, srv.URL+path, strings.NewReader(body))
		req.Header.Set("X-NT-Token", tok)
		res, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		defer res.Body.Close()
		b, _ := io.ReadAll(res.Body)
		return res.StatusCode, string(b)
	}
	// celular → extensão
	if c, _ := do("POST", "/api/notif", `{"kind":"notif","key":"k1","app":"WhatsApp","title":"Ana","text":"oi"}`, "errado-errado-errado"); c != 401 {
		t.Fatalf("sem código: %d", c)
	}
	if c, _ := do("POST", "/api/notif", `{"kind":"hack"}`, h.token); c != 400 {
		t.Fatalf("tipo desconhecido: %d", c)
	}
	if c, _ := do("POST", "/api/notif", `{"kind":"notif","key":"k1","app":"WhatsApp","title":"Ana","text":"oi"}`, h.token); c != 200 {
		t.Fatalf("notificação: %d", c)
	}
	if len(got) != 1 || !strings.Contains(got[0], `"title":"Ana"`) || !strings.Contains(got[0], `"at":`) {
		t.Fatalf("chegou à extensão com a hora: %v", got)
	}

	// extensão → celular: sem comando, a espera termina vazia
	start := time.Now()
	if _, body := do("GET", "/api/cmds?wait=1&device=a1", "", h.token); body != "{\"cmds\":[]}\n" {
		t.Fatalf("vazio: %q", body)
	}
	if time.Since(start) < 900*time.Millisecond {
		t.Fatal("deveria esperar")
	}
	// um comando chegando durante a espera acorda o celular na hora
	go func() {
		time.Sleep(200 * time.Millisecond)
		h.addCmd(json.RawMessage(`{"id":"c1","action":"reply","key":"k1","text":"já vou"}`))
	}()
	start = time.Now()
	_, body := do("GET", "/api/cmds?wait=10&device=a1", "", h.token)
	if !strings.Contains(body, `"id":"c1"`) || !strings.Contains(body, `"text":"já vou"`) || time.Since(start) > 3*time.Second {
		t.Fatalf("acordou com o comando: %q em %v", body, time.Since(start))
	}
	// entregue uma vez só
	if _, body := do("GET", "/api/cmds?device=a1", "", h.token); body != "{\"cmds\":[]}\n" {
		t.Fatalf("entregue uma vez: %q", body)
	}
	// inválidos, de outro celular e vencidos ficam de fora
	h.addCmd(json.RawMessage(`{"id":"x1","action":"format-c"}`))
	h.addCmd(json.RawMessage(`{"id":"x2","action":"reply","key":"k1","text":"  "}`))
	h.addCmd(json.RawMessage(`{"id":"c2","action":"dismiss","key":"k1","to":"outro"}`))
	h.addCmd(json.RawMessage(`{"id":"c3","action":"answer"}`))
	h.mu.Lock()
	for i := range h.cq.list {
		if h.cq.list[i].ID == "c3" {
			h.cq.list[i].At -= 60_000 // atender: vale só 40 s
		}
	}
	h.mu.Unlock()
	if _, body := do("GET", "/api/cmds?device=a1", "", h.token); body != "{\"cmds\":[]}\n" {
		t.Fatalf("nada para este celular: %q", body)
	}
	if _, body := do("GET", "/api/cmds?device=outro", "", h.token); !strings.Contains(body, `"id":"c2"`) {
		t.Fatalf("o do outro celular: %q", body)
	}
	if _, body := do("GET", "/api/ping", "", h.token); !strings.Contains(body, `"phone":true`) {
		t.Fatalf("ping: %q", body)
	}
}
