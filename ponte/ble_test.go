package main

import (
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"strings"
	"sync"
	"testing"
	"time"
)

// Vetor fixo: o teste do app (ConnectTest.kt) confere os mesmos bytes.
func TestBLEVector(t *testing.T) {
	key := bleKey("0123456789abcdef0123")
	blob, err := bleSeal(key, 'P', []byte(`{"m":"GET","p":"/api/ping"}`), make([]byte, 12))
	if err != nil {
		t.Fatal(err)
	}
	t.Logf("chave %s", hex.EncodeToString(key))
	t.Logf("selado %s", hex.EncodeToString(blob))
	if got := hex.EncodeToString(key)[:16]; got != bleKeyPrefix {
		t.Fatalf("chave mudou: %s", got)
	}
	if got := hex.EncodeToString(blob); got != bleSealedHex {
		t.Fatalf("selado mudou: %s", got)
	}
	if _, err := bleOpen(key, 'C', blob); err == nil {
		t.Fatal("o sentido faz parte da autenticação")
	}
	if p, err := bleOpen(key, 'P', blob); err != nil || string(p) != `{"m":"GET","p":"/api/ping"}` {
		t.Fatalf("abre: %v %q", err, p)
	}
	if _, err := bleOpen(bleKey("outro-codigo-outro-c"), 'P', blob); err == nil {
		t.Fatal("outro código não abre")
	}
}

func TestBLEChunksAndAssembler(t *testing.T) {
	msg := []byte(strings.Repeat("NeuroTab ", 100))
	cs := bleChunks(7, msg, 23)
	if len(cs) != (len(msg)+17)/18 || cs[len(cs)-1][4] != 1 || cs[0][4] != 0 {
		t.Fatalf("pedaços: %d", len(cs))
	}
	a := newBLEAssembler()
	now := time.Now()
	for i, c := range cs {
		id, out, ok := a.feed(c, now)
		if ok != (i == len(cs)-1) {
			t.Fatalf("completo cedo ou tarde: %d", i)
		}
		if ok && (id != 7 || string(out) != string(msg)) {
			t.Fatal("remontou errado")
		}
	}
	// vazio cabe num pedaço; fora de ordem descarta
	if e := bleChunks(1, nil, 100); len(e) != 1 || e[0][4] != 1 {
		t.Fatal("vazio")
	}
	cs = bleChunks(9, msg, 50)
	a.feed(cs[0], now)
	if _, _, ok := a.feed(cs[2], now); ok {
		t.Fatal("fora de ordem")
	}
	if _, _, ok := a.feed(cs[len(cs)-1], now); ok {
		t.Fatal("descartada")
	}
}

// Um "celular" de mentira manda pedidos cifrados em pedaços; a Ponte responde pelo próprio servidor.
func TestBLETunnel(t *testing.T) {
	var got []string
	h := newHub("0123456789abcdef0123", "PC", nil)
	h.phone = func(p json.RawMessage) { got = append(got, string(p)) }
	key := bleKey(h.token)
	var mu sync.Mutex
	back := newBLEAssembler()
	res := map[uint16][]byte{}
	done := make(chan uint16, 8)
	link := newBLELink(h, "aa:bb", 64, func(f []byte) error {
		mu.Lock()
		defer mu.Unlock()
		if id, m, ok := back.feed(f, time.Now()); ok {
			res[id] = append([]byte{}, m...)
			done <- id
		}
		return nil
	})
	ask := func(id uint16, rq bleReq) bleRes {
		plain, _ := json.Marshal(rq)
		blob, _ := bleSeal(key, 'P', plain, nil)
		for _, c := range bleChunks(id, blob, 64) {
			if err := link.onFrame(c); err != nil {
				t.Fatal(err)
			}
		}
		select {
		case <-done:
		case <-time.After(5 * time.Second):
			t.Fatal("sem resposta")
		}
		mu.Lock()
		out, err := bleOpen(key, 'C', res[id])
		mu.Unlock()
		if err != nil {
			t.Fatal(err)
		}
		var r bleRes
		_ = json.Unmarshal(out, &r)
		return r
	}
	tok := map[string]string{"X-NT-Token": h.token, "Content-Type": "application/json"}
	r := ask(1, bleReq{M: "GET", P: "/api/ping", H: tok})
	b, _ := base64.StdEncoding.DecodeString(r.B)
	if r.S != 200 || !strings.Contains(string(b), `"phone":true`) {
		t.Fatalf("ping pelo Bluetooth: %d %s", r.S, b)
	}
	body := base64.StdEncoding.EncodeToString([]byte(`{"kind":"notif","key":"k1","title":"Ana","text":"oi pelo bluetooth"}`))
	if r := ask(2, bleReq{M: "POST", P: "/api/notif", H: tok, B: body}); r.S != 200 || len(got) != 1 || !strings.Contains(got[0], "oi pelo bluetooth") {
		t.Fatalf("notificação pelo Bluetooth: %d %v", r.S, got)
	}
	if r := ask(3, bleReq{M: "GET", P: "/api/ping"}); r.S != 401 {
		t.Fatalf("sem o código dentro do túnel: %d", r.S)
	}
	if r := ask(4, bleReq{M: "GET", P: "/api/events", H: tok}); r.S != 400 {
		t.Fatalf("ao vivo não passa: %d", r.S)
	}
	if r := ask(5, bleReq{M: "DELETE", P: "/api/items", H: tok}); r.S != 400 {
		t.Fatalf("método estranho: %d", r.S)
	}
	// outro código: depois de 3 mensagens que não abrem, a Ponte larga a conexão
	other := bleKey("outro-codigo-outro-c")
	var err error
	for i := 0; i < 3 && err == nil; i++ {
		blob, _ := bleSeal(other, 'P', []byte(`{}`), nil)
		for _, c := range bleChunks(uint16(10+i), blob, 64) {
			if e := link.onFrame(c); e != nil {
				err = e
			}
		}
	}
	if err == nil {
		t.Fatal("deveria largar a conexão")
	}
}
