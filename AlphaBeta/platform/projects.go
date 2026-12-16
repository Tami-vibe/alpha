package platform

import (
	"alphabeta.xyz/foundation/recipes"
	"bytes"
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"html"
	_ "modernc.org/sqlite"
	"net/http"
	"path"
	"regexp"
	"strconv"
	"strings"
	"time"
	"unicode"
	"unicode/utf8"
)

const schema = `
 PRAGMA journal_mode=WAL;
 PRAGMA foreign_keys=ON;
 PRAGMA busy_timeout=2000;
 CREATE TABLE IF NOT EXISTS projects (
 id TEXT PRIMARY KEY, owner TEXT NOT NULL, name TEXT NOT NULL, request_key TEXT NOT NULL,
 head INTEGER NOT NULL, published INTEGER NOT NULL DEFAULT 0, UNIQUE(owner, request_key));
 CREATE TABLE IF NOT EXISTS revisions (
 project TEXT NOT NULL REFERENCES projects(id), number INTEGER NOT NULL, author TEXT NOT NULL,
 created TEXT NOT NULL, website BLOB NOT NULL, PRIMARY KEY(project,number));
 CREATE TABLE IF NOT EXISTS draft_previews (
 project TEXT NOT NULL REFERENCES projects(id), token TEXT NOT NULL, website BLOB NOT NULL,
 PRIMARY KEY(project,token));
 CREATE TABLE IF NOT EXISTS test_requests (
 project TEXT NOT NULL REFERENCES projects(id), owner TEXT NOT NULL, request_id TEXT NOT NULL,
 payload BLOB NOT NULL, received INTEGER NOT NULL DEFAULT (unixepoch()), PRIMARY KEY(project,request_id));
 CREATE INDEX IF NOT EXISTS projects_owner_idx ON projects(owner);
 CREATE INDEX IF NOT EXISTS projects_published_idx ON projects(id, published) WHERE published > 0;
 CREATE INDEX IF NOT EXISTS revisions_routed_idx ON revisions(project, number) WHERE json_extract(website, '$.data.pageRoutes') = 1;`

type store struct {
	db     *sql.DB
	config Config
}

func openStore(c Config) (*store, error) {
	if c.DB == "" {
		return nil, errors.New("missing database location")
	}
	db, err := sql.Open("sqlite", c.DB)
	if err != nil {
		return nil, err
	}
	db.SetMaxOpenConns(1)
	if _, err = db.Exec(schema); err != nil {
		db.Close()
		return nil, err
	}
	return &store{db, c}, nil
}
func projects(c Config) (http.Handler, error) {
	s, err := openStore(c)
	if err != nil {
		return nil, err
	}
	return s.routes(), nil
}
func (s *store) routes() http.Handler {
	m := http.NewServeMux()
	m.Handle("POST /api/projects/restore", endpoint(s.restoreBackup))
	m.Handle("POST /api/projects/import", endpoint(s.importSite))
	m.Handle("GET /api/projects/{id}/export/{format}", endpoint(s.exportSite))
	m.Handle("GET /api/projects", endpoint(s.list))
	m.Handle("POST /api/projects/redesign", bounded(endpoint(s.redesign), 2))
	m.Handle("POST /api/projects", bounded(endpoint(s.create), 6))
	m.Handle("GET /api/projects/{id}", endpoint(s.get))
	m.Handle("GET /api/projects/{id}/revisions/{number}", endpoint(s.get))
	m.Handle("POST /api/projects/{id}/editor/{action}", endpoint(s.compose))
	m.Handle("PATCH /api/projects/{id}", endpoint(s.update))
	m.Handle("POST /api/projects/{id}/rename", endpoint(s.rename))
	m.Handle("POST /api/projects/{id}/publish", endpoint(s.publish))
	m.Handle("GET /preview/{id}/{file...}", endpoint(s.render))
	m.Handle("GET /preview/{id}/draft/{snapshot}/{file...}", endpoint(s.render))
	for _, method := range []string{"OPTIONS", "POST"} {
		m.Handle(method+" /s/{id}/requests", bounded(endpoint(s.receiveRequest), 8))
	}
	m.Handle("GET /sitemap.xml", endpoint(func(w http.ResponseWriter, r *http.Request) error {
		rows, err := s.db.QueryContext(r.Context(), `SELECT p.id FROM revisions r CROSS JOIN projects p WHERE json_extract(r.website,'$.data.pageRoutes')=1 AND p.id=r.project AND p.published=r.number AND p.published>0 ORDER BY r.project`)
		if err != nil {
			return err
		}
		defer rows.Close()
		var index strings.Builder
		index.WriteString(`<?xml version="1.0"?><sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">`)
		index.WriteString("<sitemap><loc>" + html.EscapeString(s.config.SiteOrigin+"/platform-sitemap.xml") + "</loc></sitemap>")
		for rows.Next() {
			var id string
			if err = rows.Scan(&id); err != nil {
				return err
			}
			index.WriteString("<sitemap><loc>" + html.EscapeString(s.config.SiteOrigin+"/s/"+id+"/sitemap.xml") + "</loc></sitemap>")
		}
		if err = rows.Err(); err != nil {
			return err
		}
		index.WriteString("</sitemapindex>")
		w.Header().Set("Content-Type", "application/xml")
		_, err = w.Write([]byte(index.String()))
		return err
	}))
	m.Handle("GET /s/{id}/{file...}", endpoint(s.render))
	return serviceAuth(s.config.GatewayKey, endpoint(func(w http.ResponseWriter, r *http.Request) error {
		cleaned := path.Clean(r.URL.Path)
		publicRoute := !strings.Contains(r.URL.Path, "..") && (cleaned == "/s" || strings.HasPrefix(cleaned, "/s/") || cleaned == "/sitemap.xml")
		if owner(r) == "" && !publicRoute {
			return problem(401, "sign in required")
		}
		m.ServeHTTP(w, r)
		return nil
	}))
}
func owner(r *http.Request) string { return r.Header.Get("X-Project-Owner") }
func (s *store) list(w http.ResponseWriter, r *http.Request) error {
	rows, err := s.db.QueryContext(r.Context(), "SELECT id,name,head,published FROM projects WHERE owner=? ORDER BY rowid DESC", owner(r))
	if err != nil {
		return err
	}
	defer rows.Close()
	list := []Summary{}
	for rows.Next() {
		var p Summary
		if err := rows.Scan(&p.ID, &p.Name, &p.Revision, &p.Published); err != nil {
			return err
		}
		list = append(list, p)
	}
	if err := rows.Err(); err != nil {
		return err
	}
	writeJSON(w, 200, list)
	return nil
}

