package platform

import (
	"alphabeta.xyz/foundation/recipes"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"html"
	"maps"
	"path"
	"regexp"
	"slices"
	"strconv"
	"strings"
)

var importTokenKey = regexp.MustCompile(`^[a-z][a-z0-9-]+$`)
var foregroundToken = regexp.MustCompile(`^ab-(on-accent|on-accent-hover|accent-ink|accent-ink-inverse|icon-\d00|icon-0)$`)
var importRem = regexp.MustCompile(`-?(?:[0-9]+(?:\.[0-9]+)?|\.[0-9]+)rem\b`)

// WordPress stores editable services as child Pages. Query blocks read their canonical titles.
func wpServiceQuery(withPhoto bool, link string) string {
	query := map[string]any{"perPage": 100, "pages": 0, "offset": 0, "postType": "page", "order": "asc", "orderBy": "menu_order", "inherit": false, "parents": []int{987654321}}
	inner := "<!-- wp:post-title {\"level\":3,\"isLink\":true} /-->\n<!-- wp:post-excerpt {\"showMoreOnNewLine\":false} /-->\n" + link
	if withPhoto {
		inner = "<!-- wp:post-featured-image {\"isLink\":true} /-->" + inner
	}
	loop := wpBlock("post-template", nil, inner)
	return wpBlock("query", map[string]any{"query": query, "className": "ab-service-query"}, `<div class="wp-block-query ab-service-query">`+loop+"</div>")
}
func wpPhone(phone, label string) string {
	if phone == "" {
		return ""
	}
	return wpBlock("paragraph", nil, `<p><a href="tel:`+html.EscapeString(phone)+`">`+html.EscapeString(label)+`</a></p>`)
}
func wpButton(label, dest string) string {
	link := wpBlock("button", nil, `<div class="wp-block-button"><a class="wp-block-button__link wp-element-button" href="__AB_URL_`+dest+`__">`+html.EscapeString(label)+`</a></div>`)
	return wpBlock("buttons", nil, `<div class="wp-block-buttons">`+link+`</div>`)
}

// Keep the service title and photo connected to their native WordPress fields.
func wpServiceHero(b Section, card, shop map[string]string, catalog string, estimate bool, media map[string]string) string {
	paragraph := func(class, markup string) string {
		return wpBlock("paragraph", map[string]any{"className": class}, `<p class="`+class+`">`+markup+"</p>")
	}
	esc := html.EscapeString
	copy := paragraph("ab-service-hero-crumbs", `<a href="__AB_URL_home__">Home</a> / <a href="__AB_URL_services__">`+esc(catalog)+`</a> / `+esc(card["name"]))
	if eyebrow := b.Content["eyebrow"]; eyebrow != "" {
		copy += paragraph("ab-service-hero-kicker", esc(eyebrow))
	}
	copy += `<!-- wp:post-title {"level":1} /-->`
	if card["description"] != "" {
		copy += paragraph("ab-service-hero-lead", esc(card["description"]))
	}
	offer := ""
	if card["price"] != "" {
		offer += paragraph("ab-service-hero-price", esc(card["price"]))
	}
	if card["duration"] != "" {
		offer += paragraph("ab-service-hero-duration", esc(card["duration"]))
	}
	if offer != "" {
		copy += wpGroup("ab-service-hero-offer", offer)
	}
	actions := ""
	if shop["phone"] != "" {
		label := b.Content["phoneText"]
		if label == "" {
			label = "Chiama ora"
		}
		actions = wpPhone(shop["phone"], label)
	} else if estimate {
		label := b.Content["action"]
		if label == "" {
			label = "Richiedi un preventivo"
		}
		actions = strings.Replace(wpButton(label, "estimate"), "__AB_URL_estimate__", "__AB_URL_estimate__#service="+card["id"], 1)
	}
	if validGoogleListing(shop["gbpUrl"]) {
		label := "Vedi su Google Maps"
		score, count := shop["googleRating"], shop["googleReviewCount"]
		if googleRating.MatchString(score) && googleReviewCount.MatchString(count) {
			noun := "recensioni"
			if count == "1" {
				noun = "recensione"
			}
			label = "<strong>" + strings.ReplaceAll(score, ".", ",") + " / 5</strong> · Google<br>" + count + " " + noun
		}
		actions += paragraph("ab-service-review-chip", `<a href="`+esc(shop["gbpUrl"])+`">`+label+`</a>`)
	}
	if actions != "" {
		copy += wpGroup("ab-service-hero-actions", actions)
	}
	grid := wpGroup("ab-service-hero-copy", copy)
	if card["img"] != "" {
		artClass := "ab-service-hero-art"
		if corner := b.Content["mediaCorners"]; inSet(corner, "square round") {
			artClass += " ab-service-corners-" + corner
		}
		grid += wpGroup(artClass, wpGroup("ab-service-hero-photo", "<!-- wp:post-featured-image /-->"))
	}
	band := wpGroup("ab-service-hero-grid ab-service-page-inner", grid)
	band += wpServiceList("ab-service-proof-bar ab-service-page-inner", card["highlights"], "·")
	content := wpGroup("ab-service-hero-band", band)
	if list := wpServiceList("", card["includes"], "\n"); list != "" {
		included := wpGroup("ab-service-includes-copy", wpHeading(2, "Cosa è incluso")+list)
		if asset := registry.ServiceIncludesPhotos[card["id"]]; media[asset] != "" && asset != card["img"] {
			included += wpGroup("ab-service-includes-art", wpPhoto(Media{Asset: asset}, media))
		}
		content += wpGroup("ab-service-includes ab-service-page-inner", wpGroup("ab-service-includes-split", included))
	}
	return wpGroup("ab-service-page", wpGroup("ab-service-hero", content))
}

func wpServiceList(class, text, separator string) string {
	var items strings.Builder
	for value := range strings.SplitSeq(text, separator) {
		if value = strings.TrimSpace(value); value != "" {
			items.WriteString(wpBlock("list-item", nil, "<li>"+html.EscapeString(value)+"</li>"))
		}
	}
	if items.Len() == 0 {
		return ""
	}
	return wpBlock("list", map[string]any{"className": class}, `<ul class="wp-block-list `+class+`">`+items.String()+"</ul>")
}

type wpSeedPage struct {
	Slug, Title, Parent, Excerpt, Body, Image string
	ServiceIcon                               string `json:",omitempty"`
	Symbol                                    string `json:",omitempty"`
	Destination                               string `json:",omitempty"`
	Draft                                     bool
}
type nativeSeed struct {
	Favicon        string `json:",omitempty"`
	BusinessName   string `json:",omitempty"`
	Version        int
	Pages          []wpSeedPage
	Media          map[string]string
	Header, Footer string
	SharedBlocks   []string `json:",omitempty"`
}

