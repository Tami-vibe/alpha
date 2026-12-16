package platform

import (
	"encoding/json"
	"encoding/xml"
	"fmt"
	"html"
	"net/url"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"
)

// Each entry corresponds to one publicly addressable document on the hosted and static adapters.
type publicPage struct {
	File, Slug, Item, Title, Description, SEOTitle string
	Draft                                          bool
}

func routed(s Website) bool { return string(s.Data["pageRoutes"]) == "1" }
func publicPages(s Website) []publicPage {
	var shop struct{ Name, City string }
	json.Unmarshal(s.Data["shop"], &shop)
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	if shop.Name == "" {
		shop.Name = "Officina"
	}
	var seo map[string]map[string]string
	json.Unmarshal(s.Data["seo"], &seo)
	var pages []publicPage
	for _, p := range s.Pages {
		if p.Slug == "service-detail" {
			for _, item := range cards {
				row := publicPage{File: "service-" + item["id"] + ".html", Slug: p.Slug, Item: item["id"], Title: item["name"], Description: item["description"]}
				if o := seo["service-"+item["id"]]; o != nil {
					row.SEOTitle = o["title"]
					if o["description"] != "" {
						row.Description = o["description"]
					}
				}
				if strings.TrimSpace(row.Description) == "" {
					row.Description = strings.TrimSpace(fmt.Sprintf("%s · %s %s", row.Title, shop.Name, shop.City))
				}
				pages = append(pages, row)
			}
			continue
		}
		row := publicPage{File: p.Slug + ".html", Slug: p.Slug, Title: p.Title, Draft: p.Slug == "privacy" || p.Slug == "cookies" || p.Slug == "terms"}
		if p.Slug == "home" {
			row.File = "index.html"
			row.Title = shop.Name
		}
		for _, section := range p.Sections {
			if row.Description = section.Content["body"]; row.Description != "" {
				break
			}
			if len(section.Items) > 0 {
				row.Description = section.Items[0].Body
				break
			}
		}
		if row.Description == "" {
			row.Description = strings.TrimSpace(fmt.Sprintf("%s · %s %s", row.Title, shop.Name, shop.City))
		}
		if p.Slug == "estimate" {
			row.Description = "Prepara una richiesta per " + shop.Name + " indicando veicolo, intervento e disponibilità desiderata."
		}
		if p.Slug == "services" {
			var names []string
			for _, card := range cards {
				names = append(names, card["name"])
			}
			row.Description = "Esplora le proposte di " + shop.Name + ": " + strings.Join(names, ", ")
		}
		if o := seo[p.Slug]; o != nil {
			row.SEOTitle = o["title"]
			if o["description"] != "" {
				row.Description = o["description"]
			}
		}
		pages = append(pages, row)
	}
	if routed(s) && !slices.ContainsFunc(pages, func(p publicPage) bool { return p.File == "sitemap.html" }) {
		pages = append(pages, publicPage{File: "sitemap.html", Slug: "sitemap", Title: "Mappa del sito", Description: "Tutte le pagine e gli interventi dell’officina."})
	}
	return pages
}

type footerLink struct{ Slug, Label string }
type footerDirectory struct {
	Theme, Copyright                               string
	Services, Guides, Policies, Pages, AllServices []footerLink
	Hours                                          []string
	Sample                                         bool
}

