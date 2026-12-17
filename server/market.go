package main

import (
	"bytes"
	"compress/gzip"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"mime"
	"net/http"
	"net/url"
	"os"
	"sort"
	"strconv"
	"strings"
	"sync"
)

// Indicator is the authenticated workspace projection of the Pulse catalog.
// Never send the raw catalog, listing contacts or internal publication metadata.
type Indicator struct {
	ID                 string  `json:"id"`
	MetricID           string  `json:"metricId"`
	GeographyID        string  `json:"geographyId"`
	ComparisonEligible bool    `json:"comparisonEligible"`
	Location           string  `json:"location"`
	Industry           string  `json:"industry"`
	Indicator          string  `json:"indicator"`
	Period             string  `json:"period"`
	Value              float64 `json:"value"`
	Unit               string  `json:"unit"`
	Source             string  `json:"source"`
	SourceKey          string  `json:"sourceKey"`
	LicenseID          string  `json:"licenseId"`
	LicenseURL         string  `json:"licenseUrl"`
	Status             string  `json:"status"`
}

type observation struct {
	ID, MetricID, GeographyID, Sector, Label, Date, Unit, SourceURL, Status, SourceHash string
	QualityFlag, SuppressionStatus, Level                                               string
	Partial, ComparisonEligible                                                         bool
	ValueNumeric                                                                        *float64
	License                                                                             struct{ ID, URL, Attribution, Redistribution string }
}

func sourceLink(raw string) bool {
	u, err := url.Parse(raw)
	return err == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil
}

func (r observation) eligible() bool {
	license := r.License
	switch license.ID {
	case "Eurostat reuse policy", "ISTAT-open-data", "CC-BY-4.0", "US-Gov-Public-Domain", "Public domain (U.S. Government work)":
	default:
		return false
	}
	switch license.Redistribution {
	case "permitted", "attribution-required", "allowed-with-attribution", "":
	default:
		return false
	}
	hash, hashErr := hex.DecodeString(r.SourceHash)
	return sourceLink(r.SourceURL) && sourceLink(license.URL) &&
		hashErr == nil && len(hash) == 32 && license.Attribution != "" && r.ID != "" && r.Label != "" &&
		r.Date != "" && r.Unit != "" && r.Sector != "" && r.ValueNumeric != nil && !r.Partial &&
		(r.Status == "actual" || r.Status == "estimate") && r.QualityFlag == "" && r.SuppressionStatus == "not-suppressed"
}

