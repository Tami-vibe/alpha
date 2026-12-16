package platform

import (
	"alphabeta.xyz/foundation/recipes"

	"bytes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"html/template"
	"maps"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"
)

func send(h http.Handler, method, path, key, user string, body any) *httptest.ResponseRecorder {
	data, _ := json.Marshal(body)
	req := httptest.NewRequest(method, path, bytes.NewReader(data))
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("X-Project-Owner", user)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	return w
}
func expect(t *testing.T, w *httptest.ResponseRecorder, code int) {
	t.Helper()
	if w.Code != code {
		t.Fatalf("got %d want %d: %.200s", w.Code, code, w.Body.String())
	}
}
func TestPersistenceOwnershipAndGeneratorOutage(t *testing.T) {
	key := token()
	c := Config{GatewayKey: key, GeneratorKey: token(), RendererKey: token(), DB: filepath.Join(t.TempDir(), "test.db"), Dist: t.TempDir()}
	if err := os.WriteFile(filepath.Join(c.Dist, "index.html"), []byte(`<script type="application/json" id="website-document">{}</script>`), 0600); err != nil {
		t.Fatal(err)
	}
	render, err := renderer(c)
	if err != nil {
		t.Fatal(err)
	}
	rs := httptest.NewServer(render)
	defer rs.Close()
	c.RendererURL = rs.URL
	gen := httptest.NewServer(generator(c))
	defer gen.Close()
	c.GeneratorURL = gen.URL
	st, err := openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { st.db.Close() }()
	h := st.routes()
	api := func(method, path, user string, body any) *httptest.ResponseRecorder {
		return send(h, method, path, key, user, body)
	}
	newProject := Create{Name: "Reference", Recipe: "auto/repair/alpha@1", RequestID: token()}
	first := api("POST", "/api/projects", "alice", newProject)
	expect(t, first, 201)
	var p Summary
	if err = json.Unmarshal(first.Body.Bytes(), &p); err != nil {
		t.Fatal(err)
	}
	path := "/api/projects/" + p.ID
	expect(t, api("POST", "/api/projects", "alice", newProject), 200)
	expect(t, send(h, "GET", path, "bad", "alice", nil), 401)
	expect(t, api("GET", path, "", nil), 401)
	expect(t, api("GET", path, "bob", nil), 404)
	expect(t, api("GET", path+"/revisions/1", "bob", nil), 404)
	expect(t, api("GET", "/preview/"+p.ID+"/", "bob", nil), 404)
	expect(t, api("GET", "/s/"+p.ID+"/", "", nil), 404)
	pub := map[string]int{"baseRevision": 1}
	expect(t, api("POST", path+"/publish", "bob", pub), 404)
	expect(t, api("POST", path+"/publish", "alice", pub), 200)
	expect(t, api("POST", path+"/rename", "bob", map[string]string{"name": "Taken"}), 404)
	expect(t, api("POST", path+"/rename", "alice", map[string]string{"name": "   "}), 422)
	expect(t, api("POST", path+"/rename", "alice", map[string]string{"name": strings.Repeat("a", 81)}), 422)
	expect(t, api("POST", path+"/rename", "alice", map[string]string{"name": "Bad\nname"}), 422)
	renamed := api("POST", path+"/rename", "alice", map[string]string{"name": "  Officina Rossi  "})
	expect(t, renamed, 200)
	if !strings.Contains(renamed.Body.String(), `"name":"Officina Rossi"`) || !strings.Contains(api("GET", path, "alice", nil).Body.String(), `"name":"Officina Rossi"`) {
		t.Fatal("rename did not persist")
	}
	edit := Edit{Base: 1, Page: "home", Section: "home-hero", Operation: "text", Key: "title", Value: "Workshop draft"}
	expect(t, api("PATCH", path, "bob", edit), 404)
	results := make(chan int, 2)
	for i := 0; i < 2; i++ {
		go func() { results <- api("PATCH", path, "alice", edit).Code }()
	}
	a, b := <-results, <-results
	if !(a == 200 && b == 409 || a == 409 && b == 200) {
		t.Fatalf("concurrent writes: %d %d", a, b)
	}
	expect(t, api("POST", path+"/publish", "alice", pub), 409)
	// Reopen the database, as on a projects service restart.
	if err = st.db.Close(); err != nil {
		t.Fatal(err)
	}
	st, err = openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	h = st.routes()
	doc := api("GET", path, "alice", nil)
	expect(t, doc, 200)
	var d Document
	if err = json.Unmarshal(doc.Body.Bytes(), &d); err != nil {
		t.Fatal(err)
	}
	if d.ID != p.ID || d.Owner != "alice" || d.Revision != 2 || d.Published != 1 || len(d.History) != 2 || d.Pages[0].Sections[0].Content["title"] != edit.Value {
		t.Fatal("identity or revision history lost")
	}
	old := api("GET", path+"/revisions/1", "alice", nil)
	expect(t, old, 200)
	if strings.Contains(old.Body.String(), edit.Value) {
		t.Fatal("original revision changed")
	}
	gen.Close()
	newProject.RequestID = token()
	expect(t, api("POST", "/api/projects", "alice", newProject), 503)
	list := api("GET", "/api/projects", "alice", nil)
	expect(t, list, 200)
	if !strings.Contains(list.Body.String(), p.ID) {
		t.Fatal("dashboard lost project")
	}
	preview := api("GET", "/preview/"+p.ID+"/", "alice", nil)
	expect(t, preview, 200)
	live := api("GET", "/s/"+p.ID+"/", "", nil)
	expect(t, live, 200)
	if !strings.Contains(preview.Body.String(), edit.Value) || strings.Contains(live.Body.String(), edit.Value) || strings.Contains(live.Body.String(), "ownerId") {
		t.Fatal("incorrect render projection")
	}
}
func mustHash(t *testing.T, pw string) string {
	t.Helper()
	h, err := HashPassword(pw)
	if err != nil {
		t.Fatal(err)
	}
	return h
}

func TestGatewayIdentityAndOrigin(t *testing.T) {
	c := Config{GatewayKey: token(), RendererKey: token(), SessionKey: token(), AppOrigin: "http://app.localhost", SiteOrigin: "http://web.localhost", Users: map[string]string{"alice": mustHash(t, "test credential")}}
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Project-Owner") != "alice" || r.Header.Get("Authorization") != "Bearer "+c.GatewayKey || r.Header.Get("Cookie") != "" {
			t.Error("identity forwarded incorrectly")
		}
		fmt.Fprint(w, "[]")
	}))
	defer backend.Close()
	c.CoreURL = backend.URL
	c.RendererURL = backend.URL
	h, err := gateway(c)
	if err != nil {
		t.Fatal(err)
	}
	get := func(cookie *http.Cookie) *httptest.ResponseRecorder {
		r := httptest.NewRequest("GET", c.AppOrigin+"/api/projects", nil)
		r.Header.Set("X-Project-Owner", "bob")
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	expect(t, get(nil), 401)
	login := func(origin, password string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", c.AppOrigin+"/login", strings.NewReader("user=alice&password="+password))
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		r.Header.Set("Origin", origin)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	expect(t, login("http://else.localhost", "test+credential"), 403)
	expect(t, login(c.AppOrigin, "invalid"), 401)
	w := login(c.AppOrigin, "test+credential")
	expect(t, w, 303)
	cookie := w.Result().Cookies()[0]
	expect(t, get(cookie), 200)
	cookie.Value += "x"
	expect(t, get(cookie), 401)
}

func TestDocumentEditorContract(t *testing.T) {
	seed, ok := recipes.Load("auto/repair/alpha@1")
	if !ok {
		t.Fatal("missing Automotive registry entry")
	}
	var site Website
	if err := json.Unmarshal(seed, &site); err != nil {
		t.Fatal(err)
	}
	hero := site.Pages[0].Sections[0]
	for _, edit := range []Edit{
		{Operation: "text", Page: "home", Section: hero.ID, Key: "title", Value: "Workshop"},
		{Operation: "media", Page: "home", Section: hero.ID, Key: "asset", Value: hero.Media[2].Asset},
		{Operation: "media", Page: "home", Section: hero.ID, Key: "caption", Value: "Edited caption"},
		{Operation: "layout", Page: "home", Section: hero.ID, Value: "split"},
		{Operation: "theme", Key: "color-accent", Value: "#123456"},
	} {
		if err := site.edit(edit); err != nil {
			t.Fatal(err)
		}
	}
	section := site.Pages[0].Sections[0]
	if section.ID != hero.ID || section.Content["title"] != "Workshop" || section.Media[0].Asset != hero.Media[2].Asset || section.Media[0].Caption != "Edited caption" || section.Layout["mode"] != "split" || site.Theme["color-accent"] != "#123456" {
		t.Fatal("editor values lost")
	}
	for _, edit := range []Edit{
		{Operation: "layout", Page: "home", Section: hero.ID, Value: "unsupported"},
		{Operation: "media", Page: "home", Section: hero.ID, Key: "asset", Value: "unknown.jpg"},
		{Operation: "move", Page: "home", Section: hero.ID, Index: -1},
		{Operation: "move", Page: "home", Section: hero.ID, Index: 2},
		{Operation: "move", Page: "home", Section: site.Pages[0].Sections[1].ID, Index: 0},
		{Operation: "theme", Key: "font-body", Value: "arbitrary"},
	} {
		if err := site.edit(edit); err == nil {
			t.Fatalf("unexpectedly accepted %v", edit)
		}
	}
	if err := site.change(Edit{Operation: "duplicate", Page: "home", Section: hero.ID, Key: "section-hero-copy"}); err != nil {
		t.Fatal(err)
	}
	for _, index := range []int{2, 1} {
		if err := site.change(Edit{Operation: "move", Page: "home", Section: "section-hero-copy", Index: index}); err != nil {
			t.Fatal(err)
		}
		if site.Pages[0].Sections[0].ID != hero.ID || site.Pages[0].Sections[index].ID != "section-hero-copy" {
			t.Fatal("unexpected Hero order")
		}
	}
}

func TestPromptGeneration(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "Build a website for Garage Aurora in Torino offering brakes and diagnostics. Accent #174A69.")
	if err != nil {
		t.Fatal(err)
	}
	var shop map[string]any
	json.Unmarshal(site.Data["shop"], &shop)
	if shop["name"] != "Garage Aurora" || shop["city"] != "Torino" || shop["phone"] != "" || shop["legalName"] != "" || shop["lat"] != nil || site.Theme["color-accent"] != "#174A69" {
		t.Fatal("incorrect business facts")
	}
	var cards []map[string]string
	json.Unmarshal(site.Data["services"], &cards)
	if len(cards) != 2 || cards[0]["id"] != "freni" || site.Pages[0].Sections[0].Content["title"] != "Garage Aurora" {
		t.Fatal("brief did not bind to website")
	}
	if _, err = generatePrompt(seed, "Create a florist website for City Flowers."); err == nil {
		t.Fatal("incompatible recipe accepted")
	}
}

