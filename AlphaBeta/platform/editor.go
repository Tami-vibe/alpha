package platform

import (
	"alphabeta.xyz/foundation/recipes"
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/binary"
	"encoding/json"
	"errors"
	"image"
	"image/jpeg"
	"image/png"
	"maps"
	"net/http"
	"net/mail"
	"net/netip"
	"net/url"
	"regexp"
	"slices"
	"strings"
	"sync"
)

var googleRating = regexp.MustCompile(`^([1-4]([.,][0-9])?|5([.,]0)?)$`)
var googleReviewCount = regexp.MustCompile(`^[1-9][0-9]{0,8}$`)

func validGoogleListing(value string) bool {
	u, err := url.Parse(value)
	if err != nil || u.Scheme != "https" || u.User != nil || strings.Trim(u.Path, "/") == "" {
		return false
	}
	switch strings.ToLower(u.Host) {
	case "maps.app.goo.gl", "g.page", "maps.google.com", "maps.google.it":
		return true
	case "www.google.com", "google.com", "www.google.it", "google.it":
		return strings.HasPrefix(u.Path, "/maps/") || u.Path == "/maps"
	}
	return false
}

func validProfileURL(network, value string) bool {
	if value == "" {
		return true
	}
	u, err := url.Parse(value)
	return err == nil && u.Scheme == "https" && u.User == nil && strings.Trim(u.Path, "/") != "" && strings.TrimPrefix(strings.ToLower(u.Host), "www.") == network+".com"
}

// validSocial accepts "network|https-url" entries joined by "·"; "other" entries carry a label.
func validSocial(value string) bool {
	if value == "" {
		return true
	}
	entries := strings.Split(value, "·")
	if len(entries) > 8 {
		return false
	}
	for _, entry := range entries {
		parts := strings.SplitN(entry, "|", 3)
		network, known := registry.SocialNetworks[parts[0]]
		if !known || len(parts) < 2 || (parts[0] == "other") != (len(parts) == 3) {
			return false
		}
		u, err := url.Parse(parts[1])
		if err != nil || u.Scheme != "https" || u.User != nil {
			return false
		}
		host := strings.TrimPrefix(strings.ToLower(u.Hostname()), "www.")
		if parts[0] == "other" {
			label := strings.TrimSpace(parts[2])
			_, notIP := netip.ParseAddr(host)
			if label == "" || len([]rune(label)) > 30 || strings.ContainsAny(label, "|·") || notIP == nil || !strings.Contains(host, ".") || strings.HasSuffix(host, ".local") || strings.HasSuffix(host, ".localhost") || strings.HasSuffix(host, ".internal") {
				return false
			}
			continue
		}
		if strings.Trim(u.Path, "/") == "" || !slices.ContainsFunc(network.Hosts, func(h string) bool { return host == h || strings.HasSuffix(host, "."+h) }) {
			return false
		}
	}
	return true
}

type changes struct {
	Base    int    `json:"baseRevision"`
	Restore int    `json:"restoreRevision,omitempty"`
	Edits   []Edit `json:"edits"`
}

var identifier = regexp.MustCompile("^[a-z][a-z0-9-]{0,63}$")
var phonePattern = regexp.MustCompile(`^[+() 0-9.-]{3,40}$`)

var starterServiceCatalog = sync.OnceValues(func() ([]map[string]string, error) {
	seed, err := recipeSeed("auto/repair/alpha@1")
	if err != nil {
		return nil, err
	}
	var template Website
	if err = json.Unmarshal(seed, &template); err != nil {
		return nil, err
	}
	var catalog []map[string]string
	if err = json.Unmarshal(template.Data["services"], &catalog); err != nil {
		return nil, err
	}
	return catalog, nil
})

// offerCardValue reports whether value fits one of the service card offer fields.
func offerCardValue(key, value string) bool {
	limit, ok := map[string]int{"price": 40, "duration": 40, "includes": 600, "highlights": 240, "highlightIcons": 120}[key]
	if !ok || len(value) > limit || strings.Count(value, "\n") >= 8 {
		return false
	}
	switch key {
	case "highlights":
		return len(strings.Split(value, "·")) <= 4
	case "highlightIcons":
		return highlightIconsOK(value, 4)
	}
	return true
}

const maxClipBytes = 4 << 20
const maxRevisionBytes = 7 << 20

const videoPrefix = "data:video/mp4;base64,"

const webmPrefix = "data:video/webm;base64,"

func galleryVideo(value string) (data []byte, ext string, ok bool) {
	if raw, found := strings.CutPrefix(value, videoPrefix); found {
		data, ok = videoPayload(raw)
		return data, ".mp4", ok
	}
	raw, found := strings.CutPrefix(value, webmPrefix)
	if !found || len(raw) > base64.StdEncoding.EncodedLen(maxClipBytes) {
		return nil, "", false
	}
	data, err := base64.StdEncoding.DecodeString(raw)
	// EBML Header, DocType "webm", Segment and Tracks are required.
	ok = err == nil && len(data) <= maxClipBytes && len(data) > 16 && bytes.HasPrefix(data, []byte{0x1a, 0x45, 0xdf, 0xa3}) && bytes.Contains(data[:min(len(data), 128)], []byte("\x42\x82\x84webm")) && bytes.Contains(data, []byte{0x18, 0x53, 0x80, 0x67}) && bytes.Contains(data, []byte{0x16, 0x54, 0xae, 0x6b})
	return data, ".webm", ok
}

