package main

import (
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/url"
	"os"
	"sort"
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
	URL                string  `json:"url"`
	Status             string  `json:"status"`
}

type observation struct {
	ID, MetricID, GeographyID, Sector, Label, Date, Unit, SourceURL, Status, SourceHash string
	QualityFlag, SuppressionStatus, Level                                               string
	Year                                                                                int
	Partial, ComparisonEligible                                                         bool
	ValueNumeric                                                                        *float64
	License                                                                             struct{ ID, Attribution, Redistribution string }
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
	u, err := url.Parse(r.SourceURL)
	hash, hashErr := hex.DecodeString(r.SourceHash)
	return err == nil && u.Scheme == "https" && u.Hostname() != "" && u.User == nil &&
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
	for _, n := range geo.Nodes {
		if n.CountryCode == "IT" && (n.Level == "admin1" || n.Level == "admin2") {
			locations[n.ID] = n.Name + ", Italy"
		}
	}
	var it struct{ Observations []observation }
	if err := read("../site-next/src/data/pulse-italy/observations.json", &it); err != nil {
		return nil, err
	}
	var rows []observation
	for _, r := range it.Observations {
		if r.Year >= 2022 && (r.Level == "admin1" || r.Level == "admin2") {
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
			Unit: r.Unit, Source: r.License.Attribution, URL: r.SourceURL, Status: r.Status,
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