func TestSectionAndPageCommands(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	var site Website
	json.Unmarshal(seed, &site)
	edits := []Edit{
		{Operation: "page-add", Page: "page-fleet", Value: "Fleet"},
		{Operation: "add", Page: "page-fleet", Key: "section-one", Value: "text"},
		{Operation: "text", Page: "page-fleet", Section: "section-one", Key: "title", Value: "Fleet service"},
		{Operation: "duplicate", Page: "page-fleet", Section: "section-one", Key: "section-two"},
		{Operation: "visibility", Page: "page-fleet", Section: "section-two"},
		{Operation: "move", Page: "page-fleet", Section: "section-two", Index: 0},
		{Operation: "page-name", Page: "page-fleet", Value: "Fleet maintenance"},
	}
	for _, e := range edits {
		if err := site.change(e); err != nil {
			t.Fatal(e, err)
		}
	}
	page := site.Pages[len(site.Pages)-1]
	if page.Title != "Fleet maintenance" || page.Sections[0].ID != "section-two" || !page.Sections[0].Hidden || page.Sections[1].Hidden {
		t.Fatal(page)
	}
	if err := site.change(Edit{Operation: "remove", Page: page.Slug, Section: "section-one"}); err != nil {
		t.Fatal(err)
	}
	if err := site.change(Edit{Operation: "page-remove", Page: page.Slug}); err != nil {
		t.Fatal(err)
	}
	if len(site.Pages) != 14 {
		t.Fatal("page removal failed")
	}
}

func TestBuilderPermissionsAndRollback(t *testing.T) {
	c := Config{DB: filepath.Join(t.TempDir(), "project.db"), GatewayKey: token()}
	s, err := openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	seed, _ := recipes.Load("auto/repair/alpha@1")
	var site Website
	json.Unmarshal(seed, &site)
	tx, err := s.db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if _, err = tx.Exec("INSERT INTO projects(id,name,owner,request_key,head) VALUES('p','Example','alice','local',1)"); err != nil {
		t.Fatal(err)
	}
	if err = save(t.Context(), tx, "p", 1, "alice", site); err != nil {
		t.Fatal(err)
	}
	if err = tx.Commit(); err != nil {
		t.Fatal(err)
	}
	h := s.routes()
	post := func(action, user string, batch changes) *httptest.ResponseRecorder {
		return send(h, "POST", "/api/projects/p/editor/"+action, c.GatewayKey, user, batch)
	}
	batch := changes{Base: 1, Edits: []Edit{{Operation: "business", Key: "phone", Value: "+39 000 0000"}, {Operation: "card-remove", Index: 0}, {Operation: "card-add", Value: "tagliando"}}}
	expect(t, post("draft", "bob", batch), 404)
	expect(t, post("save", "bob", batch), 404)
	for _, format := range []string{"html", "wordpress"} {
		expect(t, send(h, "GET", "/api/projects/p/export/"+format, c.GatewayKey, "bob", nil), 404)
	}
	expect(t, post("draft", "alice", batch), 200)
	invalid := batch
	invalid.Edits = append(slices.Clone(batch.Edits), Edit{Operation: "upload", Key: "image-test", Value: "invalid image"})
	expect(t, post("save", "alice", invalid), 422)
	r := post("save", "alice", batch)
	expect(t, r, 200)
	expect(t, post("save", "alice", batch), 409)
	out, err := read(t.Context(), s.db, "p", "alice", 0, false)
	if err != nil {
		t.Fatal(err)
	}
	var shop map[string]any
	json.Unmarshal(out.Data["shop"], &shop)
	if out.Revision != 2 || shop["phoneDisplay"] != "+39 000 0000" {
		t.Fatal("partial or lost write")
	}
}
func TestWorkshopClipUpload(t *testing.T) {
	clip, err := os.ReadFile("../automotive/src/assets/headlight.mp4")
	if err != nil {
		t.Fatal(err)
	}
	doc := Website{Data: map[string]json.RawMessage{"designEdition": raw(1)}}
	const key = "video-workshop"
	upload := func(value string) error { return doc.change(Edit{Operation: "upload-video", Key: key, Value: value}) }
	for _, invalid := range []string{"invalid data", base64.StdEncoding.EncodeToString(clip[:24]), strings.Repeat("A", 640*1024+4)} {
		if upload(invalid) == nil || doc.validClip(key) {
			t.Fatal("invalid clip accepted")
		}
	}
	valid := base64.StdEncoding.EncodeToString(clip)
	if err := upload(valid); err != nil {
		t.Fatal(err)
	}
	if !doc.validClip(key) || (Website{}).validClip(key) || upload(valid) == nil {
		t.Fatal("clip ownership or replacement rule failed")
	}
}

func TestImportPackageValidation(t *testing.T) {
	for _, a := range []archive{
		{"index.html": []byte("<p>Home</p>"), "../note.txt": []byte("invalid")},
		{"index.html": []byte("<img src='missing.png'>")},
		{"index.html": []byte("<canvas></canvas>")},
		{"index.html": []byte("<p>Home</p>"), "notes.bin": []byte("unknown")},
	} {
		data, err := a.zip()
		if err != nil {
			t.Fatal(err)
		}
		if _, err = importZip(data); err == nil {
			t.Fatal("unsupported package accepted")
		}
	}
}

func TestShortBodyworkComposition(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "Create a website for Rossi Autocarrozzeria in Milano.")
	if err != nil {
		t.Fatal(err)
	}
	var shop map[string]any
	json.Unmarshal(s.Data["shop"], &shop)
	if shop["name"] != "Rossi Autocarrozzeria" || shop["city"] != "Milano" || shop["phone"] != "" || shop["lat"] != nil {
		t.Fatal("incorrect business facts")
	}
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	if len(cards) != 4 || cards[1]["id"] != "verniciatura" || len(s.SharedSections) != 3 {
		t.Fatal("missing bodywork composition")
	}
	types := []string{}
	for _, b := range s.Pages[0].Sections {
		types = append(types, b.Type)
		if b.Content["title"] == "" || (b.Type == "process" || b.Type == "faq") && len(b.Items) < 3 {
			t.Fatal("incomplete section", b.Type)
		}
	}
	if strings.Join(types, ",") != "hero,services,gallery,process,reviews,booking,faq,area,hours" {
		t.Fatal(types)
	}
}

func TestSectionLibraryRoundTrip(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "Create a website for Rossi Autocarrozzeria in Milano.")
	if err != nil {
		t.Fatal(err)
	}
	for _, b := range s.Pages[0].Sections {
		for _, mode := range automotiveSections[b.Type].Layouts {
			if err := s.change(Edit{Operation: "layout", Page: "home", Section: b.ID, Value: mode}); err != nil {
				t.Fatal(b.Type, err)
			}
		}
		if err := s.change(Edit{Operation: "layout", Page: "home", Section: b.ID, Value: "original"}); err != nil {
			t.Fatal(err)
		}
	}
	checks := []Edit{{Operation: "entry", Page: "home", Section: "home-faq", Key: "body", Value: "Documento aggiornato"}, {Operation: "text", Page: "home", Section: "home-booking", Key: "target", Value: "services"}}
	for _, e := range checks {
		if err := s.change(e); err != nil {
			t.Fatal(err)
		}
	}
	if err := s.change(Edit{Operation: "text", Page: "home", Section: "home-booking", Key: "target", Value: "unknown"}); err == nil {
		t.Fatal("missing route accepted")
	}
}

func TestCompositionExports(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "Create a website for Rossi Autocarrozzeria in Milano.")
	if err != nil {
		t.Fatal(err)
	}
	page := wpPage(s, s.Pages[0], map[string]string{})
	for _, text := range []string{"Rossi Autocarrozzeria", "disponibilità da confermare", "service-detail?id=lamiera", "home-process", "home-faq", "home-booking", "Dentro l’officina"} {
		if !strings.Contains(page, text) {
			t.Fatal("missing WordPress content", text)
		}
	}
	index := siteHTML([]byte(`<script type="application/json" id="website-document">{}</script>`), s)
	if !bytes.Contains(index, s.Data["services"]) || !bytes.Contains(index, []byte("home-process")) {
		t.Fatal("HTML export lost document")
	}
}

func TestPublicProjection(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, _ := generatePrompt(seed, "Create a website for Rossi Autocarrozzeria in Milano.")
	s.Data["ownerNotes"] = raw("secret-marker")
	s.Uploads = map[string]string{"unused": "secret-marker"}
	s.Pages[0].Sections[0].Hidden = true
	s.Pages[0].Sections[0].Content["title"] = "secret-marker"
	for _, target := range []string{"hosted", "html", "wordpress"} {
		out, err := publicWebsite(s, target)
		if err != nil || out.OutputVersion != 1 || bytes.Contains(raw(out), []byte("secret-marker")) {
			t.Fatal(target, err)
		}
	}
	if !s.Pages[0].Sections[0].Hidden || len(s.Uploads) != 1 {
		t.Fatal("source mutated")
	}
}

func TestHeroReasonVisibility(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := chiavariTemplate(seed)
	if err != nil {
		t.Fatal(err)
	}
	edit := func(op, key, value string) {
		t.Helper()
		if err := site.change(Edit{Operation: op, Page: "home", Section: "home-hero", Key: key, Value: value}); err != nil {
			t.Fatal(op, key, err)
		}
	}
	const headline = "Saved reason for this project"
	check := func(visible bool) {
		t.Helper()
		for _, target := range []string{"html", "hosted"} {
			out, err := publicWebsite(site, target)
			if err != nil || bytes.Contains(raw(out), []byte(headline)) != visible {
				t.Fatalf("%s visible=%t: %v", target, visible, err)
			}
		}
	}
	edit("text", "factSource", "reasons")
	edit("hero-reason", "title", headline)
	check(true)
	edit("text", "factSource", "company")
	check(false)
	edit("text", "factSource", "reasons")
	edit("text", "companyDetails", "hidden")
	check(false)
	edit("text", "companyDetails", "visible")
	check(true)
}

func TestPremiumEditionBoundaries(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "Create an automotive workshop website.")
	if err != nil {
		t.Fatal(err)
	}
	edits := []Edit{
		{Operation: "layout", Page: "home", Section: "home-services", Value: "bento"},
		{Operation: "card", Index: 0, Key: "symbol", Value: "wheel"},
		{Operation: "card", Index: 0, Key: "destination", Value: "estimate"},
	}
	for key, token := range registry.PremiumTokens {
		edits = append(edits, Edit{Operation: "token", Key: key, Value: token.Values[0]})
	}
	for _, edit := range edits {
		s.Data["designEdition"] = raw(2)
		if err := s.change(edit); err != nil {
			t.Fatal(edit, err)
		}
		invalid := edit
		invalid.Value = "unsupported-value"
		if s.change(invalid) == nil {
			t.Fatal("accepted", invalid)
		}
		s.Data["designEdition"] = raw(1)
		if s.change(edit) == nil {
			t.Fatal("legacy accepted", edit)
		}
	}
}

