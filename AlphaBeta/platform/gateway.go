package platform

import (
	"bytes"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"embed"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"golang.org/x/crypto/argon2"
	"html/template"
	"log"
	"net"
	"net/http"
	"net/http/httputil"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"
)

const (
	argonMemory  = 19456
	argonTime    = 2
	argonThreads = 1
	argonKeyLen  = 32
	argonSaltLen = 16
	dummyArgon2  = "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
)

var (
	legacySHA256 = regexp.MustCompile(`^[0-9a-fA-F]{64}$`)
	argonSlots   = make(chan struct{}, 2)
)

func deriveArgon2id(input, salt []byte, memory, iterations uint32, threads uint8, keyLen uint32) []byte {
	argonSlots <- struct{}{}
	defer func() { <-argonSlots }()
	return argon2.IDKey(input, salt, iterations, memory, threads, keyLen)
}

func formatArgon2id(prefix string, input []byte) (string, error) {
	salt := make([]byte, argonSaltLen)
	if _, err := rand.Read(salt); err != nil {
		return "", err
	}
	sum := deriveArgon2id(input, salt, argonMemory, argonTime, argonThreads, argonKeyLen)
	return fmt.Sprintf("%s$v=%d$m=%d,t=%d,p=%d$%s$%s",
		prefix, argon2.Version, argonMemory, argonTime, argonThreads,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(sum)), nil
}

// HashPassword hashes a plaintext password with salted Argon2id.
func HashPassword(password string) (string, error) {
	if password == "" || len(password) > 1024 {
		return "", errors.New("password must be between 1 and 1024 bytes")
	}
	return formatArgon2id("$argon2id", []byte(password))
}

func hashLegacySHA256(digestHex string) (string, error) {
	if !legacySHA256.MatchString(digestHex) {
		return "", errors.New("invalid legacy SHA-256 digest")
	}
	return formatArgon2id("$argon2id-sha256", []byte(strings.ToLower(digestHex)))
}

type parsedArgon2id struct {
	legacySHA256 bool
	memory       uint32
	iterations   uint32
	threads      uint8
	salt, digest []byte
}

func parseArgon2id(stored string) (parsedArgon2id, bool) {
	var p parsedArgon2id
	parts := strings.Split(stored, "$")
	if len(parts) != 6 || parts[0] != "" {
		return p, false
	}
	switch parts[1] {
	case "argon2id":
	case "argon2id-sha256":
		p.legacySHA256 = true
	default:
		return p, false
	}
	var version int
	if _, err := fmt.Sscanf(parts[2], "v=%d", &version); err != nil || version != argon2.Version {
		return p, false
	}
	var threads int
	if _, err := fmt.Sscanf(parts[3], "m=%d,t=%d,p=%d", &p.memory, &p.iterations, &threads); err != nil {
		return p, false
	}
	if p.memory < 8192 || p.memory > 131072 || p.iterations < 1 || p.iterations > 10 || threads < 1 || threads > 4 {
		return p, false
	}
	p.threads = uint8(threads)
	salt, err := base64.RawStdEncoding.DecodeString(parts[4])
	if err != nil || len(salt) < 8 || len(salt) > 64 {
		return p, false
	}
	digest, err := base64.RawStdEncoding.DecodeString(parts[5])
	if err != nil || len(digest) < 16 || len(digest) > 64 {
		return p, false
	}
	p.salt, p.digest = salt, digest
	return p, true
}

func verifyPassword(stored, password string) bool {
	if len(password) == 0 || len(password) > 1024 {
		return false
	}
	parsed, ok := parseArgon2id(stored)
	if !ok {
		parsed, _ = parseArgon2id(dummyArgon2)
	}
	input := []byte(password)
	if parsed.legacySHA256 {
		sum := sha256.Sum256(input)
		input = []byte(hex.EncodeToString(sum[:]))
	}
	derived := deriveArgon2id(input, parsed.salt, parsed.memory, parsed.iterations, parsed.threads, uint32(len(parsed.digest)))
	return ok && subtle.ConstantTimeCompare(derived, parsed.digest) == 1
}

