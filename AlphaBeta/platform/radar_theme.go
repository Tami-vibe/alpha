package platform

import (
	"encoding/base64"
	"encoding/json"
	"fmt"
	"strings"
)

// The snapshot is the unmodified website document of Chiavari Auto Repair, revision 6.
// Each Radar website gets its own document. The Builder project is never written here.
func radarTheme(s radarListing, d radarDraft) (Website, error) {
	var site Website
	source, err := radarFiles.ReadFile("radarui/chiavari-r6.json")
	if err != nil {
		return site, err
	}
	if err := json.Unmarshal(source, &site); err != nil {
		return site, err
	}
	facts := s.SiteFacts
	shop := map[string]any{
		"name": s.Name, "legalName": s.Name, "tagline": d.Intro,
		"city": s.Comune, "address": s.Address, "cap": s.Postcode, "province": "MI",
		"phone": s.Phone, "phoneDisplay": s.Phone, "email": facts.Email,
		"lat": s.Lat, "lng": s.Lon, "hours": []string{}, "openingHours": "Chiama per gli orari",
	}
	if s.Lat == 0 && s.Lon == 0 {
		delete(shop, "lat")
		delete(shop, "lng")
		delete(shop, "province")
	}
	site.Data["shop"] = raw(shop)
	site.Data["generated"] = raw(1)
	site.Data["areas"] = raw([]string{s.Comune})
	delete(site.Data, "serviceSamples")
	faq := []map[string]string{
		{"q": "Come chiedo un preventivo?", "a": "Indica marca, modello e intervento desiderato nel messaggio alla carrozzeria."},

		{"q": "Come concordo una visita?", "a": "Telefona prima di partire per verificare orari e disponibilità."},
	}
	if s.Address != "" {
		faq = append(faq, map[string]string{"q": "Dove si trova l’officina?", "a": strings.TrimSpace(s.Address+" "+s.Postcode+" "+s.Comune) + "."})
	}
	site.Data["faq"] = raw(faq)
	photos := make([]Media, 0, len(d.Photos))
	site.Uploads = map[string]string{}
	for i, p := range d.Photos {
		key := fmt.Sprintf("officina-%d", i+1)
		photos = append(photos, Media{ID: key, Asset: key, Caption: p.Alt})
		site.Uploads[key] = "data:" + p.Type + ";base64," + base64.StdEncoding.EncodeToString(p.Data)
	}
	services := make([]map[string]string, 0, len(d.Services))
	for i, entry := range d.Services {
		card := map[string]string{"id": fmt.Sprintf("intervento-%d", i+1), "name": entry.Title, "description": entry.Body, "short": entry.Body}
		if len(photos) > 0 {
			img := 0
			for j, p := range photos {
				if servicePhotoMatches(entry.Title, p.Caption) {
					img = j
					break
				}
			}
			card["img"] = photos[img].Asset
		}
		services = append(services, card)
	}
	site.Data["services"] = raw(services)
	site.Navigation = []string{"services", "faq", "estimate"}
	titles := map[string]string{"home": s.Name, "services": "Servizi", "service-detail": "Intervento", "faq": "Domande frequenti", "estimate": "Preventivo"}
	pages := make([]Page, 0, len(titles))
	for _, p := range site.Pages {
		title, ok := titles[p.Slug]
		if !ok {
			continue
		}
		p.Title = title
		for i := range p.Sections {
			b := &p.Sections[i]
			for j := range b.Media {
				if len(photos) > 0 {
					b.Media[j] = photos[j%len(photos)]
				} else {
					b.Media = []Media{}
					break
				}
			}
			switch b.ID {
			case "home-hero":
				b.Content["title"] = s.Name
				b.Content["eyebrow"] = "Officina"
				if s.Comune != "" {
					b.Content["eyebrow"] = "Carrozzeria a " + s.Comune
				}
				if len(photos) == 0 {
					b.Media = []Media{{Asset: "chiavari-inspection.jpg", Caption: "Foto illustrativa"}}
				}
				if facts.HeroCaption != "" && len(photos) > 0 {
					b.Media[0].Caption = facts.HeroCaption
				}
			case "home-services", "services-services":
				b.Content["body"] = d.Intro
				b.Content["title"] = "I nostri servizi"
				b.Content["eyebrow"] = "Interventi in officina"
			case "home-partner-logos":
				b.Hidden = len(facts.Partners) == 0
				b.Content["title"] = "Convenzioni indicate dalla carrozzeria"
				b.Content["brands"] = strings.Join(facts.Partners, "\n")
			case "home-benefit":
				b.Content["title"] = "Come possiamo aiutarti"
				if len(facts.Benefits) > 0 {
					b.Items = facts.Benefits
				} else {
					b.Items = d.Services[:min(3, len(d.Services))]
				}
			case "home-gallery":
				b.Media = photos
				b.Hidden = len(photos) == 0
				b.Content["body"] = "Le immagini pubblicate da " + s.Name + "."
				b.Content["highlights"] = ""
			case "home-concerns", "service-detail-faq":
				b.Items = []Entry{{"Quali dettagli servono?", "Indica marca e modello, la parte danneggiata e come è avvenuto il danno."}, {"Posso concordare il ritiro?", "Indica le tue disponibilità quando contatti l’officina."}}
			case "home-reviews", "home-promotion":
				b.Hidden = true
			case "home-quote":
				b.Content["body"] = "Descrivi il danno e il modello dell’auto per richiedere una valutazione."
			case "home-area":
				b.Hidden = s.Lat == 0 && s.Lon == 0
				b.Content["title"] = "La carrozzeria a " + s.Comune
				b.Content["mapProvince"] = "MI"
			case "service-detail-service-detail":
				b.Content["notice"] = "Concorda tempi e costi con l’officina."
			}
		}
		pages = append(pages, p)
	}
	site.Pages = pages
	for i := range site.SharedSections {
		b := &site.SharedSections[i]
		if facts.ShortName != "" && b.Type == "header" {
			b.Content["title"] = facts.ShortName
		}
		if b.Type == "footer" {
			b.Content["footerBadge"] = "Carrozzeria"
			b.Content["footerHighlights"] = ""
			b.Media = photos[:min(1, len(photos))]
		}
	}
	if d.Scan != nil {
		d.Scan.apply(&site, s)
	}
	return site, nil
}

func servicePhotoMatches(title, caption string) bool {
	caption = strings.ToLower(caption)
	for _, c := range serviceCopy {
		if title == c.Title && serviceMatcher(c.Match).MatchString(caption) {
			return true
		}
	}
	return false
}
