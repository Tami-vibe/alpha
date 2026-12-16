package platform

import (
	"bytes"
	"context"
	"encoding/json"
	"encoding/xml"
	"errors"
	"fmt"
	"net/url"
	"path"
	"slices"
	"strings"
	"sync"

	"github.com/temoto/robotstxt"
	dom "golang.org/x/net/html"
)

// Keep the editable draft and the work per submitted URL bounded.
const scanPageLimit = 32

type scanBlock struct {
	Review     bool
	Heading    string
	Paragraphs []string
}
type scanLink struct{ URL, Label string }
type sourcePage struct {
	URL, Title, Label, Kind string
	Blocks                  []scanBlock
	Images                  []photoSource
	links                   []scanLink
}
type websiteScan struct {
	Pages                        []sourcePage
	Skipped                      []string
	Limited                      bool
	Logo                         photoSource
	Hours, Address, Phone, Email string
	Social                       []string
	AgreementPhotos              []photoSource
	Agreements                   []string
	PhotoURLs                    []string
}

func agreementImageName(n *dom.Node, alt string) string {
	name := strings.TrimSpace(alt)
	_, tail, ok := strings.Cut(strings.ToLower(name), "convenzionata ")
	if ok {
		return tail
	}
	for parent := n.Parent; parent != nil; parent = parent.Parent {
		if parent.Data != "section" {
			continue
		}
		for child := range parent.Descendants() {
			if (child.Data == "h2" || child.Data == "h3") && strings.EqualFold(readable(child), "Convenzioni") || child.Data == "img" && strings.Contains(strings.ToLower(nodeAttr(child, "alt")), "convenzionata ") {
				name = strings.TrimSuffix(name, path.Ext(name))
				return strings.ReplaceAll(name, "_", " ")
			}
		}
		break
	}
	return ""
}

type statusError int

func (e statusError) Error() string { return fmt.Sprintf("source returned %d", int(e)) }

func localLink(base *url.URL, href string) *url.URL {
	u, err := base.Parse(strings.TrimSpace(href))
	if err != nil || !webSource(u) || sourceHost(u) != sourceHost(base) || u.RawQuery != "" {
		return nil
	}
	u.Fragment = ""
	if u.Path == "" {
		u.Path = "/"
	}
	return u
}