func TestPanoramaCompanyDetails(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "UI kit: Panorama; Name: Garage Alba; City: Torino; Phone: +39 000 000 0000; Hours: 09–18; Services: brakes; Goal: estimate")
	if err != nil {
		t.Fatal(err)
	}
	for _, edit := range []Edit{
		{Operation: "style", Page: "home", Section: "home-hero", Key: "reviewFill", Value: "black"},
		{Operation: "style", Page: "home", Section: "home-hero", Key: "reviewEdge", Value: "outline"},
		{Operation: "style", Page: "shared", Section: s.SharedSections[0].ID, Key: "menuFill", Value: "white"},
		{Operation: "style", Page: "shared", Section: s.SharedSections[0].ID, Key: "menuCase", Value: "sentence"},
		{Operation: "style", Page: "shared", Section: s.SharedSections[0].ID, Key: "brandPlacement", Value: "outside"},
		{Operation: "style", Page: "shared", Section: s.SharedSections[0].ID, Key: "pillWidth", Value: "full"},
		{Operation: "style", Page: "shared", Section: s.SharedSections[0].ID, Key: "headerCity", Value: "hidden"},
	} {
		if err := s.change(edit); err != nil {
			t.Fatal(err)
		}
	}
	for _, setting := range []string{"", "hidden", "visible"} {
		if setting != "" {
			if err := s.change(Edit{Operation: "text", Page: "home", Section: "home-hero", Key: "companyDetails", Value: setting}); err != nil {
				t.Fatal(err)
			}
		}
		for _, target := range []string{"hosted", "html", "wordpress"} {
			exported, err := publicWebsite(s, target)
			if err != nil {
				t.Fatal(err)
			}
			hero := exported.Pages[0].Sections[0]
			header := exported.SharedSections[0].Style
			if header["menuCase"] != "sentence" || header["brandPlacement"] != "outside" || header["pillWidth"] != "full" || header["headerCity"] != "hidden" {
				t.Fatal(target, "lost header options")
			}
			if hero.Style["reviewFill"] != "black" || hero.Style["reviewEdge"] != "outline" || exported.SharedSections[0].Style["menuFill"] != "white" {
				t.Fatal(target, "lost badge or header style")
			}
			if hero.Content["companyDetails"] != setting {
				t.Fatal(target, "lost", setting)
			}
			if target == "wordpress" {
				markup := nativeSection(hero, exported, nil)
				if strings.Contains(markup, "ab-hero-facts") != (setting != "hidden") {
					t.Fatal("unexpected facts row for", setting)
				}
			}
		}
	}
}

func TestPanoramaSectionPatterns(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "UI kit: Panorama; Name: Officina Lombardia; Services: diagnosi, carrozzeria; Goal: estimate")
	if err != nil {
		t.Fatal(err)
	}
	seen := map[string]bool{}
	for _, b := range site.Pages[0].Sections {
		if n := site.pattern(b); n != nil {
			seen[panoramaKind(b)] = true
		}
		if b.Purpose == "promotion" {
			if len(b.Cards) != 3 {
				t.Fatal("expected three offers")
			}
			for _, test := range []struct {
				k, v string
				ok   bool
			}{{"buttons", "1", true}, {"expiry", "2026-02-31", false}, {"target", "missing", false}, {"price", "€89", true}} {
				err := site.change(Edit{Operation: "pattern-card", Page: "home", Section: b.ID, Index: 0, Key: test.k, Value: test.v})
				if (err == nil) != test.ok {
					t.Fatalf("%s: %v", test.k, err)
				}
			}
		}
	}
	for _, k := range strings.Fields("process concerns faq promotion final-cta area proof reviews") {
		if !seen[k] {
			t.Fatal("missing pattern", k)
		}
	}
	for _, target := range []string{"hosted", "html", "wordpress"} {
		if _, err := publicWebsite(site, target); err != nil {
			t.Fatal(target, err)
		}
	}
	if _, _, ok := galleryVideo(webmPrefix + base64.StdEncoding.EncodeToString([]byte("not a video"))); ok {
		t.Fatal("accepted invalid WebM")
	}
}

func TestAboutLayoutsAndSiteWidth(t *testing.T) {
	if m := bundledPhotoName.FindStringSubmatch("workshop-tools-Bi-pJwE9.jpg"); len(m) != 2 || m[1] != "workshop-tools" {
		t.Fatal("static photo mapping lost the original name")
	}
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "UI kit: Panorama; Name: Officina pilota; Services: diagnosi, carrozzeria")
	if err != nil {
		t.Fatal(err)
	}
	i := slices.IndexFunc(site.Pages[0].Sections, func(b Section) bool { return b.Purpose == "about-story" })
	if i < 0 {
		t.Fatal("missing About section")
	}
	b := &site.Pages[0].Sections[i]
	b.Content = map[string]string{"title": "La storia del laboratorio", "body": "Testo del proprietario"}
	b.Media = nil
	site.prepareWorkshopSections()
	for _, edit := range []Edit{
		{Operation: "token", Key: "ab-site-width", Value: "var(--ab-content)"},
		{Operation: "style", Page: "home", Section: b.ID, Key: "sectionDivider", Value: "boxed"},
		{Operation: "style", Page: "home", Section: b.ID, Key: "aboutMode", Value: "gallery"},
		{Operation: "text", Page: "home", Section: b.ID, Key: "highlight", Value: ""},
		{Operation: "about-photo-add", Page: "home", Section: b.ID, Value: b.Media[0].Asset},
		{Operation: "about-photo-remove", Page: "home", Section: b.ID, Index: 3},
	} {
		if err := site.change(edit); err != nil {
			t.Fatal(edit.Operation, err)
		}
	}
	for _, target := range []string{"html", "wordpress", "hosted"} {
		output, err := publicWebsite(site, target)
		if err != nil {
			t.Fatal(err)
		}
		idx := slices.IndexFunc(output.Pages[0].Sections, func(sec Section) bool { return sec.ID == b.ID })
		if idx < 0 {
			t.Fatal(target, "About missing")
		}
		got := output.Pages[0].Sections[idx]
		if got.Content["title"] != "La storia del laboratorio" || got.Content["body"] != "Testo del proprietario" || got.Content["highlight"] != "" || got.Content["specialtyOne"] == "" || len(got.Media) != 3 || got.Style["sectionDivider"] != "boxed" || got.Style["aboutMode"] != "gallery" || output.Theme["ab-site-width"] != "var(--ab-content)" {
			t.Fatal(target, "lost About content or layout")
		}
	}
}

func TestPanoramaServiceAndLogoSettings(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "UI kit: Panorama; Name: Garage Alba; Brands: Alfa, BMW; Services: freni, gomme")
	if err != nil {
		t.Fatal(err)
	}
	for _, edit := range []Edit{
		{Operation: "text", Page: "home", Section: "home-services", Key: "body", Value: "Service subtitle"},
		{Operation: "text", Page: "home", Section: "home-services", Key: "arrowGlyph", Value: "⇢"},
		{Operation: "style", Page: "home", Section: "home-services", Key: "introAlign", Value: "center"},
		{Operation: "style", Page: "home", Section: "home-services", Key: "serviceArrow", Value: "custom"},
		{Operation: "style", Page: "home", Section: "home-kit-partner-logos", Key: "logoSpeed", Value: "slow"},
	} {
		if err := site.change(edit); err != nil {
			t.Fatal(edit.Key, err)
		}
	}
	for _, target := range []string{"hosted", "html", "wordpress"} {
		projected, err := publicWebsite(site, target)
		if err != nil {
			t.Fatal(err)
		}
		for _, b := range projected.Pages[0].Sections {
			switch b.Type {
			case "services":
				if b.Content["body"] != "Service subtitle" || b.Content["arrowGlyph"] != "⇢" || b.Style["introAlign"] != "center" || b.Style["serviceArrow"] != "custom" {
					t.Fatal(target, "lost card or heading settings")
				}
				if target == "wordpress" {
					markup := nativeSection(b, projected, nil)
					for _, want := range []string{"ab-service-intro", "Service subtitle", "ab-custom-arrow", "⇢", "wp:read-more", "wp:post-title"} {
						if !strings.Contains(markup, want) {
							t.Fatal("WordPress missing", want)
						}
					}
				}
			case "partner-logos":
				if b.Style["logoSpeed"] != "slow" {
					t.Fatal(target, "lost logo speed")
				}
			}
		}
	}
}

func TestAutomotiveServiceIllustrations(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "UI kit: Panorama; Name: Icon Test; Services: brakes, tires")
	if err != nil {
		t.Fatal(err)
	}
	for name, want := range map[string]string{"Diagnosi": "gauge", "Carrozzeria": "hammer", "Verniciatura": "paintbrush", "Tagliando": "wrench", "Body repair": "hammer", "EV charging": "chargingstation", "Custom service": "wrench"} {
		if got := recommendedIcon(map[string]string{"id": "service-01", "name": name}); got != want {
			t.Fatalf("%s: got %s, want %s", name, got, want)
		}
	}
	edit := Edit{Page: "home", Section: "home-services", Operation: "card", Key: "serviceIcon", Value: "arbitrary"}
	if site.change(edit) == nil {
		t.Fatal("unknown glyph accepted")
	}
	edit.Value = "engine"
	if err := site.change(edit); err != nil {
		t.Fatal(err)
	}
	for _, target := range []string{"hosted", "html", "wordpress"} {
		p, err := publicWebsite(site, target)
		if err != nil {
			t.Fatal(err)
		}
		var cards []map[string]string
		if err = json.Unmarshal(p.Data["services"], &cards); err != nil || cards[0]["serviceIcon"] != "engine" || cards[0]["recommendedIcon"] == "" {
			t.Fatal(target, err, cards)
		}
	}
	edit.Value = "auto"
	if err := site.change(edit); err != nil || strings.Contains(string(site.Data["services"]), "serviceIcon") {
		t.Fatal("reset", err)
	}
	edit.Operation = "card-add"
	edit.Key = "custom-charging"
	edit.Value = "EV charging"
	if err := site.change(edit); err != nil {
		t.Fatal(err)
	}
	if site.change(edit) == nil {
		t.Fatal("duplicate custom service ID accepted")
	}
	edit.Key = ""
	edit.Value = "adas"
	if err := site.change(edit); err != nil {
		t.Fatal(err)
	}
	var cards []map[string]string
	json.Unmarshal(site.Data["services"], &cards)
	edit.Operation = "card-move"
	edit.Key = "adas"
	edit.Index = len(cards) - 1
	edit.Value = "down"
	if site.change(edit) == nil {
		t.Fatal("moved past last item")
	}
	edit.Value = "up"
	if err := site.change(edit); err != nil {
		t.Fatal(err)
	}
	json.Unmarshal(site.Data["services"], &cards)
	if cards[len(cards)-2]["id"] != "adas" {
		t.Fatal("move lost ID")
	}
}

func TestNamedPartnerLogo(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "UI kit: Panorama; Name: Garage Alba; Brands: Alfa, BMW; Services: freni, gomme")
	if err != nil {
		t.Fatal(err)
	}
	logo := Edit{Operation: "logo-set", Page: "home", Section: "home-kit-partner-logos", Key: "BMW", Value: "panorama-coast.jpg", Original: "panorama-lift.jpg", Index: -1}
	for _, change := range []func(*Edit){
		func(e *Edit) { e.Value = "unknown-asset" },
		func(e *Edit) { e.Original = "unknown-asset" },
		func(e *Edit) { e.Key = "Unlisted" },
		func(e *Edit) { e.Index = 4 },
	} {
		bad := logo
		change(&bad)
		if site.change(bad) == nil {
			t.Fatal("accepted", bad)
		}
	}
	if err = site.change(logo); err != nil {
		t.Fatal(err)
	}
	if site.change(logo) == nil {
		t.Fatal("duplicate partner association")
	}
	for _, format := range []string{"hosted", "html", "wordpress"} {
		public, err := publicWebsite(site, format)
		if err != nil {
			t.Fatal(err)
		}
		for _, section := range public.Pages[0].Sections {
			if section.Type != "partner-logos" {
				continue
			}
			if len(section.Media) != 1 || section.Media[0].Partner != "BMW" || section.Media[0].Original != "" {
				t.Fatal("invalid public partner media", format)
			}
		}
	}
	if err = site.change(Edit{Operation: "text", Page: "home", Section: logo.Section, Key: "brands", Value: "Alfa"}); err != nil {
		t.Fatal(err)
	}
	for _, section := range site.Pages[0].Sections {
		if section.ID == logo.Section && len(section.Media) != 0 {
			t.Fatal("removed name retained its logo")
		}
	}
}

