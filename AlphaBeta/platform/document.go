package platform

import (
	"encoding/json"
	"math"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"unicode"
)

type Version struct {
	ID      string `json:"id"`
	Version int    `json:"version"`
}
type Media struct {
	Kind     string `json:"kind,omitempty"`
	ID       string `json:"id,omitempty"`
	Asset    string `json:"asset"`
	Caption  string `json:"caption"`
	Partner  string `json:"partner,omitempty"`
	Original string `json:"original,omitempty"`
}
type Entry struct {
	Title string `json:"title"`
	Body  string `json:"body"`
}
type Section struct {
	Cards     []map[string]string `json:"cards,omitempty"`
	Placement string              `json:"placement,omitempty"`
	Purpose   string              `json:"purpose,omitempty"`
	Style     map[string]string   `json:"style,omitempty"`
	Items     []Entry             `json:"items,omitempty"`
	Hidden    bool                `json:"hidden,omitempty"`
	ID        string              `json:"id"`
	Type      string              `json:"type"`
	Variant   string              `json:"variant"`
	Layout    map[string]string   `json:"layout"`
	Content   map[string]string   `json:"content"`
	Media     []Media             `json:"media"`
	Behaviors []string            `json:"behaviors"`
}
type Page struct {
	Title    string    `json:"title,omitempty"`
	Slug     string    `json:"slug"`
	Sections []Section `json:"sections"`
}
type Website struct {
	Navigation       []string                   `json:"navigation,omitempty"`
	Brand            map[string]string          `json:"brand,omitempty"`
	AlternatePalette map[string]string          `json:"alternatePalette,omitempty"`
	PublicBase       string                     `json:"publicBase,omitempty"`
	Public           bool                       `json:"public,omitempty"`
	RequestEndpoint  string                     `json:"requestEndpoint,omitempty"`
	PublicID         string                     `json:"siteId,omitempty"`
	OutputVersion    int                        `json:"outputVersion,omitempty"`
	Uploads          map[string]string          `json:"uploads,omitempty"`
	SharedSections   []Section                  `json:"sharedSections"`
	SchemaVersion    int                        `json:"schemaVersion"`
	Recipe           Version                    `json:"recipe"`
	Renderer         Version                    `json:"renderer"`
	Theme            map[string]string          `json:"theme"`
	Pages            []Page                     `json:"pages"`
	Data             map[string]json.RawMessage `json:"data"`
}
type Summary struct {
	ID        string `json:"projectId"`
	Name      string `json:"name"`
	Revision  int    `json:"revision"`
	Published int    `json:"publishedRevision"`
}
type Revision struct {
	Number int    `json:"number"`
	At     string `json:"at"`
	Author string `json:"author"`
}
type Document struct {
	Summary
	Owner string `json:"ownerId"`
	Website
	History []Revision `json:"history"`
}

type Edit struct {
	Base      int    `json:"baseRevision"`
	Operation string `json:"operation"`
	Page      string `json:"page,omitempty"`
	Section   string `json:"section,omitempty"`
	Key       string `json:"key,omitempty"`
	Value     string `json:"value,omitempty"`
	Index     int    `json:"index,omitempty"`
	Original  string `json:"original,omitempty"`
}

type sectionCapability struct {
	Insertable                              bool
	Media, Items                            string
	Layouts, Fields, Behavior, Destinations []string
	Adapters                                map[string]string
}

type factSection struct{ Key, Type, Labels, Title string }

type designControl struct {
	Kit    string   `json:"kit,omitempty"`
	Label  string   `json:"label"`
	Types  []string `json:"types"`
	Values []string `json:"values"`
}

type sectionPreset struct {
	Label, Family, Title, Body, Type string
	Items                            []Entry
	Reasons                          []string
	Profile                          map[string]string
}

// Prepare editable copies of older text-only sections without changing their authored copy.
func (s Website) prepareWorkshopSection(b *Section) {
	s.preparePanoramaCards(b)
	if s.premium() && b.Type == "text" && b.Purpose == "about-story" {
		if b.Content == nil {
			b.Content = map[string]string{}
		}
		for key, value := range registry.Presets["about-story"].Profile {
			if _, exists := b.Content[key]; !exists {
				b.Content[key] = value
			}
		}
		if len(b.Media) == 0 {
			b.Media = []Media{{Asset: "atelier-bay.jpg", Caption: "Area di lavoro in officina"}, {Asset: "atelier-bench.jpg", Caption: "Banco da lavoro"}, {Asset: "atelier-engine.jpg", Caption: "Dettaglio del motore"}}
		}
		return
	}
	if !s.premium() || string(s.Data["productCatalog"]) == "true" || b.Type != "text" || (b.Purpose != "benefit" && (b.Purpose != "" || b.ID != "home-benefits")) {
		return
	}
	b.Purpose = "benefit"
	if b.Content == nil {
		b.Content = map[string]string{}
	}
	if _, ok := b.Content["eyebrow"]; !ok {
		b.Content["eyebrow"] = "Il nostro metodo"
	}
	if len(b.Media) == 0 {
		b.Media = []Media{{Asset: "atelier-lift.jpg", Caption: "Auto sul ponte sollevatore per un controllo in officina"}}
	}
	if len(b.Items) == 0 {
		for _, reason := range registry.Presets["benefit"].Reasons {
			b.Items = append(b.Items, Entry{Title: reason})
		}
	}
}
func (s Website) prepareWorkshopSections() {
	for _, p := range s.Pages {
		for i := range p.Sections {
			s.prepareWorkshopSection(&p.Sections[i])
		}
	}
	s.prepareServiceSections()
	s.prepareMaintenanceCTA()
}

