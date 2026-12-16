package platform

import (
	"bytes"
	"context"
	"crypto/sha256"
	"database/sql"
	"encoding/json"
	"errors"
	"mime"
	"path"
	"strings"

	"html/template"
	"net/http"

	"time"
)

var radarShopSite = template.Must(template.ParseFS(radarFiles, "radarui/shop.html"))

func (a *radarApp) siteRoutes(m *http.ServeMux) {
	m.Handle("POST /provider/site/generate", endpoint(a.generateSite))
	m.Handle("POST /provider/site/publish", endpoint(a.publishSite))
	m.Handle("GET /provider/site/preview", endpoint(a.serveSite))
	m.Handle("GET /sites/{id}", endpoint(a.serveSite))
	m.Handle("GET /sites/{id}/{file...}", endpoint(a.serveSite))
	m.Handle("GET /provider/site/preview/{file...}", endpoint(a.serveSite))
}
func (a *radarApp) generateSite(w http.ResponseWriter, r *http.Request) error {
	s, err := a.owner(r)
	if err != nil {
		return err
	}
	if err = a.limit(r, "generate-"+s.ID, 5); err != nil {
		return err
	}
	_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(58 * time.Second))
	ctx, cancel := context.WithTimeout(r.Context(), 54*time.Second)
	defer cancel()
	draft, err := generateRadarDraft(ctx, s, r.PostForm.Get("source"))
	if err != nil {
		return err
	}
	data, err := json.Marshal(draft)
	if err != nil {
		return err
	}
	_, err = a.db.Exec(`INSERT INTO radar_sites(listing,draft,revision) VALUES(?,?,?) ON CONFLICT(listing) DO UPDATE SET draft=excluded.draft, revision=excluded.revision`, s.ID, data, token())
	if err != nil {
		return err
	}
	http.Redirect(w, r, "/provider/site/preview", 303)
	return nil
}
func (a *radarApp) publishSite(w http.ResponseWriter, r *http.Request) error {
	s, err := a.owner(r)
	if err != nil {
		return err
	}
	res, err := a.db.Exec("UPDATE radar_sites SET published=draft WHERE listing=? AND revision=?", s.ID, r.PostForm.Get("revision"))
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return problem(409, "Reload the current draft before publishing.")
	}
	http.Redirect(w, r, "/sites/"+s.ID, 303)
	return nil
}
func (a *radarApp) serveSite(w http.ResponseWriter, r *http.Request) error {
	preview := strings.HasPrefix(r.URL.Path, "/provider/site/preview")
	var s radarListing
	var ok bool
	var err error
	column := "published"
	if preview {
		s, err = a.owner(r)
		if err != nil {
			return err
		}
		column = "draft"
	} else {
		s, ok = a.shop(r.PathValue("id"))
		if !ok {
			return problem(404, "Unknown website")
		}
	}
	file := r.PathValue("file")
	if file == "" && !strings.HasSuffix(r.URL.Path, "/") {
		http.Redirect(w, r, r.URL.Path+"/", http.StatusTemporaryRedirect)
		return nil
	}
	if file == "" {
		file = "index.html"
	}
	var data []byte
	var revision string
	err = a.db.QueryRow("SELECT "+column+",revision FROM radar_sites WHERE listing=? AND "+column+" IS NOT NULL", s.ID).Scan(&data, &revision)
	if errors.Is(err, sql.ErrNoRows) {
		return problem(404, "Website unavailable")
	}
	if err != nil {
		return err
	}
	if file == "estimate-saved.html" {
		return problem(404, "Page unavailable")
	}
	if file == "estimate.html" || file == "contact.html" {
		http.Redirect(w, r, "/listing/"+s.ID+"#message", http.StatusSeeOther)
		return nil
	}
	output, err := a.siteOutput(r.Context(), column, s, data)
	if err != nil {
		return err
	}
	body, ok := output[file]
	if !ok {
		return problem(404, "Page unavailable")
	}
	if strings.HasSuffix(file, ".html") {
		if preview || !s.Confirmed {
			w.Header().Set("X-Robots-Tag", "noindex")
		}
		var bar bytes.Buffer
		csrf := ""
		if preview {
			csrf = a.formToken(w, r)
		}
		err = radarShopSite.Execute(&bar, map[string]any{"Shop": s, "Preview": preview, "CSRF": csrf, "Revision": revision})
		if err != nil {
			return err
		}
		body = bytes.Replace(body, []byte("</body>"), append(bar.Bytes(), []byte("</body>")...), 1)
		if !preview && r.Method == "GET" {
			if err = a.limit(r, "site-view", 120); err != nil {
				return err
			}
			if err = a.add(s.ID, "Destination page view", token(), "", ""); err != nil {
				return err
			}
		}
	}
	w.Header().Set("Content-Type", mime.TypeByExtension(path.Ext(file)))
	_, err = w.Write(body)
	return err
}

type radarOutput struct {
	digest [32]byte
	files  archive
}

func (a *radarApp) siteOutput(ctx context.Context, column string, s radarListing, data []byte) (archive, error) {
	key := s.ID + "/" + column
	digest := sha256.Sum256(data)
	a.siteMu.Lock()
	defer a.siteMu.Unlock()
	if output, ok := a.siteCache[key]; ok && output.digest == digest {
		return output.files, nil
	}
	var d radarDraft
	if err := json.Unmarshal(data, &d); err != nil {
		return nil, err
	}
	site, err := radarTheme(s, d)
	if err != nil {
		return nil, err
	}
	files, err := legacyHTML(ctx, Config{Dist: a.siteDist}, nil, site)
	if err != nil {
		return nil, err
	}
	a.siteCache[key] = radarOutput{digest, files}
	return files, nil
}