func designGroup(b Section, body string, premium bool) string {
	if !premium && len(b.Style) == 0 && b.Purpose == "" && b.Type != "services" {
		return body
	}
	return wpGroup(sectionDesignClass(b, premium), body)
}

func sectionDesignClass(b Section, premium bool) string {
	classes := []string{}
	if premium {
		classes = append(classes, "ab-site-section")
	}
	if _, known := registry.Presets[b.Purpose]; known {
		classes = append(classes, "ab-purpose-"+b.Purpose)
	}
	for key, value := range b.Style {
		classes = append(classes, "design-"+key+"-"+value)
	}
	slices.Sort(classes)
	return "ab-design ab-owner-" + b.Type + " " + strings.Join(classes, " ")
}
func wpGalleryVideo(m Media, media map[string]string) string {
	caption := ""
	if m.Caption != "" {
		caption = `<figcaption class="wp-element-caption">` + html.EscapeString(m.Caption) + "</figcaption>"
	}
	return wpBlock("video", nil, `<figure class="wp-block-video"><video controls src="__AB_SITE__`+html.EscapeString(media[m.Asset])+`"></video>`+caption+"</figure>")
}
func heroClip(b Section) string {
	if key := b.Content["clip"]; key != "" {
		return key
	}
	return "brake-disc"
}

var hoursBreak = regexp.MustCompile(`(?i)<br\s*/?\s*>`)

