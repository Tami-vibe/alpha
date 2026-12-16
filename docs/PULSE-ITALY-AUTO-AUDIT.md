# Pulse Italy · Automotive — completion audit

**Who this is for:** the Pulse team. Italy Automotive is "done" only when every row below says PASS, with proof.
**Reuse:** copy this file for each new country (USA, France) and keep the same items.

Run date: 2026-11-21. Data: Italy sidecars as published that day.

## 1. Data is true

| Check | How | Result |
|---|---|---|
| Rebuild from saved sources | Ran every import script (Movimprese Q1–Q3, ACI Auto-Trend 13 months, ACI Autoritratto, CCIAA ATECO6, ISTAT accidents, IVASS RUI) on a copy of the data. Each script checks its source fingerprint (sha256) and its own sum gates. | **PASS**: all 16 output files are byte-identical to the published ones |
| 30 random numbers vs source | Seed 20261121, 5 per dataset, read from the raw PDF text / XLSX / XLS / CSV with separate code | **PASS**: 30 of 30 match |
| Business listings sample | `scripts/pulse-italy-audit-sample.py` (25 verified + 25 cross-checked, Wilson 95%) | **WAITING**: national VIES check still running |

## 2. Nothing missing, nothing made up

| Check | Result |
|---|---|
| 20 regions | **PASS**: all 6 datasets |
| 110 current provinces | **PASS**: gaps are by design: the 8 new Sardinian provinces have the RUI register only, because the other sources publish the old provinces |
| 7,894 comuni | **PASS**: 7,893 have vehicle counts (the last one, Castegnero Nanto, is a 2026 merger); ISTAT accidents only for the 103 capitals the source publishes |
| Comuni with no data show an honest message | **PASS** (Bajardo checked). No numbers are borrowed from other areas |
| 28 comuni without vehicle counts | **FIXED**: 27 ACI spellings and renames are now in a hand-checked name table in `pulse-italy-aci-parco.py`; each must match exactly one comune. Lirio, Castegnero and Nanto merged in 2026, so they stay unplaced. Old rows unchanged (23,982 of 23,982); Bajardo shows 202 cars, as in the ACI workbook |
| Business lists, all provinces | **WAITING** for the national rebuild after VIES |

## 3. Privacy and legal

| Check | Result |
|---|---|
| No RUI names, birth dates, tax codes or registration numbers in the build | **PASS** (searched `dist/`) |
| IVASS IPER prices absent | **PASS** |
| Tracking off until consent; `MARKETING_TAGS` empty | **PASS** (tests) |
| Every Italy row has source, https link, licence, provenance | **PASS**: 80,932 rows, 0 missing |
| Pulse loads no third-party scripts, fonts or tiles | **PASS**. Google Fonts appear only on non-Pulse pages (`experiments/cinematic-hero`, brand identity). Remove before launch |

## 4. Works for users (Liguria, Genova province, Genova city · desktop 1440px and phone 390px)

| Check | Result |
|---|---|
| Content shows, no script errors | **PASS**: about 1.6 s on the dev server, 0 errors |
| No sideways scroll on phone | **PASS** |
| List opens; Directions and Claim on every item | **PASS**: Liguria 1,179/1,179, Genova 615/615 |
| Map opens with clusters | **PASS** |
| Ecosystem status on a comune with no data | **FIXED**: now says "None listed for this comune"; the Coverage note says car-service counts are by province and region |
| Old Sardinian provinces | **FIXED**: named as in the ISTAT 2025 tables plus "(until 2025)", for example "Provincia del Sud Sardegna (until 2025)" |
| Genova city has no business list button | **NOTE**: lists open from the province or region only. Decide whether a comune filter is wanted |

## 5. Speed

| Check | Result |
|---|---|
| Place data per page | **PASS**: Liguria 1.2 MB raw, 27 KB gzip |
| Main Pulse script | **FIXED**: 24.6 MB raw / 756 KB gzip → 2.8 MB raw / 468 KB gzip. The browser build gets a trimmed copy of the Italy data (`slimItalyData` in `vite.config.ts`): the place tree and Italy-wide rows only, because pages fetch each place's file. The same 6 pages (world, US-TX, IT, Liguria, Genova province, Genova city) show identical cards, rows and trends with the full and the trimmed data. Content appears in about 0.5 s on the dev server (was 1.6 s) |
| Build size | **FIXED**: 7.5 GB → 2.4 GB, 12,409 files, none over 3 MB except the script. `catalog.json`, `bundle.json`, `catalog-pages`, `coverage.json` and `coverage-matrix.json` stay in `site-next/pulse/api/v1` for the publishing pipeline and are no longer copied to the site. Certification now fails if they are served. The "All geographies" catalog option and the two links to those files were removed; "Data API" links to the place file |

## 6. Security

| Check | Result |
|---|---|
| `npm audit` | **PASS**: 0 known flaws |
| Secrets in source or build | **PASS**: none found |
| Security headers (CSP, HSTS, X-Content-Type-Options, Referrer-Policy) | **FIX**: no hosting header config exists yet. Add it with the hosting choice |

## 7. Easy for everyone

| Check | Result |
|---|---|
| Text contrast | **PASS**: muted text 5.5:1 (light) and 8.5:1 (dark); WCAG needs 4.5:1 |
| Keyboard: 15 Tab stops on the open list, all named | **PASS** |
| Charts have labels and a data-table fallback | **PASS** (`charts.ts`) |
| Reduced motion respected | **PASS** |
| Number format | **FIXED**: numbers follow the place. European places use European style (21.723 · 4.412), others use US style (31,290,831). Short scales ($70.9T) stay the same everywhere. Rule: `setNumberStyle` in `financial-model.ts` |
| Map dot colours (green 2.8:1 on white) | **NOTE**: below 3:1, but dots also have rings and a legend |

## 8. Tests

`npx tsx --test tests/*.test.ts` from the repo root: **126 pass, 0 fail**. `npm run typecheck`: **PASS**.
Run the tests from the repo root. From `site-next/`, 30 fail because of relative paths.

## Sign-off

Open: 1 FIX item (security headers, with the hosting choice) (above) and 2 WAITING items (business sample, national lists).