// Accept self-contained ISO BMFF files within the existing revision size budget.
func videoPayload(value string) ([]byte, bool) {
	if len(value) > base64.StdEncoding.EncodedLen(maxClipBytes) {
		return nil, false
	}
	data, err := base64.StdEncoding.DecodeString(value)
	if err != nil || len(data) > maxClipBytes || len(data) < 24 || string(data[4:8]) != "ftyp" {
		return nil, false
	}
	var movie, frames bool
	for rest := data; len(rest) > 0; {
		if len(rest) < 8 {
			return nil, false
		}
		size := int(binary.BigEndian.Uint32(rest))
		if size < 8 || size > len(rest) {
			return nil, false
		}
		switch string(rest[4:8]) {
		case "moov":
			movie = true
		case "mdat":
			frames = true
		}
		rest = rest[size:]
	}
	return data, movie && frames
}

func (s Website) validClip(key string) bool {
	if identifier.MatchString(key) && (strings.HasPrefix(s.Uploads[key], videoPrefix) || strings.HasPrefix(s.Uploads[key], webmPrefix)) {
		return true
	}
	if s.premium() {
		return key == "workshop-meter"
	}
	return key == "headlight" || key == "brake-disc"
}

func (s Website) validNavigation(links []string) bool {
	if len(links) > 8 {
		return false
	}
	for i, slug := range links {
		if slug == "service-detail" || slices.Contains(links[:i], slug) || !slices.ContainsFunc(s.Pages, func(p Page) bool { return p.Slug == slug }) {
			return false
		}
	}
	return true
}