// Replace the former inline app banner once, preserving later edits, moves and removals.
func (s Website) prepareMaintenanceCTA() {
	if !historicalRecipe(s) || imported(s) || s.studioEdition() || s.Data == nil || string(s.Data["maintenanceCTA"]) == "1" {
		return
	}
	s.Data["maintenanceCTA"] = raw(1)
	const legacyAnswer = "Si prenota tramite la nostra app oppure telefonando."
	const bookingAnswer = "Puoi usare il modulo di preventivo oppure contattare telefonicamente l’officina."
	var faq []map[string]string
	if json.Unmarshal(s.Data["faq"], &faq) == nil {
		for _, item := range faq {
			if item["a"] == legacyAnswer {
				item["a"] = bookingAnswer
				s.Data["faq"] = raw(faq)
			}
		}
	}
	for i := range s.Pages {
		p := &s.Pages[i]
		b := Section{ID: p.Slug + "-maintenance-cta", Type: "booking", Variant: "section", Purpose: "maintenance-cta",
			Layout: map[string]string{"mode": "original"}, Content: map[string]string{
				"eyebrow": "Manutenzione auto", "title": "Pianifica la manutenzione", "body": "Indica il modello, i chilometri e l’intervento che ti serve per richiedere un preventivo all’officina.",
				"action": "Richiedi un preventivo", "target": "estimate",
			}, Media: []Media{}, Behaviors: []string{"navigate"}}
		if p.Slug == "home" {
			for j := range p.Sections {
				old := &p.Sections[j]
				if old.Type == "booking" && old.Purpose == "" && old.Layout["mode"] == "original" && len(old.Content) == 0 {
					old.Content, old.Purpose = b.Content, b.Purpose
				}
			}
		} else if inSet(p.Slug, "services about comune-detail stock") && slices.ContainsFunc(p.Sections, func(section Section) bool { return section.Type == p.Slug }) && !slices.ContainsFunc(p.Sections, func(section Section) bool { return section.Type == "booking" }) {
			p.Sections = append(p.Sections, b)
		}
	}
}

// prepareServiceSections splits the service page into editable sections once: the intro copy and the
// related-services strip. The "action" key marks a page that was already prepared.
func (s Website) prepareServiceSections() {
	if imported(s) {
		return
	}
	catalog, generated := string(s.Data["productCatalog"]) == "true", string(s.Data["generated"]) == "true"
	for i := range s.Pages {
		p := &s.Pages[i]
		at := slices.IndexFunc(p.Sections, func(b Section) bool { return b.Type == "service-detail" && b.Variant != "related" })
		if p.Slug != "service-detail" || at < 0 {
			continue
		}
		intro := &p.Sections[at]
		if intro.Content == nil {
			intro.Content = map[string]string{}
		}
		if _, ok := intro.Content["highlights"]; !ok {
			intro.Content["highlights"], intro.Content["highlightIcons"] = "", ""
		}
		if intro.Content["action"] != "" {
			continue
		}
		eyebrow, related, all, action := "Servizio", "Altri servizi", "Tutti i servizi", "Richiedi Preventivo"
		if catalog {
			eyebrow, related, all = "Catalogo", "Altre proposte", "Catalogo"
		} else if generated {
			eyebrow = "Esempio di intervento"
		}
		if s.studioEdition() {
			eyebrow, related, all, action = "Servizi", "Esplora le altre proposte", "Torna al catalogo", "Richiedi un preventivo"
			if catalog {
				eyebrow = "Catalogo"
			}
		}
		intro.Content["eyebrow"], intro.Content["action"], intro.Content["phoneText"] = eyebrow, action, "Chiama"
		if !generated {
			intro.Content["notice"] = "Nessun lavoro inizia senza la tua approvazione scritta."
		}
		id := "service-detail-related"
		if slices.ContainsFunc(p.Sections, func(b Section) bool { return b.ID == id }) {
			continue
		}
		p.Sections = slices.Insert(p.Sections, at+1, Section{ID: id, Type: "service-detail", Variant: "related", Layout: map[string]string{"mode": "original"}, Content: map[string]string{"title": related, "action": all}, Media: []Media{}, Behaviors: []string{}})
	}
	s.seedServiceCards()
	s.seedServiceTail(generated)
}

