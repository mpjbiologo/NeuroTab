//go:build (windows || linux) && !noble

package main

// Bluetooth LE de verdade (Windows pelo WinRT, Linux pelo BlueZ; sem cgo). A Ponte procura o celular que anuncia o
// serviço NeuroTab, conecta, liga as notificações e passa a atender os pedidos pelo túnel (bletunnel.go).
// Se o celular sumir (sem nada por 90 s; o app manda um sinal a cada 30 s), procura de novo.
// No macOS a biblioteca precisa de cgo: fica para depois (ble_none.go).
//
// 0.9.7.8: cada passo é contado à extensão (scan → connect → discover → notify → on) com o último erro em
// português, e nenhum passo espera para sempre (a biblioteca não tem prazo no Windows).

import (
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
	"time"

	"tinygo.org/x/bluetooth"
)

const bleSupported = true

const bleStepTimeout = 20 * time.Second

var errBLETimeout = errors.New("sem resposta em 20 s")

// within roda f com prazo. Se passar do prazo, devolve errBLETimeout e deixa f terminar sozinha.
func within(d time.Duration, f func() error) error {
	done := make(chan error, 1)
	go func() {
		defer func() {
			if r := recover(); r != nil {
				done <- fmt.Errorf("falha interna: %v", r)
			}
		}()
		done <- f()
	}()
	select {
	case err := <-done:
		return err
	case <-time.After(d):
		return errBLETimeout
	}
}

func startBLE(h *Hub, report func(status, detail, errText string)) {
	go func() {
		defer func() {
			if r := recover(); r != nil {
				report("off", "o Bluetooth deste computador falhou", fmt.Sprint(r))
			}
		}()
		a := bluetooth.DefaultAdapter
		if err := a.Enable(); err != nil {
			report("off", "Bluetooth desligado ou ausente neste computador", err.Error())
			return
		}
		svc, _ := bluetooth.ParseUUID(BLEService)
		toPC, _ := bluetooth.ParseUUID(BLEToPC)
		toPhone, _ := bluetooth.ParseUUID(BLEToPhone)
		var badMu sync.Mutex
		bad := map[string]time.Time{} // celulares com outro código: não tenta de novo por 10 min
		lastErr := ""
		fail := func(msg string, err error) {
			lastErr = msg
			if err != nil {
				lastErr += " (" + err.Error() + ")"
			}
		}
		for {
			report("scan", "", lastErr)
			found := make(chan bluetooth.ScanResult, 1)
			var seen sync.Map // aparelhos Bluetooth vistos nesta busca (só para o diagnóstico)
			go func() {
				_ = a.Scan(func(ad *bluetooth.Adapter, r bluetooth.ScanResult) {
					seen.Store(r.Address.String(), true)
					if !r.HasServiceUUID(svc) {
						return
					}
					badMu.Lock()
					skip := time.Since(bad[r.Address.String()]) < 10*time.Minute
					badMu.Unlock()
					if skip {
						return
					}
					select {
					case found <- r:
						_ = ad.StopScan()
					default:
					}
				})
			}()
			var r bluetooth.ScanResult
			select {
			case r = <-found:
			case <-time.After(45 * time.Second):
				_ = a.StopScan()
				n := 0
				seen.Range(func(_, _ any) bool { n++; return true })
				fail(fmt.Sprintf("nenhum celular com a NeuroTab por perto (vi %d aparelho(s) Bluetooth)", n), nil)
				report("scan", "", lastErr)
				time.Sleep(15 * time.Second) // nada por perto: espera um pouco antes de procurar de novo
				continue
			}
			addr := r.Address.String()

			report("connect", r.LocalName(), lastErr)
			var dev bluetooth.Device
			if err := within(bleStepTimeout, func() (e error) { dev, e = a.Connect(r.Address, bluetooth.ConnectionParams{}); return }); err != nil {
				fail("achei o celular, mas não conectou", err)
				time.Sleep(5 * time.Second)
				continue
			}

			report("discover", r.LocalName(), lastErr)
			var rx, tx bluetooth.DeviceCharacteristic
			okRx, okTx := false, false
			var derr error
			for try := 1; try <= 3 && !(okRx && okTx); try++ { // o Windows às vezes erra a 1ª leitura de um celular novo
				derr = within(bleStepTimeout, func() error {
					srvs, err := dev.DiscoverServices([]bluetooth.UUID{svc})
					if err != nil {
						return err
					}
					if len(srvs) == 0 {
						return errors.New("serviço ausente")
					}
					chars, err := srvs[0].DiscoverCharacteristics([]bluetooth.UUID{toPC, toPhone})
					if err != nil {
						return err
					}
					for _, c := range chars {
						switch c.UUID() {
						case toPC:
							rx, okRx = c, true
						case toPhone:
							tx, okTx = c, true
						}
					}
					if !okRx || !okTx {
						return errors.New("faltam as características da NeuroTab")
					}
					return nil
				})
				if derr != nil && try < 3 {
					time.Sleep(time.Second)
				}
			}
			if !(okRx && okTx) {
				if errors.Is(derr, errBLETimeout) {
					fail("conectou, mas o Bluetooth do computador não respondeu ao ler o serviço do celular", derr)
				} else {
					fail("conectou, mas não leu o serviço da NeuroTab no celular", derr)
				}
				_ = within(5*time.Second, dev.Disconnect)
				time.Sleep(5 * time.Second)
				continue
			}
			mtu := 23
			if m, err := tx.GetMTU(); err == nil && m > 23 {
				mtu = int(m)
			}
			var last atomic.Int64
			last.Store(time.Now().UnixMilli())
			gone := make(chan struct{})
			var once sync.Once
			end := func() { once.Do(func() { close(gone) }) }
			var wrongCode atomic.Bool
			link := newBLELink(h, addr, mtu, func(f []byte) error {
				_, err := tx.WriteWithoutResponse(f)
				if err != nil {
					end()
				}
				time.Sleep(4 * time.Millisecond) // não afoga a fila do rádio
				return err
			})

			report("notify", r.LocalName(), lastErr)
			if err := within(bleStepTimeout, func() error {
				return rx.EnableNotifications(func(buf []byte) {
					last.Store(time.Now().UnixMilli())
					if link.onFrame(append([]byte{}, buf...)) != nil { // outro código: não é o nosso celular
						badMu.Lock()
						bad[addr] = time.Now()
						badMu.Unlock()
						wrongCode.Store(true)
						end()
					}
				})
			}); err != nil {
				fail("conectou, mas não ligou os avisos do celular", err)
				_ = within(5*time.Second, dev.Disconnect)
				time.Sleep(5 * time.Second)
				continue
			}
			lastErr = ""
			report("on", r.LocalName(), "")
			tick := time.NewTicker(10 * time.Second)
		wait:
			for {
				select {
				case <-gone:
					break wait
				case <-tick.C:
					if time.Since(time.UnixMilli(last.Load())) > 90*time.Second {
						break wait
					}
				}
			}
			tick.Stop()
			if wrongCode.Load() {
				fail("este celular usa outro código do QR: escaneie o QR da NeuroTab de novo no app", nil)
			} else {
				fail("a ligação com o celular caiu", nil)
			}
			_ = within(5*time.Second, dev.Disconnect)
		}
	}()
}
