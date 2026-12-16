package platform

import (
	"encoding/json"
	"fmt"
	"regexp"
	"slices"
	"strings"
	"sync"
)

var (
	promptRegexCache     sync.Map
	serviceMatcherCache  sync.Map
	promptAutoRe         = regexp.MustCompile(`(?i)\b(auto(?:motive|repair)?|garage|(?:auto)?carrozzeria|officina|autofficina|mechanic|car repair|vehicle repair|meccanica|brakes?|diagnostics?)\b`)
	promptOfferSplitRe   = regexp.MustCompile(`(?i)[.;\n]\s*(?:goal|obiettivo|products|prodotti|credentials|pricing|prezzi):`)
	promptGoalApptRe     = regexp.MustCompile(`(?i)appointment|booking|prenot|appuntamento|fleet|flott`)
	promptGoalCatalogRe  = regexp.MustCompile(`(?i)catalog|prodott|product|ricambi|parts sales`)
	promptGoalQuoteRe    = regexp.MustCompile(`(?i)quote|estimate|preventiv`)
	promptHexRe          = regexp.MustCompile(`#[0-9A-Fa-f]{6}\b`)
	promptVideoRe        = regexp.MustCompile(`(?i)\b(video|filmato)\b`)
)

func compiledRegex(pattern string) *regexp.Regexp {
	if v, ok := promptRegexCache.Load(pattern); ok {
		return v.(*regexp.Regexp)
	}
	re := regexp.MustCompile(pattern)
	actual, _ := promptRegexCache.LoadOrStore(pattern, re)
	return actual.(*regexp.Regexp)
}

func serviceMatcher(pattern string) *regexp.Regexp {
	if v, ok := serviceMatcherCache.Load(pattern); ok {
		return v.(*regexp.Regexp)
	}
	re := regexp.MustCompile("(?i)\\b(?:" + pattern + ")\\b")
	actual, _ := serviceMatcherCache.LoadOrStore(pattern, re)
	return actual.(*regexp.Regexp)
}

func capture(pattern, text string) string {
	match := compiledRegex(pattern).FindStringSubmatch(text)
	if len(match) < 2 {
		return ""
	}
	return strings.Trim(strings.TrimSpace(match[1]), " .,\"“”")
}
func fact(prompt, labels string) string {
	return capture("(?im)(?:^|[.;\\n])\\s*(?:"+labels+")\\s*:\\s*([^;\\n]+?)(?:\\.\\s|[;\\n]|$)", prompt)
}
func businessName(prompt string) string {
	if s := fact(prompt, "business name|name|nome"); s != "" {
		return s
	}
	if s := capture(`(?i)(?:named|called|for|per)\s+["“]([^"”\n]+)`, prompt); s != "" {
		return s
	}
	if s := capture(`(?i:named|called|for|per)\s+([A-ZÀ-Ý][\p{L}0-9&'-]*(?:\s+[A-ZÀ-Ý][\p{L}0-9&'-]*){0,6})`, prompt); s != "" {
		return s
	}
	return capture(`\b((?:Officina|Autofficina|Garage|[A-Z][\p{L}'-]+ Auto(?: Repair)?)\s*(?:[A-Z][\p{L}'-]*(?:\s+[A-Z][\p{L}'-]*)*)?)`, prompt)
}
func raw(v any) json.RawMessage { b, _ := json.Marshal(v); return b }
func bodyworkCards() []map[string]string {
	return []map[string]string{
		{"id": "lamiera", "name": "Riparazione lamiera", "short": "Urti e deformazioni dei pannelli", "description": "Indica la zona interessata e se portiere o cofano si aprono normalmente. Una foto d’insieme aiuta a valutare il danno.", "img": "controllo-impianto-elettrico-01.jpg"},
		{"id": "verniciatura", "name": "Verniciatura", "short": "Graffi, colore e finitura", "description": "Descrivi la profondità del graffio e il numero di pannelli coinvolti. Fotografa la superficie alla luce naturale.", "img": "officina.jpg"},
		{"id": "pdr", "name": "Piccole ammaccature", "short": "Segni da grandine o da parcheggio", "description": "Una foto in luce radente può mostrare la profondità del bollo. La tecnica adatta dipende dalle condizioni della vernice.", "img": "controllo-auto-officina.jpg"},
		{"id": "cristalli", "name": "Cristalli auto", "short": "Scheggiature e crepe del vetro", "description": "Segnala posizione e dimensione della scheggiatura. La possibilità di riparazione va verificata sul veicolo.", "img": "lobby-officina.jpg"},
	}
}

func generatePrompt(seed []byte, prompt string) (Website, error) {
	return generateEdition(seed, prompt, 2)
}