// serviceSamples is sample copy per service id: price, time, included list (one per line) and highlights.
// It is written once into each service card, where the owner edits it.
var serviceSamples = map[string][4]string{
	"tagliando":      {"da €129", "circa 2 ore", "Verifica di livelli e tenute\nControllo freni, pneumatici e luci\nVerifica batteria, cinghie e spie\nReset scadenza e scheda dell’intervento", "Controlli di sicurezza · Olio e filtro inclusi · Intervento rapido · Personale qualificato"},
	"freni":          {"da €89", "circa 1,5 ore", "Controllo pastiglie e dischi\nVerifica del liquido freni\nProva su strada\nPreventivo prima di ogni sostituzione", "Pastiglie e dischi controllati · Liquido freni verificato · Prova su strada"},
	"gomme":          {"da €60", "circa 1 ora", "Smontaggio e montaggio dei pneumatici\nEquilibratura delle quattro ruote\nControllo di pressione e valvole\nSmaltimento dei vecchi pneumatici", "Equilibratura inclusa · Pressione controllata · Smaltimento incluso"},
	"diagnosi":       {"da €49", "circa 45 minuti", "Lettura della centralina\nRicerca degli errori memorizzati\nVerifica dei sensori\nEsito spiegato a voce e per iscritto", "Tutte le marche · Esito chiaro per iscritto · Risposta in giornata"},
	"revisione":      {"da €79", "circa 1 ora", "Controllo pre-revisione\nVerifica di luci, freni, gomme e scarico\nPrenotazione della revisione\nAccompagnamento al centro revisioni", "Controllo pre-revisione · Prenotazione inclusa · Tutte le marche"},
	"clima":          {"da €69", "circa 1,5 ore", "Ricarica del gas del climatizzatore\nControllo delle perdite\nSostituzione del filtro abitacolo\nSanificazione dell’impianto", "Ricarica del gas · Sanificazione dell’impianto · Filtro abitacolo controllato"},
	"elettrico":      {"da €59", "circa 2 ore", "Diagnosi dell’impianto elettrico\nControllo di batteria e alternatore\nRiparazione di cablaggi e connettori\nVerifica finale", "Diagnosi dell’impianto · Batteria e alternatore · Riparazione dei cablaggi"},
	"olio":           {"da €79", "circa 45 minuti", "Olio motore certificato\nSostituzione del filtro olio\nControllo dei livelli\nAzzeramento della spia di servizio", "Olio certificato · Filtro incluso · Spia di servizio azzerata"},
	"lamiera":        {"su preventivo", "2-5 giorni", "Valutazione del danno\nRiparazione dei pannelli\nPreparazione alla verniciatura\nControllo finale", "Preventivo da foto · Riparazione dei pannelli · Controllo finale"},
	"verniciatura":   {"su preventivo", "2-4 giorni", "Preparazione della superficie\nRiproduzione del colore\nVerniciatura e lucidatura\nControllo finale", "Colore riprodotto · Superficie preparata · Finitura lucidata"},
	"pdr":            {"da €60", "circa 2 ore", "Valutazione delle ammaccature\nRiparazione senza verniciatura\nControllo in luce radente", "Senza verniciatura · Vernice originale · Pronto in giornata"},
	"cristalli":      {"da €40", "circa 1 ora", "Valutazione della scheggiatura\nRiparazione o sostituzione del cristallo\nPulizia dell’abitacolo", "Riparazione delle scheggiature · Sostituzione dei cristalli · Abitacolo pulito"},
	"batteria":       {"da €25", "circa 30 minuti", "Test della batteria\nControllo dei collegamenti\nVerifica del sistema di ricarica\nSostituzione se necessaria", "Test della batteria · Sistema di ricarica · Sostituzione se necessaria"},
	"ammortizzatori": {"da €69", "circa 1,5 ore", "Controllo di molle e ammortizzatori\nVerifica di supporti e boccole\nProva su strada\nPreventivo scritto", "Molle e ammortizzatori · Prova su strada · Preventivo scritto"},
	"filtri":         {"da €25", "circa 45 minuti", "Filtro olio\nFiltro aria\nFiltro abitacolo\nFiltro carburante, se previsto", "Filtri sostituiti · Controllo a vista · Ricambi equivalenti"},
	"scarico":        {"da €39", "circa 1 ora", "Ispezione di tubazioni e silenziatore\nControllo di fissaggi e guarnizioni\nVerifica di rumori e perdite\nPreventivo scritto", "Ispezione completa · Perdite e rumori · Preventivo scritto"},
	"adas":           {"da €120", "circa 2 ore", "Verifica di sensori e telecamere\nCalibrazione statica o dinamica\nReport di calibrazione\nProva finale", "Sensori e telecamere · Report di calibrazione · Prova finale"},
	"convergenza":    {"da €50", "circa 1 ora", "Misura degli angoli delle ruote\nRegolazione della convergenza\nControllo dell’usura dei pneumatici\nStampa dei valori", "Angoli misurati · Regolazione precisa · Valori stampati"},
}

// seedServiceSample fills only the empty offer fields of one service card from its sample copy.
func seedServiceSample(card map[string]string) {
	sample, ok := serviceSamples[card["id"]]
	if !ok {
		return
	}
	for i, key := range []string{"price", "duration", "includes", "highlights"} {
		if card[key] == "" {
			card[key] = sample[i]
		}
	}
}

