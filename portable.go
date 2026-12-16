package main

import (
	"context"
	"fmt"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"runtime"
	"strconv"
	"strings"
	"time"
)

// Portable ward edition: all three local relays and embedded UI in one binary.
// Each bed has separate state. Only the designated local ward may embed care pages.
func runPortable(base int, noOpen bool) error {
	if base < 1024 || base > 65515 {
		return fmt.Errorf("invalid base port")
	}
	ports := []int{base, base + 10, base + 20}
	wardHost := "127.0.0.1:" + strconv.Itoa(base)
	wardOrigin := "http://" + wardHost
	portList := fmt.Sprintf("[%d,%d,%d]", ports[0], ports[1], ports[2])
	origins := fmt.Sprintf("http://127.0.0.1:%d http://127.0.0.1:%d http://127.0.0.1:%d", ports[0], ports[1], ports[2])
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt)
	defer cancel()
	root, err := fs.Sub(assets, "web")
	if err != nil {
		return err
	}
	static := http.FileServer(http.FS(root))
	listeners := make([]net.Listener, 0, 3)
	servers := make([]*http.Server, 0, 3)
	defer func() {
		for _, ln := range listeners {
			ln.Close()
		}
	}()
	for _, p := range ports {
		host := "127.0.0.1:" + strconv.Itoa(p)
		origin := "http://" + host
		ln, err := net.Listen("tcp4", host)
		if err != nil {
			return fmt.Errorf("port %d unavailable; close the other ABLE instance or use -ward-base <port>: %w", p, err)
		}
		listeners = append(listeners, ln)
		rly := relay([]string{origin + "/care.html"}, cancel)
		h := http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Host != host || !local(r) {
				http.Error(w, "Local access only", 403)
				return
			}
			if o := r.Header.Get("Origin"); o != "" && o != origin {
				http.Error(w, "Wrong origin", 403)
				return
			}
			w.Header().Set("Cache-Control", "no-store")
			w.Header().Set("Referrer-Policy", "no-referrer")
			w.Header().Set("X-Content-Type-Options", "nosniff")
			ancestors := "'none'"
			if r.URL.Path == "/care.html" {
				ancestors = wardOrigin
			} else {
				w.Header().Set("X-Frame-Options", "DENY")
			}
			w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: data:; worker-src 'self' blob:; connect-src 'self' blob: data:; frame-src "+origins+"; object-src 'none'; base-uri 'none'; frame-ancestors "+ancestors)
			if strings.HasPrefix(r.URL.Path, "/api/") {
				rly.api(w, r)
				return
			}
			if r.Method != "GET" && r.Method != "HEAD" {
				http.Error(w, "Method not allowed", 405)
				return
			}
			if r.URL.Path == "/licenses" {
				w.Header().Set("Content-Type", "text/plain; charset=utf-8")
				if r.Method == "GET" {
					for _, name := range []string{"LICENSE", "THIRD_PARTY_NOTICES.md", "MODEL_LICENSES.md", "notices/APACHE.txt", "notices/Go-LICENSE.txt", "notices/manrope-LICENSE.txt", "notices/Noto-LICENSE.txt", "notices/NOTICE.txt"} {
						b, err := assets.ReadFile(name)
						if err == nil {
							fmt.Fprintf(w, "\n=== %s ===\n%s\n", name, b)
						}
					}
				}
				return
			}
			// Replace only the fixed ward origin and bed ports, not protocol identifiers.
			switch r.URL.Path {
			case "/care.js", "/ward.html", "/", "/index.html":
				name := strings.TrimPrefix(r.URL.Path, "/")
				if name == "" {
					name = "index.html"
				}
				raw, e := fs.ReadFile(root, name)
				if e != nil {
					http.NotFound(w, r)
					return
				}
				s := string(raw)
				if name == "care.js" {
					s = strings.ReplaceAll(s, "127.0.0.1:8743", wardHost)
					w.Header().Set("Content-Type", "text/javascript; charset=utf-8")
				} else {
					s = strings.ReplaceAll(s, "[8743,8753,8763]", portList)
					s = strings.ReplaceAll(s, "Nayan AI", "ABLE")
					w.Header().Set("Content-Type", "text/html; charset=utf-8")
				}
				w.Header().Set("Content-Length", strconv.Itoa(len(s)))
				if r.Method == "GET" {
					fmt.Fprint(w, s)
				}
			default:
				static.ServeHTTP(w, r)
			}
		})
		servers = append(servers, &http.Server{Handler: h, ReadTimeout: 6 * time.Second, WriteTimeout: 15 * time.Second, IdleTimeout: 30 * time.Second})
	}
	for i, s := range servers {
		ln := listeners[i]
		go func() {
			if err := s.Serve(ln); err != nil && err != http.ErrServerClosed {
				log.Print(err)
				cancel()
			}
		}()
	}
	fmt.Println("ABLE | Adaptive Bridge for Language and Expression")
	fmt.Println("Local research prototype. Fictional data only. Not a medical device.")
	fmt.Println("Patient:", wardOrigin+"/")
	fmt.Println("Ward:   ", wardOrigin+"/ward.html")
	fmt.Println("Keep this window open. Press Ctrl+C to stop all three beds.")
	if !noOpen && runtime.GOOS == "windows" {
		for _, u := range []string{wardOrigin + "/", wardOrigin + "/ward.html"} {
			if err := exec.Command("rundll32.exe", "url.dll,FileProtocolHandler", u).Start(); err != nil {
				log.Print(err)
			}
		}
	}
	<-ctx.Done()
	for _, s := range servers {
		child, stop := context.WithTimeout(context.Background(), 3*time.Second)
		s.Shutdown(child)
		stop()
	}
	return nil
}