func generateEdition(seed []byte, prompt string, edition int) (Website, error) {
	var s Website
	if err := json.Unmarshal(seed, &s); err != nil {
		return s, err
	}
	if len(strings.TrimSpace(prompt)) < 12 || len(prompt) > 5000 || !promptAutoRe.MatchString(prompt) {
		return s, problem(422, "Describe an automotive repair business. This recipe supports workshops and mechanics.")
	}
	name := businessName(prompt)
	city := fact(prompt, "city|città")
	if city == "" {
		city = capture(`\b(?:in|a)\s+([A-ZÀ-Ý][\p{L}'-]*(?:\s+[A-ZÀ-Ý][\p{L}'-]*)*)`, prompt)
	}
	var shop map[string]any
	json.Unmarshal(s.Data["shop"], &shop)
	for k := range shop {
		shop[k] = ""
	}
	shop["lat"] = nil
	shop["lng"] = nil
	shop["hours"] = []any{}
	shop["name"] = name
	shop["city"] = city
	shop["address"] = fact(prompt, "address|indirizzo")
	shop["legalName"] = fact(prompt, "legal name|ragione sociale")
	shop["phone"] = capture(`(\+\d{1,3}[\d ()-]{5,18}\d)`, prompt)
	if phone := fact(prompt, "phone|telefono"); phone != "" {
		shop["phone"] = phone
	}
	shop["phoneDisplay"] = shop["phone"]
	shop["email"] = capture(`([\w.+-]+@[\w.-]+\.[A-Za-z]{2,})`, prompt)
	shop["piva"] = fact(prompt, "vat|p\\.?iva")
	s.Data["shop"] = raw(shop)
	s.Data["generated"] = raw(true)
	s.Data["areas"] = raw([]string{})
	s.Data["faq"] = raw([]any{})
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	aliases := map[string]string{"tagliando": "servicing|maintenance|manutenzione", "freni": "brakes?|braking", "diagnosi": "diagnostics?", "gomme": "tires?|tyres?|pneumatici", "olio": "oil changes?", "clima": "air conditioning", "elettrico": "electrical", "revisione": "inspections?"}
	offer := fact(prompt, "services|servizi")
	if offer == "" {
		offer = capture(`(?i)\boffering\s+([^.;\n]+)`, prompt)
	}
	if offer == "" {
		offer = promptOfferSplitRe.Split(prompt, 2)[0]
	}
	matched := map[string]*regexp.Regexp{}
	selected := []map[string]string{}
	for _, card := range cards {
		pattern := regexp.QuoteMeta(card["id"])
		if alias := aliases[card["id"]]; alias != "" {
			pattern += "|" + alias
		}
		matcher := serviceMatcher(pattern)
		if matcher.MatchString(offer) {
			matched[card["id"]] = matcher
			selected = append(selected, card)
		}
	}
	// Named services outside the starter catalog retain the owner's terminology.
	if supplied := fact(prompt, "services|servizi"); supplied != "" {
		for _, name := range strings.Split(supplied, ",") {
			name = strings.TrimSpace(name)
			known := false
			for _, matcher := range matched {
				if matcher.MatchString(name) {
					known = true
					break
				}
			}
			if known || name == "" {
				continue
			}
			if len(name) > 100 || len(selected) >= 32 {
				return s, problem(422, "Keep the catalog to 32 short item names.")
			}
			selected = append(selected, map[string]string{"id": fmt.Sprintf("servizio-%d", len(selected)+1), "name": name, "short": "Informazioni e disponibilità su richiesta", "description": "Per valutare " + name + ", indica il veicolo e descrivi l’intervento richiesto.", "img": "officina.jpg"})
		}
	}
	bodywork := strings.Contains(strings.ToLower(prompt), "carrozzeria")
	kind := "Officina"
	if bodywork {
		kind = "Carrozzeria"
	}
	explicitServices := len(selected) > 0
	if len(selected) == 0 {
		selected = cards[:min(4, len(cards))]
		if bodywork {
			selected = bodyworkCards()
		}
	}
	for _, card := range selected {
		if card["id"] == "olio" {
			card["short"] = "Tipo e quantità di olio per il veicolo"
		}
		switch card["id"] {
		case "tagliando":
			card["description"] = "Consulta il piano di manutenzione del veicolo per individuare i controlli previsti per età e chilometraggio."
		case "freni":
			card["description"] = "Rumore in frenata o vibrazioni al pedale? Annota quando compaiono e se riguardano una ruota in particolare. Chiedi una valutazione di pastiglie, dischi e liquido prima di concordare il lavoro."
		case "diagnosi":
			card["description"] = "Una spia non identifica da sola il componente da sostituire. Porta una foto del quadro, indica quando compare il segnale e chiedi quali verifiche possono chiarirne la causa."
		case "olio":
			card["description"] = "Prepara modello, motorizzazione e chilometraggio. Confronta la specifica indicata nel libretto con quella proposta e verifica se il cambio del filtro è incluso."
		case "gomme":
			card["description"] = "Leggi la misura sul fianco dello pneumatico e segnala usura irregolare o vibrazioni. Chiedi quali controlli, montaggio ed equilibratura comprende la proposta."
		case "clima":
			card["description"] = "Se l’aria raffredda poco, indica da quanto tempo succede e in quali condizioni. Chiedi di distinguere la ricerca del guasto dalla ricarica del circuito."
		case "elettrico":
			card["description"] = "Specifica se il difetto riguarda avviamento, luci o accessori e se compare a caldo o a freddo. Queste informazioni aiutano a scegliere le verifiche iniziali."
		case "revisione":
			card["description"] = "Controlla sul documento del veicolo la data dell’ultima revisione. Chiedi quali verifiche preliminari sono utili e quali documenti portare all’appuntamento."
		}
	}
	s.Data["services"] = raw(selected)
	s.Data["compositionVersion"] = raw(2)
	s.Pages = slices.DeleteFunc(s.Pages, func(p Page) bool {
		return !slices.Contains([]string{"home", "services", "service-detail", "estimate"}, p.Slug)
	})
	home := &s.Pages[0]
	// Without coordinates, the area section carries the location and contact facts.
	home.Sections = slices.DeleteFunc(home.Sections, func(b Section) bool { return b.Type == "map" })
	for i := range home.Sections {
		b := &home.Sections[i]
		switch b.Type {
		case "hero":
			b.Content["title"] = name
			if name == "" {
				b.Content["title"] = kind
			}
			b.Content["eyebrow"] = kind
			if city != "" {
				b.Content["eyebrow"] += " · " + city
			}
			if title := fact(prompt, "headline|titolo"); title != "" {
				b.Content["title"] = title
			}
			b.Media[0].Caption = "Sala d’attesa affacciata sulla zona di lavoro"
			b.Media[1] = Media{ID: "workshop", Asset: "controllo-auto-officina.jpg", Caption: "Due meccanici osservano il vano motore"}
			b.Media[2].Caption = "Veicolo sul ponte sollevatore"
			b.Behaviors = []string{"carousel"}
		case "hours":
			b.Content = map[string]string{"eyebrow": "L’officina racconta", "title": "Prima di decidere, conosci le opzioni.", "body": "Esplora gli interventi, descrivi il problema e raccogli le domande da fare in officina."}
			b.Media = []Media{{Asset: "lobby-officina.jpg", Caption: "Immagine illustrativa dell’ambiente di lavoro"}}
			b.Behaviors = []string{}
		case "services":
			b.Content["title"] = "Gli interventi da valutare"
			b.Content["eyebrow"] = "Esempi di servizi · disponibilità da confermare"
		case "process":
			b.Content = map[string]string{"title": "Dal primo segno al preventivo", "eyebrow": "Come prepararsi"}
			b.Items = []Entry{{"Descrivi il problema", "Annota quando è comparso e quale parte dell’auto è interessata."}, {"Raccogli i dettagli", "Prepara marca, modello e fotografie del veicolo per il confronto con l’officina."}, {"Valuta la proposta", "Chiedi quali lavorazioni sono previste, quali alternative ci sono e quando concordare l’appuntamento."}}
		case "gallery":
			b.Content = map[string]string{"title": "Dentro l’officina", "body": "Immagini illustrative di ambienti, strumenti e lavorazioni."}
			b.Media[1] = Media{Asset: "officina.jpg", Caption: "Vista illustrativa della zona di lavoro"}
		case "area":
			b.Content = map[string]string{"eyebrow": "Dove trovarci", "title": "Sede e zona di intervento", "body": "Prima di partire, verifica con l’officina l’indirizzo, gli orari e la disponibilità per il tuo intervento."}
			b.Behaviors = []string{}
		case "faq":
			b.Content["title"] = "Prima di portare l’auto"
			b.Items = []Entry{{"Cosa serve per preparare un preventivo?", "Marca e modello, una descrizione e la posizione del danno sono un buon punto di partenza."}, {"Una fotografia basta per valutare il danno?", "Una foto aiuta a descriverlo. Per stabilire tempi, costi e tecnica può essere necessario vedere il veicolo."}, {"Come posso confrontare due proposte?", "Verifica quali ricambi, materiali e ore di lavorazione comprende ciascun preventivo."}}
		case "reviews":
			b.Content = map[string]string{"eyebrow": "Esperienze dei clienti", "title": "Recensioni", "body": "Non ci sono ancora testimonianze verificate da mostrare."}
			b.Behaviors = []string{}
		case "booking":
			b.Content = map[string]string{"eyebrow": "Il prossimo passo", "title": "Raccontaci cosa è successo.", "body": "Raccogli i dettagli del veicolo in una scheda da condividere con l’officina.", "action": "Prepara la richiesta", "target": "estimate"}
			b.Behaviors = []string{"navigate"}
		}
	}
	// Keep the reference composition for an unspecified brief. Explicit goals select
	// an ordered subset of the same authored blocks and preserve their stable IDs.
	journey := ""
	goal := fact(prompt, "goal|obiettivo")
	if goal == "" {
		goal = prompt
	}
	switch {
	case promptGoalApptRe.MatchString(goal):
		journey = "appointment"
	case promptGoalCatalogRe.MatchString(goal):
		journey = "catalog"
	case promptGoalQuoteRe.MatchString(goal):
		journey = "estimate"
	}
	products := fact(prompt, "products|prodotti")
	if products != "" {
		if journey == "" {
			journey = "catalog"
		}
		if !explicitServices && fact(prompt, "services|servizi") == "" {
			selected = nil
		}
		for _, entry := range strings.Split(products, ",") {
			name := strings.TrimSpace(entry)
			if name == "" {
				continue
			}
			if len(name) > 100 || len(selected) >= 32 {
				return s, problem(422, "Keep the catalog to 32 short item names.")
			}
			selected = append(selected, map[string]string{"id": fmt.Sprintf("prodotto-%d", len(selected)+1), "name": name, "short": "Disponibilità e compatibilità su richiesta", "description": "Indica il modello e l’anno del veicolo per verificare la compatibilità di " + name + ". Prezzo e disponibilità da confermare.", "img": "officina.jpg"})
		}
		s.Data["services"] = raw(selected)
		s.Data["productCatalog"] = raw(true)
	}
	if journey != "" {
		byType := map[string]Section{}
		for _, b := range home.Sections {
			byType[b.Type] = b
		}
		ordered := []Section{}
		for _, typ := range registry.Journeys[journey] {
			b := byType[typ]
			switch typ {
			case "hero":
				if products != "" {
					b.Content["eyebrow"] = "Catalogo automotive"
					if city != "" {
						b.Content["eyebrow"] += " · " + city
					}
					b.Media[0].Caption = "Scegli il prodotto adatto al tuo veicolo."
				}
			case "hours":
				if products != "" {
					b.Content = map[string]string{"eyebrow": "Guida alla scelta", "title": "Parti dal tuo veicolo.", "body": "Tieni a portata di mano marca, modello, anno e versione. Servono per confrontare le proposte e verificare la compatibilità."}
				}
			case "services":
				if explicitServices {
					b.Content["eyebrow"] = "Interventi indicati dall’officina"
				}
				if journey == "appointment" {
					b.Layout["mode"] = "two-column"
				}
				if products != "" {
					b.Content["title"] = "Catalogo e disponibilità"
					b.Content["eyebrow"] = "Prodotti e richieste"
				}
			case "process":
				if journey == "appointment" {
					b.Content["title"] = "Prepara la visita in officina"
					b.Items = []Entry{{"Indica il veicolo", "Prepara marca, modello e chilometraggio."}, {"Scegli l’intervento", "Indica il controllo richiesto e i sintomi osservati."}, {"Concorda la visita", "Proponi una fascia oraria e attendi la conferma dell’officina."}}
				}
			case "booking":
				if journey == "appointment" {
					b.Content["title"] = "Organizza la tua visita."
					b.Content["action"] = "Prepara la richiesta"
					b.Content["body"] = "Indica il veicolo, il controllo richiesto e quando preferisci portarlo. La disponibilità deve essere confermata."
				}
				if journey == "catalog" {
					b.Content["title"] = "Verifica la compatibilità."
					b.Content["body"] = "Indica il prodotto, il modello e l’anno del veicolo per preparare la richiesta."
				}
			case "faq":
				if journey == "catalog" {
					b.Content["title"] = "Prima di scegliere"
					b.Items = []Entry{{"Come verifico la compatibilità?", "Indica modello, anno e versione del veicolo."}, {"Il prodotto è disponibile?", "La disponibilità e il prezzo devono essere confermati prima di effettuare un ordine."}}
				}
			}
			ordered = append(ordered, b)
		}
		home.Sections = ordered
	}
	// Authored business facts apply to any journey, including the default one.
	for _, f := range registry.FactSections {
		value := fact(prompt, f.Labels)
		if value == "" {
			continue
		}
		section := Section{ID: "home-" + f.Key, Type: f.Type, Variant: "section", Layout: map[string]string{"mode": "original"}, Content: map[string]string{"title": f.Title, "body": value}, Media: []Media{}, Behaviors: []string{}}
		if i := slices.IndexFunc(home.Sections, func(b Section) bool { return b.ID == section.ID }); i >= 0 {
			home.Sections[i] = section
			continue
		}
		i := slices.IndexFunc(home.Sections, func(b Section) bool { return b.Type == "booking" })
		if i < 0 {
			i = len(home.Sections)
		}
		home.Sections = slices.Insert(home.Sections, i, section)
	}
	if coords := fact(prompt, "coordinates|coordinate"); coords != "" {
		pair := strings.Split(coords, ",")
		m := locationSection("home-map")
		if len(pair) != 2 {
			return s, problem(422, "Enter coordinates as latitude, longitude.")
		}
		for i, key := range []string{"lat", "lng"} {
			v := strings.TrimSpace(pair[i])
			if v == "" || !locationValue(key, v) {
				return s, problem(422, "Location coordinates are outside the supported range.")
			}
			m.Content[key] = v
		}
		j := slices.IndexFunc(home.Sections, func(b Section) bool { return b.Type == "area" })
		home.Sections = slices.Insert(home.Sections, j+1, m)
	}
	if c := capture(`(#[0-9A-Fa-f]{6})\b`, prompt); c != "" {
		s.Theme["color-accent"] = c
	}
	s.Data["pageRoutes"] = raw(1)
	for i := range s.Pages {
		p := &s.Pages[i]
		p.Title = map[string]string{"home": "Home", "services": "Servizi", "estimate": "Contatti e preventivo", "service-detail": "Dettaglio"}[p.Slug]
		if p.Slug == "services" && products != "" {
			p.Title = "Catalogo"
		}
	}
	home.Sections[0].Content["presentation"] = "slideshow"
	add := func(slug, title string, b Section) {
		b.ID = slug + "-content"
		b.Variant = "section"
		s.Pages = append(s.Pages, Page{Slug: slug, Title: title, Sections: []Section{b}})
	}
	text := func(slug, title, heading, body string) {
		add(slug, title, Section{Type: "text", Layout: map[string]string{"mode": "original"}, Content: map[string]string{"title": heading, "body": body}})
	}
	names := []string{}
	for _, card := range selected {
		names = append(names, card["name"])
	}
	intro := "Questa guida"
	if name != "" {
		intro += " di " + name
	}
	text("about", "Chi siamo", "Orientarsi prima di scegliere", intro+" raccoglie informazioni su "+strings.Join(names, ", ")+". Indica marca, modello e ciò che ti serve per confrontare le opzioni. Disponibilità e tempi vanno concordati direttamente.")
	for _, b := range home.Sections {
		switch b.Type {
		case "gallery":
			add("gallery", "Galleria", b)
		case "faq":
			add("faq", "Domande frequenti", b)
		case "reviews":
			add("reviews", "Recensioni", b)
		}
	}
	if !slices.ContainsFunc(s.Pages, func(p Page) bool { return p.Slug == "reviews" }) && products == "" {
		text("reviews", "Recensioni", "Esperienze dei clienti", "Non sono disponibili testimonianze verificate. Prima di scegliere, chiedi quali controlli comprende la proposta e come saranno concordati eventuali lavori aggiuntivi.")
	}
	text("privacy", "Privacy", "Informativa privacy in bozza", "Questa bozza richiede la conferma del titolare, dei contatti, delle finalità, dei tempi di conservazione e delle modalità per esercitare i diritti. Per le richieste di prova utilizza solo dati di esempio.")
	text("cookies", "Cookie", "Preferenze e servizi esterni", "Bozza da verificare. Il sito può ricordare la preferenza espressa su questo dispositivo. Se viene attivata la cartografia stradale, il browser contatta il fornitore delle mappe.")
	text("terms", "Note legali", "Condizioni da confermare", "Bozza da completare con i dati legali del titolare. Una richiesta di informazioni non conferma una prenotazione, un prezzo o la disponibilità di un prodotto.")
	completePresentation(&s, prompt, journey, names, edition)
	if edition >= 2 {
		if strings.EqualFold(fact(prompt, "ui kit"), "panorama") {
			if err := applyPanorama(&s, prompt); err != nil {
				return s, err
			}
		}
		s.prepareWorkshopSections()
		sections := s.Pages[0].Sections
		slices.SortStableFunc(sections, func(a, b Section) int { return homeRank(a) - homeRank(b) })
	}
	return s, nil
}

