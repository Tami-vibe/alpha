package platform

import (
	"encoding/json"
	"fmt"
	"html"
	"maps"
	"slices"
	"strconv"
	"strings"
	"time"
)

// A render-time pattern is derived from the authored fields; it is never saved in a revision.
type patternNode struct {
	Kind     string        `json:"kind"`
	Class    string        `json:"class,omitempty"`
	Text     string        `json:"text,omitempty"`
	Ref      string        `json:"ref,omitempty"`
	Children []patternNode `json:"children,omitempty"`
}

func group(class string, children ...patternNode) patternNode {
	return patternNode{Kind: "group", Class: class, Children: children}
}
func leaf(kind, class, text string) patternNode {
	return patternNode{Kind: kind, Class: class, Text: text}
}
func picture(asset, caption string) patternNode {
	return patternNode{Kind: "image", Ref: asset, Text: caption}
}
func action(label, target string) patternNode {
	return patternNode{Kind: "button", Text: label, Ref: target}
}
func panoramaKind(b Section) string {
	if b.Variant == "introduction" || b.Variant == "next" {
		return ""
	}
	switch {
	case b.Type == "text" && (b.Purpose == "proof" || b.ID == "home-trust"):
		return "proof"
	case b.Type == "faq" && b.Purpose == "concerns":
		return "concerns"
	case b.Type == "booking" && inSet(b.Purpose, "promotion final-cta"):
		return b.Purpose
	case inSet(b.Type, "process faq reviews area"):
		return b.Type
	}
	return ""
}
func (s Website) preparePanoramaCards(b *Section) {
	if !s.premium() || s.Theme["ab-composition"] != "panorama" {
		return
	}
	kind := panoramaKind(*b)
	if seed := registry.CardExamples[kind]; b.Cards == nil && len(seed) > 0 {
		for _, card := range seed {
			b.Cards = append(b.Cards, maps.Clone(card))
		}
	}
	if kind == "faq" && b.Content != nil {
		if _, ok := b.Content["body"]; !ok {
			b.Content["body"] = "Le risposte alle domande che ci accompagnano dall’accettazione alla riconsegna."
		}
	}
	if kind == "area" && len(b.Media) == 0 {
		b.Media = []Media{{Asset: "panorama-lift.jpg", Caption: "Controllo del veicolo sul ponte in officina"}}
	}
	if kind == "final-cta" {
		if len(b.Media) == 0 {
			b.Media = []Media{{Asset: "panorama-consultation.jpg", Caption: "Accettazione del veicolo in officina"}}
		}
		if _, ok := b.Content["secondary"]; !ok {
			b.Content["secondary"] = "Esplora i servizi"
			b.Content["secondaryTarget"] = "services"
		}
	}
}
func (s Website) validPatternField(kind, key, value string) bool {
	seed := registry.CardExamples[kind]
	if len(seed) == 0 {
		return false
	}
	if _, ok := seed[0][key]; !ok {
		return false
	}
	switch key {
	case "buttons":
		return kind == "promotion" && inSet(value, "1 2")
	case "rating":
		return inSet(value, "1 2 3 4 5")
	case "image":
		if kind == "promotion" && strings.HasPrefix(s.Uploads[value], "data:video/") {
			_, _, ok := galleryVideo(s.Uploads[value])
			return ok
		}
		return value == "" && kind == "reviews" || s.hasAsset(value)
	case "target", "secondaryTarget":
		return slices.ContainsFunc(s.Pages, func(p Page) bool { return p.Slug == value && value != "service-detail" })
	case "expiry":
		_, err := time.Parse("2006-01-02", value)
		return value == "" || err == nil
	case "title", "action":
		return strings.TrimSpace(value) != "" && len(value) <= 160
	default:
		return len(value) <= 600
	}
}
func (s Website) editPatternCard(b *Section, e Edit) error {
	kind := panoramaKind(*b)
	if (s.premium() && s.Theme["ab-composition"] == "panorama" || s.globalDesign() && inSet(b.Layout["mode"], "review-cards review-quotes")) && e.Index >= 0 && e.Index < len(b.Cards) && s.validPatternField(kind, e.Key, e.Value) {
		b.Cards[e.Index][e.Key] = e.Value
		return nil
	}
	return problem(422, "Invalid section card field")
}
func (s Website) pattern(b Section) *patternNode {
	if !s.premium() || s.Theme["ab-composition"] != "panorama" {
		return nil
	}
	kind := panoramaKind(b)
	if kind == "" {
		return nil
	}
	c := b.Content
	intro := group("kit-intro", leaf("p", "ab-kicker", c["eyebrow"]), leaf("h2", "", c["title"]), leaf("p", "kit-lead", c["body"]))
	items := group("kit-items")
	root := group("kit-section kit-"+kind+" kit-layout-"+b.Layout["mode"], intro)
	switch kind {
	case "process", "concerns", "faq":
		for i, item := range b.Items {
			if kind == "faq" {
				items.Children = append(items.Children, patternNode{Kind: "details", Text: item.Title, Children: []patternNode{leaf("p", "", item.Body)}})
				continue
			}
			items.Children = append(items.Children, group("kit-item", leaf("p", "kit-number", fmt.Sprintf("%02d", i+1)), leaf("h3", "", item.Title), leaf("p", "", item.Body)))
		}
	case "proof", "reviews", "promotion":
		for _, card := range b.Cards {
			title := leaf("h3", "", card["title"])
			body := leaf("p", "", card["body"])
			var item patternNode
			switch kind {
			case "proof":
				item = group("kit-item", title, body)
			case "reviews":
				avatar := leaf("p", "kit-initials", card["initials"])
				if card["image"] != "" {
					avatar = picture(card["image"], card["title"])
				}
				rating, _ := strconv.Atoi(card["rating"])
				rating = min(5, max(1, rating))
				score := leaf("p", "kit-stars", strings.Repeat("★", rating)+strings.Repeat("☆", 5-rating))
				if b.Style["detailIcon"] != "" {
					score = leaf("p", "kit-score", fmt.Sprintf("%d / 5", rating))
				}
				item = group("kit-item", group("kit-reviewer", avatar, group("kit-byline", title, leaf("p", "kit-source", card["source"]))), score, body)
			case "promotion":
				expires := ""
				if d, err := time.Parse("2006-01-02", card["expiry"]); err == nil {
					expires = "Fino al " + d.Format("02.01.2006")
				}
				expires = strings.Trim(strings.Join([]string{card["label"], expires}, " · "), " ·")
				secondary := card["secondary"]
				if card["buttons"] == "1" {
					secondary = ""
				}
				art := picture(card["image"], card["title"])
				if strings.HasPrefix(s.Uploads[art.Ref], "data:video/") || strings.HasSuffix(s.Uploads[art.Ref], ".mp4") || strings.HasSuffix(s.Uploads[art.Ref], ".webm") {
					art.Kind = "video"
				}
				item = group("kit-item", art, group("kit-offer-copy", leaf("p", "kit-expiry", expires), title, body, leaf("p", "kit-price", card["price"]), group("kit-actions", action(card["action"], card["target"]), action(secondary, card["secondaryTarget"]))))
			}
			items.Children = append(items.Children, item)
		}
	case "area":
		var shop struct{ City, Address, Phone, OpeningHours, SampleHours string }
		json.Unmarshal(s.Data["shop"], &shop)
		hours := shop.OpeningHours
		if hours == "" && shop.SampleHours != "" {
			hours = "Orari di esempio · " + shop.SampleHours
		}
		info := group("kit-contact-info", leaf("p", "", shop.City), leaf("p", "", shop.Address), leaf("phone", "", shop.Phone), leaf("p", "", hoursBreak.ReplaceAllString(hours, "\n")))
		panel := group("kit-contact-panel", intro, info, patternNode{Kind: "form"})
		root.Children = nil
		if len(b.Media) > 0 {
			root.Children = append(root.Children, picture(b.Media[0].Asset, b.Media[0].Caption))
		}
		root.Children = append(root.Children, panel)
		return &root
	case "final-cta":
		if len(b.Media) > 0 {
			art := picture(b.Media[0].Asset, b.Media[0].Caption)
			if b.Media[0].Kind == "video" {
				art.Kind = "video"
			}
			root.Children = []patternNode{art, intro}
		}
		root.Children = append(root.Children, group("kit-actions", action(c["action"], c["target"]), action(c["secondary"], c["secondaryTarget"])))
		return &root
	}
	root.Children = append(root.Children, items)
	return &root
}

