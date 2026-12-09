//go:build windows

package main

// Som do computador pelo WASAPI em modo "loopback" (o que vai para as caixas ou o fone), só com syscall,
// como o resto da Ponte (sem bibliotecas de fora). As interfaces COM são chamadas pela tabela de funções.

import (
	"fmt"
	"runtime"
	"syscall"
	"unsafe"
)

var (
	ole32               = syscall.NewLazyDLL("ole32.dll")
	pCoInitializeEx     = ole32.NewProc("CoInitializeEx")
	pCoUninitialize     = ole32.NewProc("CoUninitialize")
	pCoCreateInstance   = ole32.NewProc("CoCreateInstance")
	pCoTaskMemFree      = ole32.NewProc("CoTaskMemFree")
	clsidMMDeviceEnum   = guid{0xBCDE0395, 0xE52F, 0x467C, [8]byte{0x8E, 0x3D, 0xC4, 0x57, 0x92, 0x91, 0x69, 0x2E}}
	iidIMMDeviceEnum    = guid{0xA95664D2, 0x9614, 0x4F35, [8]byte{0xA7, 0x46, 0xDE, 0x8D, 0xB6, 0x36, 0x17, 0xE6}}
	iidIAudioClient     = guid{0x1CB9AD4C, 0xDBFA, 0x4C32, [8]byte{0xB1, 0x78, 0xC2, 0xF5, 0x68, 0xA7, 0x03, 0xB2}}
	iidIAudioCapture    = guid{0xC8ADBD64, 0xE71E, 0x48A0, [8]byte{0xA4, 0xDE, 0x18, 0x5C, 0x39, 0x5C, 0xD3, 0x17}}
	subtypeIEEEFloatTag = uint32(3)
)

type guid struct {
	d1 uint32
	d2 uint16
	d3 uint16
	d4 [8]byte
}

type waveFormatEx struct {
	tag        uint16
	channels   uint16
	rate       uint32
	avgBytes   uint32
	blockAlign uint16
	bits       uint16
	cbSize     uint16
	// WAVEFORMATEXTENSIBLE (quando tag = 0xFFFE)
	validBits uint16
	chanMask  uint32
	subFormat guid
}

const (
	clsctxAll          = 0x17
	eRender            = 0
	eConsole           = 0
	audclntShared      = 0
	audclntLoopback    = 0x00020000
	audclntSilent      = 0x2
	waveFormatFloat    = 3
	waveFormatExtended = 0xFFFE
)

// call: método número i da interface COM obj (o primeiro argumento é sempre o próprio objeto).
func call(obj unsafe.Pointer, i int, args ...uintptr) uintptr {
	vtbl := *(*unsafe.Pointer)(obj)
	fn := *(*uintptr)(unsafe.Add(vtbl, i*int(unsafe.Sizeof(uintptr(0)))))
	r, _, _ := syscall.SyscallN(fn, append([]uintptr{uintptr(obj)}, args...)...)
	return r
}
func release(obj unsafe.Pointer) {
	if obj != nil {
		call(obj, 2)
	}
}
func hr(r uintptr, what string) error {
	if int32(r) < 0 {
		return fmt.Errorf("%s (0x%08X)", what, uint32(r))
	}
	return nil
}

type wasapi struct {
	enum, dev, client, capture unsafe.Pointer
	channels                   int
	isFloat                    bool
	bits                       int
	sampleRate                 float64
}

