package platform

import (
	"alphabeta.xyz/foundation/recipes"
	"archive/zip"
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	dom "golang.org/x/net/html"
	"golang.org/x/net/html/atom"
	"html"
	"image/jpeg"
	"io"
	"maps"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"regexp"
	"runtime"
	"slices"
	"strings"
	"sync"
)

// Prepare bundled photography once. Keep source assets and uploaded originals intact.
func exportPhotos(dist string) (map[string][]byte, error) {
	paths, err := filepath.Glob(filepath.Join(dist, "assets", "*.jpg"))
	if err != nil {
		return nil, err
	}
	var targets []struct {
		path string
		size int64
	}
	for _, p := range paths {
		info, err := os.Stat(p)
		if err != nil {
			return nil, err
		}
		if info.Size() >= 256<<10 {
			targets = append(targets, struct {
				path string
				size int64
			}{p, info.Size()})
		}
	}
	photos := make(map[string][]byte, len(targets))
	if len(targets) == 0 {
		return photos, nil
	}
	workers := min(max(runtime.GOMAXPROCS(0), 1), 2, len(targets))
	jobs := make(chan int, len(targets))
	for i := range targets {
		jobs <- i
	}
	close(jobs)
	var mu sync.Mutex
	var firstErr error
	var wg sync.WaitGroup
	for range workers {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for idx := range jobs {
				t := targets[idx]
				f, err := os.Open(t.path)
				if err != nil {
					mu.Lock()
					if firstErr == nil {
						firstErr = err
					}
					mu.Unlock()
					return
				}
				img, err := jpeg.Decode(f)
				f.Close()
				if err != nil {
					mu.Lock()
					if firstErr == nil {
						firstErr = fmt.Errorf("bundled photo %s: %w", filepath.Base(t.path), err)
					}
					mu.Unlock()
					return
				}
				var buf bytes.Buffer
				if err = jpeg.Encode(&buf, img, &jpeg.Options{Quality: 84}); err != nil {
					mu.Lock()
					if firstErr == nil {
						firstErr = err
					}
					mu.Unlock()
					return
				}
				if int64(buf.Len()) < t.size {
					mu.Lock()
					photos[filepath.Base(t.path)] = buf.Bytes()
					mu.Unlock()
				}
			}
		}()
	}
	wg.Wait()
	if firstErr != nil {
		return nil, firstErr
	}
	return photos, nil
}

type archive map[string][]byte

func precompressedEntry(name string) bool {
	switch strings.ToLower(filepath.Ext(name)) {
	case ".jpg", ".jpeg", ".png", ".webp", ".woff2", ".mp4":
		return true
	}
	return false
}