func (s *Website) change(e Edit) error {
	bad := problem(422, "unsupported change or invalid value")
	if e.Operation == "apply-editorial-homepage" && s.globalDesign() {
		s.applyEditorialHomepage()
		return nil
	}
	if e.Operation == "apply-inspection-design" && s.globalDesign() {
		s.applyInspectionDesign()
		return nil
	}
	if e.Operation == "enable-global-design" && s.chiavari() {
		s.Data["chiavariDesign"] = raw(1)
		return nil
	}
	if e.Operation == "global-design" && s.globalDesign() && slices.Contains(registry.ChiavariControls[e.Key], e.Value) {
		s.Theme[e.Key] = e.Value
		return nil
	}
	if imported(*s) && !(inSet(e.Operation, "text move remove duplicate visibility page-name") || e.Operation == "add" && e.Value == "text") {
		return bad
	}
	if e.Operation == "navigation" && s.premium() {
		if e.Value == "" {
			s.Navigation = nil
			return nil
		}
		links := strings.Split(e.Value, ",")
		if !s.validNavigation(links) {
			return bad
		}
		s.Navigation = links
		return nil
	}
	if e.Operation == "brand" {
		if !(s.premium() || s.globalDesign()) || !inSet(e.Key, "light dark favicon") || (e.Value != "" && !s.hasAsset(e.Value)) {
			return bad
		}
		if s.Brand == nil {
			s.Brand = map[string]string{}
		}
		if e.Value == "" {
			delete(s.Brand, e.Key)
		} else {
			s.Brand[e.Key] = e.Value
		}
		return nil
	}
	if e.Operation == "style" {
		blocks := s.SharedSections
		if e.Page != "shared" {
			page := slices.IndexFunc(s.Pages, func(p Page) bool { return p.Slug == e.Page })
			if page < 0 {
				return bad
			}
			blocks = s.Pages[page].Sections
		}
		for i := range blocks {
			b := &blocks[i]
			if b.ID != e.Section {
				continue
			}
			if !s.studioEdition() && !headerLayoutStyle(b.Type, e.Key) {
				return bad
			}
			if !s.supportedStyle(b.Type, e.Key, e.Value) || e.Key == "aboutMode" && (b.Purpose != "about-story" || !s.premium()) {
				return bad
			}
			if e.Key == "sectionDivider" {
				delete(b.Style, "logoDivider")
			}
			if e.Value == "default" {
				delete(b.Style, e.Key)
				return nil
			}
			if b.Style == nil {
				b.Style = map[string]string{}
			}
			b.Style[e.Key] = e.Value
			return nil
		}
		return bad
	}
	if e.Operation == "upload-video" {
		if !(s.studioEdition() || s.chiavari()) || !identifier.MatchString(e.Key) || s.Uploads[e.Key] != "" {
			return bad
		}
		prefix := videoPrefix
		if e.Original == "webm" {
			prefix = webmPrefix
		} else if e.Original != "" && e.Original != "mp4" {
			return bad
		}
		if _, _, ok := galleryVideo(prefix + e.Value); !ok {
			return problem(422, "Choose an MP4 or WebM video up to 4 MiB.")
		}
		if s.Uploads == nil {
			s.Uploads = map[string]string{}
		}
		s.Uploads[e.Key] = prefix + e.Value
		return nil
	}
	if e.Operation == "upload" {
		if !identifier.MatchString(e.Key) || len(e.Value) > 180000 {
			return bad
		}
		if _, ok := s.Uploads[e.Key]; ok {
			return bad
		}
		data, err := base64.StdEncoding.DecodeString(e.Value)
		if err != nil {
			return bad
		}
		cfg, kind, err := image.DecodeConfig(bytes.NewReader(data))
		if err != nil || (kind != "jpeg" && kind != "png") || cfg.Width > 2500 || cfg.Height > 2500 {
			return bad
		}
		img, _, err := image.Decode(bytes.NewReader(data))
		if err != nil {
			return bad
		}
		var buf bytes.Buffer
		prefix := "data:image/jpeg;base64,"
		if kind == "png" {
			err = png.Encode(&buf, img)
			prefix = pngPrefix
		} else {
			err = jpeg.Encode(&buf, img, &jpeg.Options{Quality: 84})
		}
		if buf.Len() > 180000 {
			return bad
		}
		if err != nil {
			return bad
		}
		if s.Uploads == nil {
			s.Uploads = map[string]string{}
		}
		s.Uploads[e.Key] = prefix + base64.StdEncoding.EncodeToString(buf.Bytes())
		return nil
	}
	if len(e.Value) > 1800 {
		return bad
	}
	if e.Operation == "business" && slices.Contains([]string{"name", "legalName", "address", "city", "phone", "email", "piva", "tagline", "openingHours", "sampleHours", "specialties", "googleRating", "googleReviewCount", "gbpUrl"}, e.Key) {
		if len(e.Value) > 200 && e.Key != "gbpUrl" || e.Key == "phone" && e.Value != "" && !phonePattern.MatchString(e.Value) {
			return bad
		}
		if e.Value != "" {
			switch e.Key {
			case "gbpUrl":
				if !validGoogleListing(e.Value) {
					return bad
				}
			case "googleRating":
				if !googleRating.MatchString(e.Value) {
					return bad
				}
				e.Value = strings.ReplaceAll(e.Value, ".", ",")
			case "googleReviewCount":
				if !googleReviewCount.MatchString(e.Value) {
					return bad
				}
			}
		}
		if e.Key == "email" && e.Value != "" {
			address, err := mail.ParseAddress(e.Value)
			if err != nil || address.Address != e.Value {
				return bad
			}
		}
		var shop map[string]any
		if json.Unmarshal(s.Data["shop"], &shop) != nil {
			return bad
		}
		if e.Key == "gbpUrl" && shop[e.Key] != e.Value {
			delete(shop, "googleRating")
			delete(shop, "googleReviewCount")
		}
		shop[e.Key] = e.Value
		if e.Key == "phone" {
			shop["phoneDisplay"] = e.Value
		}
		s.Data["shop"] = raw(shop)
		return nil
	}
	if e.Operation == "card-add" || e.Operation == "card-remove" || e.Operation == "card-move" {
		var cards []map[string]string
		if json.Unmarshal(s.Data["services"], &cards) != nil {
			return bad
		}
		if e.Operation == "card-move" {
			if !s.premium() || e.Index < 0 || e.Index >= len(cards) || cards[e.Index]["id"] != e.Key || !inSet(e.Value, "up down") {
				return bad
			}
			to := e.Index - 1
			if e.Value == "down" {
				to = e.Index + 1
			}
			if to < 0 || to >= len(cards) {
				return bad
			}
			cards[to], cards[e.Index] = cards[e.Index], cards[to]
			s.Data["services"] = raw(cards)
			return nil
		}
		if e.Operation == "card-remove" {
			if e.Index < 0 || e.Index >= len(cards) {
				return bad
			}
			s.Data["services"] = raw(slices.Delete(cards, e.Index, e.Index+1))
			return nil
		}
		if len(cards) >= 32 {
			return bad
		}
		if e.Key != "" {
			name := strings.TrimSpace(e.Value)
			if !s.premium() || !strings.HasPrefix(e.Key, "custom-") || !identifier.MatchString(e.Key) || name == "" || len(name) > 160 || slices.ContainsFunc(cards, func(c map[string]string) bool { return c["id"] == e.Key }) {
				return bad
			}
			cards = append(cards, map[string]string{"id": e.Key, "name": name, "short": "", "description": "", "img": servicePhoto(e.Key, len(cards))})
			s.Data["services"] = raw(cards)
			return nil
		}
		for _, c := range cards {
			if c["id"] == e.Value {
				return bad
			}
		}
		baseCatalog, err := starterServiceCatalog()
		if err != nil {
			return err
		}
		catalog := make([]map[string]string, 0, len(baseCatalog)+4+len(registry.WorkshopServices))
		catalog = append(catalog, baseCatalog...)
		catalog = append(catalog, bodyworkCards()...)
		if s.premium() {
			catalog = append(catalog, registry.WorkshopServices...)
		}
		for _, entry := range catalog {
			c := maps.Clone(entry)
			if c["id"] == e.Value {
				if s.premium() {
					c["img"] = servicePhoto(c["id"], 0)
				}
				seedServiceSample(c)
				s.Data["services"] = raw(append(cards, c))
				return nil
			}
		}
		return bad
	}
	if e.Operation == "font" && slices.Contains([]string{"font-display", "font-body"}, e.Key) && slices.Contains([]string{"'Outfit', sans-serif", "'Roboto', sans-serif", "Georgia, serif", "system-ui, sans-serif"}, e.Value) {
		s.Theme[e.Key] = e.Value
		return nil
	}
	cardField := slices.Contains([]string{"name", "short", "description", "img"}, e.Key)
	offer := e.Operation == "card" && offerCardValue(e.Key, e.Value)
	cardField = cardField || offer
	if s.premium() || s.globalDesign() {
		_, illustration := registry.AutomotiveIcons[e.Value]
		cardField = cardField || e.Key == "serviceIcon" && (illustration || e.Value == "auto")
		_, icon := registry.CardIcons[e.Value]
		cardField = cardField || s.premium() && e.Key == "symbol" && (icon || e.Value == "auto") || e.Key == "destination" && inSet(e.Value, "detail estimate services")
	}
	if e.Operation == "card" && cardField && (strings.TrimSpace(e.Value) != "" || offer) {
		var cards []map[string]string
		if err := json.Unmarshal(s.Data["services"], &cards); err != nil {
			return bad
		}
		if e.Index < 0 || e.Index >= len(cards) || e.Key == "img" && !s.hasAsset(e.Value) {
			return bad
		}
		if e.Key == "serviceIcon" && e.Value == "auto" || offer && strings.TrimSpace(e.Value) == "" {
			delete(cards[e.Index], e.Key)
		} else {
			cards[e.Index][e.Key] = strings.TrimSpace(e.Value)
		}
		s.Data["services"] = raw(cards)
		return nil
	}
	idUsed := func(id string) bool {
		for _, b := range s.SharedSections {
			if b.ID == id {
				return true
			}
		}
		for _, p := range s.Pages {
			for _, b := range p.Sections {
				if b.ID == id {
					return true
				}
			}
		}
		return false
	}
	if e.Operation == "page-add" {
		if !identifier.MatchString(e.Page) || !strings.HasPrefix(e.Page, "page-") || len(s.Pages) >= 40 || strings.TrimSpace(e.Value) == "" {
			return bad
		}
		for _, p := range s.Pages {
			if p.Slug == e.Page {
				return bad
			}
		}
		s.Pages = append(s.Pages, Page{Slug: e.Page, Title: e.Value, Sections: []Section{}})
		return nil
	}
	if e.Page == "shared" {
		i := slices.IndexFunc(s.SharedSections, func(b Section) bool { return b.ID == e.Section })
		if i < 0 {
			return bad
		}
		b := &s.SharedSections[i]
		if e.Operation == "visibility" {
			b.Hidden = !b.Hidden
			return nil
		}
		if s.globalDesign() && b.Type == "footer" {
			if e.Operation == "layout" && s.permitsLayout("footer", e.Value, "hosted") {
				b.prepareWorkshopLayout(e.Value)
				return nil
			}
			if inSet(b.Layout["mode"], "footer-white footer-midnight") {
				switch e.Operation {
				case "text":
					if e.Key == "social" {
						if !validSocial(e.Value) {
							return problem(422, "Check the social links: each one needs the full address copied from that platform.")
						}
						b.Content[e.Key] = e.Value
						return nil
					}
					if (e.Key == "linkArrow" && inSet(e.Value, "right diagonal hidden")) || (e.Key == "socialStyle" && inSet(e.Value, "outline solid brand network")) {
						b.Content[e.Key] = e.Value
						return nil
					}
					if inSet(e.Key, "facebook instagram youtube") && !validProfileURL(e.Key, e.Value) {
						return problem(422, "Enter an HTTPS profile URL on "+e.Key+".com.")
					}
					if !inSet(e.Key, "facebook instagram youtube footerBadge footerHighlights") {
						return bad
					}
					b.Content[e.Key] = e.Value
					return nil
				case "media":
					if e.Index != 0 || len(b.Media) == 0 {
						return bad
					}
					if e.Key == "asset" && s.hasAsset(e.Value) {
						b.Media[0].Asset = e.Value
						return nil
					}
					if e.Key == "caption" {
						b.Media[0].Caption = e.Value
						return nil
					}
				}
			}
		}
		if !s.premium() || !inSet(b.Type, "header footer") {
			return bad
		}
		switch e.Operation {
		case "duplicate":
			if !identifier.MatchString(e.Key) || idUsed(e.Key) || len(s.SharedSections) >= 20 {
				return bad
			}
			var clone Section
			if err := json.Unmarshal(raw(b), &clone); err != nil {
				return err
			}
			clone.ID = e.Key
			s.SharedSections = slices.Insert(s.SharedSections, i+1, clone)
		case "move":
			if e.Index < 0 || e.Index >= len(s.SharedSections) || !inSet(e.Value, "top bottom") {
				return bad
			}
			moved := *b
			moved.Placement = e.Value
			s.SharedSections = slices.Insert(slices.Delete(s.SharedSections, i, i+1), e.Index, moved)
		case "remove":
			if slices.IndexFunc(s.SharedSections, func(other Section) bool { return other.Type == b.Type && other.ID != b.ID }) < 0 {
				return bad
			}
			s.SharedSections = slices.Delete(s.SharedSections, i, i+1)
		case "text":
			if e.Key != "title" || len(e.Value) > 200 {
				return bad
			}
			if b.Content == nil {
				b.Content = map[string]string{}
			}
			b.Content["title"] = e.Value
		default:
			return bad
		}
		return nil
	}
	for j := range s.Pages {
		p := &s.Pages[j]
		if p.Slug != e.Page {
			continue
		}
		switch e.Operation {
		case "page-name":
			if strings.TrimSpace(e.Value) == "" {
				return bad
			}
			p.Title = e.Value
			return nil
		case "page-seo":
			limit := map[string]int{"title": 70, "description": 200}[e.Key]
			value := strings.TrimSpace(e.Value)
			key := p.Slug
			if p.Slug == "service-detail" {
				var cards []map[string]string
				json.Unmarshal(s.Data["services"], &cards)
				if !slices.ContainsFunc(cards, func(c map[string]string) bool { return c["id"] == e.Section }) {
					return bad
				}
				key = "service-" + e.Section
			}
			if limit == 0 || len([]rune(value)) > limit || strings.ContainsAny(value, "\r\n") {
				return bad
			}
			var seo map[string]map[string]string
			json.Unmarshal(s.Data["seo"], &seo)
			if seo == nil {
				seo = map[string]map[string]string{}
			}
			if seo[key] == nil {
				seo[key] = map[string]string{}
			}
			seo[key][e.Key] = value
			if value == "" {
				delete(seo[key], e.Key)
			}
			s.Data["seo"] = raw(seo)
			return nil
		case "page-slug":
			next := "page-" + strings.TrimPrefix(e.Value, "page-")
			if !strings.HasPrefix(p.Slug, "page-") || !identifier.MatchString(next) || len(next) < 7 || slices.ContainsFunc(s.Pages, func(q Page) bool { return q.Slug == next }) {
				return bad
			}
			var moved map[string]string
			var seo map[string]map[string]string
			json.Unmarshal(s.Data["redirects"], &moved)
			json.Unmarshal(s.Data["seo"], &seo)
			if moved == nil {
				moved = map[string]string{}
			}
			for from, to := range moved {
				if to == p.Slug {
					moved[from] = next
				}
			}
			delete(moved, next)
			moved[p.Slug] = next
			s.Data["redirects"] = raw(moved)
			if seo[p.Slug] != nil {
				seo[next] = seo[p.Slug]
				delete(seo, p.Slug)
				s.Data["seo"] = raw(seo)
			}
			for i, slug := range s.Navigation {
				if slug == p.Slug {
					s.Navigation[i] = next
				}
			}
			retarget := func(list []Section) {
				for _, b := range list {
					for _, key := range []string{"target", "secondaryTarget"} {
						if b.Content[key] == p.Slug {
							b.Content[key] = next
						}
					}
				}
			}
			retarget(s.SharedSections)
			for _, q := range s.Pages {
				retarget(q.Sections)
			}
			p.Slug = next
			return nil
		case "page-remove":
			if !strings.HasPrefix(p.Slug, "page-") {
				return bad
			}
			s.Pages = slices.Delete(s.Pages, j, j+1)
			s.Navigation = slices.DeleteFunc(s.Navigation, func(slug string) bool { return slug == e.Page })
			var moved map[string]string
			var seo map[string]map[string]string
			json.Unmarshal(s.Data["redirects"], &moved)
			json.Unmarshal(s.Data["seo"], &seo)
			maps.DeleteFunc(moved, func(_, to string) bool { return to == e.Page })
			delete(seo, e.Page)
			if s.Data["redirects"] != nil {
				s.Data["redirects"] = raw(moved)
			}
			if s.Data["seo"] != nil {
				s.Data["seo"] = raw(seo)
			}
			return nil
		case "add":
			if !identifier.MatchString(e.Key) || idUsed(e.Key) || len(p.Sections) >= 60 {
				return bad
			}
			if string(s.Data["chiavariOutline"]) == "1" && strings.HasPrefix(e.Value, "chiavari-") {
				seed, err := recipeSeed(recipes.ChiavariTemplate)
				if err != nil {
					return err
				}
				template, err := chiavariTemplate(seed)
				if err != nil {
					return err
				}
				for _, section := range template.Pages[0].Sections {
					if e.Value == "chiavari-"+section.ID {
						section.ID = e.Key
						p.Sections = append(p.Sections, section)
						return nil
					}
				}
				return bad
			}
			section := Section{ID: e.Key, Type: e.Value, Variant: "section", Layout: map[string]string{"mode": "original"}, Content: map[string]string{"title": "New section", "body": ""}, Media: []Media{}, Behaviors: []string{}}
			sectionPurpose := e.Value
			preset, isPreset := registry.Presets[sectionPurpose]
			if isPreset && !s.studioEdition() {
				return bad
			}
			if isPreset && preset.Type != "" {
				e.Value = preset.Type
				section.Type = preset.Type
			}
			if isPreset && preset.Type == "" {
				section.Type = "text"
				section.Content = map[string]string{"title": preset.Title, "body": preset.Body}
			} else if e.Value == "partner-logos" {
				if !s.studioEdition() {
					return bad
				}
				section.Content = map[string]string{"title": "I nostri partner", "body": ""}
			} else if e.Value == "map" {
				section = locationSection(e.Key)
				if s.studioEdition() {
					section.Content["provider"] = "osm"
					section.Content["zoom"] = "16"
				}
			} else if e.Value != "text" {
				if !automotiveSections[e.Value].Insertable {
					return bad
				}
				seed, err := recipeSeed("auto/repair/alpha@1")
				if err != nil {
					return err
				}
				edition := 1
				if s.premium() {
					edition = 2
				}
				template, err := generateEdition(seed, "Create an automotive workshop website.", edition)
				if err != nil {
					return err
				}
				// Copy this website's authored instance when available.
				candidates := append(slices.Clone(s.Pages[0].Sections), template.Pages[0].Sections...)
				for _, b := range candidates {
					if b.Type == e.Value {
						if err = json.Unmarshal(raw(b), &section); err != nil {
							return err
						}
						section.ID = e.Key
						section.Variant = "section"
						section.Hidden = false
						break
					}
				}
				if !s.studioEdition() {
					section.Style = nil
					if section.Layout["mode"] == "immersive" || section.Layout["mode"] == "spotlight" {
						section.Layout["mode"] = "original"
					}
					if e.Value == "hero" {
						section.Content = map[string]string{"title": "New heading", "eyebrow": ""}
					}
				}
			}
			if isPreset {
				section.Purpose = sectionPurpose
				if sectionPurpose == "promotion" {
					section.Content["eyebrow"] = "Proposte stagionali"
				}
				if len(preset.Items) > 0 {
					section.Items = slices.Clone(preset.Items)
				}
				section.Content["title"] = preset.Title
				if preset.Body != "" {
					section.Content["body"] = preset.Body
				}
			}
			s.prepareWorkshopSection(&section)
			p.Sections = append(p.Sections, section)
			return nil
		}
		for i := range p.Sections {
			b := &p.Sections[i]
			if b.ID != e.Section {
				continue
			}
			switch e.Operation {
			case "hero-reason":
				if !s.globalDesign() || b.Type != "hero" || b.Content["factSource"] != "reasons" {
					return bad
				}
				if e.Key == "add" {
					if len(b.Cards) >= 4 || strings.TrimSpace(e.Value) == "" || len([]rune(e.Value)) > 600 {
						return bad
					}
					b.Cards = append(b.Cards, map[string]string{"title": e.Value})
					return nil
				}
				if e.Index < 0 || e.Index >= len(b.Cards) {
					return bad
				}
				if e.Key == "remove" {
					if len(b.Cards) == 1 {
						return bad
					}
					b.Cards = slices.Delete(b.Cards, e.Index, e.Index+1)
					return nil
				}
				if !validHeroReasonField(e.Key, e.Value) {
					return bad
				}
				b.Cards[e.Index][e.Key] = e.Value
				return nil
			case "logo-set":
				if b.Type != "partner-logos" || !s.hasAsset(e.Value) || e.Original != "" && !s.hasAsset(e.Original) || e.Index < -1 || e.Index >= len(b.Media) {
					return bad
				}
				if e.Key != "" && !slices.ContainsFunc(strings.Split(b.Content["brands"], "\n"), func(name string) bool { return strings.TrimSpace(name) == e.Key }) {
					return bad
				}
				if e.Index == -1 {
					if len(b.Media) >= 24 || e.Key != "" && slices.ContainsFunc(b.Media, func(m Media) bool { return m.Partner == e.Key }) {
						return bad
					}
					b.Media = append(b.Media, Media{Partner: e.Key})
					e.Index = len(b.Media) - 1
				}
				m := &b.Media[e.Index]
				if m.Partner != e.Key {
					return bad
				}
				m.Asset = e.Value
				m.Original = e.Original
				return nil
			case "logo-add":
				if b.Type != "partner-logos" || len(b.Media) >= 24 || !s.hasAsset(e.Value) {
					return bad
				}
				b.Media = append(b.Media, Media{Asset: e.Value})
				return nil
			case "logo-remove":
				if b.Type != "partner-logos" || e.Index < 0 || e.Index >= len(b.Media) {
					return bad
				}
				b.Media = slices.Delete(b.Media, e.Index, e.Index+1)
				return nil
			case "gallery-add", "gallery-remove":
				if b.Type != "gallery" || !(s.premium() || s.chiavari()) {
					return bad
				}
				if e.Operation == "gallery-remove" {
					if e.Index < 0 || e.Index >= len(b.Media) {
						return bad
					}
					b.Media = slices.Delete(b.Media, e.Index, e.Index+1)
					return nil
				}
				if len(b.Media) >= 24 {
					return bad
				}
				m := Media{Asset: e.Value}
				if _, _, ok := galleryVideo(s.Uploads[e.Value]); ok {
					m.Kind = "video"
				} else if !s.hasAsset(e.Value) {
					return bad
				}
				b.Media = append(b.Media, m)
				return nil
			case "review-add", "review-remove":
				if b.Type != "reviews" || (s.Theme["ab-composition"] != "panorama" && !(s.globalDesign() && inSet(b.Layout["mode"], "review-cards review-quotes"))) {
					return bad
				}
				if e.Operation == "review-add" {
					if len(b.Cards) >= 12 {
						return bad
					}
					b.Cards = append(b.Cards, maps.Clone(registry.CardExamples["reviews"][0]))
					return nil
				}
				if len(b.Cards) <= 1 || e.Index < 0 || e.Index >= len(b.Cards) {
					return bad
				}
				b.Cards = slices.Delete(b.Cards, e.Index, e.Index+1)
				return nil
			case "pattern-card":
				return s.editPatternCard(b, e)
			case "about-photo-add":
				if b.Purpose != "about-story" || len(b.Media) >= 12 || !s.hasAsset(e.Value) {
					return bad
				}
				b.Media = append(b.Media, Media{Asset: e.Value})
				return nil
			case "about-photo-remove":
				if b.Purpose != "about-story" || len(b.Media) <= 1 || e.Index < 0 || e.Index >= len(b.Media) {
					return bad
				}
				b.Media = slices.Delete(b.Media, e.Index, e.Index+1)
				return nil
			case "text":
				if b.Purpose == "final-cta" && s.premium() && (e.Key == "secondary" || e.Key == "secondaryTarget" && slices.ContainsFunc(s.Pages, func(p Page) bool { return p.Slug == e.Value && p.Slug != "service-detail" })) {
					b.Content[e.Key] = e.Value
					return nil
				}
				if _, ok := registry.Presets["about-story"].Profile[e.Key]; ok && b.Purpose == "about-story" && e.Key != "target" {
					b.Content[e.Key] = e.Value
					return nil
				}
			case "benefit-band":
				if !s.globalDesign() || b.Type != "text" || b.Purpose != "benefit" || len(b.Items) == 0 || len(b.Media) == 0 {
					return bad
				}
				b.useBenefitBand()
				return nil
			case "benefit-example":
				if !s.premium() || string(s.Data["productCatalog"]) == "true" || b.Purpose != "benefit" || b.Type != "text" || len(b.Media) == 0 {
					return bad
				}
				preset := registry.Presets["benefit"]
				b.Content["eyebrow"] = "Officina in Lombardia"
				b.Content["title"] = preset.Title
				b.Content["body"] = preset.Body
				b.Items = nil
				s.prepareWorkshopSection(b)
				return nil
			case "entry-add":
				if len(b.Items) == 0 || len(b.Items) >= 12 || b.Layout["mode"] == "photo-steps" && len(b.Items) >= 4 {
					return bad
				}
				item := Entry{"Nuovo passaggio", "Descrivi cosa preparare per questo passaggio."}
				if b.Purpose == "benefit" {
					item = Entry{Title: "Nuovo motivo"}
				}
				if b.Type == "faq" {
					item = Entry{"Quali dettagli posso aggiungere?", "Indica le informazioni utili per valutare il tuo caso."}
				}
				if b.Layout["mode"] == "photo-steps" {
					if len(b.Items) == 3 {
						item = Entry{"Ritira la tua auto", "Rivediamo insieme gli interventi eseguiti e i prossimi controlli."}
					}
					b.Media = append(b.Media, Media{Asset: "atelier-bay.jpg", Caption: "Postazione di lavoro"})
				}
				b.Items = append(b.Items, item)
				return nil
			case "entry-remove":
				if len(b.Items) < 2 || e.Index < 0 || e.Index >= len(b.Items) {
					return bad
				}
				if b.Type == "process" && len(b.Media) == len(b.Items) {
					b.Media = slices.Delete(b.Media, e.Index, e.Index+1)
				}
				b.Items = slices.Delete(b.Items, e.Index, e.Index+1)
				return nil
			case "remove":
				p.Sections = slices.Delete(p.Sections, i, i+1)
				return nil
			case "visibility":
				b.Hidden = !b.Hidden
				return nil
			case "duplicate":
				if !identifier.MatchString(e.Key) || idUsed(e.Key) || len(p.Sections) >= 60 {
					return bad
				}
				var clone Section
				json.Unmarshal(raw(b), &clone)
				clone.ID = e.Key
				p.Sections = slices.Insert(p.Sections, i+1, clone)
				return nil
			}
		}
	}
	return s.edit(e)
}
func (s *store) compose(w http.ResponseWriter, r *http.Request) error {
	var patch changes
	if err := decode(r, &patch); err != nil {
		return err
	}
	if len(patch.Edits) > 160 || patch.Restore < 0 {
		return problem(422, "edit limit exceeded")
	}
	ctx := r.Context()
	action := r.PathValue("action")
	readOnly := action == "draft" || action == "canvas"
	var (
		tx *sql.Tx
		q  queryer = s.db
	)
	if !readOnly || patch.Restore > 0 {
		var err error
		tx, err = s.db.BeginTx(ctx, &sql.TxOptions{ReadOnly: readOnly})
		if err != nil {
			return err
		}
		defer tx.Rollback()
		q = tx
	}
	d, err := read(ctx, q, r.PathValue("id"), owner(r), 0, false)
	if err != nil {
		return err
	}
	if patch.Base != d.Revision {
		return problem(409, "The saved revision changed. Reload before applying your changes.")
	}
	if patch.Restore > 0 {
		old, err := read(ctx, q, d.ID, d.Owner, patch.Restore, false)
		if err != nil {
			return err
		}
		d.Website = old.Website
	}
	d.prepareWorkshopSections()
	for _, e := range patch.Edits {
		if err = d.Website.change(e); err != nil {
			return err
		}
	}
	var encoded []byte
	if action == "preview" || action == "save" || len(patch.Edits) > 0 || patch.Restore > 0 {
		encoded, err = json.Marshal(d.Website)
		if err != nil {
			return err
		}
		if len(encoded) > maxRevisionBytes {
			return problem(422, "revision exceeds 7 MiB; choose smaller media")
		}
	}
	if action == "preview" {
		key := "tmp-" + token()
		if _, err = tx.ExecContext(ctx, "INSERT INTO draft_previews(project,token,website) VALUES(?,?,?)", d.ID, key, encoded); err != nil {
			return err
		}
		if _, err = tx.ExecContext(ctx, "DELETE FROM draft_previews WHERE project=? AND rowid NOT IN (SELECT rowid FROM draft_previews WHERE project=? ORDER BY rowid DESC LIMIT 4)", d.ID, d.ID); err != nil {
			return err
		}
		if err = tx.Commit(); err != nil {
			return err
		}
		writeJSON(w, 200, map[string]string{"snapshot": key})
		return nil
	}
	if action == "canvas" && imported(d.Website) {
		var pkg packageData
		json.Unmarshal(d.Data["package"], &pkg)
		for _, p := range d.Pages {
			if p.Slug == r.URL.Query().Get("page") {
				w.Header().Set("Content-Type", "text/html; charset=utf-8")
				_, err := w.Write(importPage(d.Website, pkg, p, true, "/preview/"+d.ID+"/"))
				return err
			}
		}
		return problem(404, "unknown page")
	}
	if action == "draft" {
		d.editorIconDefaults()
		writeJSON(w, 200, d.editorView())
		return nil
	}
	if action != "save" {
		return problem(404, "unknown operation")
	}
	if len(patch.Edits) == 0 && patch.Restore == 0 {
		return problem(422, "no changes to save")
	}
	d.Revision++
	if err = saveBytes(ctx, tx, d.ID, d.Revision, d.Owner, encoded); err != nil {
		return err
	}
	if _, err = tx.ExecContext(ctx, "UPDATE projects SET head=? WHERE id=?", d.Revision, d.ID); err != nil {
		return err
	}
	if err = tx.Commit(); err != nil {
		return err
	}
	writeJSON(w, 200, d.Summary)
	return nil
}

