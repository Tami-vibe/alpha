package platform

import (
	"embed"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"html"
	"path"
	"sort"
	"strings"
)

//go:embed wp/interactions.js wp/Phosphor-LICENSE.txt
var themeFiles embed.FS

// Adapted from XX nativeBlock, nativeParagraph and nativeHero.
func wpBlock(name string, attrs map[string]any, markup string) string {
	meta := ""
	if len(attrs) > 0 {
		meta = " " + strings.ReplaceAll(string(raw(attrs)), "--", `\u002d\u002d`)
	}
	return "<!-- wp:" + name + meta + " -->\n" + markup + "\n<!-- /wp:" + name + " -->\n"
}
func wpGroup(class, children string) string {
	return wpBlock("group", map[string]any{"className": class}, `<div class="wp-block-group `+class+`">`+children+"</div>")
}
func wpHeading(level int, text string) string {
	attrs := map[string]any{}
	if level != 2 {
		attrs["level"] = level
	}
	return wpBlock("heading", attrs, fmt.Sprintf(`<h%d class="wp-block-heading">%s</h%d>`, level, text, level))
}
func wpP(text string) string { return wpBlock("paragraph", nil, "<p>"+html.EscapeString(text)+"</p>") }
func wpPhoto(m Media, media map[string]string) string {
	src := media[m.Asset]
	if src == "" {
		return ""
	}
	caption := ""
	if m.Partner != "" {
		m.Caption = m.Partner
	} else if m.Caption != "" {
		caption = `<figcaption class="wp-element-caption">` + html.EscapeString(m.Caption) + `</figcaption>`
	}
	return wpBlock("image", nil, `<figure class="wp-block-image"><img src="__AB_SITE__`+html.EscapeString(src)+`" alt="`+html.EscapeString(m.Caption)+`"/>`+caption+`</figure>`)
}
func wpPage(s Website, p Page, media map[string]string) string {
	var out strings.Builder
	home := p.Slug == "home"
	for _, b := range p.Sections {
		if b.Hidden {
			continue
		}
		component := home || b.Variant == "section" || b.Type != p.Slug
		var inner string
		switch {
		case b.Type == "text":
			inner = wpHeading(2, html.EscapeString(b.Content["title"])) + wpP(b.Content["body"])
		case b.Type == "html" && imported(s):
			markup := b.Layout["html"]
			markup = strings.ReplaceAll(markup, `src="`, `src="__AB_SITE__`)
			markup = strings.ReplaceAll(markup, `href="`, `href="__AB_SITE__`)
			inner = wpBlock("html", nil, markup)
		case component && b.Type == "hero":
			images := ""
			for _, m := range b.Media {
				images += wpPhoto(m, media)
			}
			inner = wpGroup("ab-slides", images) + wpGroup("ab-hero-copy", wpP(b.Content["eyebrow"])+wpHeading(1, strings.ReplaceAll(html.EscapeString(b.Content["title"]), "\n", "<br>")))
		case component && b.Type == "services":
			var cards []map[string]string
			json.Unmarshal(s.Data["services"], &cards)
			items := ""
			for _, card := range cards {
				href := "__AB_SITE__index.html#service-detail?id=" + card["id"]
				items += wpGroup("ab-card", wpHeading(3, `<a href="`+html.EscapeString(href)+`">`+html.EscapeString(card["name"])+`</a>`)+wpP(card["short"]))
			}
			inner = wpHeading(2, html.EscapeString(b.Content["title"])) + wpGroup("ab-cards", items)
			if b.Content["eyebrow"] != "" {
				inner = wpP(b.Content["eyebrow"]) + inner
			}
		case component && b.Type == "gallery":
			photos := ""
			for _, m := range b.Media {
				photos += wpPhoto(m, media)
			}
			title := b.Content["title"]
			if title == "" {
				title = "Galleria"
			}
			inner = wpHeading(2, html.EscapeString(title))
			if b.Content["body"] != "" {
				inner += wpP(b.Content["body"])
			}
			inner += wpGroup("ab-photos", photos)
		default:
			// Static bundle executes the original React-only page or section in its own document.
			inner = wpBlock("shortcode", nil, `[alphabeta_recipe page="`+p.Slug+`" section="`+b.ID+`"]`)
		}
		mode := b.Layout["mode"]
		if !identifier.MatchString(mode) {
			mode = "original"
		}
		out.WriteString(wpGroup("ab-"+b.Type+" ab-"+mode, inner))
	}
	return out.String()
}

const pngPrefix = "data:image/png;base64,"

const webpPrefix = "data:image/webp;base64,"