func (a archive) zip() ([]byte, error) {
	var buf bytes.Buffer
	z := zip.NewWriter(&buf)
	for name, b := range a {
		var (
			w   io.Writer
			err error
		)
		if precompressedEntry(name) {
			w, err = z.CreateHeader(&zip.FileHeader{Name: name, Method: zip.Store})
		} else {
			w, err = z.Create(name)
		}
		if err != nil {
			return nil, err
		}
		if _, err = w.Write(b); err != nil {
			return nil, err
		}
	}
	if err := z.Close(); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

// The catalog is trusted bundled artwork shared by static HTML and block themes.
var sectionGlyphCSS = func() string {
	var css strings.Builder
	for _, key := range slices.Sorted(maps.Keys(registry.AutomotiveIcons)) {
		path := registry.AutomotiveIcons[key].Path
		svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><path d="` + path + `"/></svg>`
		uri := base64.StdEncoding.EncodeToString([]byte(svg))
		fmt.Fprintf(&css, ".design-ctaIcon-%s{--ab-cta-glyph:url(data:image/svg+xml;base64,%s)}.design-detailIcon-%s{--ab-detail-glyph:url(data:image/svg+xml;base64,%s)}\n", key, uri, key, uri)
	}
	return css.String()
}()

func siteHTML(index []byte, s Website) []byte {
	if s.studioEdition() {
		index = bytes.Replace(index, []byte("</head>"), []byte("<style>"+sectionGlyphCSS+"</style></head>"), 1)
	}
	return bytes.Replace(index, []byte(`id="website-document">{}`), append([]byte(`id="website-document">`), raw(s.renderView())...), 1)
}

// Vite's default asset suffix is an eight-character URL-safe hash, which may contain a hyphen.
var bundledPhotoName = regexp.MustCompile(`^(.+)-[A-Za-z0-9_-]{8}\.jpg$`)
var pageTitleTag = regexp.MustCompile(`<title>[^<]*</title>`)

func htmlArchive(c Config, index []byte, s Website) (archive, error) {
	return recipeArchive(c, index, s, false, false)
}
func recipeArchive(c Config, index []byte, s Website, native, standalone bool) (archive, error) {
	a := archive{}
	if imported(s) {
		var pkg packageData
		if err := json.Unmarshal(s.Data["package"], &pkg); err != nil {
			return nil, err
		}
		for _, p := range s.Pages {
			name := pkg.Paths[p.Slug]
			if name == "" {
				name = p.Slug + ".html"
			}
			a[name] = importPage(s, pkg, p, false, "")
		}
		for name, f := range pkg.Files {
			a[name] = f.Bytes
		}
		return a, nil
	}
	if s.Renderer != (Version{"figma-make/alpha", 1}) {
		return nil, problem(422, "unsupported export renderer")
	}
	var facts struct{ Name, City string }
	if err := json.Unmarshal(s.Data["shop"], &facts); err != nil {
		return nil, err
	}
	if !native && len(s.Uploads) > 0 {
		files := map[string]string{}
		for key, data := range s.Uploads {
			if !identifier.MatchString(key) {
				return nil, problem(422, "invalid media identity")
			}
			name := "assets/" + key + imageExt(data)
			var encoded []byte
			var err error
			if strings.HasPrefix(data, "data:video/") {
				var ext string
				var ok bool
				encoded, ext, ok = galleryVideo(data)
				name = "assets/" + key + ext
				if !ok {
					return nil, problem(422, "invalid video")
				}
			} else {
				encoded, err = decodeUpload(data)
				if err != nil {
					return nil, err
				}
			}
			a[name] = encoded
			files[key] = "./" + name
		}
		s.Uploads = files
	}
	dir := filepath.Join(c.Dist, "assets")
	entries, err := os.ReadDir(dir)
	if err != nil {
		return nil, err
	}
	photos := map[string]string{}
	for k, v := range s.Uploads {
		photos[k] = v
	}
	for _, entry := range entries {
		if strings.HasSuffix(entry.Name(), ".mp4") {
			for _, clip := range []string{"brake-disc", "headlight", "workshop-meter"} {
				if strings.HasPrefix(entry.Name(), clip+"-") {
					photos[clip] = "./assets/" + entry.Name()
				}
			}
		}
		if match := bundledPhotoName.FindStringSubmatch(entry.Name()); match != nil {
			photos[match[1]+".jpg"] = "./assets/" + entry.Name()
		}
	}
	var cards []map[string]string
	if err := json.Unmarshal(s.Data["services"], &cards); err != nil {
		return nil, err
	}
	if !standalone {
		doc := string(siteHTML(index, s))
		if s.premium() && !native {
			// The exported document has the same theme before the interactive renderer mounts.
			var css strings.Builder
			for _, key := range slices.Sorted(maps.Keys(s.Theme)) {
				value := s.Theme[key]
				if spec, ok := registry.PremiumTokens[key]; ok && slices.Contains(spec.Values, value) || strings.HasPrefix(key, "color-") && color.MatchString(value) {
					fmt.Fprintf(&css, "--%s:%s;", key, value)
				}
			}
			doc = strings.Replace(doc, `<html lang="it">`, `<html lang="it" class="ab-premium ab-studio" style="`+html.EscapeString(css.String())+`">`, 1)
		}
		rows := publicPages(s)
		entry := func(name, slug, service, title, summary string) {
			head := fmt.Sprintf(`<meta name="alphabeta-page" content="%s" data-service="%s"><title>%s</title>`, slug, html.EscapeString(service), html.EscapeString(title))
			if i := slices.IndexFunc(rows, func(r publicPage) bool {
				return r.File == name || service != "" && r.File == "service-"+service+".html"
			}); i >= 0 {
				head = publicHead(s, rows[i], s.PublicBase) + ogImage(s, rows[i], s.PublicBase, photos)
			}
			page := pageTitleTag.ReplaceAllStringFunc(doc, func(string) string { return head })
			a[name] = []byte(strings.Replace(page, `<div id="root"></div>`, `<div id="root"><main><h1>`+html.EscapeString(title)+`</h1>`+summary+`</main></div>`, 1))
		}
		for _, p := range s.Pages {
			if !identifier.MatchString(p.Slug) {
				return nil, problem(422, "invalid static page slug")
			}
			title := p.Title
			if title == "" {
				title = p.Slug
			}
			if p.Slug == "home" {
				title = facts.Name
			} else {
				title = title + " · " + facts.Name
			}
			var summary strings.Builder
			for _, b := range p.Sections {
				if b.Purpose == "about-story" && s.premium() {
					summary.WriteString(staticAbout(b, photos))
					continue
				}
				if b.Content["title"] != "" {
					fmt.Fprintf(&summary, `<section id="%s"><h2>%s</h2><p>%s</p></section>`, html.EscapeString(b.ID), html.EscapeString(b.Content["title"]), html.EscapeString(b.Content["body"]))
				}
			}
			name := p.Slug + ".html"
			if p.Slug == "home" {
				name = "index.html"
			}
			if p.Slug == "service-detail" && len(cards) > 0 {
				for i, card := range cards {
					if !identifier.MatchString(card["id"]) {
						return nil, problem(422, "invalid service ID")
					}
					heading := card["name"] + " · " + facts.Name
					text := "<p>" + html.EscapeString(card["description"]) + "</p>" + summary.String()
					entry("service-"+card["id"]+".html", p.Slug, card["id"], heading, text)
					if i == 0 {
						entry(name, p.Slug, card["id"], heading, text)
					}
				}
			} else {
				entry(name, p.Slug, "", title, summary.String())
			}
		}
		if routed(s) {
			for _, row := range publicPages(s) {
				a[row.File] = []byte(pageMarkup(doc, s, row, s.PublicBase, photos))
			}
			if len(cards) > 0 && a["service-detail.html"] != nil {
				a["service-detail.html"] = a["service-"+cards[0]["id"]+".html"]
			}
			home := "./index.html"
			if base, err := url.Parse(s.PublicBase); err == nil && base.Path != "" {
				home = base.EscapedPath()
			}
			a["404.html"] = []byte(strings.Replace(notFoundPage, "./index.html", html.EscapeString(home), 1))
			if s.PublicBase != "" {
				a["sitemap.xml"] = sitemap(s.PublicBase, publicPages(s))
			}
			a["robots.txt"] = robots(s.PublicBase)
			maps.Copy(a, redirectStubs(s, publicPages(s), s.PublicBase))
		}
	}
	// Composition v2 resolves photos through document media and service cards.
	// Older recipe pages also use built-in photo references.
	referenced := map[string]bool{}
	if string(s.Data["compositionVersion"]) == "2" {
		for _, page := range s.Pages {
			for _, b := range page.Sections {
				for _, card := range b.Cards {
					referenced[card["image"]] = true
				}
				for _, m := range b.Media {
					referenced[m.Asset] = true
				}
			}
		}
		for _, c := range cards {
			referenced[c["img"]] = true
			if c["includes"] != "" {
				referenced[registry.ServiceIncludesPhotos[c["id"]]] = true
			}
		}
	}
	pulseFiles := map[string]bool{}
	clips := map[string]bool{}
	mapNeeded := standalone && historicalRecipe(s) && factsHasLocation(s)
	for _, p := range s.Pages {
		for _, b := range p.Sections {
			if b.Type == "hero" && b.Content["presentation"] == "video" {
				key := b.Content["clip"]
				if key == "" {
					key = "brake-disc"
				}
				clips[key] = true
			}
			if b.Layout["mode"] == "pulse-contact" {
				pulseFiles["pulse-it-"+b.Content["mapProvince"]+".json"] = true
				mapNeeded = true
			}
			if b.Type == "map" && b.Content["provider"] != "" {
				mapNeeded = true
			}
		}
	}
	// WordPress owners may insert a location after installation. Ship the adapter
	// with native themes even when this published revision contains no map.
	if native && !standalone {
		if _, err := os.Stat(filepath.Join(dir, "map-location.mjs")); err == nil {
			mapNeeded = true
		}
	}
	exportMap := c.exportPhotos
	if standalone && exportMap == nil && c.loadExportPhotos != nil {
		exportMap, err = c.loadExportPhotos()
		if err != nil {
			return nil, err
		}
	}
	for _, e := range entries {
		if !e.Type().IsRegular() {
			continue
		}
		n := e.Name()
		if strings.HasPrefix(n, "pulse-it-") && !pulseFiles[n] {
			continue
		}
		if standalone && (strings.HasPrefix(n, "index-") || n == "wp-content-layout.css" || strings.HasPrefix(n, "map-") && !mapNeeded) {
			continue
		}
		if strings.HasPrefix(n, "material-language-") {
			if s.Theme["ab-composition"] != "panorama" && !historicalRecipe(s) {
				continue
			}
			a["licenses/Material-Symbols-LICENSE.txt"], err = shell.ReadFile("ui/material-symbols-LICENSE.txt")
			if err != nil {
				return nil, err
			}
		}
		if n == "workshop-photography.txt" && !s.premium() {
			continue
		}
		if filepath.Ext(n) == ".mp4" && !slices.ContainsFunc([]string{"headlight", "brake-disc", "workshop-meter"}, func(k string) bool { return clips[k] && strings.HasPrefix(n, k+"-") }) {
			continue
		}
		if (strings.HasPrefix(n, "map-") || n == "wp-content-layout.css") && !native && !standalone {
			continue
		}
		if !mapNeeded && strings.HasPrefix(n, "atlas-countries-") {
			continue
		}
		if string(s.Data["compositionVersion"]) == "2" && filepath.Ext(n) == ".jpg" {
			wanted := false
			for asset := range referenced {
				if strings.HasSuffix(asset, ".jpg") && strings.HasPrefix(n, strings.TrimSuffix(asset, ".jpg")+"-") {
					wanted = true
					break
				}
			}
			if !wanted {
				continue
			}
		}
		if strings.HasPrefix(n, "index-") && !bytes.Contains(index, []byte(n)) {
			continue
		}
		if standalone {
			if optimized := exportMap[n]; len(optimized) > 0 {
				a["assets/"+n] = optimized
				continue
			}
		}
		b, err := os.ReadFile(filepath.Join(dir, n))
		if err != nil {
			return nil, err
		}
		a["assets/"+n] = b
	}
	if s.premium() || s.chiavari() {
		a["licenses/Phosphor-LICENSE.txt"], err = themeFiles.ReadFile("wp/Phosphor-LICENSE.txt")
		if err != nil {
			return nil, err
		}
	}
	licenseFiles := []string{"OFL-Outfit.txt", "LICENSE-Roboto.txt"}
	if s.premium() {
		licenseFiles = append(licenseFiles, "workshop-photography.txt")
	}
	if mapNeeded {
		licenseFiles = append(licenseFiles, "world-atlas.txt", "Leaflet.txt")
	}
	// Older render bundles predate Vite's dependency notice manifest.
	if data, err := os.ReadFile(filepath.Join(c.Dist, "licenses", "bundled-dependencies.md")); err == nil {
		a["licenses/bundled-dependencies.md"] = data
	} else if !os.IsNotExist(err) {
		return nil, err
	}
	for _, name := range licenseFiles {
		b, err := os.ReadFile(filepath.Join(c.Dist, "licenses", name))
		if err != nil {
			return nil, err
		}
		a["licenses/"+name] = b
	}
	a["README.txt"] = []byte("Serve this folder with a static web server, for example python3 -m http.server 8080. Open index.html via HTTP. Open page .html files directly or use existing hash links. Delivery requires an explicitly configured test sink and an allowed hosting origin. Otherwise the estimate is a local worksheet. External maps and third-party links require network access.\n")
	if routed(s) {
		a["README.txt"] = append(a["README.txt"], []byte("Canonical directory: "+s.PublicBase+"\nChoose the deployment directory under Project files before downloading. Configure your static host to serve 404.html with HTTP status 404 on unknown paths. Put robots.txt at the origin root or merge its sitemap directive into the origin robots policy. Legal pages contain draft copy and use noindex.\n")...)
	}
	return a, nil
}
func historicalRecipe(s Website) bool {
	return s.Renderer == (Version{"figma-make/alpha", 1}) && string(s.Data["compositionVersion"]) != "2"
}

func (s *store) exportSite(w http.ResponseWriter, r *http.Request) error {
	format := r.PathValue("format")
	if format == "project" {
		return s.downloadBackup(w, r)
	}
	if format != "html" {
		return problem(404, "unknown package format")
	}
	d, err := read(r.Context(), s.db, r.PathValue("id"), owner(r), 0, false)
	if err != nil {
		return err
	}
	draftExport := r.URL.Query().Get("source") == "saved-draft"
	if !draftExport && d.Published == 0 {
		return problem(409, "Publish a revision before downloading a public website.")
	}
	if !draftExport && d.Published != d.Revision {
		d, err = read(r.Context(), s.db, d.ID, d.Owner, d.Published, false)
		if err != nil {
			return err
		}
	}
	d.Website, err = publicWebsite(d.Website, format)
	if err != nil {
		return err
	}
	s.outputIdentity(&d, !draftExport)
	if base := r.URL.Query().Get("base"); base != "" && format == "html" {
		if !publicBase(base) {
			return problem(422, "Enter an absolute HTTP(S) site directory ending in a slash.")
		}
		d.PublicBase = base
	}
	req, err := http.NewRequestWithContext(r.Context(), "POST", s.config.RendererURL+"/v1/export/html", bytes.NewReader(raw(d.Website)))
	if err != nil {
		return err
	}
	req.Header.Set("Authorization", "Bearer "+s.config.RendererKey)
	req.Header.Set("Content-Type", "application/json")
	res, err := client.Do(req)
	if err != nil {
		return problem(503, "export renderer unavailable")
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return problem(res.StatusCode, "cannot export this document")
	}
	w.Header().Set("Content-Type", "application/zip")
	w.Header().Set("Content-Disposition", fmt.Sprintf(`attachment; filename="alphabeta-%s-r%d-%s.zip"`, d.ID, d.Revision, format))
	_, err = io.Copy(w, res.Body)
	return err
}

func standalonePages(s Website, seed nativeSeed, files archive, root string, assets archive) (archive, error) {
	out := archive{}
	for name, data := range files {
		n := strings.TrimPrefix(name, root)
		if strings.HasPrefix(n, "assets/") || strings.HasPrefix(n, "uploads/") || strings.HasPrefix(n, "licenses/") || n == "interactions.js" {
			out[n] = data
		}
	}
	rows := publicPages(s)
	if routed(s) {
		seed.Pages = append(seed.Pages, wpSeedPage{Slug: "404", Title: "Pagina non trovata", Body: `<section class="kit-directory"><h1>Pagina non trovata</h1><p>Questo indirizzo non corrisponde a una pagina disponibile.</p><a href="./index.html">Torna alla home</a></section>`, Draft: true})
		if s.PublicBase != "" {
			out["sitemap.xml"] = sitemap(s.PublicBase, rows)
		}
		out["robots.txt"] = robots(s.PublicBase)
		maps.Copy(out, redirectStubs(s, rows, s.PublicBase))
	}
	out["README.txt"] = []byte("Unzip the entire folder and open index.html in a browser. To publish, upload this folder to a static host. Road tiles, external destinations and form delivery require a connection. Without a configured destination the form saves a local worksheet.\n")
	var css strings.Builder
	for _, name := range slices.Sorted(maps.Keys(out)) {
		if strings.HasSuffix(name, ".woff2") {
			family, weight := "Roboto", 400
			if strings.Contains(name, "outfit") {
				family, weight = "Outfit", 900
			}
			if strings.Contains(name, "material-language") {
				family = "Material Symbols Outlined"
			}
			fmt.Fprintf(&css, "@font-face{font-family:'%s';font-weight:%d;font-display:swap;src:url('./%s') format('woff2')}\n", family, weight, name)
		}
	}
	layout := assets["assets/site-layout.css"]
	if len(layout) == 0 {
		return nil, problem(503, "Rebuild the renderer assets to enable standalone HTML export.")
	}
	css.Write(layout)
	css.WriteString("\nhtml.ab-website{")
	for _, k := range slices.Sorted(maps.Keys(s.Theme)) {
		fmt.Fprintf(&css, "--%s:%s;", k, s.Theme[k])
	}
	css.WriteString("}\n@scope (.ab-website){")
	css.WriteString(staticBaseCSS)
	// Include only the masks that an exported page or service actually uses.
	var markup strings.Builder
	for _, p := range seed.Pages {
		markup.WriteString(p.Body)
	}
	markup.WriteString(seed.Header)
	markup.WriteString(seed.Footer)
	for _, rule := range strings.Split(sectionGlyphCSS, "}") {
		sel, _, ok := strings.Cut(strings.TrimSpace(rule), "{")
		if ok && strings.Contains(markup.String(), strings.TrimPrefix(sel, ".")) {
			css.WriteString(rule + "}")
		}
	}
	usedIcons := map[string]bool{}
	for _, p := range seed.Pages {
		if p.Parent != "services" {
			continue
		}
		key := p.ServiceIcon
		if key == "" {
			key = recommendedIcon(map[string]string{"id": strings.TrimPrefix(p.Slug, "service-"), "name": p.Title})
		}
		if icon, ok := registry.AutomotiveIcons[key]; ok && !usedIcons[key] {
			usedIcons[key] = true
			svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="white"><path d="` + icon.Path + `"/></svg>`
			fmt.Fprintf(&css, ".ab-service-query li.ab-glyph-%s{--ab-icon:url(data:image/svg+xml;base64,%s)}", key, base64.StdEncoding.EncodeToString([]byte(svg)))
		}
	}
	css.WriteString("}")
	out["site.css"] = []byte(css.String())
	interactions, _ := themeFiles.ReadFile("wp/interactions.js")
	js := ""
	if terms := files[root+"translations.json"]; len(terms) > 0 {
		js = "window.abWorkshopEnglish=" + string(terms) + ";\n"
	}
	js += staticMenuJS + "\n" + strings.Replace(recipes.RequestForm, "export function", "function", 1) + "\n" + string(interactions)
	if s.studioEdition() {
		js += "\n" + strings.Replace(recipes.AutomotiveControls, "export function", "function", 1) + "\nmountWorkshopControls(document.body);"
	}
	out["interactions.js"] = []byte(js)
	classes := s.htmlClasses()
	replace := []string{"__AB_SITE__", "./"}
	for _, p := range seed.Pages {
		replace = append(replace, "__AB_URL_"+p.Slug+"__", staticRoute(p.Slug))
	}
	links := strings.NewReplacer(replace...)
	routes := map[string]publicPage{}
	for _, r := range publicPages(s) {
		routes[r.File] = r
	}
	routes["404.html"] = publicPage{File: "404.html", Slug: "404", Title: "Pagina non trovata", Draft: true}
	view := staticRecipe{seed, s}
	stored := map[string]string{}
	for asset, name := range seed.Media {
		stored[asset] = "./" + name
	}
	for _, page := range seed.Pages {
		filename := strings.TrimPrefix(staticRoute(page.Slug), "./")
		r, ok := routes[filename]
		if !ok {
			return nil, fmt.Errorf("missing static route %s", filename)
		}
		main := page.Body
		if page.Slug == "sitemap" {
			main = "<h1>" + html.EscapeString(page.Title) + "</h1>" + main
		}
		body := "<header>" + seed.Header + "</header><main>" + main + "</main><footer>" + seed.Footer + "</footer>"
		for _, section := range s.SharedSections {
			if section.Type == "consent" {
				body += designGroup(section, "<!-- wp:alphabeta/consent /-->", s.premium())
			}
		}
		body, err := view.fragment(body, page)
		if err != nil {
			return nil, err
		}
		body, err = semanticBody(links.Replace(body), s.Pages)
		if err != nil {
			return nil, err
		}
		head := publicHead(s, r, s.PublicBase)
		head += ogImage(s, r, s.PublicBase, stored)
		if favicon := seed.Media[seed.Favicon]; favicon != "" {
			head += `<link rel="icon" href="./` + html.EscapeString(favicon) + `">`
		}
		if strings.Contains(body, "data-ab-location") {
			head += `<link rel="stylesheet" href="./assets/map-leaflet.css"><script defer src="./assets/map-leaflet.js"></script><script defer src="./assets/map-static.js"></script>`
		}
		out[filename] = []byte(`<!doctype html><html lang="it" class="` + classes + `"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` + head + `<link rel="stylesheet" href="./site.css"><script defer src="./interactions.js"></script></head><body class="wp-site-blocks">` + body + "</body></html>")
	}
	for _, p := range seed.Pages {
		if p.Parent == "services" {
			out["service-detail.html"] = out[strings.TrimPrefix(staticRoute(p.Slug), "./")]
			break
		}
	}
	var pages strings.Builder
	for name, data := range out {
		if strings.HasSuffix(name, ".html") {
			pages.Write(data)
		}
	}
	content := pages.String()
	for name := range out {
		switch filepath.Ext(name) {
		case ".jpg", ".png", ".mp4", ".webm":
			if !strings.Contains(content, name) {
				delete(out, name)
			}
		}
	}
	if !strings.Contains(content, "data-ab-location") {
		for name := range out {
			if strings.HasPrefix(name, "assets/map-") {
				delete(out, name)
			}
		}
	} else {
		if err := addStaticMap(out); err != nil {
			return nil, err
		}
	}
	return out, nil
}