func TestHTMLExportRevisionSelection(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	var original Website
	if err := json.Unmarshal(seed, &original); err != nil {
		t.Fatal(err)
	}
	next, err := generatePrompt(seed, "Create a website for Rossi Autocarrozzeria in Milano.")
	if err != nil {
		t.Fatal(err)
	}
	renderer := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var site Website
		if r.URL.Path != "/v1/export/html" || json.NewDecoder(r.Body).Decode(&site) != nil {
			http.Error(w, "unexpected renderer input", 400)
			return
		}
		fmt.Fprint(w, historicalRecipe(site))
	}))
	defer renderer.Close()
	c := Config{DB: filepath.Join(t.TempDir(), "revisions.db"), RendererURL: renderer.URL, GatewayKey: token(), RendererKey: token()}
	store, err := openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	defer store.db.Close()
	if _, err = store.db.Exec("INSERT INTO projects VALUES ('sample','alice','test','fixture',2,1)"); err != nil {
		t.Fatal(err)
	}
	for i, site := range []Website{original, next} {
		if _, err = store.db.Exec("INSERT INTO revisions VALUES ('sample',?,'alice','fixture',?)", i+1, raw(site)); err != nil {
			t.Fatal(err)
		}
	}
	path := "/api/projects/sample/export/html"
	for _, tc := range []struct{ query, body string }{{"", "true"}, {"?source=saved-draft", "false"}} {
		w := send(store.routes(), "GET", path+tc.query, c.GatewayKey, "alice", nil)
		expect(t, w, 200)
		if w.Body.String() != tc.body {
			t.Fatalf("wrong revision for %s", tc.query)
		}
	}
	expect(t, send(store.routes(), "GET", path, c.GatewayKey, "bob", nil), 404)
	expect(t, send(store.routes(), "GET", "/api/projects/sample/export/wordpress", c.GatewayKey, "alice", nil), 404)
}

func TestStandaloneHTMLPackage(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, _ := generatePrompt(seed, "Create a website for Rossi Autocarrozzeria in Milano.")
	for _, fact := range [][2]string{{"phone", "+390200000000"}, {"gbpUrl", "https://maps.app.goo.gl/fixture"}, {"googleRating", "4.3"}, {"googleReviewCount", "27"}} {
		if err := s.change(Edit{Operation: "business", Key: fact[0], Value: fact[1]}); err != nil {
			t.Fatal(err)
		}
	}
	s, err := publicWebsite(s, "html")
	if err != nil {
		t.Fatal(err)
	}
	dist := t.TempDir()
	for _, dir := range []string{"assets", "licenses"} {
		if err = os.Mkdir(filepath.Join(dist, dir), 0700); err != nil {
			t.Fatal(err)
		}
	}
	for _, file := range []string{"assets/site-layout.css", "assets/atelier-bench-fixture.jpg", "assets/atelier-meter-fixture.jpg", "assets/atelier-brakes-fixture.jpg", "assets/atelier-tyres-fixture.jpg", "assets/atelier-engine-fixture.jpg", "licenses/workshop-photography.txt", "assets/lobby-officina-fixture.jpg", "assets/controllo-auto-officina-fixture.jpg", "assets/revisione-auto-01-fixture.jpg", "licenses/OFL-Outfit.txt", "licenses/LICENSE-Roboto.txt"} {
		if err = os.WriteFile(filepath.Join(dist, file), []byte("archive structure fixture"), 0600); err != nil {
			t.Fatal(err)
		}
	}
	a, err := nativePackage(Config{Dist: dist}, nil, s, true)
	if err != nil {
		t.Fatal(err)
	}
	detail := string(a["service-lamiera.html"])
	for _, want := range []string{"ab-service-hero-grid", "su preventivo", "2-5 giorni", "tel:+390200000000", "4,3 / 5", "27 recensioni", "https://maps.app.goo.gl/fixture"} {
		if !strings.Contains(detail, want) {
			t.Errorf("service export is missing %q", want)
		}
	}
	for _, route := range publicPages(s) {
		body := string(a[route.File])
		if !strings.Contains(body, "<main>") || strings.Contains(body, "<!-- wp:") || strings.Contains(body, "website-document") {
			t.Fatalf("invalid static route %s", route.File)
		}
	}
	for _, needle := range []string{"<nav", "<section", "<details", "service-lamiera.html", "home-booking", "home-hours", "home-process", "home-reviews", "loading=\"lazy\""} {
		if !bytes.Contains(a["index.html"], []byte(needle)) {
			t.Fatal(needle)
		}
	}
	for name := range a {
		if strings.HasSuffix(name, ".php") || strings.Contains(name, "theme.json") || strings.HasPrefix(name, "assets/index-") {
			t.Fatal(name)
		}
	}
}

func TestRequestSink(t *testing.T) {
	c := Config{DB: filepath.Join(t.TempDir(), "requests.db"), GatewayKey: token(), SiteOrigin: "http://example.localhost", TestSinkOrigins: map[string][]string{"qa": {"http://static.localhost"}}}
	s, err := openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	fixture, _ := recipes.Load("auto/repair/alpha@1")
	if _, err = s.db.Exec("INSERT INTO projects VALUES ('qa','alice','QA','request',1,1)"); err != nil {
		t.Fatal(err)
	}
	if _, err = s.db.Exec("INSERT INTO revisions VALUES ('qa',1,'alice','today',?)", fixture); err != nil {
		t.Fatal(err)
	}
	h := s.routes()
	in := leadRequest{Version: 1, RequestID: token(), Name: "QA", Phone: "00000000", Description: "Test"}
	post := func(origin string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", "/s/qa/requests", bytes.NewReader(raw(in)))
		r.Header.Set("Origin", origin)
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Authorization", "Bearer "+c.GatewayKey)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	expect(t, post("http://unconfigured.localhost"), 403)
	expect(t, post(c.SiteOrigin), 422)
	in.Consent = true
	expect(t, post(c.SiteOrigin), 200)
	expect(t, post("http://static.localhost"), 200)
	in.Description = "changed"
	expect(t, post(c.SiteOrigin), 409)
	var count int
	if err = s.db.QueryRow("SELECT count(*) FROM test_requests WHERE owner='alice' AND project='qa'").Scan(&count); err != nil || count != 1 {
		t.Fatal(count, err)
	}
	delete(c.TestSinkOrigins, "qa")
	expect(t, post(c.SiteOrigin), 503)
}

func TestPrivateExchange(t *testing.T) {
	c := Config{DB: filepath.Join(t.TempDir(), "qa.db"), GatewayKey: token()}
	s, err := openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, _ := generatePrompt(seed, "Create a website for Rossi Autocarrozzeria in Milano.")
	site.Pages[0].Sections[0].Hidden = true
	req := httptest.NewRequest("POST", "/", nil)
	req.Header.Set("X-Project-Owner", "alice")
	w := httptest.NewRecorder()
	if err = s.insertImport(w, req, site, "QA", "fixture"); err != nil {
		t.Fatal(err)
	}
	var origin Summary
	json.Unmarshal(w.Body.Bytes(), &origin)
	h := s.routes()
	fetch := func(id string) backupEnvelope {
		w := send(h, "GET", "/api/projects/"+id+"/export/project", c.GatewayKey, "alice", nil)
		expect(t, w, 200)
		var env backupEnvelope
		json.Unmarshal(w.Body.Bytes(), &env)
		return env
	}
	env := fetch(origin.ID)
	post := func(user string) *httptest.ResponseRecorder {
		return send(h, "POST", "/api/projects/restore", c.GatewayKey, user, env)
	}
	expect(t, post("bob"), 422)
	w = post("alice")
	expect(t, w, 201)
	var restored Summary
	json.Unmarshal(w.Body.Bytes(), &restored)
	second := fetch(restored.ID)
	if restored.ID == origin.ID || restored.Published != 0 || !bytes.Equal(raw(second.Snapshot.Site), raw(env.Snapshot.Site)) {
		t.Fatal("exchange lost authoring data")
	}
	expect(t, post("alice"), 200)
	env.Snapshot.Name = "changed"
	expect(t, post("alice"), 422)
}

func TestOfferAndGoalComposition(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "Garage Aurora offering brakes and diagnostics. Goal: fleet maintenance appointments.")
	if err != nil {
		t.Fatal(err)
	}
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	if len(cards) != 2 || cards[0]["id"] != "freni" || cards[1]["id"] != "diagnosi" {
		t.Fatal(cards)
	}
	if s.Pages[0].Sections[1].Layout["mode"] != "two-column" {
		t.Fatal("appointment discovery layout")
	}
	for _, bad := range []string{"NaN,2", "91,10", "42,-181", "bad"} {
		if _, err := generatePrompt(seed, "Automotive workshop; Coordinates: "+bad); err == nil {
			t.Fatal(bad)
		}
	}
}

func TestSuppliedCatalogFacts(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "Automotive workshop; Name: Prova; Services: Lavaggio cerchi; Products: Cerchi blu; Pricing: 25 EUR; Testimonial: Testo del cliente")
	if err != nil {
		t.Fatal(err)
	}
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	if len(cards) != 2 || cards[0]["name"] != "Lavaggio cerchi" || cards[1]["name"] != "Cerchi blu" {
		t.Fatal(cards)
	}
	facts := map[string]string{}
	for _, b := range s.Pages[0].Sections {
		facts[b.ID] = b.Content["body"]
	}
	if facts["home-pricing"] != "25 EUR" || facts["home-reviews"] != "Testo del cliente" {
		t.Fatal(facts)
	}
}

func TestRoutedPublication(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "Garage Vela in Torino offering brakes and diagnostics. Goal: estimate.")
	if err != nil {
		t.Fatal(err)
	}
	base := "https://example.org/officina/"
	pages := publicPages(site)
	index := string(sitemap(base, pages))
	if strings.Contains(index, "privacy.html") || !strings.Contains(index, base+"service-freni.html") {
		t.Fatal(index)
	}
	for _, p := range pages {
		if p.Title == "" || p.Description == "" {
			t.Fatalf("missing metadata for %s", p.File)
		}
	}
	// A saved composition from before the media selector can opt in without migrating.
	delete(site.Pages[0].Sections[0].Content, "presentation")
	cmd := Edit{Operation: "text", Page: "home", Section: site.Pages[0].Sections[0].ID, Key: "presentation", Value: "video"}
	if err = site.change(cmd); err != nil {
		t.Fatal(err)
	}
	cmd.Value = "unknown"
	if err = site.change(cmd); err == nil {
		t.Fatal("unknown Hero media accepted")
	}
	if publicBase("https://user:secret@example.org/") || publicBase("//example.org/") || !publicBase(base) {
		t.Fatal("export origin validation")
	}
}

