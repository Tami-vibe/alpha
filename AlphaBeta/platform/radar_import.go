package platform

import (
	"context"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/netip"
	"net/url"
	"strings"
	"time"

	dom "golang.org/x/net/html"
)

type radarPhoto struct {
	Alt, Type string
	Data      []byte
}
type radarDraft struct {
	Scan          *websiteScan `json:",omitempty"`
	Source, Intro string
	Services      []Entry
	Photos        []radarPhoto
}
type photoSource struct{ URL, Alt string }

func sourceHost(u *url.URL) string { return strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.") }
func webSource(u *url.URL) bool {
	return u != nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil && (u.Port() == "" || u.Port() == "443")
}
func publicAddress(ip netip.Addr) bool {
	ip = ip.Unmap()
	if !ip.IsGlobalUnicast() || ip.IsPrivate() || ip.IsLoopback() || ip.IsLinkLocalUnicast() {
		return false
	}
	for _, prefix := range []string{"100.64.0.0/10", "198.18.0.0/15", "192.0.0.0/24", "2001::/32", "2002::/16", "64:ff9b::/96", "64:ff9b:1::/48"} {
		if netip.MustParsePrefix(prefix).Contains(ip) {
			return false
		}
	}
	return true
}

// Pin each connection to a validated public address, including after redirects.
var radarImporter = &http.Client{Timeout: 9 * time.Second, Transport: &http.Transport{MaxResponseHeaderBytes: 65536, DisableKeepAlives: true, DialContext: func(ctx context.Context, network, addr string) (net.Conn, error) {
	host, port, err := net.SplitHostPort(addr)
	if err != nil || port != "443" {
		return nil, fmt.Errorf("invalid HTTPS destination")
	}
	ips, err := net.DefaultResolver.LookupNetIP(ctx, "ip", host)
	if err != nil {
		return nil, err
	}
	for _, ip := range ips {
		if !publicAddress(ip) {
			return nil, fmt.Errorf("public address required")
		}
	}
	dial := net.Dialer{Timeout: 3 * time.Second}
	for _, ip := range ips {
		conn, e := dial.DialContext(ctx, network, net.JoinHostPort(ip.String(), port))
		if e == nil {
			return conn, nil
		}
		err = e
	}
	if err == nil {
		err = fmt.Errorf("no public address")
	}
	return nil, err
}}, CheckRedirect: func(r *http.Request, via []*http.Request) error {
	if len(via) > 4 || !webSource(r.URL) || sourceHost(r.URL) != sourceHost(via[0].URL) {
		return fmt.Errorf("unsupported redirect")
	}
	return nil
}}

func fetchSource(ctx context.Context, u *url.URL, limit int64) ([]byte, *url.URL, error) {
	if !webSource(u) {
		return nil, nil, fmt.Errorf("HTTPS required")
	}
	r, e := http.NewRequestWithContext(ctx, "GET", u.String(), nil)
	if e != nil {
		return nil, nil, e
	}
	r.Header.Set("User-Agent", "FindMe-Radar/1.0 website importer")
	res, e := radarImporter.Do(r)
	if e != nil {
		return nil, nil, e
	}
	defer res.Body.Close()
	if res.StatusCode != 200 {
		return nil, nil, statusError(res.StatusCode)
	}
	b, e := io.ReadAll(io.LimitReader(res.Body, limit+1))
	if int64(len(b)) > limit {
		return nil, nil, fmt.Errorf("source too large")
	}
	return b, res.Request.URL, e
}
func nodeAttr(n *dom.Node, key string) string {
	for _, a := range n.Attr {
		if a.Key == key {
			return a.Val
		}
	}
	return ""
}
func readable(n *dom.Node) string {
	var words []string
	for x := range n.Descendants() {
		if x.Type == dom.TextNode {
			words = append(words, x.Data)
		}
	}
	return strings.Join(strings.Fields(strings.Join(words, " ")), " ")
}

var serviceCopy = []struct{ Match, Title, Body string }{
	{"verniciatura|bodywork|carrozzeria e verniciatura", "Carrozzeria e verniciatura", "Per danni a lamiera o vernice, descrivi le parti interessate e chiedi un preventivo."},
	{"levabolli|tirabolli", "Levabolli", "Per piccole ammaccature o segni di grandine, chiedi una valutazione per la riparazione senza verniciatura."},
	{"sostituzione cristalli|windshield replacement|auto glass|sostituzione parabrezza", "Sostituzione cristalli", "Indica il modello dell’auto e il vetro danneggiato per concordare la sostituzione."},
	{"lucidatura|polishing", "Lucidatura", "Vuoi recuperare la brillantezza della carrozzeria? Chiedi quale trattamento è adatto alla vernice."},
	{"sanificazione|igienizzazione", "Igienizzazione degli interni", "Descrivi le condizioni di sedili e abitacolo per scegliere il trattamento degli interni."},
	{"pratiche assicurative|gestione sinistri", "Pratiche assicurative", "Contatta la carrozzeria con i dati del sinistro per sapere quali documenti preparare."},
	{"pneumatici|gommista|tyre fitting", "Pneumatici", "Comunica misura e modello dell’auto per verificare la disponibilità del servizio."},
	{"tagliando|manutenzione ordinaria", "Manutenzione ordinaria", "Indica modello e chilometraggio per programmare il prossimo intervento."},
}

func extractSource(html string, base *url.URL, s radarListing) (radarDraft, []photoSource, error) {
	root, e := dom.Parse(strings.NewReader(html))
	if e != nil {
		return radarDraft{}, nil, e
	}
	draft := radarDraft{Source: base.String()}
	var evidence, headings []string
	var photos []photoSource
	seen := map[string]bool{}
	for n := range root.Descendants() {
		if n.Type != dom.ElementNode {
			continue
		}
		switch n.Data {
		case "meta":
			if strings.EqualFold(nodeAttr(n, "name"), "description") {
				draft.Intro = strings.Join(strings.Fields(nodeAttr(n, "content")), " ")
				evidence = append(evidence, draft.Intro)
			}
		case "h1", "h2", "h3", "h4":
			v := readable(n)
			if len(v) > 1 && len(v) < 220 {
				evidence = append(evidence, v)
				headings = append(headings, v)
			}
		case "p":
			v := readable(n)
			if len(v) < 600 {
				evidence = append(evidence, v)
			}
		case "img":
			pic := scanImage(n, base)
			if pic.URL != "" && !compiledRegex("(?i)logo|whatsapp|instagram|facebook|favicon|icon[-_.]").MatchString(pic.Alt+" "+pic.URL) && !seen[pic.URL] && len(photos) < 6 {
				photos = append(photos, pic)
				seen[pic.URL] = true
			}
		}
	}
	facts := strings.ToLower(strings.Join(evidence, " "))
	for _, c := range serviceCopy {
		if serviceMatcher(c.Match).MatchString(facts) {
			draft.Services = append(draft.Services, Entry{c.Title, c.Body})
		}
	}
	if len(draft.Services) > 0 {
		place := ""
		if s.Comune != "" {
			place = " a " + s.Comune
		}
		draft.Intro = fmt.Sprintf("Hai bisogno di %s%s? Scopri gli interventi di %s e contatta l’officina per un preventivo.", strings.ToLower(draft.Services[0].Title), place, s.Name)
	} else if draft.Intro == "" {
		for _, h := range headings {
			if len([]rune(h)) > 18 {
				draft.Intro = h
				break
			}
		}
	}
	if draft.Intro == "" {
		return draft, nil, fmt.Errorf("no usable business description")
	}
	return draft, photos, nil
}
func generateRadarDraft(ctx context.Context, s radarListing, source string) (radarDraft, error) {
	u, e := url.Parse(strings.TrimSpace(source))
	listed, _ := url.Parse(s.SourceURL)
	if e != nil || !webSource(u) || listed == nil || sourceHost(u) != sourceHost(listed) {
		return radarDraft{}, problem(422, "Enter the HTTPS address of the website associated with this listing.")
	}
	_, draft, e := scanWebsite(ctx, u, s)
	return draft, e
}
