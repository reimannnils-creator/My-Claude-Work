//go:build windows

// Native Windows-Hülle für eine Open-Suite-App: ein Fenster mit WebView2, die App steckt als eine HTML-Datei im Programm.
// Kein Netzwerkdienst: Die Seite wird über eine feste Adresse (https://<id>.open-suite.app) direkt aus dem Programm beantwortet,
// dadurch bleiben gespeicherte Dokumente (IndexedDB) dauerhaft an derselben Stelle erhalten.
package main

import (
	_ "embed"
	"encoding/json"
	"os"
	"path/filepath"
	"runtime"
	"strings"
	"unsafe"

	"github.com/wailsapp/go-webview2/pkg/edge"
	"golang.org/x/sys/windows"
	"golang.org/x/sys/windows/registry"
)

//go:embed embed/app.html
var page []byte

//go:embed embed/app.json
var meta []byte

//go:embed embed/selftest.js
var selftest string

var (
	user32   = windows.NewLazySystemDLL("user32.dll")
	dwmapi   = windows.NewLazySystemDLL("dwmapi.dll")
	kernel32 = windows.NewLazySystemDLL("kernel32.dll")
	shell32  = windows.NewLazySystemDLL("shell32.dll")
	call     = func(d *windows.LazyDLL, n string, a ...uintptr) uintptr { r, _, _ := d.NewProc(n).Call(a...); return r }
	str      = func(s string) uintptr { p, _ := windows.UTF16PtrFromString(s); return uintptr(unsafe.Pointer(p)) }
)

type wndClass struct {
	size, style                        uint32
	proc                               uintptr
	clsExtra, wndExtra                 int32
	instance, icon, cursor, background uintptr
	menu, name                         uintptr
	iconSm                             uintptr
}
type rect struct{ L, T, R, B int32 }
type point struct{ X, Y int32 }
type placement struct {
	Len, Flags, Show uint32
	Min, Max         point
	Normal           rect
}
type msg struct {
	hwnd, message, w, l uintptr
	time                uint32
	pt                  point
}

var app struct{ ID, Name string }
var web *edge.Chromium
var dataDir string

func placeFile() string { return filepath.Join(dataDir, "fenster.json") }

func proc(hwnd, m, w, l uintptr) uintptr {
	switch m {
	case 0x0005, 0x0003: // WM_SIZE, WM_MOVE
		if web != nil {
			web.Resize()
			web.NotifyParentWindowPositionChanged()
		}
	case 0x0007: // WM_SETFOCUS
		if web != nil {
			web.Focus()
		}
	case 0x02E0: // WM_DPICHANGED
		r := (*rect)(unsafe.Pointer(l))
		call(user32, "SetWindowPos", hwnd, 0, uintptr(r.L), uintptr(r.T), uintptr(r.R-r.L), uintptr(r.B-r.T), 0x14)
	case 0x0010: // WM_CLOSE: Fensterlage merken
		p := placement{Len: uint32(unsafe.Sizeof(placement{}))}
		if call(user32, "GetWindowPlacement", hwnd, uintptr(unsafe.Pointer(&p))) != 0 {
			if b, err := json.Marshal(p); err == nil {
				os.WriteFile(placeFile(), b, 0o600)
			}
		}
		call(user32, "DestroyWindow", hwnd)
		return 0
	case 0x0002: // WM_DESTROY
		call(user32, "PostQuitMessage", 0)
		return 0
	}
	return call(user32, "DefWindowProcW", hwnd, m, w, l)
}

func fail(text, url string) {
	if call(user32, "MessageBoxW", 0, str(text), str(app.Name), 0x31) == 1 && url != "" {
		call(shell32, "ShellExecuteW", 0, str("open"), str(url), 0, 0, 1)
	}
	os.Exit(1)
}