func TestScopedSectionDesign(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	doc, err := generatePrompt(seed, "Garage Riva in Genova offering brakes. Goal: estimate.")
	if err != nil {
		t.Fatal(err)
	}
	hero := doc.Pages[0].Sections[0]
	command := Edit{Page: "home", Section: hero.ID, Operation: "style", Key: "height", Value: "screen"}
	if err = doc.change(command); err != nil {
		t.Fatal(err)
	}
	for _, target := range []string{"hosted", "html", "wordpress"} {
		out, err := publicWebsite(doc, target)
		if err != nil || out.Pages[0].Sections[0].Style["height"] != "screen" {
			t.Fatal(target, err)
		}
	}
	command.Value = "unknown"
	if doc.change(command) == nil {
		t.Fatal("accepted unknown option")
	}
	command.Value = "default"
	if err = doc.change(command); err != nil {
		t.Fatal(err)
	}
	if _, ok := doc.Pages[0].Sections[0].Style["height"]; ok {
		t.Fatal("reset did not restore inheritance")
	}
	header := doc.SharedSections[0]
	command = Edit{Page: "shared", Section: header.ID, Operation: "style", Key: "surface", Value: "ink"}
	if err = doc.change(command); err != nil {
		t.Fatal(err)
	}
	command.Key = "height"
	command.Value = "screen"
	if doc.change(command) == nil {
		t.Fatal("unsupported header control")
	}
	if err = doc.change(Edit{Operation: "add", Page: "home", Key: "new-proof", Value: "proof"}); err != nil {
		t.Fatal(err)
	}
	if b := doc.Pages[0].Sections[len(doc.Pages[0].Sections)-1]; b.Type != "text" || b.Content["body"] == "" {
		t.Fatal("missing trust copy")
	}
}

func TestEditorialEstimatePresentation(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	prompt := "Name: Officina Test; Services: tagliando, freni, gomme, diagnosi, clima, olio; Goal: estimate"
	classic, err := generatePrompt(seed, prompt)
	if err != nil || classic.Theme["ab-composition"] != "classic" {
		t.Fatalf("unexpected default composition: %v", err)
	}
	draft, err := generatePrompt(seed, prompt+"; Composition: editorial")
	if err != nil {
		t.Fatal(err)
	}
	for _, target := range []string{"hosted", "html", "wordpress"} {
		doc, err := publicWebsite(draft, target)
		if err != nil || doc.Theme["ab-composition"] != "editorial" {
			t.Fatalf("%s composition: %v", target, err)
		}
		photos := map[string]bool{}
		for _, section := range doc.Pages[0].Sections {
			if section.Type == "gallery" || section.Type == "hero" {
				for _, image := range section.Media {
					if image.Caption == "" {
						t.Fatalf("%s missing caption for %s", target, image.Asset)
					}
					photos[image.Asset] = true
				}
			}
		}
		var services []map[string]string
		if err := json.Unmarshal(doc.Data["services"], &services); err != nil {
			t.Fatal(err)
		}
		for _, card := range services {
			photos[card["img"]] = true
		}
		if len(photos) != 10 {
			t.Fatalf("%s expected ten distinct photos, got %d", target, len(photos))
		}
	}
}

func TestBuilderLibraryPreservesPurposeAndMedia(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	s, err := generatePrompt(seed, "Officina test; Services: freni, gomme; Goal: estimate")
	if err != nil {
		t.Fatal(err)
	}
	apply := func(e Edit) {
		t.Helper()
		e.Page = "home"
		if err := s.change(e); err != nil {
			t.Fatalf("%s: %v", e.Operation, err)
		}
	}
	for key, preset := range registry.Presets {
		apply(Edit{Operation: "add", Key: "new-" + key, Value: key})
		sections := s.Pages[0].Sections
		b := sections[len(sections)-1]
		if b.Purpose != key || b.Content["title"] != preset.Title {
			t.Fatal(key, b)
		}
		if b.Type == "booking" && (b.Content["action"] == "" || b.Content["target"] != "estimate") {
			t.Fatal("missing CTA", key)
		}
		if b.Type == "faq" && len(b.Items) == 0 {
			t.Fatal("missing questions", key)
		}
	}
	apply(Edit{Operation: "add", Key: "authorized-logos", Value: "partner-logos"})
	apply(Edit{Operation: "logo-add", Section: "authorized-logos", Value: "atelier-bench.jpg"})
	apply(Edit{Operation: "media", Section: "authorized-logos", Key: "caption", Value: "Fixture"})
	apply(Edit{Operation: "layout", Section: "authorized-logos", Value: "logo-grid"})
	apply(Edit{Operation: "layout", Section: "home-hero", Value: "split"})
	for _, format := range []string{"hosted", "html", "wordpress"} {
		projected, err := publicWebsite(s, format)
		if err != nil {
			t.Fatal(format, err)
		}
		sections := projected.Pages[0].Sections
		logos := sections[len(sections)-1]
		if len(logos.Media) != 1 || logos.Media[0].Caption != "Fixture" || logos.Layout["mode"] != "logo-grid" {
			t.Fatal(format, logos)
		}
		if sections[0].Layout["details"] != "carry" {
			t.Fatal(format, "hero details lost")
		}
	}
	if err := s.change(Edit{Operation: "logo-add", Page: "home", Section: "authorized-logos", Value: "foreign-file"}); err == nil {
		t.Fatal("accepted unknown asset")
	}
}

func TestUniversalSharedSectionsAndIdentity(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "Officina Torino; Services: freni, gomme; Goal: estimate")
	if err != nil {
		t.Fatal(err)
	}
	apply := func(e Edit) {
		t.Helper()
		if err := site.change(e); err != nil {
			t.Fatalf("%s: %v", e.Operation, err)
		}
	}
	header := site.SharedSections[0].ID
	apply(Edit{Operation: "duplicate", Page: "shared", Section: header, Key: "second-header"})
	apply(Edit{Operation: "text", Page: "shared", Section: "second-header", Key: "title", Value: "Service desk"})
	apply(Edit{Operation: "move", Page: "shared", Section: "second-header", Index: 0, Value: "bottom"})
	if site.SharedSections[0].Placement != "bottom" || site.SharedSections[1].Content["title"] == "Service desk" {
		t.Fatal("shared copy was not independently moved and edited")
	}
	if site.change(Edit{Operation: "duplicate", Page: "home", Section: "home-hero", Key: header}) == nil {
		t.Fatal("allowed an existing shared ID")
	}
	apply(Edit{Operation: "visibility", Page: "shared", Section: "second-header"})
	for _, format := range []string{"hosted", "html", "wordpress"} {
		public, err := publicWebsite(site, format)
		if err != nil {
			t.Fatal(err)
		}
		if slices.ContainsFunc(public.SharedSections, func(b Section) bool { return b.ID == "second-header" }) {
			t.Fatal("hidden shared copy in", format)
		}
	}
	apply(Edit{Operation: "visibility", Page: "shared", Section: "second-header"})
	apply(Edit{Operation: "token", Key: "ab-website-theme", Value: "dark"})
	apply(Edit{Operation: "theme", Key: "color-bg", Value: "#283042"})
	apply(Edit{Operation: "token", Key: "ab-website-theme", Value: "light"})
	apply(Edit{Operation: "token", Key: "ab-website-theme", Value: "dark"})
	if site.Theme["color-bg"] != "#283042" {
		t.Fatal("custom dark palette was lost")
	}
	for _, invalid := range []string{"missing", "faq,faq", "service-detail"} {
		if site.change(Edit{Operation: "navigation", Value: invalid}) == nil {
			t.Fatal("accepted invalid navigation", invalid)
		}
	}
	apply(Edit{Operation: "page-add", Page: "page-story", Value: "Workshop"})
	apply(Edit{Operation: "navigation", Value: "page-story,faq"})
	apply(Edit{Operation: "page-remove", Page: "page-story"})
	if !slices.Equal(site.Navigation, []string{"faq"}) {
		t.Fatal("removed page remained in navigation")
	}
	if site.change(Edit{Operation: "brand", Key: "favicon", Value: "unknown-image"}) == nil {
		t.Fatal("accepted unknown favicon")
	}
	if strings.Contains(wpPhoto(Media{Asset: "logo"}, map[string]string{"logo": "logo.png"}), "figcaption") {
		t.Fatal("Gutenberg omits the caption element for uncaptioned images")
	}
}

// Reference ramps from XX's BrandPalette, rounded to eight-bit sRGB.
func TestCompanyPaletteMatchesXX(t *testing.T) {
	for base, ramp := range map[string]string{
		"#00ff00": "#eefbed #d5fed0 #adffa6 #7dff75 #00ff00 #00d100 #00a600 #006b00 #003000",
		"#2463eb": "#e8effa #c3d7fa #8eb3f8 #5a8df3 #2463eb #1b51c6 #1240a3 #072872 #011141",
	} {
		shades := brandShades(hexRGB(base))
		for i, want := range strings.Fields(ramp) {
			if got := shades[i+1].hex(); got != want {
				t.Fatalf("%s shade %d: %s, want %s", base, (i+1)*100, got, want)
			}
		}
		for i := range shades {
			for _, bg := range []string{"#ffffff", "#19212c", "#a6a6a6"} {
				surface := hexRGB(bg)
				ink := hexRGB(companyIconInk(shades, i, surface))
				if ratio := contrastRatio(ink.luminance(), surface.luminance()); ratio < 4.5 {
					t.Fatalf("%s/%d on %s: contrast %.2f", base, i*100, bg, ratio)
				}
			}
		}
	}
}

func TestCompanyPaletteContrastAcrossAccents(t *testing.T) {
	accents := []string{"#facc15", "#dc2626", "#2463eb", "#16a34a", "#f97316", "#7c3aed", "#000000", "#f7f7f5"}
	for n := uint32(7); len(accents) < 208; n = n*1664525 + 1013904223 {
		accents = append(accents, fmt.Sprintf("#%06x", n>>8))
	}
	for _, base := range accents {
		shades := brandShades(hexRGB(base))
		if shades[5].hex() != base {
			t.Fatalf("%s: shade 500 is %s", base, shades[5].hex())
		}
		for i := range shades {
			if i > 0 && shades[i].lab()[0] > shades[i-1].lab()[0]+1e-6 {
				t.Fatalf("%s: shade %d is lighter than shade %d", base, i*100, (i-1)*100)
			}
			// --service-ink and --cd-on-accent pick black or white for every fill.
			if fill := shades[i].luminance(); max(contrastRatio(fill, 0), contrastRatio(fill, 1)) < 4.5 {
				t.Fatalf("%s/%d: no 4.5:1 ink", base, i*100)
			}
			for _, bg := range []string{"#ffffff", "#19212c", "#a6a6a6", "#242a2d"} {
				surface := hexRGB(bg)
				if ratio := contrastRatio(hexRGB(companyIconInk(shades, i, surface)).luminance(), surface.luminance()); ratio < 4.5 {
					t.Fatalf("%s/%d on %s: contrast %.2f", base, i*100, bg, ratio)
				}
			}
		}
		for _, theme := range []map[string]string{
			{"color-surface": "#ffffff", "color-bg": "#f1f1f1", "color-ink": "#2e343f"},
			{"color-surface": "#242a2d", "color-bg": "#171b1d", "color-ink": "#f3f3ef"},
		} {
			site := Website{Theme: maps.Clone(theme)}
			site.Theme["color-accent"] = base
			site.deriveCompanyPalette()
			check := func(token, on string, min float64) {
				if ratio := contrastRatio(hexRGB(site.Theme[token]).luminance(), hexRGB(on).luminance()); ratio < min {
					t.Fatalf("%s %s %s on %s: contrast %.2f", base, token, site.Theme[token], on, ratio)
				}
			}
			check("ab-on-accent", base, 4.5)
			check("ab-on-accent-hover", shades[6].hex(), 4.5)
			check("ab-accent-ink", theme["color-surface"], 4.5)
			check("ab-accent-ink", theme["color-bg"], 4.5)
			for _, share := range []float64{.07, .1} {
				wash := hexRGB(theme["color-surface"])
				for i := range wash {
					wash[i] += share * (shades[5][i] - wash[i])
				}
				check("ab-accent-ink", wash.hex(), 4.5)
			}
			check("ab-accent-ink-inverse", "#19212c", 4.5)
			check("ab-accent-ink-inverse", "#11282b", 4.5)
			if hexRGB(theme["color-ink"]).luminance() < .18 {
				check("ab-accent-ink-inverse", theme["color-ink"], 4.5)
			}
			for i := range shades {
				check(fmt.Sprintf("ab-icon-%d", i*100), theme["color-surface"], 3)
			}
		}
	}
	for base, side := range map[string][]int{"#050505": {6, 7}, "#0a0a0a": {6, 7, 8, 9}, "#f7f7f5": {1, 2, 3, 4}} {
		shades := brandShades(hexRGB(base))
		for _, i := range side {
			if shades[i].hex() == shades[i-1].hex() {
				t.Fatalf("%s: shades %d and %d collapse to %s", base, (i-1)*100, i*100, shades[i].hex())
			}
		}
	}
}

