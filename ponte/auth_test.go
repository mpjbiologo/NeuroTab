package main

import (
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

const testKey = "00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff"

func proofFor(keyHex, nonce string) string {
	k, _ := hex.DecodeString(keyHex)
	m := hmac.New(sha256.New, k)
	m.Write([]byte(nonce))
	return hex.EncodeToString(m.Sum(nil))
}

func authHub(t *testing.T) (*Hub, *httptest.Server) {
	h := newHub("tok-0123456789abcdef", "PC", nil)
	h.auth = newPassAuth("a1b2c3d4e5f60718a1b2c3d4e5f60718", testKey)
	if h.auth == nil {
		t.Fatal("senha não ligou")
	}
	srv := httptest.NewServer(h.routes())
	t.Cleanup(srv.Close)
	return h, srv
}

func getJSON(t *testing.T, url string, hdr map[string]string) (int, map[string]any) {
	req, _ := http.NewRequest("GET", url, nil)
	for k, v := range hdr {
		req.Header.Set(k, v)
	}
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func postAuth(t *testing.T, base, nonce, proof string) (int, map[string]any) {
	req, _ := http.NewRequest("POST", base+"/api/auth", strings.NewReader(`{"nonce":"`+nonce+`","proof":"`+proof+`"}`))
	req.Header.Set("X-NT-Token", "tok-0123456789abcdef")
	res, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	defer res.Body.Close()
	var out map[string]any
	_ = json.NewDecoder(res.Body).Decode(&out)
	return res.StatusCode, out
}

func TestPasswordChallenge(t *testing.T) {
	_, srv := authHub(t)
	tok := map[string]string{"X-NT-Token": "tok-0123456789abcdef"}
	// só o código do QR: pede a senha (403), sem o código: 401
	if c, _ := getJSON(t, srv.URL+"/api/items", tok); c != http.StatusForbidden {
		t.Fatalf("sem sessão devia pedir senha, veio %d", c)
	}
	if c, _ := getJSON(t, srv.URL+"/api/items", nil); c != http.StatusUnauthorized {
		t.Fatalf("sem código devia ser 401, veio %d", c)
	}
	if c, _ := getJSON(t, srv.URL+"/api/auth", nil); c != http.StatusUnauthorized {
		t.Fatal("desafio sem código do QR")
	}
	_, ch := getJSON(t, srv.URL+"/api/auth", tok)
	if ch["need"] != true || ch["salt"] == "" || ch["iter"] != float64(passIter) {
		t.Fatalf("desafio: %v", ch)
	}
	nonce := ch["nonce"].(string)
	c, out := postAuth(t, srv.URL, nonce, proofFor(testKey, nonce))
	if c != 200 || out["session"] == nil {
		t.Fatalf("senha certa: %d %v", c, out)
	}
	sess := out["session"].(string)
	// o mesmo desafio não vale duas vezes
	if c, _ := postAuth(t, srv.URL, nonce, proofFor(testKey, nonce)); c != http.StatusForbidden {
		t.Fatal("desafio reutilizado")
	}
	if c, _ := getJSON(t, srv.URL+"/api/items", map[string]string{"X-NT-Token": "tok-0123456789abcdef", "X-NT-Session": sess}); c != 200 {
		t.Fatalf("com sessão: %d", c)
	}
	if c, _ := getJSON(t, srv.URL+"/api/items?t=tok-0123456789abcdef&s="+sess, nil); c != 200 {
		t.Fatalf("sessão no endereço (imagens e vídeos): %d", c)
	}
	if c, _ := getJSON(t, srv.URL+"/api/items", map[string]string{"X-NT-Token": "tok-0123456789abcdef", "X-NT-Session": strings.Repeat("0", len(sess))}); c != http.StatusForbidden {
		t.Fatal("sessão inventada")
	}
}

func TestPasswordLockout(t *testing.T) {
	h, srv := authHub(t)
	tok := map[string]string{"X-NT-Token": "tok-0123456789abcdef"}
	now := time.Now()
	h.auth.now = func() time.Time { return now }
	for i := 0; i < failsPerDevice; i++ {
		_, ch := getJSON(t, srv.URL+"/api/auth", tok)
		c, out := postAuth(t, srv.URL, ch["nonce"].(string), proofFor("ff"+testKey[2:], ch["nonce"].(string)))
		if c != http.StatusForbidden {
			t.Fatalf("senha errada %d: %d", i, c)
		}
		if i == 0 && out["left"] != float64(failsPerDevice-1) {
			t.Fatalf("tentativas restantes: %v", out)
		}
	}
	c, out := getJSON(t, srv.URL+"/api/auth", tok)
	if c != http.StatusTooManyRequests || out["wait"].(float64) < 290 {
		t.Fatalf("devia bloquear 5 min: %d %v", c, out)
	}
	now = now.Add(lockDevice + time.Second)
	_, ch := getJSON(t, srv.URL+"/api/auth", tok)
	if c, _ := postAuth(t, srv.URL, ch["nonce"].(string), proofFor(testKey, ch["nonce"].(string))); c != 200 {
		t.Fatalf("depois de esperar, a senha certa entra: %d", c)
	}
}

func TestPasswordLockAll(t *testing.T) {
	a := newPassAuth("a1b2c3d4e5f60718a1b2c3d4e5f60718", testKey)
	for i := 0; i < failsTotal; i++ {
		n := a.challenge()
		a.verify("10.0.0."+string(rune('a'+i)), n, "00")
	}
	if a.lockedFor("10.9.9.9") <= 0 {
		t.Fatal("20 erros de aparelhos diferentes bloqueiam todo mundo")
	}
	if newPassAuth("curto", testKey) != nil || newPassAuth("a1b2c3d4e5f60718a1b2c3d4e5f60718", "xyz") != nil {
		t.Fatal("formato inválido não liga")
	}
	if !ownIP("127.0.0.1") || ownIP("203.0.113.9") {
		t.Fatal("ownIP")
	}
}

func TestNoPasswordStillWorks(t *testing.T) {
	h := newHub("tok-0123456789abcdef", "PC", nil)
	srv := httptest.NewServer(h.routes())
	defer srv.Close()
	if c, _ := getJSON(t, srv.URL+"/api/items", map[string]string{"X-NT-Token": "tok-0123456789abcdef"}); c != 200 {
		t.Fatalf("sem senha: %d", c)
	}
	if _, out := getJSON(t, srv.URL+"/api/auth", map[string]string{"X-NT-Token": "tok-0123456789abcdef"}); out["need"] != false {
		t.Fatal("sem senha: need=false")
	}
}
