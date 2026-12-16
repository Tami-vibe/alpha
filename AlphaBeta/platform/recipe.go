package platform

import (
	"alphabeta.xyz/foundation/recipes"
	"bytes"
	"encoding/json"
	"errors"
	"maps"
	"net/http"
	"os"
	"path/filepath"
	"sync"
)

type selection struct {
	Recipe string `json:"recipe"`
	Prompt string `json:"prompt,omitempty"`
}

// Start from the historical document so interior pages, photography and design tokens
// keep their original values. Only the new template receives this homepage composition.
func chiavariTemplate(seed []byte) (Website, error) {
	var site Website
	if err := json.Unmarshal(seed, &site); err != nil {
		return site, err
	}
	site.Data["chiavariOutline"] = raw(1)
	site.Data["chiavariDesign"] = raw(1)
	home := &site.Pages[0]
	original := map[string]Section{}
	for _, b := range home.Sections {
		original[b.Type] = b
	}
	block := func(kind, purpose string, content map[string]string) Section {
		return Section{ID: "home-" + purpose, Type: kind, Purpose: purpose, Variant: "section",
			Layout: map[string]string{"mode": "original"}, Content: content, Media: []Media{}, Behaviors: []string{}}
	}
	preset := func(kind, purpose string) Section {
		p := registry.Presets[purpose]
		b := block(kind, purpose, map[string]string{"title": p.Title})
		if p.Body != "" {
			b.Content["body"] = p.Body
		}
		b.Items = p.Items
		return b
	}
	brands := block("partner-logos", "partner-logos", map[string]string{"title": "Marchi nel nostro parco auto", "brands": "Volkswagen\nFiat\nPeugeot"})
	benefit := preset("text", "benefit")
	benefit.Media = append(benefit.Media, original["gallery"].Media[0])
	for _, reason := range registry.Presets["benefit"].Reasons {
		benefit.Items = append(benefit.Items, Entry{Title: reason})
	}
	benefit.useBenefitBand()
	gallery := original["gallery"]
	gallery.Purpose = "about-gallery"
	gallery.Content = map[string]string{"eyebrow": "Chi siamo", "title": "L’officina in foto", "body": "Dall’accettazione al ponte sollevatore, guarda dove lavoriamo sulla tua auto."}
	quote := block("booking", "booking", map[string]string{"eyebrow": "Preventivo", "title": "Di cosa ha bisogno la tua auto?", "body": "Descrivi il problema e allega le foto per preparare la richiesta.", "action": "Richiedi un preventivo", "target": "estimate"})
	quote.ID = "home-quote"
	contact := original["area"]
	contact.Purpose = "workshop-contact"
	contact.Content = map[string]string{"title": "Contatti e orari"}
	final := original["booking"]
	final.Purpose = "final-cta"
	home.Sections = []Section{original["hero"], brands, original["services"], benefit, gallery, preset("faq", "concerns"),
		original["process"], preset("text", "proof"), original["reviews"], quote, original["faq"], contact, preset("text", "promotion"), final}
	for i := range home.Sections {
		b := &home.Sections[i]
		for _, group := range registry.WorkshopLayouts {
			if group.Type == b.Type && group.Purpose == b.Purpose {
				b.prepareWorkshopLayout(group.Modes[0])
			}
		}
	}
	for i := range site.SharedSections {
		if b := &site.SharedSections[i]; b.Type == "footer" {
			b.prepareWorkshopLayout("footer-midnight")
		}
	}
	var library []map[string]string
	for _, b := range home.Sections {
		library = append(library, map[string]string{"id": b.ID, "type": b.Type, "purpose": b.Purpose})
	}
	site.Data["chiavariLibrary"] = raw(library)
	site.applyInspectionDesign()
	site.applyEditorialHomepage()
	return site, nil
}

