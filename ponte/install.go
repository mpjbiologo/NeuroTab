package main

// Instalação: copia o programa para uma pasta fixa e registra o "host" de native messaging em cada navegador.

import (
	"encoding/json"
	"fmt"
	"io"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"strings"
)

const geckoID = "neurotab@mpjbiologo.github.io"

// Extensões que podem falar com a Ponte (lojas do Chrome e do Edge). Outras via --extension-id=…
var chromiumIDs = []string{"dbdilojkiedjgjehfjpodbljcnpmljkk", "mhaainpmhalhhbefceigjmbcdhdeainl"}

type browser struct {
	name    string
	firefox bool
	dir     string // pasta do manifesto (macOS/Linux)
	base    string // pasta que indica que o navegador existe (macOS/Linux)
	regKey  string // chave do registro (Windows)
}

func browsers(home string) []browser {
	switch runtime.GOOS {
	case "windows":
		return []browser{
			{name: "Chrome", regKey: `HKCU\Software\Google\Chrome\NativeMessagingHosts\` + hostName},
			{name: "Edge", regKey: `HKCU\Software\Microsoft\Edge\NativeMessagingHosts\` + hostName},
			{name: "Chromium", regKey: `HKCU\Software\Chromium\NativeMessagingHosts\` + hostName},
			{name: "Brave", regKey: `HKCU\Software\BraveSoftware\Brave-Browser\NativeMessagingHosts\` + hostName},
			{name: "Firefox", firefox: true, regKey: `HKCU\Software\Mozilla\NativeMessagingHosts\` + hostName},
		}
	case "darwin":
		as := filepath.Join(home, "Library", "Application Support")
		return []browser{
			{name: "Chrome", base: filepath.Join(as, "Google", "Chrome")},
			{name: "Edge", base: filepath.Join(as, "Microsoft Edge")},
			{name: "Chromium", base: filepath.Join(as, "Chromium")},
			{name: "Brave", base: filepath.Join(as, "BraveSoftware", "Brave-Browser")},
			{name: "Firefox", firefox: true, base: filepath.Join(as, "Mozilla")},
		}
	default:
		cfg := filepath.Join(home, ".config")
		return []browser{
			{name: "Chrome", base: filepath.Join(cfg, "google-chrome")},
			{name: "Edge", base: filepath.Join(cfg, "microsoft-edge")},
			{name: "Chromium", base: filepath.Join(cfg, "chromium")},
			{name: "Brave", base: filepath.Join(cfg, "BraveSoftware", "Brave-Browser")},
			{name: "Firefox", firefox: true, base: filepath.Join(home, ".mozilla"), dir: filepath.Join(home, ".mozilla", "native-messaging-hosts")},
		}
	}
}

func hostsDir(b browser) string {
	if b.dir != "" {
		return b.dir
	}
	if b.firefox && runtime.GOOS == "darwin" {
		return filepath.Join(b.base, "NativeMessagingHosts")
	}
	return filepath.Join(b.base, "NativeMessagingHosts")
}

func appDir(home string) string {
	switch runtime.GOOS {
	case "windows":
		if d := os.Getenv("LOCALAPPDATA"); d != "" {
			return filepath.Join(d, "NeuroTab")
		}
		return filepath.Join(home, "AppData", "Local", "NeuroTab")
	case "darwin":
		return filepath.Join(home, "Library", "Application Support", "NeuroTab")
	default:
		return filepath.Join(home, ".local", "share", "neurotab")
	}
}

func manifest(path string, firefox bool, extra []string) []byte {
	m := map[string]any{"name": hostName, "description": "NeuroTab Ponte: área de transferência na rede local", "path": path, "type": "stdio"}
	if firefox {
		m["allowed_extensions"] = []string{geckoID}
	} else {
		var origins []string
		for _, id := range append(append([]string{}, chromiumIDs...), extra...) {
			origins = append(origins, "chrome-extension://"+id+"/")
		}
		m["allowed_origins"] = origins
	}
	b, _ := json.MarshalIndent(m, "", "  ")
	return b
}

func copyFile(src, dst string) error {
	if s, _ := filepath.Abs(src); s == dst {
		return nil
	}
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	tmp := dst + ".new"
	out, err := os.OpenFile(tmp, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o755)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	if err := out.Close(); err != nil {
		return err
	}
	return swapInto(tmp, dst)
}

// swapInto troca o programa instalado pelo novo. No Windows, um .exe em uso (o navegador mantém a Ponte aberta)
// não pode ser apagado nem substituído, mas pode ser renomeado: o antigo vira .old e sai na próxima vez.
func swapInto(tmp, dst string) error {
	_ = os.Remove(dst + ".old")
	if err := os.Rename(tmp, dst); err == nil {
		return nil
	}
	if err := os.Rename(dst, dst+".old"); err != nil && !os.IsNotExist(err) {
		_ = os.Remove(tmp)
		return fmt.Errorf("a versão antiga está em uso; feche o navegador e rode de novo (%w)", err)
	}
	if err := os.Rename(tmp, dst); err != nil {
		_ = os.Rename(dst+".old", dst) // devolve a antiga
		return err
	}
	return nil
}

// stopOld fecha a Ponte antiga que o navegador deixou aberta; a NeuroTab reabre a nova sozinha em até 1 minuto.
func stopOld(dst string, run func(name string, args ...string) error) {
	if runtime.GOOS == "windows" {
		_ = run("taskkill", "/F", "/FI", "IMAGENAME eq "+filepath.Base(dst), "/FI", fmt.Sprintf("PID ne %d", os.Getpid()))
		return
	}
	_ = run("pkill", "-f", "--", dst)
}

// cleanupOld apaga a versão antiga deixada pela troca (só consegue depois que ela fechou).
func cleanupOld() {
	if self, err := os.Executable(); err == nil {
		_ = os.Remove(self + ".old")
	}
}

// install devolve o que foi registrado (para mostrar à pessoa).
func install(home, self string, extra []string, run func(name string, args ...string) error) ([]string, error) {
	dir := appDir(home)
	if err := os.MkdirAll(dir, 0o755); err != nil {
		return nil, err
	}
	exe := "neurotab-ponte"
	if runtime.GOOS == "windows" {
		exe += ".exe"
	}
	dst := filepath.Join(dir, exe)
	same := false
	if s, _ := filepath.Abs(self); s == dst {
		same = true
	}
	_, hadTray := residentStatus() // 0.9.7.10: a bandeja estava aberta? reabre na versão nova
	if err := copyFile(self, dst); err != nil {
		return nil, fmt.Errorf("copiar o programa: %w", err)
	}
	if !same {
		stopOld(dst, run)
		if hadTray && traySupported {
			_ = spawnResidentAt(dst)
		}
	}
	var done []string
	for _, b := range browsers(home) {
		mf := manifest(dst, b.firefox, extra)
		if runtime.GOOS == "windows" {
			file := filepath.Join(dir, map[bool]string{true: "firefox.json", false: "chromium.json"}[b.firefox])
			if err := os.WriteFile(file, mf, 0o644); err != nil {
				return done, err
			}
			if err := run("reg", "add", b.regKey, "/ve", "/t", "REG_SZ", "/d", file, "/f"); err != nil {
				continue
			}
			done = append(done, b.name)
			continue
		}
		if _, err := os.Stat(b.base); err != nil {
			continue // navegador não instalado
		}
		d := hostsDir(b)
		if err := os.MkdirAll(d, 0o755); err != nil {
			continue
		}
		if err := os.WriteFile(filepath.Join(d, hostName+".json"), mf, 0o644); err != nil {
			continue
		}
		done = append(done, b.name)
	}
	return done, nil
}

func uninstall(home string, run func(name string, args ...string) error) {
	// 0.9.7.9: fecha a Ponte da bandeja e tira o "iniciar com o Windows"
	if c, _, err := dialResident("quit"); err == nil {
		c.Close()
	}
	if runtime.GOOS == "windows" {
		_ = run("reg", "delete", `HKCU\Software\Microsoft\Windows\CurrentVersion\Run`, "/v", "NeuroTab Ponte", "/f")
	}
	for _, b := range browsers(home) {
		if runtime.GOOS == "windows" {
			_ = run("reg", "delete", b.regKey, "/f")
			continue
		}
		_ = os.Remove(filepath.Join(hostsDir(b), hostName+".json"))
	}
	_ = os.RemoveAll(appDir(home))
}

func runCmd(name string, args ...string) error {
	c := exec.Command(name, args...)
	c.Stdout, c.Stderr = io.Discard, io.Discard
	return c.Run()
}

func runInstaller(args []string) int {
	home, _ := os.UserHomeDir()
	var extra []string
	remove := false
	firewallOnly := false
	for _, a := range args {
		switch {
		case a == "--uninstall" || a == "desinstalar":
			remove = true
		case strings.HasPrefix(a, "--extension-id="):
			extra = append(extra, strings.TrimPrefix(a, "--extension-id="))
		case a == "--firewall":
			firewallOnly = true
		case a == "--version":
			fmt.Println(version)
			return 0
		}
	}
	defer pauseOnWindows(len(args) == 0)
	if remove {
		uninstall(home, runCmd)
		fmt.Println("✓ NeuroTab Ponte removida deste computador.")
		return 0
	}
	if firewallOnly {
		if runtime.GOOS != "windows" {
			fmt.Println("O firewall só precisa de ajuste no Windows.")
			return 0
		}
		return map[bool]int{true: 0, false: 1}[allowFirewall(filepath.Join(appDir(home), "neurotab-ponte.exe"))]
	}
	self, _ := os.Executable()
	done, err := install(home, self, extra, runCmd)
	if err != nil {
		fmt.Println("✗ Não consegui instalar:", err)
		return 1
	}
	if len(done) == 0 {
		fmt.Println("✗ Não achei Chrome, Edge, Brave, Chromium nem Firefox neste computador.")
		return 1
	}
	fmt.Printf("✓ NeuroTab Ponte %s instalada para: %s\n\n", version, strings.Join(done, ", "))
	fmt.Println("Agora, na NeuroTab: widget Área de transferência → 📤 → ligue \"Rede local\" e salve.")
	fmt.Println("O navegador abre a Ponte sozinho quando precisar. Para remover: rode este programa com --uninstall.")
	fmt.Println("Se a NeuroTab já usava uma versão anterior, ela passa para esta em até 1 minuto (ou feche e abra o navegador).")
	if runtime.GOOS == "windows" {
		fmt.Println("\nPara o celular conseguir abrir a página, a Ponte precisa estar liberada no Firewall do Windows.")
		fmt.Println("O Windows vai pedir confirmação (Sim) — é só para redes privadas, nas portas 41414 a 41423.")
		allowFirewall(filepath.Join(appDir(home), "neurotab-ponte.exe"))
	}
	return 0
}

// allowFirewall cria a regra do Firewall do Windows com permissão de administrador (o Windows pergunta).
func allowFirewall(exe string) bool {
	script := filepath.Join(filepath.Dir(exe), "liberar-firewall.cmd")
	if err := os.WriteFile(script, []byte(firewallScript(exe)), 0o644); err != nil {
		fmt.Println("✗ Não consegui preparar a liberação do firewall:", err)
		return false
	}
	ps := "Start-Process -FilePath '" + strings.ReplaceAll(script, "'", "''") + "' -Verb RunAs -Wait -WindowStyle Hidden"
	if err := runCmd("powershell", "-NoProfile", "-NonInteractive", "-Command", ps); err != nil {
		fmt.Println("✗ A liberação no firewall foi cancelada. Para tentar de novo: abra o programa com --firewall")
		fmt.Println("  ou rode como administrador o arquivo", script)
		return false
	}
	if runCmd("netsh", "advfirewall", "firewall", "show", "rule", "name=NeuroTab Ponte") != nil {
		fmt.Println("✗ Não confirmei a regra do firewall. Rode como administrador o arquivo", script)
		return false
	}
	fmt.Println("✓ Liberada no Firewall do Windows (redes privadas). Se o Wi-Fi estiver como \"Rede pública\", mude para \"Privada\".")
	return true
}

func pauseOnWindows(clicked bool) {
	if runtime.GOOS == "windows" && clicked {
		fmt.Print("\nPressione Enter para fechar…")
		_, _ = fmt.Scanln()
	}
}
