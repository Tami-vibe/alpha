# Pulse geography API v1

The platform code is independent of Leaflet, Chart.js, and DOM APIs. Import `getGeoSnapshot`, `getGeoChildren`, `getGeoAncestors`, or `getHierarchyV1` from `site-next/src/pulse/data-platform/index.ts`.

Published static REST-style resources:

- `/pulse/api/v1/hierarchy.json`: canonical nodes, parent IDs, normalized ranks, source-native identities, local types and catalog coverage.
- `/pulse/api/v1/places/world.json`: global observations and country children.
- `/pulse/api/v1/places/US.json`: national observations and cataloged state children.
- `/pulse/api/v1/places/US-CA.json`: California coverage and county children.
- `/pulse/api/v1/places/US-06037.json`: Los Angeles County coverage.

Each place snapshot returns `node`, `ancestors`, `children`, `metrics`, `atlasPoints` and `coverage`. Missing observations are empty arrays, never zero or inherited parent totals. Unknown IDs return null from the library and have no published resource. Country values retain their source period, status and URL. Multi-country figures preserve `countries`; consumers must not sum overlapping scopes.

`global → country → admin1 → admin2` normalizes rank, not statistical comparability. State, province, constituent country, region, county, borough, census division and department labels remain explicit. Metropolitan statistical areas must be modeled separately, not equated to counties or administrative districts.

The initial administrative catalog contains selected US, Canadian, British and French paths. It is **not an exhaustive global subdivision catalog**. No local boundary polygons or verified subnational consumer observations ship in this version. The atlas keeps country boundaries at local levels and states this visibly. ISO country identities use the installed i18n-iso-countries catalog; map shapes use Natural Earth and do not cover every small territory.

To extend: add source-backed nodes with stable parent IDs, then supply `GeoObservation` rows keyed by `geographyId` to `getGeoSnapshot(id, observations)`, or populate the typed ingestion registry. Carry source URL, original period and forecast status on every observation. Do not derive local totals from national data. Regenerate snapshots with `node --import tsx site-next/src/pulse/data-platform/ingestion/publish.ts`, then build from `site-next`.

## Complete catalog and corrected source scopes (November 19, 2026)

The canonical `/pulse/api/v1/catalog.json` now exposes 181 existing source records/cells: 69 scalar source records and 112 numeric cells in 20 datasets. `uniqueMetricKeys` is 100 source/component keys, not a deduplicated economic ontology. Atlas rows remain compatibility adapters and must not be counted again.

Import `getCatalogV1(filters)` from the existing public surface. Filters support exact `geographyId`, `level`, `metricId`, `sector`, `date`, `unit`, `source`, and `status`. This is a library query interface; the hosted JSON is a static snapshot, not an HTTP query server. Place snapshots include `catalog` as exact-scope rows. US has 75 rows, EU 27; Italy has none. All records remain available through the global explorer's explicit All geographies scope.

New `aggregate` and `statistical` levels preserve EU/Europe/GCC/combined UAE–Saudi distinctions and six city/hotel-market source scopes. An Ireland source record is indexed as IE rather than EU. NYC ADR and Cairo spending are city observations, not national values. Market boundaries are not inferred, overlapping market records are not additive, and actual administrative subdivisions do not inherit parent totals.

`date` preserves the original observation period and precision, including forecast windows. Older baselines and 2036 forecasts remain intact. `unit` retains explicit or literal published units without FX/scale conversion; an unspecified dollar symbol is not silently promoted to a currency code. Scalar `statusBasis` distinguishes metadata/wording inference from independent source verification. Source notes/narrative figures remain searchable rather than becoming fabricated standalone measurements.

Two EU energy datasets carry `comparisonEligible: false`: stored point comparisons disagree with scalar descriptions. Movement indicators remain neutral until the primary releases are reconciled. Other changes require consecutive, complete actual periods in the same metric/unit; forecasts, partial months and cumulative windows are excluded. Irregular/cumulative charts show points without implying constant elapsed time or interpolated movement; missing monthly periods stay gaps.

