//go:build windows

package main

// Ícone da NeuroTab Ponte na área de notificação do Windows (perto do relógio), 0.9.7.9 fase 1.
// Só a biblioteca padrão: chamadas diretas a user32/shell32/kernel32. Menu: estado, QR do celular,
// pausar/retomar, iniciar com o Windows e sair.

import (
	"fmt"
	"os"
	"os/exec"
	"runtime"
	"strings"
	"sync"
	"syscall"
	"unsafe"
)

const traySupported = true

var (
	user32   = syscall.NewLazyDLL("user32.dll")
	shell32  = syscall.NewLazyDLL("shell32.dll")
	kernel32 = syscall.NewLazyDLL("kernel32.dll")

	pRegisterClassExW       = user32.NewProc("RegisterClassExW")
	pCreateWindowExW        = user32.NewProc("CreateWindowExW")
	pDefWindowProcW         = user32.NewProc("DefWindowProcW")
	pGetMessageW            = user32.NewProc("GetMessageW")
	pTranslateMessage       = user32.NewProc("TranslateMessage")
	pDispatchMessageW       = user32.NewProc("DispatchMessageW")
	pPostMessageW           = user32.NewProc("PostMessageW")
	pPostQuitMessage        = user32.NewProc("PostQuitMessage")
	pCreatePopupMenu        = user32.NewProc("CreatePopupMenu")
	pAppendMenuW            = user32.NewProc("AppendMenuW")
	pTrackPopupMenu         = user32.NewProc("TrackPopupMenu")
	pDestroyMenu            = user32.NewProc("DestroyMenu")
	pSetForegroundWindow    = user32.NewProc("SetForegroundWindow")
	pGetCursorPos           = user32.NewProc("GetCursorPos")
	pRegisterWindowMessageW = user32.NewProc("RegisterWindowMessageW")
	pLoadIconW              = user32.NewProc("LoadIconW")
	pDestroyWindow          = user32.NewProc("DestroyWindow")
	pShellNotifyIconW       = shell32.NewProc("Shell_NotifyIconW")
	pExtractIconExW         = shell32.NewProc("ExtractIconExW")
	pShellExecuteW          = shell32.NewProc("ShellExecuteW")
	pGetModuleHandleW       = kernel32.NewProc("GetModuleHandleW")
	pFreeConsole            = kernel32.NewProc("FreeConsole")
)

const (
	wmDestroy       = 0x0002
	wmCommand       = 0x0111
	wmApp           = 0x8000
	wmTray          = wmApp + 1
	wmRefresh       = wmApp + 2
	wmBalloon       = wmApp + 3
	nifInfo         = 0x10
	niifInfo        = 0x1
	ninBalloonClick = 0x405
	wmLButtonUp     = 0x0202
	wmRButtonUp     = 0x0205
	nimAdd          = 0
	nimModify       = 1
	nimDelete       = 2
	nifMessage      = 0x1
	nifIcon         = 0x2
	nifTip          = 0x4
	mfString        = 0x0
	mfGrayed        = 0x1
	mfChecked       = 0x8
	mfSeparator     = 0x800
	tpmReturnCmd    = 0x100
	tpmRightBtn     = 0x2
)

// ids do menu
const (
	cmdQR = iota + 100
	cmdConfig
	cmdUpdate
	cmdPause
	cmdAutostart
	cmdQuit
)

type wndClassEx struct {
	cbSize        uint32
	style         uint32
	lpfnWndProc   uintptr
	cbClsExtra    int32
	cbWndExtra    int32
	hInstance     uintptr
	hIcon         uintptr
	hCursor       uintptr
	hbrBackground uintptr
	lpszMenuName  *uint16
	lpszClassName *uint16
	hIconSm       uintptr
}