// seedServiceCards runs once per site (marked in Data): highlights move from the old shared service-page
// section onto each service card, and every site gets the sample copy. Cleared fields stay cleared.
func (s Website) seedServiceCards() {
	if string(s.Data["serviceSamples"]) == "1" {
		return
	}
	var intro *Section
	for i := range s.Pages {
		for j := range s.Pages[i].Sections {
			if b := &s.Pages[i].Sections[j]; s.Pages[i].Slug == "service-detail" && b.Type == "service-detail" && b.Variant != "related" {
				intro = b
			}
		}
	}
	var cards []map[string]string
	if intro == nil || json.Unmarshal(s.Data["services"], &cards) != nil {
		return
	}
	const oldDefault = "Preventivo gratuito · Ricambi garantiti 12 mesi · Nessun lavoro senza approvazione"
	shared, icons := intro.Content["highlights"], intro.Content["highlightIcons"]
	for _, card := range cards {
		if shared != "" && shared != oldDefault && card["highlights"] == "" {
			card["highlights"] = shared
			if icons != "" {
				card["highlightIcons"] = icons
			}
		}
		seedServiceSample(card)
	}
	intro.Content["highlights"], intro.Content["highlightIcons"] = "", ""
	s.Data["services"] = raw(cards)
	s.Data["serviceSamples"] = json.RawMessage("1")
}

// Prepare the shared service template once. Keep owner removals on subsequent loads.
func (s Website) seedServiceTail(generated bool) {
	version := string(s.Data["serviceTail"])
	if version == "2" {
		return
	}
	i := slices.IndexFunc(s.Pages, func(p Page) bool { return p.Slug == "service-detail" })
	h := slices.IndexFunc(s.Pages, func(p Page) bool { return p.Slug == "home" })
	if i < 0 || h < 0 {
		return
	}
	page := &s.Pages[i]
	s.Data["serviceTail"] = raw(2)
	if version != "1" || generated || s.studioEdition() {
		src := slices.IndexFunc(s.Pages[h].Sections, func(b Section) bool { return b.Type == "faq" && !b.Hidden })
		if src >= 0 && !slices.ContainsFunc(page.Sections, func(b Section) bool { return b.Type == "faq" }) {
			var faq Section
			if json.Unmarshal(raw(s.Pages[h].Sections[src]), &faq) == nil {
				faq.ID = "service-detail-faq"
				if faq.Content == nil {
					faq.Content = map[string]string{}
				}
				faq.Content["eyebrow"], faq.Content["title"], faq.Content["body"] = "FAQ", "Domande frequenti", ""
				page.Sections = append(page.Sections, faq)
			}
		}
	}
	if slices.ContainsFunc(page.Sections, func(b Section) bool { return b.Purpose == "family-plan" }) {
		return
	}
	plan := Section{ID: "service-detail-family-plan", Type: "text", Purpose: "family-plan", Variant: "section", Hidden: true,
		Layout: map[string]string{"mode": "original"}, Content: map[string]string{
			"eyebrow": "Piano Manutenzione Famiglia", "title": "Un piano, tutte le auto di famiglia.", "body": "",
			"salePrice": "", "eligibility": "", "highlights": "", "highlightIcons": "", "action": "Scopri il piano", "target": "estimate",
		}, Media: []Media{{Asset: "family-car-key.jpg", Caption: ""}}, Behaviors: []string{}}
	if at := slices.IndexFunc(page.Sections, func(b Section) bool { return b.ID == "service-detail-booking" && b.Type == "booking" }); at >= 0 {
		page.Sections[at] = plan
	} else {
		page.Sections = append(page.Sections, plan)
	}
}

// highlightIconsOK accepts at most limit icon names separated by "·"; "auto" and "none" are allowed.
func highlightIconsOK(value string, limit int) bool {
	if strings.TrimSpace(value) == "" {
		return true
	}
	parts := strings.Split(value, "·")
	if len(parts) > limit {
		return false
	}
	for _, part := range parts {
		tok := strings.TrimSpace(part)
		if tok == "" || tok == "auto" || tok == "none" {
			continue
		}
		if _, exists := registry.AutomotiveIcons[tok]; !exists {
			return false
		}
	}
	return true
}

type layoutChoice struct {
	Type, Label string
	Adapters    []string
}
type automotiveIcon struct {
	Label string   `json:"label"`
	Group string   `json:"group"`
	Terms []string `json:"terms"`
	Path  string   `json:"path"`
}

type socialNetwork struct {
	Label   string   `json:"label"`
	Hosts   []string `json:"hosts"`
	Example string   `json:"example"`
	Path    string   `json:"path"`
	Fill    string   `json:"fill"`
	Color   string   `json:"color,omitempty"`
}

type workshopLayout struct {
	Type, Purpose string
	Modes         []string
}

type sectionRegistry struct {
	PulseProvinces         map[string][]string
	WorkshopLayouts        []workshopLayout
	HeroDataLayouts        []string
	ChiavariServiceLayouts []string
	ServiceCardCopy        map[string]string
	ServiceIncludesPhotos  map[string]string
	ChiavariControls       map[string][]string
	CardExamples           map[string][]map[string]string
	AutomotiveIcons        map[string]automotiveIcon
	SocialNetworks         map[string]socialNetwork
	WorkshopServices       []map[string]string
	HomeOrder              []string
	PremiumTokens          map[string]designControl
	PremiumLayouts         map[string]layoutChoice
	CardIcons              map[string]string
	Presets                map[string]sectionPreset
	Controls               map[string]designControl
	FactSections           []factSection
	Sections               map[string]sectionCapability
	Journeys               map[string][]string
}

