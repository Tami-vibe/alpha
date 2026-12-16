// The original recipe owns page content that predates the structured section library.
package platform

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"log"
	"maps"
	"net/url"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"alphabeta.xyz/foundation/recipes"
	dom "golang.org/x/net/html"
	"golang.org/x/net/html/atom"
)

var legacySlots = make(chan struct{}, 1)

func factsHasLocation(s Website) bool {
	var shop struct{ Lat, Lng *float64 }
	return json.Unmarshal(s.Data["shop"], &shop) == nil && shop.Lat != nil && shop.Lng != nil
}

func legacyHTML(ctx context.Context, c Config, index []byte, s Website) (archive, error) {
	select {
	case legacySlots <- struct{}{}:
		defer func() { <-legacySlots }()
	default:
		return nil, problem(503, "Another historical export is being prepared. Try again shortly.")
	}
	assets, err := recipeArchive(c, index, s, false, true)
	if err != nil {
		return nil, err
	}
	for key, data := range s.Uploads {
		ext := imageExt(data)
		if strings.HasPrefix(data, "data:video/") {
			_, ext, _ = galleryVideo(data)
		}
		s.Uploads[key] = "./assets/" + key + ext
	}
	ctx, cancel := context.WithTimeout(ctx, 2*time.Second)
	defer cancel()
	entry, err := filepath.Abs(filepath.Join(c.Dist, "private", "legacy-export.mjs"))
	if err != nil {
		return nil, err
	}
	cmd := exec.CommandContext(ctx, "node", "--max-old-space-size=80", entry)
	cmd.Env = []string{"NODE_ENV=production"}
	cmd.Stdin = bytes.NewReader(raw(s))
	data, err := cmd.Output()
	if err != nil {
		var exit *exec.ExitError
		if errors.As(err, &exit) {
			log.Printf("Historical renderer exited with status %d", exit.ExitCode())
		}
		return nil, problem(503, "The historical HTML renderer is unavailable. Check the Node installation and renderer build.")
	}
	var pages map[string]string
	if err = json.Unmarshal(data, &pages); err != nil || pages["index.html"] == "" {
		return nil, fmt.Errorf("invalid historical HTML output")
	}
	out := archive{}
	if len(assets["assets/legacy-layout.css"]) == 0 {
		return nil, fmt.Errorf("missing historical recipe stylesheet")
	}
	out["assets/site.css"] = assets["assets/legacy-layout.css"]
	var theme strings.Builder
	for _, k := range slices.Sorted(maps.Keys(s.Theme)) {
		fmt.Fprintf(&theme, "--%s:%s;", k, s.Theme[k])
	}
	routes := map[string]publicPage{}
	for _, r := range publicPages(s) {
		routes[r.File] = r
	}
	var used strings.Builder
	for name, fragment := range pages {
		if !validPath(name) || filepath.Base(name) != name || !strings.HasSuffix(name, ".html") {
			return nil, fmt.Errorf("invalid historical route")
		}
		body, err := legacyFragment(fragment, pages)
		if err != nil {
			return nil, err
		}
		row := routes[name]
		if row.File == "" {
			row = publicPage{File: name, Title: strings.TrimSuffix(name, ".html")}
		}
		lang := "it"
		if name == "legal-en.html" {
			lang = "en"
		}
		if name == "404.html" {
			row.Title, row.Draft = "Pagina non trovata", true
		}
		if name == "sitemap.html" {
			row.Title = "Mappa del sito"
		}
		head := publicHead(s, row, s.PublicBase)
		if strings.Contains(body, "data-ab-location=") {
			head += `<link rel="stylesheet" href="./assets/map-leaflet.css"><script defer src="./assets/map-leaflet.js"></script><script defer src="./assets/map-static.js"></script>`
		}
		out[name] = []byte(`<!doctype html><html lang="` + lang + `" class="` + s.htmlClasses() + `" style="` + html.EscapeString(theme.String()) + `"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` + head + `<link rel="stylesheet" href="./assets/site.css"><script defer src="./interactions.js"></script></head><body>` + body + `</body></html>`)
		used.Write(out[name])
	}
	if s.PublicBase != "" {
		var index []publicPage
		for _, name := range slices.Sorted(maps.Keys(pages)) {
			if name != "404.html" && name != "service-detail.html" && name != "estimate-saved.html" {
				index = append(index, publicPage{File: name})
			}
		}
		out["sitemap.xml"] = sitemap(s.PublicBase, index)
	}
	markup := used.String()
	for name, data := range assets {
		switch {
		case strings.HasPrefix(name, "licenses/"), strings.Contains(markup, name), strings.HasSuffix(name, ".woff2") && bytes.Contains(out["assets/site.css"], []byte(filepath.Base(name))):
			out[name] = data
		}
		if strings.Contains(markup, "data-ab-location=") {
			if name == "assets/map-location.mjs" {
				out["assets/map-location.js"] = data
			}
			if strings.HasPrefix(name, "assets/atlas-countries-") {
				out["assets/map-countries.json"] = data
			}
		}
	}
	if strings.Contains(markup, "data-ab-location=") {
		if err = addStaticMap(out); err != nil {
			return nil, err
		}
	}
	if _, ok := out["stock.html"]; ok {
		out["licenses/inventory-photos.txt"] = []byte(recipes.InventoryCredits)
	}
	out["interactions.js"] = []byte(recipes.LegacyControls)
	if strings.Contains(markup, "ws-review-track") {
		out["interactions.js"] = append(out["interactions.js"], []byte("\n"+strings.Replace(recipes.AutomotiveControls, "export function", "function", 1)+"\ndocument.querySelectorAll('.ws-reviews').forEach(section=>mountWorkshopControls(section));")...)
	}
	out["README.txt"] = []byte("Unzip and open index.html. Internal pages, images, fonts, icons and worksheets work locally. Online maps and third-party destinations require a connection. Photo credits are in licenses/.\n")
	return out, nil
}