func (s Website) footerDirectory() *footerDirectory {
	if !routed(s) {
		return nil
	}
	var shop struct {
		Name, LegalName, OpeningHours, SampleHours string
		Hours                                      []struct {
			Day, Open, Close string
			Closed           bool
		}
	}
	json.Unmarshal(s.Data["shop"], &shop)
	theme := map[string]string{"classic": "Classic", "editorial": "Editorial", "panorama": "Panorama"}[s.Theme["ab-composition"]]
	if theme == "" {
		theme = "Automotive"
	}
	name := shop.LegalName
	if name == "" {
		name = shop.Name
	}
	d := &footerDirectory{Theme: "AlphaBeta · " + theme, Copyright: fmt.Sprintf("© %d %s", time.Now().Year(), name)}
	hours := shop.OpeningHours
	if hours == "" && len(shop.Hours) == 0 {
		hours = shop.SampleHours
		d.Sample = hours != ""
	}
	if hours != "" {
		for _, line := range strings.FieldsFunc(hoursBreak.ReplaceAllString(hours, "\n"), func(r rune) bool { return r == '\n' || r == '·' || r == '|' }) {
			if line = strings.TrimSpace(line); line != "" {
				d.Hours = append(d.Hours, line)
			}
		}
	} else {
		for _, h := range shop.Hours {
			span := h.Open + "–" + h.Close
			if h.Closed {
				span = "Chiuso"
			}
			d.Hours = append(d.Hours, h.Day+" · "+span)
		}
	}
	header := s.Navigation
	if len(header) == 0 {
		header = []string{"services", "about", "gallery", "faq"}
	}
	for _, p := range publicPages(s) {
		slug := strings.TrimSuffix(p.File, ".html")
		if p.Slug == "home" {
			slug = "home"
		}
		link := footerLink{slug, p.Title}
		if p.Slug == "service-detail" {
			d.AllServices = append(d.AllServices, link)
			if len(d.Services) < 4 && !slices.Contains(header, slug) {
				d.Services = append(d.Services, link)
			}
		} else if p.Draft {
			d.Policies = append(d.Policies, link)
		} else if slug != "sitemap" {
			d.Pages = append(d.Pages, link)
			if !slices.Contains(header, slug) && (slug == "reviews" || slug == "accessibility") {
				d.Guides = append(d.Guides, link)
			}
		}
	}
	return d
}
func pageURL(base, file string) string {
	if file == "index.html" {
		return base
	}
	return base + file
}
func publicBase(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && (u.Scheme == "http" || u.Scheme == "https") && u.Host != "" && u.User == nil && u.RawQuery == "" && u.Fragment == "" && strings.HasSuffix(raw, "/")
}
func staticAbout(b Section, photos map[string]string) string {
	esc := html.EscapeString
	group := func(class, body string) string { return `<div class="` + class + `">` + body + "</div>" }
	body := aboutMarkup(b, group,
		func(class, value string) string { return `<p class="` + class + `">` + esc(value) + "</p>" },
		func(level int, value string) string { return fmt.Sprintf("<h%d>%s</h%d>", level, value, level) },
		func(m Media) string {
			if photos[m.Asset] == "" {
				return ""
			}
			return `<figure><img loading="lazy" src="` + esc(photos[m.Asset]) + `" alt="` + esc(m.Caption) + `"></figure>`
		},
		func(label, dest string) string {
			return `<a class="ab-cta" href="./` + esc(dest) + `.html">` + esc(label) + "</a>"
		})
	class := "ab-design ab-site-section"
	for _, key := range []string{"aboutMode", "sectionDivider"} {
		if v := b.Style[key]; v != "" {
			class += " design-" + key + "-" + esc(v)
		}
	}
	return group(class, `<section class="ab-about-profile" id="`+esc(b.ID)+`">`+body+"</section>")
}
func (b Section) heroSecondary(editorial bool) (string, bool) {
	count := b.Style["heroButtons"]
	dest := b.Content["secondaryTarget"]
	if dest == "" {
		dest = "services"
		if b.Content["target"] == "services" {
			dest = "estimate"
		}
	}
	visible := count != "none" && count != "one" && b.Content["secondary"] != "" && (count == "two" || b.Layout["mode"] == "marketing" || b.Layout["details"] == "carry" || editorial && b.Layout["mode"] == "split")
	return dest, visible
}