type notifyIconData struct {
	cbSize           uint32
	hWnd             uintptr
	uID              uint32
	uFlags           uint32
	uCallbackMessage uint32
	hIcon            uintptr
	szTip            [128]uint16
	dwState          uint32
	dwStateMask      uint32
	szInfo           [256]uint16
	uVersion         uint32
	szInfoTitle      [64]uint16
	dwInfoFlags      uint32
	guidItem         [16]byte
	hBalloonIcon     uintptr
}

type point struct{ x, y int32 }

type msgT struct {
	hwnd    uintptr
	message uint32
	wParam  uintptr
	lParam  uintptr
	time    uint32
	pt      point
	private uint32
}

var tray struct {
	rs        *resident
	hwnd      uintptr
	icon      uintptr
	nid       notifyIconData
	taskbarRe uint32 // "TaskbarCreated": o Explorer reiniciou, o ícone volta
	mu        sync.Mutex
	queue     []pendingNote // avisos esperando a thread da bandeja
	click     func()        // o que o clique no último balão faz (só no plano B)
}

type pendingNote struct {
	title, text string
	click       func()
}

// openURL abre um endereço no navegador padrão.
func openURL(u string) {
	pShellExecuteW.Call(0, uintptr(unsafe.Pointer(u16("open"))), uintptr(unsafe.Pointer(u16(u))), 0, 0, 1)
}

func copyU16(dst []uint16, s string) {
	for i := range dst {
		dst[i] = 0
	}
	w, _ := syscall.UTF16FromString(s)
	if len(w) > len(dst) {
		w = append(w[:len(dst)-1], 0)
	}
	copy(dst, w)
}

func u16(s string) *uint16 { p, _ := syscall.UTF16PtrFromString(s); return p }

func setTip(nid *notifyIconData, s string) {
	r := []rune(s)
	if len(r) > 120 {
		r = r[:120]
	}
	u := syscall.StringToUTF16(string(r))
	copy(nid.szTip[:], u)
	if len(u) < len(nid.szTip) {
		nid.szTip[len(u)] = 0
	}
}

func tipText(st ResidentStatus) string {
	switch {
	case st.Paused:
		return "NeuroTab Ponte · pausada"
	case !st.LAN:
		return "NeuroTab Ponte · página do celular desligada"
	case st.Browser:
		return fmt.Sprintf("NeuroTab Ponte · celular ligado (porta %d)", st.Port)
	default:
		return fmt.Sprintf("NeuroTab Ponte · celular ligado (porta %d) · navegador fechado", st.Port)
	}
}

func showMenu(hwnd uintptr) {
	st := tray.rs.status()
	m, _, _ := pCreatePopupMenu.Call()
	add := func(flags uintptr, id int, text string) {
		pAppendMenuW.Call(m, flags, uintptr(id), uintptr(unsafe.Pointer(u16(text))))
	}
	add(mfString|mfGrayed, 0, "NeuroTab Ponte "+version)
	add(mfString|mfGrayed, 0, strings.TrimPrefix(tipText(st), "NeuroTab Ponte · "))
	add(mfSeparator, 0, "")
	qrFlags := uintptr(mfString)
	if !st.LAN {
		qrFlags |= mfGrayed
	}
	add(qrFlags, cmdQR, "Mostrar o QR do celular")
	add(mfString, cmdConfig, "Configurações da Ponte…")
	tray.rs.mu.Lock()
	upd := tray.rs.upd
	tray.rs.mu.Unlock()
	if upd.Newer && !upd.Busy {
		add(mfString, cmdUpdate, "Atualizar para a "+upd.Latest)
	}
	if st.Paused {
		add(mfString, cmdPause, "Retomar")
	} else {
		add(mfString, cmdPause, "Pausar")
	}
	auto := uintptr(mfString)
	if autostartOn() {
		auto |= mfChecked
	}
	add(auto, cmdAutostart, "Iniciar com o Windows")
	add(mfSeparator, 0, "")
	add(mfString, cmdQuit, "Sair")
	var pt point
	pGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
	pSetForegroundWindow.Call(hwnd) // sem isto o menu não fecha ao clicar fora
	cmd, _, _ := pTrackPopupMenu.Call(m, tpmReturnCmd|tpmRightBtn, uintptr(pt.x), uintptr(pt.y), 0, hwnd, 0)
	pDestroyMenu.Call(m)
	switch int(cmd) {
	case cmdQR:
		if u := tray.rs.qrURL(); u != "" {
			openURL(u)
		}
	case cmdConfig:
		if u := tray.rs.configURL(); u != "" {
			openURL(u)
		}
	case cmdUpdate:
		go tray.rs.selfUpdate()
	case cmdPause:
		go tray.rs.setPaused(!st.Paused)
	case cmdAutostart:
		_ = setAutostart(!autostartOn())
	case cmdQuit:
		pDestroyWindow.Call(hwnd)
	}
}