func applyPanorama(s *Website, prompt string) error {
	s.Theme["ab-composition"] = "panorama"
	s.Theme["ab-action-radius"] = "2rem"
	s.Theme["font-display"] = "system-ui, sans-serif"
	home := &s.Pages[0]
	for index, key := range registry.HomeOrder {
		if key == "header" || key == "footer" {
			continue
		}
		if !slices.ContainsFunc(home.Sections, func(b Section) bool { return homeRank(b) == index }) {
			if err := s.change(Edit{Operation: "add", Page: "home", Value: key, Key: "home-kit-" + key}); err != nil {
				return err
			}
		}
	}
	for i := range home.Sections {
		b := &home.Sections[i]
		switch b.Type {
		case "hero":
			b.Layout["mode"] = "marketing"
			b.Content["presentation"] = "image"
			b.Content["heroLead"] = "eyebrow"
			if text := fact(prompt, "eyebrow"); text != "" {
				b.Content["eyebrow"] = text
			}
			if text := fact(prompt, "subtitle"); text != "" {
				b.Content["body"] = text
			}
			b.Media = []Media{{Asset: "panorama-coast.jpg", Caption: "Una coupé gialla sulla strada costiera"}}
		case "partner-logos":
			b.Content["title"] = "Marchi trattati"
			b.Content["brands"] = strings.ReplaceAll(fact(prompt, "brands|marchi"), ",", "\n")
			b.Hidden = strings.TrimSpace(b.Content["brands"]) == "" && len(b.Media) == 0
		case "reviews":
			if b.Content["body"] == "Non ci sono ancora testimonianze verificate da mostrare." {
				b.Content["title"] = "L’officina raccontata da chi guida"
				b.Content["eyebrow"] = "Recensioni"
				b.Content["body"] = "Esempi illustrativi di esperienze in officina."
			}
		case "gallery":
			b.Media = []Media{{Asset: "panorama-lift.jpg", Caption: "Controllo del sottoscocca sul ponte"}, {Asset: "panorama-consultation.jpg", Caption: "Accettazione del veicolo in officina"}, {Asset: "panorama-coast.jpg", Caption: "Su strada dopo la consegna"}}
		}
	}
	return nil
}