var requestKey = regexp.MustCompile("^[a-zA-Z0-9-]{16,64}$")

type Create struct {
	Prompt    string `json:"prompt,omitempty"`
	Name      string `json:"name"`
	Recipe    string `json:"recipe"`
	RequestID string `json:"requestId"`
}

func (s *store) create(w http.ResponseWriter, r *http.Request) error {
	var in Create
	if err := decode(r, &in); err != nil {
		return err
	}
	if in.Prompt != "" && in.Name == "" {
		in.Name = businessName(in.Prompt)
		if in.Name == "" {
			in.Name = "Automotive website"
		}
	}
	in.Name = strings.TrimSpace(in.Name)
	recipe, ok := recipes.Resolve(in.Recipe, in.Prompt)
	in.Recipe = recipe
	if in.Name == "" || len(in.Name) > 160 || !requestKey.MatchString(in.RequestID) || !ok {
		return problem(422, "invalid project name, recipe or request ID")
	}
	return s.createDraft(w, r, in.Name, in.RequestID, func() (string, Website, error) {
		data, err := call(r.Context(), s.config.GeneratorURL+"/v1/generate", s.config.GeneratorKey, selection{Recipe: in.Recipe, Prompt: in.Prompt})
		if err != nil {
			return "", Website{}, err
		}
		var site Website
		if json.Unmarshal(data, &site) != nil || site.SchemaVersion != 1 || site.Recipe != (Version{"auto/repair/alpha", 1}) || len(site.Pages) == 0 {
			return "", Website{}, problem(502, "invalid generator response")
		}
		return in.Name, site, nil
	})
}

func (s *store) createDraft(w http.ResponseWriter, r *http.Request, expectedName, key string, build func() (string, Website, error)) error {
	ctx := r.Context()
	existing := func() (bool, error) {
		var row Summary
		err := s.db.QueryRowContext(ctx, "SELECT id,name,head,published FROM projects WHERE owner=? AND request_key=?", owner(r), key).Scan(&row.ID, &row.Name, &row.Revision, &row.Published)
		if errors.Is(err, sql.ErrNoRows) {
			return false, nil
		}
		if err != nil {
			return false, err
		}
		if expectedName != "" && row.Name != expectedName {
			return false, problem(409, "request ID already used")
		}
		writeJSON(w, 200, row)
		return true, nil
	}
	if done, err := existing(); done || err != nil {
		return err
	}
	name, site, err := build()
	if err != nil {
		return err
	}
	p := Summary{ID: token(), Name: name, Revision: 1}
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, "INSERT INTO projects(id,owner,name,request_key,head) VALUES(?,?,?,?,1) ON CONFLICT(owner,request_key) DO NOTHING", p.ID, owner(r), p.Name, key)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		tx.Rollback()
		_, err = existing()
		return err
	}
	if err = save(ctx, tx, p.ID, 1, owner(r), site); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	writeJSON(w, 201, p)
	return nil
}
func save(ctx context.Context, tx *sql.Tx, id string, n int, owner string, site Website) error {
	b, err := json.Marshal(site)
	if err != nil {
		return err
	}
	return saveBytes(ctx, tx, id, n, owner, b)
}