func scanWebsite(ctx context.Context, start *url.URL, listed radarListing) (radarListing, radarDraft, error) {
	fail := func(e error) (radarListing, radarDraft, error) { return listed, radarDraft{}, e }
	robotsURL := start.ResolveReference(&url.URL{Path: "/robots.txt"})
	data, _, err := fetchSource(ctx, robotsURL, 512<<10)
	if err != nil && !errors.Is(err, statusError(404)) && !errors.Is(err, statusError(410)) {
		return fail(problem(422, "Could not verify access to this website. Please retry."))
	}
	rules, err := robotstxt.FromBytes(data)
	if err != nil {
		return fail(problem(422, "Could not read the site's crawl rules."))
	}
	allowed := func(u *url.URL) bool { return rules.TestAgent(u.RequestURI(), "FindMe-Radar") }
	if !allowed(start) {
		return fail(problem(422, "This website disallows scanning this URL."))
	}
	data, base, err := fetchSource(ctx, start, 4<<20)
	if err != nil {
		return fail(problem(422, "Could not read the public website. Check the URL and retry."))
	}
	homeURL := base.ResolveReference(&url.URL{Path: "/"})
	business := websiteIdentity(data, base)
	if listed.ID != "" {
		business = listed
	} else if dir, e := radarData(); e == nil {
		for _, l := range dir.Listings {
			u, _ := url.Parse(l.Website)
			if u != nil && sourceHost(u) == sourceHost(base) {
				business = l
				break
			}
		}
	}
	draft, _, _ := extractSource(string(data), base, business)
	draft.Source = base.String()
	scan := websiteScan{}
	first := readSourcePage(data, base, "", &scan)
	scan.Pages = append(scan.Pages, first)
	queue := []scanLink{}
	seen := map[string]bool{}
	key := func(u *url.URL) string { return strings.TrimSuffix(u.EscapedPath(), "/") }
	seen[key(base)] = true
	enqueue := func(link scanLink) {
		u := localLink(base, link.URL)
		if u == nil || seen[key(u)] {
			return
		}
		ext := strings.ToLower(path.Ext(u.Path))
		if ext != "" && ext != ".html" && ext != ".htm" && ext != ".php" {
			return
		}
		if !allowed(u) {
			return
		}
		if len(queue)+1 >= scanPageLimit {
			scan.Limited = true
			return
		}
		seen[key(u)] = true
		queue = append(queue, scanLink{u.String(), link.Label})
	}
	enqueue(scanLink{URL: homeURL.String()})
	for _, l := range first.links {
		enqueue(l)
	}
	maps := slices.Clone(rules.Sitemaps)
	if len(maps) == 0 {
		maps = []string{"/sitemap.xml"}
	}
	visitedMaps := map[string]bool{}
	for i := 0; i < len(maps) && i < 6; i++ {
		u := localLink(base, maps[i])
		if u == nil || visitedMaps[u.String()] || !allowed(u) {
			continue
		}
		visitedMaps[u.String()] = true
		b, _, e := fetchSource(ctx, u, 1<<20)
		if e != nil {
			continue
		}
		var index struct {
			Locations []string `xml:"url>loc"`
			Maps      []string `xml:"sitemap>loc"`
		}
		if xml.Unmarshal(b, &index) == nil {
			maps = append(maps, index.Maps...)
			for _, loc := range index.Locations {
				enqueue(scanLink{URL: loc})
			}
		}
	}
	for begin := 0; begin < len(queue); {
		end := min(begin+3, len(queue))
		batch := queue[begin:end]
		pages := make([]sourcePage, len(batch))
		details := make([]websiteScan, len(batch))
		var wg sync.WaitGroup
		for i, l := range batch {
			wg.Go(func() {
				u, _ := url.Parse(l.URL)
				b, v, e := fetchSource(ctx, u, 4<<20)
				if e == nil && allowed(v) {
					pages[i] = readSourcePage(b, v, l.Label, &details[i])
				}
			})
		}
		wg.Wait()
		for i, p := range pages {
			if p.URL == "" {
				scan.Skipped = append(scan.Skipped, batch[i].URL)
				continue
			}
			if !slices.ContainsFunc(scan.Pages, func(x sourcePage) bool { return x.URL == p.URL }) {
				scan.Pages = append(scan.Pages, p)
				scan.merge(details[i])
			}
			for _, l := range p.links {
				enqueue(l)
			}
		}
		begin = end
	}
	if e := ctx.Err(); e != nil && len(scan.Pages) == 1 {
		return fail(problem(422, "The scan timed out before it could read linked pages. Please retry."))
	}
	if scan.Email != "" {
		business.SiteFacts.Email = scan.Email
	}
	if scan.Phone != "" {
		business.Phone = scan.Phone
	}
	if draft.Intro == "" {
		draft.Intro = business.Name
	}
	draft.Scan = &scan
	if err := scanMedia(ctx, &draft); err != nil {
		return fail(err)
	}
	return business, draft, nil
}

func (s *websiteScan) merge(other websiteScan) {
	if s.Logo.URL == "" {
		s.Logo = other.Logo
	}
	for k, v := range map[*string]string{&s.Hours: other.Hours, &s.Address: other.Address, &s.Phone: other.Phone, &s.Email: other.Email} {
		if v != "" {
			*k = v
		}
	}
	for _, v := range other.Social {
		if !slices.Contains(s.Social, v) {
			s.Social = append(s.Social, v)
		}
	}
	for i, v := range other.Agreements {
		if !slices.Contains(s.Agreements, v) {
			s.Agreements = append(s.Agreements, v)
			if i < len(other.AgreementPhotos) {
				s.AgreementPhotos = append(s.AgreementPhotos, other.AgreementPhotos[i])
			}
		}
	}
}