var registry = func() sectionRegistry {
	data, err := shell.ReadFile("ui/sections.json")
	if err != nil {
		panic(err)
	}
	var library sectionRegistry
	if err := json.Unmarshal(data, &library); err != nil {
		panic(err)
	}
	return library
}()

var automotiveSections = registry.Sections

// Match whole words in service names, including pre-existing custom service IDs.
func recommendedIcon(card map[string]string) string {
	normalize := func(s string) string {
		return " " + strings.Join(strings.FieldsFunc(strings.ToLower(s), func(r rune) bool { return !unicode.IsLetter(r) && !unicode.IsDigit(r) }), " ") + " "
	}
	for _, text := range []string{card["name"], card["id"]} {
		words := normalize(text)
		best, length := "", 0
		for key, icon := range registry.AutomotiveIcons {
			for _, term := range icon.Terms {
				if strings.Contains(words, " "+term+" ") && (len(term) > length || len(term) == length && key < best) {
					best, length = key, len(term)
				}
			}
		}
		if best != "" {
			return best
		}
	}
	return "wrench"
}

func (s *Website) editorIconDefaults() {
	if !s.premium() && !s.globalDesign() {
		return
	}
	var cards []map[string]string
	if json.Unmarshal(s.Data["services"], &cards) != nil || len(cards) == 0 {
		return
	}
	for _, card := range cards {
		card["recommendedIcon"] = recommendedIcon(card)
	}
	s.Data["services"] = raw(cards)
}

func (s Website) premium() bool       { return string(s.Data["designEdition"]) == "2" }
func (s Website) chiavari() bool      { return string(s.Data["chiavariOutline"]) == "1" }
func (s Website) globalDesign() bool  { return s.chiavari() && string(s.Data["chiavariDesign"]) == "1" }
func (s Website) studioEdition() bool { return s.premium() || string(s.Data["designEdition"]) == "1" }
func (s Website) permitsLayout(typ, mode, target string) bool {
	for _, group := range registry.WorkshopLayouts {
		if slices.Contains(group.Modes, mode) {
			return s.globalDesign() && typ == group.Type && inSet(target, "hosted html")
		}
	}
	if slices.Contains(registry.ChiavariServiceLayouts, mode) {
		return s.globalDesign() && typ == "services" && inSet(target, "hosted html")
	}
	if extra, ok := registry.PremiumLayouts[mode]; ok {
		return s.premium() && extra.Type == typ && slices.Contains(extra.Adapters, target)
	}
	return slices.Contains(automotiveSections[typ].Layouts, mode)
}

func headerLayoutStyle(sectionType, key string) bool {
	return sectionType == "header" && inSet(key, "headerPosition menu pillWidth brandPlacement menuFill surface menuCase menuWeight menuTracking")
}

func (s Website) supportedStyle(sectionType, key, value string) bool {
	if inSet(key, "reviewFill reviewEdge menuFill menuCase brandPlacement pillWidth") && s.Theme["ab-composition"] != "panorama" && !headerLayoutStyle(sectionType, key) {
		return false
	}
	if inSet(key, "footerAction gridRows sectionDivider aboutMode") && !s.premium() {
		return false
	}
	control, ok := registry.Controls[key]
	return ok && (control.Kit == "" || control.Kit == s.Theme["ab-composition"]) && slices.Contains(control.Types, sectionType) && (value == "default" || slices.Contains(control.Values, value))
}

func locationSection(id string) Section {
	return Section{ID: id, Type: "map", Variant: "section", Content: map[string]string{"title": "Dove trovarci", "lat": "", "lng": "", "zoom": "6", "radius": "0", "provider": "atlas"}, Layout: map[string]string{"mode": "original"}, Media: []Media{}, Behaviors: []string{"leaflet", "directions"}}
}
func locationValue(key, v string) bool {
	if key == "provider" {
		return v == "atlas" || v == "osm"
	}
	if key == "title" {
		return strings.TrimSpace(v) != ""
	}
	if v == "" {
		return key == "lat" || key == "lng"
	}
	n, err := strconv.ParseFloat(v, 64)
	if err != nil || math.IsNaN(n) || math.IsInf(n, 0) {
		return false
	}
	switch key {
	case "lat":
		return n >= -85 && n <= 85
	case "lng":
		return n >= -180 && n <= 180
	case "zoom":
		return n == math.Trunc(n) && n >= 2 && n <= 18
	case "radius":
		return n >= 0 && n <= 500
	}
	return false
}

var color = regexp.MustCompile("^#[0-9a-fA-F]{6}$")

func (s Website) websiteTheme() string {
	if s.Theme["ab-website-theme"] == "dark" {
		return "dark"
	}
	return "light"
}
func (s Website) brandLogo() string {
	if logo := s.Brand[s.websiteTheme()]; logo != "" {
		return logo
	}
	if s.Brand["light"] != "" {
		return s.Brand["light"]
	}
	return s.Brand["dark"]
}