// MigrateGatewayUsers upgrades legacy unsalted SHA-256 user hashes in gateway.json to salted Argon2id.
func MigrateGatewayUsers(filename string) (int, error) {
	rawDoc, err := os.ReadFile(filename)
	if err != nil {
		return 0, err
	}
	var doc map[string]json.RawMessage
	if err = json.Unmarshal(rawDoc, &doc); err != nil {
		return 0, err
	}
	rawUsers, ok := doc["Users"]
	if !ok {
		return 0, errors.New("gateway configuration missing Users")
	}
	var users map[string]string
	if err = json.Unmarshal(rawUsers, &users); err != nil || len(users) == 0 {
		return 0, errors.New("gateway Users must be a non-empty object")
	}
	migrated := 0
	for user, hash := range users {
		if user == "" {
			return 0, errors.New("gateway Users contains an empty account name")
		}
		if _, ok := parseArgon2id(hash); ok {
			continue
		}
		if !legacySHA256.MatchString(hash) {
			return 0, fmt.Errorf("user %q has an unsupported password hash format", user)
		}
		wrapped, err := hashLegacySHA256(hash)
		if err != nil {
			return 0, err
		}
		users[user] = wrapped
		migrated++
	}
	if migrated == 0 {
		return 0, nil
	}
	updatedUsers, err := json.Marshal(users)
	if err != nil {
		return 0, err
	}
	doc["Users"] = updatedUsers
	out, err := json.MarshalIndent(doc, "", "  ")
	if err != nil {
		return 0, err
	}
	out = append(out, '\n')
	tmp, err := os.CreateTemp(filepath.Dir(filename), ".gateway-migrate-*")
	if err != nil {
		return 0, err
	}
	tmpName := tmp.Name()
	cleanup := true
	defer func() {
		if cleanup {
			os.Remove(tmpName)
		}
	}()
	if err = tmp.Chmod(0600); err != nil {
		tmp.Close()
		return 0, err
	}
	if _, err = tmp.Write(out); err != nil {
		tmp.Close()
		return 0, err
	}
	if err = tmp.Sync(); err != nil {
		tmp.Close()
		return 0, err
	}
	if err = tmp.Close(); err != nil {
		return 0, err
	}
	if err = os.Rename(tmpName, filename); err != nil {
		return 0, err
	}
	cleanup = false
	return migrated, nil
}

//go:embed ui/*
var shell embed.FS

var marketingPage = template.Must(template.ParseFS(shell, "ui/marketing.html"))
var publicTitles = map[string]string{"/": "Website Builder", "/credits": "Credits", "/accessibility": "Accessibility", "/terms": "Terms and conditions", "/privacy": "Privacy", "/cookies": "Cookies and browser storage", "/sitemap": "Sitemap", "/404": "Page not found"}