func TestDecodeAcceptsEveryValidJSONMediaType(t *testing.T) {
	for ct, want := range map[string]int{
		"application/json":                    200,
		"application/json; charset=utf-8":     200,
		"Application/JSON;charset=UTF-8":      200,
		"  application/json  ; charset=utf-8": 200,
		"application/json;":                   200,
		"":                                    415,
		"text/json":                           415,
		"application/jsonp":                   415,
		"application/json/extra":              415,
		"multipart/form-data; boundary=x":     415,
		"application/x-www-form-urlencoded":   415,
	} {
		r := httptest.NewRequest("POST", "/", strings.NewReader(`{"a":1}`))
		if ct != "" {
			r.Header.Set("Content-Type", ct)
		}
		var v struct{ A int }
		code := 200
		if err := decode(r, &v); err != nil {
			code = err.(fault).code
		}
		if code != want || want == 200 && v.A != 1 {
			t.Errorf("Content-Type %q: status %d (value %d), want %d", ct, code, v.A, want)
		}
	}
}

func TestEditorStartupRequiresItsConfiguration(t *testing.T) {
	for _, key := range []string{"", "short", strings.Repeat("k", 31)} {
		if _, err := editor(Config{EditorKey: key}); err == nil {
			t.Errorf("editor accepted EditorKey %q", key)
		}
	}
	h, err := editor(Config{EditorKey: token() + token()})
	if err != nil || h == nil {
		t.Fatalf("valid editor configuration rejected: %v", err)
	}
	gw := Config{GatewayKey: token(), RendererKey: token(), SessionKey: token(), CoreURL: "http://127.0.0.1:1", RendererURL: "http://127.0.0.1:2",
		AppOrigin: "http://app.localhost", SiteOrigin: "http://web.localhost", Users: map[string]string{"alice": mustHash(t, "pw")}}
	if _, err := gateway(gw); err != nil {
		t.Fatalf("gateway without editor must still start: %v", err)
	}
	gw.EditorKey = token() + token()
	if _, err := gateway(gw); err == nil {
		t.Error("gateway silently dropped the editor when EditorKey was set without EditorURL")
	}
	gw.EditorURL = "http://127.0.0.1:3"
	if _, err := gateway(gw); err != nil {
		t.Errorf("complete editor configuration rejected: %v", err)
	}
	gw.EditorKey = "short"
	if _, err := gateway(gw); err == nil {
		t.Error("gateway accepted a weak EditorKey")
	}
}

func TestRecipeSeedFailsInsteadOfReturningAnEmptySeed(t *testing.T) {
	for _, key := range []string{"", "missing/recipe@1"} {
		if seed, err := recipeSeed(key); err == nil || seed != nil {
			t.Errorf("recipeSeed(%q) = %d bytes, %v; want an error", key, len(seed), err)
		}
	}
	seed, err := recipeSeed("auto/repair/alpha@1")
	var site Website
	if err != nil || json.Unmarshal(seed, &site) != nil || len(site.Data["services"]) == 0 {
		t.Fatalf("registered recipe must load and parse: %v", err)
	}
}

func TestRenderHTMLNeverSendsATruncatedPageOnTemplateFailure(t *testing.T) {
	broken := template.Must(template.New("t").Funcs(template.FuncMap{"fail": func() (string, error) { return "", errors.New("render failed") }}).
		Parse("<html><body>partial output {{fail}}</body></html>"))
	w := httptest.NewRecorder()
	renderHTML(w, broken, 200, nil)
	if w.Code != 500 || strings.Contains(w.Body.String(), "partial") || strings.Contains(w.Body.String(), "render failed") || !strings.Contains(w.Header().Get("Content-Type"), "json") {
		t.Fatalf("template failure: status %d body %q", w.Code, w.Body.String())
	}
	ok := httptest.NewRecorder()
	renderHTML(ok, template.Must(template.New("t").Parse("<p>{{.}}</p>")), 404, "hello")
	if ok.Code != 404 || ok.Body.String() != "<p>hello</p>" || !strings.HasPrefix(ok.Header().Get("Content-Type"), "text/html") {
		t.Fatalf("successful render changed: %d %q", ok.Code, ok.Body.String())
	}
}

func TestImportSiteAcceptsValidZIPMediaTypes(t *testing.T) {
	c := Config{DB: filepath.Join(t.TempDir(), "import.db"), GatewayKey: token()}
	s, err := openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	h := s.routes()
	zipBytes, err := (archive{"index.html": []byte("<!doctype html><html><body><h1>Hi</h1></body></html>")}).zip()
	if err != nil {
		t.Fatal(err)
	}
	sendZip := func(ct, name string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", "/api/projects/import?name="+name, bytes.NewReader(zipBytes))
		if ct != "" {
			r.Header.Set("Content-Type", ct)
		}
		r.Header.Set("Authorization", "Bearer "+c.GatewayKey)
		r.Header.Set("X-Project-Owner", "alice")
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	for i, ct := range []string{"application/zip", "Application/ZIP", "application/zip; charset=binary", "  application/zip  ;"} {
		expect(t, sendZip(ct, fmt.Sprintf("Pkg-%d", i)), 201)
	}
	for _, ct := range []string{"", "application/json", "application/zip-compressed", "text/plain", "application/x-zip-compressed"} {
		expect(t, sendZip(ct, "Bad"), 415)
	}
}

func TestArgon2idPasswordMigrationAndRejection(t *testing.T) {
	h1, err := HashPassword("same-secret")
	if err != nil {
		t.Fatal(err)
	}
	h2, err := HashPassword("same-secret")
	if err != nil {
		t.Fatal(err)
	}
	if h1 == h2 || !strings.HasPrefix(h1, "$argon2id$v=19$") {
		t.Fatalf("expected distinct salted Argon2id hashes, got %q and %q", h1, h2)
	}
	legacyDigest := sha256.Sum256([]byte("legacy-pass-123"))
	legacyHex := hex.EncodeToString(legacyDigest[:])
	baseCfg := Config{
		GatewayKey: token(), RendererKey: token(), SessionKey: token(),
		CoreURL: "http://127.0.0.1:1", RendererURL: "http://127.0.0.1:2",
		AppOrigin: "http://app.localhost", SiteOrigin: "http://web.localhost",
		Users: map[string]string{"owner": legacyHex},
	}
	if _, err := gateway(baseCfg); err == nil {
		t.Fatal("gateway accepted unmigrated unsalted SHA-256 hash")
	}
	cfgPath := filepath.Join(t.TempDir(), "gateway.json")
	rawCfg, err := json.Marshal(map[string]any{
		"Listen": "127.0.0.1:9999", "CoreURL": baseCfg.CoreURL, "RendererURL": baseCfg.RendererURL,
		"GatewayKey": baseCfg.GatewayKey, "RendererKey": baseCfg.RendererKey,
		"AppOrigin": baseCfg.AppOrigin, "SiteOrigin": baseCfg.SiteOrigin, "SessionKey": baseCfg.SessionKey,
		"Users": map[string]string{"owner": legacyHex, "fresh": h1},
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(cfgPath, rawCfg, 0600); err != nil {
		t.Fatal(err)
	}
	n, err := MigrateGatewayUsers(cfgPath)
	if err != nil || n != 1 {
		t.Fatalf("first migration count=%d err=%v, want 1 nil", n, err)
	}
	n2, err := MigrateGatewayUsers(cfgPath)
	if err != nil || n2 != 0 {
		t.Fatalf("second migration count=%d err=%v, want 0 nil", n2, err)
	}
	info, err := os.Stat(cfgPath)
	if err != nil || info.Mode().Perm() != 0600 {
		t.Fatalf("migrated config permissions=%v, want 0600", info.Mode().Perm())
	}
	migratedBytes, err := os.ReadFile(cfgPath)
	if err != nil {
		t.Fatal(err)
	}
	var migratedCfg Config
	if err := json.Unmarshal(migratedBytes, &migratedCfg); err != nil {
		t.Fatal(err)
	}
	if !strings.HasPrefix(migratedCfg.Users["owner"], "$argon2id-sha256$v=19$") || migratedCfg.Users["fresh"] != h1 || migratedCfg.Listen != "127.0.0.1:9999" {
		t.Fatalf("unexpected migrated Users or lost fields: %+v", migratedCfg.Users)
	}
	h, err := gateway(migratedCfg)
	if err != nil {
		t.Fatalf("gateway rejected migrated config: %v", err)
	}
	login := func(user, pw string) int {
		r := httptest.NewRequest("POST", baseCfg.AppOrigin+"/login", strings.NewReader("user="+user+"&password="+pw))
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		r.Header.Set("Origin", baseCfg.AppOrigin)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	if got := login("owner", "legacy-pass-123"); got != 303 {
		t.Fatalf("migrated account login status=%d, want 303", got)
	}
	if got := login("owner", "wrong"); got != 401 {
		t.Fatalf("wrong password status=%d, want 401", got)
	}
	if got := login("fresh", "same-secret"); got != 303 {
		t.Fatalf("fresh argon2id login status=%d, want 303", got)
	}
	if got := login("unknown", "same-secret"); got != 401 {
		t.Fatalf("unknown user status=%d, want 401", got)
	}
}

func TestLoginRateLimitingAndBounding(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	clock := func() time.Time { return now }
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "[]") }))
	defer backend.Close()
	c := Config{
		GatewayKey: token(), RendererKey: token(), SessionKey: token(),
		CoreURL: backend.URL, RendererURL: backend.URL,
		AppOrigin: "http://app.localhost", SiteOrigin: "http://web.localhost",
		Users: map[string]string{"alice": mustHash(t, "good-pass")},
	}
	h, _, err := gatewayWithClock(c, clock)
	if err != nil {
		t.Fatal(err)
	}
	attempt := func(ip, user, pw string) *httptest.ResponseRecorder {
		r := httptest.NewRequest("POST", c.AppOrigin+"/login", strings.NewReader("user="+user+"&password="+pw))
		r.RemoteAddr = ip + ":4321"
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		r.Header.Set("Origin", c.AppOrigin)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w
	}
	for i := 0; i < maxFailsPerPair; i++ {
		expect(t, attempt("192.0.2.10", "alice", "wrong"), 401)
	}
	// 6th attempt must be blocked even with the valid password, with Retry-After set.
	blocked := attempt("192.0.2.10", "alice", "good-pass")
	expect(t, blocked, 429)
	if blocked.Header().Get("Retry-After") == "" {
		t.Fatal("missing Retry-After on 429")
	}
	// Another IP is unaffected until its own limit; after the window elapses, original IP recovers.
	expect(t, attempt("192.0.2.11", "alice", "good-pass"), 303)
	now = now.Add(loginWindow + time.Second)
	expect(t, attempt("192.0.2.10", "alice", "good-pass"), 303)

	// Per-IP spraying across distinct accounts also locks out.
	for i := 0; i < maxFailsPerIP; i++ {
		expect(t, attempt("192.0.2.20", fmt.Sprintf("user%d", i), "wrong"), 401)
	}
	expect(t, attempt("192.0.2.20", "alice", "good-pass"), 429)

	// Limiter memory stays strictly bounded even under flood keys.
	lim := newLoginLimiter(clock)
	for i := 0; i < maxLimiterEntries+500; i++ {
		lim.fail(fmt.Sprintf("10.0.%d.%d", i/250, i%250), fmt.Sprintf("u%d", i))
	}
	if len(lim.entries) > maxLimiterEntries {
		t.Fatalf("limiter grew to %d entries, max %d", len(lim.entries), maxLimiterEntries)
	}
}