func openAudio() (audioSource, error) {
	runtime.LockOSThread()                // COM: tudo na mesma linha de execução
	r, _, _ := pCoInitializeEx.Call(0, 0) // COINIT_MULTITHREADED
	if int32(r) < 0 && uint32(r) != 0x80010106 {
		runtime.UnlockOSThread()
		return nil, hr(r, "não deu para iniciar o COM")
	}
	a := &wasapi{}
	fail := func(err error) (audioSource, error) { a.close(); return nil, err }
	r, _, _ = pCoCreateInstance.Call(uintptr(unsafe.Pointer(&clsidMMDeviceEnum)), 0, clsctxAll, uintptr(unsafe.Pointer(&iidIMMDeviceEnum)), uintptr(unsafe.Pointer(&a.enum)))
	if err := hr(r, "não achei o gerenciador de áudio do Windows"); err != nil {
		return fail(err)
	}
	if err := hr(call(a.enum, 4, eRender, eConsole, uintptr(unsafe.Pointer(&a.dev))), "não há saída de som padrão"); err != nil { // GetDefaultAudioEndpoint
		return fail(err)
	}
	if err := hr(call(a.dev, 3, uintptr(unsafe.Pointer(&iidIAudioClient)), clsctxAll, 0, uintptr(unsafe.Pointer(&a.client))), "não deu para abrir a saída de som"); err != nil { // Activate
		return fail(err)
	}
	var pwfx *waveFormatEx
	if err := hr(call(a.client, 8, uintptr(unsafe.Pointer(&pwfx))), "formato do som desconhecido"); err != nil { // GetMixFormat
		return fail(err)
	}
	defer pCoTaskMemFree.Call(uintptr(unsafe.Pointer(pwfx)))
	a.channels = int(pwfx.channels)
	a.bits = int(pwfx.bits)
	a.sampleRate = float64(pwfx.rate)
	a.isFloat = pwfx.tag == waveFormatFloat || (pwfx.tag == waveFormatExtended && pwfx.subFormat.d1 == subtypeIEEEFloatTag)
	if a.channels < 1 || !(a.isFloat && a.bits == 32) && a.bits != 16 {
		return fail(fmt.Errorf("formato de som não suportado (%d bits, %d canais)", a.bits, a.channels))
	}
	const bufferHNS = 2_000_000                                                                                                                                                // 200 ms
	if err := hr(call(a.client, 3, audclntShared, audclntLoopback, bufferHNS, 0, uintptr(unsafe.Pointer(pwfx)), 0), "o Windows não deixou ouvir a saída de som"); err != nil { // Initialize
		return fail(err)
	}
	if err := hr(call(a.client, 14, uintptr(unsafe.Pointer(&iidIAudioCapture)), uintptr(unsafe.Pointer(&a.capture))), "não deu para ler o som"); err != nil { // GetService
		return fail(err)
	}
	if err := hr(call(a.client, 10), "não deu para começar a ouvir"); err != nil { // Start
		return fail(err)
	}
	return a, nil
}

func (a *wasapi) rate() float64 { return a.sampleRate }

func (a *wasapi) read() ([]float64, error) {
	var out []float64
	for i := 0; i < 64; i++ {
		var next uint32
		if err := hr(call(a.capture, 5, uintptr(unsafe.Pointer(&next))), "som interrompido"); err != nil { // GetNextPacketSize
			return out, err
		}
		if next == 0 {
			break
		}
		var data unsafe.Pointer
		var frames, flags uint32
		if err := hr(call(a.capture, 3, uintptr(unsafe.Pointer(&data)), uintptr(unsafe.Pointer(&frames)), uintptr(unsafe.Pointer(&flags)), 0, 0), "som interrompido"); err != nil { // GetBuffer
			return out, err
		}
		n := int(frames)
		if flags&audclntSilent != 0 || data == nil {
			out = append(out, make([]float64, n)...)
		} else if a.isFloat {
			s := unsafe.Slice((*float32)(data), n*a.channels)
			for f := 0; f < n; f++ {
				sum := 0.0
				for c := 0; c < a.channels; c++ {
					sum += float64(s[f*a.channels+c])
				}
				out = append(out, sum/float64(a.channels))
			}
		} else {
			s := unsafe.Slice((*int16)(data), n*a.channels)
			for f := 0; f < n; f++ {
				sum := 0.0
				for c := 0; c < a.channels; c++ {
					sum += float64(s[f*a.channels+c]) / 32768
				}
				out = append(out, sum/float64(a.channels))
			}
		}
		call(a.capture, 4, uintptr(frames)) // ReleaseBuffer
	}
	if len(out) > 1<<16 {
		return out[len(out)-1<<16:], nil
	}
	return out, nil
}

func (a *wasapi) close() {
	if a.client != nil {
		call(a.client, 11) // Stop
	}
	release(a.capture)
	release(a.client)
	release(a.dev)
	release(a.enum)
	a.capture, a.client, a.dev, a.enum = nil, nil, nil, nil
	pCoUninitialize.Call()
	runtime.UnlockOSThread()
}
