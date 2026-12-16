package platform

import (
	"encoding/json"
	"fmt"
	"slices"
	"strings"
)

func (scan *websiteScan) media(pictures []photoSource) []Media {
	out := []Media{}
	for _, p := range pictures {
		if i := slices.Index(scan.PhotoURLs, p.URL); i >= 0 && p.URL != scan.Logo.URL {
			asset := fmt.Sprintf("officina-%d", i+1)
			out = append(out, Media{ID: asset, Asset: asset, Caption: p.Alt})
		}
	}
	return out
}

func (scan *websiteScan) apply(site *Website, listing radarListing) {
	var shop map[string]any
	json.Unmarshal(site.Data["shop"], &shop)
	if scan.Hours != "" {
		shop["openingHours"] = scan.Hours
	}
	if scan.Phone != "" {
		shop["phone"] = compiledRegex("[ ()-]").ReplaceAllString(scan.Phone, "")
		shop["phoneDisplay"] = scan.Phone
	}
	if scan.Email != "" {
		shop["email"] = scan.Email
	}
	if scan.Address != "" {
		street, _, _ := strings.Cut(scan.Address, listing.Postcode)
		if listing.Postcode == "" {
			street = scan.Address
		}
		shop["address"] = strings.TrimRight(street, ", ")
	}
	site.Data["shop"] = raw(shop)
	if i := slices.Index(scan.PhotoURLs, scan.Logo.URL); i >= 0 {
		k := fmt.Sprintf("officina-%d", i+1)
		site.Brand = map[string]string{"light": k, "dark": k}
	}
	var gallery, workshop []Media
	var about, partners string
	var quotes []map[string]string
	var catalog []map[string]string
	json.Unmarshal(site.Data["services"], &catalog)
	receipt := []scanLink{}
	for _, p := range scan.Pages {
		label := p.Title
		if p.Kind == "partners" {
			label = "Partners"
		}
		if label == "" {
			label = p.Label
		}
		receipt = append(receipt, scanLink{p.URL, label})
		images := scan.media(p.Images)
		switch p.Kind {
		case "home":
			gallery = images[:min(6, len(images))]
			for _, b := range p.Blocks {
				if b.Review && len(b.Paragraphs) >= 2 && len(b.Paragraphs[0]) <= 80 && len(strings.Join(b.Paragraphs[1:], " ")) <= 600 {
					quotes = append(quotes, map[string]string{"title": b.Paragraphs[0], "body": strings.Join(b.Paragraphs[1:], " "), "initials": b.Heading, "source": "Dal sito della carrozzeria"})
				}
			}
		case "service":
			catalog = mergeService(catalog, p, images)
		case "about", "partners", "information", "agreements", "contact", "services":
			if len(p.Blocks) == 0 {
				continue
			}
			var slug string
			switch p.Kind {
			case "about":
				slug = "about"
				workshop = images
				about = strings.Join(p.Blocks[0].Paragraphs, " ")
			case "partners":
				slug = "page-partners"
				partners = strings.Join(p.Blocks[0].Paragraphs, " ")
			case "contact":
				slug = "contact"
				label = "Contatti"
			default:
				slug = fmt.Sprintf("page-source-%d", len(site.Pages))
			}
			if slices.ContainsFunc(site.Pages, func(x Page) bool { return x.Slug == slug }) {
				slug = fmt.Sprintf("page-source-%d", len(site.Pages))
			}
			sections := []Section{}
			for i, b := range p.Blocks {
				if p.Kind == "contact" && (b.Heading == p.Title || b.Heading == "Dove siamo") {
					continue
				}
				id := fmt.Sprintf("%s-source-%d", slug, i+1)
				title := b.Heading
				if title == "" {
					title = label
				}
				media := []Media{}
				if i == 0 && len(images) > 0 {
					media = images[:1]
				}
				mode := "trust-facts"
				if len(media) > 0 {
					mode = "trust-photo"
				}
				sections = append(sections, Section{ID: id, Type: "text", Variant: "section", Layout: map[string]string{"mode": mode}, Content: map[string]string{"title": title, "body": strings.Join(b.Paragraphs, "\n\n")}, Media: media})
			}
			if len(images) > 1 {
				sections = append(sections, Section{ID: slug + "-gallery", Type: "gallery", Variant: "section", Layout: map[string]string{"mode": "workshop-mosaic"}, Content: map[string]string{"title": label + " in foto"}, Media: images})
			}
			if len(sections) > 0 {
				site.Pages = append(site.Pages, Page{Slug: slug, Title: label, Sections: sections})
				if len(site.Navigation) < 8 {
					site.Navigation = append(site.Navigation, slug)
				}
			}
		}
	}
	site.Data["services"] = raw(catalog)
	site.Data["sourceScan"] = raw(map[string]any{"pages": receipt, "skipped": scan.Skipped, "limited": scan.Limited, "images": len(scan.PhotoURLs)})
	for i := range site.Pages[0].Sections {
		b := &site.Pages[0].Sections[i]
		switch b.ID {
		case "home-hero":
			if len(gallery) > 0 {
				b.Media = slices.Clone(gallery[:1])
				if listing.SiteFacts.HeroCaption != "" {
					b.Media[0].Caption = listing.SiteFacts.HeroCaption
				}
			}
		case "home-gallery":
			if len(workshop) > 0 {
				b.Media = workshop
				b.Hidden = false
			} else {
				b.Media = gallery
				b.Hidden = len(gallery) == 0
			}
			if about != "" {
				b.Content["body"] = about
			}
		case "home-proof":
			if partners != "" {
				b.Content["eyebrow"] = "Partners"
				b.Content["title"] = "Le nostre collaborazioni"
				b.Content["body"] = partners
				b.Items = nil
			}
		case "home-partner-logos":
			if len(scan.Agreements) > 0 {
				brands := scan.Agreements
				if len(listing.SiteFacts.Partners) > 0 {
					brands = slices.Clone(listing.SiteFacts.Partners)
					for _, name := range scan.Agreements {
						if !slices.ContainsFunc(brands, func(v string) bool {
							return strings.EqualFold(strings.ReplaceAll(v, " ", ""), strings.ReplaceAll(name, " ", ""))
						}) {
							brands = append(brands, name)
						}
					}
				}
				b.Media = nil
				for j, img := range scan.AgreementPhotos {
					media := scan.media([]photoSource{img})
					if len(media) == 0 || j >= len(scan.Agreements) {
						continue
					}
					for _, brand := range brands {
						if strings.EqualFold(strings.ReplaceAll(brand, " ", ""), strings.ReplaceAll(scan.Agreements[j], " ", "")) {
							media[0].Partner = brand
							b.Media = append(b.Media, media[0])
							break
						}
					}
				}
				b.Content["brands"] = strings.Join(brands, "\n")
				b.Hidden = false
			}
		case "home-reviews":
			if len(quotes) > 0 {
				b.Cards = quotes
				b.Hidden = false
				b.Content["body"] = "Testimonianze pubblicate sul sito della carrozzeria."
			}
		default:
			if len(b.Media) > 0 && len(gallery) > 0 {
				for j := range b.Media {
					b.Media[j] = gallery[(i+j)%len(gallery)]
				}
			}
		}
	}
	for i := range site.SharedSections {
		b := &site.SharedSections[i]
		if b.Type == "footer" {
			b.Content["social"] = strings.Join(scan.Social[:min(8, len(scan.Social))], "·")
			if len(workshop) > 0 {
				b.Media = workshop[:1]
			} else {
				b.Media = gallery[:min(1, len(gallery))]
			}
		}
	}
}