func wndProc(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmTray:
		switch l := uint32(lParam) & 0xffff; l {
		case wmRButtonUp, wmLButtonUp:
			showMenu(hwnd)
		case ninBalloonClick:
			tray.mu.Lock()
			f := tray.click
			tray.click = nil
			tray.mu.Unlock()
			if f != nil {
				go f()
			}
		}
		return 0
	case wmBalloon:
		tray.mu.Lock()
		q := tray.queue
		tray.queue = nil
		tray.mu.Unlock()
		for _, n := range q {
			if screenBusy() {
				tray.rs.log.add("Aviso guardado (tela cheia ou apresentação): %s", n.title)
				continue
			}
			if showToast(n.title, n.text, n.click, tray.rs.pcfg().Sound) {
				continue
			}
			// plano B: o balão do Windows no ícone
			tray.mu.Lock()
			tray.click = n.click
			tray.mu.Unlock()
			copyU16(tray.nid.szInfoTitle[:], n.title)
			copyU16(tray.nid.szInfo[:], n.text)
			tray.nid.uFlags |= nifInfo
			tray.nid.dwInfoFlags = niifInfo
			pShellNotifyIconW.Call(nimModify, uintptr(unsafe.Pointer(&tray.nid)))
			tray.nid.uFlags &^= nifInfo
		}
		return 0
	case wmRefresh:
		setTip(&tray.nid, tipText(tray.rs.status()))
		pShellNotifyIconW.Call(nimModify, uintptr(unsafe.Pointer(&tray.nid)))
		return 0
	case wmDestroy:
		pShellNotifyIconW.Call(nimDelete, uintptr(unsafe.Pointer(&tray.nid)))
		pPostQuitMessage.Call(0)
		return 0
	}
	if tray.taskbarRe != 0 && msg == tray.taskbarRe {
		pShellNotifyIconW.Call(nimAdd, uintptr(unsafe.Pointer(&tray.nid)))
		return 0
	}
	r, _, _ := pDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
	return r
}