func TestSessionRevocationAndCookieSecurity(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	clock := func() time.Time { return now }
	backend := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) { fmt.Fprint(w, "[]") }))
	defer backend.Close()
	c := Config{
		GatewayKey: token(), RendererKey: token(), SessionKey: token(),
		CoreURL: backend.URL, RendererURL: backend.URL,
		AppOrigin: "https://app.example.test", SiteOrigin: "https://example.test",
		Users: map[string]string{"alice": mustHash(t, "pw-a"), "bob": mustHash(t, "pw-b")},
	}
	h, sessions, err := gatewayWithClock(c, clock)
	if err != nil {
		t.Fatal(err)
	}
	login := func(user, pw string) *http.Cookie {
		r := httptest.NewRequest("POST", c.AppOrigin+"/login", strings.NewReader("user="+user+"&password="+pw))
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
		r.Header.Set("Origin", c.AppOrigin)
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		expect(t, w, 303)
		return w.Result().Cookies()[0]
	}
	callProjects := func(cookie *http.Cookie) int {
		r := httptest.NewRequest("GET", c.AppOrigin+"/api/projects", nil)
		if cookie != nil {
			r.AddCookie(cookie)
		}
		w := httptest.NewRecorder()
		h.ServeHTTP(w, r)
		return w.Code
	}
	cookieA := login("alice", "pw-a")
	if !cookieA.HttpOnly || !cookieA.Secure || cookieA.SameSite != http.SameSiteStrictMode || cookieA.Path != "/" || cookieA.MaxAge != 28800 {
		t.Fatalf("insecure cookie flags: %+v", cookieA)
	}
	cookieA2 := login("alice", "pw-a")
	cookieB := login("bob", "pw-b")
	if callProjects(cookieA) != 200 || callProjects(cookieA2) != 200 || callProjects(cookieB) != 200 {
		t.Fatal("valid sessions rejected")
	}
	// Logout CSRF check: missing Origin must fail 403 and NOT revoke cookieA.
	rNoOrig := httptest.NewRequest("POST", c.AppOrigin+"/logout", nil)
	rNoOrig.AddCookie(cookieA)
	wNoOrig := httptest.NewRecorder()
	h.ServeHTTP(wNoOrig, rNoOrig)
	expect(t, wNoOrig, 403)
	if callProjects(cookieA) != 200 {
		t.Fatal("cross-origin logout revoked session")
	}
	// Valid logout revokes cookieA server-side while leaving cookieA2 active.
	rOut := httptest.NewRequest("POST", c.AppOrigin+"/logout", nil)
	rOut.Header.Set("Origin", c.AppOrigin)
	rOut.AddCookie(cookieA)
	wOut := httptest.NewRecorder()
	h.ServeHTTP(wOut, rOut)
	expect(t, wOut, 303)
	if got := callProjects(cookieA); got != 401 {
		t.Fatalf("replayed logged-out cookie got %d, want 401", got)
	}
	if got := callProjects(cookieA2); got != 200 {
		t.Fatalf("other active session got %d, want 200", got)
	}
	// Revoking all sessions for alice leaves bob intact, and a fresh alice login still works.
	sessions.revokeUser("alice")
	if got := callProjects(cookieA2); got != 401 {
		t.Fatalf("revoked user session got %d, want 401", got)
	}
	if got := callProjects(cookieB); got != 200 {
		t.Fatalf("other user session got %d, want 200", got)
	}
	now = now.Add(time.Millisecond)
	cookieA3 := login("alice", "pw-a")
	if got := callProjects(cookieA3); got != 200 {
		t.Fatalf("fresh login after revokeUser got %d, want 200", got)
	}
	// Session expires after 8h.
	now = now.Add(8*time.Hour + time.Second)
	if got := callProjects(cookieA3); got != 401 {
		t.Fatalf("expired session got %d, want 401", got)
	}
	// Revoked store stays bounded.
	for i := 0; i < maxRevokedEntries+200; i++ {
		sessions.revoke(fmt.Sprintf("sid-%d", i), now.Add(time.Hour).Unix())
	}
	if len(sessions.revoked) > maxRevokedEntries {
		t.Fatalf("revoked store grew to %d, max %d", len(sessions.revoked), maxRevokedEntries)
	}
}

func TestAuthorizationOwnershipAndServiceAuth(t *testing.T) {
	c := Config{DB: filepath.Join(t.TempDir(), "auth.db"), GatewayKey: token(), GeneratorKey: token(), RendererKey: token(), EditorKey: token()}
	s, err := openStore(c)
	if err != nil {
		t.Fatal(err)
	}
	defer s.db.Close()
	seed, _ := recipes.Load("auto/repair/alpha@1")
	var site Website
	json.Unmarshal(seed, &site)
	tx, err := s.db.Begin()
	if err != nil {
		t.Fatal(err)
	}
	if _, err = tx.Exec("INSERT INTO projects(id,name,owner,request_key,head,published) VALUES('p1','AliceSite','alice','req1',1,0)"); err != nil {
		t.Fatal(err)
	}
	if err = save(t.Context(), tx, "p1", 1, "alice", site); err != nil {
		t.Fatal(err)
	}
	if err = tx.Commit(); err != nil {
		t.Fatal(err)
	}
	h := s.routes()
	// Path traversal without X-Project-Owner cannot bypass the auth gate on /s/.
	req := httptest.NewRequest("GET", "/s/../api/projects", nil)
	req.Header.Set("Authorization", "Bearer "+c.GatewayKey)
	w := httptest.NewRecorder()
	h.ServeHTTP(w, req)
	expect(t, w, 401)
	// Weak/missing service key must fail.
	expect(t, send(h, "GET", "/api/projects/p1", "", "alice", nil), 401)
	expect(t, send(h, "GET", "/api/projects/p1", "short-key", "alice", nil), 401)
	// Cross-tenant denials across all endpoints.
	for _, call := range [][2]string{
		{"GET", "/api/projects/p1"},
		{"GET", "/api/projects/p1/revisions/1"},
		{"GET", "/api/projects/p1/export/html?source=saved-draft"},
		{"GET", "/api/projects/p1/export/project"},
		{"GET", "/preview/p1/"},
		{"POST", "/api/projects/p1/publish"},
	} {
		expect(t, send(h, call[0], call[1], c.GatewayKey, "bob", map[string]int{"baseRevision": 1}), 404)
	}
	// Serve rejects weak/missing service keys at startup.
	for _, role := range []string{"projects", "generator", "renderer"} {
		p := filepath.Join(t.TempDir(), role+".json")
		if err := os.WriteFile(p, []byte(`{"Listen":"127.0.0.1:0","DB":"/tmp/x.db","Dist":"/tmp"}`), 0600); err != nil {
			t.Fatal(err)
		}
		if err := Serve(role, p); err == nil {
			t.Errorf("Serve(%q) accepted missing service key", role)
		}
	}
}

func TestSearchMetadataAndRedirects(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "Garage Vela in Torino. Address: Via Po 3. Phone: +39 011 123456. Coordinates: 45.07, 7.68. Services: brakes. Goal: estimate.")
	if err != nil {
		t.Fatal(err)
	}
	var cards []map[string]string
	json.Unmarshal(site.Data["services"], &cards)
	for _, e := range []Edit{{Operation: "page-seo", Page: "service-detail", Section: cards[0]["id"], Key: "title", Value: "Freni a Torino"}, {Operation: "business", Key: "openingHours", Value: "Lun–Ven 08:00–18:30\nSab 8:00-12:30 | Domenica chiuso"}} {
		if err = site.change(e); err != nil {
			t.Fatal(e.Operation, err)
		}
	}
	for _, section := range site.Pages[0].Sections {
		if section.Type == "map" {
			section.Content["radius"] = "15"
		}
	}
	for _, e := range []Edit{{Operation: "page-add", Page: "page-promo", Value: "Promo"}, {Operation: "page-seo", Page: "about", Key: "title", Value: "Chi siamo a Torino"}, {Operation: "page-slug", Page: "page-promo", Value: "offerte"}} {
		if err = site.change(e); err != nil {
			t.Fatal(e.Operation, err)
		}
	}
	if site.change(Edit{Operation: "page-slug", Page: "about", Value: "chi"}) == nil || site.change(Edit{Operation: "page-seo", Page: "service-detail", Key: "title", Value: "x"}) == nil {
		t.Fatal("structural pages must keep their address and per-service metadata")
	}
	base := "https://example.org/officina/"
	public, _ := publicWebsite(site, "html")
	pages := publicPages(public)
	if to := redirectFile(public, pages, "page-promo.html"); to != "page-offerte.html" || redirectFile(public, pages, "page-missing.html") != "" {
		t.Fatal("redirect", to)
	}
	home, about, service := pages[0], pages[slices.IndexFunc(pages, func(p publicPage) bool { return p.Slug == "about" })], pages[slices.IndexFunc(pages, func(p publicPage) bool { return p.Slug == "service-detail" })]
	head := publicHead(public, home, base)
	for _, want := range []string{`"@type":"AutoRepair"`, `"streetAddress":"Via Po 3"`, `"telephone":"+39 011 123456"`, `"latitude":45.07`, `<link rel="canonical" href="` + base + `">`} {
		if !strings.Contains(head, want) {
			t.Fatalf("missing %s in %s", want, head)
		}
	}
	for _, want := range []string{`"dayOfWeek":["Monday","Tuesday","Wednesday","Thursday","Friday"]`, `"closes":"12:30"`, `"opens":"08:00"`, `"geoRadius":15000`} {
		if !strings.Contains(head, want) {
			t.Fatalf("missing %s in %s", want, head)
		}
	}
	if strings.Contains(head, "Sunday") || strings.Contains(head, "chiuso") {
		t.Fatal("unparsed hours were published:", head)
	}
	if h := publicHead(public, pages[slices.IndexFunc(pages, func(p publicPage) bool { return p.Item == cards[0]["id"] })], base); !strings.Contains(h, "<title>Freni a Torino</title>") {
		t.Fatal(h)
	}
	if strings.Contains(head, "noindex") || strings.Contains(head, "BreadcrumbList") {
		t.Fatal("unsupported or invented fact:", head)
	}
	if h := publicHead(public, about, base); !strings.Contains(h, "<title>Chi siamo a Torino</title>") || !strings.Contains(h, `"@type":"BreadcrumbList"`) || strings.Contains(h, "AutoRepair") {
		t.Fatal(h)
	}
	if h := publicHead(public, service, base); !strings.Contains(h, `"position":3`) || !strings.Contains(h, `"@type":"Service"`) || !strings.Contains(h, `"@type":"BreadcrumbList"`) || strings.Contains(h, "AggregateRating") {
		t.Fatal(h)
	}
	// Seeded sample prices like "da €89" become Offer nodes; ratings stay absent.
	if price := cards[0]["price"]; price != "" {
		if h := publicHead(public, service, base); !strings.Contains(h, `"@type":"Offer"`) || !strings.Contains(h, `"priceCurrency":"EUR"`) {
			t.Fatal("expected Offer for priced service:", h)
		}
	}
	if !strings.Contains(publicHead(public, about, ""), "noindex") {
		t.Fatal("an unpublished export without an address must stay noindex")
	}
	public.Public = true
	if strings.Contains(publicHead(public, about, ""), "noindex") || strings.Contains(string(robots("")), "Sitemap") {
		t.Fatal("published export without an address stays indexable and names no sitemap")
	}
}