func mergeService(cards []map[string]string, p sourcePage, pics []Media) []map[string]string {
	if len(p.Blocks) == 0 {
		return cards
	}
	name := p.Title
	var card map[string]string
	for _, c := range serviceCopy {
		if serviceMatcher(c.Match).MatchString(strings.ToLower(name + " " + strings.ReplaceAll(p.URL, "-", " "))) {
			for _, v := range cards {
				if v["name"] == c.Title {
					card = v
					break
				}
			}
			if card != nil {
				break
			}
		}
	}
	if card == nil {
		card = map[string]string{"id": fmt.Sprintf("intervento-%d", len(cards)+1), "name": name}
		cards = append(cards, card)
	}
	body := strings.Join(p.Blocks[0].Paragraphs, " ")
	card["description"] = body
	if card["short"] == "" {
		summary, _, _ := strings.Cut(body, ". ")
		card["short"] = summary
	}
	if len(pics) > 0 {
		card["img"] = pics[0].Asset
	}
	for _, b := range p.Blocks[1:] {
		var items []string
		for _, line := range b.Paragraphs {
			if len(line) > 3 && len(line) < 140 && len(items) < 7 && len(strings.Join(items, "\n"))+len(line) < 599 {
				items = append(items, line)
			}
		}
		if len(items) > 0 {
			card["includes"] = strings.Join(items, "\n")
			break
		}
	}
	return cards
}
