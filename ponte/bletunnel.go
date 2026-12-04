package main

// Bluetooth LE entre o app NeuroTab Connect e a Ponte (em andamento, #93).
// O celular é o periférico (anuncia o serviço NeuroTab); a Ponte é a central e se conecta a ele.
// Por esse "cabo" passam as mesmas chamadas da rede local (/api/send, /api/notif, /api/cmds…), como um túnel:
// o celular manda um pedido, a Ponte o atende com o próprio servidor dela e devolve a resposta.
// Tudo é cifrado com AES-256-GCM, com a chave tirada do código do QR (quem não tem o código não lê nem escreve).
//
// Formato de cada pedaço (characteristic de até ~180 bytes): [id 2][seq 2][flags 1][dados…]; flags&1 = último.
// Mensagem = nonce(12) + texto cifrado; o AAD diz o sentido ('P' do celular, 'C' do computador).
// Esta parte não depende do Bluetooth em si: os testes rodam em qualquer lugar (ble_test.go).

import (
	"bytes"
	"crypto/aes"
	"crypto/cipher"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"time"
)

const (
	BLEService   = "6e740001-4e54-4f4e-8b0a-6e6575726f74" // serviço NeuroTab
	BLEToPC      = "6e740002-4e54-4f4e-8b0a-6e6575726f74" // celular → computador (notify)
	BLEToPhone   = "6e740003-4e54-4f4e-8b0a-6e6575726f74" // computador → celular (write)
	bleHeader    = 5
	bleMaxMsg    = 4 << 20 // 4 MB: arquivos grandes vão pelo Wi-Fi
	blePartialTO = time.Minute
)

// bleKey: chave AES-256 tirada do código do QR.
func bleKey(token string) []byte {
	m := hmac.New(sha256.New, []byte(token))
	m.Write([]byte("neurotab-ble-v1"))
	return m.Sum(nil)
}

func bleSeal(key []byte, dir byte, plain []byte, nonce []byte) ([]byte, error) {
	blk, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	g, err := cipher.NewGCM(blk)
	if err != nil {
		return nil, err
	}
	if nonce == nil {
		nonce = make([]byte, g.NonceSize())
		if _, err := io.ReadFull(rand.Reader, nonce); err != nil {
			return nil, err
		}
	}
	return append(append([]byte{}, nonce...), g.Seal(nil, nonce, plain, []byte{dir})...), nil
}

func bleOpen(key []byte, dir byte, blob []byte) ([]byte, error) {
	blk, err := aes.NewCipher(key)
	if err != nil {
		return nil, err
	}
	g, err := cipher.NewGCM(blk)
	if err != nil {
		return nil, err
	}
	if len(blob) < g.NonceSize()+g.Overhead() {
		return nil, errors.New("curto demais")
	}
	return g.Open(nil, blob[:g.NonceSize()], blob[g.NonceSize():], []byte{dir})
}

// bleChunks: mensagem → pedaços do tamanho que o Bluetooth aceita.
func bleChunks(id uint16, msg []byte, size int) [][]byte {
	room := size - bleHeader
	if room < 1 {
		room = 1
	}
	var out [][]byte
	for seq := 0; ; seq++ {
		n := len(msg)
		if n > room {
			n = room
		}
		f := make([]byte, bleHeader+n)
		binary.BigEndian.PutUint16(f[0:], id)
		binary.BigEndian.PutUint16(f[2:], uint16(seq))
		if n == len(msg) {
			f[4] = 1
		}
		copy(f[bleHeader:], msg[:n])
		out = append(out, f)
		msg = msg[n:]
		if len(msg) == 0 && f[4] == 1 {
			return out
		}
	}
}

type blePartial struct {
	next uint16
	buf  bytes.Buffer
	at   time.Time
}

// bleAssembler junta os pedaços de cada mensagem (vários pedidos podem estar a caminho ao mesmo tempo).
type bleAssembler struct {
	mu    sync.Mutex
	parts map[uint16]*blePartial
}

func newBLEAssembler() *bleAssembler { return &bleAssembler{parts: map[uint16]*blePartial{}} }

