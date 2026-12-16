// NAYAN demonstration relay. No persistent server-side messages or camera data.
package main

import (
	"bytes"
	"context"
	"crypto/rand"
	"embed"
	"encoding/hex"
	"encoding/json"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"math/big"
	"mime"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"regexp"
	"runtime"
	"slices"
	"strings"
	"sync"
	"time"
	"unicode/utf8"
)

//go:embed web LICENSE notices THIRD_PARTY_NOTICES.md MODEL_LICENSES.md
var assets embed.FS

type Device struct {
	ID           string `json:"id"`
	Role         string `json:"role"`
	Name         string `json:"name"`
	Online       bool   `json:"online"`
	seen, expiry time.Time
}
type Profile struct {
	Alias string `json:"alias"`
	Room  string `json:"room"`
	Bed   string `json:"bed"`
	Lang  string `json:"lang"`
	Mode  string `json:"mode"`
}
type Event struct {
	ID          string   `json:"id"`
	Role        string   `json:"role"`
	Name        string   `json:"name"`
	Type        string   `json:"type"`
	Text        string   `json:"text"`
	Translation string   `json:"translation,omitempty"`
	Lang        string   `json:"lang,omitempty"`
	ReplyTo     string   `json:"replyTo,omitempty"`
	Choices     []string `json:"choices,omitempty"`
	TS          int64    `json:"ts"`
	Delivered   bool     `json:"delivered"`
	DeliveredAt int64    `json:"deliveredAt,omitempty"`
	sender      string
}
type Relay struct {
	sync.Mutex
	devices map[string]*Device
	patient string
	code    string
	expires time.Time
	tries   int
	profile Profile
	events  []Event
	rev     int64
	urls    []string
	stop    func()
}

func id() string {
	b := make([]byte, 24)
	if _, err := rand.Read(b); err != nil {
		panic(err)
	}
	return hex.EncodeToString(b)
}
func relay(urls []string, stop func()) *Relay {
	t := id()
	return &Relay{devices: map[string]*Device{t: {ID: id(), Role: "patient", Name: "Patient"}}, patient: t, events: []Event{}, rev: 1, urls: urls, stop: stop}
}
func local(r *http.Request) bool {
	host, _, _ := net.SplitHostPort(r.Host)
	ip, _, _ := net.SplitHostPort(r.RemoteAddr)
	return net.ParseIP(ip).IsLoopback() && (host == "localhost" || net.ParseIP(host).IsLoopback())
}
func respond(w http.ResponseWriter, obj any) {
	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(obj)
}

type M = map[string]any

var validID = regexp.MustCompile("^[a-zA-Z0-9_-]{1,96}$")

