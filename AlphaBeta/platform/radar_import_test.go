package platform

import (
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

func TestRadarSourceCopy(t *testing.T) {
	u, _ := url.Parse("https://workshop.example/")
	s := radarListing{Name: "Officina", Comune: "Milano"}
	d, p, e := extractSource(`<html><meta name="description" content="Riparazioni auto"><h2>Levabolli</h2><img src="/shop.jpg" alt="Workshop"><img src="/logo.png" alt="Logo"></html>`, u, s)
	if e != nil || len(d.Services) != 1 || len(p) != 1 || p[0].URL != "https://workshop.example/shop.jpg" {
		t.Fatal("source content or original photo missing")
	}
}
func TestRadarSourceLive(t *testing.T) {
	if os.Getenv("RADAR_TEST_LIVE") == "" {
		t.Skip("live homepage check")
	}
	u, _ := url.Parse("https://www.carrozzeriaautoclub.com/")
	raw, base, e := fetchSource(context.Background(), u, 4<<20)
	if e != nil {
		t.Fatal(e)
	}
	_, p, e := extractSource(string(raw), base, radarListing{})
	if e != nil || len(p) == 0 {
		t.Fatalf("images %d %v", len(p), e)
	}
	u, _ = url.Parse(p[0].URL)
	b, _, e := fetchSource(context.Background(), u, 3<<20)
	if e != nil {
		t.Fatal(u.Host, e)
	}
	_, draft, err := scanWebsite(context.Background(), base, radarListing{})
	if err != nil || len(draft.Photos) == 0 {
		t.Fatalf("imported %d photos, first response %s, error %v", len(draft.Photos), http.DetectContentType(b), err)
	}
	t.Log("photo bytes", len(b))
}

func TestRadarDirectoryAndPublication(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	if err := InitRadar(dir); err != nil {
		t.Fatal(err)
	}
	a, err := openRadar(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer a.db.Close()
	a.siteDist = "../automotive/dist"
	b := radarBrowser{h: a.handler(), cookies: map[string]*http.Cookie{}}
	points := b.visit(t, "GET", "/radar/points?place=20121", nil, 200)
	var data struct{ Points []struct{ Href string } }
	if err = json.Unmarshal(points.Body.Bytes(), &data); err != nil || len(data.Points) < 100 {
		t.Fatal("missing directory markers")
	}
	const id = "e71f0d9a-b38b-4007-995a-4334b400e7bb"
	site, ok := a.shop(id)
	if !ok {
		t.Fatal("Autoclub listing missing")
	}
	if _, err := generateRadarDraft(context.Background(), site, "https://unrelated.example"); err == nil {
		t.Fatal("accepted another business domain")
	}
	// Exercise the same publish route as the review form with a saved draft.
	revision := token()
	if _, err = a.db.Exec("INSERT INTO radar_sites(listing,draft,revision) VALUES(?,?,?)", id, raw(radarDraft{Intro: "Prova"}), revision); err != nil {
		t.Fatal(err)
	}
	access, err := os.ReadFile(filepath.Join(dir, "accounts.txt"))
	if err != nil {
		t.Fatal(err)
	}
	credentials := regexp.MustCompile("Username: (.+)\nPassword: (.+)").FindAllStringSubmatch(string(access), -1)
	signIn := func(i int) {
		b.visit(t, "GET", "/provider/login", nil, 200)
		b.post(t, "/provider/login", url.Values{"user": {credentials[i][1]}, "password": {credentials[i][2]}}, 303)
		b.visit(t, "GET", "/provider", nil, 200)
	}
	signIn(0)
	b.visit(t, "GET", "/provider/site/preview/", nil, 404)
	b.post(t, "/provider/site/publish", url.Values{"revision": {revision}}, 409)
	signIn(2)
	b.visit(t, "GET", "/provider/site/preview/", nil, 200)
	b.visit(t, "GET", "/sites/"+id+"/", nil, 404)
	b.post(t, "/provider/site/publish", url.Values{"revision": {revision}}, 303)
	if got := b.post(t, "/listing/"+id+"/website", url.Values{}, 303).Header().Get("Location"); got != "/sites/"+id {
		t.Fatal("published site missing from listing")
	}
	page := b.visit(t, "GET", "/sites/"+id+"/", nil, 200)
	for _, want := range []string{"ab-chiavari-hero", "footer-midnight", "#f5df92", site.Name} {
		if !strings.Contains(page.Body.String(), want) {
			t.Fatalf("published theme missing %q", want)
		}
	}
	b.visit(t, "GET", "/sites/"+id+"/assets/site.css", nil, 200)
	if got := b.visit(t, "GET", "/sites/"+id+"/estimate.html", nil, 303).Header().Get("Location"); got != "/listing/"+id+"#message" {
		t.Fatal("quote handoff missing")
	}
	var views int
	if err = a.db.QueryRow("SELECT count(*) FROM activity WHERE listing=? AND kind='Destination page view'", id).Scan(&views); err != nil || views != 1 {
		t.Fatal("expected one destination view")
	}
}

func TestBuilderRedesignInputAndIdentity(t *testing.T) {
	store, err := openStore(Config{DB: filepath.Join(t.TempDir(), "projects.db")})
	if err != nil {
		t.Fatal(err)
	}
	defer store.db.Close()
	for _, in := range []map[string]string{
		{"source": "http://workshop.example", "theme": "chiavari-r6"},
		{"source": "https://workshop.example", "theme": "unknown"},
	} {
		in["requestId"] = "test-redesign-12345"
		r := httptest.NewRequest(http.MethodPost, "/api/projects/redesign", strings.NewReader(string(raw(in))))
		r.Header.Set("Content-Type", "application/json")
		w := httptest.NewRecorder()
		endpoint(store.redesign).ServeHTTP(w, r)
		if w.Code != 422 {
			t.Fatalf("invalid redesign input returned %d", w.Code)
		}
	}
	u, _ := url.Parse("https://workshop.example/")
	business := websiteIdentity([]byte(`<title>Home</title><meta property="og:site_name" content="Officina Roma"><a href="tel:+390612345678">Call</a>`), u)
	site, err := radarTheme(business, radarDraft{Source: u.String(), Intro: "Officina Roma"})
	if err != nil || business.Name != "Officina Roma" || business.Phone != "+390612345678" {
		t.Fatal("lost source identity", err)
	}
	if strings.Contains(string(site.Data["shop"]), `"lat"`) || strings.Contains(string(site.Data["shop"]), `"MI"`) {
		t.Fatal("inherited location outside the pilot")
	}
}

type scanTransport func(*http.Request) (*http.Response, error)

func (f scanTransport) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func TestWebsiteScanLinkedPages(t *testing.T) {
	pages := map[string]string{
		"/robots.txt":  "User-agent: *\nDisallow: /private",
		"/sitemap.xml": `<sitemapindex><sitemap><loc>https://shop.example/pages.xml</loc></sitemap></sitemapindex>`,
		"/pages.xml":   `<urlset><url><loc>https://shop.example/contacts</loc></url></urlset>`,
		"/":            `<title>Officina</title><main><h1>Autofficina</h1><p>Manutenzione e riparazioni auto.</p><a href="/old-name">Partners</a><a href="/private">Private</a><a href="https://elsewhere.example/x">External</a></main>`,
		"/old-name":    `<title>Chi siamo</title><main><p>Collaboriamo con un atelier motociclistico.</p><h2>Progetti</h2><p>Moto Uno</p><p>Moto Due</p></main><footer><p>Footer duplicato</p></footer>`,
		"/contacts":    `<main><h1>Contatti</h1><h3>Orari</h3><p>Lun - Ven</p><p>8:30 – 12:30</p><p>14:00 – 18:00</p><p>Sabato</p><p>8:30 – 12:30</p></main>`,
	}
	old := radarImporter
	defer func() { radarImporter = old }()
	radarImporter = &http.Client{Transport: scanTransport(func(r *http.Request) (*http.Response, error) {
		body, ok := pages[r.URL.Path]
		if !ok || r.URL.Host != "shop.example" {
			t.Errorf("unexpected fetch %s", r.URL)
			return nil, io.EOF
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(body)), Request: r, Header: http.Header{}}, nil
	})}
	store, err := openStore(Config{DB: filepath.Join(t.TempDir(), "projects.db")})
	if err != nil {
		t.Fatal(err)
	}
	defer store.db.Close()
	input := map[string]string{"source": "https://shop.example/", "theme": "chiavari-r6", "requestId": "source-scan-fixture-001"}
	r := httptest.NewRequest(http.MethodPost, "/api/projects/redesign", strings.NewReader(string(raw(input))))
	r.Header.Set("Content-Type", "application/json")
	r.Header.Set("X-Project-Owner", "test-owner")
	w := httptest.NewRecorder()
	endpoint(store.redesign).ServeHTTP(w, r)
	if w.Code != 201 {
		t.Fatal(w.Code, w.Body.String())
	}
	var project Summary
	if err = json.Unmarshal(w.Body.Bytes(), &project); err != nil {
		t.Fatal(err)
	}
	doc, err := read(context.Background(), store.db, project.ID, "test-owner", 1, false)
	if err != nil {
		t.Fatal(err)
	}
	var report struct{ Pages []scanLink }
	if err = json.Unmarshal(doc.Data["sourceScan"], &report); err != nil || len(report.Pages) != 3 {
		t.Fatal("scan coverage", err)
	}
	pub, err := publicWebsite(doc.Website, "hosted")
	if err != nil {
		t.Fatal(err)
	}
	var shop map[string]any
	json.Unmarshal(pub.Data["shop"], &shop)
	if shop["openingHours"] != "Lun - Ven\n8:30 – 12:30\n14:00 – 18:00\nSabato\n8:30 – 12:30" {
		t.Fatal("split hours missing")
	}
	for _, p := range pub.Pages {
		if p.Slug == "page-partners" {
			body := string(raw(p))
			if strings.Contains(body, "Moto Due") && !strings.Contains(body, "Footer duplicato") {
				return
			}
		}
	}
	t.Fatal("linked partner projects missing in public projection")
}