func staticHero(b Section, s Website, photos map[string]string) string {
	esc := html.EscapeString
	c := b.Content
	var copy, art strings.Builder
	if c["heroLead"] == "reviews" || c["heroLead"] == "" && c["rating"] != "" {
		if c["rating"] != "" {
			fmt.Fprintf(&copy, `<p class="ab-rating">%s</p>`, esc(c["rating"]))
		}
	} else if c["eyebrow"] != "" {
		fmt.Fprintf(&copy, `<p class="ab-kicker">%s</p>`, esc(c["eyebrow"]))
	}
	fmt.Fprintf(&copy, "<h1>%s</h1><p>%s</p>", esc(c["title"]), esc(c["body"]))
	button := func(class, label, dest string) {
		if label == "" || !identifier.MatchString(dest) {
			return
		}
		if dest == "home" {
			dest = "index"
		}
		fmt.Fprintf(&copy, `<a class="%s" href="./%s.html">%s</a>`, class, esc(dest), esc(label))
	}
	copy.WriteString(`<div class="ab-hero-actions">`)
	count := b.Style["heroButtons"]
	if count != "none" && b.Style["ctaDisplay"] != "hidden" {
		target := c["target"]
		if target == "" {
			target = "estimate"
		}
		button("ab-cta", c["action"], target)
		if dest, ok := b.heroSecondary(s.Theme["ab-composition"] == "editorial"); ok {
			button("ab-secondary", c["secondary"], dest)
		}
	}
	copy.WriteString("</div>")
	if len(b.Media) > 0 {
		first := b.Media[0]
		if c["presentation"] == "video" && photos[heroClip(b)] != "" {
			fmt.Fprintf(&art, `<video controls playsinline preload="none" poster="%s" src="%s" aria-label="%s"></video>`, esc(photos[first.Asset]), esc(photos[heroClip(b)]), esc(first.Caption))
		} else if src := photos[first.Asset]; src != "" {
			fmt.Fprintf(&art, `<img fetchpriority="high" src="%s" alt="%s">`, esc(src), esc(first.Caption))
		}
	}
	mode := esc(b.Layout["mode"])
	if mode == "marketing" {
		mode += " ab-immersive"
	}
	return `<div class="` + esc(sectionDesignClass(b, s.premium())) + `"><section id="` + esc(b.ID) + `" class="ab-feature ab-` + mode + ` ab-eyebrow-` + esc(c["eyebrowStyle"]) + `"><div class="ab-feature-copy">` + copy.String() + `</div><div class="ab-feature-art">` + art.String() + `</div></section></div>`
}

func publicHead(s Website, row publicPage, base string) string {
	var shop struct{ Name string }
	json.Unmarshal(s.Data["shop"], &shop)
	esc := html.EscapeString
	title := row.Title
	if row.SEOTitle != "" {
		title = row.SEOTitle
	} else if title != shop.Name && shop.Name != "" {
		title += " · " + shop.Name
	}
	head := fmt.Sprintf(`<meta name="alphabeta-page" content="%s" data-service="%s"><title>%s</title><meta name="description" content="%s"><meta property="og:type" content="website"><meta property="og:title" content="%s"><meta property="og:description" content="%s">`, esc(row.Slug), esc(row.Item), esc(title), esc(row.Description), esc(title), esc(row.Description))
	if base != "" {
		ld := func(v any) string { return `<script type="application/ld+json">` + string(raw(v)) + `</script>` }
		webPage := map[string]string{"@context": "https://schema.org", "@type": "WebPage", "name": title, "url": pageURL(base, row.File)}
		if !row.Draft {
			head += ld(webPage)
			if crumbs := breadcrumbs(s, row, base); crumbs != nil {
				head += ld(crumbs)
			}
			if offer := serviceOfferJSONLD(s, row, base); offer != nil {
				head += ld(offer)
			}
			if business := autoRepair(s, row, base); business != nil {
				head += ld(business)
			}
		}
		dest := esc(pageURL(base, row.File))
		head += `<link rel="canonical" href="` + dest + `"><meta property="og:url" content="` + dest + `">`
	}
	// A published site without a known address stays indexable; drafts, previews and legal drafts do not.
	if row.Draft || base == "" && !s.Public {
		head += `<meta name="robots" content="noindex,follow">`
	}
	return head
}

var schemaDays = map[string]string{"lun": "Monday", "mar": "Tuesday", "mer": "Wednesday", "gio": "Thursday", "ven": "Friday", "sab": "Saturday", "dom": "Sunday", "mon": "Monday", "tue": "Tuesday", "wed": "Wednesday", "thu": "Thursday", "fri": "Friday", "sat": "Saturday", "sun": "Sunday"}
var weekdays = []string{"Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"}
var clockTime = regexp.MustCompile(`^([01]?\d|2[0-3]):([0-5]\d)$`)
var imageFile = regexp.MustCompile(`(?i)\.(jpe?g|png|webp|gif)$`)
var hoursLine = regexp.MustCompile(`^(\p{L}+(?:\s*[-–—]\s*\p{L}+)?)\.?:?\s+(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})$`)
var dayRange = regexp.MustCompile(`\s*[-–—]\s*`)