// renderHTML executes the template completely before writing, so a template failure is a clean 500 and never a truncated 200 page.
func renderHTML(w http.ResponseWriter, t *template.Template, status int, data any) {
	var page bytes.Buffer
	if err := t.Execute(&page, data); err != nil {
		log.Print(err)
		writeJSON(w, 500, map[string]string{"error": "internal service error"})
		return
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	w.Write(page.Bytes())
}
func signature(key, text string) string {
	mac := hmac.New(sha256.New, []byte(key))
	mac.Write([]byte(text))
	return hex.EncodeToString(mac.Sum(nil))
}

const (
	loginWindow       = 5 * time.Minute
	maxFailsPerPair   = 5
	maxFailsPerIP     = 10
	maxFailsPerUser   = 20
	maxLimiterEntries = 4096
	maxRevokedEntries = 8192
)

type loginBucket struct {
	fails   int
	resetAt time.Time
}

type loginLimiter struct {
	mu      sync.Mutex
	now     func() time.Time
	entries map[string]loginBucket
}

func newLoginLimiter(now func() time.Time) *loginLimiter {
	return &loginLimiter{now: now, entries: map[string]loginBucket{}}
}

func clientIP(r *http.Request) string {
	host, _, err := net.SplitHostPort(r.RemoteAddr)
	if err == nil && host != "" {
		return host
	}
	return r.RemoteAddr
}

func (l *loginLimiter) pruneLocked(now time.Time) {
	for k, b := range l.entries {
		if !now.Before(b.resetAt) {
			delete(l.entries, k)
		}
	}
	for len(l.entries) >= maxLimiterEntries {
		var oldestKey string
		var oldestAt time.Time
		for k, b := range l.entries {
			if oldestKey == "" || b.resetAt.Before(oldestAt) {
				oldestKey, oldestAt = k, b.resetAt
			}
		}
		if oldestKey == "" {
			break
		}
		delete(l.entries, oldestKey)
	}
}

func (l *loginLimiter) bucketKeys(ip, user string) [3]struct {
	key   string
	limit int
} {
	return [3]struct {
		key   string
		limit int
	}{
		{"pair:" + ip + "\x00" + user, maxFailsPerPair},
		{"ip:" + ip, maxFailsPerIP},
		{"user:" + user, maxFailsPerUser},
	}
}

func (l *loginLimiter) allow(ip, user string) (bool, time.Duration) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	var wait time.Duration
	for _, spec := range l.bucketKeys(ip, user) {
		b, ok := l.entries[spec.key]
		if !ok || !now.Before(b.resetAt) {
			continue
		}
		if b.fails >= spec.limit {
			if rem := b.resetAt.Sub(now); rem > wait {
				wait = rem
			}
		}
	}
	return wait == 0, wait
}

func (l *loginLimiter) fail(ip, user string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	now := l.now()
	for _, spec := range l.bucketKeys(ip, user) {
		b, ok := l.entries[spec.key]
		if !ok || !now.Before(b.resetAt) {
			if len(l.entries) >= maxLimiterEntries {
				l.pruneLocked(now)
			}
			b = loginBucket{resetAt: now.Add(loginWindow)}
		}
		b.fails++
		l.entries[spec.key] = b
	}
}

func (l *loginLimiter) reset(ip, user string) {
	l.mu.Lock()
	defer l.mu.Unlock()
	delete(l.entries, "pair:"+ip+"\x00"+user)
	delete(l.entries, "ip:"+ip)
}

type sessionStore struct {
	mu            sync.Mutex
	now           func() time.Time
	revoked       map[string]int64
	revokedBefore map[string]int64
}

func newSessionStore(now func() time.Time) *sessionStore {
	return &sessionStore{now: now, revoked: map[string]int64{}, revokedBefore: map[string]int64{}}
}

func (s *sessionStore) revoke(sid string, exp int64) {
	if sid == "" {
		return
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	now := s.now().Unix()
	if exp <= now {
		return
	}
	if len(s.revoked) >= maxRevokedEntries {
		for k, e := range s.revoked {
			if e <= now {
				delete(s.revoked, k)
			}
		}
		for len(s.revoked) >= maxRevokedEntries {
			var oldestKey string
			var oldestExp int64
			for k, e := range s.revoked {
				if oldestKey == "" || e < oldestExp {
					oldestKey, oldestExp = k, e
				}
			}
			if oldestKey == "" {
				break
			}
			delete(s.revoked, oldestKey)
		}
	}
	s.revoked[sid] = exp
}

func (s *sessionStore) revokeUser(user string) {
	s.mu.Lock()
	defer s.mu.Unlock()
	s.revokedBefore[user] = s.now().UnixNano()
}

func (s *sessionStore) isRevoked(user string, iat int64, sid string) bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if minIat, ok := s.revokedBefore[user]; ok && iat <= minIat {
		return true
	}
	if exp, ok := s.revoked[sid]; ok {
		if exp <= s.now().Unix() {
			delete(s.revoked, sid)
			return false
		}
		return true
	}
	return false
}