func imageExt(data string) string {
	if strings.HasPrefix(data, webpPrefix) {
		return ".webp"
	}
	if strings.HasPrefix(data, pngPrefix) {
		return ".png"
	}
	return ".jpg"
}
func decodeUpload(data string) ([]byte, error) {
	if strings.HasPrefix(data, webpPrefix) {
		return base64.StdEncoding.DecodeString(strings.TrimPrefix(data, webpPrefix))
	}
	if strings.HasPrefix(data, pngPrefix) {
		return base64.StdEncoding.DecodeString(strings.TrimPrefix(data, pngPrefix))
	}
	return base64.StdEncoding.DecodeString(strings.TrimPrefix(data, "data:image/jpeg;base64,"))
}
func wordpressArchive(c Config, index []byte, s Website) (archive, error) {
	if string(s.Data["compositionVersion"]) == "2" {
		return nativeArchive(c, index, s)
	}
	site, err := htmlArchive(c, index, s)
	if err != nil {
		return nil, err
	}
	a := archive{}
	const root = "alphabeta-site/"
	media := map[string]string{}
	for name, b := range site {
		a[root+"site/"+name] = b
		if path.Ext(name) == ".jpg" {
			base := strings.TrimSuffix(path.Base(name), ".jpg")
			i := strings.LastIndex(base, "-")
			if i > 0 {
				media[base[:i]+".jpg"] = name
			}
		}
	}
	// Vite hashes may contain hyphens. Match each stable recipe basename directly.
	for _, p := range s.Pages {
		for _, sec := range p.Sections {
			for _, m := range sec.Media {
				prefix := "assets/" + strings.TrimSuffix(m.Asset, ".jpg") + "-"
				for filename := range site {
					if strings.HasPrefix(filename, prefix) && strings.HasSuffix(filename, ".jpg") {
						media[m.Asset] = filename
					}
				}
			}
		}
	}
	for id, data := range s.Uploads {
		b, err := decodeUpload(data)
		if err != nil {
			return nil, err
		}
		n := "uploads/" + id + imageExt(data)
		a[root+"site/"+n] = b
		media[id] = n
	}
	for _, name := range []string{"functions.php", "style.css", "interactions.js", "README.txt"} {
		b, err := themeFiles.ReadFile("wp/" + name)
		if err != nil {
			return nil, err
		}
		a[root+name] = b
	}
	a[root+"templates/index.html"] = []byte("<!-- wp:post-content /-->")
	var shop map[string]any
	json.Unmarshal(s.Data["shop"], &shop)
	labels := map[string]string{}
	nav := ""
	for _, p := range s.Pages {
		title := p.Title
		if title == "" {
			title = p.Slug
		}
		if p.Slug == "service-detail" || p.Slug == "comune-detail" {
			continue
		}
		labels[p.Slug] = title
		target := "index.html#" + p.Slug
		if imported(s) {
			var pkg packageData
			json.Unmarshal(s.Data["package"], &pkg)
			target = pkg.Paths[p.Slug]
		}
		nav += `<a href="__AB_SITE__` + html.EscapeString(target) + `">` + html.EscapeString(title) + `</a> `
	}
	name, _ := shop["name"].(string)
	if name == "" {
		name = "Website"
	}
	hasHeader, hasFooter := false, false
	for _, b := range s.SharedSections {
		if !b.Hidden {
			hasHeader = hasHeader || b.Type == "header"
			hasFooter = hasFooter || b.Type == "footer"
		}
	}
	for i, p := range s.Pages {
		key := fmt.Sprintf("page-%d", i+1)
		markup := wpPage(s, p, media)
		if hasHeader {
			markup = wpGroup("ab-header", wpP(name)+wpBlock("paragraph", nil, "<p>"+nav+"</p>")) + markup
		}
		if hasFooter {
			markup += wpGroup("ab-footer", wpP(name))
		}
		a[root+"parts-data/"+key+".html"] = []byte(markup)
		ref := []byte(`<!-- wp:pattern {"slug":"alphabeta-site/` + key + `"} /-->`)
		a[root+"templates/"+key+".html"] = ref
		if p.Slug == "home" {
			a[root+"templates/front-page.html"] = ref
		}
		labels[key] = p.Title
		if labels[key] == "" {
			labels[key] = p.Slug
		}
	}
	palette := []map[string]string{}
	keys := []string{}
	for k := range s.Theme {
		if strings.HasPrefix(k, "color-") {
			keys = append(keys, k)
		}
	}
	sort.Strings(keys)
	for _, k := range keys {
		palette = append(palette, map[string]string{"slug": strings.TrimPrefix(k, "color-"), "name": strings.TrimPrefix(k, "color-"), "color": s.Theme[k]})
	}
	templates := []map[string]any{}
	for i := range s.Pages {
		k := fmt.Sprintf("page-%d", i+1)
		templates = append(templates, map[string]any{"name": k, "title": labels[k], "postTypes": []string{"page"}})
	}
	theme := map[string]any{"version": 3, "customTemplates": templates, "settings": map[string]any{"appearanceTools": true, "color": map[string]any{"palette": palette}, "layout": map[string]string{"contentSize": "1120px", "wideSize": "1440px"}}}
	a[root+"theme.json"] = raw(theme)
	a[root+"page-labels.json"] = raw(labels)
	var styles strings.Builder
	for k, v := range s.Theme {
		fmt.Fprintf(&styles, "--%s:%s;", k, v)
	}
	css := string(a[root+"style.css"]) + "\n:root{" + styles.String() + "}\n"
	for n := range site {
		if strings.HasSuffix(n, ".woff2") {
			font := "Roboto"
			weight := 400
			if strings.Contains(n, "outfit") {
				font = "Outfit"
				weight = 900
			}
			css += fmt.Sprintf("@font-face{font-family:'%s';font-weight:%d;src:url('site/%s')}\n", font, weight, n)
		}
	}
	if imported(s) {
		var pkg packageData
		json.Unmarshal(s.Data["package"], &pkg)
		for _, n := range pkg.Styles["home"] {
			css += string(pkg.Files[n].Bytes) + "\n"
		}
	}
	a[root+"style.css"] = []byte(css)
	return a, nil
}