func hasRuntime() bool {
	const id = `Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}`
	for _, k := range []struct {
		root registry.Key
		path string
	}{{registry.LOCAL_MACHINE, `SOFTWARE\WOW6432Node\` + id}, {registry.LOCAL_MACHINE, `SOFTWARE\` + id}, {registry.CURRENT_USER, `Software\` + id}} {
		if h, err := registry.OpenKey(k.root, k.path, registry.QUERY_VALUE); err == nil {
			v, _, _ := h.GetStringValue("pv")
			h.Close()
			if v != "" && v != "0.0.0.0" {
				return true
			}
		}
	}
	return false
}

func main() {
	runtime.LockOSThread()
	json.Unmarshal(meta, &app)
	report := ""
	if len(os.Args) == 3 && os.Args[1] == "--selftest" {
		report = os.Args[2]
	}
	base, err := os.UserCacheDir() // %LOCALAPPDATA%
	if err != nil {
		base = os.TempDir()
	}
	dataDir = filepath.Join(base, "OpenSuite", app.Name)
	os.MkdirAll(dataDir, 0o700)
	if !hasRuntime() {
		fail(app.Name+" braucht die kostenlose Microsoft-Komponente „WebView2 Runtime“. Auf Windows 11 ist sie enthalten.\n\nOK öffnet die Downloadseite von Microsoft.", "https://go.microsoft.com/fwlink/p/?LinkId=2124703")
	}
	call(user32, "SetProcessDpiAwarenessContext", ^uintptr(3)) // PER_MONITOR_AWARE_V2 (-4)

	inst := call(kernel32, "GetModuleHandleW", 0)
	icon := call(user32, "LoadImageW", inst, 1, 1, 0, 0, 0x8040)
	iconSm := call(user32, "LoadImageW", inst, 1, 1, 16, 16, 0x8000)
	brush := call(windows.NewLazySystemDLL("gdi32.dll"), "CreateSolidBrush", 0x171616)
	class := str("OpenSuite." + app.Name)
	wc := wndClass{proc: windows.NewCallback(proc), instance: inst, icon: icon, iconSm: iconSm, cursor: call(user32, "LoadCursorW", 0, 32512), background: brush, name: class}
	wc.size = uint32(unsafe.Sizeof(wc))
	call(user32, "RegisterClassExW", uintptr(unsafe.Pointer(&wc)))

	dpi := call(user32, "GetDpiForSystem")
	if dpi == 0 {
		dpi = 96
	}
	sw, sh := call(user32, "GetSystemMetrics", 0), call(user32, "GetSystemMetrics", 1)
	ww, wh := min(1360*dpi/96, sw*94/100), min(860*dpi/96, sh*90/100)
	hwnd := call(user32, "CreateWindowExW", 0, class, str(app.Name), 0x02CF0000, (sw-ww)/2, (sh-wh)/2, ww, wh, 0, 0, inst, 0)
	dark := uint32(1)
	call(dwmapi, "DwmSetWindowAttribute", hwnd, 20, uintptr(unsafe.Pointer(&dark)), 4)
	show := uintptr(1)
	if b, err := os.ReadFile(placeFile()); err == nil && report == "" {
		var p placement
		if json.Unmarshal(b, &p) == nil && p.Normal.R-p.Normal.L > 300 {
			p.Len = uint32(unsafe.Sizeof(p))
			if p.Show == 2 {
				p.Show = 1
			}
			call(user32, "SetWindowPlacement", hwnd, uintptr(unsafe.Pointer(&p)))
			show = uintptr(p.Show)
		}
	}
	call(user32, "ShowWindow", hwnd, show)
	call(user32, "UpdateWindow", hwnd)

	origin := "https://" + app.ID + ".open-suite.app/"
	c := edge.NewChromium()
	c.DataPath = filepath.Join(dataDir, "Daten")
	c.SetErrorCallback(func(e error) {
		if report != "" {
			os.WriteFile(report, []byte(`{"ok":false,"errors":["`+strings.ReplaceAll(e.Error(), `"`, `'`)+`"]}`), 0o600)
			os.Exit(1)
		}
		fail("Die App konnte nicht gestartet werden:\n"+e.Error(), "")
	})
	c.WebResourceRequestedCallback = func(req *edge.ICoreWebView2WebResourceRequest, args *edge.ICoreWebView2WebResourceRequestedEventArgs) {
		uri, _ := req.GetUri()
		body, code, reason, typ := []byte{}, 404, "Not Found", "text/plain"
		if u := strings.SplitN(strings.TrimPrefix(uri, origin), "#", 2)[0]; u == "" || u == "index.html" {
			body, code, reason, typ = page, 200, "OK", "text/html; charset=utf-8"
		}
		if res, err := c.Environment().CreateWebResourceResponse(body, code, reason, "Content-Type: "+typ+"\r\nCache-Control: no-store"); err == nil {
			if len(body) > 0 { // go-webview2 1.0.23 verliert den Inhalt in CreateWebResourceResponse, deshalb getrennt setzen
				res.PutByteContent(body)
			}
			args.PutResponse(res)
			res.Release()
		}
	}
	started := false
	c.NavigationCompletedCallback = func(*edge.ICoreWebView2, *edge.ICoreWebView2NavigationCompletedEventArgs) {
		if report != "" && !started {
			started = true
			c.Eval(selftest)
		}
	}
	c.MessageCallback = func(m string, _ *edge.ICoreWebView2, _ *edge.ICoreWebView2WebMessageReceivedEventArgs) {
		if t, ok := strings.CutPrefix(m, "selftest:"); ok && report != "" {
			os.WriteFile(report, []byte(t), 0o600)
		}
	}
	c.SetGlobalPermission(edge.CoreWebView2PermissionStateAllow) // Mikrofon (OpenSounds), Zwischenablage: nur eigene, eingebettete Seite
	c.Embed(hwnd)
	c.SetBackgroundColour(0x16, 0x16, 0x17, 255)
	if s, err := c.GetSettings(); err == nil {
		s.PutIsStatusBarEnabled(false)
	}
	c.AddWebResourceRequestedFilter(origin+"*", edge.COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)
	web = c
	c.Resize()
	c.Navigate(origin)
	c.Focus()

	var m msg
	for int32(call(user32, "GetMessageW", uintptr(unsafe.Pointer(&m)), 0, 0, 0)) > 0 {
		call(user32, "TranslateMessage", uintptr(unsafe.Pointer(&m)))
		call(user32, "DispatchMessageW", uintptr(unsafe.Pointer(&m)))
	}
}