var offerPrice = regexp.MustCompile(`(?i)(\d+(?:[.,]\d{1,2})?)\s*€|€\s*(\d+(?:[.,]\d{1,2})?)`)

// serviceOfferJSONLD describes one service page for search; never invents ratings.
func serviceOfferJSONLD(s Website, row publicPage, base string) map[string]any {
	if row.Slug != "service-detail" || row.Item == "" {
		return nil
	}
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	var card map[string]string
	for _, c := range cards {
		if c["id"] == row.Item {
			card = c
			break
		}
	}
	name := row.Title
	if name == "" && card != nil {
		name = card["name"]
	}
	if name == "" {
		return nil
	}
	out := map[string]any{
		"@context": "https://schema.org",
		"@type":    "Service",
		"name":     name,
		"url":      pageURL(base, row.File),
		"provider": map[string]any{"@id": base + "#autorepair"},
	}
	if desc := strings.TrimSpace(row.Description); desc != "" {
		out["description"] = desc
	}
	if card != nil {
		if price, ok := parseOfferPrice(card["price"]); ok {
			out["offers"] = map[string]any{"@type": "Offer", "price": price, "priceCurrency": "EUR"}
		}
	}
	return out
}

func parseOfferPrice(raw string) (string, bool) {
	m := offerPrice.FindStringSubmatch(strings.TrimSpace(raw))
	if m == nil {
		return "", false
	}
	v := m[1]
	if v == "" {
		v = m[2]
	}
	v = strings.ReplaceAll(v, ",", ".")
	if _, err := strconv.ParseFloat(v, 64); err != nil {
		return "", false
	}
	return v, true
}

// breadcrumbs lists only pages that exist: Home, the Services index for a service, then the page itself.
func breadcrumbs(s Website, row publicPage, base string) map[string]any {
	if row.Slug == "home" {
		return nil
	}
	items := []map[string]any{{"@type": "ListItem", "position": 1, "name": "Home", "item": base}}
	if row.Slug == "service-detail" {
		for _, p := range publicPages(s) {
			if p.Slug == "services" {
				items = append(items, map[string]any{"@type": "ListItem", "position": 2, "name": p.Title, "item": pageURL(base, p.File)})
			}
		}
	}
	items = append(items, map[string]any{"@type": "ListItem", "position": len(items) + 1, "name": row.Title, "item": pageURL(base, row.File)})
	return map[string]any{"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": items}
}