// recipeSeed returns a registered recipe or an error; callers must not continue with an empty seed.
func recipeSeed(key string) ([]byte, error) {
	seed, ok := recipes.Load(key)
	if !ok || len(seed) == 0 {
		return nil, errors.New("recipe " + key + " is unavailable")
	}
	return seed, nil
}
func editor(c Config) (http.Handler, error) {
	if len(c.EditorKey) < 32 {
		return nil, errors.New("missing editor configuration: EditorKey must be at least 32 characters")
	}
	m := http.NewServeMux()
	for route, name := range map[string]string{"GET /editor/{id}": "editor.html", "GET /editor.js": "editor.js", "GET /partner-logo-worker.js": "partner-logo-worker.js", "GET /editor.css": "editor.css", "GET /sections.json": "sections.json"} {
		m.HandleFunc(route, func(w http.ResponseWriter, r *http.Request) {
			data, err := shell.ReadFile("ui/" + name)
			if err != nil {
				http.NotFound(w, r)
				return
			}
			typ := "text/html; charset=utf-8"
			if strings.HasSuffix(name, ".json") {
				typ = "application/json"
			}
			if strings.HasSuffix(name, ".js") {
				typ = "application/javascript"
			} else if strings.HasSuffix(name, ".css") {
				typ = "text/css"
				scale, _ := shell.ReadFile("ui/accent-scale.css")
				data = append(scale, data...)
			}
			w.Header().Set("Content-Type", typ)
			w.Write(data)
		})
	}
	return serviceAuth(c.EditorKey, m), nil
}
