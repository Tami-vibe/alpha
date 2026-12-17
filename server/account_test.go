package main

import (
	"bytes"
	"compress/gzip"
	"crypto/rand"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestMarketEncoding(t *testing.T) {
	for input, want := range map[string]string{
		"": "identity", "br": "identity", "br, GZip": "gzip",
		"gzip;q=0, *": "identity", "gzip;q=0.3,identity;q=1": "identity",
		"gzip;q=bad": "identity", "*;q=0": "", "*;q=0, gzip": "gzip",
	} {
		header := make(http.Header)
		header.Set("Accept-Encoding", input)
		if got := marketEncoding(header); got != want {
			t.Errorf("encoding %q gave %q, want %q", input, got, want)
		}
	}
	plain := httptest.NewRecorder()
	req := httptest.NewRequest("GET", "/api/market", nil)
	serveMarket(plain, req)
	zipped := httptest.NewRecorder()
	req.Header.Set("Accept-Encoding", "gzip")
	serveMarket(zipped, req)
	if zipped.Header().Get("Content-Encoding") != "gzip" || zipped.Header().Get("Vary") != "Accept-Encoding" {
		t.Fatal("missing gzip response headers")
	}
	raw, err := gzip.NewReader(bytes.NewReader(zipped.Body.Bytes()))
	if err != nil {
		t.Fatal(err)
	}
	defer raw.Close()
	data, err := io.ReadAll(raw)
	if err != nil || !bytes.Equal(data, plain.Body.Bytes()) {
		t.Fatal("compressed projection differs")
	}
	t.Logf("%d bytes as JSON, %d over gzip", len(data), zipped.Body.Len())

	// Advertising gzip must not bypass the authorization check.
	anonymous := httptest.NewRecorder()
	(&service{}).account(anonymous, req, "GET /api/market")
	if anonymous.Code != 401 || anonymous.Header().Get("Content-Encoding") != "" {
		t.Fatal("unauthorized market response")
	}
}

func TestPublicFiles(t *testing.T) {
	dir := t.TempDir()
	os.MkdirAll(dir+"/pulse/api/v1", 0700)
	os.MkdirAll(dir+"/assets", 0700)
	os.MkdirAll(dir+"/alpha", 0700)
	os.WriteFile(dir+"/alpha/index.html", []byte("Alpha"), 0600)
	os.WriteFile(dir+"/assets/plus-jakarta-sans.ttf", []byte("FONT"), 0600)
	os.WriteFile(dir+"/pulse/api/v1/data.json", []byte("PRIVATE"), 0600)
	os.WriteFile(dir+"/pulse/index.html", []byte("Public"), 0600)
	root, err := os.OpenRoot(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer root.Close()
	s := service{public: root}
	font := httptest.NewRecorder()
	s.ServeHTTP(font, httptest.NewRequest("GET", "/assets/plus-jakarta-sans.ttf", nil))
	if font.Code != http.StatusOK || font.Header().Get("Content-Type") != "font/ttf" {
		t.Errorf("Missing public font or incorrect MIME type: %d %v", font.Code, font.Header())
	}
	os.WriteFile(dir+"/assets/film.mp4", []byte("0123456789"), 0600)
	clip := httptest.NewRecorder()
	req := httptest.NewRequest("GET", "/assets/film.mp4", nil)
	req.Header.Set("Range", "bytes=2-5")
	s.ServeHTTP(clip, req)
	if clip.Code != http.StatusPartialContent || clip.Header().Get("Content-Type") != "video/mp4" || clip.Body.String() != "2345" {
		t.Errorf("Film seek failed with response %d", clip.Code)
	}
	for path, target := range map[string]string{
		"/company": "/alpha/", "/company/": "/alpha/", "/company/index.html": "/alpha/",
		"/products": "/pulse/", "/products/": "/pulse/", "/products/index.html": "/pulse/",
	} {
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("GET", path+"?from=legacy", nil))
		if w.Code != http.StatusPermanentRedirect || w.Header().Get("Location") != target+"?from=legacy" {
			t.Errorf("Legacy Alpha URL %s = %d %q", path, w.Code, w.Header().Get("Location"))
		}
	}
	for _, path := range []string{"/billing", "/billing/", "/billing/index.html"} {
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("GET", path+"?from=legacy", nil))
		if w.Code != http.StatusPermanentRedirect || w.Header().Get("Location") != "/contact/" {
			t.Errorf("Legacy URL %s = %d %q", path, w.Code, w.Header().Get("Location"))
		}
	}
	for path, want := range map[string]int{"/alpha/": 200, "/alpha": 302, "/pulse/": 200, "/pulse": 302, "/pulse/api/v1/data.json": 404, "/pulse/api/": 404, "/pulse/api/%2e%2e/index.html": 404, "/assets/../pulse/index.html": 404} {
		w := httptest.NewRecorder()
		s.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != want || strings.Contains(w.Body.String(), "PRIVATE") {
			t.Errorf("%s = %d", path, w.Code)
		}
	}
}