func valid(e Event, patient bool) bool {
	if !validID.MatchString(e.ID) || (e.ReplyTo != "" && !validID.MatchString(e.ReplyTo)) || len(e.Choices) > 8 || utf8.RuneCountInString(e.Text) > 2048 || len(e.Lang) > 32 || len(e.Translation) > 8192 {
		return false
	}
	for _, c := range e.Choices {
		if utf8.RuneCountInString(c) > 128 {
			return false
		}
	}
	switch e.Type {
	case "confirm", "cancel":
		return patient
	case "ack", "close", "question":
		return !patient
	case "read", "message", "reopen":
		return true
	}
	return false
}
func (s *Relay) api(w http.ResponseWriter, r *http.Request) {
	fail := func(msg string, status int) { http.Error(w, msg, status) }
	if r.Method != "POST" || r.Header.Get("X-Nayan") != "1" || r.Header.Get("Content-Type") != "application/json" {
		fail("Use the NAYAN app", 403)
		return
	}
	if origin := r.Header.Get("Origin"); origin != "" && origin != "http://"+r.Host {
		fail("Wrong origin", 403)
		return
	}
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 65536))
	if err != nil || !json.Valid(body) {
		fail("Invalid request", 400)
		return
	}
	action := strings.TrimPrefix(r.URL.Path, "/api/")
	s.Lock()
	defer s.Unlock()
	now := time.Now()
	for t, d := range s.devices {
		if t != s.patient && now.After(d.expiry) {
			delete(s.devices, t)
			s.rev++
			continue
		}
		if d.Online && now.Sub(d.seen) > 6*time.Second {
			d.Online = false
			s.rev++
		}
	}
	switch action {
	case "ping":
		respond(w, M{"app": "NAYAN"})
		return
	case "local", "stop":
		if !local(r) {
			fail("Laptop access only", 403)
			return
		}
		if action == "stop" {
			respond(w, M{})
			s.stop()
			return
		}
		respond(w, M{"token": s.patient})
		return
	case "pair":
		var p struct{ Code, Name, Role string }
		json.Unmarshal(body, &p)
		if s.code == "" || now.After(s.expires) || s.tries >= 8 {
			fail("Generate a new code on the patient laptop.", 403)
			return
		}
		if p.Code != s.code {
			s.tries++
			fail("Incorrect pairing code.", 403)
			return
		}
		p.Name = strings.TrimSpace(p.Name)
		if (p.Role != "care" && p.Role != "family") || p.Name == "" || utf8.RuneCountInString(p.Name) > 48 || len(s.devices) > 16 {
			fail("Check role, device limit and name (1–48 characters).", 400)
			return
		}
		t := id()
		s.devices[t] = &Device{ID: id(), Role: p.Role, Name: p.Name, expiry: now.Add(8 * time.Hour)}
		s.code = ""
		s.rev++
		respond(w, M{"token": t})
		return
	}
	token := strings.TrimPrefix(r.Header.Get("Authorization"), "Bearer ")
	d := s.devices[token]
	patient := token == s.patient
	if d == nil || (patient && !local(r)) {
		fail("Pair again.", 401)
		return
	}
	switch action {
	case "state":
		var req struct{ Revision int64 }
		json.Unmarshal(body, &req)
		d.seen = now
		if !d.Online {
			d.Online = true
			s.rev++
		}
		if req.Revision == s.rev {
			respond(w, M{"revision": s.rev})
			return
		}
		list := []*Device{s.devices[s.patient]}
		for _, v := range s.devices {
			if v.Role != "patient" {
				list = append(list, v)
			}
		}
		respond(w, M{"revision": s.rev, "events": s.events, "profile": s.profile, "devices": list})
		return
	case "send":
		var e Event
		if json.Unmarshal(body, &e) != nil || !valid(e, patient) {
			fail("Check message type, length or ID.", 400)
			return
		}
		found := e.ReplyTo == ""
		for _, old := range s.events {
			if old.ID == e.ID {
				if old.sender != d.ID || old.Text != e.Text || old.Type != e.Type || old.ReplyTo != e.ReplyTo || old.Translation != e.Translation || old.Lang != e.Lang || !slices.Equal(old.Choices, e.Choices) {
					fail("ID conflict", 409)
					return
				}
				respond(w, old)
				return
			}
			if old.ID == e.ReplyTo {
				found = true
			}
		}
		if !found {
			fail("Original message no longer available.", 409)
			return
		}
		if len(s.events) >= 500 {
			fail("Session full. Clear history on the laptop.", 409)
			return
		}
		e.TS = now.UnixMilli()
		e.Role = d.Role
		e.Name = d.Name
		e.sender = d.ID
		e.Delivered = false
		e.DeliveredAt = 0
		s.events = append(s.events, e)
		s.rev++
		respond(w, e)
		return
	case "received":
		var a struct{ IDs []string }
		json.Unmarshal(body, &a)
		set := map[string]bool{}
		for _, v := range a.IDs {
			set[v] = true
		}
		for i, e := range s.events {
			if !e.Delivered && set[e.ID] && (e.Role == "patient") != patient {
				s.events[i].Delivered = true
				s.events[i].DeliveredAt = now.UnixMilli()
				s.rev++
			}
		}
	case "logout":
		if !patient {
			delete(s.devices, token)
			s.rev++
		}
	default:
		if !patient {
			fail("Patient laptop only", 403)
			return
		}
		switch action {
		case "code":
			n, err := rand.Int(rand.Reader, big.NewInt(1000000))
			if err != nil {
				fail("Random source unavailable", 500)
				return
			}
			s.code = fmt.Sprintf("%06d", n.Int64())
			s.expires = now.Add(3 * time.Minute)
			s.tries = 0
			respond(w, M{"code": s.code, "expires": s.expires.UnixMilli(), "urls": s.urls})
			return
		case "revoke":
			var a struct{ ID string }
			json.Unmarshal(body, &a)
			for t, v := range s.devices {
				if v.ID == a.ID && t != s.patient {
					delete(s.devices, t)
					s.rev++
				}
			}
		case "clear":
			s.events = []Event{}
			s.rev++
		case "profile":
			var p Profile
			if json.Unmarshal(body, &p) != nil || len(body) > 2048 {
				fail("Invalid profile", 400)
				return
			}
			if s.profile.Alias != "" && s.profile.Alias != p.Alias {
				s.events = []Event{}
				s.code = ""
				s.devices = map[string]*Device{s.patient: d}
			}
			if p != s.profile {
				s.profile = p
				d.Name = p.Alias
				s.rev++
			}
		default:
			fail("Unknown endpoint", 404)
			return
		}
	}
	respond(w, M{})
}