func nativeSection(b Section, s Website, media map[string]string) string {
	studio := s.studioEdition()
	if pattern := s.pattern(b); pattern != nil {
		body := pattern.markup(media, true)
		attrs := map[string]any{"anchor": b.ID, "className": "ab-pattern"}
		return designGroup(b, wpBlock("group", attrs, `<div id="`+html.EscapeString(b.ID)+`" class="wp-block-group ab-pattern">`+body+"</div>"), true)
	}
	var shop map[string]any
	json.Unmarshal(s.Data["shop"], &shop)
	str := func(k string) string { v, _ := shop[k].(string); return v }
	heading := func(k string) string {
		if b.Content[k] == "" {
			return ""
		}
		return wpHeading(2, html.EscapeString(b.Content[k]))
	}
	para := func(k string) string {
		if b.Content[k] == "" {
			return ""
		}
		return wpP(b.Content[k])
	}
	eyebrow := b.Content["eyebrow"]
	if eyebrow == "" {
		switch b.Type {
		case "gallery":
			eyebrow = "Galleria"
		case "faq":
			eyebrow = "FAQ"
		}
	}
	kicker := ""
	if eyebrow != "" {
		kicker = wpBlock("paragraph", map[string]any{"className": "ab-kicker"}, `<p class="ab-kicker">`+html.EscapeString(eyebrow)+`</p>`)
	}
	intro := kicker + heading("title")
	if b.Purpose == "family-plan" {
		copy := intro + para("body") + para("eligibility") + para("salePrice")
		if b.Content["action"] != "" && b.Content["target"] != "" {
			copy += wpGroup("ws-offer-actions", wpButton(b.Content["action"], b.Content["target"]))
		}
		content := wpGroup("ws-offer-copy", copy) + wpServiceList("", b.Content["highlights"], "·")
		if len(b.Media) > 0 {
			content += wpGroup("ws-offer-photo", wpPhoto(b.Media[0], media))
		}
		return wpGroup("ws-offer offer-light ab-family-plan", content)
	}
	body := intro + para("body")
	copyBand := wpGroup("ab-band-copy", body)
	switch b.Type {
	case "hero":
		slides := ""
		for i, m := range b.Media {
			if i > 0 && b.Content["presentation"] == "image" {
				break
			}
			slides += wpPhoto(m, media)
		}
		body = wpGroup("ab-slides", slides) + wpGroup("ab-hero-copy", kicker+wpHeading(1, strings.ReplaceAll(html.EscapeString(b.Content["title"]), "\n", "<br>")))
		if b.Content["presentation"] == "video" && len(b.Media) > 0 {
			video := wpBlock("video", map[string]any{"className": "ab-hero-video-block"}, `<figure class="wp-block-video ab-hero-video-block"><video controls playsinline poster="__AB_SITE__`+media[b.Media[0].Asset]+`" preload="none" src="__AB_SITE__`+media[heroClip(b)]+`"></video></figure>`)
			caption := wpBlock("paragraph", map[string]any{"className": "ab-slide-caption"}, `<p class="ab-slide-caption">`+html.EscapeString(b.Media[0].Caption)+`</p>`)
			body = video + wpGroup("ab-hero-copy", kicker+wpHeading(1, html.EscapeString(b.Content["title"]))+caption)
		}
	case "services":
		link := `<!-- wp:read-more {"content":"Scopri","className":"ab-card-link"} /-->`
		if s.Theme["ab-composition"] == "panorama" {
			intro += para("body")
			if intro != "" {
				intro = wpGroup("ab-service-intro", intro)
			}
			glyph := b.Content["arrowGlyph"]
			if glyph == "" {
				glyph = "↗"
			}
			mark := wpBlock("paragraph", map[string]any{"className": "ab-custom-arrow"}, `<p class="ab-custom-arrow">`+html.EscapeString(glyph)+"</p>")
			link = wpGroup("ab-service-action", link+mark)
		}
		body = intro + wpServiceQuery(s.Theme["ab-composition"] == "panorama" || b.Style["cardMedia"] == "photo" || studio && b.ID != "home-services" && b.Style["cardMedia"] != "icon", link)
	case "hours":
		body = copyBand
		for _, m := range b.Media {
			body += wpPhoto(m, media)
		}
	case "reviews":
		body = copyBand
	case "partner-logos":
		logos := ""
		named := map[string]Media{}
		for _, m := range b.Media {
			if m.Partner == "" {
				logos += wpPhoto(m, media)
			} else {
				named[m.Partner] = m
			}
		}
		seen := map[string]bool{}
		for name := range strings.SplitSeq(b.Content["brands"], "\n") {
			name = strings.TrimSpace(name)
			if name == "" || seen[name] {
				continue
			}
			seen[name] = true
			if m, ok := named[name]; ok && media[m.Asset] != "" {
				logos += wpPhoto(m, media)
			} else {
				logos += wpP(name)
			}
		}
		body += wpGroup("ab-logos", logos)
	case "gallery":
		imgs := ""
		for _, m := range b.Media {
			if m.Kind == "video" {
				imgs += wpGalleryVideo(m, media)
			} else {
				imgs += wpPhoto(m, media)
			}
		}
		body += wpGroup("ab-photos", imgs)
	case "area":
		address := str("address")
		if address == "" {
			address = "Indirizzo e zona servita da confermare"
		}
		body = copyBand + wpGroup("ab-address", wpP(str("city"))+wpP(address)+wpPhone(str("phone"), str("phoneDisplay")))
	case "process":
		items := ""
		for i, v := range b.Items {
			items += wpGroup("ab-step", wpP(fmt.Sprintf("%02d", i+1))+wpHeading(3, html.EscapeString(v.Title))+wpP(v.Body))
		}
		body += wpGroup("ab-steps", items)
	case "faq":
		details := ""
		for _, v := range b.Items {
			details += wpBlock("details", nil, `<details class="wp-block-details"><summary>`+html.EscapeString(v.Title)+"</summary>"+wpP(v.Body)+"</details>")
		}
		body = wpGroup("ab-faq-heading", intro) + wpGroup("ab-questions", details)
	case "booking":
		body = copyBand + wpButton(b.Content["action"], b.Content["target"])
	case "map":
		if b.Content["provider"] != "" {
			attrs := map[string]string{}
			for _, k := range strings.Fields("lat lng zoom radius provider") {
				attrs[k] = b.Content[k]
			}
			attrs["label"] = str("city")
			body = heading("title") + wpP(strings.TrimSpace(str("address")+" "+str("city"))) + "<!-- wp:alphabeta/location " + string(raw(attrs)) + " /-->"
		}
	case "estimate":
		body = wpHeading(2, "Prepara la tua richiesta") + "<!-- wp:alphabeta/request /-->"
	}
	styleClass := ""
	if studio {
		if eyebrow != "" {
			mode := b.Content["eyebrowStyle"]
			if mode == "" {
				mode = "plain"
			}
			styleClass = " ab-eyebrow-" + mode
		}
		switch {
		case b.Type == "hero" || b.Variant == "introduction":
			styleClass += " ab-feature"
			heading := wpHeading(1, html.EscapeString(b.Content["title"]))
			if b.Content["heroLead"] == "reviews" || b.Content["heroLead"] == "" && b.Content["rating"] != "" {
				kicker = ""
				if v := b.Content["rating"]; v != "" {
					if s.Theme["ab-composition"] != "panorama" {
						v = "★ " + v
					}
					kicker = wpGroup("ab-rating", wpP(v))
				}
			}
			copy := kicker + heading + para("body")
			marketing := b.Layout["mode"] == "marketing"
			if marketing {
				styleClass += " ab-immersive"
			}
			carry := b.Layout["details"] == "carry"
			actions := ""
			count := b.Style["heroButtons"]
			if count != "none" && b.Content["action"] != "" {
				actions += wpButton(b.Content["action"], b.Content["target"])
			}
			if dest, ok := b.heroSecondary(s.Theme["ab-composition"] == "editorial"); ok {
				actions += wpGroup("ab-secondary", wpButton(b.Content["secondary"], dest))
			}
			if s.Theme["ab-composition"] == "panorama" && marketing {
				copy += wpGroup("ab-hero-actions", actions)
			} else {
				copy += actions
			}
			if carry && !marketing {
				for _, k := range []string{"trust", "info", "partners"} {
					copy += para(k)
				}

			}
			body = wpGroup("ab-feature-copy", copy)
			if marketing && !(s.Theme["ab-composition"] == "panorama" && b.Content["companyDetails"] == "hidden") {
				facts := ""
				for _, k := range []string{"trust", "info", "partners"} {
					if v := b.Content[k]; v != "" {
						facts += wpP(v)
					}
				}
				if s.Theme["ab-composition"] == "panorama" {
					facts = ""
					location := b.Content["info"]
					if location == "" {
						location = str("city")
					}
					for _, pair := range [][2]string{{"Azienda", str("name")}, {"Dove", location}, {"Telefono", str("phoneDisplay")}, {"Orari", hoursBreak.ReplaceAllString(str("openingHours"), "\n")}} {
						if pair[1] != "" {
							facts += wpGroup("ab-fact", wpP(pair[0])+wpP(pair[1]))
						}
					}
				}
				if facts != "" {
					body += wpGroup("ab-hero-facts", facts)
				}
			}
			if len(b.Media) > 0 {
				var art string
				if b.Content["presentation"] == "video" {
					art = wpBlock("video", nil, `<figure class="wp-block-video"><video controls playsinline poster="__AB_SITE__`+media[b.Media[0].Asset]+`" preload="none" src="__AB_SITE__`+media[heroClip(b)]+`"></video></figure>`)
				} else {
					for i, m := range b.Media {
						if i > 0 && b.Content["presentation"] != "slideshow" {
							break
						}
						art += wpPhoto(m, media)
					}
				}
				body += wpGroup("ab-feature-art", art)
			} else {
				styleClass += " ab-no-photo"
			}
		case b.Variant == "next":
			styleClass += " ab-next"
			body = heading("title") + wpButton(b.Content["action"], b.Content["target"])
		case b.Type == "text" && b.Purpose == "about-story" && s.premium():
			styleClass += " ab-about-profile"
			body = aboutMarkup(b, wpGroup, func(class, text string) string {
				if class == "" {
					return wpP(text)
				}
				return wpBlock("paragraph", map[string]any{"className": class}, `<p class="`+class+`">`+html.EscapeString(text)+"</p>")
			}, wpHeading, func(m Media) string { return wpPhoto(m, media) }, wpButton)
		case b.Type == "text" && b.Purpose == "benefit" && len(b.Media) > 0 && len(b.Items) > 0:
			styleClass += " ab-workshop-benefits"
			var items strings.Builder
			for _, item := range b.Items {
				items.WriteString(wpBlock("list-item", nil, "<li>"+html.EscapeString(item.Title)+"</li>"))
			}
			list := wpBlock("list", map[string]any{"className": "ab-benefit-reasons"}, `<ul class="wp-block-list ab-benefit-reasons">`+items.String()+"</ul>")
			body = wpGroup("ab-benefit-photo", wpPhoto(b.Media[0], media)) + wpGroup("ab-benefit-copy", body+list)
		case b.Type == "text":
			styleClass += " ab-editorial"
		case b.Type == "area":
			body += wpHours(str("openingHours"), str("sampleHours"))
		}
	}
	if b.Type == "services" && s.Theme["ab-composition"] == "panorama" {
		styleClass += " ab-service-cards"
		directory := slices.ContainsFunc(s.Pages, func(p Page) bool {
			return p.Slug == "services" && b.Variant != "section" && slices.ContainsFunc(p.Sections, func(sec Section) bool { return sec.ID == b.ID })
		})
		if !directory {
			styleClass += " ab-default-service-icon"
		}
	}
	attr := map[string]any{"anchor": b.ID, "className": "ab-" + b.Type + " ab-" + b.Layout["mode"] + styleClass}
	return designGroup(b, wpBlock("group", attr, `<div id="`+html.EscapeString(b.ID)+`" class="wp-block-group `+attr["className"].(string)+`">`+body+"</div>"), s.premium())
}
func aboutMarkup(b Section, group, paragraph func(string, string) string, title func(int, string) string, photo func(Media) string, button func(string, string) string) string {
	c := b.Content
	para := func(key, class string) string {
		if c[key] == "" {
			return ""
		}
		return paragraph(class, c[key])
	}
	heading := func(level int, key string) string {
		if c[key] == "" {
			return ""
		}
		return title(level, html.EscapeString(c[key]))
	}
	var photos, specialties strings.Builder
	for _, m := range b.Media {
		photos.WriteString(photo(m))
	}
	for _, suffix := range []string{"One", "Two"} {
		if child := heading(4, "specialty"+suffix) + para("detail"+suffix, ""); child != "" {
			specialties.WriteString(group("ab-specialty", child))
		}
	}
	story := para("highlight", "ab-about-pill") + heading(3, "title") + para("body", "") + group("ab-specialties", specialties.String())
	if c["action"] != "" && c["target"] != "" {
		story += button(c["action"], c["target"])
	}
	return group("ab-about-intro", para("eyebrow", "ab-kicker")+heading(2, "introTitle")+para("introBody", "")) + group("ab-about-row", group("ab-about-photos", photos.String())+group("ab-about-story", story))
}