func TestValidSocial(t *testing.T) {
	for value, want := range map[string]bool{
		"": true,
		"instagram|https://www.instagram.com/alpha":                     true,
		"whatsapp|https://wa.me/393331234567":                           true,
		"youtube|https://youtu.be/abc·tiktok|https://www.tiktok.com/@a": true,
		"other|https://www.alphagarage.it/blog|Our blog":                true,
		"instagram|https://facebook.com/alpha":                          false,
		"instagram|http://instagram.com/alpha":                          false,
		"instagram|https://user:pw@instagram.com/alpha":                 false,
		"instagram|https://instagram.com":                               false,
		"instagram|https://evilinstagram.com/alpha":                     false,
		"other|https://alphagarage.it":                                  false,
		"other|https://localhost/x|Local":                               false,
		"other|https://127.0.0.1/x|Local":                               false,
		"other|https://intranet/x|Local":                                false,
		"unknown|https://example.com/x":                                 false,
	} {
		if got := validSocial(value); got != want {
			t.Errorf("validSocial(%q) = %v, want %v", value, got, want)
		}
	}
}

func TestServicePageSections(t *testing.T) {
	seed, _ := recipes.Load("auto/repair/alpha@1")
	site, err := generatePrompt(seed, "Name: Officina pilota; Services: diagnosi, carrozzeria")
	if err != nil {
		t.Fatal(err)
	}
	for range 2 {
		site.prepareWorkshopSections()
	}
	i := slices.IndexFunc(site.Pages, func(p Page) bool { return p.Slug == "service-detail" })
	if i < 0 || len(site.Pages[i].Sections) != 4 {
		t.Fatalf("service page should have intro and related sections after repeated preparation: %+v", site.Pages[i].Sections)
	}
	intro, related := site.Pages[i].Sections[0], site.Pages[i].Sections[1]
	if intro.Content["action"] == "" || related.Variant != "related" || related.Content["title"] == "" {
		t.Fatalf("service sections lack editable copy: %+v %+v", intro.Content, related.Content)
	}
	for _, e := range []Edit{{Operation: "text", Page: "service-detail", Section: intro.ID, Key: "action", Value: "Prenota"}, {Operation: "text", Page: "service-detail", Section: related.ID, Key: "title", Value: "Altri lavori"}} {
		if err = site.change(e); err != nil {
			t.Fatal(e, err)
		}
	}
	if site.Pages[i].Sections[0].Content["action"] != "Prenota" || site.Pages[i].Sections[1].Content["title"] != "Altri lavori" {
		t.Fatal("service section edits did not apply")
	}
	if _, ok := intro.Content["highlights"]; !ok {
		t.Fatal("service intro should expose a highlights field")
	}
	for _, e := range []Edit{{Operation: "text", Page: "service-detail", Section: intro.ID, Key: "highlights", Value: "Garanzia 12 mesi · Preventivo gratuito"}, {Operation: "text", Page: "service-detail", Section: intro.ID, Key: "highlightIcons", Value: "wrench · auto"}} {
		if err = site.change(e); err != nil {
			t.Fatal(e, err)
		}
	}
	if site.Pages[i].Sections[0].Content["highlights"] != "Garanzia 12 mesi · Preventivo gratuito" {
		t.Fatal("highlight edit did not apply")
	}
	read := func(key string) string {
		var cards []map[string]string
		json.Unmarshal(site.Data["services"], &cards)
		return cards[0][key]
	}
	sampleID := read("id")
	if _, known := serviceSamples[sampleID]; !known || read("highlights") == "" || read("includes") == "" || strings.Contains(read("highlights"), "Garanzia 12 mesi") {
		t.Fatalf("service %q should carry its own sample highlights and included list: %q", sampleID, read("highlights"))
	}
	if err = site.change(Edit{Operation: "card", Key: "highlights", Index: 0, Value: "Garanzia 12 mesi · Ritiro a domicilio"}); err != nil || read("highlights") != "Garanzia 12 mesi · Ritiro a domicilio" {
		t.Fatalf("card highlights edit failed: %v %q", err, read("highlights"))
	}
	if err = site.change(Edit{Operation: "card", Key: "highlightIcons", Index: 0, Value: "wrench · none"}); err != nil || read("highlightIcons") != "wrench · none" {
		t.Fatalf("card highlight icons edit failed: %v %q", err, read("highlightIcons"))
	}
	if site.change(Edit{Operation: "card", Key: "highlights", Index: 0, Value: "a · b · c · d · e"}) == nil || site.change(Edit{Operation: "card", Key: "highlightIcons", Index: 0, Value: "not-an-icon"}) == nil {
		t.Fatal("invalid card highlights should be rejected")
	}
	if err = site.change(Edit{Operation: "card", Key: "price", Index: 0, Value: " da €149 "}); err != nil || read("price") != "da €149" {
		t.Fatalf("price edit failed: %v %q", err, read("price"))
	}
	if err = site.change(Edit{Operation: "card", Key: "includes", Index: 0, Value: "Olio e filtro\nControllo freni"}); err != nil || read("includes") == "" {
		t.Fatalf("includes edit failed: %v", err)
	}
	if err = site.change(Edit{Operation: "card", Key: "price", Index: 0, Value: ""}); err != nil || read("price") != "" {
		t.Fatalf("empty price should clear: %v %q", err, read("price"))
	}
	site.prepareWorkshopSections()
	if read("price") != "" {
		t.Fatal("a cleared price must not come back from the sample copy")
	}
	if site.change(Edit{Operation: "card", Key: "price", Index: 0, Value: strings.Repeat("9", 41)}) == nil || site.change(Edit{Operation: "card", Key: "includes", Index: 0, Value: strings.Repeat("a\n", 9)}) == nil {
		t.Fatal("oversized offer fields should be rejected")
	}
	if err = site.change(Edit{Operation: "card", Key: "price", Index: 0, Value: "da €149"}); err != nil {
		t.Fatal(err)
	}
	for _, e := range []Edit{{Operation: "text", Page: "service-detail", Section: related.ID, Key: "title", Value: "Altri lavori"}} {
		if err = site.change(e); err != nil {
			t.Fatal(e, err)
		}
	}
	public, err := publicWebsite(site, "hosted")
	if err != nil {
		t.Fatal(err)
	}
	var shown []map[string]string
	json.Unmarshal(public.Data["services"], &shown)
	if shown[0]["price"] != "da €149" || shown[0]["includes"] == "" || shown[0]["highlights"] != "Garanzia 12 mesi · Ritiro a domicilio" || shown[0]["highlightIcons"] != "wrench · none" {
		t.Fatalf("public service card lost its offer fields: %+v", shown[0])
	}
	pi := slices.IndexFunc(public.Pages, func(p Page) bool { return p.Slug == "service-detail" })
	if pi < 0 || public.Pages[pi].Sections[0].Content["action"] != "Prenota" || public.Pages[pi].Sections[1].Content["title"] != "Altri lavori" {
		t.Fatalf("public service page lost its section copy: %+v", public.Pages[pi].Sections)
	}
	var stored []map[string]string
	json.Unmarshal(site.Data["services"], &stored)
	stored[0]["price"] = strings.Repeat("9", 41)
	site.Data["services"] = raw(stored)
	if public, err = publicWebsite(site, "hosted"); err != nil {
		t.Fatal(err)
	}
	shown = nil
	json.Unmarshal(public.Data["services"], &shown)
	if _, kept := shown[0]["price"]; kept {
		t.Fatal("an oversized price must be stripped from the public document")
	}
}

func TestServiceTailSections(t *testing.T) {
	seed, err := recipeSeed("auto/repair/alpha@1")
	if err != nil {
		t.Fatal(err)
	}
	var site Website
	if err = json.Unmarshal(seed, &site); err != nil {
		t.Fatal(err)
	}
	for range 2 {
		site.prepareWorkshopSections()
	}
	i := slices.IndexFunc(site.Pages, func(p Page) bool { return p.Slug == "service-detail" })
	has := func(id string) bool {
		return slices.ContainsFunc(site.Pages[i].Sections, func(b Section) bool { return b.ID == id })
	}
	if !has("service-detail-faq") || !has("service-detail-family-plan") || len(site.Pages[i].Sections) != 4 {
		t.Fatalf("service page should list intro, related, FAQ and the hidden family plan: %+v", site.Pages[i].Sections)
	}
	if !site.Pages[i].Sections[3].Hidden || site.Pages[i].Sections[3].Content["salePrice"] != "" {
		t.Fatal("new family plan must be hidden with no assumed pricing")
	}
	for _, visible := range []bool{false, true} {
		if visible {
			for _, e := range []Edit{
				{Operation: "text", Key: "salePrice", Value: "Su richiesta"},
				{Operation: "text", Key: "eligibility", Value: "Due veicoli"},
				{Operation: "text", Key: "highlights", Value: "Promemoria"},
				{Operation: "visibility"},
			} {
				e.Page, e.Section = "service-detail", "service-detail-family-plan"
				if err = site.change(e); err != nil {
					t.Fatal(e, err)
				}
			}
		}
		pub, err := publicWebsite(site, "html")
		if err != nil {
			t.Fatal(err)
		}
		plan := slices.IndexFunc(pub.Pages[i].Sections, func(b Section) bool { return b.Purpose == "family-plan" })
		if (plan >= 0) != visible {
			t.Fatalf("family plan visibility: %v", visible)
		}
		if visible {
			b := pub.Pages[i].Sections[plan]
			body := nativeSection(b, pub, map[string]string{"family-car-key.jpg": "keys.jpg"})
			for _, want := range []string{"Su richiesta", "Due veicoli", "Promemoria", "keys.jpg", "Scopri il piano"} {
				if !strings.Contains(body, want) {
					t.Errorf("missing exported plan field %q", want)
				}
			}
		}
	}
	if err = site.change(Edit{Operation: "remove", Page: "service-detail", Section: "service-detail-faq"}); err != nil {
		t.Fatal(err)
	}
	site.prepareWorkshopSections()
	if has("service-detail-faq") || !has("service-detail-family-plan") {
		t.Fatal("a removed FAQ section must stay removed")
	}
}