func saveBytes(ctx context.Context, tx *sql.Tx, id string, n int, owner string, b []byte) error {
	_, err := tx.ExecContext(ctx, "INSERT INTO revisions(project,number,author,created,website) VALUES(?,?,?,?,?)", id, n, owner, time.Now().UTC().Format(time.RFC3339Nano), b)
	return err
}

type queryer interface {
	QueryRowContext(context.Context, string, ...any) *sql.Row
}

func read(ctx context.Context, q queryer, id, user string, revision int, public bool) (Document, error) {
	var d Document
	var data []byte
	sqlText := "SELECT p.id,p.name,r.number,p.published,p.owner,r.website FROM projects p JOIN revisions r ON r.project=p.id WHERE p.id=?"
	args := []any{id}
	if public {
		sqlText += " AND r.number=p.published"
	} else {
		sqlText += " AND p.owner=?"
		args = append(args, user)
		if revision == 0 {
			sqlText += " AND r.number=p.head"
		} else {
			sqlText += " AND r.number=?"
			args = append(args, revision)
		}
	}
	err := q.QueryRowContext(ctx, sqlText, args...).Scan(&d.ID, &d.Name, &d.Revision, &d.Published, &d.Owner, &data)
	if errors.Is(err, sql.ErrNoRows) {
		return d, problem(404, "project or revision unavailable")
	}
	if err != nil {
		return d, err
	}
	return d, json.Unmarshal(data, &d.Website)
}
func (s *store) get(w http.ResponseWriter, r *http.Request) error {
	n := 0
	if raw := r.PathValue("number"); raw != "" {
		var err error
		n, err = strconv.Atoi(raw)
		if err != nil || n < 1 {
			return problem(400, "invalid revision")
		}
	}
	d, err := read(r.Context(), s.db, r.PathValue("id"), owner(r), n, false)
	if err != nil {
		return err
	}
	rows, err := s.db.QueryContext(r.Context(), "SELECT number,created,author FROM revisions WHERE project=? AND number<=? ORDER BY number", d.ID, d.Revision)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var rev Revision
		if err = rows.Scan(&rev.Number, &rev.At, &rev.Author); err != nil {
			return err
		}
		d.History = append(d.History, rev)
	}
	if err = rows.Err(); err != nil {
		return err
	}
	d.prepareWorkshopSections()
	d.editorIconDefaults()
	writeJSON(w, 200, d.editorView())
	return nil
}
func (s *store) update(w http.ResponseWriter, r *http.Request) error {
	var e Edit
	if err := decode(r, &e); err != nil {
		return err
	}
	ctx := r.Context()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	d, err := read(ctx, tx, r.PathValue("id"), owner(r), 0, false)
	if err != nil {
		return err
	}
	if d.Revision != e.Base {
		return problem(409, "project revision changed")
	}
	if err = d.Website.edit(e); err != nil {
		return err
	}
	d.Revision++
	if err = save(ctx, tx, d.ID, d.Revision, d.Owner, d.Website); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "UPDATE projects SET head=? WHERE id=?", d.Revision, d.ID); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	writeJSON(w, 200, d.Summary)
	return nil
}
func (s *store) rename(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Name string `json:"name"`
	}
	if err := decode(r, &in); err != nil {
		return err
	}
	name := strings.TrimSpace(in.Name)
	if name == "" || utf8.RuneCountInString(name) > 80 || strings.IndexFunc(name, unicode.IsControl) >= 0 {
		return problem(422, "Enter a project name of 1 to 80 characters.")
	}
	ctx := r.Context()
	res, err := s.db.ExecContext(ctx, "UPDATE projects SET name=? WHERE id=? AND owner=?", name, r.PathValue("id"), owner(r))
	if err != nil {
		return err
	}
	if n, err := res.RowsAffected(); err != nil || n == 0 {
		return problem(404, "project or revision unavailable")
	}
	d, err := read(ctx, s.db, r.PathValue("id"), owner(r), 0, false)
	if err != nil {
		return err
	}
	writeJSON(w, 200, d.Summary)
	return nil
}
func (s *store) publish(w http.ResponseWriter, r *http.Request) error {
	var in struct {
		Base     int `json:"baseRevision"`
		Revision int `json:"revision,omitempty"`
	}
	if err := decode(r, &in); err != nil {
		return err
	}
	ctx := r.Context()
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	d, err := read(ctx, tx, r.PathValue("id"), owner(r), 0, false)
	if err != nil {
		return err
	}
	if d.Revision != in.Base {
		return problem(409, "project revision changed")
	}
	target := d
	if in.Revision != 0 {
		target, err = read(ctx, tx, d.ID, owner(r), in.Revision, false)
		if err != nil {
			return err
		}
	}
	if _, err = publicWebsite(target.Website, "hosted"); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "UPDATE projects SET published=? WHERE id=?", target.Revision, d.ID); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	d.Published = target.Revision
	writeJSON(w, 200, d.Summary)
	return nil
}
func (s *store) render(w http.ResponseWriter, r *http.Request) error {
	snapshot := r.PathValue("snapshot")
	revision := 0
	if snapshot != "" && !strings.HasPrefix(snapshot, "tmp-") {
		n, err := strconv.Atoi(snapshot)
		if err != nil || n < 1 {
			return problem(404, "Unknown preview revision.")
		}
		revision = n
	}
	d, err := read(r.Context(), s.db, r.PathValue("id"), owner(r), revision, strings.HasPrefix(r.URL.Path, "/s/"))
	if err != nil {
		return err
	}
	if snapshot != "" {
		w.Header().Set("Cache-Control", "private, no-store")
		if strings.HasPrefix(snapshot, "tmp-") {
			var data []byte
			err = s.db.QueryRowContext(r.Context(), "SELECT website FROM draft_previews WHERE project=? AND token=?", d.ID, snapshot).Scan(&data)
			if errors.Is(err, sql.ErrNoRows) {
				return problem(404, "This draft preview has expired. Open Preview again in the Builder.")
			}
			if err != nil {
				return err
			}
			var preview Website
			if err = json.Unmarshal(data, &preview); err != nil {
				return err
			}
			d.Website = preview
		}
	}
	d.Website, err = publicWebsite(d.Website, "hosted")
	if err != nil {
		return err
	}
	s.outputIdentity(&d, strings.HasPrefix(r.URL.Path, "/s/"))
	if imported(d.Website) {
		return serveImport(w, d.Website, r.PathValue("file"))
	}
	file := r.PathValue("file")
	var entry *publicPage
	status := http.StatusOK
	if routed(d.Website) || snapshot != "" || historicalRecipe(d.Website) && file != "" {
		pages := publicPages(d.Website)
		if file == "sitemap.xml" && d.PublicBase != "" {
			w.Header().Set("Content-Type", "application/xml")
			_, err = w.Write(sitemap(d.PublicBase, pages))
			return err
		}
		if file == "robots.txt" && d.PublicBase != "" {
			w.Header().Set("Content-Type", "text/plain")
			_, err = w.Write(robots(d.PublicBase))
			return err
		}
		if file == "" {
			file = "index.html"
		}
		if to := redirectFile(d.Website, pages, file); to != "" {
			code := 302
			if strings.HasPrefix(r.URL.Path, "/s/") {
				code = 301
			}
			http.Redirect(w, r, strings.TrimSuffix(r.URL.Path, file)+to, code)
			return nil
		}
		for i := range pages {
			if pages[i].File == file || file == "service-detail.html" && pages[i].Slug == "service-detail" {
				entry = &pages[i]
				break
			}
		}
		if entry == nil && file == "sitemap.html" && historicalRecipe(d.Website) {
			entry = &publicPage{File: file, Slug: "sitemap", Title: "Mappa del sito"}
		}
		if entry == nil {
			status = http.StatusNotFound
			entry = &publicPage{File: "404.html", Slug: "404", Title: "Pagina non trovata", Draft: true}
		}
	} else if file != "" {
		return problem(404, "unknown file")
	}
	data, err := call(r.Context(), s.config.RendererURL+"/v1/render", s.config.RendererKey, d.Website)
	if err != nil {
		return err
	}
	if entry != nil {
		data = []byte(pageMarkup(string(data), d.Website, *entry, d.PublicBase, nil))
	}
	if status == http.StatusNotFound {
		base := html.EscapeString(strings.TrimSuffix(r.URL.Path, file))
		data = bytes.Replace(data, []byte("<head>"), []byte(`<head><base href="`+base+`">`), 1)
	}
	if strings.HasPrefix(r.URL.Path, "/preview/") && snapshot == "" {
		nav := `<nav aria-label="Project workspace" style="display:flex;gap:20px;padding:8px 18px;background:white;font:14px system-ui"><a href="/">My Projects</a><a href="/editor/` + d.ID + `">Edit website</a></nav>`
		data = bytes.Replace(data, []byte("<body>"), []byte("<body>"+nav), 1)
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	w.WriteHeader(status)
	_, err = w.Write(data)
	return err
}