// Redesign only the reference copy and photos. A saved document owns its choices.
func (s *Website) applyEditorialHomepage() {
	if string(s.Data["editorialHomepage"]) == "1" {
		return
	}
	s.Data["editorialHomepage"] = raw(1)
	for _, page := range s.Pages {
		if page.Slug != "home" {
			continue
		}
		for i := range page.Sections {
			b := &page.Sections[i]
			copy := func(key, original, replacement string) {
				if b.Content[key] == original {
					b.Content[key] = replacement
				}
			}
			photo := func(index int, original, replacement, caption string) {
				if index < len(b.Media) && b.Media[index].Asset == original {
					b.Media[index].Asset, b.Media[index].Caption = replacement, caption
				}
			}
			switch b.ID {
			case "home-services":
				copy("body", "", "Consulta i servizi. Per guasti e riparazioni, il costo si definisce dopo la diagnosi in officina.")
				copy("columns", "", "3")
				copy("iconBackdrop", "", "plain")
			case "home-benefit":
				photo(0, "chiavari-headlamp.jpg", "atelier-bench.jpg", "Un tecnico al banco di lavoro")
			case "home-process":
				photo(1, "diagnosi-1.jpg", "atelier-meter.jpg", "Verifica strumentale del motore")
				photo(2, "in-officina-rossi.jpg", "workshop-tools.jpg", "Regolazione con chiave dinamometrica")
			case "home-quote":
				copy("title", "Servizi e preventivi per la tua auto.", "Quanto costa la riparazione?")
				copy("body", "Confronta gli interventi disponibili oppure raccontaci il problema per richiedere un preventivo su misura.", "Il prezzo esposto vale per il servizio descritto. Per una spia accesa, un rumore o un danno, descrivi il problema: la valutazione richiede un controllo in officina.")
				copy("secondary", "Scopri i servizi", "")
				copy("highlights", "Tagliando · Freni · Diagnosi", "")
				photo(0, "atelier-oil.jpg", "atelier-engine.jpg", "Strumenti per la diagnosi del veicolo")
			case "home-promotion":
				if b.Content["salePrice"] == "79€" && b.Content["oldPrice"] == "99€" && b.Content["title"] == "Cambio olio completo" {
					copy("eyebrow", "Black Friday", "Promozione di esempio")
				}
				copy("saleGraphic", "tag", "percent")
				copy("secondary", "Vedi i servizi", "")
			case "home-booking":
				if b.Layout["mode"] == "booking-angle" {
					b.Layout["mode"] = "booking-inset"
				}
				copy("eyebrow", "Prenota online", "Appuntamenti")
				copy("title", "Gestisci i servizi della tua auto,", "Organizza la tua visita.")
				copy("body", "in modo semplice e veloce.", "Indica il veicolo e l’intervento di cui hai bisogno.")
				copy("action", "Prenota ora", "Richiedi un appuntamento")
				copy("secondary", "Vedi tutti i servizi", "")
				copy("highlights", "Prenota un servizio · Consulta i servizi · Richiedi un preventivo", "")
				photo(0, "chiavari-headlamp.jpg", "officina.jpg", "Ingresso dell’officina")
			}
		}
	}
}