func addStaticMap(out archive) error {
	location := out["assets/map-location.js"]
	atlas := out["assets/map-countries.json"]
	if len(location) == 0 || !json.Valid(atlas) {
		return fmt.Errorf("missing packaged map data")
	}
	pulse := map[string]json.RawMessage{}
	for name, data := range out {
		if strings.HasPrefix(name, "assets/pulse-it-") && strings.HasSuffix(name, ".json") {
			if !json.Valid(data) {
				return fmt.Errorf("invalid Pulse boundary")
			}
			pulse[name] = data
			delete(out, name)
		}
	}
	out["assets/map-static.js"] = []byte("(()=>{const pulse=" + string(raw(pulse)) + ";" + string(location) + "\nconst atlas=URL.createObjectURL(new Blob([" + string(raw(string(atlas))) + "],{type:'application/json'}));for(const el of document.querySelectorAll('[data-ab-location]'))mountLocation(window.L,el,atlas,pulse[el.dataset.boundary]);})();")
	out["assets/map-static.js"] = bytes.Replace(out["assets/map-static.js"], []byte("export function mountLocation"), []byte("function mountLocation"), 1)
	delete(out, "assets/map-countries.json")
	delete(out, "assets/map-location.js")
	return nil
}

// Use native landmarks for document sections, and leave the first Hero photo eager.
func semanticBody(body string, pages []Page) (string, error) {
	sections := map[string]string{}
	for _, p := range pages {
		for _, b := range p.Sections {
			sections[b.ID] = b.Type
		}
	}
	parent := &dom.Node{Type: dom.ElementNode, Data: "body", DataAtom: atom.Body}
	nodes, err := dom.ParseFragment(strings.NewReader(body), parent)
	if err != nil {
		return "", err
	}
	heroImage := false
	var visit func(*dom.Node, bool)
	visit = func(n *dom.Node, hero bool) {
		id, class := "", ""
		for _, a := range n.Attr {
			if a.Key == "id" {
				id = a.Val
			}
			if a.Key == "class" {
				class = a.Val
			}
		}
		if kind, ok := sections[id]; ok && n.DataAtom == atom.Div {
			n.Data, n.DataAtom = "section", atom.Section
			hero = kind == "hero" || kind == "service-detail"
		} else if n.DataAtom == atom.Div && slices.Contains(strings.Fields(class), "kit-item") {
			n.Data, n.DataAtom = "article", atom.Article
		}
		if n.DataAtom == atom.Img {
			n.Attr = slices.DeleteFunc(n.Attr, func(a dom.Attribute) bool { return a.Key == "loading" || a.Key == "decoding" })
			n.Attr = append(n.Attr, dom.Attribute{Key: "decoding", Val: "async"})
			if hero && !heroImage {
				heroImage = true
				n.Attr = append(n.Attr, dom.Attribute{Key: "fetchpriority", Val: "high"})
			} else {
				n.Attr = append(n.Attr, dom.Attribute{Key: "loading", Val: "lazy"})
			}
		}
		for c := n.FirstChild; c != nil; c = c.NextSibling {
			visit(c, hero)
		}
	}
	var out strings.Builder
	for _, n := range nodes {
		visit(n, false)
		if err := dom.Render(&out, n); err != nil {
			return "", err
		}
	}
	return out.String(), nil
}