func legacyFragment(fragment string, pages map[string]string) (string, error) {
	nodes, err := dom.ParseFragment(strings.NewReader(fragment), &dom.Node{Type: dom.ElementNode, Data: "body", DataAtom: atom.Body})
	if err != nil {
		return "", err
	}
	var visit func(*dom.Node)
	visit = func(n *dom.Node) {
		for i, a := range n.Attr {
			val := a.Val
			if a.Key == "data-static-href" && n.DataAtom == atom.Button {
				dest, err := url.Parse(val)
				if err == nil && dest.User == nil && (dest.Scheme == "https" && dest.Host != "" || dest.Host == "" && dest.Scheme == "" && (strings.HasPrefix(val, "./") || strings.HasPrefix(val, "#"))) {
					n.Data, n.DataAtom = "a", atom.A
					n.Attr[i].Key = "href"
					n.Attr = append(n.Attr, dom.Attribute{Key: "data-button-link"})
				} else {
					n.Data, n.DataAtom = "span", atom.Span
					n.Attr[i].Key = "data-unavailable"
					val = ""
				}
			}
			if n.Attr[i].Key == "href" && strings.HasPrefix(val, "#") {
				file := staticRoute(strings.TrimPrefix(val, "#"))
				if _, ok := pages[strings.TrimPrefix(file, "./")]; ok {
					val = file
				}
			}
			if (a.Key == "src" || a.Key == "href" || a.Key == "poster") && strings.HasPrefix(val, "/assets/") {
				val = "." + val
			}
			if a.Key == "style" {
				val = strings.ReplaceAll(val, "url(/assets/", "url(./assets/")
			}
			n.Attr[i].Val = val
		}
		if n.DataAtom == atom.Img {
			n.Attr = slices.DeleteFunc(n.Attr, func(a dom.Attribute) bool { return a.Key == "loading" })
			n.Attr = append(n.Attr, dom.Attribute{Key: "loading", Val: "lazy"}, dom.Attribute{Key: "decoding", Val: "async"})
		}
		for child := n.FirstChild; child != nil; child = child.NextSibling {
			visit(child)
		}
	}
	var out strings.Builder
	for _, n := range nodes {
		if n.DataAtom == atom.Link {
			continue
		} // React emits image preloads for below-fold content.
		visit(n)
		if err := dom.Render(&out, n); err != nil {
			return "", err
		}
	}
	return out.String(), nil
}
