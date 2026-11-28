package main

// Senha opcional da página do celular (0.9.3.3).
//
// A rede local usa HTTP sem cadeado: quem está no mesmo Wi-Fi poderia ler uma senha que passasse por ela.
// Por isso a senha nunca viaja. A extensão guarda só uma chave derivada dela (PBKDF2-SHA256, sal próprio)
// e manda essa chave para a Ponte. O celular pede um desafio (número aleatório, vale 2 minutos e uma vez só),
// deriva a mesma chave da senha digitada e responde HMAC-SHA256(chave, desafio). Acertou: ganha uma sessão.
// Errou 5 vezes: aquele aparelho espera 5 minutos; 20 erros no total: todo mundo espera 15 minutos.

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"net"
	"net/http"
	"strings"
	"time"
)

const (
	passIter       = 20000
	nonceTTL       = 2 * time.Minute
	failsPerDevice = 5
	failsTotal     = 20
	lockDevice     = 5 * time.Minute
	lockAll        = 15 * time.Minute
	maxSessions    = 50
	maxNonces      = 200
)

type passAuth struct {
	key      []byte
	salt     string
	nonces   map[string]time.Time
	sessions map[string]time.Time
	fails    map[string]int
	locked   map[string]time.Time
	total    int
	allUntil time.Time
	now      func() time.Time
}

func newPassAuth(saltHex, keyHex string) *passAuth {
	k, err := hex.DecodeString(keyHex)
	if err != nil || len(k) < 16 || len(saltHex) < 16 {
		return nil
	}
	return &passAuth{key: k, salt: saltHex, nonces: map[string]time.Time{}, sessions: map[string]time.Time{}, fails: map[string]int{}, locked: map[string]time.Time{}, now: time.Now}
}

func randHex(n int) string {
	b := make([]byte, n)
	_, _ = rand.Read(b)
	return hex.EncodeToString(b)
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err != nil {
		return r.RemoteAddr
	}
	return host
}

// lockedFor: quanto tempo este aparelho ainda espera (0 = pode tentar).
func (a *passAuth) lockedFor(ip string) time.Duration {
	now := a.now()
	if now.Before(a.allUntil) {
		return a.allUntil.Sub(now)
	}
	if t, ok := a.locked[ip]; ok && now.Before(t) {
		return t.Sub(now)
	}
	return 0
}

func (a *passAuth) challenge() string {
	now := a.now()
	for n, t := range a.nonces {
		if now.After(t) {
			delete(a.nonces, n)
		}
	}
	if len(a.nonces) >= maxNonces {
		for n := range a.nonces {
			delete(a.nonces, n)
			break
		}
	}
	n := randHex(16)
	a.nonces[n] = now.Add(nonceTTL)
	return n
}

// verify confere a resposta; devolve a sessão nova ou "" (e conta o erro).
func (a *passAuth) verify(ip, nonce, proofHex string) string {
	exp, ok := a.nonces[nonce]
	delete(a.nonces, nonce) // vale uma vez só, certo ou errado
	proof, err := hex.DecodeString(proofHex)
	m := hmac.New(sha256.New, a.key)
	m.Write([]byte(nonce))
	if ok && err == nil && a.now().Before(exp) && subtle.ConstantTimeCompare(proof, m.Sum(nil)) == 1 {
		delete(a.fails, ip)
		if len(a.sessions) >= maxSessions {
			old, oldT := "", time.Time{}
			for s, t := range a.sessions {
				if old == "" || t.Before(oldT) {
					old, oldT = s, t
				}
			}
			delete(a.sessions, old)
		}
		s := randHex(24)
		a.sessions[s] = a.now()
		return s
	}
	a.fails[ip]++
	a.total++
	if a.fails[ip] >= failsPerDevice {
		a.locked[ip] = a.now().Add(lockDevice)
		a.fails[ip] = 0
	}
	if a.total >= failsTotal {
		a.allUntil = a.now().Add(lockAll)
		a.total = 0
	}
	return ""
}

func (a *passAuth) session(s string) bool {
	if s == "" {
		return false
	}
	for k := range a.sessions {
		if len(k) == len(s) && subtle.ConstantTimeCompare([]byte(k), []byte(s)) == 1 {
			return true
		}
	}
	return false
}

// tokenOK: só o código do QR (sem olhar a senha).
func (h *Hub) tokenOK(r *http.Request) bool {
	tok := r.Header.Get("X-NT-Token")
	if tok == "" {
		tok = r.URL.Query().Get("t")
	}
	return h.token != "" && len(tok) == len(h.token) && subtle.ConstantTimeCompare([]byte(tok), []byte(h.token)) == 1
}

// ok: código do QR e, com senha ligada, uma sessão válida.
func (h *Hub) ok(r *http.Request) bool {
	if !h.tokenOK(r) {
		return false
	}
	if h.auth == nil {
		return true
	}
	s := r.Header.Get("X-NT-Session")
	if s == "" {
		s = r.URL.Query().Get("s")
	}
	h.mu.Lock()
	defer h.mu.Unlock()
	return h.auth.session(s)
}

// deny: 401 sem código; 403 "senha" quando falta a sessão (a página pede a senha).
func (h *Hub) deny(w http.ResponseWriter, r *http.Request) {
	if h.tokenOK(r) && h.auth != nil {
		http.Error(w, "senha", http.StatusForbidden)
		return
	}
	http.Error(w, "token", http.StatusUnauthorized)
}

// /api/auth: GET = desafio; POST {nonce, proof} = sessão.
func (h *Hub) authHandler(w http.ResponseWriter, r *http.Request) {
	if !h.tokenOK(r) {
		http.Error(w, "token", http.StatusUnauthorized)
		return
	}
	w.Header().Set("Content-Type", "application/json")
	w.Header().Set("Cache-Control", "no-store")
	if h.auth == nil {
		_ = json.NewEncoder(w).Encode(map[string]any{"need": false})
		return
	}
	ip := clientIP(r)
	h.mu.Lock()
	defer h.mu.Unlock()
	if d := h.auth.lockedFor(ip); d > 0 {
		w.WriteHeader(http.StatusTooManyRequests)
		_ = json.NewEncoder(w).Encode(map[string]any{"error": "bloqueado", "wait": int(d.Seconds()) + 1})
		return
	}
	if r.Method == http.MethodGet {
		_ = json.NewEncoder(w).Encode(map[string]any{"need": true, "salt": h.auth.salt, "iter": passIter, "nonce": h.auth.challenge()})
		return
	}
	if r.Method != http.MethodPost {
		http.Error(w, "GET ou POST", http.StatusMethodNotAllowed)
		return
	}
	var in struct {
		Nonce string `json:"nonce"`
		Proof string `json:"proof"`
	}
	r.Body = http.MaxBytesReader(w, r.Body, 4<<10)
	if err := json.NewDecoder(r.Body).Decode(&in); err != nil {
		http.Error(w, "pedido inválido", http.StatusBadRequest)
		return
	}
	s := h.auth.verify(ip, strings.TrimSpace(in.Nonce), strings.TrimSpace(in.Proof))
	if s == "" {
		w.WriteHeader(http.StatusForbidden)
		left := failsPerDevice - h.auth.fails[ip]
		if h.auth.lockedFor(ip) > 0 {
			left = 0
		}
		_ = json.NewEncoder(w).Encode(map[string]any{"error": "senha", "left": left})
		return
	}
	_ = json.NewEncoder(w).Encode(map[string]any{"session": s})
}