// autoRepair describes the business from facts that survived the public projection; absent facts are omitted.
func autoRepair(s Website, row publicPage, base string) map[string]any {
	if !routed(s) || row.Slug != "home" && row.Slug != "estimate" {
		return nil
	}
	var shop struct {
		Name, LegalName, Phone, Email, Address, City, Cap, Province, OpeningHours string
		Lat, Lng                                                                  float64
		Hours                                                                     []struct {
			Day, Open, Close string
			Closed           bool
		}
	}
	json.Unmarshal(s.Data["shop"], &shop)
	if shop.Name == "" {
		return nil
	}
	b := map[string]any{"@context": "https://schema.org", "@type": "AutoRepair", "@id": base + "#autorepair", "name": shop.Name, "url": base}
	for key, value := range map[string]string{"legalName": shop.LegalName, "telephone": shop.Phone, "email": shop.Email} {
		if value != "" {
			b[key] = value
		}
	}
	address := map[string]any{"@type": "PostalAddress"}
	for key, value := range map[string]string{"streetAddress": shop.Address, "addressLocality": shop.City, "postalCode": shop.Cap, "addressRegion": shop.Province} {
		if value != "" {
			address[key] = value
		}
	}
	if len(address) > 1 {
		b["address"] = address
	}
	lat, lng, radius := shop.Lat, shop.Lng, 0.0
	for _, p := range s.Pages {
		for _, section := range p.Sections {
			if section.Type != "map" || section.Hidden || lat != 0 || lng != 0 {
				continue
			}
			lat, _ = strconv.ParseFloat(section.Content["lat"], 64)
			lng, _ = strconv.ParseFloat(section.Content["lng"], 64)
			radius, _ = strconv.ParseFloat(section.Content["radius"], 64)
		}
	}
	var served []any
	if (lat != 0 || lng != 0) && lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180 {
		geo := map[string]any{"@type": "GeoCoordinates", "latitude": lat, "longitude": lng}
		b["geo"] = geo
		if radius > 0 {
			served = append(served, map[string]any{"@type": "GeoCircle", "geoMidpoint": geo, "geoRadius": radius * 1000})
		}
	}
	// Saved free-text hours count only when a whole line reads "days start-end"; anything else is left out.
	if len(shop.Hours) == 0 {
		for _, line := range strings.FieldsFunc(hoursBreak.ReplaceAllString(shop.OpeningHours, "\n"), func(r rune) bool { return r == '\n' || r == '·' || r == '|' }) {
			if m := hoursLine.FindStringSubmatch(strings.TrimSpace(line)); m != nil {
				shop.Hours = append(shop.Hours, struct {
					Day, Open, Close string
					Closed           bool
				}{Day: m[1], Open: m[2], Close: m[3]})
			}
		}
	}
	var specs []map[string]any
	for _, h := range shop.Hours {
		var days []string
		parts := dayRange.Split(h.Day, 2)
		first, last := dayIndex(parts[0]), dayIndex(parts[len(parts)-1])
		from, to := clockMinutes(h.Open), clockMinutes(h.Close)
		if h.Closed || first < 0 || last < 0 || from < 0 || to <= from {
			continue
		}
		for i := first; len(days) < 7; i = (i + 1) % 7 {
			days = append(days, weekdays[i])
			if i == last {
				break
			}
		}
		specs = append(specs, map[string]any{"@type": "OpeningHoursSpecification", "dayOfWeek": days, "opens": fmt.Sprintf("%02d:%02d", from/60, from%60), "closes": fmt.Sprintf("%02d:%02d", to/60, to%60)})
	}
	if specs != nil {
		b["openingHoursSpecification"] = specs
	}
	var areas []string
	json.Unmarshal(s.Data["areas"], &areas)
	for _, area := range areas {
		served = append(served, area)
	}
	if len(served) > 0 {
		b["areaServed"] = served
	}
	return b
}
func clockMinutes(v string) int {
	m := clockTime.FindStringSubmatch(strings.TrimSpace(v))
	if m == nil {
		return -1
	}
	h, _ := strconv.Atoi(m[1])
	min, _ := strconv.Atoi(m[2])
	return h*60 + min
}
func dayIndex(label string) int {
	r := []rune(strings.ToLower(strings.TrimSpace(label)))
	if len(r) < 3 {
		return -1
	}
	return slices.Index(weekdays, schemaDays[string(r[:3])])
}

// ogImage names the first image of the page (or the home page) that has a public file in this package.
func ogImage(s Website, row publicPage, base string, photos map[string]string) string {
	if base == "" || row.Draft {
		return ""
	}
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	candidates := []string{}
	for _, c := range cards {
		if c["id"] == row.Item && row.Item != "" {
			candidates = append(candidates, c["img"])
		}
	}
	for _, slug := range []string{row.Slug, "home"} {
		for _, p := range s.Pages {
			for _, section := range p.Sections {
				for _, m := range section.Media {
					if p.Slug == slug && m.Kind != "video" && !section.Hidden {
						candidates = append(candidates, m.Asset)
					}
				}
			}
		}
	}
	for _, asset := range candidates {
		// Only public image files qualify; embedded data URIs and videos never do.
		if src := photos[asset]; strings.HasPrefix(src, "./assets/") && imageFile.MatchString(src) {
			return `<meta property="og:image" content="` + html.EscapeString(base+strings.TrimPrefix(src, "./")) + `">`
		}
	}
	return ""
}

