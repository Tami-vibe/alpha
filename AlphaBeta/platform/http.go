package platform

import (
	"bytes"
	"context"
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"mime"
	"net/http"
	"os"
	"strings"
	"time"
)

type Config struct {
	exportPhotos                                                                                                                                         map[string][]byte
	loadExportPhotos                                                                                                                                     func() (map[string][]byte, error)
	TestSinkOrigins                                                                                                                                      map[string][]string
	EditorURL, EditorKey, Listen, CoreURL, GeneratorURL, RendererURL, GatewayKey, GeneratorKey, RendererKey, DB, Dist, AppOrigin, SiteOrigin, SessionKey string
	Users                                                                                                                                                map[string]string
}
type fault struct {
	code    int
	message string
}

func (e fault) Error() string            { return e.message }
func problem(code int, msg string) error { return fault{code, msg} }

type endpoint func(http.ResponseWriter, *http.Request) error

func (h endpoint) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	if err := h(w, r); err != nil {
		var f fault
		if !errors.As(err, &f) {
			log.Print(err)
			f = fault{500, "internal service error"}
		}
		writeJSON(w, f.code, map[string]string{"error": f.message})
	}
}
func writeJSON(w http.ResponseWriter, status int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	json.NewEncoder(w).Encode(v)
}

// mediaType is the request's lowercase media type without parameters; "" when absent or malformed.
func mediaType(r *http.Request) string {
	mt, _, err := mime.ParseMediaType(r.Header.Get("Content-Type"))
	if err != nil && !errors.Is(err, mime.ErrInvalidMediaParameter) {
		return ""
	}
	return mt
}
func decode(r *http.Request, v any) error {
	if mediaType(r) != "application/json" {
		return problem(415, "expected application/json")
	}
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if dec.Decode(v) != nil || dec.Decode(&struct{}{}) != io.EOF {
		return problem(400, "invalid JSON body")
	}
	return nil
}
func token() string { var b [24]byte; rand.Read(b[:]); return hex.EncodeToString(b[:]) }
func matches(a, b string) bool {
	return len(b) >= 32 && subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}
func serviceAuth(key string, h http.Handler) http.Handler {
	return endpoint(func(w http.ResponseWriter, r *http.Request) error {
		if !matches(r.Header.Get("Authorization"), "Bearer "+key) || len(key) < 32 {
			return problem(401, "service authentication required")
		}
		h.ServeHTTP(w, r)
		return nil
	})
}

var client = &http.Client{Timeout: 3 * time.Second, CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse }}

func call(ctx context.Context, url, key string, input any) ([]byte, error) {
	data, err := json.Marshal(input)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, "POST", url, bytes.NewReader(data))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+key)
	req.Header.Set("Content-Type", "application/json")
	res, err := client.Do(req)
	if err != nil {
		return nil, problem(503, "dependent service unavailable")
	}
	defer res.Body.Close()
	if res.StatusCode == 422 {
		return nil, problem(422, "This prompt requires an automotive repair business and a supported recipe.")
	}
	if res.StatusCode == 404 {
		return nil, problem(404, "recipe unavailable")
	}
	if res.StatusCode != 200 {
		return nil, problem(503, "dependent service unavailable")
	}
	limit := 1 << 20
	if strings.HasSuffix(url, "/v1/render") {
		limit = maxRevisionBytes + 1<<20
	}
	b, err := io.ReadAll(io.LimitReader(res.Body, int64(limit)+1))
	if err != nil || len(b) > limit {
		return nil, problem(502, "invalid service response")
	}
	return b, nil
}
func bounded(h http.Handler, n int) http.Handler {
	slots := make(chan struct{}, n)
	return endpoint(func(w http.ResponseWriter, r *http.Request) error {
		select {
		case slots <- struct{}{}:
			defer func() { <-slots }()
		default:
			return problem(503, "service busy")
		}
		limit := int64(1 << 20)
		if strings.HasPrefix(r.URL.Path, "/api/projects/") && strings.Contains(r.URL.Path, "/editor/") || r.URL.Path == "/api/projects/restore" || r.URL.Path == "/v1/render" || strings.HasPrefix(r.URL.Path, "/v1/export/") {
			limit = maxRevisionBytes + 1<<20
		}
		r.Body = http.MaxBytesReader(w, r.Body, limit)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("Cache-Control", "no-store")
		h.ServeHTTP(w, r)
		return nil
	})
}
func Serve(role, filename string) error {
	data, err := os.ReadFile(filename)
	if err != nil {
		return err
	}
	var c Config
	if err = json.Unmarshal(data, &c); err != nil {
		return err
	}
	var h http.Handler
	switch role {
	case "gateway":
		h, err = gateway(c)
	case "projects":
		if len(c.GatewayKey) < 32 {
			return errors.New("missing projects GatewayKey configuration")
		}
		h, err = projects(c)
	case "generator":
		if len(c.GeneratorKey) < 32 {
			return errors.New("missing generator GeneratorKey configuration")
		}
		h = generator(c)
	case "editor":
		h, err = editor(c)
	case "renderer":
		if len(c.RendererKey) < 32 {
			return errors.New("missing renderer RendererKey configuration")
		}
		h, err = renderer(c)
	default:
		return fmt.Errorf("unknown service %q", role)
	}
	if err != nil {
		return err
	}
	if c.Listen == "" {
		return errors.New("missing service listen address")
	}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /healthz", func(w http.ResponseWriter, r *http.Request) {
		writeJSON(w, 200, map[string]string{"service": role, "status": "ok"})
	})
	mux.Handle("/", bounded(h, 64))
	srv := http.Server{Addr: c.Listen, Handler: mux, ReadHeaderTimeout: 3 * time.Second, ReadTimeout: 8 * time.Second, WriteTimeout: 12 * time.Second, IdleTimeout: 30 * time.Second, MaxHeaderBytes: 16384}
	log.Printf("%s listening on %s", role, c.Listen)
	return srv.ListenAndServe()
}
