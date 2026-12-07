//go:build windows

package main

// Janelinha de aviso da Ponte (0.9.7.11): sobe no canto de baixo à direita, acima da barra de tarefas,
// sem roubar o foco. Não depende das configurações de notificação do Windows (o balão do ícone podia
// ficar escondido na central de notificações ou no "Não incomodar"). Até 3 empilhadas; some sozinha
// depois de alguns segundos (espera enquanto o mouse estiver em cima). Clique = abrir/atualizar; ✕ = fechar.

import (
	"syscall"
	"unsafe"
)

var (
	gdi32  = syscall.NewLazyDLL("gdi32.dll")
	dwmapi = syscall.NewLazyDLL("dwmapi.dll")
	advapi = syscall.NewLazyDLL("advapi32.dll")

	pCreateFontW          = gdi32.NewProc("CreateFontW")
	pSelectObject         = gdi32.NewProc("SelectObject")
	pDeleteObject         = gdi32.NewProc("DeleteObject")
	pSetTextColor         = gdi32.NewProc("SetTextColor")
	pSetBkMode            = gdi32.NewProc("SetBkMode")
	pCreateSolidBrush     = gdi32.NewProc("CreateSolidBrush")
	pBeginPaint           = user32.NewProc("BeginPaint")
	pEndPaint             = user32.NewProc("EndPaint")
	pFillRect             = user32.NewProc("FillRect")
	pDrawTextW            = user32.NewProc("DrawTextW")
	pGetClientRect        = user32.NewProc("GetClientRect")
	pGetWindowRect        = user32.NewProc("GetWindowRect")
	pSetTimer             = user32.NewProc("SetTimer")
	pKillTimer            = user32.NewProc("KillTimer")
	pShowWindow           = user32.NewProc("ShowWindow")
	pSetWindowPos         = user32.NewProc("SetWindowPos")
	pSystemParametersInfo = user32.NewProc("SystemParametersInfoW")
	pLoadCursorW          = user32.NewProc("LoadCursorW")
	pGetDC                = user32.NewProc("GetDC")
	pReleaseDC            = user32.NewProc("ReleaseDC")
	pGetDpiForSystem      = user32.NewProc("GetDpiForSystem")
	pSetProcessDPIAware   = user32.NewProc("SetProcessDPIAware")
	pMessageBeep          = user32.NewProc("MessageBeep")
	pQueryNotifState      = shell32.NewProc("SHQueryUserNotificationState")
	pDwmSetWindowAttr     = dwmapi.NewProc("DwmSetWindowAttribute")
	pRegGetValueW         = advapi.NewProc("RegGetValueW")
)

const (
	wmPaint        = 0x000F
	wmTimer        = 0x0113
	wmLButtonUpT   = 0x0202
	wmMouseAct     = 0x0021
	maNoActivate   = 3
	wsPopup        = 0x80000000
	wsExTopmost    = 0x8
	wsExToolWindow = 0x80
	wsExNoActivate = 0x08000000
	swShowNoActive = 4
	swpNoActivate  = 0x10
	swpNoSize      = 0x1
	swpShowWindow  = 0x40
	dtWordBreak    = 0x10
	dtCalcRect     = 0x400
	dtNoPrefix     = 0x800
	dtEndEllipsis  = 0x8000
	dtSingleLine   = 0x20
	dtVCenter      = 0x4
	dtCenter       = 0x1
	maxToasts      = 3
)

type rect struct{ left, top, right, bottom int32 }

type paintStruct struct {
	hdc        uintptr
	fErase     int32
	rc         rect
	fRestore   int32
	fIncUpdate int32
	reserved   [32]byte
}

type toast struct {
	hwnd        uintptr
	title, text string
	click       func()
	h           int32
	hover       bool
}

var toasts struct {
	cls      *uint16
	proc     uintptr
	list     []*toast // a mais nova no fim (fica embaixo)
	dpi      int32
	fTitle   uintptr
	fBody    uintptr
	fSmall   uintptr
	light    bool
	prepared bool
}

func sc(v int32) int32 { return v * toasts.dpi / 96 }

func rgb(r, g, b uint8) uintptr { return uintptr(r) | uintptr(g)<<8 | uintptr(b)<<16 }

func lightTheme() bool {
	var v, size uint32 = 0, 4
	r, _, _ := pRegGetValueW.Call(0x80000001, // HKEY_CURRENT_USER
		uintptr(unsafe.Pointer(u16(`Software\Microsoft\Windows\CurrentVersion\Themes\Personalize`))),
		uintptr(unsafe.Pointer(u16("SystemUsesLightTheme"))), 0x10, 0, uintptr(unsafe.Pointer(&v)), uintptr(unsafe.Pointer(&size)))
	return r == 0 && v == 1
}

func font(px int32, weight int) uintptr {
	f, _, _ := pCreateFontW.Call(uintptr(uint32(-px)), 0, 0, 0, uintptr(weight), 0, 0, 0, 1, 0, 0, 5 /* CLEARTYPE */, 0,
		uintptr(unsafe.Pointer(u16("Segoe UI"))))
	return f
}

