package platform

import (
	"database/sql"
	"errors"
	"fmt"
	"io/fs"
	"net/http"
	"net/mail"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode/utf8"
)

var radarNonce = regexp.MustCompile("^[a-f0-9]{48}$")

func (a *radarApp) handler() http.Handler {
	m := http.NewServeMux()
	static, _ := fs.Sub(radarFiles, "radarui")
	files := http.FileServer(http.FS(static))
	for _, name := range []string{"radar.css", "radar.js", "milano.geojson", "milan.json"} {
		m.Handle("GET /assets/"+name, http.StripPrefix("/assets", files))
	}
	for name, path := range radarAssets {
		m.HandleFunc("GET /assets/"+name, func(w http.ResponseWriter, r *http.Request) { http.ServeFile(w, r, path) })
	}
	m.HandleFunc("GET /{$}", a.search)
	m.HandleFunc("GET /radar/points", a.search)
	a.siteRoutes(m)
	m.Handle("GET /listing/{id}", endpoint(a.detail))
	m.Handle("POST /listing/{id}/{action}", endpoint(a.action))
	m.HandleFunc("GET /provider/login", func(w http.ResponseWriter, r *http.Request) { a.render(w, r, radarPage{Page: "login"}) })
	m.Handle("POST /provider/login", endpoint(a.login))
	m.Handle("POST /provider/logout", endpoint(a.logout))
	m.Handle("GET /provider", endpoint(a.dashboard))
	m.Handle("POST /provider/messages/{message}/handled", endpoint(a.handled))
	m.Handle("POST /reports/{id}/page-view", endpoint(a.report))
	origin, _ := url.Parse(a.config.Origin)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Host != origin.Host {
			http.Error(w, "Unknown host", 421)
			return
		}
		h := w.Header()
		h.Set("Referrer-Policy", "same-origin")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("Content-Security-Policy", "default-src 'self'; script-src 'self'; img-src 'self' data: https://tile.openstreetmap.org; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self' https: tel:")
		if !strings.HasPrefix(r.URL.Path, "/assets/") {
			h.Set("Cache-Control", "no-store")
		}
		if r.Method == "POST" {
			r.Body = http.MaxBytesReader(w, r.Body, 8192)
			if !strings.HasPrefix(r.URL.Path, "/reports/") {
				if mediaType(r) != "application/x-www-form-urlencoded" || r.ParseForm() != nil {
					http.Error(w, "Invalid submission", 400)
					return
				}
				if origin := r.Header.Get("Origin"); origin != "" && origin != a.config.Origin || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
					http.Error(w, "Invalid form origin", 403)
					return
				}
				c, e := r.Cookie(a.cookieName("csrf"))
				if e != nil || !a.validCSRF(c.Value) || !matches(c.Value, r.PostForm.Get("csrf")) {
					http.Error(w, "Reload the form and try again", 403)
					return
				}
			}
		}
		m.ServeHTTP(w, r)
	})
}
func (a *radarApp) cookieName(name string) string {
	if a.secure {
		return "__Host-radar_" + name
	}
	return "radar_" + name
}
func (a *radarApp) cookie(w http.ResponseWriter, name, value string, seconds int) {
	http.SetCookie(w, &http.Cookie{Name: a.cookieName(name), Value: value, Path: "/", HttpOnly: true, Secure: a.secure, SameSite: http.SameSiteLaxMode, MaxAge: seconds})
}
func (a *radarApp) validCSRF(v string) bool {
	n, s, ok := strings.Cut(v, ".")
	return ok && radarNonce.MatchString(n) && matches(s, signature(a.config.Key, "csrf:"+n))
}
func (a *radarApp) formToken(w http.ResponseWriter, r *http.Request) string {
	c, err := r.Cookie(a.cookieName("csrf"))
	if err == nil && a.validCSRF(c.Value) {
		return c.Value
	}
	n := token()
	value := n + "." + signature(a.config.Key, "csrf:"+n)
	a.cookie(w, "csrf", value, 86400)
	return value
}
func (a *radarApp) render(w http.ResponseWriter, r *http.Request, p radarPage) {
	p.CSRF = a.formToken(w, r)
	p.Nonce = token()
	renderHTML(w, radarTemplate, 200, p)
}
func (a *radarApp) limit(r *http.Request, bucket string, max int) error {
	window := time.Now().Unix() / 300
	key := signature(a.config.Key, bucket+":"+clientIP(r))
	_, err := a.db.Exec("DELETE FROM limits WHERE window<?", window)
	if err != nil {
		return err
	}
	var n int
	err = a.db.QueryRow(`INSERT INTO limits VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET n=limits.n+1 WHERE limits.n<? RETURNING n`, key, window, max).Scan(&n)
	if errors.Is(err, sql.ErrNoRows) {
		return problem(429, "Too many requests. Try again in five minutes.")
	}
	return err
}
func (a *radarApp) add(id, kind, nonce, contact, body string) error {
	result, err := a.db.Exec("INSERT INTO activity(listing,kind,nonce,contact,body) VALUES(?,?,?,?,?) ON CONFLICT(listing,kind,nonce) DO NOTHING", id, kind, nonce, contact, body)
	if err != nil {
		return err
	}
	count, err := result.RowsAffected()
	if err != nil || count != 0 {
		return err
	}
	var same bool
	err = a.db.QueryRow("SELECT contact=? AND body=? FROM activity WHERE listing=? AND kind=? AND nonce=?", contact, body, id, kind, nonce).Scan(&same)
	if err == nil && !same {
		return problem(409, "This submission was already used. Reload the form.")
	}
	return err
}
func (a *radarApp) detail(w http.ResponseWriter, r *http.Request) error {
	s, ok := a.shop(r.PathValue("id"))
	if !ok {
		return problem(404, "Listing unavailable")
	}
	if r.Method != "HEAD" && r.URL.Query().Get("sent") != "1" {
		if err := a.limit(r, "view", 120); err != nil {
			return err
		}
		if err := a.add(s.ID, "Listing view", token(), "", ""); err != nil {
			return err
		}
	}
	p := radarPage{Page: "detail", Shop: s}
	if r.URL.Query().Get("sent") == "1" {
		p.Notice = "Message saved to this listing’s inbox."
	}
	a.render(w, r, p)
	return nil
}
func (a *radarApp) action(w http.ResponseWriter, r *http.Request) error {
	s, ok := a.shop(r.PathValue("id"))
	if !ok {
		return problem(404, "Listing unavailable")
	}
	action := r.PathValue("action")
	switch action {
	case "call", "website":
		if err := a.limit(r, "contact", 60); err != nil {
			return err
		}
		kind, dest := "Website click", s.Website
		if action == "website" {
			var live bool
			err := a.db.QueryRow("SELECT EXISTS(SELECT 1 FROM radar_sites WHERE listing=? AND published IS NOT NULL)", s.ID).Scan(&live)
			if err != nil {
				return err
			}
			if live {
				dest = "/sites/" + s.ID
			}
			if dest == "" {
				return problem(404, "Website unavailable")
			}
		}
		if action == "call" {
			if !s.Callable() {
				return problem(404, "Call unavailable")
			}
			kind, dest = "Call tap", "tel:"+s.Phone
		}
		if err := a.add(s.ID, kind, token(), "", ""); err != nil {
			return err
		}
		http.Redirect(w, r, dest, 303)
	case "message":
		if !s.Managed {
			return problem(404, "Inbox unavailable")
		}
		if err := a.limit(r, "message", 10); err != nil {
			return err
		}
		contact, body := strings.TrimSpace(r.PostForm.Get("contact")), strings.TrimSpace(r.PostForm.Get("body"))
		email, e := mail.ParseAddress(contact)
		if e != nil || email.Address != contact || len(contact) > 254 || body == "" || !utf8.ValidString(body) || utf8.RuneCountInString(body) > 1500 || !radarNonce.MatchString(r.PostForm.Get("nonce")) {
			return problem(422, "Enter a valid reply email and a message of up to 1,500 characters.")
		}
		if err := a.add(s.ID, "Message", r.PostForm.Get("nonce"), contact, body); err != nil {
			return err
		}
		http.Redirect(w, r, "/listing/"+s.ID+"?sent=1#message", 303)
	default:
		return problem(404, "Unknown action")
	}
	return nil
}
func (a *radarApp) login(w http.ResponseWriter, r *http.Request) error {
	u := strings.TrimSpace(r.PostForm.Get("user"))
	ip := clientIP(r)
	if err := a.limit(r, "sign-in", 25); err != nil {
		return err
	}
	if ok, _ := a.loginLimit.allow(ip, u); !ok {
		return problem(429, "Try signing in again later.")
	}
	o := a.config.Accounts[u]
	if !verifyPassword(o.PasswordHash, r.PostForm.Get("password")) || o.ListingID == "" {
		a.loginLimit.fail(ip, u)
		a.render(w, r, radarPage{Page: "login", Error: "Check your username and password."})
		return nil
	}
	a.loginLimit.reset(ip, u)
	sid := token()
	const ttl = 8 * 3600
	if _, err := a.db.Exec("DELETE FROM sessions WHERE expires<=unixepoch()"); err != nil {
		return err
	}
	if _, err := a.db.Exec("INSERT INTO sessions VALUES(?,?,unixepoch()+?)", signature(a.config.Key, sid), u, ttl); err != nil {
		return err
	}
	a.cookie(w, "session", sid, ttl)
	a.cookie(w, "csrf", "", -1)
	http.Redirect(w, r, "/provider", 303)
	return nil
}
func (a *radarApp) owner(r *http.Request) (radarListing, error) {
	c, e := r.Cookie(a.cookieName("session"))
	if e != nil {
		return radarListing{}, problem(401, "Sign in to your provider account")
	}
	var user string
	err := a.db.QueryRow("SELECT user FROM sessions WHERE hash=? AND expires>unixepoch()", signature(a.config.Key, c.Value)).Scan(&user)
	if errors.Is(err, sql.ErrNoRows) {
		return radarListing{}, problem(401, "Session expired")
	}
	if err != nil {
		return radarListing{}, err
	}
	s, ok := a.shop(a.config.Accounts[user].ListingID)
	if !ok {
		return s, problem(403, "Listing unavailable")
	}
	return s, nil
}
func (a *radarApp) logout(w http.ResponseWriter, r *http.Request) error {
	if c, e := r.Cookie(a.cookieName("session")); e == nil {
		if _, e = a.db.Exec("DELETE FROM sessions WHERE hash=?", signature(a.config.Key, c.Value)); e != nil {
			return e
		}
	}
	a.cookie(w, "session", "", -1)
	a.cookie(w, "csrf", "", -1)
	http.Redirect(w, r, "/provider/login", 303)
	return nil
}