func (s Website) patterns() map[string]*patternNode {
	result := map[string]*patternNode{}
	for _, p := range s.Pages {
		for _, b := range p.Sections {
			if n := s.pattern(b); n != nil {
				result[b.ID] = n
			}
		}
	}
	return result
}
func (s Website) renderView() any {
	return struct {
		Website
		Patterns map[string]*patternNode `json:"patterns,omitempty"`
		Footer   *footerDirectory        `json:"footerDirectory,omitempty"`
	}{s, s.patterns(), s.footerDirectory()}
}
func (d Document) editorView() any {
	d.Website.deriveCompanyPalette()
	return struct {
		Document
		Patterns map[string]*patternNode `json:"patterns,omitempty"`
		Footer   *footerDirectory        `json:"footerDirectory,omitempty"`
	}{d, d.Website.patterns(), d.Website.footerDirectory()}
}

func (n patternNode) markup(media map[string]string, wp bool) string {
	var inside strings.Builder
	for _, kid := range n.Children {
		inside.WriteString(kid.markup(media, wp))
	}
	text := html.EscapeString(n.Text)
	class := html.EscapeString(n.Class)
	attr := ""
	if class != "" {
		attr = ` class="` + class + `"`
	}
	if n.Kind != "group" && n.Kind != "image" && n.Kind != "video" && n.Kind != "form" && text == "" {
		return ""
	}
	switch n.Kind {
	case "group":
		if wp {
			return wpGroup(class, inside.String())
		}
		return "<div" + attr + ">" + inside.String() + "</div>"
	case "h2", "h3":
		if wp {
			level, _ := strconv.Atoi(n.Kind[1:])
			return wpHeading(level, text)
		}
		return "<" + n.Kind + ">" + text + "</" + n.Kind + ">"
	case "p":
		if wp {
			if class == "" {
				return wpP(n.Text)
			}
			return wpBlock("paragraph", map[string]any{"className": n.Class}, "<p"+attr+">"+text+"</p>")
		}
		return "<p" + attr + ">" + text + "</p>"
	case "phone":
		if wp {
			return wpPhone(n.Text, n.Text)
		}
		return `<p><a href="tel:` + text + `">` + text + `</a></p>`
	case "details":
		if wp {
			return wpBlock("details", nil, `<details class="wp-block-details"><summary>`+text+"</summary>"+inside.String()+"</details>")
		}
		return "<details><summary>" + text + "</summary>" + inside.String() + "</details>"
	case "video":
		if wp {
			return wpGalleryVideo(Media{Asset: n.Ref, Caption: n.Text}, media)
		}
		return `<figure><video controls playsinline preload="metadata" aria-label="` + text + `" src="` + html.EscapeString(media[n.Ref]) + `"></video></figure>`
	case "image":
		if wp {
			return wpPhoto(Media{Asset: n.Ref, Caption: n.Text}, media)
		}
		if media[n.Ref] != "" {
			return `<figure><img loading="lazy" src="` + html.EscapeString(media[n.Ref]) + `" alt="` + text + `"></figure>`
		}
	case "button":
		if n.Ref == "" || !identifier.MatchString(n.Ref) {
			return ""
		}
		if wp {
			return wpButton(n.Text, n.Ref)
		}
		return `<a class="kit-button" href="./` + n.Ref + `.html">` + text + "</a>"
	case "form":
		if wp {
			return "<!-- wp:alphabeta/request /-->"
		}
		return `<a class="kit-button" href="./estimate.html">Prepara la richiesta</a>`
	}
	return ""
}
