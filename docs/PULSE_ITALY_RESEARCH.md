# Pulse Italy — Official Data Sources & Integration Research

**Prepared:** November 20, 2026  
**Audience:** Codex in Cursor, working on the existing Alpha Digital Pulse application  
**Status:** Research handoff and implementation planning reference; **no integration has been performed**.

## Mission

Extend the existing Pulse economic and consumer-intelligence platform to Italy using **official, verifiable, preferably free** data. Reuse the existing data catalog, geographic selection, ingestion, publisher, API, UI, provenance, and validation systems. Do not rebuild Pulse or create fictitious data to fill gaps. Support automated API ingestion where officially available; otherwise provide a documented, reproducible manual CSV/Excel/ODS/ZIP import path.

The Italian geographic drill-down should be **Italy → Region → Province / metropolitan city → Comune (municipality)**. Follow actual ISTAT administrative codes, including changes over time. **Italy → Lombardia → Como** is the first end-to-end acceptance test, not a special-case data silo. Support all official Italian geographic units where datasets exist.

## 1. Primary official sources

| Source | What it offers | Access method | Geographic granularity | Frequency / caveats | Official entry point |
|---|---|---|---|---|---|
| **ISTAT** (Italian National Institute of Statistics) | Household consumption, population, prices, economic activity, tourism, housing, construction, labour | **SDMX web services** and downloadable statistical tables | Depends on dataset: Italy, regions, provinces, sometimes municipalities | Series-specific releases. Respect rate limit of **5 queries/minute/IP** as documented in ISTAT service guidance; cache and throttle | https://www.istat.it/en/classifications-and-tools/sdmx-web-services/ |
| **Eurostat** | National/regional GDP, household consumption, employment, prices and cross-country/NUTS comparisons | **Free REST API** (SDMX-compatible JSON/TSV formats) | Country, NUTS regions as supported per dataset | Data catalog may refresh twice daily, but individual statistics are not live | https://ec.europa.eu/eurostat/web/user-guides/data-browser/api-data-access/api-introduction |
| **InfoCamere / Movimprese** | Company registrations, closures, active firms, trends by sector and legal form | Free published tables/CSV where available; **do not assume unrestricted public API** | National, regional and provincial, depending on table | Typically quarterly. **ATECO 2025** changes must be versioned; do not mislabel registrations as verified births | https://www.infocamere.it/movimprese.htm |
| **ISTAT Business Demography** | Statistical enterprise births, deaths, survival | Published data tables / ISTAT data services | Verify release-specific geography | Different statistical definition from Chamber of Commerce registrations; published 2019–2024 tables in July 2026 | https://www.istat.it/ |
| **ACI** (Automobile Club d'Italia) | Vehicle fleet, initial registrations, ownership transfers, deregistrations, automobile-market data | Official open datasets in published formats such as ODS/ZIP | National, regional, provincial; selected municipality-level series | Monthly/annual depending on file. Registrations, title transfers, and actual sales are not identical | https://aci.gov.it/attivita-e-progetti/studi-e-ricerche/open-data/ |
| **ARERA** | Household electricity use and gas/energy statistics | Published open statistics / data files | Region, province where specified | Metered usage and released statistics are not a real-time feed | https://www.arera.it/dati-e-statistiche/dettaglio/analisi-dei-consumi-dei-clienti-domestici |
| **MASE / SISEN** | Energy and fuel-price open data | Downloadable **CSV/JSON**, dataset-specific | Depends on dataset | Some fuel-price series weekly/monthly | https://sisen.mase.gov.it/dgsaie/open-data |
| **Italian Ministry of Economy and Finance (MEF)** | Taxpayer income and declared income statistics | Open tables / files | Comune in relevant datasets | Annual and tax-year delayed; declared taxable income is **not** direct consumer spending | https://www1.finanze.gov.it/finanze/analisi_stat/public/index.php?opendata=yes&search_class%5B0%5D=cCOMUNE |
| **ISTAT Building Permits** | Residential and nonresidential permits, housing units and construction floor areas | Tables / downloads | Provincial breakdown for selected annual measures; national quarterly data | Permits are authorizations, not completed construction | https://www.istat.it/tavole-di-dati/statistiche-sui-permessi-di-costruire-anno-2025/ |
| **ISTAT Tourism** | Accommodation arrivals and nights stayed | ISTAT published tables/services | Potentially municipality and accommodation type subject to publication and confidentiality | Monthly collection does not imply every municipal observation is immediately published | https://www.istat.it/informazioni-sulla-rilevazione/movimento-dei-clienti-negli-esercizi-ricettivi/ |
| **ISTAT geographic codes** | Region, province, metropolitan city and municipality identifiers | Official downloadable administrative directory | All classified Italian administrative units | Codes and boundaries change; preserve relevant effective dates | https://www.istat.it/classificazione/codici-dei-comuni-delle-province-e-delle-regioni/ |

**Do not treat this list as verified endpoint schemas.** Codex must test each provider's current documentation, exact dataset identifiers, download format, availability and usage license before writing an adapter. Some entry points are landing pages, not machine-ready endpoints.

## 2. Example official Italian figures to use for sanity checks

ISTAT's 2025 household-consumption release (published October 8, 2026) reported:

- Average monthly household spending: **€2,782** in 2025, versus **€2,755** in 2024 (nominal change approximately +1.0%; ISTAT described spending as broadly stable).
- Food and nonalcoholic beverages: **€552/month** versus **€533/month** in 2024 (approximately +3.6%).
- Selected 2025 regional average household-spending examples: Trentino-Alto Adige **€3,444**, Umbria **€3,257**, Valle d'Aosta **€3,191**, Emilia-Romagna **€3,159**, Calabria **€2,042**, Puglia **€1,975** per month.

Use these only as **reference examples to reconcile against the primary ISTAT publication**, not as hardcoded values in production. Verify definitions (mean vs median, current euros vs constant prices, household vs person) and direct source tables before ingestion. **Do not interpret nominal spending growth as inflation-adjusted consumption growth.**

## 3. Italian geography and classifications

- Canonical selection: **Italy → Regione → Provincia / Città metropolitana → Comune**.
- Use stable official ISTAT locality IDs, and keep historical code mappings when boundaries or classifications changed. Never redistribute older geography values into newer entities without an explicitly approved crosswalk.
- The official directory has approximately **7,894 municipalities as of February 21, 2026**; verify current count during integration.
- **ATECO**, **NACE**, and US **NAICS** must remain distinct and versioned. Cross-country sector comparisons require documented classification bridges; never relabel ATECO data as NAICS.
- Use the appropriate region/province/municipality map boundary datasets from ISTAT, with dates, and keep source-defined statistical areas separate from administrative areas.

## 4. Data model requirements

For each observation preserve at minimum:

```text
source_id, provider, source_url, license,
dataset_id, provider_series_id, metric_id,
geo_id, geo_type, parent_geo_id, geo_vintage,
industry_scheme, industry_code, industry_vintage,
observation_period, frequency, publication_date, retrieval_timestamp,
value, native_unit, currency, price_basis,
actual_estimate_forecast, suppression_status, quality_flags,
methodology, revision_id
```

- Source fields that cannot be verified must remain **unknown**, not guessed.
- Separate **source publication date**, **reference/observation period**, and **system fetch time**.
- Compare year-over-year or quarter-over-quarter growth only when geography, metric, units, methodology, and period are compatible.
- Provide simple readable UI (e.g., “€2,782 spent per household each month”) with technical definitions and raw values available on demand.
- For missing detail, show “No published measure for this geography/period”, not zero.

## 5. Ingestion strategy

### Automated connectors (first priority)

1. **ISTAT SDMX:** catalog discovery → schema inspection → limited test pull for Italy and Lombardia/Como → normalize into shared Pulse schema → cache → publication; enforce published limits and backoff.
2. **Eurostat REST:** discover selected dataset codes and NUTS versions → test both national and regional responses → normalize/validate → schedule according to dataset publication cadence.
3. Preserve the current US catalog and ingestion jobs unchanged; publish Italy as an additive country module using the existing contract.

### Manual-file fallback

For sources without a reliably documented public API, support a manifest-driven import from a local folder:

```text
italy-imports/
  incoming/           # Original provider files, never edited
  manifests/          # Dataset/source/license/period/units/geography metadata
  processed/          # Validated normalized records
  rejected/           # Quarantined rows with readable validation reasons
```

Support **CSV, Excel, ODS, ZIP** only when already supported or with a justified, minimal import dependency. Keep hashes of the original downloads and reject duplicate/stale imports. Every importer must validate geography codes, units, dates and source attribution. Never create placeholder records to inflate geographic coverage.

### Recommended initial datasets

1. ISTAT household consumption, spending category mix and regional comparisons.
2. ISTAT population and geographic directory for all regions/provinces/municipalities.
3. Eurostat national/regional GDP and relevant economic series.
4. Movimprese quarterly company registrations and closures by industry (manual CSV).
5. ISTAT enterprise births/deaths (distinct from registrations).
6. ACI vehicle registration/fleet/ownership-transfer series.
7. ARERA/MASE energy and fuel costs.
8. ISTAT construction permits and tourism, and MEF municipal income.

## 6. Credibility and licensing checks

- Use **official primary providers**, not scraped third-party aggregators when originals exist.
- ISTAT datasets commonly use **CC BY 4.0** attribution licensing, and Eurostat generally permits reuse subject to dataset exceptions. ACI open files may use CC BY 4.0, but custom data services can have separate terms. **Verify each dataset's actual license before public API redistribution.**
- Do not infer that InfoCamere's freely downloadable tables authorize unrestricted republishing via your own commercial API.
- Clearly separate **business registrations** (administrative applications), **statistical births** (new enterprises under the source methodology), **existing establishments**, and **closures/deaths**.
- Clearly separate **new vehicle registrations**, **ownership transfers**, **vehicles in circulation**, and **actual unit sales**.
- Never assume that an API request made today provides observations from today; show each series' latest documented period.

## 7. Acceptance checks for Codex

**Read-only audit first; do not implement until the actual codebase is inspected.**

1. Inspect existing Pulse project structure, canonical observation schema, publisher, snapshots, API, geography UI and provider adapters. Report exact file paths and reusable components.
2. Verify each source's 2026 endpoint availability, dataset IDs, geographic detail, period coverage, refresh schedule, authorization, fees, rate limits and redistribution terms.
3. Produce a source matrix with **CONFIRMED / PARTIAL / UNVERIFIED / UNAVAILABLE**, separating live-response verification from documentation-only claims.
4. Identify which Italian geography IDs can be mapped to regions, provinces and municipalities without collisions or historical ambiguity.
5. Plan **bounded, resumable** ISTAT + Eurostat first-stage work, including cache, sample validation, rollback and zero changes to US data.
6. Specify exactly which datasets require manual upload and the source URLs, file formats and manifest fields expected.
7. For initial acceptance, navigate **Italy → Lombardia → Como** and validate real observations, exact geographic identity, source links, clear numeric units, and correct period labeling.
8. Validate responsive dashboard and geographic persistence across **Overview, Food, Automotive, Housing, Utilities, Business Activity**, etc. Missing indicators should be explicit and never silently replaced by global averages.
9. Provide a before/after catalog inventory, security checks, typechecks, focused tests, source-to-publication samples, and PASS/FAIL evidence. Never claim all observations independently verified unless they actually were.

## 8. Exact next instruction to Codex

> Read `PULSE_ITALY_RESEARCH.md`. Perform a **read-only Italy integration audit** of the existing Alpha Digital Pulse codebase. Verify current official ISTAT, Eurostat, Movimprese, ACI, ARERA, MASE, MEF, and construction/tourism sources as applicable. Report actual APIs, download-only sources, licensing, geographic resolution, publication dates, rate limits, reusable existing components, and the smallest safe first integration plan for Italy → Lombardia → Como. Do not edit code, install dependencies, bulk-download datasets, or expose credentials. Provide CONFIRMED/PARTIAL/UNVERIFIED statuses, file paths, and precise blockers, then stop.

---

**Research caveat:** This handoff preserves the official-provider findings and representative figures from the preceding ChatGPT research. Provider services and their terms can change. The implementation agent must re-check live endpoint schemas, licenses, publication schedules, and exact dataset geography before calling anything production-ready.