func homeRank(b Section) int {
	key := b.Purpose
	if key == "" {
		switch b.ID {
		case "home-benefits":
			key = "benefit"
		case "home-trust":
			key = "proof"
		default:
			key = b.Type
		}
	}
	if rank := slices.Index(registry.HomeOrder, key); rank >= 0 {
		return rank
	}
	return len(registry.HomeOrder)
}

func completePresentation(s *Website, prompt, journey string, names []string, edition int) {
	s.Data["designEdition"] = raw(edition)
	if s.premium() {
		for key, spec := range registry.PremiumTokens {
			s.Theme[key] = spec.Values[0]
		}
	}
	if !promptHexRe.MatchString(prompt) {
		s.Theme["color-accent"] = "#24594e"
	}
	s.Theme["color-bg"] = "#f8f7f2"
	s.Theme["color-ink"] = "#182e2a"
	s.Theme["color-border"] = "#d6dbd0"
	var shop map[string]any
	json.Unmarshal(s.Data["shop"], &shop)
	shop["sampleHours"] = "Lun–ven 09:00–13:00 e 14:00–18:00 · Sab 09:00–12:00 · Dom chiuso"
	shop["openingHours"] = fact(prompt, "opening hours|hours|orari")
	shop["tagline"] = fact(prompt, "summary|descrizione")
	if shop["tagline"] == "" {
		shop["tagline"] = "Informazioni e contatti per preparare la tua visita in officina."
	}
	for i := range s.SharedSections {
		switch s.SharedSections[i].Type {
		case "header":
			s.SharedSections[i].Style = map[string]string{"menu": "pills", "headerPosition": "sticky", "language": "visible"}
		case "footer":
			s.SharedSections[i].Style = map[string]string{"footerLayout": "editorial"}
		}
	}
	s.Data["shop"] = raw(shop)
	offers := strings.Join(names, ", ")
	home := &s.Pages[0]
	for i := range home.Sections {
		b := &home.Sections[i]
		switch b.Type {
		case "hero":
			b.Content["body"] = "Un rumore nuovo o una spia accesa? Descrivi cosa succede alla tua auto e prepara la richiesta per il prossimo controllo."
			b.Content["action"] = "Prepara la richiesta"
			b.Content["target"] = "estimate"
			if journey == "catalog" {
				b.Content["body"] = "Confronta le proposte per il tuo veicolo. Indica modello e anno per chiedere compatibilità, prezzo e disponibilità."
				b.Content["action"] = "Esplora il catalogo"
				b.Content["target"] = "services"
			}
			if journey == "appointment" {
				b.Content["body"] = "Scegli il controllo per la tua auto e proponi una fascia oraria. L’officina dovrà confermare la visita."
				b.Content["action"] = "Richiedi una visita"
			}
			b.Content["eyebrowStyle"] = "plain"
			b.Layout["mode"] = "marketing"
			if journey == "appointment" {
				b.Layout["mode"] = "split"
			}
			b.Media[0] = Media{ID: "lift", Asset: "workshop-lift.jpg", Caption: "Immagine illustrativa di un veicolo sul ponte"}
			b.Media[1] = Media{ID: "consultation", Asset: "workshop-consultation.jpg", Caption: "Immagine illustrativa di una consulenza in officina"}
			b.Media[2] = Media{ID: "tools", Asset: "workshop-tools.jpg", Caption: "Immagine illustrativa degli attrezzi di officina"}
			b.Content["secondary"] = "Scopri i servizi"
			b.Content["trust"] = "Prima della visita · Veicolo, sintomi e richiesta"
			if supplied := fact(prompt, "trust strip"); supplied != "" {
				b.Content["trust"] = supplied
			}
			b.Content["info"] = strings.Trim(strings.Join([]string{fmt.Sprint(shop["address"]), fmt.Sprint(shop["city"])}, " · "), " ·")
			b.Content["partners"] = ""
			b.Content["rating"] = ""
			b.Content["clip"] = "headlight"
			b.Style = map[string]string{"scale": "display", "placement": "bottom", "button": "rounded"}
			if s.premium() {
				delete(b.Style, "scale")
				delete(b.Style, "button")
			}
			if promptVideoRe.MatchString(prompt) {
				b.Content["presentation"] = "video"
			}
		case "services":
			b.Style = map[string]string{"cardMedia": "photo", "cards": "soft"}
			if s.premium() {
				delete(b.Style, "cards")
			}
			if journey != "appointment" {
				b.Layout["mode"] = "gallery-grid"
			}
			b.Style["cardSymbol"] = "arrow"
			if journey != "catalog" {
				b.Content["title"] = "Servizi per la tua auto"
			}
		case "process":
			if s.premium() {
				b.Layout["mode"] = "timeline"
			}
		case "faq":
			b.Content["eyebrow"] = "Domande frequenti"
		case "gallery":
			b.Content["eyebrow"] = "Galleria"
			if s.premium() {
				b.Layout["mode"] = "spread"
			}
		case "map":
			b.Style = map[string]string{"mapFrame": "split"}
			b.Content["zoom"] = "16"
			b.Content["provider"] = "osm"
		}
	}
	makeText := func(id, title, body string) Section {
		return Section{ID: id, Type: "text", Variant: "section", Layout: map[string]string{"mode": "original"}, Content: map[string]string{"title": title, "body": body}, Media: []Media{}, Behaviors: []string{}}
	}
	when := slices.IndexFunc(home.Sections, func(b Section) bool { return b.Type == "process" || b.Type == "faq" })
	if when < 0 {
		when = max(1, len(home.Sections)-1)
	}
	if journey != "" {
		guide := makeText("home-estimate-guide", "Cosa chiedere prima di decidere", "Una proposta confrontabile distingue diagnosi, ricambi e manodopera. Chiedi quali voci sono comprese e come verranno autorizzati eventuali interventi aggiuntivi.")
		if journey == "catalog" {
			guide.Content["title"] = "Verifica prima di ordinare"
			guide.Content["body"] = "Confronta codice ricambio, versione del veicolo e condizioni di montaggio. Chiedi conferma scritta su compatibilità e disponibilità prima dell’acquisto."
		}
		home.Sections = slices.Insert(home.Sections, when, guide)
		if !slices.ContainsFunc(home.Sections, func(b Section) bool { return b.ID == "home-benefits" }) {
			preset := registry.Presets["benefit"]
			benefit := makeText("home-benefits", preset.Title, preset.Body)
			if journey == "catalog" {
				benefit.Content["title"] = "Confronta a parità di condizioni"
				benefit.Content["body"] = "Tieni insieme modello, versione e specifiche delle proposte. Così puoi distinguere il prezzo del prodotto dai costi di montaggio e chiedere ciò che manca."
			}
			home.Sections = slices.Insert(home.Sections, min(2, len(home.Sections)), benefit)
		}
	}
	access := makeText("accessibility-content", "Usare questo sito", "Puoi seguire i link e aprire le domande frequenti con la tastiera. Le indicazioni stradali sono disponibili anche tramite un link indipendente dalla mappa.")
	s.Pages = append(s.Pages, Page{Slug: "accessibility", Title: "Accessibilità", Sections: []Section{access}})
	type intro struct{ heading, body, photo string }
	intros := map[string]intro{
		"about":         {"Prima di entrare in officina", "Conoscere le opzioni aiuta a descrivere meglio il problema. Qui trovi una guida agli interventi e alle informazioni da portare con te.", "controllo-impianto-elettrico-01.jpg"},
		"gallery":       {"Un’occhiata al lavoro", "Immagini illustrative di strumenti, ambienti e lavorazioni: una guida visiva per riconoscere le diverse fasi dell’intervento.", "controllo-auto-officina.jpg"},
		"privacy":       {"Privacy e contatti", "Consulta la bozza sul trattamento dei dati prima di compilare il modulo.", ""},
		"cookies":       {"Preferenze del browser", "Scopri quali preferenze possono essere salvate sul dispositivo e quando la mappa contatta un servizio esterno.", ""},
		"terms":         {"Informazioni legali", "Consulta lo stato delle informazioni sul titolare e delle condizioni per le richieste.", ""},
		"accessibility": {"Navigare con la tastiera", "Trova le indicazioni per usare la galleria, aprire le risposte e raggiungere la posizione dell’officina.", ""},
		"faq":           {"Prima della visita", "Dalle informazioni sul veicolo ai dettagli del preventivo: le risposte per preparare la tua richiesta.", ""},
		"reviews":       {"Le esperienze dei clienti", "Consulta le testimonianze disponibili e prepara le tue domande per l’officina.", ""},
		"services":      {"Scegli il tuo intervento", "Esplora " + offers + ". Ogni scheda ti aiuta a descrivere il veicolo e a chiedere una valutazione.", "diagnosi-1.jpg"},
		"estimate":      {"Parliamo della tua auto", "Indica marca, modello e il motivo della richiesta. Prezzo, disponibilità e tempi richiedono conferma dall’officina.", ""},
	}
	if journey == "catalog" {
		intros["services"] = intro{"Trova il prodotto per il tuo veicolo", "Consulta " + offers + ". Controlla le specifiche e chiedi la disponibilità della proposta più adatta.", "officina.jpg"}
	}
	for i := range s.Pages {
		p := &s.Pages[i]
		if p.Slug == "home" || p.Slug == "service-detail" {
			continue
		}
		v, ok := intros[p.Slug]
		if !ok {
			v = intro{p.Title, "Informazioni da consultare prima di inviare una richiesta.", ""}
		}
		b := makeText(p.Slug+"-intro", v.heading, v.body)
		b.Variant = "introduction"
		if p.Slug == "about" {
			b.Style = map[string]string{"scale": "large", "width": "wide"}
		}
		if p.Slug == "faq" || p.Slug == "estimate" {
			b.Style = map[string]string{"surface": "mist", "scale": "large"}
		}
		b.Content["eyebrow"] = p.Title
		b.Content["eyebrowStyle"] = "plain"
		if v.photo != "" {
			b.Media = []Media{{Asset: v.photo, Caption: "Immagine illustrativa dell’officina"}}
		}
		p.Sections = slices.Insert(p.Sections, 0, b)
		if p.Slug == "about" {
			p.Sections = append(p.Sections, makeText("about-preparation", "Porta con te", "Annota quando si presenta il sintomo, la velocità e le condizioni della strada. Una foto del quadro strumenti o un breve elenco delle domande aiuta il confronto."))
		}
		if p.Slug != "estimate" {
			next := makeText(p.Slug+"-next", "Hai una domanda sul tuo veicolo?", "")
			next.Variant = "next"
			next.Content["action"] = "Prepara la richiesta"
			next.Content["target"] = "estimate"
			p.Sections = append(p.Sections, next)
		}
	}
	if !s.premium() {
		return
	}
	// Keep edition 2 generated photography within the redistributable recipe collection.
	photos := workshopPhotos
	captions := []string{"Tecnico al banco di lavoro · immagine illustrativa", "Controllo della batteria · immagine illustrativa", "Lavorazione del disco freno · immagine illustrativa", "Attrezzatura per la manutenzione · immagine illustrativa", "Attrezzatura per pneumatici · immagine illustrativa"}
	for pi := range s.Pages {
		for bi := range s.Pages[pi].Sections {
			b := &s.Pages[pi].Sections[bi]
			for mi := range b.Media {
				at := mi % len(photos)
				if pi > 0 {
					at = (pi + mi) % len(photos)
				}
				b.Media[mi].Asset = photos[at]
				b.Media[mi].Caption = captions[at]
			}
			if b.Type == "hero" {
				b.Content["clip"] = "workshop-meter"
			}
		}
	}
	var catalog []map[string]string
	if json.Unmarshal(s.Data["services"], &catalog) == nil {
		for i, c := range catalog {
			c["img"] = servicePhoto(c["id"], i)
		}
		if strings.EqualFold(fact(prompt, "composition"), "editorial") && journey == "estimate" {
			s.Theme["ab-composition"] = "editorial"
			s.Theme["ab-heading-size"] = "clamp(2.5rem,4.5vw,4.6rem)"
			photos := map[string]string{"tagliando": "engine", "freni": "brakes", "gomme": "alignment", "diagnosi": "meter", "clima": "vent", "olio": "oil"}
			for _, card := range catalog {
				if name := photos[card["id"]]; name != "" {
					card["img"] = "atelier-" + name + ".jpg"
				}
			}
			for pi := range s.Pages {
				for bi := range s.Pages[pi].Sections {
					b := &s.Pages[pi].Sections[bi]
					switch b.Type {
					case "hero":
						b.Layout["mode"] = "split"
						b.Content["presentation"] = "image"
						b.Media = []Media{{Asset: "atelier-bay.jpg", Caption: "Auto sul ponte per il controllo dell’assetto"}}
					case "gallery":
						b.Layout["mode"] = "original"
						b.Media = []Media{
							{Asset: "atelier-lift.jpg", Caption: "Il sollevatore nella zona di lavoro"},
							{Asset: "atelier-bench.jpg", Caption: "Lavorazione di un pezzo al banco"},
							{Asset: "atelier-sockets.jpg", Caption: "Cricchetto e bussole intercambiabili"},
						}
					}
				}
			}
		}
		s.Data["services"] = raw(catalog)
	}
}

var workshopPhotos = []string{"atelier-bench.jpg", "atelier-meter.jpg", "atelier-brakes.jpg", "atelier-engine.jpg", "atelier-tyres.jpg"}

func servicePhoto(id string, index int) string {
	switch id {
	case "freni":
		return workshopPhotos[2]
	case "gomme":
		return workshopPhotos[4]
	case "diagnosi", "elettrico":
		return workshopPhotos[1]
	case "olio":
		return workshopPhotos[3]
	}
	return workshopPhotos[index%len(workshopPhotos)]
}
