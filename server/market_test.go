package main

import (
	"encoding/hex"
	"strings"
	"testing"
)

func TestMarketCoverage(t *testing.T) {
	rows, err := market()
	if err != nil {
		t.Fatal(err)
	}
	required := map[string]float64{
		"EUROSTAT:nama_10r_3gdp:ITG2D:A:MIO_EUR:2000": 6766.87,
		"EUROSTAT:nama_10r_2gdp:ITC1:A:MIO_EUR:2000":  98153.75,
		"EUROSTAT:nama_10r_2gdp:ITH1:A:MIO_EUR:2000":  14629.46,
		"EUROSTAT:nama_10_gdp:IT:A:CP_MEUR:2025":      2265002.5,
		"ISTAT:HH-CONSUMPTION:IT:MEAN:2025":           2782.36,
		"ISTAT:HH-CONSUMPTION:IT:FOOD:2025":           552.06,
		"BEA:MVSALES:US:LIGHT_SAAR:2026-10":           15.542,
	}
	locations, sectors, ids := map[string]bool{}, map[string]bool{}, map[string]bool{}
	for _, row := range rows {
		if row.MetricID == "" || row.GeographyID == "" {
			t.Fatalf("missing source identifiers on %q", row.ID)
		}
		if row.LicenseID == "" || !sourceLink(row.LicenseURL) || strings.HasPrefix(row.ID, "ACI:") {
			t.Fatalf("missing license or restricted record %q", row.ID)
		}
		if row.ID == "CENSUS:POPEST2025:US:POP:2025" && row.ComparisonEligible {
			t.Fatal("population estimate must retain the source comparison exclusion")
		}
		if row.ID == "BEA:MVSALES:US:LIGHT_SAAR:2026-10" && (row.MetricID != "BEA:MVSALES:LIGHT_SAAR" || row.GeographyID != "US" || !row.ComparisonEligible) {
			t.Fatal("vehicle sales comparison metadata changed")
		}
		key, err := hex.DecodeString(row.SourceKey)
		if ids[row.ID] || strings.HasPrefix(row.ID, "MOVIMPRESE:") || row.Source == "" || err != nil || len(key) != 32 {
			t.Fatalf("invalid row %q", row.ID)
		}
		locations[row.Location], sectors[row.Industry], ids[row.ID] = true, true, true
		if v, want := required[row.ID]; want {
			if row.Value != v {
				t.Errorf("%s: got %v, expected %v", row.ID, row.Value, v)
			}
			delete(required, row.ID)
		}
	}
	if len(required) > 0 || !locations["United States"] || !locations["Italy"] || !locations["Liguria, Italy"] || !locations["NUTS 2024 ITG2D, Italy"] || !sectors["Automotive"] || !sectors["Hospitality"] {
		t.Fatalf("missing preview or geographic coverage: %v", required)
	}
	t.Logf("%d observations, %d locations, %d sectors", len(rows), len(locations), len(sectors))
}
