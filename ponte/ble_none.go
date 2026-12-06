//go:build (!windows && !linux) || noble

package main

// Sem Bluetooth neste sistema por enquanto (no macOS a biblioteca precisa de cgo).
const bleSupported = false

func startBLE(h *Hub, report func(status, detail, errText string)) {
	report("off", "o Bluetooth da Ponte ainda não funciona neste sistema; use o Wi-Fi", "")
}