// redirectFile maps a renamed page's former address to its current file.
func redirectFile(s Website, pages []publicPage, file string) string {
	var moved map[string]string
	json.Unmarshal(s.Data["redirects"], &moved)
	to := moved[strings.TrimSuffix(file, ".html")] + ".html"
	if !strings.HasSuffix(file, ".html") || !slices.ContainsFunc(pages, func(p publicPage) bool { return p.File == to }) {
		return ""
	}
	return to
}

// redirectStubs let static hosts, which cannot send a 301, forward each former address.
func redirectStubs(s Website, pages []publicPage, base string) archive {
	var moved map[string]string
	json.Unmarshal(s.Data["redirects"], &moved)
	stubs := archive{}
	for from := range moved {
		if to := redirectFile(s, pages, from+".html"); to != "" {
			canonical := ""
			if base != "" {
				canonical = `<link rel="canonical" href="` + html.EscapeString(base+to) + `">`
			}
			stubs[from+".html"] = []byte(`<!doctype html><html lang="it"><meta charset="utf-8"><title>Pagina spostata</title>` + canonical + `<meta http-equiv="refresh" content="0;url=./` + html.EscapeString(to) + `"><p><a href="./` + html.EscapeString(to) + `">Vai alla nuova pagina</a></p></html>`)
		}
	}
	return stubs
}

// robots allows crawling and names the sitemap only when the public address is known.
func robots(base string) []byte {
	if base == "" {
		return []byte("User-agent: *\nAllow: /\n")
	}
	return []byte("User-agent: *\nAllow: /\nSitemap: " + base + "sitemap.xml\n")
}
func pageMarkup(doc string, s Website, row publicPage, base string, photos map[string]string) string {
	head := publicHead(s, row, base) + ogImage(s, row, base, photos)
	esc := html.EscapeString
	var links strings.Builder
	for _, p := range publicPages(s) {
		fmt.Fprintf(&links, `<a href="./%s">%s</a> `, esc(p.File), esc(p.Title))
	}
	var copy strings.Builder
	hasHero := false
	for _, p := range s.Pages {
		if p.Slug != row.Slug {
			continue
		}
		for _, section := range p.Sections {
			if section.Type == "hero" && !section.Hidden && s.studioEdition() && photos != nil && section.Content["title"] != "" {
				copy.WriteString(staticHero(section, s, photos))
				hasHero = true
				continue
			}
			if section.Type == "hero" || section.Hidden {
				continue
			}
			if n := s.pattern(section); n != nil && photos != nil {
				copy.WriteString(n.markup(photos, false))
				continue
			}
			if section.Type == "gallery" && photos != nil {
				fmt.Fprintf(&copy, "<section><h2>%s</h2>", esc(section.Content["title"]))
				for _, m := range section.Media {
					if m.Kind == "video" {
						fmt.Fprintf(&copy, `<figure><video controls preload="metadata" src="%s"></video><figcaption>%s</figcaption></figure>`, esc(photos[m.Asset]), esc(m.Caption))
					} else {
						copy.WriteString(picture(m.Asset, m.Caption).markup(photos, false))
					}
				}
				copy.WriteString("</section>")
				continue
			}
			if section.Purpose == "about-story" && s.premium() && photos != nil {
				copy.WriteString(staticAbout(section, photos))
				continue
			}
			if title := section.Content["title"]; title != "" {
				fmt.Fprintf(&copy, "<section><h2>%s</h2><p>%s</p>", esc(title), esc(section.Content["body"]))
				for _, item := range section.Items {
					fmt.Fprintf(&copy, "<h3>%s</h3><p>%s</p>", esc(item.Title), esc(item.Body))
				}
				copy.WriteString("</section>")
			}
		}
	}
	intro := ""
	if !hasHero {
		intro = "<h1>" + esc(row.Title) + "</h1><p>" + esc(row.Description) + "</p>"
	}
	body := `<div id="root"><main>` + intro + copy.String() + `<nav aria-label="Pagine">` + links.String() + `</nav></main></div>`
	return strings.Replace(pageTitleTag.ReplaceAllStringFunc(doc, func(string) string { return head }), `<div id="root"></div>`, body, 1)
}
func sitemap(base string, pages []publicPage) []byte {
	type loc struct {
		URL string `xml:"loc"`
	}
	entries := struct {
		XMLName xml.Name `xml:"urlset"`
		NS      string   `xml:"xmlns,attr"`
		URLs    []loc    `xml:"url"`
	}{NS: "http://www.sitemaps.org/schemas/sitemap/0.9"}
	for _, p := range pages {
		if !p.Draft {
			entries.URLs = append(entries.URLs, loc{pageURL(base, p.File)})
		}
	}
	b, _ := xml.Marshal(entries)
	return append([]byte(xml.Header), b...)
}