// Use page IDs so core/navigation-link follows permalink changes and omits unpublished policies.
func wpFooterLinks(label string, links []footerLink) string {
	var body strings.Builder
	for _, l := range links {
		attrs := map[string]string{"label": l.Label, "kind": "post-type", "type": "page", "id": "__AB_PAGE_ID_" + l.Slug + "__", "url": "__AB_URL_" + l.Slug + "__"}
		body.WriteString("<!-- wp:navigation-link " + string(raw(attrs)) + " /-->")
	}
	if body.Len() == 0 {
		return ""
	}
	return wpBlock("navigation", map[string]any{"overlayMenu": "never", "ariaLabel": label}, body.String())
}

func wpHours(supplied, sample string) string {
	if supplied != "" {
		return wpGroup("ab-sample-hours", wpHeading(3, "Orari indicati")+wpP(supplied))
	}
	if sample == "" {
		return ""
	}
	return wpGroup("ab-sample-hours", wpHeading(3, "Orario di esempio · da confermare")+wpP(sample))
}
func nativeArchive(c Config, index []byte, s Website) (archive, error) {
	return nativePackage(c, index, s, false)
}

// Both portable formats use the same recipe layout, media resolution and interactions.
func nativePackage(c Config, index []byte, s Website, standalone bool) (archive, error) {
	assets, err := recipeArchive(c, index, s, true, standalone)
	if err != nil {
		return nil, err
	}
	studio := s.studioEdition()
	sum := sha256.Sum256([]byte(s.PublicID))
	slug := fmt.Sprintf("alphabeta-%x", sum[:6])
	root := slug + "/"
	out := archive{}
	media := map[string]string{}
	seed := nativeSeed{Version: 1, Media: map[string]string{}}
	for n, data := range assets {
		ext := path.Ext(n)
		if n == "assets/map-location.mjs" {
			out[root+"assets/map-location.js"] = data
			continue
		}
		if strings.HasPrefix(n, "assets/atlas-countries-") {
			out[root+"assets/map-countries.json"] = data
		}
		if ext == ".mp4" {
			for _, key := range []string{"headlight", "brake-disc", "workshop-meter"} {
				if strings.HasPrefix(n, "assets/"+key+"-") {
					media[key] = n
					out[root+n] = data
				}
			}
		}
		if ext == ".jpg" || ext == ".woff2" || strings.HasPrefix(n, "licenses/") || strings.HasPrefix(n, "assets/map-") {
			out[root+n] = data
		}
	}
	for key, value := range s.Uploads {
		if strings.HasPrefix(value, "data:video/") {
			data, ext, ok := galleryVideo(value)
			if !ok || !identifier.MatchString(key) {
				return nil, problem(422, "invalid uploaded video")
			}
			name := "uploads/" + key + ext
			out[root+name] = data
			media[key] = name
			seed.Media[key] = name
		}
	}
	var mediaErr error
	resolve := func(asset string) string {
		if n := media[asset]; n != "" {
			return n
		}
		if data := s.Uploads[asset]; data != "" {
			n := "uploads/" + asset + imageExt(data)
			decoded, err := decodeUpload(data)
			if err != nil {
				mediaErr = problem(422, "invalid uploaded photo")
				return ""
			}
			out[root+n] = decoded
			media[asset] = n
		} else {
			for n := range assets {
				if strings.HasPrefix(n, "assets/"+strings.TrimSuffix(asset, ".jpg")+"-") && path.Ext(n) == ".jpg" {
					media[asset] = n
					break
				}
			}
		}
		if n := media[asset]; n != "" {
			seed.Media[asset] = n
		}
		return media[asset]
	}
	var facts map[string]json.RawMessage
	json.Unmarshal(s.Data["shop"], &facts)
	shop := map[string]string{}
	for k, v := range facts {
		var text string
		if json.Unmarshal(v, &text) == nil {
			shop[k] = text
		}
	}
	titles := map[string]string{"home": "Home", "estimate": "Preventivo", "services": "Servizi"}
	if string(s.Data["productCatalog"]) == "true" {
		titles["services"] = "Catalogo"
	}
	if routed(s) {
		seed.BusinessName = shop["name"]
	}
	translation := map[string]map[string]string{}
	for _, page := range s.Pages {
		for _, b := range page.Sections {
			pairs := map[string]string{}
			for k, v := range b.Content {
				if src, ok := strings.CutSuffix(k, "En"); ok && b.Content[src] != "" && v != "" {
					pairs[b.Content[src]] = v
				}
			}
			if len(pairs) > 0 {
				translation[b.ID] = pairs
			}
		}
	}
	if len(translation) > 0 {
		out[root+"translations.json"] = raw(translation)
	}
	descriptions := map[string]publicPage{}
	if routed(s) {
		for _, p := range publicPages(s) {
			descriptions[p.Slug] = p
		}
	}
	for _, pg := range s.Pages {
		if pg.Slug == "service-detail" {
			continue
		}
		title := pg.Title
		if title == "" {
			title = titles[pg.Slug]
		}
		if title == "" {
			title = pg.Slug
		}
		b := ""
		for _, sec := range pg.Sections {
			for _, m := range sec.Media {
				resolve(m.Asset)
			}
			for _, card := range sec.Cards {
				if card["image"] != "" {
					resolve(card["image"])
				}
			}
			b += nativeSection(sec, s, media)
		}
		seed.Pages = append(seed.Pages, wpSeedPage{Slug: pg.Slug, Title: title, Body: b, Excerpt: descriptions[pg.Slug].Description, Draft: descriptions[pg.Slug].Draft})
	}
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	for _, p := range s.Pages {
		if p.Slug != "service-detail" {
			continue
		}
		for index, card := range cards {
			var body strings.Builder
			for _, b := range p.Sections {
				if b.Type == "service-detail" && b.Variant == "related" {
					var related strings.Builder
					for offset := 1; offset <= min(4, len(cards)-1); offset++ {
						c := cards[(index+offset)%len(cards)]
						link := wpBlock("paragraph", nil, `<p><a href="__AB_URL_service-`+html.EscapeString(c["id"])+`__">`+html.EscapeString(c["name"])+`</a></p>`)
						related.WriteString(wpGroup("ab-related-item", link+wpP(c["short"])))
					}
					if related.Len() > 0 {
						body.WriteString(wpGroup("ab-service-related", wpHeading(2, html.EscapeString(b.Content["title"]))+wpGroup("ab-related-grid", related.String())))
					}
					continue
				}
				if b.Type == "service-detail" {
					resolve(card["img"])
					if asset := registry.ServiceIncludesPhotos[card["id"]]; asset != "" && card["includes"] != "" {
						resolve(asset)
					}
					content := wpServiceHero(b, card, shop, titles["services"], slices.ContainsFunc(s.Pages, func(p Page) bool { return p.Slug == "estimate" }), media)
					body.WriteString(designGroup(b, wpBlock("group", map[string]any{"anchor": b.ID}, `<div id="`+html.EscapeString(b.ID)+`" class="wp-block-group">`+content+"</div>"), s.premium()))
				} else {
					for _, m := range b.Media {
						resolve(m.Asset)
					}
					body.WriteString(nativeSection(b, s, media))
				}
			}
			if card["short"] != "" || body.Len() > 0 {
				seed.Pages = append(seed.Pages, wpSeedPage{Slug: "service-" + card["id"], Parent: "services", ServiceIcon: card["serviceIcon"], Symbol: card["symbol"], Destination: card["destination"], Image: card["img"], Title: card["name"], Excerpt: card["short"], Body: body.String()})
			}
		}
	}
	if mediaErr != nil {
		return nil, mediaErr
	}
	dir := s.footerDirectory()
	makeDirectory := dir != nil && !slices.ContainsFunc(seed.Pages, func(p wpSeedPage) bool { return p.Slug == "sitemap" })
	if makeDirectory {
		seed.Pages = append(seed.Pages, wpSeedPage{Slug: "sitemap", Title: "Mappa del sito", Body: "<!-- wp:page-list /-->"})
	}
	before, after := "", ""
	logo := s.brandLogo()
	if logo != "" {
		resolve(logo)
	}
	if icon := s.Brand["favicon"]; icon != "" {
		resolve(icon)
		seed.Favicon = icon
	}
	if mediaErr != nil {
		return nil, mediaErr
	}
	for _, b := range s.SharedSections {
		name := b.Content["title"]
		if name == "" {
			name = shop["name"]
		}
		logoBlock := ""
		if logo != "" {
			logoBlock = wpGroup("ab-site-logo", wpPhoto(Media{Asset: logo}, media))
		}
		var part string
		switch b.Type {
		case "header":
			links := ""
			navigation := seed.Pages
			custom := len(s.Navigation) > 0
			if custom {
				navigation = nil
				for _, slug := range s.Navigation {
					for _, p := range seed.Pages {
						if p.Slug == slug && !p.Draft {
							navigation = append(navigation, p)
							break
						}
					}
				}
			}
			panorama := s.Theme["ab-composition"] == "panorama"
			for _, p := range navigation {
				if panorama && p.Slug == "estimate" {
					continue
				}
				if !custom && (p.Parent != "" || p.Slug == "home" || p.Draft || routed(s) && !slices.Contains([]string{"services", "about", "faq", "gallery", "estimate"}, p.Slug)) {
					continue
				}
				attrs := map[string]any{"label": p.Title, "url": "__AB_URL_" + p.Slug + "__", "kind": "custom"}
				if !custom && p.Slug == "estimate" {
					attrs["className"] = "ab-mobile-quote"
				}
				links += "<!-- wp:navigation-link " + string(raw(attrs)) + " /-->"
			}
			brand := wpBlock("paragraph", nil, `<p><a href="__AB_URL_home__">`+html.EscapeString(name)+`</a></p>`)
			brandLabel := brand + wpP(shop["city"])
			if panorama {
				city := ""
				if value := strings.TrimSpace(shop["city"]); value != "" {
					city = wpBlock("paragraph", map[string]any{"className": "ab-brand-city"}, `<p class="ab-brand-city">`+html.EscapeString(value)+"</p>")
				}
				brandLabel = wpGroup("ab-brand-label", city+brand)
			}
			menu := wpGroup("ab-brand", logoBlock+brandLabel) + wpBlock("navigation", map[string]any{"ariaLabel": "Navigazione principale"}, links)
			if panorama {
				part = wpGroup("ab-menu-bar", wpGroup("ab-header", menu)+wpGroup("ab-menu-tools", wpGroup("ab-quote-cta", wpButton("Preventivo", "estimate"))))
			} else {
				actions := wpPhone(shop["phone"], shop["phoneDisplay"])
				if string(facts["hours"]) == "[]" {
					if studio && shop["openingHours"] != "" {
						actions += wpP("Orari indicati in fondo alla pagina")
					} else {
						actions += wpP("Orari da confermare")
					}
				}
				actions += wpButton("Preventivo", "estimate")
				part = wpGroup("ab-header", menu+wpGroup("ab-header-actions", actions))
			}
		case "footer":
			if dir != nil {
				brand := wpGroup("kit-footer-brand", logoBlock+wpP(name))
				for _, v := range []string{shop["tagline"], shop["specialties"]} {
					if v != "" {
						brand += wpP(v)
					}
				}
				record := ""
				if v := shop["legalName"]; v != "" && v != name {
					record += wpP(v)
				}
				if v := shop["piva"]; v != "" {
					record += wpP("P.IVA " + v)
				}
				place := strings.Join(strings.Fields(shop["cap"]+" "+shop["city"]+" "+shop["province"]), " ")
				if line := strings.Trim(strings.Join([]string{shop["address"], place}, " · "), " ·"); line != "" {
					record += wpP(line)
				}
				record += wpPhone(shop["phone"], shop["phoneDisplay"])
				columns := wpGroup("kit-footer-company", brand+wpGroup("kit-footer-record", record))
				if len(dir.Services) > 0 {
					columns += wpGroup("kit-footer-interventions", wpHeading(3, "Interventi")+wpFooterLinks("Interventi", dir.Services))
				}
				guides := append(slices.Clone(dir.Guides), footerLink{"sitemap", "Mappa del sito"})
				columns += wpGroup("kit-footer-resources", wpHeading(3, "Risorse")+wpFooterLinks("Risorse", guides))
				hours := wpHeading(3, "Orari di apertura")
				if dir.Sample {
					hours += wpP("Orario di esempio · da confermare")
				}
				for _, line := range dir.Hours {
					hours += wpP(line)
				}
				if len(dir.Hours) == 0 {
					hours += wpP("Orari da confermare")
				}
				if shop["phone"] != "" {
					hours += wpGroup("ab-footer-invite", wpPhone(shop["phone"], "Chiama l’officina ↗"))
				}
				columns += wpGroup("kit-footer-hours", hours)
				legal := wpFooterLinks("Informazioni legali", dir.Policies)
				if s.premium() {
					legal += wpBlock("paragraph", nil, `<p><a href="__AB_SITE__licenses/workshop-photography.txt">Crediti fotografici</a></p>`)
				}
				base := wpP(dir.Copyright) + wpGroup("kit-footer-legal", legal) + wpP(dir.Theme)
				part = wpGroup("kit-footer", wpGroup("kit-footer-main", columns)+wpGroup("kit-footer-base", base))
				break
			}
			vat := shop["piva"]
			if vat == "" {
				vat = "da confermare"
			}
			brand := wpGroup("ab-footer-brand", logoBlock+wpP(name)) + wpP(shop["tagline"]) + wpP("P.IVA "+vat)
			if shop["specialties"] != "" {
				brand += wpP(shop["specialties"])
			}
			contact := wpHeading(3, "Contatti") + wpP(shop["address"]) + wpP(strings.TrimSpace(shop["cap"]+" "+shop["city"]+" "+shop["province"])) + wpPhone(shop["phone"], shop["phoneDisplay"])
			hoursBody := wpHeading(3, "Orari")
			var hours []struct {
				Day, Open, Close string
				Closed           bool
			}
			json.Unmarshal(facts["hours"], &hours)
			if studio {
				hoursBody += wpHours(shop["openingHours"], shop["sampleHours"])
			} else if len(hours) == 0 {
				hoursBody += wpP("Orari da confermare")
			}
			for _, h := range hours {
				label := h.Open + "–" + h.Close
				if h.Closed {
					label = "Chiuso"
				}
				hoursBody += wpP(h.Day + " · " + label)
			}
			columns := wpGroup("ab-footer-identity", brand) + wpGroup("ab-footer-contact", contact) + wpGroup("ab-footer-hours", hoursBody)
			if routed(s) {
				var links strings.Builder
				for _, pg := range seed.Pages {
					if pg.Draft || pg.Parent != "" || studio && !slices.Contains([]string{"reviews", "accessibility", "estimate", "privacy", "cookies", "terms"}, pg.Slug) {
						continue
					}
					links.WriteString("<!-- wp:navigation-link " + string(raw(map[string]string{"label": pg.Title, "url": "__AB_URL_" + pg.Slug + "__", "kind": "custom"})) + " /-->")
				}
				columns += wpGroup("ab-footer-pages", wpHeading(3, "Pagine del sito")+wpBlock("navigation", map[string]any{"overlayMenu": "never", "ariaLabel": "Pagine del sito"}, links.String()))
			}
			// The core Date block is post-specific. The copyright text belongs to the owner.
			invite := ""
			if b.Style["footerLayout"] != "" {
				invite = wpGroup("ab-footer-invite", wpGroup("ab-footer-caption", wpP(shop["name"])+wpHeading(2, "Parliamo della tua auto."))+wpButton("Prepara la richiesta ↗", "estimate"))
			}
			part = wpGroup("ab-footer", invite+wpGroup("ab-footer-columns", columns)+wpGroup("ab-footer-base", wpP("© "+shop["name"])+wpP("Tutti i diritti riservati")))
		default:
			continue
		}
		if b.Placement == "top" || b.Placement == "" && b.Type == "header" {
			seed.Header += designGroup(b, part, s.premium())
		} else {
			seed.Footer += designGroup(b, part, s.premium())
		}
	}
	if standalone {
		return standalonePages(s, seed, out, root, assets)
	}
	if seed.Header != "" {
		before = "<!-- wp:template-part {\"slug\":\"header\",\"tagName\":\"header\"} /-->\n"
		out[root+"parts/header.html"] = []byte(wpGroup("ab-header", wpP(shop["name"])+"<!-- wp:navigation /-->"))
	}
	if seed.Footer != "" {
		after = "<!-- wp:template-part {\"slug\":\"footer\",\"tagName\":\"footer\"} /-->"
		out[root+"parts/footer.html"] = []byte(seed.Footer)
	}
	for _, b := range s.SharedSections {
		if b.Type == "consent" {
			after += designGroup(b, "<!-- wp:alphabeta/consent /-->", s.premium())
			seed.SharedBlocks = append(seed.SharedBlocks, "alphabeta/consent")
		}
	}
	out[root+"templates/front-page.html"] = []byte(before + "<!-- wp:post-content {\"tagName\":\"main\"} /-->\n" + after)
	out[root+"templates/page.html"] = []byte(before + "<!-- wp:post-title {\"level\":1} /-->\n<!-- wp:post-content /-->\n" + after)
	if routed(s) {
		out[root+"templates/404.html"] = []byte(before + wpGroup("ab-text", wpHeading(1, "Pagina non trovata")+wpP("Questo indirizzo non corrisponde a una pagina disponibile.")+"<!-- wp:home-link /-->") + after)
	}
	for _, card := range cards {
		out[root+"templates/page-service-"+card["id"]+".html"] = out[root+"templates/front-page.html"]
	}
	if studio {
		out[root+"templates/page-home.html"] = out[root+"templates/front-page.html"]
		for _, pg := range s.Pages {
			if slices.ContainsFunc(pg.Sections, func(sec Section) bool { return sec.Variant == "introduction" }) {
				out[root+"templates/page-"+pg.Slug+".html"] = out[root+"templates/front-page.html"]
			}
		}
	}
	if makeDirectory {
		main := wpBlock("group", map[string]any{"tagName": "main", "className": "kit-directory"}, `<main class="wp-block-group kit-directory"><!-- wp:post-title {"level":1} /--><!-- wp:post-content /--></main>`)
		out[root+"templates/page-sitemap.html"] = []byte(before + main + after)
	}
	out[root+"templates/index.html"] = out[root+"templates/page.html"]
	out[root+"seed.json"] = raw(seed)
	out[root+"request.json"] = raw(map[string]any{"endpoint": s.RequestEndpoint, "worksheet": studio})
	for _, name := range []string{"interactions.js", "native.php", "import-content.php", "editor-preview.php", "style.css"} {
		data, err := themeFiles.ReadFile("wp/" + name)
		if err != nil {
			return nil, err
		}
		key := name
		if key == "native.php" {
			key = "functions.php"
		}
		out[root+key] = data
	}
	out[root+"interactions.js"] = append([]byte(strings.Replace(recipes.RequestForm, "export function", "function", 1)+"\n"), out[root+"interactions.js"]...)
	if studio {
		out[root+"interactions.js"] = append(out[root+"interactions.js"], []byte("\n"+strings.Replace(recipes.AutomotiveControls, "export function", "function", 1)+"\nmountWorkshopControls(document.body);\n")...)
		out[root+"functions.php"] = append(out[root+"functions.php"], []byte("\nadd_filter('body_class',function($classes){$classes[]='ab-studio';return $classes;});\n")...)
	}
	// Legacy style.css also contains rules for the older pattern exporter.
	// Only its WordPress metadata belongs in the native block theme.
	header, _, _ := strings.Cut(string(out[root+"style.css"]), "*/")
	style := strings.Replace(header, "Version: 1.0", "Version: 2.0", 1) + "*/\n" + recipes.AutomotiveLayout
	if studio {
		style = strings.ReplaceAll(style, ".ab-studio", ":is(.ab-studio,.editor-styles-wrapper:where(:has(.ab-feature)))")
	}
	scale, _ := shell.ReadFile("ui/accent-scale.css")
	style += "\n" + string(scale) + "\n" + sectionGlyphCSS
	palette := []map[string]string{}
	var vars strings.Builder
	for _, key := range strings.Fields("bg ink accent border muted surface alert") {
		val := s.Theme["color-"+key]
		if !color.MatchString(val) {
			continue
		}
		palette = append(palette, map[string]string{"slug": key, "name": key, "color": val})
		fmt.Fprintf(&vars, "--color-%s:var(--wp--preset--color--%s,%s);", key, key, val)
	}
	for _, key := range slices.Sorted(maps.Keys(s.Theme)) {
		if foregroundToken.MatchString(key) && color.MatchString(s.Theme[key]) {
			fmt.Fprintf(&vars, "--%s:%s;", key, s.Theme[key])
		}
	}
	if s.premium() {
		out[root+"functions.php"] = append(out[root+"functions.php"], []byte("\nadd_filter('body_class',function($classes){$classes[]='ab-premium';return $classes;});\n")...)
		classes := []string{}
		if s.Theme["ab-composition"] == "panorama" {
			classes = append(classes, "ab-panorama")
			for level := 0; level <= 900; level += 100 {
				slug := fmt.Sprintf("accent-%d", level)
				palette = append(palette, map[string]string{"slug": slug, "name": fmt.Sprintf("Accent %d", level), "color": "var(--ab-" + slug + ")"})
			}
			style = strings.ReplaceAll(style, ".ab-panorama", ":is(.ab-panorama,.editor-styles-wrapper)")
		}
		if s.websiteTheme() == "dark" {
			classes = append(classes, "ab-site-dark")
		}
		if value := s.Theme["ab-mobile-space"]; value == "24px" || value == "48px" {
			classes = append(classes, "ab-mobile-default")
		}
		for _, class := range classes {
			out[root+"functions.php"] = append(out[root+"functions.php"], []byte("\nadd_filter('body_class',function($c){$c[]='"+class+"';return $c;});\n")...)
		}
		if s.Theme["ab-composition"] == "editorial" {
			out[root+"functions.php"] = append(out[root+"functions.php"], []byte("\nadd_filter('body_class',function($classes){$classes[]='ab-reading';return $classes;});\n")...)
			style = strings.ReplaceAll(style, ".ab-reading", ":is(.ab-reading,.editor-styles-wrapper)")
		}
		for _, key := range slices.Sorted(maps.Keys(registry.PremiumTokens)) {
			spec := registry.PremiumTokens[key]
			if value := s.Theme[key]; slices.Contains(spec.Values, value) {
				fmt.Fprintf(&vars, "--%s:%s;", key, value)
			}
		}
	}
	fontFiles := []string{}
	for n := range assets {
		if strings.HasSuffix(n, ".woff2") {
			fontFiles = append(fontFiles, n)
		}
	}
	slices.Sort(fontFiles)
	var contentFonts strings.Builder
	for _, n := range fontFiles {
		family, weight := "Roboto", 400
		if strings.Contains(n, "material-language") {
			family = "'Material Symbols Outlined'"
		} else if strings.Contains(n, "outfit") {
			family, weight = "Outfit", 900
		}
		face := fmt.Sprintf("\n@font-face{font-family:%s;font-weight:%d;font-display:swap;src:url('%s') format('woff2')}", family, weight, n)
		style += face
		contentFonts.WriteString(face)
	}
	extra, _ := themeFiles.ReadFile("wp/native.css")
	icons, _ := themeFiles.ReadFile("wp/recipe-icons.css")
	contentScope := ".ab-content-" + slug
	contentCSS := strings.ReplaceAll(string(assets["assets/wp-content-layout.css"]), ".ab-content-PACKAGE", contentScope)
	if contentCSS != "" {
		contentCSS += strings.ReplaceAll(sectionGlyphCSS, ".design-", contentScope+" .design-")
	}
	if s.premium() {
		out[root+"service-icons.json"] = raw(registry.AutomotiveIcons)
		var rules strings.Builder
		for _, key := range slices.Sorted(maps.Keys(registry.AutomotiveIcons)) {
			svg := `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="white"><path d="` + registry.AutomotiveIcons[key].Path + `"/></svg>`
			fmt.Fprintf(&rules, "\n.ab-service-query li.ab-glyph-%s{--ab-icon:url(\"data:image/svg+xml;base64,%s\")}", key, base64.StdEncoding.EncodeToString([]byte(svg)))
		}
		icons = append(icons, rules.String()...)
		if contentCSS != "" {
			contentCSS += strings.ReplaceAll(rules.String(), ".ab-service-query", contentScope+" .ab-service-query")
		}
	}
	out[root+"licenses/Phosphor-LICENSE.txt"], _ = themeFiles.ReadFile("wp/Phosphor-LICENSE.txt")
	out[root+"layouts.js"], _ = themeFiles.ReadFile("wp/layouts.js")
	modes := map[string][]string{}
	for key, spec := range automotiveSections {
		if len(spec.Layouts) > 1 {
			for _, mode := range spec.Layouts {
				if s.permitsLayout(key, mode, "wordpress") {
					modes[key] = append(modes[key], mode)
				}
			}
		}
	}
	out[root+"layouts.json"] = raw(modes)
	if studio {
		controls := maps.Clone(registry.Controls)
		maps.DeleteFunc(controls, func(_ string, c designControl) bool { return c.Kit != "" && c.Kit != s.Theme["ab-composition"] })
		if s.Theme["ab-composition"] != "panorama" {
			for _, key := range []string{"menuFill", "menuCase", "menuWeight", "menuTracking", "brandPlacement", "pillWidth", "reviewFill", "reviewEdge"} {
				delete(controls, key)
			}
		}
		if !s.premium() {
			delete(controls, "footerAction")
			delete(controls, "gridRows")
			delete(controls, "sectionDivider")
			delete(controls, "aboutMode")
		}
		out[root+"design-controls.json"] = raw(controls)
	}
	if contentCSS != "" {
		var tokens strings.Builder
		for _, key := range slices.Sorted(maps.Keys(s.Theme)) {
			if !importTokenKey.MatchString(key) || strings.ContainsAny(s.Theme[key], "{};<>") {
				return nil, fmt.Errorf("invalid content design token %q", key)
			}
			fmt.Fprintf(&tokens, "--%s:%s;", key, s.Theme[key])
		}
		contentCSS = contentFonts.String() + "\n" + contentCSS + "\n" + contentScope + "{" + tokens.String() + "color:var(--color-ink);background:var(--color-bg);font:normal var(--ab-body-size,16px)/1.5 var(--font-body);max-width:none}"
		namespace := strings.NewReplacer("Outfit", slug+"-Outfit", "Roboto", slug+"-Roboto", "Material Symbols Outlined", slug+"-symbols", "ab-brands", slug+"-brands")
		contentCSS = namespace.Replace(contentCSS)
		// Host themes can change the root rem (OceanWP defaults to 62.5%).
		contentCSS = importRem.ReplaceAllStringFunc(contentCSS, func(length string) string {
			value, _ := strconv.ParseFloat(strings.TrimSuffix(length, "rem"), 64)
			return strconv.FormatFloat(value*16, 'f', -1, 64) + "px"
		})
		out[root+"content.css"] = []byte(contentCSS)
	}
	out[root+"style.css"] = []byte(style + "\n:root{" + vars.String() + "--font-display:var(--wp--preset--font-family--heading);--font-body:var(--wp--preset--font-family--body)}\n" + string(icons) + string(extra))

	typefaces := []map[string]string{{"slug": "heading", "name": "Heading", "fontFamily": s.Theme["font-display"]}, {"slug": "body", "name": "Body", "fontFamily": s.Theme["font-body"]}}
	contentSize := "var(--ab-container)"
	if s.premium() {
		contentSize = "100%"
		if s.Theme["ab-site-width"] == "var(--ab-content)" {
			contentSize = s.Theme["ab-content"]
			if contentSize == "" {
				contentSize = "80rem"
			}
		}
	}
	out[root+"theme.json"] = raw(map[string]any{
		"version": 3,
		"settings": map[string]any{"appearanceTools": true, "useRootPaddingAwareAlignments": true,
			"custom":  map[string]any{"alphaBeta": s.Theme},
			"spacing": map[string]any{"units": []string{"px", "rem", "%", "vw"}, "spacingSizes": []map[string]string{{"slug": "small", "name": "Small", "size": "8px"}, {"slug": "medium", "name": "Medium", "size": "16px"}, {"slug": "large", "name": "Large", "size": "32px"}, {"slug": "extra-large", "name": "Extra large", "size": "64px"}}},
			"color":   map[string]any{"palette": palette}, "layout": map[string]string{"contentSize": contentSize, "wideSize": "100%"},
			"typography": map[string]any{"fontFamilies": typefaces}},
		"styles": map[string]any{"color": map[string]string{"background": "var:preset|color|bg", "text": "var:preset|color|ink"}, "typography": map[string]string{"fontFamily": "var:preset|font-family|body", "fontSize": "var(--ab-body-size)", "lineHeight": "1.5"}, "spacing": map[string]string{"blockGap": "0"},
			"elements": map[string]any{"heading": map[string]any{"typography": map[string]string{"fontFamily": "var:preset|font-family|heading", "fontWeight": "400", "lineHeight": "1"}}, "button": map[string]any{"border": map[string]string{"radius": "0"}}}},
		"templateParts": []map[string]string{{"name": "header", "area": "header"}, {"name": "footer", "area": "footer"}},
	})
	digest := sha256.New()
	for _, key := range []string{"style.css", "content.css", "functions.php", "import-content.php", "editor-preview.php", "interactions.js", "seed.json", "request.json", "translations.json", "theme.json", "layouts.js", "layouts.json", "service-icons.json", "design-controls.json", "templates/front-page.html", "assets/map-location.js", "assets/map-countries.json", "assets/map-leaflet.js", "assets/map-leaflet.css"} {
		digest.Write(out[root+key])
	}
	out[root+"style.css"] = []byte(strings.Replace(string(out[root+"style.css"]), "Version: 2.0", "Version: 2.0."+fmt.Sprintf("%x", digest.Sum(nil)[:5]), 1))
	out[root+"README.txt"] = []byte("Activate the theme and open Tools > AlphaBeta pages. Import once to create ordinary editable Pages, local media and shared theme parts. A service Page owns its title, excerpt and detail text. Edit it under Pages. Updates leave installed content intact.\n\nTo import page content into your active theme, install this ZIP as an inactive theme. From the WordPress directory run:\nwp --user=<administrator> eval-file wp-content/themes/" + slug + "/import-content.php " + slug + " [WPForms-form-ID] [kit-style|host-style|preview] [yes|no]\nImported pages use your site's header and footer. Only the page content comes from the Builder. Review the page and asset counts before confirming. The default kit-style installs scoped CSS for the imported content. Use preview for a read-only summary or host-style to inherit your theme styles. Astra, GeneratePress, Kadence, Neve and OceanWP support the optional editor stylesheet. The import asks Yes/No, default Yes. With the site-owned hook loaded, the editor and public page share content.css. No skips the editor hook. If you maintain a child theme, load the installed package’s editor-preview.php from its functions.php with an is_readable check. Then open Tools > Import AlphaBeta pages, preview your package, choose Yes or No, and confirm. A missing hook or stylesheet leaves Gutenberg available. Twenty Twenty-Four uses Global Styles. For other classic themes: Your theme is not in the supported list. Live page will render correctly, but Gutenberg editor preview may look plain. Use 0 for the form ID if no request block is present.\nFor request sections, activate WPForms Lite and choose a configured form. The imported page uses its fields, notifications and confirmation. For cookie preferences, activate Complianz and finish its banner setup for your site. The site-wide consent manager handles preferences.\nThis imports editable drafts and local media. The active theme keeps its templates and homepage. The importer checks for every required block and reports missing integrations before creating pages. Keep the installed package for referenced assets.\n")
	return out, nil
}
