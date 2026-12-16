# Pulse Overview audit

Before implementation, November 19, 2026.

- Oversized US restaurant bar chart competes with global atlas; replace with compact ranked metric table.
- Overview balances remain global when country selection changes; bind them to a shared geographic selection.
- Food bars consume a full section; replace with a compact comparison ledger and preserve denominator caveat.
- Country bundle supports no parent/child IDs or administrative levels. Add UI-independent normalized hierarchy and explicit coverage response, with versioned JSON publication.
- No verified subnational consumer observations exist. Do not allocate national totals or fabricate trends. Administrative catalog coverage must be distinguished from metric coverage.
- EU is a regional aggregate, not an ISO country; exclude it from country navigation.
- Reuse installed Leaflet, Natural Earth and Chart.js. Retain the existing app shell and tokens.

Design scene: an analyst compares consumer markets in a bright office on a laptop, with occasional phone checks. Use the existing theme switch, calm surfaces, compact system typography, readable numbers, and a map-led workflow.

## Data recovery acceptance gate, November 19, 2026

Rules read: CODEX.md, CLAUDE.md, .cursor/rules/no-scratch.mdc. Extend existing files and functions. Scope: repository data recovery and presentation, not a new external data acquisition campaign.

Before edits: 69 distinct scalar source-record IDs exist (64 in API, 5 GLOBE_LABELS omitted); 112 numeric observations exist in 20 exported chart datasets (GEN_SPENDING contains 8 cells). Total 181 source records/cells, NOT 181 independent economic measures. 22 atlas rows are adapters over those same numeric cells and are not extra observations. Scalar records can describe the same concept under different IDs; do not sum them. No comprehensive deduplicated scientific metric ontology exists; count source-record IDs and series keys explicitly.

Scalar regions before indexing: Global 15, US 24, CA 4, EU 9, LatAm 4, Africa 4, MENA 4 in the 64-record API. Globe-only rows add US 2, Global 3 (one explicitly CN). Atlas exact-country coverage: LY EG ZA KE MA GH RW MW SA AE KW QA OM BH US CA CN. No Italian consumer observation exists. Italian marketing locations/flags are identities, not consumer measurements.

US reports 26 because 24 scalar records + 2 atlas points are counted. Only three cards are shown because atlas.update() slices observations to 3. The 24 scalar records are accessible in a disclosure, while national historical chart series are only on sector screens. CHINA_LUXURY_SHARE has 4 stored values with no consumer. EU has 9 scalar rows and historical series but no selector because country hierarchy excludes this aggregate. Four US hotel-market values have no exact place nodes; they must retain source-native market identity rather than become county/national values.

All 20 numeric datasets: US_FUEL_MONTHLY 11; US_CLOTHING_MONTHLY 7; EU_ELECTRICITY_SEMESTERS 5; EU_GAS_SEMESTERS 5; FOOD_SHARE_BY_REGION 4; EU_SPENDING_SPLIT 4; US_SAAR_MONTHLY 10; EU_BEV_SHARE 4; US_REVPAR_MONTHLY 7; US_TOP_HOTEL_MARKETS 4; US_TRAVEL_SPLIT 3; US_RESTAURANT_SALES 5; FASHION_GROWTH_BY_REGION 4; LUXURY_MARKET_SIZE 4; CHINA_LUXURY_SHARE 4; GEN_SPENDING 8; GENZ_LUXURY_VS 4; US_TRAVEL_HISTORY 5; AFRICA_FUEL_BY_COUNTRY 8; GCC_RETAIL_BY_COUNTRY 6.

Dates span legacy 2019, 2022–2024, collection periods 2025–Nov 2026, and forecasts through 2036. Preserve all observations and original period labels. Monthly series have gaps/partial November; EU BEV uses overlapping cumulative windows, not comparable monthly points. Restaurant/travel 2026 entries and generation 2036 values are forecasts, not observed movements.

No .db/.sqlite/.sql source, database client/configuration or persisted pulse.json was found in the repository scan. scripts/fetch-pulse.mjs fetches one latest FRED observation and overwrites its output; publisher does not consume it. Documentation overstates scheduled ingestion: only FRED is implemented, not BEA/Census/EIA direct ingestion. Existing JSON/API/dist files are generated copies, not additional source records. Source attribution is present, but this audit does not independently reverify every external publication or correct undocumented source discrepancies.

Acceptance gate: PASS for locating/indexing existing records and identifying inaccessible paths. FAIL for recovery of Italian/subdivision consumer data: none found. No such recovery will be claimed.


## Data clarity and US coverage audit, 2026-11-19