const notFoundPage = `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Pagina non trovata</title><style>body{margin:0;background:#f8f7f2;color:#19332e;font:1.15rem/1.6 system-ui}main{max-width:48rem;margin:12vh auto;padding:2rem}h1{font-size:clamp(3rem,8vw,6rem);line-height:1;letter-spacing:-.06em}a{display:inline-block;color:white;background:#23564c;padding:.7rem 1.3rem;border-radius:4px}</style><main><h1>Pagina non trovata</h1><p>Questo indirizzo non corrisponde a una pagina disponibile.</p><a href="./index.html">Torna alla home</a></main></html>`

// Expand only the dynamic nodes emitted by the trusted recipe layout. Authored
// text is escaped by the layout, and all substitutions below escape their data.
var nativeBlockTag = regexp.MustCompile(`<!-- (/?)wp:([a-z0-9/-]+)(?: (\{[^\n]*?\}))? (/?)-->`)
var serviceLoop = regexp.MustCompile(`(?s)<!-- wp:post-template -->\s*(.*?)\s*<!-- /wp:post-template -->`)

type staticRecipe struct {
	seed nativeSeed
	site Website
}

func staticRoute(slug string) string {
	if slug == "home" {
		return "./index.html"
	}
	return "./" + url.PathEscape(slug) + ".html"
}