type radarEvent struct {
	ID                      int64
	Kind, At, Contact, Body string
	Handled                 bool
}

func (a *radarApp) dashboard(w http.ResponseWriter, r *http.Request) error {
	s, err := a.owner(r)
	if err != nil {
		var f fault
		if errors.As(err, &f) && f.code == 401 {
			http.Redirect(w, r, "/provider/login", 303)
			return nil
		}
		return err
	}
	p := radarPage{Page: "dashboard", Shop: s, Totals: map[string]int{}}
	err = a.db.QueryRow("SELECT EXISTS(SELECT 1 FROM radar_sites WHERE listing=?),EXISTS(SELECT 1 FROM radar_sites WHERE listing=? AND published IS NOT NULL)", s.ID, s.ID).Scan(&p.HasDraft, &p.HasSite)
	if err != nil {
		return err
	}
	rows, err := a.db.Query("SELECT kind,count(*) FROM activity WHERE listing=? GROUP BY kind", s.ID)
	if err != nil {
		return err
	}
	for rows.Next() {
		var k string
		var n int
		if err = rows.Scan(&k, &n); err != nil {
			rows.Close()
			return err
		}
		p.Totals[k] = n
	}
	err = rows.Err()
	rows.Close()
	if err != nil {
		return err
	}
	before := int64(1<<63 - 1)
	if v := r.URL.Query().Get("before"); v != "" {
		before, err = strconv.ParseInt(v, 10, 64)
		if err != nil || before < 1 {
			return problem(400, "Invalid activity cursor")
		}
	}
	rows, err = a.db.Query("SELECT id,kind,strftime('%Y-%m-%d %H:%M UTC',at,'unixepoch'),contact,body,handled FROM activity WHERE listing=? AND id<? ORDER BY id DESC LIMIT 51", s.ID, before)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var e radarEvent
		if err = rows.Scan(&e.ID, &e.Kind, &e.At, &e.Contact, &e.Body, &e.Handled); err != nil {
			return err
		}
		if len(p.Events) == 50 {
			p.Location = fmt.Sprint(p.Events[49].ID)
			break
		}
		p.Events = append(p.Events, e)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	a.render(w, r, p)
	return nil
}
func (a *radarApp) handled(w http.ResponseWriter, r *http.Request) error {
	s, err := a.owner(r)
	if err != nil {
		return err
	}
	res, err := a.db.Exec("UPDATE activity SET handled=1 WHERE listing=? AND kind='Message' AND id=?", s.ID, r.PathValue("message"))
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return problem(404, "Message unavailable")
	}
	http.Redirect(w, r, "/provider", 303)
	return nil
}
func (a *radarApp) report(w http.ResponseWriter, r *http.Request) error {
	id := r.PathValue("id")
	b := a.config.Listings[id]
	if len(b.ReportKey) < 32 || !matches(r.Header.Get("Authorization"), "Bearer "+b.ReportKey) {
		return problem(401, "Site reporting credential required")
	}
	if err := a.limit(r, "site-"+id, 300); err != nil {
		return err
	}
	var in struct{ EventID, ProjectID string }
	if err := decode(r, &in); err != nil {
		return err
	}
	if in.ProjectID != b.ProjectID || !requestKey.MatchString(in.EventID) {
		return problem(422, "Invalid site report")
	}
	if err := a.add(id, "Destination page view", in.EventID, "", ""); err != nil {
		return err
	}
	w.WriteHeader(204)
	return nil
}
