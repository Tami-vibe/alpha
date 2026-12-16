package platform

import (
	"encoding/json"
	dom "golang.org/x/net/html"
	"slices"
	"strings"
)

func validHeroReasonField(key, value string) bool {
	switch key {
	case "title", "body":
		return len([]rune(value)) <= 600
	case "icon":
		_, ok := registry.AutomotiveIcons[value]
		return ok || value == "auto" || value == "none"
	}
	return false
}

// publicWebsite copies the authored document. It is the only input to public rendering and downloads.
func publicWebsite(source Website, target string) (Website, error) {
	var s Website
	if err := json.Unmarshal(raw(source), &s); err != nil {
		return s, err
	}
	if s.SchemaVersion != 1 || (!imported(s) && s.Renderer != (Version{"figma-make/alpha", 1})) {
		return s, problem(422, "unsupported output document")
	}
	s.prepareWorkshopSections()
	s.OutputVersion = 1
	s.AlternatePalette = nil
	if !s.validNavigation(s.Navigation) {
		return s, problem(422, "invalid navigation page")
	}
	s.PublicID = ""
	s.PublicBase = ""
	s.Public = false
	s.RequestEndpoint = ""
	for k, v := range s.Theme {
		switch k {
		case "color-bg", "color-ink", "color-accent", "color-border", "color-muted", "color-surface", "color-alert":
			if !color.MatchString(v) {
				return s, problem(422, "invalid theme color")
			}
		case "font-body", "font-display":
			if !slices.Contains([]string{"'Outfit', sans-serif", "'Roboto', sans-serif", "Georgia, serif", "system-ui, sans-serif"}, v) {
				return s, problem(422, "invalid theme font")
			}
		default:
			if values, ok := registry.ChiavariControls[k]; ok && s.globalDesign() {
				if !slices.Contains(values, v) {
					return s, problem(422, "invalid global design choice")
				}
			} else if spec, ok := registry.PremiumTokens[k]; ok && (s.premium() || s.globalDesign() && k == "ab-website-theme") {
				if !slices.Contains(spec.Values, v) {
					return s, problem(422, "invalid design token")
				}
			} else {
				delete(s.Theme, k)
			}
		}
	}
	assets, visible, ids, pages := map[string]bool{}, map[string]bool{}, map[string]bool{}, map[string]bool{}
	for role, asset := range s.Brand {
		if !(s.premium() || s.globalDesign()) || !inSet(role, "light dark favicon") || !s.hasAsset(asset) {
			return s, problem(422, "invalid project brand image")
		}
		assets[asset] = true
	}
	clean := func(blocks []Section) ([]Section, error) {
		out := []Section{}
		for _, b := range blocks {
			if b.Hidden {
				continue
			}
			if b.ID == "" || ids[b.ID] {
				return nil, problem(422, "duplicate or missing section identity")
			}
			if b.Type == "map" && b.Content["provider"] != "" {
				for k, v := range b.Content {
					if !locationValue(k, v) {
						return nil, problem(422, "invalid location settings")
					}
				}
				if (b.Content["lat"] == "") != (b.Content["lng"] == "") {
					return nil, problem(422, "enter both location coordinates")
				}
			}
			for key, value := range b.Style {
				if headerLayoutStyle(b.Type, key) {
					if !s.supportedStyle(b.Type, key, value) {
						return nil, problem(422, "unsupported section style")
					}
					continue
				}
				if imported(s) || !s.studioEdition() || !s.supportedStyle(b.Type, key, value) {
					return nil, problem(422, "unsupported section style")
				}
			}
			ids[b.ID] = true
			visible[b.Type] = true
			if s.chiavari() && b.Purpose == "workshop-contact" {
				visible["map"], visible["hours"] = true, true
			}
			spec, known := automotiveSections[b.Type]
			if !known || (spec.Adapters[target] == "" || !s.permitsLayout(b.Type, b.Layout["mode"], target) && b.Layout["mode"] != "" && !imported(s)) {
				return nil, problem(422, "unsupported section layout or adapter")
			}
			b.Behaviors = slices.DeleteFunc(b.Behaviors, func(v string) bool { return !slices.Contains(spec.Behavior, v) })
			kind := panoramaKind(b)
			panorama := s.premium() && s.Theme["ab-composition"] == "panorama"
			if s.globalDesign() && b.Type == "hero" && b.Content["factSource"] == "reasons" && b.Content["companyDetails"] != "hidden" {
				if len(b.Cards) > 4 {
					return nil, problem(422, "too many Hero reasons")
				}
				for _, card := range b.Cards {
					for k, v := range card {
						if !validHeroReasonField(k, v) {
							return nil, problem(422, "invalid Hero reason")
						}
					}
				}
			} else if len(b.Cards) > 0 && (panorama || s.globalDesign() && inSet(b.Layout["mode"], "review-cards review-quotes")) {
				for _, card := range b.Cards {
					for k, v := range card {
						if !s.validPatternField(kind, k, v) {
							return nil, problem(422, "invalid section card")
						}
					}
					assets[card["image"]] = true
				}
			} else {
				b.Cards = nil
			}
			if spec.Media == "" && !inSet(b.Layout["mode"], "photo-steps quote-photo booking-inset booking-angle footer-midnight footer-white") && !(panorama && (kind == "area" || kind == "final-cta")) {
				b.Media = []Media{}
			}
			if !inSet(b.Layout["mode"], "trust-facts trust-photo") && b.Type != "process" && b.Type != "faq" && !(b.Type == "text" && b.Purpose == "benefit") {
				b.Items = nil
			}
			if !imported(s) {
				content := map[string]string{}
				if ref := b.Content["sectionVideo"]; s.chiavari() && ref != "" {
					if !identifier.MatchString(ref) {
						return nil, problem(422, "invalid section video")
					}
					if _, _, ok := galleryVideo(s.Uploads[ref]); !ok {
						return nil, problem(422, "invalid section video")
					}
					content["sectionVideo"] = ref
					assets[ref] = true
				}
				fields := spec.Fields
				if b.Purpose == "family-plan" {
					fields = append(slices.Clone(fields), "eligibility", "salePrice", "highlights", "highlightIcons")
				}
				if s.globalDesign() {
					if b.Type == "gallery" || b.Type == "service-detail" || b.Purpose == "benefit" {
						fields = append(slices.Clone(fields), "mediaCorners")
					}
					switch b.Layout["mode"] {
					case "pulse-contact":
						fields = append(slices.Clone(fields), "mapProvince", "lat", "lng")
					case "offer-dark", "offer-light":
						fields = append(slices.Clone(fields), "highlights", "highlightIcons", "secondary", "secondaryTarget", "actionIcon", "actionSize", "secondaryIcon", "secondarySize", "saleGraphic", "discount", "discountTone", "offerTone", "oldPrice", "salePrice", "validity")
					case "workshop-mosaic":
						fields = append(slices.Clone(fields), "highlights", "highlightIcons")
					case "footer-midnight", "footer-white":
						visible["workshop-footer"] = true
						badge := "footerBadge"
						if b.Layout["mode"] == "footer-white" {
							badge = "footerHighlights"
						}
						fields = append(slices.Clone(fields), badge, "facebook", "instagram", "youtube", "social", "socialStyle", "linkArrow")
						if !validSocial(b.Content["social"]) {
							return nil, problem(422, "invalid social profile URL")
						}
						for _, k := range []string{"facebook", "instagram", "youtube"} {
							if !validProfileURL(k, b.Content[k]) {
								return nil, problem(422, "invalid social profile URL")
							}
						}
					case "booking-angle", "booking-inset", "quote-photo":
						fields = append(slices.Clone(fields), "highlights", "highlightIcons", "secondary", "secondaryTarget", "actionIcon", "actionSize", "secondaryIcon", "secondarySize")
					case "trust-facts", "trust-photo":
						fields = append(slices.Clone(fields), "highlightIcons")
					case "concern-list":
						fields = append(slices.Clone(fields), "body", "concernIcon")
					case "photo-steps":
						fields = append(slices.Clone(fields), "stepShape", "stepSize")
					}
					if b.Layout["mode"] == "trust-facts" {
						b.Media = []Media{}
					}
					fields = append(slices.Clone(fields), "eyebrow", "alignment", "columns", "mapEyebrow", "areaEyebrow")
					if b.Type == "text" && b.Purpose == "benefit" && b.Content["benefitDesign"] == "band" {
						fields = append(fields, "benefitDesign")
					}
					if b.Type == "services" {
						if b.Layout["mode"] == "service-cards" {
							for key := range registry.ServiceCardCopy {
								fields = append(fields, key)
							}
						}
						fields = append(fields, "cardMedia", "iconBackdrop", "iconAlign", "iconSize", "linkText", "linkArrow", "body")
					}
					if b.Type == "hero" {
						fields = append(fields, "heroButtons", "actionIcon", "actionSize", "secondaryIcon", "secondarySize", "factLayout", "factSource", "factHeading", "companyPosition", "companyIcon", "addressIcon", "phoneIcon", "hoursIcon")
					}
					if b.Type == "gallery" {
						fields = append(slices.Clone(fields), "action", "actionIcon", "actionSize")
					}
				}
				if b.Type == "service-detail" {
					fields = append(slices.Clone(fields), "eyebrow", "title", "action", "phoneText", "notice", "actionIcon", "actionSize", "secondaryIcon", "secondarySize")
				}
				if panorama && kind == "faq" {
					fields = append(slices.Clone(fields), "body")
				}
				if panorama && kind == "final-cta" {
					fields = append(slices.Clone(fields), "secondary", "secondaryTarget")
				}
				if b.Type == "text" && b.Purpose == "about-story" {
					fields = slices.Clone(fields)
					for key := range registry.Presets["about-story"].Profile {
						fields = append(fields, key)
					}
				}
				for _, k := range fields {
					if v, ok := b.Content[k]; ok {
						content[k] = v
						if value := b.Content[k+"En"]; value != "" && v != "" && inSet(k, "title body eyebrow action secondary trust info partners") {
							content[k+"En"] = value
						}
					}
				}
				if dest := content["secondaryTarget"]; dest != "" && (!(s.premium() || s.globalDesign() && (b.Type == "hero" || inSet(b.Layout["mode"], "quote-photo offer-dark offer-light booking-angle booking-inset"))) || !slices.ContainsFunc(s.Pages, func(p Page) bool { return p.Slug == dest && dest != "service-detail" })) {
					return nil, problem(422, "invalid secondary destination")
				}
				if dest := content["target"]; dest != "" && !slices.Contains(spec.Destinations, dest) {
					return nil, problem(422, "unsupported section destination")
				}
				if clip := content["clip"]; clip != "" {
					if !s.validClip(clip) {
						return nil, problem(422, "invalid video selection")
					}
					if content["presentation"] == "video" {
						assets[clip] = true
					} else {
						delete(content, "clip")
					}
				}
				b.Content = content
				layout := map[string]string{"mode": b.Layout["mode"]}
				if b.Type == "hero" && b.Layout["details"] == "carry" {
					layout["details"] = "carry"
				}
				b.Layout = layout
			}
			for i, m := range b.Media {
				if m.Kind != "" {
					if m.Kind != "video" || b.Type != "gallery" && !(panorama && kind == "final-cta") {
						return nil, problem(422, "invalid video placement")
					}
					if _, _, ok := galleryVideo(s.Uploads[m.Asset]); !ok {
						return nil, problem(422, "invalid gallery video")
					}
				}
				b.Media[i].Original = ""
				assets[m.Asset] = true
			}
			out = append(out, b)
		}
		return out, nil
	}
	var err error
	if s.SharedSections, err = clean(s.SharedSections); err != nil {
		return s, err
	}
	for i, p := range s.Pages {
		if p.Slug == "" || pages[p.Slug] {
			return s, problem(422, "duplicate or missing page identity")
		}
		pages[p.Slug] = true
		if s.Pages[i].Sections, err = clean(p.Sections); err != nil {
			return s, err
		}
	}
	if imported(s) {
		var pkg packageData
		if err = json.Unmarshal(s.Data["package"], &pkg); err != nil {
			return s, err
		}
		used := map[string]bool{}
		for _, p := range s.Pages {
			for _, f := range pkg.Styles[p.Slug] {
				used[f] = true
			}
			for _, b := range p.Sections {
				tokenizer := dom.NewTokenizer(strings.NewReader(b.Layout["html"]))
				for {
					kind := tokenizer.Next()
					if kind == dom.ErrorToken {
						break
					}
					if kind == dom.StartTagToken || kind == dom.SelfClosingTagToken {
						for _, a := range tokenizer.Token().Attr {
							if a.Key == "src" {
								used[strings.TrimPrefix(strings.Split(a.Val, "#")[0], "./")] = true
							}
						}
					}
				}
			}
		}
		for slug := range pkg.Paths {
			if !pages[slug] {
				delete(pkg.Paths, slug)
			}
		}
		for slug := range pkg.Styles {
			if !pages[slug] {
				delete(pkg.Styles, slug)
			}
		}
		for f := range pkg.Files {
			if !used[f] {
				delete(pkg.Files, f)
			}
		}
		s.Data = map[string]json.RawMessage{"package": raw(pkg)}
	} else {
		data := map[string]json.RawMessage{}
		if s.chiavari() {
			data["chiavariOutline"] = raw(1)
		}
		if s.globalDesign() {
			data["chiavariDesign"] = raw(1)
			if string(s.Data["editorialHomepage"]) == "1" {
				data["editorialHomepage"] = raw(1)
			}
			if string(s.Data["chiavariInspection"]) == "1" {
				data["chiavariInspection"] = raw(1)
			}
		}
		if string(s.Data["productCatalog"]) == "true" {
			data["productCatalog"] = raw(true)
		}
		for _, k := range []string{"generated", "compositionVersion", "pageRoutes", "designEdition", "seo", "redirects"} {
			if v := s.Data[k]; v != nil {
				data[k] = v
			}
		}
		var shop map[string]json.RawMessage
		if err = json.Unmarshal(s.Data["shop"], &shop); err != nil {
			return s, err
		}
		// Only the recipe's declared public business facts can cross this boundary.
		allowed := strings.Fields("name city openingHours sampleHours")
		for types, keys := range map[string]string{
			"header footer hours contact estimate service-detail area comune-detail": "phone phoneDisplay",
			"footer hours contact legal map area":                                    "address cap province",
			"header footer hours contact":                                            "hours",
			"legal hours footer contact estimate":                                    "piva legalName",
			"footer":                                                                 "tagline specialties", "legal contact workshop-footer": "email", "map": "lat lng googleMapsUrl appleMapsUrl", "reviews service-detail": "gbpUrl", "service-detail": "googleRating googleReviewCount", "booking header contact": "appStoreUrl playStoreUrl",
		} {
			for _, t := range strings.Fields(types) {
				if visible[t] {
					allowed = append(allowed, strings.Fields(keys)...)
					break
				}
			}
		}
		pubShop := map[string]json.RawMessage{"hours": raw([]any{})}
		for _, k := range allowed {
			if v := shop[k]; v != nil {
				pubShop[k] = v
			}
		}
		var hours []struct {
			Day    string `json:"day"`
			Open   string `json:"open"`
			Close  string `json:"close"`
			Closed bool   `json:"closed"`
		}
		if err = json.Unmarshal(pubShop["hours"], &hours); err != nil {
			return s, err
		}
		pubShop["hours"] = raw(hours)
		data["shop"] = raw(pubShop)
		for k, types := range map[string][]string{"services": {"services", "service-detail", "estimate"}, "faq": {"faq", "service-detail"}, "areas": {"area", "comune-detail"}} {
			data[k] = raw([]any{})
			for _, t := range types {
				if visible[t] && s.Data[k] != nil {
					data[k] = s.Data[k]
					break
				}
			}
		}
		var areas []string
		var faq []struct {
			Q string `json:"q"`
			A string `json:"a"`
		}
		if err = json.Unmarshal(data["areas"], &areas); err != nil {
			return s, err
		}
		if err = json.Unmarshal(data["faq"], &faq); err != nil {
			return s, err
		}
		data["areas"] = raw(areas)
		data["faq"] = raw(faq)
		cards := []map[string]string{}
		if err = json.Unmarshal(data["services"], &cards); err != nil {
			return s, err
		}
		for _, card := range cards {
			if !visible["services"] && !visible["service-detail"] {
				delete(card, "img")
				delete(card, "short")
				delete(card, "description")
			}
			assets[card["img"]] = true
			for key := range card {
				if _, ok := registry.AutomotiveIcons[card[key]]; (s.premium() || s.globalDesign()) && key == "serviceIcon" && ok {
					continue
				}
				if s.premium() && key == "symbol" {
					if _, ok := registry.CardIcons[card[key]]; ok {
						continue
					}
				}
				if (s.premium() || s.globalDesign()) && key == "destination" && inSet(card[key], "detail services estimate") {
					continue
				}
				if !slices.Contains([]string{"id", "img", "name", "short", "description"}, key) && !offerCardValue(key, card[key]) {
					delete(card, key)
				}
			}
			if s.premium() || s.globalDesign() {
				card["recommendedIcon"] = recommendedIcon(card)
			}
		}
		data["services"] = raw(cards)
		s.Data = data
	}
	for id := range s.Uploads {
		if !assets[id] {
			delete(s.Uploads, id)
		}
	}
	s.deriveCompanyPalette()
	return s, nil
}
