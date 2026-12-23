package main

import (
  "net/http"
  "net/http/httptest"
  "strings"
  "testing"
)

func TestPulsePublicOriginAndEdgeSecret(t *testing.T) {
  secret := strings.Repeat("k", 40)
  t.Setenv("PULSE_PUBLIC_ORIGINS", "https://pulse.ulpan.dev,https://pulse.example.com")
  t.Setenv("PULSE_EDGE_SECRET", secret)
  r := httptest.NewRequest(http.MethodGet, "https://railway-backend.example/api/session", nil)
  r.Header.Set("X-Pulse-Public-Origin", "https://pulse.ulpan.dev")
  if _, allowed := authorizedOrigin(r); allowed { t.Fatal("public API accepted without edge secret") }
  r.Header.Set("X-Pulse-Edge-Secret", secret)
  if origin, allowed := authorizedOrigin(r); !allowed || origin != "https://pulse.ulpan.dev" {
    t.Fatalf("valid request rejected: %q %v", origin, allowed)
  }
  r.Header.Set("Origin", "https://evil.example")
  if _, allowed := authorizedOrigin(r); allowed { t.Fatal("cross-site origin accepted") }
  r.Header.Set("Origin", "https://pulse.ulpan.dev")
  r.Header.Set("X-Pulse-Public-Origin", "https://evil.example")
  if _, allowed := authorizedOrigin(r); allowed { t.Fatal("unapproved domain accepted") }
}

func TestPulseDevOrigin(t *testing.T) {
  t.Setenv("PULSE_PUBLIC_ORIGINS", "")
  t.Setenv("PULSE_EDGE_SECRET", "")
  allowed := httptest.NewRequest(http.MethodGet, "http://127.0.0.1:8080/api/session", nil)
  if _, ok := authorizedOrigin(allowed); !ok { t.Fatal("local developer origin denied") }
  denied := httptest.NewRequest(http.MethodGet, "http://public.example/api/session", nil)
  if _, ok := authorizedOrigin(denied); ok { t.Fatal("public host allowed without edge configuration") }
}

func TestPulseSessionCookieSecureThroughProxy(t *testing.T) {
  t.Setenv("PULSE_PUBLIC_ORIGINS", "https://pulse.ulpan.dev")
  w := httptest.NewRecorder()
  r := httptest.NewRequest(http.MethodPost, "http://internal:8080/api/login", nil)
  setSession(w, r, "session-value")
  cookie := w.Result().Cookies()
  if len(cookie) != 1 || !cookie[0].Secure || cookie[0].Domain != "" ||
      !cookie[0].HttpOnly || cookie[0].SameSite != http.SameSiteStrictMode {
    t.Fatalf("invalid public session cookie: %+v", cookie)
  }
}
