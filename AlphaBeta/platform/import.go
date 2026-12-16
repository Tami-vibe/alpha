package platform

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	dom "golang.org/x/net/html"
	"html"
	"image"
	"io"
	"net/http"
	"path"
	"regexp"
	"sort"
	"strings"
	"unicode/utf8"
)

type importedFile struct {
	MIME  string `json:"mime"`
	Bytes []byte `json:"bytes"`
}
type packageData struct {
	Main   map[string]bool         `json:"main,omitempty"`
	Files  map[string]importedFile `json:"files"`
	Paths  map[string]string       `json:"paths"`
	Styles map[string][]string     `json:"styles"`
}

var safePath = regexp.MustCompile(`^[A-Za-z0-9][A-Za-z0-9_. /-]{0,180}$`)
var importRelAttr = regexp.MustCompile(`(src|href)="([^"#][^"]*)"`)

func validPath(name string) bool {
	return safePath.MatchString(name) && path.Clean(name) == name && !strings.Contains(name, "..")
}
func inSet(s, list string) bool { return strings.Contains(" "+list+" ", " "+s+" ") }
func safeCSS(css string) bool {
	lower := strings.ToLower(css)
	return utf8.ValidString(css) && !strings.ContainsAny(css, "<>\\") && !strings.Contains(lower, "/*") && !strings.Contains(lower, "url") && !strings.Contains(lower, "@") && !strings.Contains(lower, "image-set") && !strings.Contains(lower, "expression") && !strings.Contains(lower, "-moz-binding")
}
func importZip(data []byte) (Website, error) {
	fail := func(msg string) (Website, error) { return Website{}, problem(422, msg) }
	z, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
	if err != nil || len(z.File) > 100 {
		return fail("Use a ZIP with index.html and at most 100 entries.")
	}
	pkg := packageData{Main: map[string]bool{}, Files: map[string]importedFile{}, Paths: map[string]string{}, Styles: map[string][]string{}}
	files := map[string][]byte{}
	var total uint64
	for _, f := range z.File {
		name := strings.TrimSuffix(f.Name, "/")
		if !validPath(name) {
			return fail("Invalid package path.")
		}
		if f.FileInfo().IsDir() {
			continue
		}
		if !f.Mode().IsRegular() || f.UncompressedSize64 > 500<<10 {
			return fail("Unsupported package entry.")
		}
		total += f.UncompressedSize64
		if total > 500<<10 {
			return fail("Expanded package exceeds 500 KiB.")
		}
		if _, ok := files[name]; ok {
			return fail("Duplicate package path.")
		}
		rc, err := f.Open()
		if err != nil {
			return fail("Unreadable ZIP entry.")
		}
		b, err := io.ReadAll(io.LimitReader(rc, 500<<10+1))
		rc.Close()
		if err != nil || uint64(len(b)) != f.UncompressedSize64 {
			return fail("Invalid ZIP entry size.")
		}
		files[name] = b
	}
	if _, ok := files["index.html"]; !ok {
		return fail("Add index.html at the root of the ZIP.")
	}
	s := Website{SchemaVersion: 1, Recipe: Version{"static/html", 1}, Renderer: Version{"static/html", 1}, SharedSections: []Section{}, Theme: map[string]string{}, Data: map[string]json.RawMessage{}}
	names := []string{}
	for name := range files {
		names = append(names, name)
	}
	sort.Strings(names)
	for _, name := range names {
		b := files[name]
		ext := path.Ext(name)
		switch ext {
		case ".html":
			if strings.Contains(name, "/") || !utf8.Valid(b) {
				return fail("HTML pages must be UTF-8 files at the package root.")
			}
			slug := "import-" + strings.TrimSuffix(name, ext)
			if name == "index.html" {
				slug = "home"
			}
			page, styles, err := parsePage(name, slug, b, files, pkg.Main)
			if err != nil {
				return s, err
			}
			s.Pages = append(s.Pages, page)
			pkg.Paths[slug] = name
			pkg.Styles[slug] = styles
		case ".css":
			if !safeCSS(string(b)) {
				return fail("CSS supports local styles without imports, URL functions, escapes or at-rules.")
			}
			pkg.Files[name] = importedFile{"text/css", b}
		case ".jpg", ".jpeg", ".png":
			cfg, kind, err := image.DecodeConfig(bytes.NewReader(b))
			if err != nil || cfg.Width > 4096 || cfg.Height > 4096 || kind != "jpeg" && kind != "png" {
				return fail("Use valid JPEG or PNG images up to 4096 pixels per side.")
			}
			pkg.Files[name] = importedFile{"image/" + kind, b}
		default:
			return fail("Supported package files are HTML, CSS, JPEG and PNG.")
		}
	}
	s.Data["package"] = raw(pkg)
	if len(raw(s)) > 750<<10 {
		return fail("Imported document exceeds 750 KiB.")
	}
	return s, nil
}
func parsePage(name, slug string, b []byte, files map[string][]byte, mainWrapper map[string]bool) (Page, []string, error) {
	p := Page{Slug: slug, Title: strings.TrimSuffix(name, ".html"), Sections: []Section{}}
	styles := []string{}
	root, err := dom.Parse(bytes.NewReader(b))
	if err != nil {
		return p, nil, problem(422, "Invalid HTML.")
	}
	var body *dom.Node
	var check func(*dom.Node) error
	check = func(n *dom.Node) error {
		if n.Type == dom.ElementNode {
			if n.Namespace != "" || !inSet(n.Data, "html head body meta title link main header footer nav section article aside div span h1 h2 h3 h4 h5 h6 p a img ul ol li strong em b i small figure figcaption blockquote br hr address time table thead tbody tr th td details summary") {
				return problem(422, "Unsupported HTML element: "+n.Data)
			}
			var href, rel string
			for _, a := range n.Attr {
				if a.Namespace != "" {
					return problem(422, "Unsupported namespaced attribute.")
				}
				switch a.Key {
				case "class", "id", "lang", "alt", "title", "role", "aria-label", "width", "height", "loading", "dir", "charset":
				case "style":
					if !safeCSS(a.Val) {
						return problem(422, "Unsupported inline CSS.")
					}
				case "name", "content":
					if n.Data != "meta" {
						return problem(422, "Unsupported metadata.")
					}
				case "rel":
					rel = a.Val
				case "href", "src":
					dest := strings.TrimPrefix(strings.Split(a.Val, "#")[0], "./")
					if dest == "" && n.Data == "a" && strings.HasPrefix(a.Val, "#") {
						continue
					}
					if !validPath(dest) {
						return problem(422, "Use relative links to files inside the package.")
					}
					if _, exists := files[dest]; !exists {
						return problem(422, "Missing linked file: "+dest)
					}
					ext := path.Ext(dest)
					if !(n.Data == "a" && a.Key == "href" && ext == ".html" || n.Data == "img" && a.Key == "src" && inSet(ext, ".jpg .jpeg .png") || n.Data == "link" && a.Key == "href" && ext == ".css") {
						return problem(422, "Unsupported linked resource.")
					}
					href = dest
				default:
					return problem(422, "Unsupported HTML attribute: "+a.Key)
				}
			}
			switch n.Data {
			case "body":
				body = n
			case "title":
				if n.FirstChild != nil && n.FirstChild.Type == dom.TextNode {
					p.Title = n.FirstChild.Data
				}
			case "link":
				if href == "" || rel != "stylesheet" || n.Parent.Data != "head" {
					return problem(422, "Use a local stylesheet in the document head.")
				}
				styles = append(styles, href)
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			if err := check(c); err != nil {
				return err
			}
		}
		return nil
	}
	if err = check(root); err != nil {
		return p, nil, err
	}
	if body == nil {
		return p, nil, problem(422, "Missing page body.")
	}
	// An unadorned main is a transparent container for editable sections.
	if kids := elements(body); len(kids) == 1 && kids[0].Data == "main" && len(kids[0].Attr) == 0 {
		body = kids[0]
		mainWrapper[slug] = true
	}
	for n := body.FirstChild; n != nil; n = n.NextSibling {
		if n.Type == dom.CommentNode || n.Type == dom.TextNode && strings.TrimSpace(n.Data) == "" {
			continue
		}
		var out bytes.Buffer
		dom.Render(&out, n)
		sec := Section{ID: fmt.Sprintf("%s-%d", slug, len(p.Sections)+1), Type: "html", Variant: "preserved", Content: map[string]string{}, Layout: map[string]string{"html": out.String()}, Media: []Media{}, Behaviors: []string{}}
		kids := elements(n)
		if n.Type == dom.ElementNode && n.Data == "section" && len(n.Attr) == 0 && len(kids) == 2 && inSet(kids[0].Data, "h1 h2 h3") && kids[1].Data == "p" && plainNode(kids[0]) && plainNode(kids[1]) {
			sec.Type = "text"
			sec.Variant = "section"
			sec.Layout = map[string]string{"heading": kids[0].Data}
			sec.Content = map[string]string{"title": kids[0].FirstChild.Data, "body": kids[1].FirstChild.Data}
		}
		p.Sections = append(p.Sections, sec)
	}
	return p, styles, nil
}
func elements(n *dom.Node) []*dom.Node {
	var out []*dom.Node
	for c := n.FirstChild; c != nil; c = c.NextSibling {
		if c.Type == dom.ElementNode || c.Type == dom.TextNode && strings.TrimSpace(c.Data) != "" {
			out = append(out, c)
		}
	}
	return out
}
func plainNode(n *dom.Node) bool {
	return len(n.Attr) == 0 && n.FirstChild != nil && n.FirstChild == n.LastChild && n.FirstChild.Type == dom.TextNode
}
func imported(s Website) bool { return s.Renderer == (Version{"static/html", 1}) }
func importPage(s Website, pkg packageData, p Page, canvas bool, prefix string) []byte {
	var out strings.Builder
	out.WriteString(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>` + html.EscapeString(p.Title) + "</title>")
	for _, css := range pkg.Styles[p.Slug] {
		out.WriteString(`<link rel="stylesheet" href="` + html.EscapeString(prefix+css) + `">`)
	}
	out.WriteString("</head><body>")
	if pkg.Main[p.Slug] {
		out.WriteString("<main>")
	}
	for _, b := range p.Sections {
		if b.Hidden {
			continue
		}
		if canvas {
			out.WriteString(`<div data-ab-section="` + html.EscapeString(b.ID) + `">`)
		}
		if b.Type == "html" {
			markup := b.Layout["html"]
			if prefix != "" {
				markup = importRelAttr.ReplaceAllString(markup, `${1}="`+prefix+`${2}"`)
			}
			out.WriteString(markup)
		} else if b.Type == "text" {
			tag := b.Layout["heading"]
			if !inSet(tag, "h1 h2 h3") || tag == "" {
				tag = "h2"
			}
			out.WriteString("<section><" + tag + ">" + html.EscapeString(b.Content["title"]) + "</" + tag + "><p>" + html.EscapeString(b.Content["body"]) + "</p></section>")
		}
		if canvas {
			out.WriteString("</div>")
		}
	}
	if pkg.Main[p.Slug] {
		out.WriteString("</main>")
	}
	out.WriteString("</body></html>")
	return []byte(out.String())
}
func serveImport(w http.ResponseWriter, s Website, file string) error {
	var pkg packageData
	if err := json.Unmarshal(s.Data["package"], &pkg); err != nil {
		return err
	}
	if file == "" {
		file = "index.html"
	}
	if entry, ok := pkg.Files[file]; ok {
		w.Header().Set("Content-Type", entry.MIME)
		_, err := w.Write(entry.Bytes)
		return err
	}
	for _, p := range s.Pages {
		if pkg.Paths[p.Slug] == file || pkg.Paths[p.Slug] == "" && file == p.Slug+".html" {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Header().Set("Content-Security-Policy", "default-src 'none'; img-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'")
			_, err := w.Write(importPage(s, pkg, p, false, ""))
			return err
		}
	}
	return problem(404, "package file unavailable")
}
func (s *store) importSite(w http.ResponseWriter, r *http.Request) error {
	name := strings.TrimSpace(r.URL.Query().Get("name"))
	if name == "" || len(name) > 160 {
		return problem(422, "Provide a project name.")
	}
	if mediaType(r) != "application/zip" {
		return problem(415, "Upload a ZIP package.")
	}
	b, err := io.ReadAll(r.Body)
	if err != nil {
		return problem(413, "ZIP exceeds 1 MiB.")
	}
	site, err := importZip(b)
	if err != nil {
		return err
	}
	digest := sha256.Sum256(append(append([]byte(name), 0), b...))
	return s.insertImport(w, r, site, name, "import-"+hex.EncodeToString(digest[:]))
}
func (s *store) insertImport(w http.ResponseWriter, r *http.Request, site Website, name, key string) error {
	tx, err := s.db.BeginTx(r.Context(), nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	p := Summary{ID: token(), Name: name, Revision: 1}
	res, err := tx.Exec("INSERT INTO projects(id,owner,name,request_key,head) VALUES(?,?,?,?,1) ON CONFLICT(owner,request_key) DO NOTHING", p.ID, owner(r), name, key)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		err = tx.QueryRow("SELECT id,head,published FROM projects WHERE owner=? AND request_key=?", owner(r), key).Scan(&p.ID, &p.Revision, &p.Published)
		if err != nil {
			return err
		}
		writeJSON(w, 200, p)
		return nil
	}
	if err = save(r.Context(), tx, p.ID, 1, owner(r), site); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	writeJSON(w, 201, p)
	return nil
}
