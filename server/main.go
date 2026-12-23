// Pulse runs on the same origin as the Vite build. The publication directory
// is never a document root, including during local verification.
package main

import (
	"bytes"
	"context"
	"crypto/sha256"
	"crypto/subtle"
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"io/fs"
	"log"
	"mime"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed schema.sql
var schema string

type service struct {
	db     *pgxpool.Pool
	public *os.Root
}

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "8080"
	}
	url := os.Getenv("DATABASE_URL")
	if url == "" {
		log.Fatal("Set DATABASE_URL for the Pulse PostgreSQL database")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()
	db, err := pgxpool.New(ctx, url)
	if err != nil {
		log.Fatal("Invalid PostgreSQL configuration")
	}
	defer db.Close()
	if _, err = db.Exec(ctx, schema); err != nil {
		log.Fatal("Could not initialize Pulse tables. Check DATABASE_URL and database permissions.")
	}
	var root *os.Root
	if os.Getenv("ALPHA_API_ONLY") != "1" {
		root, err = os.OpenRoot("../site-next/dist")
		if err != nil {
			log.Fatal("Build site-next before starting the server")
		}
		defer root.Close()
	}
	bind := os.Getenv("PULSE_BIND_ADDR")
	if bind == "" {
		bind = "127.0.0.1"
	}
	if bind != "127.0.0.1" && bind != "0.0.0.0" {
		log.Fatal("PULSE_BIND_ADDR must be a loopback or all-interface IPv4 address")
	}
	if bind == "0.0.0.0" && (os.Getenv("PULSE_PUBLIC_ORIGINS") == "" || os.Getenv("PULSE_EDGE_SECRET") == "") {
		log.Fatal("Public listening requires PULSE_PUBLIC_ORIGINS and PULSE_EDGE_SECRET")
	}
	srv := http.Server{Addr: net.JoinHostPort(bind, port), Handler: &service{db, root},
		ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 10 * time.Second, WriteTimeout: 20 * time.Second, IdleTimeout: 60 * time.Second}
	listener, err := net.Listen("tcp4", srv.Addr)
	if err != nil {
		log.Fatal(err)
	}
	// The dev launcher reads the actual OS-assigned port after the schema is ready.
	fmt.Printf("Alpha listening on http://%s\n", listener.Addr())
	log.Fatal(srv.Serve(listener))
}

func respond(w http.ResponseWriter, status int, value any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(value)
}

func fail(w http.ResponseWriter, status int, message string) {
	respond(w, status, map[string]string{"error": message})
}

func decode(w http.ResponseWriter, r *http.Request, value any) bool {
	d := json.NewDecoder(http.MaxBytesReader(w, r.Body, 32<<10))
	d.DisallowUnknownFields()
	if d.Decode(value) != nil || d.Decode(new(any)) != io.EOF {
		fail(w, 400, "Invalid JSON request.")
		return false
	}
	return true
}

// Only a trusted Pages Function may set the public origin and client IP.
// Direct access to the Railway API is rejected when public origins are configured.
func authorizedOrigin(r *http.Request) (string, bool) {
	public := strings.TrimSpace(os.Getenv("PULSE_PUBLIC_ORIGINS"))
	if public == "" {
		host, _, err := net.SplitHostPort(r.Host)
		if err != nil {
			host = r.Host
		}
		if host != "localhost" && host != "127.0.0.1" {
			return "", false
		}
		scheme := "http://"
		if r.TLS != nil {
			scheme = "https://"
		}
		origin := scheme + r.Host
		return origin, r.Header.Get("Origin") == "" || r.Header.Get("Origin") == origin
	}

	secret := os.Getenv("PULSE_EDGE_SECRET")
	provided := r.Header.Get("X-Pulse-Edge-Secret")
	if len(secret) < 32 || len(provided) != len(secret) ||
		subtle.ConstantTimeCompare([]byte(provided), []byte(secret)) != 1 {
		return "", false
	}
	requested := r.Header.Get("X-Pulse-Public-Origin")
	if !strings.HasPrefix(requested, "https://") {
		return "", false
	}
	valid := false
	for _, candidate := range strings.Split(public, ",") {
		if strings.TrimSpace(candidate) == requested {
			valid = true
			break
		}
	}
	if !valid || (r.Header.Get("Origin") != "" && r.Header.Get("Origin") != requested) {
		return "", false
	}
	return requested, true
}

func clientIP(r *http.Request) string {
	if os.Getenv("PULSE_PUBLIC_ORIGINS") != "" {
		ip := net.ParseIP(r.Header.Get("X-Pulse-Client-IP"))
		if ip != nil {
			return ip.String()
		}
	}
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil {
		return host
	}
	return r.RemoteAddr
}