func (s *Website) edit(e Edit) error {
	invalid := problem(422, "unsupported edit or invalid value")
	if len(e.Value) > 600 || strings.TrimSpace(e.Value) == "" && !(e.Operation == "entry" && e.Key == "body") && e.Operation != "move" && !(e.Operation == "text" && (inSet(e.Key, "lat lng secondary trust info rating partners brands sectionVideo social eyebrow mapEyebrow areaEyebrow body factHeading highlights highlightIcons eligibility salePrice") || strings.HasSuffix(e.Key, "En") || registry.ServiceCardCopy[e.Key] != "")) {
		return invalid
	}
	if e.Operation == "token" && (s.premium() || s.globalDesign() && e.Key == "ab-website-theme") && slices.Contains(registry.PremiumTokens[e.Key].Values, e.Value) {
		if e.Key == "ab-website-theme" && e.Value != s.websiteTheme() {
			previous := map[string]string{}
			dark := map[string]string{"color-bg": "#171B1D", "color-surface": "#242A2D", "color-ink": "#F3F3EF", "color-border": "#555F61", "color-muted": "#BDC6C5", "color-accent": s.Theme["color-accent"], "color-alert": "#F39285"}
			for key, fallback := range dark {
				previous[key] = s.Theme[key]
				if value := s.AlternatePalette[key]; color.MatchString(value) {
					s.Theme[key] = value
				} else {
					s.Theme[key] = fallback
				}
			}
			s.AlternatePalette = previous
		}
		s.Theme[e.Key] = e.Value
		return nil
	}
	if e.Operation == "theme" {
		if _, exists := s.Theme[e.Key]; exists && strings.HasPrefix(e.Key, "color-") && color.MatchString(e.Value) {
			s.Theme[e.Key] = e.Value
			return nil
		}
		return invalid
	}
	for _, page := range s.Pages {
		if page.Slug != e.Page {
			continue
		}
		for i := range page.Sections {
			section := &page.Sections[i]
			if section.ID != e.Section {
				continue
			}
			switch e.Operation {
			case "text":
				if s.globalDesign() {
					handled, ok := true, false
					switch e.Key {
					case "mediaCorners":
						ok = (section.Type == "gallery" || section.Purpose == "benefit" || section.Type == "service-detail" && section.Variant != "related") && inSet(e.Value, "square soft round")
					case "saleGraphic":
						ok = inSet(section.Layout["mode"], "offer-light offer-dark") && inSet(e.Value, "tag percent hidden")
					case "offerTone", "discountTone":
						ok = inSet(section.Layout["mode"], "offer-light offer-dark") && (inSet(e.Value, "red orange black brand") || e.Key == "offerTone" && e.Value == "layout")
					case "discount":
						pct, err := strconv.Atoi(e.Value)
						ok = inSet(section.Layout["mode"], "offer-light offer-dark") && err == nil && pct >= 0 && pct <= 100
					case "mapProvince":
						_, exists := registry.PulseProvinces[e.Value]
						ok = section.Layout["mode"] == "pulse-contact" && exists
					case "lat", "lng":
						if section.Layout["mode"] == "pulse-contact" {
							ok = locationValue(e.Key, e.Value)
						} else {
							handled = false
						}
					case "stepShape":
						ok = section.Layout["mode"] == "photo-steps" && inSet(e.Value, "circle square rounded soft")
					case "stepSize":
						ok = section.Layout["mode"] == "photo-steps" && inSet(e.Value, "small medium large")
					case "concernIcon":
						ok = section.Layout["mode"] == "concern-list" && inSet(e.Value, "visible hidden")
					case "heroLead":
						ok = section.Type == "hero" && inSet(e.Value, "eyebrow reviews hidden")
					case "highlightTitle", "partsLabel", "timeLabel", "serviceLabel", "courtesyTitle", "courtesyText":
						ok = section.Type == "services" && section.Layout["mode"] == "service-cards"
					case "cardMedia":
						ok = section.Type == "services" && inSet(e.Value, "icon photo")
					case "iconBackdrop":
						ok = section.Type == "services" && inSet(e.Value, "filled plain")
					case "iconAlign":
						ok = section.Type == "services" && inSet(e.Value, "left center right")
					case "iconSize":
						ok = section.Type == "services" && inSet(e.Value, "small medium large")
					case "linkArrow":
						ok = section.Type == "services" && inSet(e.Value, "right diagonal hidden")
					case "linkText", "body", "title":
						if section.Type == "services" {
							ok = true
						} else {
							handled = false
						}
					case "factLayout":
						ok = section.Type == "hero" && slices.Contains(registry.HeroDataLayouts, e.Value)
					case "factHeading":
						ok = section.Type == "hero" && len([]rune(e.Value)) <= 80
					case "factSource":
						ok = section.Type == "hero" && inSet(e.Value, "company reasons")
						if ok && e.Value == "reasons" && len(section.Cards) == 0 {
							for _, source := range page.Sections {
								if source.Purpose != "benefit" || source.Hidden {
									continue
								}
								for _, item := range source.Items {
									if strings.TrimSpace(item.Title) != "" {
										section.Cards = append(section.Cards, map[string]string{"title": item.Title, "body": item.Body})
										if len(section.Cards) == 4 {
											break
										}
									}
								}
								break
							}
						}
					case "companyPosition":
						ok = section.Type == "hero" && inSet(e.Value, "bottom left right")
					case "companyIcon", "addressIcon", "phoneIcon", "hoursIcon":
						_, known := registry.AutomotiveIcons[e.Value]
						ok = section.Type == "hero" && (known || e.Value == "none" || e.Value == "auto")
					case "rating", "action", "secondary":
						if section.Type == "hero" || section.Type == "gallery" && e.Key == "action" {
							ok = true
						} else {
							handled = false
						}
					case "actionIcon", "secondaryIcon":
						ok = (section.Type == "hero" || section.Type == "gallery" || section.Type == "service-detail" || inSet(section.Layout["mode"], "quote-photo offer-dark offer-light booking-angle booking-inset")) && inSet(e.Value, "arrow_forward arrow_outward chevron_right east arrow_right_alt calendar_month call play_arrow arrow_downward expand_more add none")
					case "actionSize", "secondarySize":
						ok = (section.Type == "hero" || section.Type == "gallery" || section.Type == "service-detail" || inSet(section.Layout["mode"], "quote-photo offer-dark offer-light booking-angle booking-inset")) && inSet(e.Value, "normal large")
					case "heroButtons":
						ok = section.Type == "hero" && inSet(e.Value, "none one two")
					case "target", "secondaryTarget":
						if section.Type == "hero" || inSet(section.Layout["mode"], "quote-photo offer-dark offer-light booking-angle booking-inset") {
							ok = inSet(e.Value, "services estimate")
						} else {
							handled = false
						}
					case "eyebrow", "mapEyebrow", "areaEyebrow":
						ok = true
					case "alignment":
						ok = inSet(e.Value, "left center right")
					case "columns":
						ok = inSet(section.Type, "gallery services process") && inSet(e.Value, "1 2 3 4") && (e.Value != "4" || section.Type == "services")
					case "highlightIcons":
						trust := inSet(section.Layout["mode"], "trust-facts trust-photo")
						ok = trust || section.Purpose == "family-plan" || section.Type == "service-detail" || inSet(section.Layout["mode"], "workshop-mosaic offer-dark offer-light booking-angle booking-inset quote-photo")
						if ok && strings.TrimSpace(e.Value) != "" {
							ok = highlightIconsOK(e.Value, map[bool]int{false: 4, true: 12}[trust])
						}
					default:
						handled = false
					}
					if handled && !ok {
						return invalid
					}
					if handled {
						if section.Content == nil {
							section.Content = map[string]string{}
						}
						section.Content[e.Key] = e.Value
						return nil
					}
				}
				if s.chiavari() && e.Key == "sectionVideo" && section.Type != "hero" && section.Type != "gallery" {
					if e.Value != "" && (!identifier.MatchString(e.Value) || !strings.HasPrefix(s.Uploads[e.Value], "data:video/")) {
						return invalid
					}
					if section.Content == nil {
						section.Content = map[string]string{}
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if string(s.Data["chiavariOutline"]) == "1" && section.Purpose == "benefit" && e.Key == "eyebrow" {
					section.Content[e.Key] = e.Value
					return nil
				}
				if section.Type == "services" && s.Theme["ab-composition"] == "panorama" && inSet(e.Key, "body eyebrow title arrowGlyph") {
					if e.Key == "arrowGlyph" && (len([]rune(e.Value)) > 8 || strings.ContainsAny(e.Value, "\n\r\t")) {
						return invalid
					}
					if section.Content == nil {
						section.Content = map[string]string{}
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if section.Type == "hero" && e.Key == "companyDetails" {
					if !(s.premium() || s.chiavari()) || !inSet(e.Value, "visible hidden") {
						return invalid
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if (section.Type == "partner-logos" && e.Key == "brands") || (section.Type == "hero" && e.Key == "heroLead") {
					if !(s.studioEdition() || e.Key == "brands" && string(s.Data["chiavariOutline"]) == "1") || e.Key == "heroLead" && !inSet(e.Value, "eyebrow reviews") {
						return invalid
					}
					if e.Key == "brands" {
						names := strings.Split(e.Value, "\n")
						section.Media = slices.DeleteFunc(section.Media, func(m Media) bool {
							return m.Partner != "" && !slices.ContainsFunc(names, func(name string) bool { return strings.TrimSpace(name) == m.Partner })
						})
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if source, ok := strings.CutSuffix(e.Key, "En"); ok && s.studioEdition() && inSet(source, "title body eyebrow action secondary trust info partners") && section.Content[source] != "" {
					section.Content[e.Key] = e.Value
					return nil
				}
				if section.Type == "map" && section.Content["provider"] != "" && !locationValue(e.Key, e.Value) {
					return invalid
				}
				if e.Key == "eyebrowStyle" && slices.Contains(automotiveSections[section.Type].Fields, e.Key) {
					if !slices.Contains([]string{"plain", "filled", "outline", "none"}, e.Value) {
						return invalid
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if section.Type == "hero" && (s.studioEdition() || s.chiavari() && e.Key == "clip") && inSet(e.Key, "secondary trust info rating partners clip") {
					if e.Key == "clip" && !s.validClip(e.Value) {
						return invalid
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if e.Key == "presentation" {
					if section.Type != "hero" || !(string(s.Data["compositionVersion"]) == "2" || s.chiavari()) || !slices.Contains([]string{"image", "slideshow", "video"}, e.Value) {
						return invalid
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if e.Key == "secondaryTarget" {
					if !s.premium() || section.Type != "hero" || !slices.ContainsFunc(s.Pages, func(p Page) bool { return p.Slug == e.Value && p.Slug != "service-detail" }) {
						return invalid
					}
					section.Content[e.Key] = e.Value
					return nil
				}
				if e.Key == "target" && !slices.Contains([]string{"services", "estimate"}, e.Value) {
					return invalid
				}
				if _, ok := section.Content[e.Key]; ok {
					section.Content[e.Key] = e.Value
					return nil
				}
			case "layout":
				if (page.Slug == "home" || section.Variant == "section") && s.permitsLayout(section.Type, e.Value, "hosted") {
					if section.Type == "hero" && s.studioEdition() && section.Layout["mode"] != e.Value {
						section.Layout["details"] = "carry"
					}
					for _, group := range registry.WorkshopLayouts {
						if slices.Contains(group.Modes, e.Value) {
							if group.Purpose != section.Purpose || page.Slug != "home" {
								return invalid
							}
							section.prepareWorkshopLayout(e.Value)
						}
					}
					if e.Value == "angled-photo" {
						if section.Content == nil {
							section.Content = map[string]string{}
						}
						if _, authored := section.Content["body"]; !authored {
							section.Content["body"] = "Manutenzione, diagnosi e riparazioni con attrezzature moderne e tecnici qualificati."
							if section.Content["title"] == "I nostri servizi" {
								section.Content["title"] = "Tutto ciò che serve per la tua auto."
							}
						}
						if _, authored := section.Content["eyebrow"]; !authored {
							section.Content["eyebrow"] = "I nostri servizi"
						}
					}
					section.Layout["mode"] = e.Value
					return nil
				}
			case "entry":
				if e.Index < 0 || e.Index >= len(section.Items) {
					return invalid
				}
				switch e.Key {
				case "title":
					section.Items[e.Index].Title = e.Value
				case "body":
					section.Items[e.Index].Body = e.Value
				default:
					return invalid
				}
				return nil
			case "media":
				if e.Index < 0 || e.Index >= len(section.Media) {
					return invalid
				}
				if e.Key == "caption" {
					section.Media[e.Index].Caption = e.Value
					return nil
				}
				if e.Key == "asset" && s.premium() && section.Purpose == "final-cta" {
					if _, _, ok := galleryVideo(s.Uploads[e.Value]); ok {
						section.Media[e.Index] = Media{Asset: e.Value, Kind: "video", Caption: section.Media[e.Index].Caption}
						return nil
					}
				}
				if e.Key == "asset" && s.hasAsset(e.Value) {
					section.Media[e.Index].Kind = ""
					section.Media[e.Index].Original = ""
					section.Media[e.Index].Asset = e.Value
					return nil
				}
			case "move":
				if e.Index >= 0 && e.Index < len(page.Sections) {
					if page.Slug == "home" {
						hero := slices.IndexFunc(page.Sections, func(b Section) bool { return b.ID == "home-hero" && b.Type == "hero" })
						if i == hero || (i > hero && e.Index <= hero) {
							return problem(422, "the original homepage Hero stays at the top")
						}
					}
					moved := *section
					if i < e.Index {
						copy(page.Sections[i:e.Index], page.Sections[i+1:e.Index+1])
					} else {
						copy(page.Sections[e.Index+1:i+1], page.Sections[e.Index:i])
					}
					page.Sections[e.Index] = moved
					return nil
				}
			}
			return invalid
		}
	}
	return invalid
}

// Only reuse a stock or normalized upload reference already owned by this project.
func (s *Website) hasAsset(asset string) bool {
	if asset == "" || strings.HasPrefix(s.Uploads[asset], "data:video/") {
		return false
	}
	if asset == "family-car-key.jpg" || !s.premium() && inSet(asset, "workshop-lift.jpg workshop-consultation.jpg workshop-tools.jpg") || strings.HasPrefix(s.Uploads[asset], pngPrefix) || strings.HasPrefix(s.Uploads[asset], "data:image/jpeg;base64,") {
		return true
	}
	for _, cards := range registry.CardExamples {
		for _, card := range cards {
			if card["image"] == asset {
				return true
			}
		}
	}
	for _, p := range s.Pages {
		for _, b := range p.Sections {
			for _, m := range b.Media {
				if m.Asset == asset {
					return true
				}
			}
		}
	}
	var cards []map[string]string
	json.Unmarshal(s.Data["services"], &cards)
	return slices.ContainsFunc(cards, func(card map[string]string) bool { return card["img"] == asset })
}