const staticBaseCSS = `
body{margin:0;font:var(--ab-body-size,1rem)/1.5 var(--font-body);background:var(--color-bg);color:var(--color-ink)}
*,*::before,*::after{box-sizing:border-box}img,video{max-width:100%;height:auto}figure,p,h1,h2,h3,ul{margin:0}
h1,h2,h3{font-family:var(--font-display);font-weight:400;line-height:1}
.wp-block-buttons,.wp-block-navigation__container{display:flex;align-items:center;gap:1rem}.wp-block-navigation__container{flex-wrap:wrap}.wp-block-navigation-item>a{white-space:nowrap}.wp-block-navigation__container,.wp-block-post-template{list-style:none;padding:0}.wp-block-button__link{display:inline-block;text-decoration:none}.wp-block-post-template{margin:0}
.ab-native-menu{display:none}.ab-native-menu[hidden]{display:none}
@media(max-width:1199px){.ab-native-menu:not([hidden]){display:inline-flex;align-items:center;min-height:44px;border:0;background:transparent;color:inherit;cursor:pointer}.ab-native-menu[aria-expanded=false]:not([hidden])+ul{display:none}.ab-native-menu[aria-expanded=true]+ul{position:absolute;z-index:20;top:100%;right:0;display:grid;padding:1rem;background:var(--color-surface);color:var(--color-ink)}}
`

const staticMenuJS = `
for(const button of document.querySelectorAll('.ab-native-menu')){
  const nav=button.closest('nav')
  button.hidden=false
  button.addEventListener('click',()=>button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true')))
  nav.addEventListener('keydown',e=>{if(e.key==='Escape'){button.setAttribute('aria-expanded','false');button.focus()}})
  nav.addEventListener('focusout',e=>{if(!nav.contains(e.relatedTarget))button.setAttribute('aria-expanded','false')})
}
`

func (s Website) htmlClasses() string {
	classes := "ab-website"
	if s.studioEdition() {
		classes += " ab-studio"
	}
	if s.premium() {
		classes += " ab-premium"
	}
	switch s.Theme["ab-composition"] {
	case "panorama":
		classes += " ab-panorama"
	case "editorial":
		classes += " ab-reading"
	}
	if s.websiteTheme() == "dark" {
		classes += " ab-site-dark"
	}
	if inSet(s.Theme["ab-mobile-space"], "24px 48px") {
		classes += " ab-mobile-default"
	}
	return classes
}