func newSessionID() (string, error) {
	var b [16]byte
	if _, err := rand.Read(b[:]); err != nil {
		return "", err
	}
	return hex.EncodeToString(b[:]), nil
}

func parseSession(r *http.Request, c Config, sessions *sessionStore, now time.Time) (user string, iat int64, exp int64, sid string, ok bool) {
	cookie, err := r.Cookie("alphabeta_session")
	if err != nil {
		return "", 0, 0, "", false
	}
	parts := strings.Split(cookie.Value, ".")
	if len(parts) != 5 {
		return "", 0, 0, "", false
	}
	user, iatStr, expStr, sid, sig := parts[0], parts[1], parts[2], parts[3], parts[4]
	if _, exists := c.Users[user]; !exists || len(sid) < 16 {
		return "", 0, 0, "", false
	}
	payload := user + "." + iatStr + "." + expStr + "." + sid
	if !matches(sig, signature(c.SessionKey, payload)) {
		return "", 0, 0, "", false
	}
	iat, err = strconv.ParseInt(iatStr, 36, 64)
	if err != nil || iat > now.Add(time.Minute).UnixNano() {
		return "", 0, 0, "", false
	}
	exp, err = strconv.ParseInt(expStr, 10, 64)
	if err != nil || exp <= now.Unix() {
		return "", 0, 0, "", false
	}
	if sessions != nil && sessions.isRevoked(user, iat, sid) {
		return "", 0, 0, "", false
	}
	return user, iat, exp, sid, true
}

