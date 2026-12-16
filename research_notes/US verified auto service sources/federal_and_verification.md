# US Federal / National Sources and Verification Methods for Automotive Service Businesses (VIES replacement)

Research date: 2026-11-21. Live checks (Socrata metadata/count queries, Overture taxonomy CSV) were run on that date; the figures below come from those queries.

## Q1. What is the best US "verified" check (official, free, automatable, bulk) analogous to VIES?

### Takeaway
The US has no single national business register and no public VIES-style tax-ID validator. The nearest equivalent is a state check: the entity is active in its state's Secretary of State (or Comptroller) registry and the registered name matches. It can be bulk-automated today in states that publish open registries (CO public domain, NY, TX, FL via SFTP). Towing adds a federal check on top of that: an active USDOT number in the FMCSA Company Census, matched on name. That check covers only carriers, and the tow flag is ambiguous (see Q2).

### Cited Findings
**IRS / EIN (no public validator)**
- IRS TIN Matching is "a pre-filing service only offered to payers and/or their authorized agents who submit information returns". Access is limited to payers on the IRS Payer Account File, needs an application and login, and results may be used only for filing information returns. Interactive matching takes up to 25 name/TIN pairs and bulk matching up to 100,000. — [IRS TIN Matching](https://www.irs.gov/node/59071); [IRS TIN matching tools](https://www.irs.gov/node/44186)
- My searches found no IRS public lookup or bulk register of for-profit businesses or EINs. — searched; see [IRS TIN matching tools](https://www.irs.gov/node/44186)

**State registries with open bulk data (checked live 2026-11-21)**
- **Colorado.** "Business Entities in Colorado" on data.colorado.gov (id 4ykn-tg5h), licence **Public Domain**, attribution CDOS. The data was last updated 2026-11-21, so it refreshes about daily. It has 3,141,874 rows covering entities registered "since 1864". Fields: entityid, entityname, principal and mailing address, **entitystatus**, entitytype, jurisdiction of formation, registered agent fields, entityformdate. Related datasets: "Business Entities in Colorado with a True Name" (qpft-q492), which covers trade names/DBAs, and "ByLocation" (9se3-vmsv). — [data.colorado.gov/d/4ykn-tg5h](https://data.colorado.gov/d/4ykn-tg5h); [data.colorado.gov/d/qpft-q492](https://data.colorado.gov/d/qpft-q492); [Colorado Information Marketplace](https://coloradosos.gov/pubs/info_center/COinfoMarket.html)
- **New York.** "Active Corporations: Beginning 1800" on data.ny.gov (id n9v6-gdp6), attribution NY Department of State. It was updated 2026-11-21 and has 4,285,565 rows. The dataset itself says it holds "information on all active corporations as of the last business day of the specified month and year". Fields: dos_id, current_entity_name, initial_dos_filing_date, county, jurisdiction, entity_type, DOS process address, chairman, registered agent, location address. It has **no status field** because every row is active, and no licence field is set in the metadata. A related dataset covers name/status history (ekwr-p59j). — [data.ny.gov/d/n9v6-gdp6](https://data.ny.gov/d/n9v6-gdp6); [data.gov catalog](https://catalog.data.gov/dataset/active-corporations-beginning-1800)
- **Texas.** "Active Franchise Taxpayers" on data.texas.gov (id 9cir-efmm), from the Texas Comptroller. It was updated 2026-11-21 and has 3,541,371 rows. Fields: taxpayer_number, taxpayer_name, address, organizational type, SOS file number, sos_charter_date, **sos_status_code**, **right_to_transact_business_code**. No licence field is set in the metadata. — [data.texas.gov/d/9cir-efmm](https://data.texas.gov/d/9cir-efmm)
- **Florida.** Sunbiz (Division of Corporations) offers free bulk files over SFTP (sftp.floridados.gov, public read-only login published on the official page) or by browser. Quarterly full files (January, April, July, October) contain "all data on record", split into 10 files. Daily files hold each business day's new filings. A separate fictitious-name (DBA) data file is also published. Coverage is corporations, LLCs and LPs. — [Sunbiz Data Downloads](https://dos.fl.gov/sunbiz/other-services/data-downloads/); [Quarterly Data](https://dos.fl.gov/sunbiz/other-services/data-downloads/quarterly-data); [Daily Data](https://dos.fl.gov/sunbiz/other-services/data-downloads/daily-data/); [Fictitious Name Data File](https://dos.fl.gov/sunbiz/other-services/data-downloads/fictitious-name-data-file); [Data usage guide](https://dos.fl.gov/sunbiz/other-services/data-downloads/data-usage-guide/)
- **Washington.** data.wa.gov's "Corporations Search" (f9jk-mm39) was last updated in 2015 and "Business Lookup" (4wur-kfnr) in 2016, so both are stale. Washington also has a current, licence-specific dataset, "L&I Contractor License – Principal Data" (4xk5-x9j6, ODC-PDDL, updated 2026-11-22), but it covers contractors, not auto. — [data.wa.gov/d/f9jk-mm39](https://data.wa.gov/d/f9jk-mm39); [data.wa.gov/d/4xk5-x9j6](https://data.wa.gov/d/4xk5-x9j6)
- **Oregon.** Not checked; no data was retrieved.

### Inferences
- **Proposed "verified" rule (US):** all of the following must hold.
  1. The business's own website publishes an identifier or legal name. US sites rarely show a registry ID, so the anchor will usually be the legal name plus address. A USDOT number is common on towing sites.
  2. That name matches an entity whose status is active or in good standing in an official state registry, or the USDOT number is active in the FMCSA Census.
  3. The registry address (principal or location) agrees with the place, at least on city and ZIP.

  This check is weaker than VIES. VIES confirms an active VAT registration for a trading business. A state registry only proves that a legal entity exists and is current, not that it operates at that location.
- **Blind spots.** Sole proprietors and general partnerships often never register with the state, so they will fall into "crosschecked" at best. DBA/assumed names are usually filed at county level, except in states with state DBA files (FL fictitious names, CO true-name dataset), which helps name matching.
- **Status semantics differ by state.** CO has `entitystatus`, TX has `sos_status_code` and `right_to_transact_business_code`, and NY is active-only, so absence from NY means not active. Each state needs its own normaliser.
- **Licensing.** Colorado is clean (Public Domain). NY and TX metadata carry no explicit licence. US state government data is generally public record, but state open-data portal terms should be checked before redistribution. SAM.gov's Public Extract is listed as CC0 on data.gov (see Q2).

### Gaps
- I did not compile a full 50-state inventory of free bulk registries. Only CO, NY, TX, FL and WA were checked; OR, CA and others were not.
- I did not confirm terms of use for data.ny.gov and data.texas.gov (no licence in metadata).
- I found no source on whether these registries publish a "good standing" flag separate from "active". TX's right_to_transact_business_code is the closest.
- I did not research industry-specific state licence registries (e.g., state auto repair facility licensing such as California BAR, state dealer licensing, state insurance agency licensing), though these may be the strongest official per-trade checks. They are probably covered by another researcher.

## Q2. Which federal datasets are usable now, and under what terms?

### Takeaway
- **FMCSA Company Census:** usable now, free and bulk, with daily refresh, public rights and a USDOT key. It is the only federal dataset that gives named, addressed, status-flagged records relevant to towing.
- **SAM.gov Public Extract:** usable (CC0 per data.gov), but it covers only businesses seeking federal awards, so auto shop coverage will be thin.
- **EPA FRS:** has names, lat/long and NAICS, but includes only environmentally regulated facilities.
- **Census CBP:** counts only.
- **Overture Places:** the best named-record primary source (CDLA-Permissive-2.0 / Apache-2.0 / CC0, with no OSM data). It is not official, so it cannot be the "verified" signal.
- **OpenCorporates:** needs a paid non-share-alike licence for proprietary commercial use.

### Cited Findings
**FMCSA Company Census File** (data.transportation.gov id az4n-8mr2)
- "Contains records for active, inactive, and pending entities registered with FMCSA." Publisher FMCSA, access level "public", rights "public". Bulk CSV/JSON/XML at `https://data.transportation.gov/api/v3/views/az4n-8mr2/export.csv?accessType=DOWNLOAD`; the Socrata SODA API also works. — [data.gov: Company Census File](https://catalog.data.gov/dataset/company-census-file)
- Refreshed daily from a database that is 24 hours old. Shipper-only entities and entities with an active HMSP are excluded. — [data.gov: Company Census File](https://catalog.data.gov/dataset/company-census-file)
- There are 147 columns (from the live schema at https://data.transportation.gov/api/views/az4n-8mr2/columns.json). The relevant ones:
  - Identity: `dot_number`, `legal_name`, `dba_name`, `status_code` (A/I/P)
  - Physical address: `phy_street`, `phy_city`, `phy_state`, `phy_zip`, `phy_cnty`
  - Mailing address fields
  - Contact and people: `phone`, `cell_phone`, `email_address`, `company_officer_1`, `company_officer_2`
  - Operations: `carrier_operation`, `business_org_desc`, `power_units`, `total_drivers`, `mcs150_date`, `add_date`
  - Docket/MC numbers with `docket*_status_code`
  - Safety: `safety_rating`
  - Cargo flags, including `crgo_drivetow`

  There is **no lat/long and no NAICS**. — [columns.json](https://data.transportation.gov/api/views/az4n-8mr2/columns.json)
- Live counts on 2026-11-21:
  - 4,533,674 total records: 2,248,825 Active, 2,283,414 Inactive, 1,435 Pending.
  - Records with `crgo_drivetow='X'`: 104,447 Active, 90,887 Inactive, 44 Pending. — [SODA query on az4n-8mr2](https://data.transportation.gov/resource/az4n-8mr2.json)
- Related FMCSA datasets: "Carrier" (operating authority and insurance), "Carrier – All With History", and "Motor Carrier Registrations – Census Files". — [data.gov Carrier](https://catalog.data.gov/dataset/carrier); [Motor Carrier Registrations – Census Files](https://catalog.data.gov/dataset/motor-carrier-registrations-census-files)
- The FMCSA Data Dissemination Program page returned HTTP 403 to automated fetch, so I could not confirm its terms or paid products. — [FMCSA Open Data Program](https://www.fmcsa.dot.gov/registration/fmcsa-data-dissemination-program)

**SAM.gov entity registration**
- The data.gov catalog lists "SAM Public Extract – Entity Registration" as CC0, but notes it is governed by SAM.gov's own Terms of Use. — [data.gov SAM Public Extract](https://catalog.data.gov/dataset/system-for-award-management-sam-public-extract-entity-registration)
- Public entity extracts contain "publicly available entities and their unclassified data" (FOIA-releasable). They are produced monthly, on the first Sunday after 7 AM ET; daily files exist only for FOUO/Sensitive extracts.
  - An `api_key` is required, from a personal account or a system account with "Read Public".
  - Default daily limits: 10 requests/day for a non-federal user with no role, 1,000/day for a non-federal user with a role or a non-federal system account. — [GSA SAM Entity Extracts API](https://open.gsa.gov/api/sam-entity-extracts-api)
- SAM.gov Terms of Use:
  - The FOUO entity API must not be used to build a public view; public display must use the public API.
  - Bots or scraping of restricted or sensitive data are prohibited. — [SAM.gov Terms of Use](https://sam.gov/about/terms-of-use)
- Field list: see the "Public Extract Layout" and the [SAM Functional Data Dictionary](https://open.gsa.gov/api/entity-api/v1/SAM%20Functional%20Data%20Dictionary.pdf). I did not extract it.

**EPA Facility Registry Service (FRS)**
- FRS state and national combined CSV zips contain facility name/address, geospatial locations, program interests, organizations, SIC/NAICS, alternative names, contacts and mailing data. A single National zip is offered. — [EPA State Combined CSV Download Files](https://epa.gov/frs/epa-state-combined-csv-download-files)
- A flattened single-file CSV per state or nationally includes name, address, geospatial info, affiliated programs and SIC/NAICS codes with descriptions. — [FRS facilities state single file CSV](https://www.epa.gov/frs/frs-facilities-state-single-file-csv-download)
- ECHO's FRS download includes FRS_FACILITIES.csv (`FAC_NAME`, `FAC_STREET/CITY/STATE/ZIP/COUNTY`, `LATITUDE_MEASURE`, `LONGITUDE_MEASURE`, `REGISTRY_ID`), FRS_NAICS_CODES.csv (6-digit `NAICS_CODE` by `REGISTRY_ID`), plus SIC and program links. The page notes this "is not a complete FRS download". — [ECHO FRS Download Summary](https://echo.epa.gov/tools/data-downloads/frs-download-summary)
- Other sources: an EPA geospatial download service is available ([EPA FRS Geospatial](https://epa.gov/frs/geospatial-data-download-service)), and the combined CSVs are reported as updated monthly ([EPA data downloads](https://epa.gov/enviro/data-downloads)).

**Census County Business Patterns**
- "No data are published that would disclose the operations of an individual employer". Even revealing that an entity is in the data is prohibited. Values are noise-infused. CBP publishes 2- to 6-digit NAICS counts only. — [CBP FAQ](https://www.census.gov/programs-surveys/cbp/about/faqs.html); [CBP Methodology](https://census.gov/programs-surveys/cbp/technical-documentation/methodology.html)

**Overture Maps Places (primary named records; not official)**
- Licences by source as of November 2026, with feature counts (global):

| Source | Licence | Features |
|---|---|---|
| Meta | CDLA-Permissive-2.0 | 61,265,630 |
| BrightQuery | CDLA-Permissive-2.0 | 16,774,347 |
| Microsoft | CDLA-Permissive-2.0 | 5,855,583 |
| Foursquare | **Apache-2.0** | 3,610,878 |
| AllThePlaces | **CC0-1.0** | 1,968,245 |
| Uberall | CDLA-Permissive-2.0 | 491,470 |
| PinMeTo | CDLA-Permissive-2.0 | 150,879 |
| DAC | CDLA-Permissive-2.0 | 148,578 |
| Krick | CDLA-Permissive-2.0 | 13,168 |
| Birdeye | CDLA-Permissive-2.0 | 11,850 |
| OpenTravel | CDLA-Permissive-2.0 | 2,724 |
| RenderSEO | CDLA-Permissive-2.0 | 2,396 |

  The theme "contains no OpenStreetMap data and carries none of the share-alike obligations of the ODbL". Releases are monthly; the taxonomy is updated quarterly (March, June, September, December). — [Overture Places Guide](https://docs.overturemaps.org/guides/places)
- Foursquare records are single-sourced, so their attributes are not blended. To build a CDLA-only set, filter out source = "Foursquare". — [Overture release notes 2025-09-24](https://docs.overturemaps.org/blog/2025/09/24/release-notes/)
- Fields include `names`, `websites`, `phones`, `emails`, `socials`, `brand`, `addresses`, `confidence`, `operating_status`, `sources`, `basic_category`, `taxonomy`. The legacy `categories` property was removed in the September 2026 release. **`websites` and `phones` exist and are directly useful for the website-scrape verification step.** — [Overture Places Guide](https://docs.overturemaps.org/guides/places)
- Relevant taxonomy categories (release 2026-10-21.0):

| Trade | Category path | Basic category |
|---|---|---|
| Automotive service (parent) | `travel_and_transportation > vehicle_service > automotive_service` | is basic |
| Auto body | `auto_body_shop` | automotive_service |
| Repair | `automotive_repair`, plus children `auto_electrical_repair`, `brake_service_and_repair`, `exhaust_and_muffler_repair`, `transmission_repair`, `tire_dealer_and_repair` | automotive_service |
| Tires | `tire_shop` | automotive_service |
| Towing | `towing_service` | automotive_service |
| Roadside | `emergency_roadside_service`, `roadside_assistance` | automotive_service / vehicle_service |
| Glass | `auto_glass_service` | automotive_service |
| Other service | `oil_change_station`, `emissions_inspection` | automotive_service |
| Dealers | `shopping > vehicle_dealer > auto_dealer` (is basic), with `used_auto_dealer`, `auto_broker`, `auto_leasing` | auto_dealer |
| Insurance | `services_and_business > financial_service > insurance_agency` (with `auto_insurance` and others) | financial_service |
| Parts | `auto_parts_store` | vehicle_parts_store |

  — [taxonomy.csv](https://labs.overturemaps.org/web-tools/taxonomy-explorer/taxonomy/2026-10-21.0/taxonomy.csv); [Taxonomy Explorer](https://docs.overturemaps.org/guides/places/taxonomy-explorer/)

**OpenCorporates**
- API keys come either free to "Permitted Users" (share-alike keys) or for a fee under non-share-alike terms. Share-alike keys require evidence of use and that you contribute back under an open licence. — [OpenCorporates Terms of use](https://opencorporates.com/terms-of-use-2/); [Self-serve API terms](https://opencorporates.com/legal-information/self-service-api-terms-of-service/)
- Third-party (unverified) prices: Essentials £2,250/yr, Starter £6,600, Basic £12,000; Enterprise on request. — [zephira.ai review](https://zephira.ai/opencorporates-pricing-explained-2026-plans-api-limits-licensing-and-what-it-means-in-production/); official page: [OpenCorporates Pricing](https://opencorporates.com/pricing/)

### Inferences
**Per-candidate assessment**
- **FMCSA Census (verification for towing).**
  - Usage: match Overture `towing_service` places to FMCSA on normalised legal_name/dba_name + phy_city/phy_zip, and/or phone (FMCSA `phone` vs Overture `phones`). Add USDOT if it is shown on the website. `status_code='A'` is the "active" signal.
  - Caveats: `crgo_drivetow` means "driveaway/towaway" cargo (vehicles transported by being driven or towed). It is not a clean "wrecker service" flag and will include auto transporters. Many local tow operators run intrastate-only and need USDOT only where their state requires it. Use FMCSA as verification, not as the primary source.
  - Also: `email_address` and officer names are personal data; don't republish them.
- **SAM.gov.** Low coverage for local shops, since only firms seeking federal contracts or grants register. Keys and low rate limits (10/day without a role) make it a minor corroborator. NAICS 811111/811121 filters are possible once the layout is checked. It should not be the primary verification route.
- **EPA FRS.** Includes only auto shops that hold an EPA or state environmental program record (e.g., hazardous-waste generator IDs, air permits for paint booths in body shops). Expect partial coverage, skewed to body shops. It is useful as an official "facility exists at this address with this name" corroboration and has lat/long. No licence statement was found; federal government works are generally not copyrighted (17 U.S.C. §105), but that was not confirmed on the page.
- **Census CBP.** Useful only to estimate expected coverage (e.g., the CBP count for NAICS 8111 by county vs Overture counts per county).
- **Overture.** Same role as in Italy. BrightQuery (16.8M records, CDLA) is a large US contributor that, as I recall, builds from government filings. That would partly overlap the registry checks, so don't count it as an independent source against a state registry for "crosschecked". This is an inference and was not confirmed.
- **Private lists (ASE Blue Seal, I-CAR Gold Class, AAA Approved Auto Repair).** These are industry or private certifications. They may be used only for corroboration, never as "verified". I did not research their access or terms.

### Gaps
- **Overture.** No US-specific record counts per category were found; this needs a DuckDB/Athena query on the current release.
- **FMCSA.** Terms page blocked (403); there is no explicit licence beyond "public" rights on data.gov. I could not confirm whether QCMobile API key terms restrict marketing use.
- **SAM.gov.** Exact public-extract fields were not extracted (believed to include legal business name, DBA, physical address, NAICS, registration status/expiration, but unconfirmed). Count of NAICS 8111 registrants unknown.
- **EPA FRS.** No licence or terms text was found on the download pages. Count of FRS facilities with NAICS 811111/811121 not queried.
- **Private lists.** ASE / I-CAR / AAA access methods and terms were not researched.
- **IRS.** No source explicitly states "no public EIN lookup exists". The conclusion rests on TIN Matching being payer-only. The IRS EO BMF extract covers tax-exempt organisations only and was not cited here.
