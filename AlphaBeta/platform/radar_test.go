package platform

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"testing"
)

type radarBrowser struct {
	h       http.Handler
	cookies map[string]*http.Cookie
	csrf    string
}

func (b *radarBrowser) visit(t *testing.T, method, path string, form url.Values, code int) *httptest.ResponseRecorder {
	t.Helper()
	r := httptest.NewRequest(method, "http://127.0.0.1:8098"+path, strings.NewReader(form.Encode()))
	if method == "POST" {
		r.Header.Set("Content-Type", "application/x-www-form-urlencoded")
	}
	for _, c := range b.cookies {
		r.AddCookie(c)
	}
	w := httptest.NewRecorder()
	b.h.ServeHTTP(w, r)
	if w.Code != code {
		t.Fatalf("%s %s: got %d, want %d", method, path, w.Code, code)
	}
	for _, c := range w.Result().Cookies() {
		if c.MaxAge < 0 {
			delete(b.cookies, c.Name)
		} else {
			b.cookies[c.Name] = c
		}
	}
	if c := b.cookies["radar_csrf"]; c != nil {
		b.csrf = c.Value
	}
	return w
}
func (b *radarBrowser) post(t *testing.T, path string, f url.Values, code int) *httptest.ResponseRecorder {
	t.Helper()
	f.Set("csrf", b.csrf)
	return b.visit(t, "POST", path, f, code)
}
func TestRadarPilot(t *testing.T) {
	dir := filepath.Join(t.TempDir(), "state")
	if err := InitRadar(dir); err != nil {
		t.Fatal(err)
	}
	if err := InitRadar(dir); err == nil {
		t.Fatal("replaced existing pilot")
	}
	access, err := os.ReadFile(filepath.Join(dir, "accounts.txt"))
	if err != nil {
		t.Fatal(err)
	}
	accounts := regexp.MustCompile("Username: (.+)\nPassword: (.+)").FindAllStringSubmatch(string(access), -1)
	a, err := openRadar(dir)
	if err != nil {
		t.Fatal(err)
	}
	defer func() { a.db.Close() }()
	first, second := a.data.Listings[0], a.data.Listings[1]
	b := radarBrowser{h: a.handler(), cookies: map[string]*http.Cookie{}}
	home := b.visit(t, "GET", "/?place=20121&service=glass", nil, 200).Body.String()
	if !strings.Contains(home, first.Name[:9]) || strings.Contains(home, "src=\"/assets/leaflet.js\"") {
		t.Fatal("expected server-rendered results before map")
	}
	for _, p := range []string{"/?place=99999", "/?lat=NaN&lon=9", "/?lat=0&lon=0", "/?service=roadside"} {
		if strings.Contains(b.visit(t, "GET", p, nil, 200).Body.String(), "/call\"") {
			t.Errorf("unexpected call action for %s", p)
		}
	}
	path := "/listing/" + first.ID
	b.visit(t, "GET", path, nil, 200)
	b.visit(t, "POST", path+"/call", nil, 403)
	for action, want := range map[string]string{"call": "tel:" + first.Phone, "website": first.Website} {
		if got := b.post(t, path+"/"+action, url.Values{}, 303).Header().Get("Location"); got != want {
			t.Errorf("%s handoff: %s", action, got)
		}
	}
	msg := url.Values{"nonce": {token()}, "body": {"Pilot windshield enquiry"}, "contact": {"driver@example.invalid"}}
	b.post(t, path+"/message", msg, 303)
	b.post(t, path+"/message", msg, 303)
	msg.Set("body", "Changed enquiry")
	b.post(t, path+"/message", msg, 409)
	msg.Set("contact", "invalid")
	b.post(t, path+"/message", msg, 422)
	b.visit(t, "GET", path+"?sent=1", nil, 200)
	a.db.Close()
	a, err = openRadar(dir)
	if err != nil {
		t.Fatal(err)
	}
	b.h = a.handler()
	signIn := func(n int) {
		b.visit(t, "GET", "/provider/login", nil, 200)
		b.post(t, "/provider/login", url.Values{"user": {accounts[n][1]}, "password": {accounts[n][2]}}, 303)
	}
	signIn(0)
	dashboard := b.visit(t, "GET", "/provider", nil, 200).Body.String()
	for _, tag := range []string{"Pilot windshield enquiry", "Website clicks</dt><dd>1", "Call taps</dt><dd>1", "Listing views</dt><dd>1", "Messages</dt><dd>1", "Site-reported page views</dt><dd>0"} {
		if !strings.Contains(dashboard, tag) {
			t.Error("missing owner activity", tag)
		}
	}
	var messageID int
	if err := a.db.QueryRow("SELECT id FROM activity WHERE kind='Message'").Scan(&messageID); err != nil {
		t.Fatal(err)
	}
	handle := fmt.Sprintf("/provider/messages/%d/handled", messageID)
	b.post(t, handle, url.Values{}, 303)
	b.post(t, "/provider/logout", url.Values{}, 303)
	b.visit(t, "GET", "/provider", nil, 303)
	signIn(1)
	dashboard = b.visit(t, "GET", "/provider?listing="+first.ID, nil, 200).Body.String()
	if !strings.Contains(dashboard, second.Name) || strings.Contains(dashboard, "Pilot windshield enquiry") {
		t.Fatal("fixture inbox isolation failed")
	}
	b.post(t, handle, url.Values{}, 404)
	// Destination reports require the paired site's credential and are idempotent.
	key := token()
	pid := token()
	a.config.Listings[first.ID] = radarBinding{ProjectID: pid, ReportKey: key}
	report := func(id, secret string, want int) {
		raw, _ := json.Marshal(map[string]string{"ProjectID": pid, "EventID": "test-page-view-00001"})
		r := httptest.NewRequest("POST", "http://127.0.0.1:8098/reports/"+id+"/page-view", strings.NewReader(string(raw)))
		r.Header.Set("Content-Type", "application/json")
		r.Header.Set("Authorization", "Bearer "+secret)
		w := httptest.NewRecorder()
		b.h.ServeHTTP(w, r)
		if w.Code != want {
			t.Errorf("report status %d want %d", w.Code, want)
		}
	}
	report(first.ID, "", 401)
	report(second.ID, key, 401)
	report(first.ID, key, 204)
	report(first.ID, key, 204)
	var count int
	if err := a.db.QueryRow("SELECT count(*) FROM activity WHERE kind='Destination page view' AND listing=?", first.ID).Scan(&count); err != nil || count != 1 {
		t.Fatal("report persistence")
	}
	for i := 0; i < 6; i++ {
		msg.Set("contact", "driver@example.invalid")
		msg.Set("nonce", token())
		b.post(t, path+"/message", msg, 303)
	}
	b.post(t, path+"/message", msg, 429)
}