This section supersedes earlier coverage totals, without claiming that previously missing state spending was recovered from the repository.

| Inventory | Before this mission | After |
|---|---:|---:|
| Existing scalar/source records | 69 | 69, preserved |
| Existing numeric dataset cells | 112 | 112, preserved |
| Newly imported official BEA cells | 0 | 4,992 |
| Total catalog records | 181 | 5,173 |
| Unique metric/component keys | 100 | 148 |
| Distinct metric + unit choices | 101 | 149 |
| US exact national scope | 75 | 171 |
| US states/DC with spending | 0 | 51, each with 96 cells |
| US state/DC identities | 2 | 51 |
| US county-equivalent identities | 2 | 3,144 |
| US counties with spending | 0 | 0 |
| Italy / EU / Canada exact records | 0 / 27 / 5 | 0 / 27 / 5 |

Root causes: the atlas exposed four thematic overlays rather than the full catalog; state nodes had no observations; the country summary intentionally capped cards while the explorer exposed more records. Italy has no applicable stored observation, not a broken ISO mapping. Existing six city/hotel-market records remain statistical scopes, not counties. State coverage was genuinely absent, not hidden.

### Official import and scientific boundaries

BEA’s [state consumer spending page](https://www.bea.gov/data/consumer-spending/state) and [September 30, 2026 release](https://www.bea.gov/news/2026/gdp-third-estimate-industries-corporate-profits-state-gdp-and-state-personal-income-2nd) establish 2025 availability. Import uses [SAPCE.zip](https://apps.bea.gov/regional/zip/SAPCE.zip), SAPCE1 and SAPCE2, 24 lines each, 2024 and 2025, all 50 states/DC plus the published national row: 52 × 24 × 2 × 2 = 4,992 cells. 2024 is retained as the same-release comparison baseline. No 2026 state spending is manufactured. Earlier archive history remains outside this import; existing repository history and forecasts remain intact.

Archive SHA256: `e4f132908f1d067aa8694063c851c8b4173d25bb9612875105d791892d0361bf`.

SAPCE1 is millions of current dollars; SAPCE2 is dollars per person per year. BEA values are official estimates, not household surveys or forecasts. PCE includes spending by or on behalf of residents, including third-party payments and imputed housing. Per-capita totals divided by population are not typical family bills. Parent/child spending categories overlap and must never be summed together. Nominal changes are not inflation-adjusted volume changes. National figures are published values, not state sums. Methods: https://www.bea.gov/sites/default/files/2024-11/BEA-PCE-by-State-Concepts-and-Methods.pdf.

Census 2026 Gazetteer supplies identities only, including DC and current county equivalents. Puerto Rico is outside this 51-jurisdiction BEA import. No population, income, or demographic indicator is represented as measured expenditure. BLS integration is unnecessary for this release. Census source: https://www.census.gov/geographies/reference-files/time-series/geo/gazetteer-files.html.

- State archive SHA256: `54352ca34f869b4deca03a65da72cccb8e9f0c2702340061949b63c76c63f852`.
- County archive SHA256: `6a99ca00efbc0be5112e225d4102704c51d5ce3b16e3afd6e4159460595fd12a`.
- Navigation coverage is complete for these US state/DC and county identities, partial elsewhere. Local boundaries are not loaded; the map explicitly identifies the selected country outline as orientation.

### Adapted files

- `site-next/src/data/pulse-timeseries.ts`: verified raw BEA tuples and archive provenance; existing arrays unchanged.
- `site-next/src/data/pulse.ts`: methodology updated to describe actual import.
- `site-next/src/pulse/data-platform/schemas/metric.ts`: admin levels, official provenance, shared plain-language explanations.
- `site-next/src/pulse/data-platform/schemas/hierarchy.ts`: Census navigation identities; reusable precomputed catalog input during publication.
- `site-next/src/pulse/data-platform/api/v1/handlers.ts`: exact-scope official catalog normalization, units, dates, sectors and stable IDs.
- `site-next/src/pulse/data-platform/api/v1/market-watch.ts`: explicitly permits same-release BEA estimate comparisons, preserving prior restrictions.
- `site-next/src/pulse/data-platform/sources/registry.ts`: official archive attribution.
- `site-next/src/pulse/data-platform/ingestion/publish.ts`: reuse catalog during place publication.
- `site-next/src/pages/pulse/atlas.ts`: categorized searchable metric/unit picker, availability, focused modules, latest-period summaries, responsive selection retention, concise definitions.
- `site-next/src/pages/pulse/index.ts`: reuse explanations for sector figures/charts; original labels/context retained in details.
- `site-next/src/pages/pulse/charts.ts`: shared axis/tooltip sizing +1px once.
- `site-next/src/pages/pulse/style.css`: shared +1px supporting-text increment, existing layout/control adaptations.
- `tests/pulse-platform.test.ts`: conservation, full official coverage, county absence, verified values/changes, interpretation tests.
- Generated `site-next/pulse/api/v1/` snapshots: catalog, bundle, source/meta, hierarchy, canonical place and existing country outputs.
- This audit, `docs/pulse/refinement-verification.md`, `docs/pulse/geography-api.md`, and `artifacts/pulse-refinement-2026-11-19/` evidence.

No dependencies were added. Leaflet, Chart.js, native controls, existing cards/tables, and the existing MIT flag-icons component are reused. This is an additive import and refinement of existing files, not a rebuild or a claim of recovering nonexistent repository state data.


## Geographic Intelligence V2 audit and coverage, 2026-11-19

### Root causes and reuse

The atlas originally rendered only Natural Earth country geometry; admin selectors changed data scope but reused the country polygon and bounds. Publication discarded non-FRED API rows in the browser hydration step. Historical monitor ordering assumed incoming rows were already chronological, which is false when newly imported earlier PCE years follow existing catalog IDs. These are functional causes, not styling issues.

Adapted existing Leaflet country map, selectors/breadcrumbs, Chart.js mini-trends, KPI cards, explorer, source dictionary, versioned publisher, `scripts/fetch-pulse.mjs`, and `.github/workflows/pulse-refresh.yml`. No new dependency or unrelated website source was introduced. New JSON files are generated cache/API artifacts through the existing pipeline.

### Verified coverage

| Measure | Before V2 | After V2 |
|---|---:|---:|
| Catalog cells | 5,173 | 6,419 |
| Unique metric keys | 148 | 155 |
| Texas exact-scope cells | 96 | 1,199 |
| Hidalgo exact-scope cells | 0 | 143 |
| Cached new ingestion cells | 0 | 1,342 (96 replace matching preexisting Texas IDs) |
| Official local geometry | none | 56 Census state/territory polygons and 254 Texas county polygons |
| County consumer-spending observations | 0 | 0, intentionally |

All 181 legacy repository records remain. All 4,992 original BEA PCE values remain represented; 96 Texas IDs receive the current dated archive metadata rather than being duplicated. Italy still has zero applicable observations. No state spending is inherited by a county.

| Source | Actual cached period | Release date from source | Hidalgo coverage / limitation |
|---|---|---|---|
| BEA CAINC1 | 2004–2024 | 2026-02-05 | 63 cells: population, total personal income, per-capita personal income; not median household income |
| BEA CAGDP1 | 2004–2024 | 2026-02-05 | 42 cells: real and current-dollar GDP, not consumer spending |
| BEA CAEMP25N | 2004–2022 | 2023-11-16 | 38 cells: total jobs and retail jobs; archived series, not current employment or retail receipts |
| BEA SAPCE1 / SAPCE2 | 2004–2025 | 2026-09-30 | Texas only, 1,056 total/per-person category cells; no county spending |
| Census TIGERweb / TIGER-derived geometry | January 2026 vintage | vintage, not an economic release | actual state and Texas county polygons, generalized for display |
| Census ACS1 API | Adapter queries 2005 through latest prior year; skips standard 2020 release | unavailable without successful authenticated data response | Missing key: no median income/rent/affordability observations imported; no synthetic estimates |
| Economic Census API | 2022 adapter, NAICS 44-45 | unavailable in this cache | Missing key: establishments, employees and receipts not imported; prior census-cycle harmonization not implemented |
| Census QWI API | Adapter requests published quarters from 2005–2026 | unavailable in this cache | Missing key: no current QWI values imported; sex-by-age endpoint, seasonadj=U, quality flags retained |
| BEA Regional API | CAINC1 connectivity/response validation adapter | unavailable without key | Bulk BEA release files provide the actual published observations; authenticated API data not claimed |

Official bulk sources: https://apps.bea.gov/regional/zip/CAINC1.zip, https://apps.bea.gov/regional/zip/CAGDP1.zip, https://apps.bea.gov/regional/zip/CAEMP25N.zip, https://apps.bea.gov/regional/zip/SAPCE.zip. Publication dates are extracted from each CSV's `Last updated` footer, not inferred from download time. Every cached cell was checked against downloaded CSV values AND source archive SHA256. Hashes and retrieval dates are in `pulse.json`, the published catalog, and `geographicV2` evidence.

Boundary source: https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer. Layer 0 and layer 1 are January 1, 2026 states/counties. Data are requested in EPSG:4326, with maximum allowable display generalization 0.01 degree for states and 0.001 for counties. These are official derived boundaries, not cadastral precision or raw full-resolution TIGER/Line shapefiles. Hidalgo is GEOID 48215 under Texas 48; FIPS strings preserve leading zeroes. Alaska's positive-longitude islands are unwrapped into its western longitude interval for bounds calculation, not dropped. Hawaii remains multipolygon geography.

### Hidalgo figures and safe interpretation

- Population: 653,779 (2004) → 914,820 (2024), **+39.9% over 20 years**.
- Total personal income: $11.19617B → $32.283853B (2004–2024), **+188.3% nominal**. Not household purchases.
- Per-capita personal income: $17,125 → $35,290 (2004–2024), **+106.1% nominal**. Not median household income.
- Real GDP: $17.132332B → $24.238655B in chained 2017 dollars (2004–2024), **+41.5%**. Production, not household spending.
- Total jobs: 256,673 → 432,360 (2004–2022), **+68.4% over 18 years**, not a current job count.
- Retail jobs: 33,682 → 47,432 (2004–2022), **+40.8%**, not retail sales.

Changes use matching metric, unit, exact geography and same-release archive metadata. Original years, units, methods and source references remain available. Annual category axes explicitly include missing years as gaps; no interpolation is introduced. Old county-boundary series are not automatically reassigned to new county equivalents.

### Source changes in V2

- `scripts/fetch-pulse.mjs`: server-side official bulk/API adapters, bounded fetches, strict JSON rejection, cache intervals, atomic cache writes, prior-revision retention, arbitrary requested FIPS via `PULSE_GEOIDS`.
- `.github/workflows/pulse-refresh.yml`: weekly checks, server-only Census/BEA secrets, existing monthly/quarterly cache intervals, tests before commit. Workflow activation/deployment is not verified from this checkout (no `.git`).
- `site-next/src/data/pulse.json`: generated verified data and polygon cache; no secrets.
- `schemas/hierarchy.ts`: source-native GEOIDs added without breaking existing place IDs.
- `schemas/metric.ts`: release/retrieval/hash/revision/MOE metadata and plain economic definitions.
- `api/v1/handlers.ts`: stable-ID deduplication of updated releases.
- `api/v1/market-watch.ts`: sort by actual period before comparisons.
- `ingestion/publish.ts`: validated geographic observations, source registry, provider health and boundary snapshots.
- `pages/pulse/atlas.ts`: actual admin polygons, independent highlight/choropleth semantics, county bounds, missing-geometry status, full API hydration, historical summary table, exact scope and publication dates.
- `pages/pulse/index.ts`: clarify that the static topbar date is the catalog baseline, not the latest provider release.
- `tests/pulse-platform.test.ts`: 28 executed tests, including real Leaflet DOM drill-down and economic-history assertions.
- Existing `docs/pulse/` reports and `artifacts/pulse-refinement-2026-11-19/browser-checks.json`: updated inventory and honest acceptance evidence.


## Census activation follow-up

The locally configured Census credential successfully authenticated real ACS, Economic Census and QWI requests. Ingestion imported 417 additional exact-Hidalgo observations: 160 ACS cells (2005–2019 and 2021–2025), 3 retail Economic Census cells (2022), and 254 QWI cells (2005-Q1 through available 2026-Q1 measures). Stable-job monthly earnings end at 2025-Q4 in this response; no missing current-quarter earnings were filled. County catalog increases from 143 to 560, overall catalog from 6,419 to 6,836. Existing BEA history remains separate.

Latest retrieved ACS estimates: population 921,549; median household income $55,872 with ±$3,049 margin of error; monthly gross rent $1,058 with ±$41 margin of error (2025). QWI beginning-of-quarter employment is 303,815 for 2026-Q1, not BEA's broader annual job definition. Retail receipts are $15,359,533 thousand in 2022, not household spending. Census source release dates were not supplied in these API responses and remain null; retrieval dates are preserved separately. No Census growth arrows are inferred until comparability is established. Standard ACS1 2020 remains absent.

Existing atlas and shared definitions now prioritize available Census population, median income, rent, QWI employment and retail business revenue with correct units. Quarterly observations are discoverable and plotted as reported points. The updated 29-test suite verifies new values, margins, quality flags, absence of credentials in source URLs, and updated exact-geography DOM behavior. A direct secret-value scan confirmed the configured key is absent from cached/public JSON, without displaying the credential.
