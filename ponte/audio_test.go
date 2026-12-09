package main

import (
	"bufio"
	"bytes"
	"encoding/binary"
	"encoding/json"
	"io"
	"math"
	"runtime"
	"strings"
	"testing"
)

func tone(freq, rate float64, n int) []float64 {
	s := make([]float64, n)
	for i := range s {
		s[i] = 0.5 * math.Sin(2*math.Pi*freq*float64(i)/rate)
	}
	return s
}

func TestFFTSinglePeak(t *testing.T) {
	n := 64
	a := make([]complex128, n)
	for i := range a {
		a[i] = complex(math.Cos(2*math.Pi*5*float64(i)/float64(n)), 0)
	}
	fft(a)
	best := 0
	for i := 1; i < n/2; i++ {
		if math.Abs(real(a[i]))+math.Abs(imag(a[i])) > math.Abs(real(a[best]))+math.Abs(imag(a[best])) {
			best = i
		}
	}
	if best != 5 {
		t.Fatalf("pico na posição %d, queria 5", best)
	}
}

func TestBandsFollowTheSound(t *testing.T) {
	const rate = 48000
	low := bands(spectrumBytes(tone(80, rate, audioFFT)), rate)
	hs := make([]float64, audioFFT)
	for f := 2200.0; f < 8000; f += 300 { // chiado agudo (várias notas)
		for i, v := range tone(f, rate, audioFFT) {
			hs[i] += v / 10
		}
	}
	high := bands(spectrumBytes(hs), rate)
	silent := bands(spectrumBytes(make([]float64, audioFFT)), rate)
	if !(low[1] > low[3] && low[1] > 0.3) {
		t.Fatalf("grave não apareceu nos graves: %v", low)
	}
	if !(high[3] > high[1] && high[3] > 0.2) {
		t.Fatalf("agudo não apareceu nos agudos: %v", high)
	}
	if silent != [4]float64{} {
		t.Fatalf("silêncio devia dar zero: %v", silent)
	}
	for _, v := range append(low[:], high[:]...) {
		if v < 0 || v > 1 {
			t.Fatalf("fora de 0–1: %v", v)
		}
	}
}

func TestAudioOutsideWindowsExplains(t *testing.T) {
	if runtime.GOOS == "windows" {
		t.Skip("no Windows abre o som de verdade")
	}
	var in bytes.Buffer
	_ = binary.Write(&in, binary.LittleEndian, uint32(len(`{"type":"audio"}`)))
	in.WriteString(`{"type":"audio"}`)
	var out bytes.Buffer
	if err := runNative(&in, &out); err != nil && err != io.EOF {
		t.Fatal(err)
	}
	r := bufio.NewReader(&out)
	m, err := readMsg(r)
	if err != nil {
		t.Fatal(err)
	}
	if m.Type != "error" || !strings.Contains(m.Message, "Windows") {
		b, _ := json.Marshal(m)
		t.Fatalf("resposta: %s", b)
	}
}