// Seed a layout on selection. Switching variants keeps the author's text and media.
func (b *Section) prepareWorkshopLayout(mode string) {
	b.Layout["mode"] = mode
	if b.Content == nil {
		b.Content = map[string]string{}
	}
	defaults := map[string]string{}
	var items []Entry
	var images []Media
	switch mode {
	case "booking-angle", "booking-inset":
		defaults = map[string]string{"eyebrow": "Prenota online", "title": "Gestisci i servizi della tua auto,", "body": "in modo semplice e veloce.", "highlights": "Prenota un servizio · Consulta i servizi · Richiedi un preventivo", "action": "Prenota ora", "target": "estimate", "secondary": "Vedi tutti i servizi", "secondaryTarget": "services"}
		images = []Media{{Asset: "chiavari-headlamp.jpg", Caption: "Dettaglio del faro anteriore dell’auto"}}
	case "footer-midnight", "footer-white":
		defaults = map[string]string{"footerBadge": "Officina meccanica", "footerHighlights": "Diagnosi · Manutenzione · Riparazioni", "facebook": "", "instagram": "", "youtube": ""}
		images = []Media{{Asset: "chiavari-headlamp.jpg"}}
	case "pulse-contact":
		defaults = map[string]string{"mapProvince": "GE", "mapEyebrow": "Dove trovarci", "areaEyebrow": "Area di intervento"}
		if b.Content["title"] == "Contatti e orari" {
			b.Content["title"] = "Serviamo Chiavari e i comuni vicini."
		}
	case "offer-dark", "offer-light":
		defaults = map[string]string{"eyebrow": "Black Friday", "saleGraphic": "tag", "discount": "20", "oldPrice": "99€", "salePrice": "79€", "validity": "Offerta valida fino al 30 novembre", "highlights": "Olio e filtro inclusi · Servizio su appuntamento · Controllo finale", "action": "Prenota ora", "target": "estimate", "secondary": "Vedi i servizi", "secondaryTarget": "services"}
		preset := registry.Presets["promotion"]
		if b.Content["title"] == preset.Title {
			b.Content["title"] = "Cambio olio completo"
		}
		if b.Content["body"] == preset.Body {
			b.Content["body"] = ""
		}
		images = []Media{{Asset: "atelier-oil.jpg", Caption: "Cambio dell’olio motore"}}
	case "workshop-mosaic":
		defaults["highlights"] = "L’accettazione · I ponti sollevatori · Gli strumenti di diagnosi"
	case "photo-steps":
		defaults = map[string]string{"eyebrow": "Come funziona", "title": "Dalla prima foto alla riconsegna.", "stepShape": "circle"}
		items = []Entry{{"Raccontaci il problema", "Invia una foto e descrivi cosa hai notato."}, {"Valutiamo insieme", "Esaminiamo l’auto e confrontiamo le opzioni."}, {"Conferma il lavoro", "Concordiamo intervento, tempi e ritiro."}}
		images = []Media{{Asset: "workshop-consultation.jpg", Caption: "Accettazione in officina"}, {Asset: "diagnosi-1.jpg", Caption: "Diagnosi del veicolo"}, {Asset: "in-officina-rossi.jpg", Caption: "Lavorazione in officina"}}
	case "trust-facts", "trust-photo":
		defaults["eyebrow"] = "In officina"
		items = []Entry{{"La diagnosi", "Chiedi quali controlli spiegano il problema."}, {"I ricambi", "Confronta materiali e alternative."}, {"Il preventivo", "Verifica manodopera e singole voci."}, {"La riconsegna", "Rivedi gli interventi insieme al tecnico."}}
		images = []Media{{Asset: "atelier-bay.jpg", Caption: "Postazione di lavoro in officina"}}
	case "review-cards", "review-quotes":
		defaults = map[string]string{"eyebrow": "Recensioni", "title": "La parola a chi guida.", "body": "Recensioni di esempio"}
		if b.Cards == nil {
			for _, card := range registry.CardExamples["reviews"] {
				b.Cards = append(b.Cards, maps.Clone(card))
			}
		}
	case "concern-list":
		defaults["eyebrow"] = "I tuoi dubbi"
		defaults["concernIcon"] = "visible"
		defaults["body"] = "Le domande da chiarire prima di lasciare l’auto in officina."
	case "quote-photo":
		defaults = map[string]string{"secondary": "Scopri i servizi", "secondaryTarget": "services", "highlights": "Tagliando · Freni · Diagnosi"}
		images = []Media{{Asset: "atelier-oil.jpg", Caption: "Cambio dell’olio motore"}}
		if b.Content["title"] == "Di cosa ha bisogno la tua auto?" {
			b.Content["title"] = "Servizi e preventivi per la tua auto."
		}
		if b.Content["body"] == "Descrivi il problema e allega le foto per preparare la richiesta." {
			b.Content["body"] = "Confronta gli interventi disponibili oppure raccontaci il problema per richiedere un preventivo su misura."
		}
	}
	for key, value := range defaults {
		if _, authored := b.Content[key]; !authored {
			b.Content[key] = value
		}
	}
	if len(b.Items) == 0 {
		b.Items = items
	}
	if len(b.Media) == 0 {
		b.Media = images
	}
	if mode == "photo-steps" {
		for len(b.Media) < len(b.Items) {
			b.Media = append(b.Media, Media{Asset: "atelier-bay.jpg", Caption: "Postazione di lavoro"})
		}
	}
}

// Applying the design upgrades recipe copy while retaining customer-authored fields.
func (b *Section) useBenefitBand() {
	if b.Content == nil {
		b.Content = map[string]string{}
	}
	b.Content["benefitDesign"] = "band"
	preset := registry.Presets["benefit"]
	if b.Content["title"] == preset.Title {
		b.Content["title"] = "Affidabilità, competenza, trasparenza."
	}
	if b.Content["body"] == preset.Body {
		b.Content["body"] = ""
	}
	if _, exists := b.Content["eyebrow"]; !exists {
		b.Content["eyebrow"] = "Perché sceglierci"
	}
	reasons := []Entry{
		{Title: "Tecnici qualificati", Body: "Esperienza e aggiornamento continuo."},
		{Title: "Servizio completo", Body: "Dalla diagnosi alla riconsegna."},
		{Title: "Preventivi chiari", Body: "Tempi e costi davvero trasparenti."},
	}
	for i, item := range b.Items {
		for j, original := range preset.Reasons {
			if j < len(reasons) && item.Title == original && item.Body == "" {
				b.Items[i] = reasons[j]
				break
			}
		}
	}
	if len(b.Media) > 0 && b.Media[0].Asset == "revisione-auto-01.jpg" {
		b.Media[0].Asset = "chiavari-headlamp.jpg"
		b.Media[0].Caption = "Dettaglio del faro anteriore di un’auto."
	}
}