// Fixed deployment paths only. Missing geography coverage is never imputed.
var market = sync.OnceValues(func() ([]Indicator, error) {
	const root = "../site-next/pulse/api/v1/"
	read := func(file string, dst any) error {
		b, err := os.ReadFile(file)
		if err != nil {
			return err
		}
		return json.Unmarshal(b, dst)
	}
	var geo struct {
		Nodes []struct{ ID, Name, CountryCode, Level string }
	}
	if err := read(root+"hierarchy.json", &geo); err != nil {
		return nil, err
	}
	locations := map[string]string{"IT": "Italy", "US": "United States"}
	// Keep the published NUTS area names. They have no exact counterpart
	// in the administrative hierarchy and must never be called cities.
	levels := map[string]string{}
	for _, n := range geo.Nodes {
		if n.CountryCode == "IT" && (n.Level == "admin1" || n.Level == "admin2" || n.Level == "statistical") {
			locations[n.ID] = n.Name + ", Italy"
			levels[n.ID] = n.Level
		}
	}
	var it struct{ Observations []observation }
	if err := read("../site-next/src/data/pulse-italy/observations.json", &it); err != nil {
		return nil, err
	}
	var rows []observation
	for _, r := range it.Observations {
		if level, ok := levels[r.GeographyID]; ok && r.Level == level {
			rows = append(rows, r)
		}
	}
	for _, country := range []string{"IT", "US"} {
		var d struct{ Catalog []observation }
		if err := read(root+"countries/"+country+".json", &d); err != nil {
			return nil, err
		}
		for _, r := range d.Catalog {
			if r.GeographyID == country {
				rows = append(rows, r)
			}
		}
	}
	sectors := map[string]string{"auto": "Automotive", "food": "Food", "hotel": "Hospitality", "restaurant": "Restaurants"}
	seen := map[string]bool{}
	out := make([]Indicator, 0, len(rows))
	for _, r := range rows {
		place := locations[r.GeographyID]
		if place == "" || !r.eligible() {
			continue
		}
		if seen[r.ID] {
			return nil, fmt.Errorf("duplicate Pulse observation %q", r.ID)
		}
		seen[r.ID] = true
		industry := sectors[r.Sector]
		if industry == "" {
			industry = r.Sector
		}
		if r.MetricID == "BEA:MVSALES:LIGHT_SAAR" {
			r.Unit = "million vehicles, seasonally adjusted annual rate"
		}
		out = append(out, Indicator{
			ID: r.ID, MetricID: r.MetricID, GeographyID: r.GeographyID, ComparisonEligible: r.ComparisonEligible,
			Location: place, Industry: industry, Indicator: r.Label, Period: r.Date, Value: *r.ValueNumeric,
			Unit: r.Unit, Source: r.License.Attribution, Status: r.Status,
			// Keep release comparisons exact without exposing a file link.
			SourceKey: fmt.Sprintf("%x", sha256.Sum256([]byte(r.SourceURL))),
			LicenseID: r.License.ID, LicenseURL: r.License.URL,
		})
	}
	if len(out) == 0 {
		return nil, fmt.Errorf("no eligible Pulse observations")
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].Period == out[j].Period {
			return out[i].ID < out[j].ID
		}
		return out[i].Period > out[j].Period
	})
	return out, nil
})

// Only the immutable market projection is shared in process. There
// are no passwords, session tokens or personalized fields in this payload.
var compressedMarket = sync.OnceValues(func() ([]byte, error) {
	rows, err := market()
	if err != nil {
		return nil, err
	}
	var out bytes.Buffer
	writer := gzip.NewWriter(&out)
	if err := json.NewEncoder(writer).Encode(rows); err != nil {
		return nil, err
	}
	if err := writer.Close(); err != nil {
		return nil, err
	}
	return out.Bytes(), nil
})

// Explicit gzip and identity preferences take priority over a wildcard.
func marketEncoding(header http.Header) string {
	weights := map[string]float64{}
	for _, h := range header.Values("Accept-Encoding") {
		for _, field := range strings.Split(h, ",") {
			coding, params, err := mime.ParseMediaType(strings.TrimSpace(field))
			if err != nil || (coding != "gzip" && coding != "identity" && coding != "*") {
				continue
			}
			q := 1.0
			if raw, found := params["q"]; found {
				q, err = strconv.ParseFloat(raw, 64)
				if err != nil || !(q >= 0 && q <= 1) {
					q = 0
				}
			}
			weights[coding] = q
		}
	}
	compressed, explicit := weights["gzip"]
	wildcard, star := weights["*"]
	if !explicit {
		compressed = wildcard
	}
	plain, explicit := weights["identity"]
	if compressed > 0 && compressed >= plain {
		return "gzip"
	}
	if plain > 0 || (!explicit && (!star || wildcard > 0)) {
		return "identity"
	}
	return ""
}

func serveMarket(w http.ResponseWriter, r *http.Request) {
	w.Header().Add("Vary", "Accept-Encoding")
	switch marketEncoding(r.Header) {
	case "gzip":
		data, err := compressedMarket()
		if err != nil {
			fail(w, 503, "Market data unavailable.")
			return
		}
		w.Header().Set("Content-Type", "application/json; charset=utf-8")
		w.Header().Set("Content-Encoding", "gzip")
		w.Write(data)
	case "identity":
		rows, err := market()
		if err != nil {
			fail(w, 503, "Market data unavailable.")
			return
		}
		respond(w, 200, rows)
	default:
		fail(w, 406, "Use gzip or identity encoding.")
	}
}