The existing publisher consumes optional persisted FRED history when available. No optional snapshot or database was found in this checkout; no new API observation was fetched during this work. The refresh adapter now preserves history and existing data on failure/no key. Live authenticated retrieval remains unverified. See refinement-verification.md for the full before/after inventory, files changed and executed checks.


## 2026-11-19 US PCE extension

Use `catalog.json` or `places/US-CA.json` for the full observation catalog; the legacy `countries/US.json` scalar bundle is retained for compatibility and is not the full inventory. Catalog now contains 5,173 records, including 4,992 official BEA source cells. Filter by geography, administrative level, metric, sector, date, unit, source and status. IDs are `BEA:{SAPCE1|SAPCE2}:{geography}:{line}:{year}`; units remain explicit. `provenance: official-bea` and `statusBasis` retain release date and source archive hash. `estimate` describes official estimates, not forecasts. Never merge totals and per-capita units. Parent/child BEA lines overlap.

US admin1 paths cover all 50 states/DC, and admin2 paths cover 3,144 Census 2026 county equivalents. Counties contain zero spending records and never inherit state totals. `getGeoSnapshot` accepts a precomputed catalog for publication; the UI-independent catalog remains the reusable data contract. Administrative rank does not imply identical powers or statistical definitions across countries. Local polygon rendering is outside the current atlas; selected state/county pages explicitly use country-boundary context.


## Geographic Intelligence V2 ingestion and map contract

Canonical exact-place data: `/pulse/api/v1/places/US-TX.json` and `/pulse/api/v1/places/US-48215.json`. Boundary caches: `/pulse/api/v1/boundaries/states.json` and `/pulse/api/v1/boundaries/48.json`. Provider availability: `/pulse/api/v1/provider-status.json`. Country/administrative highlight is independent of thematic map colors. Selected local polygon GEOID is exposed as `data-selected-geoid`; selected bounds and boundary status are diagnostic DOM attributes. A missing county boundary never activates the US polygon.

Run `PULSE_REFRESH_GEOGRAPHY=1 node scripts/fetch-pulse.mjs`, then the existing publisher. Default `PULSE_GEOIDS=48215,48000`; supply other current Census five-digit county/state FIPS, such as `06037,06000`, to reuse the adapters. A state request ends in 000 and maps to the existing `US-XX` node; a county maps to `US-{GEOID}`. This is configurable nationwide ingestion, not a claim that all counties are cached. County boundary caches are generated for requested states; states already have nationwide geometry. ACS1 has population-eligibility coverage limits; ACS5 integration is not implemented and missing counties are not filled from neighboring areas.

Server-only `CENSUS_API_KEY` enables ACS/Economic Census/QWI requests. `BEA_API_KEY` enables Regional API connectivity validation; dated bulk releases remain authoritative for published BEA history. Never place these secrets in Vite variables or browser code. Publication date may be null for an API lacking verified release metadata; UI must display unavailable, never substitute retrieval date. Existing cached data survive unavailable APIs; changed historical values append prior value/release/hash/retrieval metadata to `revisions`.

The workflow checks weekly; successful BEA/ACS checks are cached 30 days, Economic Census/QWI 90 days, and boundaries 180 days. This checks periodically published series, not live feeds. `--force` bypasses intervals for verification. Standard 2020 ACS1 is skipped; 2020 experimental estimates are not silently mixed in. ACS margins of error and QWI flags remain separate from values. Automatic ACS/QWI growth comparisons remain disabled until comparability is explicitly established. Retail receipts measure businesses, not household purchases. BEA population, income, jobs and GDP never receive the consumer-spending category.

Revision and failure tests execute locally with mock provider failures plus verified cached source data. Remote cron activity, secret configuration, and deployment require verification in the actual hosting repository; this filesystem checkout has no Git metadata and no configured provider keys.

BEA state requests use source GeoFIPS `48000`, preserved in `sourceGeoFIPS`; normalized `geoid` is Census state `48`. County `48215` is unchanged. Provider query codes and normalized geographic identities are separate fields.