func upstream(raw, key string, ident func(*http.Request) string, timeout time.Duration) (http.Handler, error) {
	dst, err := url.Parse(raw)
	if err != nil || (dst.Scheme != "http" && dst.Scheme != "https") || dst.Host == "" || len(key) < 32 {
		return nil, errors.New("missing upstream configuration")
	}
	return &httputil.ReverseProxy{
		Rewrite: func(p *httputil.ProxyRequest) {
			p.SetURL(dst)
			p.Out.Header = make(http.Header)
			p.Out.Header.Set("Authorization", "Bearer "+key)
			if t := p.In.Header.Get("Content-Type"); t != "" {
				p.Out.Header.Set("Content-Type", t)
			}
			if ident == nil {
				p.Out.Header.Set("Origin", p.In.Header.Get("Origin"))
			}
			if ident != nil {
				p.Out.Header.Set("X-Project-Owner", ident(p.In))
			}
		},
		Transport: &http.Transport{MaxConnsPerHost: 64, MaxIdleConnsPerHost: 16, IdleConnTimeout: 30 * time.Second, ResponseHeaderTimeout: timeout},
		ErrorHandler: func(w http.ResponseWriter, r *http.Request, err error) {
			writeJSON(w, 503, map[string]string{"error": "service unavailable"})
		},
	}, nil
}
func gateway(c Config) (http.Handler, error) {
	h, _, err := gatewayWithClock(c, time.Now)
	return h, err
}
func gatewayWithClock(c Config, now func() time.Time) (http.Handler, *sessionStore, error) {
	app, err := url.Parse(c.AppOrigin)
	if err != nil {
		return nil, nil, err
	}
	site, err := url.Parse(c.SiteOrigin)
	if err != nil {
		return nil, nil, err
	}
	if (app.Scheme != "http" && app.Scheme != "https") || (site.Scheme != "http" && site.Scheme != "https") ||
		app.Host == "" || site.Host == "" || app.Host == site.Host || len(c.SessionKey) < 32 || len(c.Users) == 0 {
		return nil, nil, errors.New("missing origins or identity configuration")
	}
	for user, hash := range c.Users {
		if user == "" || strings.Contains(user, ".") {
			return nil, nil, errors.New("invalid account name in Users configuration")
		}
		if _, ok := parseArgon2id(hash); !ok {
			return nil, nil, fmt.Errorf("account %q requires an Argon2id password hash; run alphabeta migrate-users", user)
		}
	}
	sessions := newSessionStore(now)
	limiter := newLoginLimiter(now)
	ident := func(r *http.Request) string {
		user, _, _, _, ok := parseSession(r, c, sessions, now())
		if !ok {
			return ""
		}
		return user
	}
	core, err := upstream(c.CoreURL, c.GatewayKey, ident, 5*time.Second)
	if err != nil {
		return nil, nil, err
	}
	redesignProxy, err := upstream(c.CoreURL, c.GatewayKey, ident, 59*time.Second)
	if err != nil {
		return nil, nil, err
	}
	public, err := upstream(c.CoreURL, c.GatewayKey, nil, 5*time.Second)
	if err != nil {
		return nil, nil, err
	}
	assets, err := upstream(c.RendererURL, c.RendererKey, nil, 5*time.Second)
	if err != nil {
		return nil, nil, err
	}
	ui := http.NewServeMux()
	file := func(name, kind string) http.HandlerFunc {
		return func(w http.ResponseWriter, r *http.Request) {
			data, err := shell.ReadFile("ui/" + name)
			if err != nil {
				log.Print(err)
				writeJSON(w, 500, map[string]string{"error": "internal service error"})
				return
			}
			w.Header().Set("Content-Type", kind)
			w.Write(data)
		}
	}
	ui.HandleFunc("GET /{$}", func(w http.ResponseWriter, r *http.Request) {
		name := "login.html"
		if ident(r) != "" {
			name = "dashboard.html"
		}
		file(name, "text/html; charset=utf-8")(w, r)
	})
	ui.HandleFunc("GET /login", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Cache-Control", "no-store")
		if ident(r) != "" {
			http.Redirect(w, r, "/", http.StatusSeeOther)
			return
		}
		file("login.html", "text/html; charset=utf-8")(w, r)
	})
	ui.HandleFunc("GET /material-symbols-toolbar.woff2", file("material-symbols-toolbar.woff2", "font/woff2"))
	ui.HandleFunc("GET /material-symbols-toolbar.ttf", file("material-symbols-toolbar.ttf", "font/ttf"))
	ui.HandleFunc("GET /builder-previews.webp", file("builder-previews.webp", "image/webp"))
	ui.HandleFunc("GET /chiavari-r6.webp", file("chiavari-r6.webp", "image/webp"))
	ui.HandleFunc("GET /automotive-preview.webp", file("automotive-preview.webp", "image/webp"))
	ui.HandleFunc("GET /brand.css", file("brand.css", "text/css"))
	ui.HandleFunc("GET /brand.js", file("brand.js", "application/javascript"))
	ui.HandleFunc("GET /app.css", file("app.css", "text/css"))
	ui.HandleFunc("GET /app.js", file("app.js", "application/javascript"))
	ui.Handle("POST /login", endpoint(func(w http.ResponseWriter, r *http.Request) error {
		if err := r.ParseForm(); err != nil {
			return problem(400, "invalid sign-in")
		}
		user := r.PostForm.Get("user")
		ip := clientIP(r)
		if allowed, wait := limiter.allow(ip, user); !allowed {
			sec := int(wait.Seconds())
			if wait%time.Second != 0 || sec < 1 {
				sec++
			}
			w.Header().Set("Retry-After", strconv.Itoa(sec))
			w.Header().Set("Cache-Control", "no-store")
			if strings.Contains(r.Header.Get("Accept"), "text/html") {
				data, err := shell.ReadFile("ui/login.html")
				if err != nil {
					return err
				}
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				w.WriteHeader(http.StatusTooManyRequests)
				body := bytes.Replace(data, []byte(`id="login-error" hidden`), []byte(`id="login-error"`), 1)
				body = bytes.Replace(body, []byte("The account or password was incorrect. Try again."), []byte("Too many sign-in attempts. Try again later."), 1)
				w.Write(body)
				return nil
			}
			return problem(429, "too many sign-in attempts; try again later")
		}
		if !verifyPassword(c.Users[user], r.PostForm.Get("password")) {
			limiter.fail(ip, user)
			if strings.Contains(r.Header.Get("Accept"), "text/html") {
				data, err := shell.ReadFile("ui/login.html")
				if err != nil {
					return err
				}
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				w.Header().Set("Cache-Control", "no-store")
				w.WriteHeader(http.StatusUnauthorized)
				w.Write(bytes.Replace(data, []byte(`id="login-error" hidden`), []byte(`id="login-error"`), 1))
				return nil
			}
			return problem(401, "invalid credentials")
		}
		limiter.reset(ip, user)
		sid, err := newSessionID()
		if err != nil {
			return err
		}
		issuedAt := now()
		exp := issuedAt.Add(8 * time.Hour).Unix()
		payload := user + "." + strconv.FormatInt(issuedAt.UnixNano(), 36) + "." + strconv.FormatInt(exp, 10) + "." + sid
		http.SetCookie(w, &http.Cookie{Name: "alphabeta_session", Value: payload + "." + signature(c.SessionKey, payload), Path: "/", HttpOnly: true, Secure: app.Scheme == "https", SameSite: http.SameSiteStrictMode, MaxAge: 28800})
		http.Redirect(w, r, "/", 303)
		return nil
	}))
	ui.HandleFunc("POST /logout", func(w http.ResponseWriter, r *http.Request) {
		if _, _, exp, sid, ok := parseSession(r, c, sessions, now()); ok {
			sessions.revoke(sid, exp)
		}
		http.SetCookie(w, &http.Cookie{Name: "alphabeta_session", Path: "/", MaxAge: -1, HttpOnly: true, Secure: app.Scheme == "https", SameSite: http.SameSiteStrictMode})
		http.Redirect(w, r, "/", 303)
	})
	auth := endpoint(func(w http.ResponseWriter, r *http.Request) error {
		if ident(r) == "" {
			return problem(401, "sign in required")
		}
		if r.Method == "POST" && r.URL.Path == "/api/projects/redesign" {
			_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(60 * time.Second))
			redesignProxy.ServeHTTP(w, r)
		} else {
			core.ServeHTTP(w, r)
		}
		return nil
	})
	if c.EditorURL == "" && c.EditorKey != "" {
		return nil, nil, errors.New("missing editor configuration: EditorKey is set without EditorURL")
	}
	if c.EditorURL != "" {
		ed, err := upstream(c.EditorURL, c.EditorKey, ident, 5*time.Second)
		if err != nil {
			return nil, nil, err
		}
		for _, route := range []string{"GET /editor/{id}", "GET /editor.js", "GET /partner-logo-worker.js", "GET /editor.css", "GET /sections.json"} {
			ui.Handle(route, endpoint(func(w http.ResponseWriter, r *http.Request) error {
				if ident(r) == "" {
					http.Redirect(w, r, "/", 303)
					return nil
				}
				ed.ServeHTTP(w, r)
				return nil
			}))
		}
	}
	ui.Handle("/api/projects", auth)
	ui.Handle("/api/projects/", auth)
	ui.Handle("GET /preview/{id}/{file...}", auth)
	ui.HandleFunc("GET /site-link/{id}", func(w http.ResponseWriter, r *http.Request) {
		http.Redirect(w, r, c.SiteOrigin+"/s/"+url.PathEscape(r.PathValue("id"))+"/", 302)
	})
	pub := http.NewServeMux()
	pub.Handle("GET /sitemap.xml", public)
	pub.HandleFunc("GET /robots.txt", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "text/plain")
		w.Write([]byte("User-agent: *\nAllow: /\nSitemap: " + c.SiteOrigin + "/sitemap.xml\n"))
	})
	pub.Handle("POST /s/{id}/requests", public)
	pub.Handle("OPTIONS /s/{id}/requests", public)
	pub.Handle("GET /s/{id}/{file...}", public)
	renderPublic := func(w http.ResponseWriter, path, title, prompt string, status int) {
		license := ""
		if path == "/credits" {
			data, err := themeFiles.ReadFile("wp/Phosphor-LICENSE.txt")
			if err != nil {
				log.Print(err)
				writeJSON(w, 500, map[string]string{"error": "internal service error"})
				return
			}
			license = string(data)
		}
		renderHTML(w, marketingPage, status, map[string]string{"Site": c.SiteOrigin, "App": c.AppOrigin, "Path": path, "Title": title, "Prompt": prompt, "License": license})
	}
	pub.HandleFunc("GET /brand.css", file("brand.css", "text/css"))
	for _, mux := range []*http.ServeMux{ui, pub} {
		mux.HandleFunc("GET /marketing.css", file("marketing.css", "text/css"))
	}
	pub.HandleFunc("GET /licenses/material-symbols.txt", file("material-symbols-LICENSE.txt", "text/plain; charset=utf-8"))
	for path, title := range publicTitles {
		route := "GET " + path
		if path == "/" {
			route = "GET /{$}"
		} else if path != "/404" {
			ui.HandleFunc(route, func(w http.ResponseWriter, r *http.Request) { http.Redirect(w, r, c.SiteOrigin+path, 302) })
		}
		pub.HandleFunc(route, func(w http.ResponseWriter, r *http.Request) {
			if path == "/" {
				w.Header().Set("Referrer-Policy", "strict-origin-when-cross-origin")
				w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action "+c.AppOrigin)
			}
			status := 200
			if path == "/404" {
				status = 404
			}
			renderPublic(w, path, title, "", status)
		})
	}
	for _, mux := range []*http.ServeMux{ui, pub} {
		mux.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { renderPublic(w, "/404", publicTitles["/404"], "", 404) })
	}
	ui.Handle("POST /start", endpoint(func(w http.ResponseWriter, r *http.Request) error {
		w.Header().Set("Cache-Control", "no-store")
		r.Body = http.MaxBytesReader(w, r.Body, 64000)
		if err := r.ParseForm(); err != nil {
			return problem(400, "invalid website brief")
		}
		prompt := strings.TrimSpace(r.PostForm.Get("prompt"))
		if len(prompt) < 12 || len(prompt) > 5000 {
			return problem(422, "Use a website brief between 12 and 5000 bytes.")
		}
		renderPublic(w, "/start", "Your website brief", prompt, 200)
		return nil
	}))
	pub.HandleFunc("GET /platform-sitemap.xml", func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/xml")
		var body strings.Builder
		body.WriteString(`<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`)
		for _, path := range []string{"/", "/credits", "/terms", "/privacy", "/cookies", "/accessibility", "/sitemap"} {
			body.WriteString("<url><loc>" + template.HTMLEscapeString(c.SiteOrigin+path) + "</loc></url>")
		}
		w.Write([]byte(body.String() + "</urlset>"))
	})
	for _, m := range []*http.ServeMux{ui, pub} {
		m.Handle("GET /recipe/assets/{file}", assets)
	}
	return endpoint(func(w http.ResponseWriter, r *http.Request) error {
		w.Header().Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; media-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
		if r.Host == app.Host && r.URL.Path == "/partner-logo-worker.js" {
			w.Header().Set("Content-Security-Policy", "default-src 'none'; connect-src https://raw.githubusercontent.com https://upload.wikimedia.org")
		}
		w.Header().Set("Referrer-Policy", "same-origin")
		if r.Host == site.Host {
			pub.ServeHTTP(w, r)
			return nil
		}
		if r.Host != app.Host {
			return problem(421, "unknown application host")
		}
		marketingHandoff := r.URL.Path == "/start" && r.Method == "POST" && r.Header.Get("Origin") == c.SiteOrigin
		if r.Method != "GET" && r.Method != "HEAD" && r.Header.Get("Origin") != c.AppOrigin && !marketingHandoff {
			return problem(403, "same-origin request required")
		}
		w.Header().Set("X-Robots-Tag", "noindex, nofollow")
		ui.ServeHTTP(w, r)
		return nil
	}), sessions, nil
}