// Structured business hours are common on sites where the visible schedule is a widget.
func (s *websiteScan) structuredFacts(n *dom.Node, base *url.URL) {
	if n.FirstChild == nil || !strings.EqualFold(nodeAttr(n, "type"), "application/ld+json") {
		return
	}
	var v any
	if json.Unmarshal([]byte(n.FirstChild.Data), &v) != nil {
		return
	}
	var visit func(any)
	visit = func(value any) {
		switch x := value.(type) {
		case []any:
			for _, v := range x {
				visit(v)
			}
		case map[string]any:
			if graph, ok := x["@graph"]; ok {
				visit(graph)
			}
			if !compiledRegex("(?i)AutoRepair|AutoBodyShop|AutomotiveBusiness|LocalBusiness|Organization|AutoDealer|TireShop").MatchString(fmt.Sprint(x["@type"])) {
				return
			}
			if phone, ok := x["telephone"].(string); ok && s.Phone == "" && compiledRegex("^[+0-9 ()-]{5,32}$").MatchString(phone) {
				s.Phone = phone
			}
			if email, ok := x["email"].(string); ok && s.Email == "" && strings.Contains(email, "@") {
				s.Email = strings.TrimPrefix(email, "mailto:")
			}
			if s.Logo.URL == "" {
				logo, _ := x["logo"].(string)
				if o, ok := x["logo"].(map[string]any); ok {
					logo, _ = o["url"].(string)
				}
				if u, e := base.Parse(logo); logo != "" && e == nil && webSource(u) {
					s.Logo = photoSource{u.String(), "Logo"}
				}
			}
			if s.Hours != "" {
				return
			}
			var rows []string
			switch hours := x["openingHours"].(type) {
			case string:
				rows = append(rows, hours)
			case []any:
				for _, h := range hours {
					if v, ok := h.(string); ok {
						rows = append(rows, v)
					}
				}
			}
			specs, ok := x["openingHoursSpecification"].([]any)
			if !ok && x["openingHoursSpecification"] != nil {
				specs = []any{x["openingHoursSpecification"]}
			}
			for _, entry := range specs {
				spec, ok := entry.(map[string]any)
				if !ok {
					continue
				}
				open, _ := spec["opens"].(string)
				close, _ := spec["closes"].(string)
				if open == "" || close == "" {
					continue
				}
				days, ok := spec["dayOfWeek"].([]any)
				if !ok {
					days = []any{spec["dayOfWeek"]}
				}
				var labels []string
				for _, day := range days {
					if d, ok := day.(string); ok {
						labels = append(labels, path.Base(d))
					}
				}
				rows = append(rows, strings.Join(labels, ", ")+" "+open+" – "+close)
			}
			s.Hours = strings.Join(rows, "\n")
		}
	}
	visit(v)
}
func readSourcePage(data []byte, base *url.URL, label string, scan *websiteScan) sourcePage {
	p := sourcePage{URL: base.String(), Label: label}
	root, err := dom.Parse(bytes.NewReader(data))
	if err != nil {
		return p
	}
	main := root
	var title string
	for n := range root.Descendants() {
		if n.Type != dom.ElementNode {
			continue
		}
		switch n.Data {
		case "main":
			main = n
		case "script":
			scan.structuredFacts(n, base)
		case "title":
			title = readable(n)
		case "a":
			href := nodeAttr(n, "href")
			if u := localLink(base, href); u != nil && href != "" {
				p.links = append(p.links, scanLink{u.String(), readable(n)})
			}
			if strings.HasPrefix(href, "tel:") && compiledRegex("^[+0-9 ()-]{5,32}$").MatchString(href[4:]) {
				scan.Phone = href[4:]
			}
			if strings.HasPrefix(href, "mailto:") && len(href) < 190 {
				scan.Email = strings.Split(href[7:], "?")[0]
			}
			u, e := url.Parse(href)
			if e == nil && webSource(u) {
				for _, net := range []string{"instagram", "facebook", "youtube"} {
					if strings.HasSuffix(u.Hostname(), "."+net+".com") {
						u.Host = net + ".com"
					}
					u.Path = strings.TrimSuffix(u.Path, "/")
					if validProfileURL(net, u.String()) && !slices.Contains(scan.Social, net+"|"+u.String()) {
						scan.Social = append(scan.Social, net+"|"+u.String())
					}
				}
			}
		case "img":
			pic := scanImage(n, base)
			if scan.Logo.URL == "" && strings.Contains(strings.ToLower(pic.Alt+" "+nodeAttr(n, "class")), "logo") && !socialImage(pic.Alt) {
				scan.Logo = pic
			}
		}
	}
	inReviews := false
	var block scanBlock
	flush := func() {
		if len(block.Paragraphs) > 0 {
			p.Blocks = append(p.Blocks, block)
		}
		block = scanBlock{}
	}
	var walk func(*dom.Node)
	walk = func(n *dom.Node) {
		if n.Type == dom.ElementNode {
			switch n.Data {
			case "header", "footer", "nav", "script", "style", "form", "noscript":
				return
			case "h1", "h2", "h3", "h4":
				v := readable(n)
				flush()
				if compiledRegex("(?i)dicono di noi|testimonials|recensioni|customer reviews").MatchString(v) {
					inReviews = true
				} else if len([]rune(v)) > 2 {
					inReviews = false
				}
				block.Review = inReviews
				block.Heading = v
				if p.Title == "" && n.Data == "h1" {
					p.Title = v
				}
				return
			case "p", "li", "blockquote", "figcaption":
				v := strings.TrimSpace(strings.ReplaceAll(readable(n), "\u200b", ""))
				if v != "" && len(v) <= 5000 {
					block.Paragraphs = append(block.Paragraphs, v)
				}
				return
			case "img":
				pic := scanImage(n, base)
				if pic.URL != "" && pic.URL != scan.Logo.URL && !socialImage(pic.Alt) && !slices.ContainsFunc(p.Images, func(v photoSource) bool { return v.URL == pic.URL }) {
					p.Images = append(p.Images, pic)
					if name := agreementImageName(n, pic.Alt); name != "" && !slices.Contains(scan.Agreements, name) {
						scan.Agreements = append(scan.Agreements, name)
						scan.AgreementPhotos = append(scan.AgreementPhotos, pic)
					}
				}
			}
		}
		for ch := n.FirstChild; ch != nil; ch = ch.NextSibling {
			walk(ch)
		}
	}
	walk(main)
	flush()
	if p.Title == "" {
		p.Title = strings.TrimSpace(strings.Split(title, "|")[0])
	}
	if p.Title == "" {
		p.Title = label
	}
	p.Kind = sourceKind(base, p.Title, label)
	for _, b := range p.Blocks {
		switch strings.ToLower(b.Heading) {
		case "orari", "opening hours", "business hours", "orari di apertura":
			scan.Hours = strings.Join(b.Paragraphs, "\n")
		case "indirizzo", "address":
			scan.Address = strings.Join(b.Paragraphs, ", ")
		}
	}
	return p
}