func (s *Relay) handler() http.Handler {
	root, _ := fs.Sub(assets, "web")
	static := http.FileServer(http.FS(root))
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Referrer-Policy", "no-referrer")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'")
		host, _, _ := net.SplitHostPort(r.Host)
		addr, _, _ := net.SplitHostPort(r.RemoteAddr)
		if !local(r) && (!net.ParseIP(host).IsPrivate() || (!net.ParseIP(addr).IsPrivate() && !net.ParseIP(addr).IsLoopback())) {
			http.Error(w, "Private network only", 403)
			return
		}
		if strings.HasPrefix(r.URL.Path, "/api/") {
			s.api(w, r)
			return
		}
		if !local(r) && (r.URL.Path == "/" || r.URL.Path == "/index.html") {
			http.Redirect(w, r, "/care.html", 302)
			return
		}
		static.ServeHTTP(w, r)
	})
}
func main() {
	// Windows MIME associations vary by system. Modules and WebAssembly require exact types.
	for ext, typ := range map[string]string{".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm", ".css": "text/css", ".woff2": "font/woff2", ".mp3": "audio/mpeg"} {
		mime.AddExtensionType(ext, typ)
	}

	port := flag.String("port", "8742", "Local port")
	stop := flag.Bool("stop", false, "Stop local server")
	check := flag.Bool("check", false, "Verify embedded files")
	headless := flag.Bool("no-open", false, "Don't open browser")
	portable := flag.Bool("portable", strings.HasPrefix(strings.ToLower(os.Args[0][strings.LastIndexAny(os.Args[0], "/\\")+1:]), "able"), "Start standalone three-bed ABLE edition")
	wardBase := flag.Int("ward-base", 8843, "Standalone ward base port")
	flag.Parse()
	base := "http://127.0.0.1:" + *port + "/"
	if *stop {
		r, _ := http.NewRequest("POST", base+"api/stop", bytes.NewBufferString("{}"))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("X-Nayan", "1")
		c := http.Client{Timeout: 3 * time.Second}
		res, err := c.Do(r)
		if err != nil || res.StatusCode != 200 {
			log.Fatal("Server unavailable.")
		}
		res.Body.Close()
		return
	}
	for _, name := range []string{"web/index.html", "web/studio.js", "web/art.png", "web/manrope.woff2", "web/net.js", "web/care.html", "web/vision.js", "web/patient.js", "web/board.js", "web/speech.js", "web/input.js", "web/patient.css", "web/care.js", "web/care.css", "web/fonts/naskh.css", "web/vision/vision_bundle.mjs", "web/vision/face_landmarker.task", "web/vision/wasm/vision_wasm_internal.wasm", "web/vision/wasm/vision_wasm_nosimd_internal.wasm", "web/vision/wasm/vision_wasm_internal.js", "web/vision/wasm/vision_wasm_nosimd_internal.js"} {
		b, err := assets.ReadFile(name)
		if err != nil || len(b) == 0 {
			if *check {
				log.Fatal("Missing component: ", name)
			}
			log.Println("Missing component: ", name)
		}
	}
	if *check {
		fmt.Println("Core web files present. Check devices and installed local voices in the browser.")
		return
	}
	if *portable {
		if err := runPortable(*wardBase, *headless); err != nil {
			log.Print(err)
			if runtime.GOOS == "windows" && !*headless {
				fmt.Println("Press Enter to close.")
				fmt.Scanln()
			}
			os.Exit(1)
		}
		return
	}
	urls := []string{}
	addresses, _ := net.InterfaceAddrs()
	for _, a := range addresses {
		if v, ok := a.(*net.IPNet); ok && v.IP.To4() != nil && v.IP.IsPrivate() {
			urls = append(urls, "http://"+v.IP.String()+":"+*port+"/care.html")
		}
	}
	urls = append(urls, base+"care.html")
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	srv := &http.Server{Handler: relay(urls, cancel).handler(), ReadTimeout: 6 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 30 * time.Second}
	ln, err := net.Listen("tcp4", "127.0.0.1:"+*port)
	if err != nil {
		log.Fatal("Port unavailable. Check for an existing NAYAN window. ", err)
	}
	fmt.Println("NAYAN AI | Research prototype • fictional data only. Use an isolated, trusted private Wi-Fi network. LAN uses HTTP.")
	fmt.Println("Patient:", base)
	fmt.Println("Care:", urls)
	fmt.Println("Keep this window open. Press Ctrl+C to end.")
	if runtime.GOOS == "windows" && !*headless {
		exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", base).Start()
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		<-ctx.Done()
		child, closeCtx := context.WithTimeout(context.Background(), 3*time.Second)
		defer closeCtx()
		srv.Shutdown(child)
	}()
	if err := srv.Serve(ln); err != http.ErrServerClosed {
		log.Fatal(err)
	}
	<-done
}