func (s *service) allow(w http.ResponseWriter, r *http.Request, key string, limit int) bool {
	digest := sha256.Sum256([]byte(key))
	var hits int
	err := s.db.QueryRow(r.Context(), `
      INSERT INTO pulse_limits(bucket) VALUES ($1)
      ON CONFLICT (bucket) DO UPDATE SET
        hits=CASE WHEN pulse_limits.until_at<=now() THEN 1 ELSE pulse_limits.hits+1 END,
        until_at=CASE WHEN pulse_limits.until_at<=now() THEN now()+interval '1 minute' ELSE pulse_limits.until_at END
      RETURNING hits`, digest[:]).Scan(&hits)
	if err != nil {
		fail(w, 503, "Data service unavailable.")
		return false
	}
	if hits > limit {
		w.Header().Set("Retry-After", "60")
		fail(w, 429, "Please wait a minute before trying again.")
		return false
	}
	return true
}

func (s *service) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "same-origin")
	w.Header().Set("X-Frame-Options", "DENY")
	path := r.URL.Path
	if !strings.HasPrefix(path, "/api/") {
		if s.public == nil {
			http.NotFound(w, r)
			return
		}
		s.static(w, r)
		return
	}
	w.Header().Set("Cache-Control", "private, no-store")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	_, authorized := authorizedOrigin(r)
	if !authorized {
		fail(w, 403, "Use the same site for account requests.")
		return
	}
	origin := r.Header.Get("Origin")
	if r.Method != http.MethodGet {
		typ, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type"))
		if origin == "" || typ != "application/json" {
			fail(w, 403, "Expected a same-origin JSON request.")
			return
		}
	}
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()
	r = r.WithContext(ctx)
	addr := clientIP(r)
	if !s.allow(w, r, "ip:"+addr, 180) {
		return
	}
	route := r.Method + " " + path
	if route == "POST /api/register" || route == "POST /api/login" {
		if s.allow(w, r, "auth:"+addr, 20) {
			s.authenticate(w, r)
		}
		return
	}
	s.account(w, r, route)
}

// Adapt dev-middleware.ts path validation to serve only public entry points
// and fingerprinted browser assets. Reject leftover snapshots and listings.
func (s *service) static(w http.ResponseWriter, r *http.Request) {
	if r.Method != "GET" && r.Method != "HEAD" {
		http.NotFound(w, r)
		return
	}
	name := strings.TrimPrefix(r.URL.Path, "/")
	var target string
	switch name {
	case "billing", "billing/", "billing/index.html":
		http.Redirect(w, r, "/contact/", http.StatusPermanentRedirect)
		return
	case "company", "company/", "company/index.html":
		target = "/alpha/"
	case "products", "products/", "products/index.html":
		target = "/pulse/"
	}
	if target != "" {
		if r.URL.RawQuery != "" {
			target += "?" + r.URL.RawQuery
		}
		http.Redirect(w, r, target, http.StatusPermanentRedirect)
		return
	}
	if name == "engineering" || name == "engineering/" {
		http.Redirect(w, r, "/technology/", 302)
		return
	}
	if strings.HasPrefix(name, "assets/") {
		switch filepath.Ext(name) {
		case ".mp4":
			w.Header().Set("Content-Type", "video/mp4")
		case ".ttf":
			w.Header().Set("Content-Type", "font/ttf")
		case ".js", ".css", ".woff2", ".woff", ".svg", ".png", ".jpg", ".webp", ".avif":
		default:
			http.NotFound(w, r)
			return
		}
		if strings.Count(name, "/") != 1 {
			http.NotFound(w, r)
			return
		}
	} else {
		if strings.HasSuffix(name, "/") || name == "" {
			name += "index.html"
		}
		if !strings.Contains(name, "/") && name != "index.html" {
			if _, err := s.public.Stat(name + "/index.html"); err == nil {
				target := r.URL.EscapedPath() + "/"
				if r.URL.RawQuery != "" {
					target += "?" + r.URL.RawQuery
				}
				http.Redirect(w, r, target, 302)
				return
			}
		}
		if name == "experiments/cinematic-hero/index.html" {
			// Colophon embeds this one locally built study.
			w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		} else if name != "index.html" && !(strings.Count(name, "/") == 1 && strings.HasSuffix(name, "/index.html")) {
			http.NotFound(w, r)
			return
		}
	}
	if !fs.ValidPath(name) || strings.ContainsAny(name, "\\%") {
		http.NotFound(w, r)
		return
	}
	file, err := s.public.Open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer file.Close()
	info, err := file.Stat()
	if err != nil || !info.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	// Only a same-origin service can enable the account links. Standalone
	// previews remain usable without attempting any account requests.
	if filepath.Ext(name) == ".html" {
		html, err := io.ReadAll(file)
		if err != nil {
			http.Error(w, "Page unavailable", 500)
			return
		}
		html = bytes.Replace(html, []byte("<head>"), []byte(`<head><meta name="pulse-service" content="same-origin">`), 1)
		w.Header().Set("Cache-Control", "no-cache")
		http.ServeContent(w, r, name, info.ModTime(), bytes.NewReader(html))
		return
	}
	http.ServeContent(w, r, name, info.ModTime(), file)
}