func sourceKind(u *url.URL, title, label string) string {
	if strings.Trim(u.Path, "/") == "" {
		return "home"
	}
	name := strings.ToLower(label + " " + title)
	for _, v := range []struct{ pattern, kind string }{
		{"partner|collabora", "partners"}, {"chi siamo|about us|about|our story", "about"}, {"contatt|contact", "contact"}, {"convenzion|agreement", "agreements"}, {"privacy|cookie|legal|termini", "policy"}, {"servizi$|services$", "services"},
	} {
		if compiledRegex(v.pattern).MatchString(name) {
			return v.kind
		}
	}
	for _, c := range serviceCopy {
		if serviceMatcher(c.Match).MatchString(strings.ToLower(title + " " + strings.ReplaceAll(u.Path, "-", " "))) {
			return "service"
		}
	}
	if strings.Contains(strings.ToLower(title), "detailing") || strings.Contains(u.Path, "/services/") || strings.Contains(u.Path, "/servizi/") {
		return "service"
	}
	return "information"
}

func socialImage(alt string) bool {
	return compiledRegex("(?i)whatsapp|instagram|facebook|favicon|youtube").MatchString(alt)
}
func scanImage(n *dom.Node, base *url.URL) photoSource {
	src := nodeAttr(n, "data-src")
	if src == "" {
		src = nodeAttr(n, "src")
	}
	u, e := base.Parse(src)
	if src == "" || e != nil || !webSource(u) {
		return photoSource{}
	}
	if u.Hostname() == "static.wixstatic.com" {
		if i := strings.Index(u.Path, "/v1/fill/"); i >= 0 {
			u.Path = u.Path[:i]
			u.RawPath = ""
		}
	}
	return photoSource{u.String(), strings.TrimSpace(nodeAttr(n, "alt"))}
}
