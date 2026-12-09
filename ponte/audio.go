package main

// Fundo animado da NeuroTab reagindo ao som do computador (0.9.8.0).
//
// A Ponte ouve o que o computador está tocando (no Windows, pelo "loopback" do WASAPI — o mesmo som que vai
// para as caixas ou o fone) e manda para a extensão SÓ quatro números, cerca de 30 vezes por segundo:
// volume, graves, médios e agudos (0 a 1). Nada é gravado, guardado ou enviado para fora do computador.
// A conexão termina quando a extensão fecha a porta.

import (
	"bufio"
	"encoding/json"
	"math"
	"math/cmplx"
	"time"
)

const audioFFT = 1024

// AudioFrame: o que vai para a extensão.
type AudioFrame struct {
	B [4]float64 `json:"b"` // volume, graves, médios, agudos
}

// fft: transformada rápida de Fourier (radix-2, no lugar). len(a) precisa ser potência de 2.
func fft(a []complex128) {
	n := len(a)
	for i, j := 1, 0; i < n; i++ {
		bit := n >> 1
		for ; j&bit != 0; bit >>= 1 {
			j ^= bit
		}
		j ^= bit
		if i < j {
			a[i], a[j] = a[j], a[i]
		}
	}
	for size := 2; size <= n; size <<= 1 {
		w := cmplx.Exp(complex(0, -2*math.Pi/float64(size)))
		for start := 0; start < n; start += size {
			wk := complex(1, 0)
			for k := 0; k < size/2; k++ {
				u := a[start+k]
				v := a[start+k+size/2] * wk
				a[start+k] = u + v
				a[start+k+size/2] = u - v
				wk *= w
			}
		}
	}
}

// spectrumBytes faz o mesmo que o AnalyserNode do navegador (getByteFrequencyData): janela de Hann, módulo
// em decibéis e a faixa de −100 a −30 dB vira 0 a 255. Assim as faixas saem iguais às do microfone e da aba.
func spectrumBytes(samples []float64) []float64 {
	n := len(samples)
	buf := make([]complex128, n)
	for i, s := range samples {
		w := 0.5 * (1 - math.Cos(2*math.Pi*float64(i)/float64(n)))
		buf[i] = complex(s*w, 0)
	}
	fft(buf)
	out := make([]float64, n/2)
	for i := range out {
		mag := cmplx.Abs(buf[i]) / float64(n)
		db := -200.0
		if mag > 0 {
			db = 20 * math.Log10(mag)
		}
		v := (db + 100) / 70 * 255
		out[i] = math.Max(0, math.Min(255, v))
	}
	return out
}

// bands: volume e faixas a partir do espectro, como bandsFrom em src/lib/anim/audio.js.
func bands(spec []float64, sampleRate float64) [4]float64 {
	hz := sampleRate / float64(len(spec)*2)
	avg := func(a, b float64) float64 {
		i0 := int(math.Max(1, math.Floor(a/hz)))
		i1 := int(math.Min(float64(len(spec)-1), math.Ceil(b/hz)))
		s, n := 0.0, 0
		for i := i0; i <= i1; i++ {
			s += spec[i]
			n++
		}
		if n == 0 {
			return 0
		}
		return s / float64(n) / 255
	}
	bass, mid, treble := avg(20, 250), avg(250, 2000), avg(2000, 8000)
	r := func(v float64) float64 { return math.Round(v*1000) / 1000 }
	return [4]float64{r(bass*0.45 + mid*0.35 + treble*0.2), r(bass), r(mid), r(treble)}
}

// audioSource: o que cada sistema sabe fazer (Windows: WASAPI; os outros: ainda não).
type audioSource interface {
	// read devolve as amostras novas (mono, −1 a 1) desde a última chamada.
	read() ([]float64, error)
	rate() float64
	close()
}

// runAudio: conexão "audio" da extensão. Mede até a extensão fechar a porta.
func runAudio(r *bufio.Reader, w *writer) error {
	src, err := openAudio()
	if err != nil {
		return w.send(Msg{Type: "error", Message: err.Error(), Version: version})
	}
	defer src.close()
	done := make(chan struct{})
	go func() { // a extensão fechou a conexão → para
		for {
			if _, err := readMsg(r); err != nil {
				close(done)
				return
			}
		}
	}()
	ring := make([]float64, audioFFT)
	tick := time.NewTicker(33 * time.Millisecond)
	defer tick.Stop()
	quiet := 0
	for {
		select {
		case <-done:
			return nil
		case <-tick.C:
		}
		s, err := src.read()
		if err != nil {
			return w.send(Msg{Type: "error", Message: "parou de ouvir o som do computador: " + err.Error(), Version: version})
		}
		if len(s) >= audioFFT {
			copy(ring, s[len(s)-audioFFT:])
		} else if len(s) > 0 {
			copy(ring, ring[len(s):])
			copy(ring[audioFFT-len(s):], s)
		}
		if len(s) == 0 { // nada tocando: o WASAPI não manda pacotes; o som "some" aos poucos
			quiet++
			if quiet > 3 {
				for i := range ring {
					ring[i] = 0
				}
			}
		} else {
			quiet = 0
		}
		b, _ := json.Marshal(AudioFrame{B: bands(spectrumBytes(ring), src.rate())})
		if err := w.send(Msg{Type: "audio", Payload: b}); err != nil {
			return err
		}
	}
}