// feed: devolve (id, mensagem, true) quando a mensagem fica completa. Pedaço fora de ordem descarta a mensagem.
func (a *bleAssembler) feed(f []byte, now time.Time) (uint16, []byte, bool) {
	if len(f) < bleHeader {
		return 0, nil, false
	}
	id := binary.BigEndian.Uint16(f[0:])
	seq := binary.BigEndian.Uint16(f[2:])
	last := f[4]&1 == 1
	a.mu.Lock()
	defer a.mu.Unlock()
	for k, p := range a.parts {
		if now.Sub(p.at) > blePartialTO {
			delete(a.parts, k)
		}
	}
	p := a.parts[id]
	if seq == 0 {
		p = &blePartial{}
		a.parts[id] = p
	}
	if p == nil || seq != p.next || p.buf.Len()+len(f)-bleHeader > bleMaxMsg {
		delete(a.parts, id)
		return 0, nil, false
	}
	p.buf.Write(f[bleHeader:])
	p.next++
	p.at = now
	if !last {
		return 0, nil, false
	}
	delete(a.parts, id)
	return id, p.buf.Bytes(), true
}

// Pedido e resposta que viajam pelo túnel.
type bleReq struct {
	M string            `json:"m"`
	P string            `json:"p"`
	H map[string]string `json:"h,omitempty"`
	B string            `json:"b,omitempty"` // base64
}

type bleRes struct {
	S int               `json:"s"`
	H map[string]string `json:"h,omitempty"`
	B string            `json:"b,omitempty"`
}

// serveBLE: atende um pedido do celular com o próprio servidor da Ponte. O ao vivo (/api/events) não passa
// pelo Bluetooth: o app usa /api/cmds, que espera e responde.
func (h *Hub) serveBLE(plain []byte, from string) []byte {
	var rq bleReq
	res := bleRes{S: 400}
	if json.Unmarshal(plain, &rq) == nil && strings.HasPrefix(rq.P, "/api/") && !strings.HasPrefix(rq.P, "/api/events") &&
		(rq.M == http.MethodGet || rq.M == http.MethodPost) {
		body, _ := base64.StdEncoding.DecodeString(rq.B)
		req := httptest.NewRequest(rq.M, rq.P, bytes.NewReader(body))
		req.RemoteAddr = "ble:" + from
		for k, v := range rq.H {
			req.Header.Set(k, v)
		}
		w := httptest.NewRecorder()
		h.routes().ServeHTTP(w, req)
		res = bleRes{S: w.Code, H: map[string]string{"Content-Type": w.Header().Get("Content-Type")}, B: base64.StdEncoding.EncodeToString(w.Body.Bytes())}
	}
	b, _ := json.Marshal(res)
	return b
}

// bleLink: uma conexão com um celular. send manda pedaços ao celular (escrita na characteristic).
type bleLink struct {
	hub  *Hub
	key  []byte
	asm  *bleAssembler
	send func(frame []byte) error
	mtu  int
	from string
	mu   sync.Mutex // um envio por vez
	bad  int        // mensagens que não abriram: outro código, desconecta
}

func newBLELink(h *Hub, from string, mtu int, send func([]byte) error) *bleLink {
	if mtu < 23 {
		mtu = 23
	}
	return &bleLink{hub: h, key: bleKey(h.token), asm: newBLEAssembler(), send: send, mtu: mtu - 3, from: from}
}

// onFrame: pedaço que chegou do celular. Cada pedido completo é atendido numa goroutine (o /api/cmds espera).
// Devolve erro quando parece outro celular (código diferente), para a Ponte largar a conexão.
func (l *bleLink) onFrame(f []byte) error {
	id, msg, ok := l.asm.feed(f, time.Now())
	if !ok {
		return nil
	}
	plain, err := bleOpen(l.key, 'P', msg)
	if err != nil {
		l.bad++
		if l.bad >= 3 {
			return errors.New("código diferente")
		}
		return nil
	}
	l.bad = 0
	go func() {
		out := l.hub.serveBLE(plain, l.from)
		blob, err := bleSeal(l.key, 'C', out, nil)
		if err != nil {
			return
		}
		l.mu.Lock()
		defer l.mu.Unlock()
		for _, c := range bleChunks(id, blob, l.mtu) {
			if l.send(c) != nil {
				return
			}
		}
	}()
	return nil
}