func prepareToasts(inst uintptr) {
	if toasts.prepared {
		return
	}
	toasts.prepared = true
	toasts.dpi = 96
	if pGetDpiForSystem.Find() == nil {
		if d, _, _ := pGetDpiForSystem.Call(); d >= 96 {
			toasts.dpi = int32(d)
		}
	}
	toasts.fTitle = font(sc(15), 600)
	toasts.fBody = font(sc(13), 400)
	toasts.fSmall = font(sc(11), 400)
	toasts.cls = u16("NeuroTabPonteAviso")
	toasts.proc = syscall.NewCallback(toastProc)
	cur, _, _ := pLoadCursorW.Call(0, 32649) // IDC_HAND
	wc := wndClassEx{lpfnWndProc: toasts.proc, hInstance: inst, lpszClassName: toasts.cls, hCursor: cur}
	wc.cbSize = uint32(unsafe.Sizeof(wc))
	pRegisterClassExW.Call(uintptr(unsafe.Pointer(&wc)))
}

// tela cheia, jogo ou apresentação: não sobe nada por cima (fica no registro da Ponte)
func screenBusy() bool {
	if pQueryNotifState.Find() != nil {
		return false
	}
	var st int32
	if r, _, _ := pQueryNotifState.Call(uintptr(unsafe.Pointer(&st))); r != 0 {
		return false
	}
	return st == 2 || st == 3 || st == 4 // QUNS_BUSY, RUNNING_D3D_FULL_SCREEN, PRESENTATION_MODE
}

const toastW = 360

// layout calcula as áreas do título, do texto e do rodapé (em pixels da tela).
func (t *toast) layout(hdc uintptr) (title, body, foot rect) {
	w := sc(toastW)
	pad := sc(16)
	left := pad + sc(4)
	right := w - pad - sc(20)
	measure := func(f uintptr, s string, r rect, flags uintptr) rect {
		if s == "" {
			return rect{r.left, r.top, r.right, r.top}
		}
		old, _, _ := pSelectObject.Call(hdc, f)
		pDrawTextW.Call(hdc, uintptr(unsafe.Pointer(u16(s))), ^uintptr(0), uintptr(unsafe.Pointer(&r)), flags|dtCalcRect|dtNoPrefix)
		pSelectObject.Call(hdc, old)
		return r
	}
	title = measure(toasts.fTitle, t.title, rect{left, pad, right, pad}, dtWordBreak)
	if title.bottom-title.top > sc(42) {
		title.bottom = title.top + sc(42)
	}
	title.right = right
	gap := int32(0)
	if t.title != "" && t.text != "" {
		gap = sc(4)
	}
	body = measure(toasts.fBody, t.text, rect{left, title.bottom + gap, right, title.bottom + gap}, dtWordBreak)
	if body.bottom-body.top > sc(90) {
		body.bottom = body.top + sc(90)
	}
	body.right = right
	foot = rect{left, body.bottom + sc(10), w - pad, body.bottom + sc(10) + sc(16)}
	return
}

func (t *toast) paint(hdc uintptr) {
	var cr rect
	pGetClientRect.Call(t.hwnd, uintptr(unsafe.Pointer(&cr)))
	bg, fg, muted := rgb(32, 33, 40), rgb(240, 241, 245), rgb(170, 175, 190)
	if toasts.light {
		bg, fg, muted = rgb(250, 250, 252), rgb(20, 22, 28), rgb(90, 95, 110)
	}
	fill := func(r rect, c uintptr) {
		b, _, _ := pCreateSolidBrush.Call(c)
		pFillRect.Call(hdc, uintptr(unsafe.Pointer(&r)), b)
		pDeleteObject.Call(b)
	}
	fill(cr, bg)
	fill(rect{0, 0, sc(4), cr.bottom}, rgb(107, 79, 224)) // faixa roxa da NeuroTab
	pSetBkMode.Call(hdc, 1)                               // TRANSPARENT
	draw := func(f uintptr, c uintptr, s string, r rect, flags uintptr) {
		old, _, _ := pSelectObject.Call(hdc, f)
		pSetTextColor.Call(hdc, c)
		pDrawTextW.Call(hdc, uintptr(unsafe.Pointer(u16(s))), ^uintptr(0), uintptr(unsafe.Pointer(&r)), flags|dtNoPrefix)
		pSelectObject.Call(hdc, old)
	}
	title, body, foot := t.layout(hdc)
	draw(toasts.fTitle, fg, t.title, title, dtWordBreak|dtEndEllipsis)
	draw(toasts.fBody, fg, t.text, body, dtWordBreak|dtEndEllipsis)
	ft := "NeuroTab Ponte"
	if t.click != nil {
		ft += " · clique para abrir"
	}
	draw(toasts.fSmall, muted, ft, foot, dtSingleLine|dtEndEllipsis)
	draw(toasts.fBody, muted, "✕", t.closeBox(), dtSingleLine|dtCenter|dtVCenter)
}

