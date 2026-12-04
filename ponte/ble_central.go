//go:build (windows || linux) && !noble

package main

// Bluetooth LE de verdade (Windows pelo WinRT, Linux pelo BlueZ; sem cgo). A Ponte procura o celular que anuncia o
// serviço NeuroTab, conecta, liga as notificações e passa a atender os pedidos pelo túnel (bletunnel.go).
// Se o celular sumir (sem nada por 90 s; o app manda um sinal a cada 30 s), procura de novo.
// No macOS a biblioteca precisa de cgo: fica para depois (ble_none.go).

import (
	"sync"
	"sync/atomic"
	"time"

	"tinygo.org/x/bluetooth"
)

const bleSupported = true

func startBLE(h *Hub, report func(status, detail string)) {
	go func() {
		defer func() {
			if r := recover(); r != nil {
				report("off", "o Bluetooth deste computador falhou")
			}
		}()
		a := bluetooth.DefaultAdapter
		if err := a.Enable(); err != nil {
			report("off", "Bluetooth desligado ou ausente neste computador")
			return
		}
		svc, _ := bluetooth.ParseUUID(BLEService)
		toPC, _ := bluetooth.ParseUUID(BLEToPC)
		toPhone, _ := bluetooth.ParseUUID(BLEToPhone)
		var badMu sync.Mutex
		bad := map[string]time.Time{} // celulares com outro código: não tenta de novo por 10 min
		for {
			report("scan", "")
			found := make(chan bluetooth.ScanResult, 1)
			go func() {
				_ = a.Scan(func(ad *bluetooth.Adapter, r bluetooth.ScanResult) {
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
				time.Sleep(15 * time.Second) // nada por perto: espera um pouco antes de procurar de novo
				continue
			}
			addr := r.Address.String()
			dev, err := a.Connect(r.Address, bluetooth.ConnectionParams{})
			if err != nil {
				time.Sleep(5 * time.Second)
				continue
			}
			var rx, tx bluetooth.DeviceCharacteristic
			ok := false
			if srvs, err := dev.DiscoverServices([]bluetooth.UUID{svc}); err == nil && len(srvs) > 0 {
				if chars, err := srvs[0].DiscoverCharacteristics([]bluetooth.UUID{toPC, toPhone}); err == nil {
					for _, c := range chars {
						switch c.UUID() {
						case toPC:
							rx = c
							ok = true
						case toPhone:
							tx = c
						}
					}
					ok = ok && tx.UUID() == toPhone
				}
			}
			if !ok {
				_ = dev.Disconnect()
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
			link := newBLELink(h, addr, mtu, func(f []byte) error {
				_, err := tx.WriteWithoutResponse(f)
				if err != nil {
					end()
				}
				time.Sleep(4 * time.Millisecond) // não afoga a fila do rádio
				return err
			})
			if err := rx.EnableNotifications(func(buf []byte) {
				last.Store(time.Now().UnixMilli())
				if link.onFrame(append([]byte{}, buf...)) != nil { // outro código: não é o nosso celular
					badMu.Lock()
					bad[addr] = time.Now()
					badMu.Unlock()
					end()
				}
			}); err != nil {
				_ = dev.Disconnect()
				continue
			}
			report("on", r.LocalName())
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
			_ = dev.Disconnect()
		}
	}()
}