// Keep the reference design revisioned with the site, including its editable cover and copy.
func (s *Website) applyInspectionDesign() {
	for _, page := range s.Pages {
		for i := range page.Sections {
			h := &page.Sections[i]
			if page.Slug != "home" || h.ID != "home-hero" || h.Type != "hero" {
				continue
			}
			s.Data["chiavariInspection"] = raw(1)
			for key, value := range map[string]string{"factLayout": "contact", "action": "Scopri i servizi", "target": "services"} {
				if _, exists := h.Content[key]; !exists {
					h.Content[key] = value
				}
			}
			if len(h.Media) > 0 && h.Media[0].Asset == "lobby-officina.jpg" {
				h.Media[0].Asset = "chiavari-inspection.jpg"
				if h.Media[0].Caption == "Sul ponte." {
					h.Media[0].Caption = "Manutenzione, diagnosi e riparazioni con trasparenza e professionalità."
				}
				if h.Content["presentation"] == "" {
					h.Content["presentation"] = "image"
				}
			}
			return
		}
	}
}

func generator(c Config) http.Handler {
	mux := http.NewServeMux()
	mux.Handle("POST /v1/generate", endpoint(func(w http.ResponseWriter, r *http.Request) error {
		var s selection
		if err := decode(r, &s); err != nil {
			return err
		}
		data, ok := recipes.Load(s.Recipe)
		if !ok {
			return problem(404, "unknown recipe version")
		}
		if s.Recipe == recipes.ChiavariTemplate {
			if s.Prompt != "" {
				return problem(422, "Start this Figma template with a project name.")
			}
			site, err := chiavariTemplate(data)
			if err != nil {
				return err
			}
			writeJSON(w, 200, site)
			return nil
		}
		if s.Prompt != "" {
			site, err := generatePrompt(data, s.Prompt)
			if err != nil {
				return err
			}
			writeJSON(w, 200, site)
			return nil
		}
		w.Header().Set("Content-Type", "application/json")
		_, err := w.Write(data)
		return err
	}))
	return serviceAuth(c.GeneratorKey, mux)
}
func renderer(c Config) (http.Handler, error) {
	indexPath := filepath.Join(c.Dist, "index.html")
	marker := []byte(`id="website-document">{}`)
	loadIndex := func() ([]byte, error) {
		index, err := os.ReadFile(indexPath)
		if err != nil {
			return nil, err
		}
		if bytes.Count(index, marker) != 1 {
			return nil, errors.New("missing website document slot")
		}
		return index, nil
	}
	// Validate Dist at startup; re-read per request so Vite rebuild hashes stay live.
	if _, err := loadIndex(); err != nil {
		return nil, err
	}
	c.loadExportPhotos = sync.OnceValues(func() (map[string][]byte, error) {
		return exportPhotos(c.Dist)
	})
	mux := http.NewServeMux()
	mux.Handle("GET /recipe/assets/{file}", http.StripPrefix("/recipe/assets/", http.FileServer(http.Dir(filepath.Join(c.Dist, "assets")))))
	mux.Handle("POST /v1/export/{format}", endpoint(func(w http.ResponseWriter, r *http.Request) error {
		index, err := loadIndex()
		if err != nil {
			return err
		}
		var s Website
		if err := decode(r, &s); err != nil {
			return err
		}
		var a archive
		if r.PathValue("format") != "html" {
			return problem(404, "unknown format")
		}
		if imported(s) {
			a, err = htmlArchive(c, index, s)
		} else if historicalRecipe(s) {
			a, err = legacyHTML(r.Context(), c, index, s)
		} else {
			a, err = nativePackage(c, index, s, true)
		}
		if err != nil {
			return err
		}
		b, err := a.zip()
		if err != nil {
			return err
		}
		w.Header().Set("Content-Type", "application/zip")
		_, err = w.Write(b)
		return err
	}))
	mux.Handle("POST /v1/render", endpoint(func(w http.ResponseWriter, r *http.Request) error {
		index, err := loadIndex()
		if err != nil {
			return err
		}
		var s Website
		if err := decode(r, &s); err != nil {
			return err
		}
		if s.SchemaVersion != 1 || s.Renderer != (Version{"figma-make/alpha", 1}) {
			return problem(422, "unsupported renderer version")
		}
		w.Header().Set("Content-Type", "text/html; charset=utf-8")
		_, err = w.Write(siteHTML(bytes.ReplaceAll(index, []byte(`="./assets/`), []byte(`="/recipe/assets/`)), s))
		return err
	}))
	return serviceAuth(c.RendererKey, mux), nil
}