func TestAccountLifecycle(t *testing.T) {
	url := os.Getenv("TEST_DATABASE_URL")
	if url == "" {
		t.Skip("Set TEST_DATABASE_URL to run PostgreSQL account tests")
	}
	ctx := t.Context()
	cfg, err := pgxpool.ParseConfig(url)
	if err != nil {
		t.Fatal("invalid test database URL")
	}
	name := "test_" + strings.ToLower(rand.Text())
	cfg.ConnConfig.RuntimeParams["search_path"] = name
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	if _, err = pool.Exec(ctx, "CREATE SCHEMA "+name); err != nil {
		t.Fatal(err)
	}
	defer pool.Exec(ctx, "DROP SCHEMA "+name+" CASCADE")
	if _, err = pool.Exec(ctx, schema); err != nil {
		t.Fatal(err)
	}
	s := service{db: pool}
	const origin = "http://localhost:8080"
	request := func(method, path, body string, cookie *http.Cookie, expected int) *httptest.ResponseRecorder {
		t.Helper()
		req := httptest.NewRequest(method, origin+"/api/"+path, strings.NewReader(body))
		req.Header.Set("Origin", origin)
		if path == "forbidden" {
			req.Header.Set("Origin", "https://foreign.invalid")
		}
		req.Header.Set("Content-Type", "application/json")
		if cookie != nil {
			req.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		s.ServeHTTP(w, req)
		if w.Code != expected || w.Header().Get("Cache-Control") != "private, no-store" {
			t.Fatalf("%s %s got %d, want %d. %.100s", method, path, w.Code, expected, w.Body.String())
		}
		return w
	}
	const cred = `{"email":"alpha@example.org","password":"long-account-password"}`
	const other = `{"email":"beta@example.org","password":"second-strong-password"}`
	const prefs = `{"locations":["Italy"],"industries":["Automotive"],"interests":[],"objectives":["Expansion"],"indicators":[]}`
	request("POST", "forbidden", cred, nil, 403)
	request("GET", "market", "", nil, 401)
	request("GET", "session", "", nil, 200)
	request("POST", "register", `{"email":"alpha@example.org","password":"short"}`, nil, 400)
	c := request("POST", "register", cred, nil, 200).Result().Cookies()[0]
	if !c.HttpOnly || c.SameSite != http.SameSiteStrictMode {
		t.Fatal("missing cookie protection")
	}
	request("POST", "register", cred, nil, 409)
	request("PUT", "preferences", prefs, c, 200)
	request("PUT", "preferences", `{}`, c, 400)
	data := request("GET", "market", "", c, 200)
	var rows []Indicator
	if err := json.Unmarshal(data.Body.Bytes(), &rows); err != nil || len(rows) == 0 {
		t.Fatal("missing market")
	}
	save := `{"id":"` + rows[0].ID + `","saved":true}`
	request("PUT", "saved", save, c, 200)
	request("PUT", "saved", save, c, 200)
	request("PUT", "saved", `{"id":"missing","saved":true}`, c, 400)
	d := request("POST", "register", other, nil, 200).Result().Cookies()[0]
	if strings.Contains(request("GET", "export", "", d, 200).Body.String(), rows[0].ID) {
		t.Fatal("account isolation")
	}
	request("POST", "logout", "{}", c, 200)
	request("GET", "market", "", c, 401)
	request("POST", "login", `{"email":"alpha@example.org","password":"wrong-password"}`, nil, 401)
	c = request("POST", "login", cred, nil, 200).Result().Cookies()[0]
	result := request("GET", "export", "", c, 200)
	if result.Header().Get("Content-Disposition") != "" {
		t.Fatal("account records must be inline")
	}
	if !strings.Contains(result.Body.String(), "Expansion") || strings.Count(result.Body.String(), rows[0].ID) != 1 || strings.Contains(result.Body.String(), "password") {
		t.Fatal("wrong export")
	}
	another := request("POST", "login", cred, nil, 200).Result().Cookies()[0]
	request("DELETE", "account", `{"password":"incorrect"}`, c, 403)
	request("DELETE", "account", `{"password":"long-account-password"}`, c, 200)
	request("GET", "market", "", another, 401)
	request("POST", "login", cred, nil, 401)
	for range 12 {
		request("POST", "login", `{}`, nil, 400)
	}
	request("POST", "login", `{}`, nil, 429)
}