func runTray(rs *resident) {
	pFreeConsole.Call()        // sem janela preta
	pSetProcessDPIAware.Call() // janelinhas de aviso nítidas em telas com zoom
	runtime.LockOSThread()
	defer runtime.UnlockOSThread()
	tray.rs = rs
	inst, _, _ := pGetModuleHandleW.Call(0)
	cls := u16("NeuroTabPonteTray")
	wc := wndClassEx{lpfnWndProc: syscall.NewCallback(wndProc), hInstance: inst, lpszClassName: cls}
	wc.cbSize = uint32(unsafe.Sizeof(wc))
	pRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
	hwnd, _, _ := pCreateWindowExW.Call(0, uintptr(unsafe.Pointer(cls)), uintptr(unsafe.Pointer(u16("NeuroTab Ponte"))), 0, 0, 0, 0, 0, 0, 0, inst, 0)
	if hwnd == 0 {
		return
	}
	tray.hwnd = hwnd
	re, _, _ := pRegisterWindowMessageW.Call(uintptr(unsafe.Pointer(u16("TaskbarCreated"))))
	tray.taskbarRe = uint32(re)
	// o ícone do próprio .exe (go-winres); sem ele, o ícone padrão de aplicativo
	exe, _ := os.Executable()
	var small uintptr
	pExtractIconExW.Call(uintptr(unsafe.Pointer(u16(exe))), 0, 0, uintptr(unsafe.Pointer(&small)), 1)
	if small == 0 {
		small, _, _ = pLoadIconW.Call(0, 32512) // IDI_APPLICATION
	}
	tray.icon = small
	tray.nid = notifyIconData{hWnd: hwnd, uID: 1, uFlags: nifMessage | nifIcon | nifTip, uCallbackMessage: wmTray, hIcon: small}
	tray.nid.cbSize = uint32(unsafe.Sizeof(tray.nid))
	setTip(&tray.nid, tipText(rs.status()))
	pShellNotifyIconW.Call(nimAdd, uintptr(unsafe.Pointer(&tray.nid)))
	rs.changed = func() { pPostMessageW.Call(hwnd, wmRefresh, 0, 0) }
	rs.balloon = func(title, text string, click func()) {
		tray.mu.Lock()
		tray.queue = append(tray.queue, pendingNote{title, text, click})
		tray.mu.Unlock()
		pPostMessageW.Call(hwnd, wmBalloon, 0, 0)
	}
	go func() { <-rs.quit; pPostMessageW.Call(hwnd, wmDestroy, 0, 0) }() // "Fechar a bandeja" pela extensão
	var m msgT
	for {
		r, _, _ := pGetMessageW.Call(uintptr(unsafe.Pointer(&m)), 0, 0, 0)
		if int32(r) <= 0 {
			return
		}
		pTranslateMessage.Call(uintptr(unsafe.Pointer(&m)))
		pDispatchMessageW.Call(uintptr(unsafe.Pointer(&m)))
	}
}

// spawnResidentAt abre a Ponte na bandeja, solta (continua depois que o navegador fecha a conexão).
// exe vazio = este programa.
func spawnResidentAt(exe string) error {
	if exe == "" {
		var err error
		if exe, err = os.Executable(); err != nil {
			return err
		}
	}
	cmd := exec.Command(exe, "--bandeja")
	// DETACHED_PROCESS | CREATE_NEW_PROCESS_GROUP | CREATE_BREAKAWAY_FROM_JOB: o navegador não leva junto ao fechar
	cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x00000008 | 0x00000200 | 0x01000000}
	if err := cmd.Start(); err != nil {
		// alguns navegadores não deixam sair do "job": tenta sem o BREAKAWAY
		cmd = exec.Command(exe, "--bandeja")
		cmd.SysProcAttr = &syscall.SysProcAttr{HideWindow: true, CreationFlags: 0x00000008 | 0x00000200}
		if err := cmd.Start(); err != nil {
			return err
		}
	}
	return cmd.Process.Release()
}

const runKey = `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`
const runName = "NeuroTab Ponte"

func setAutostart(on bool) error {
	var cmd *exec.Cmd
	if on {
		exe, err := os.Executable()
		if err != nil {
			return err
		}
		cmd = exec.Command("reg", "add", runKey, "/v", runName, "/t", "REG_SZ", "/d", `"`+exe+`" --bandeja`, "/f")
	} else {
		cmd = exec.Command("reg", "delete", runKey, "/v", runName, "/f")
	}
	hideWindow(cmd)
	out, err := cmd.CombinedOutput()
	if err != nil && on {
		return fmt.Errorf("não consegui ligar o início com o Windows: %s", strings.TrimSpace(string(out)))
	}
	return nil
}

func autostartOn() bool {
	cmd := exec.Command("reg", "query", runKey, "/v", runName)
	hideWindow(cmd)
	out, err := cmd.Output()
	return err == nil && strings.Contains(string(out), "--bandeja")
}