func (t *toast) closeBox() rect {
	w := sc(toastW)
	return rect{w - sc(32), sc(6), w - sc(6), sc(32)}
}

// reflow empilha as janelinhas acima da barra de tarefas (a mais nova embaixo).
func reflowToasts() {
	var wa rect
	pSystemParametersInfo.Call(0x30, 0, uintptr(unsafe.Pointer(&wa)), 0) // SPI_GETWORKAREA
	y := wa.bottom - sc(12)
	x := wa.right - sc(12) - sc(toastW)
	for i := len(toasts.list) - 1; i >= 0; i-- {
		t := toasts.list[i]
		y -= t.h
		pSetWindowPos.Call(t.hwnd, ^uintptr(0) /* HWND_TOPMOST */, uintptr(x), uintptr(y), uintptr(sc(toastW)), uintptr(t.h), swpNoActivate|swpShowWindow)
		y -= sc(10)
	}
}

func findToast(hwnd uintptr) (int, *toast) {
	for i, t := range toasts.list {
		if t.hwnd == hwnd {
			return i, t
		}
	}
	return -1, nil
}

func closeToast(hwnd uintptr) {
	if i, _ := findToast(hwnd); i >= 0 {
		toasts.list = append(toasts.list[:i], toasts.list[i+1:]...)
		pKillTimer.Call(hwnd, 1)
		pDestroyWindow.Call(hwnd)
		reflowToasts()
	}
}

// showToast cria a janelinha (só na thread da bandeja). Devolve false se não conseguiu.
func showToast(title, text string, click func(), sound bool) bool {
	inst, _, _ := pGetModuleHandleW.Call(0)
	prepareToasts(inst)
	toasts.light = lightTheme()
	t := &toast{title: title, text: text, click: click}
	hdc, _, _ := pGetDC.Call(0)
	_, _, foot := t.layout(hdc)
	pReleaseDC.Call(0, hdc)
	t.h = foot.bottom + sc(14)
	hwnd, _, _ := pCreateWindowExW.Call(wsExTopmost|wsExToolWindow|wsExNoActivate, uintptr(unsafe.Pointer(toasts.cls)),
		uintptr(unsafe.Pointer(u16("NeuroTab Ponte"))), wsPopup, 0, 0, uintptr(sc(toastW)), uintptr(t.h), 0, 0, inst, 0)
	if hwnd == 0 {
		return false
	}
	t.hwnd = hwnd
	if pDwmSetWindowAttr.Find() == nil { // cantos arredondados no Windows 11 (no 10 não faz nada)
		round := int32(2)
		pDwmSetWindowAttr.Call(hwnd, 33, uintptr(unsafe.Pointer(&round)), 4)
	}
	toasts.list = append(toasts.list, t)
	for len(toasts.list) > maxToasts {
		closeToast(toasts.list[0].hwnd)
	}
	reflowToasts()
	pShowWindow.Call(hwnd, swShowNoActive)
	secs := uintptr(8000)
	if click != nil {
		secs = 15000
	}
	pSetTimer.Call(hwnd, 1, secs, 0)
	if sound {
		pMessageBeep.Call(0x40) // o som de informação do Windows
	}
	return true
}

func toastProc(hwnd uintptr, msg uint32, wParam, lParam uintptr) uintptr {
	switch msg {
	case wmMouseAct:
		return maNoActivate
	case wmPaint:
		var ps paintStruct
		hdc, _, _ := pBeginPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
		if _, t := findToast(hwnd); t != nil {
			t.paint(hdc)
		}
		pEndPaint.Call(hwnd, uintptr(unsafe.Pointer(&ps)))
		return 0
	case wmTimer:
		// com o mouse em cima, espera mais um pouco
		var pt point
		var wr rect
		pGetCursorPos.Call(uintptr(unsafe.Pointer(&pt)))
		pGetWindowRect.Call(hwnd, uintptr(unsafe.Pointer(&wr)))
		if pt.x >= wr.left && pt.x < wr.right && pt.y >= wr.top && pt.y < wr.bottom {
			pSetTimer.Call(hwnd, 1, 2000, 0)
			return 0
		}
		closeToast(hwnd)
		return 0
	case wmLButtonUpT:
		_, t := findToast(hwnd)
		if t == nil {
			return 0
		}
		x, y := int32(int16(lParam&0xffff)), int32(int16(lParam>>16&0xffff))
		cb := t.closeBox()
		inClose := x >= cb.left && x < cb.right && y >= cb.top && y < cb.bottom
		f := t.click
		closeToast(hwnd)
		if !inClose && f != nil {
			go f()
		}
		return 0
	}
	r, _, _ := pDefWindowProcW.Call(hwnd, uintptr(msg), wParam, lParam)
	return r
}