func (v staticRecipe) fragment(body string, page wpSeedPage) (string, error) {
	esc := html.EscapeString
	var renderErr error
	body = serviceLoop.ReplaceAllStringFunc(body, func(loop string) string {
		var cards strings.Builder
		template := serviceLoop.FindStringSubmatch(loop)[1]
		for _, child := range v.seed.Pages {
			if child.Parent != "services" {
				continue
			}
			card, err := v.fragment(template, child)
			if err != nil {
				renderErr = err
				return ""
			}
			icon := child.ServiceIcon
			if icon == "" {
				icon = recommendedIcon(map[string]string{"id": strings.TrimPrefix(child.Slug, "service-"), "name": child.Title})
			}
			fmt.Fprintf(&cards, `<li class="wp-block-post ab-%s ab-glyph-%s" data-item-id="%s" data-symbol="%s">%s</li>`, esc(child.Slug), esc(icon), esc(child.Slug), esc(child.Symbol), card)
		}
		return `<ul class="wp-block-post-template">` + cards.String() + "</ul>"
	})
	var navIndex int
	body = nativeBlockTag.ReplaceAllStringFunc(body, func(tag string) string {
		m := nativeBlockTag.FindStringSubmatch(tag)
		name := m[2]
		if m[1] == "/" {
			if name == "navigation" {
				return "</ul></nav>"
			}
			return ""
		}
		if m[4] != "/" && name != "navigation" {
			return ""
		}
		var attrs struct {
			Label, URL, AriaLabel, OverlayMenu, ClassName, Content, Slug, Lat, Lng, Provider, Zoom, Radius string
			Level                                                                                          int
			IsLink                                                                                         bool
		}
		if m[3] != "" {
			if err := json.Unmarshal([]byte(m[3]), &attrs); err != nil {
				renderErr = err
				return ""
			}
		}
		dest := page.Slug
		if page.Destination != "" {
			dest = page.Destination
		}
		link := func(content string) string { return `<a href="` + esc(staticRoute(dest)) + `">` + content + "</a>" }
		switch name {
		case "navigation":
			navIndex++
			id := fmt.Sprintf("ab-menu-%d", navIndex)
			control := ""
			if attrs.OverlayMenu != "never" {
				control = `<button type="button" class="ab-native-menu" hidden aria-controls="` + id + `" aria-expanded="false" aria-label="Menu"><svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24"><path d="M3 8h18M3 16h18" fill="none" stroke="currentColor" stroke-width="1.5"/></svg></button>`
			}
			return `<nav class="wp-block-navigation" aria-label="` + esc(attrs.AriaLabel) + `">` + control + `<ul id="` + id + `" class="wp-block-navigation__container">`
		case "navigation-link":
			return `<li class="wp-block-navigation-item ` + esc(attrs.ClassName) + `"><a href="` + esc(attrs.URL) + `">` + esc(attrs.Label) + `</a></li>`
		case "post-title":
			text := esc(page.Title)
			if attrs.IsLink {
				text = link(text)
			}
			if attrs.Level == 1 {
				return "<h1>" + text + "</h1>"
			}
			return `<h3 class="wp-block-post-title">` + text + "</h3>"
		case "post-featured-image":
			src := v.seed.Media[page.Image]
			if src == "" {
				return ""
			}
			img := `<img loading="lazy" src="./` + esc(src) + `" alt="` + esc(page.Title) + `">`
			if attrs.IsLink {
				img = link(img)
			}
			return `<figure class="wp-block-post-featured-image">` + img + "</figure>"
		case "post-excerpt":
			return `<div class="wp-block-post-excerpt"><p class="wp-block-post-excerpt__excerpt">` + esc(page.Excerpt) + "</p></div>"
		case "read-more":
			return `<a class="wp-block-read-more ` + esc(attrs.ClassName) + `" href="` + esc(staticRoute(dest)) + `">` + esc(attrs.Content) + "</a>"
		case "page-list":
			var items strings.Builder
			for _, p := range v.seed.Pages {
				fmt.Fprintf(&items, `<li><a href="%s">%s</a></li>`, esc(staticRoute(p.Slug)), esc(p.Title))
			}
			return "<ul>" + items.String() + "</ul>"
		case "alphabeta/request":
			return staticRequestForm(v.site.RequestEndpoint)
		case "alphabeta/consent":
			return `<aside class="ab-consent" aria-label="Preferenze cookie" hidden><p>Puoi salvare le preferenze su questo dispositivo.</p><button>Rifiuta</button> <button>Accetta</button></aside>`
		case "alphabeta/location":
			return fmt.Sprintf(`<div data-ab-location data-label="%s" data-lat="%s" data-lng="%s" data-zoom="%s" data-radius="%s" data-provider="%s" aria-label="Mappa della sede" style="height:clamp(260px,38vw,420px)"></div><p><a href="https://www.openstreetmap.org/directions?route=;%s,%s">Indicazioni stradali</a></p>`, esc(attrs.Label), esc(attrs.Lat), esc(attrs.Lng), esc(attrs.Zoom), esc(attrs.Radius), esc(attrs.Provider), esc(attrs.Lat), esc(attrs.Lng))
		default:
			renderErr = fmt.Errorf("unsupported static block %s", name)
			return ""
		}
	})
	return body, renderErr
}

func staticRequestForm(endpoint string) string {
	mode, fields, action := "data-worksheet", `<label>Veicolo <input required maxlength="160" name="vehicle"></label>`, "Salva la scheda"
	intro := "Prepara una scheda sul tuo dispositivo da portare in officina."
	serviceRequired := " required"
	if endpoint != "" {
		intro = "Modulo di prova. Usa solo dati di esempio."
		serviceRequired = ""
		mode = `data-endpoint="` + html.EscapeString(endpoint) + `"`
		fields = `<label>Nome <input name="name" required maxlength="160"></label><label>Telefono <input name="phone" type="tel" required></label><label>Email <input name="email" type="email"></label><label><input required name="consent" type="checkbox"> Autorizzo la registrazione dei dati di esempio.</label>`
		action = "Invia al registro di prova"
	}
	return `<form class="ab-request" ` + mode + "><p>" + intro + "</p>" + fields + `<label>Servizio <input name="service" maxlength="120"` + serviceRequired + `></label><label>Descrizione <textarea name="description" maxlength="4096" required></textarea></label><button type="submit" disabled>` + action + `</button><p role="status">È necessario JavaScript per continuare.</p></form>`
}
