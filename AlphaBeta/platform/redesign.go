package platform

import (
	"context"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strings"
	"time"

	dom "golang.org/x/net/html"
)

// Create a provider-owned, editable instance of the same versioned theme shown in the picker.
func (s *store) redesign(w http.ResponseWriter, r *http.Request) error {
	var in struct{ Source, Theme, RequestID string }
	if err := decode(r, &in); err != nil {
		return err
	}
	u, err := url.Parse(strings.TrimSpace(in.Source))
	if err != nil || !webSource(u) || len(in.Source) > 2048 {
		return problem(422, "Enter a public HTTPS website address.")
	}
	if in.Theme != "chiavari-r6" || !requestKey.MatchString(in.RequestID) {
		return problem(422, "Choose an available saved theme.")
	}
	u.Fragment = ""
	key := fmt.Sprintf("%x", sha256.Sum256([]byte(in.Theme+"\n"+u.String()+"\n"+in.RequestID)))
	_ = http.NewResponseController(w).SetWriteDeadline(time.Now().Add(58 * time.Second))
	return s.createDraft(w, r, "", key, func() (string, Website, error) {
		ctx, cancel := context.WithTimeout(r.Context(), 54*time.Second)
		defer cancel()
		business, draft, err := scanWebsite(ctx, u, radarListing{})
		if err != nil {
			return "", Website{}, err
		}
		site, err := radarTheme(business, draft)
		if err != nil {
			return "", Website{}, err
		}
		site.Data["sourceWebsite"] = raw(draft.Source)
		site.Data["sourceTheme"] = raw(in.Theme)
		if len(raw(site)) > maxRevisionBytes {
			return "", Website{}, problem(422, "The imported photos exceed the Builder draft size limit.")
		}
		return business.Name, site, nil
	})
}

func websiteIdentity(page []byte, base *url.URL) radarListing {
	business := radarListing{Name: base.Hostname()}
	root, err := dom.Parse(strings.NewReader(string(page)))
	if err != nil {
		return business
	}
	var title, brand string
	for n := range root.Descendants() {
		if n.Type != dom.ElementNode {
			continue
		}
		switch n.Data {
		case "title":
			title = readable(n)
		case "meta":
			if nodeAttr(n, "property") == "og:site_name" {
				brand = nodeAttr(n, "content")
			}
		case "a":
			href := nodeAttr(n, "href")
			if strings.HasPrefix(href, "tel:") && compiledRegex("^[+0-9 ()-]{5,32}$").MatchString(href[4:]) {
				business.Phone = href[4:]
			}
			if strings.HasPrefix(href, "mailto:") && len(href) < 190 {
				business.SiteFacts.Email = strings.Split(href[7:], "?")[0]
			}
		case "script":
			if nodeAttr(n, "type") != "application/ld+json" || n.FirstChild == nil {
				continue
			}
			var info struct {
				Name    string
				Address struct{ StreetAddress, AddressLocality, PostalCode string }
			}
			if json.Unmarshal([]byte(n.FirstChild.Data), &info) == nil && info.Address.AddressLocality != "" {
				business.Address, business.Comune, business.Postcode = info.Address.StreetAddress, info.Address.AddressLocality, info.Address.PostalCode
				if info.Name != "" {
					brand = info.Name
				}
			}
		}
	}
	for _, name := range []string{brand, title} {
		if name = strings.TrimSpace(name); name != "" && len(name) <= 160 {
			business.Name = name
			break
		}
	}
	return business
}
