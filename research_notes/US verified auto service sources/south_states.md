# Official government registers of named auto-service businesses — Southern US states (TX, FL, GA, NC, SC, TN, AL, MS, LA, AR, KY, WV, OK)

Research date: 2026-11-21. About 19 tool calls. Coverage is uneven. Texas, Florida, Oklahoma and Tennessee were checked in depth. NC, GA and LA were checked lightly. **AL, MS, SC, WV, AR and KY dealer data were not verified beyond the agency name**, so treat them as gaps, not as "nothing exists".

## Q1. Does an official register exist (per state and category), which agency, and is licensing mandatory?

### Takeaway
Registers exist in most states for **car dealers** (DMV or motor vehicle commission, licensing mandatory) and for **inspection or emissions stations** in states that inspect. **Towing** is licensed at state level and published as bulk data only in Texas (TDLR). **General auto repair** is registered statewide only in Florida (FDACS, mandatory). No state-level repair-shop register was found in the other 12 states. **Tire shops** and **body/collision shops** have no dedicated state register in any of the 13 states examined.

### Cited Findings
**Texas**
- TDLR licenses **tow truck companies** and **vehicle storage facilities (VSFs)**. It also licenses individual tow operators and VSF employees. Licensing is mandatory, and TDLR runs a tow company and VSF inquiry page — [TDLR Tow/VSF Inquiry](https://www.tdlr.texas.gov/tools_search/); [TDLR license files](https://www.tdlr.texas.gov/LicenseSearch/licfile.asp)
- Texas DPS Regulatory Services Division (Vehicle Inspection) licenses **inspection stations**. It runs an active station locator and publishes monthly station disciplinary-action PDFs (for example, the May 2026 report lists a suspended Houston station by business ID, name, city and zip) — [DPS Inspection Station Locator](https://www.dps.texas.gov/apps/rsd/vi/vIactivestationlocator); [DPS disciplinary report May 2026](https://www.dps.texas.gov/sites/default/files/documents/rsd/vi/finaldiscactions/stations/202605vistndiscactions.pdf)
- TxDMV licenses **GDN (independent/used) dealers, franchise dealers and salvage dealers**. Its lookup is "updated daily", is searchable by business name, DBA, license number, city or county, and "a complete spreadsheet of active dealers is available" (bulletin dated 2023-06-13). The search is at texasdmv.my.salesforce-sites.com/dealers — [TxDMV bulletin](https://content.govdelivery.com/accounts/TXDMV/bulletins/35fdc87); [TxDMV dealer licensing](https://www.txdmv.gov/dealers/licensing)

**Florida**
- FDACS (Division of Consumer Services) runs **Motor Vehicle Repair Shop registration**. It is **mandatory**: "prior to offering motor vehicle repair services," a shop must obtain a registration certificate (form FDACS-10900), renewed every two years. FDACS posts signs on unregistered shops that have been ruled to be operating illegally — [Fla. Admin. Code 5J-12.002](https://www.law.cornell.edu/regulations/florida/Fla-Admin-Code-Ann-R-5J-12-002); [F.S. 559.904](https://www.flsenate.gov/Laws/Statutes/2018/0559.904)
- The FDACS Business License Lookup includes the program "MV-Motor Vehicle Repair". You can search by name, license number, phone, city or county, and limit results to active licenses. The page says some licenses may sit in a newer licensing database during a transition, so both should be searched — [FDACS Business Search](https://csapp.fdacs.gov/CSPublicApp/BusinessSearch/BusinessSearch.aspx)
- Some counties also license repair shops on top of the FDACS registration. Broward County is one example — [Broward Consumer Affairs Auto Repair](https://www.broward.org/consumer/ConsumerAffairs/AutoRepair)
- FLHSMV (Bureau of Dealer Services) licenses **dealers**. It publishes "List of Licensed Dealers" pages in three groups: Franchise & Service Facility; MH/RV; and Independent, Wholesale, Auction & Salvage. It also posts PDF bulletins of cancellations, revocations and suspensions — [FLHSMV list of licensed dealers](https://flhsmv.gov/motor-vehicles-tags-titles/dealers-installers-manufacturers-distributors-importers/mv-rv-mh-dealer-broker-licenses/list-licensed-dealers/wholesale-auction-salvage-dealers/wholesale-auction-salvage-dealers-1-b); [FLHSMV auction/status bulletin 2025-10-27](https://www.flhsmv.gov/pdf/bulletins/2025/10-27-2025%20Auction%20List.pdf)

**North Carolina**
- NCDMV licenses **safety and emissions inspection stations** and runs a station search by county, city or ZIP. A 2018 NCDOT release reported 1,316 safety-only and 4,983 emissions inspection stations (June 2018). Enforcement now sits with the NCSHP Investigative Services Unit — [NCDOT Inspection Stations](https://www.ncdot.gov/dmv/title-registration/emissions-safety/Pages/inspection-stations.aspx); [NCDOT "DMV Digits" release](https://www.ncdot.gov/news/press-releases/Pages/featured-content/dmv-digits-inspection-stations.aspx); [NCSHP ISU](https://www.ncshp.gov/investigative-services-unit)

**Georgia**
- Georgia EPD's I/M program runs emissions testing through the contractor-run Georgia's Clean Air Force, which has a stations page. EPD describes the program as using "nearly 700 testing stations". The source for that figure is a search snippet; the page was not fetched — [Clean Air Force Stations](https://cleanairforce.com/stations); [Georgia EPD I/M Unit](https://epd.georgia.gov/node/3606)

**Louisiana**
- Louisiana DEQ posts a PDF "Web_StationList_current" of inspection stations. The search snippet says it is current only as of 2017-05-01, so it is likely stale. The inspection program itself is run by DPS Office of Motor Vehicles — [LDEQ station list PDF](https://www.deq.louisiana.gov/assets/docs/Air/Web_StationList_current.pdf)

**Tennessee**
- The Tennessee Motor Vehicle Commission (Dept. of Commerce & Insurance) publishes an "Active Dealers Statewide" page. A search snippet describes it as a public Tableau dashboard with View Data and download options. The page returned HTTP 403 to the fetch tool, so this is not directly verified — [TN MVC Active Dealers Statewide](https://www.tn.gov/commerce/regboards/mvc/dealers.html)

**Oklahoma**
- The Used Motor Vehicle and Parts Commission licenses used dealers, wholesale dealers, automotive dismantlers and manufactured-home dealers. It publishes a dataset on data.ok.gov, covered under Q2 — [data.gov entry](https://catalog.data.gov/dataset/used-motor-vehicle-and-parts-commission-dealer-license-search)
- The Oklahoma New Motor Vehicle Commission licenses new (franchise) dealers. No list was found — [OMVC](https://www.ok.gov/omvc)

**Kentucky / Arkansas**
- The Kentucky Motor Vehicle Commission licenses dealers under KRS Chapter 190 — [KY MVC](https://mvc.ky.gov/Pages/default.aspx)
- The Arkansas Motor Vehicle Commission (Dept. of Labor & Licensing) licenses the new motor vehicle industry under Act 388 of 1975 — [AR MVC](https://labor.arkansas.gov/licensing/motor-vehicle-commission/)

### Inferences
- **Mandatory, near-complete registers:**
  - TX towing and VSFs (TDLR)
  - TX inspection stations (DPS)
  - TX, FL and OK used dealers
  - FL repair shops (FDACS)
  - NC inspection stations
- Coverage is complete only for businesses that comply. Florida, for example, has a sign-posting process for unregistered shops, which shows unregistered operators exist.
- TX inspection stations and NC emissions stations are mostly repair shops, oil-change shops and tire shops. They are a useful proxy for "verified repair/tire shop" in those states.
- Tennessee, Alabama, Mississippi, Arkansas, Kentucky, West Virginia, Oklahoma, South Carolina and most of Texas do not run general repair-shop licensing. This comes from domain knowledge and was not verified in this session. If it holds, no official repair-shop register exists there.

### Gaps
- **AL, MS, SC, WV:** no searches completed. Not yet checked:
  - Dealer agencies (AL Dept of Revenue/MVD, MS DOR or MS Motor Vehicle Commission, SC DMV dealer licensing, WV DMV dealer services).
  - WV and LA state safety-inspection station lists (both states run mandatory safety inspections).
- **KY, AR:** no dealer roster or download was found or confirmed.
- **GA:** the format of the Clean Air Force station list (download or locator only) was not confirmed.
- **TX:** whether DPS's ~"Active station" locator has a bulk export was not confirmed. None was seen.
- **Towing outside TX:** state towing licensing in FL, GA, LA and other states was not researched. FL towing is mainly county or municipal.

## Q2. Downloadable open data (CSV/API) vs web lookup only — exact URLs

### Takeaway
Only **Texas TDLR** (towing and VSFs) has been confirmed as a current, daily-refreshed bulk CSV. **Oklahoma UMVPC** has a CSV and CKAN API on data.ok.gov, but its catalog metadata shows a 2019 last-modified date. Florida FDACS (repair), Texas DPS (inspection) and NCDMV (inspection) appear to be **web lookup only**. TxDMV, FLHSMV and TN MVC offer dealer lists of uncertain format.

### Cited Findings
- **TX TDLR:** license files page — [licfile.asp](https://www.tdlr.texas.gov/LicenseSearch/licfile.asp)
  - Files are relative links under `../dbproduction2/`. TDLR's format file is at https://www.tdlr.texas.gov/dbproduction2/ttvsfformat.txt, which confirms the base path.
  - Files are CSV and "updated everyday".
  - Timestamps on 2026-11-21:

    | File | Size |
    |---|---|
    | `TowCompanies.csv` | 1.07 MB |
    | `VSFs.csv` | 0.56 MB |
    | `Lttowopr.csv` (individual tow operators) | 4.14 MB |
    | `Ltvsfemp.csv` (VSF employees) | 0.58 MB |
    | `ltlicfile.csv` (all licenses) | 190 MB |

  - There is also a data.gov or Austin-harvested "TDLR - All Licenses" entry — [catalog.data.gov TDLR All Licenses](https://catalog.data.gov/dataset/tdlr-all-licenses)
- **OK UMVPC:** CSV at https://data.ok.gov/dataset/b3dc09f1-4eec-4159-87d4-c2edaa795edc/resource/c6214c08-692e-4bb1-aab8-7a719d8def1a/download/data-used-motor-vehicle-and-parts-commission-dealer-license-search.csv — [data.gov entry](https://catalog.data.gov/dataset/used-motor-vehicle-and-parts-commission-dealer-license-search)
  - The API is datastore_search with resource_id `c6214c08-692e-4bb1-aab8-7a719d8def1a`.
- **FL FDACS:** the Business Search page has no export, download or print option. Results are on screen only — [FDACS Business Search](https://csapp.fdacs.gov/CSPublicApp/BusinessSearch/BusinessSearch.aspx)
- **TX DPS:** the inspection locator returns results by ZIP code, with a print option. No CSV was found — [DPS locator results](https://www.dps.texas.gov/apps/rsd/vi/viactivestationlocator/visrchresults.aspx)
- **NC:** the NCDMV station search covers county, city and ZIP. No bulk file was found — [NCDOT Inspection Stations](https://www.ncdot.gov/dmv/title-registration/emissions-safety/Pages/inspection-stations.aspx)
- **TxDMV:** a "complete spreadsheet of active dealers" is offered from the dealer lookup, but the bulletin gives no direct file URL — [TxDMV bulletin](https://content.govdelivery.com/accounts/TXDMV/bulletins/35fdc87)
- **FLHSMV:** the dealer list pages exist, but the fetch did not reveal their format (HTML, PDF or XLS) — [FLHSMV list](https://flhsmv.gov/motor-vehicles-tags-titles/dealers-installers-manufacturers-distributors-importers/mv-rv-mh-dealer-broker-licenses/list-licensed-dealers/wholesale-auction-salvage-dealers/wholesale-auction-salvage-dealers-1-b)
- **TN MVC:** the Tableau dashboard is reported to allow data download. The page returned 403 to the fetch — [TN MVC Active Dealers](https://www.tn.gov/commerce/regboards/mvc/dealers.html)
- **LA:** the DEQ station list is a PDF only, from 2017 — [LDEQ PDF](https://www.deq.louisiana.gov/assets/docs/Air/Web_StationList_current.pdf)
- No dataset on data.texas.gov was found for TxDMV dealers or DPS inspection stations.

### Inferences
- **Usable now for a verified map:** TDLR `TowCompanies.csv` and `VSFs.csv`. OK UMVPC is usable after checking whether the CSV itself is current.
- **Need scraping or a public-records request:** FDACS repair shops, TX DPS stations and NC stations. Florida's Ch. 119 and the Texas PIA make a records request a realistic route to the full FDACS or DPS roster.

### Gaps
- Whether the OK CSV content is refreshed weekly as described, given the 2019 metadata date. It was not downloaded.
- The exact download URL and format for the TxDMV active-dealer spreadsheet.
- The FLHSMV list format.
- The TN Tableau export.

## Q3. Fields, lat/long, update frequency, record counts

### Takeaway
None of the confirmed files include lat/long, so geocoding is required. TDLR certificate files are rich (site address, county, DBA, insurance) and refresh daily.

### Cited Findings
- **TDLR certificate format** (TowCompanies and VSFs), 25 fields — [ttvsfformat.txt](https://www.tdlr.texas.gov/dbproduction2/ttvsfformat.txt):
  - Certificate number, certificate type, customer name, DBA, phone
  - Mailing address (lines 1–2, city, state, zip+4)
  - **Site address** (lines 1–2, city, **county**, state, zip+4)
  - TDI number, insurer name, policy type, coverage amount, policy effective and cancellation dates
  - Vehicles covered (tow companies only)
  - No lat/long, no explicit status, no expiry field.
- **TDLR update cadence:** daily. Files were timestamped 2026-11-21 06:15 — [licfile.asp](https://www.tdlr.texas.gov/LicenseSearch/licfile.asp)
- **TX DPS locator fields** (per search snippet): station, address, city, phone, inspection types — [DPS locator](https://www.dps.texas.gov/apps/rsd/vi/vIactivestationlocator)
- **TxDMV lookup:** updated daily; searchable fields are business name, DBA, license number, city and county — [TxDMV bulletin](https://content.govdelivery.com/accounts/TXDMV/bulletins/35fdc87)
- **OK UMVPC:** "updated weekly"; metadata last modified 2019-10-31; catalog checked 2026-09-10 — [data.gov entry](https://catalog.data.gov/dataset/used-motor-vehicle-and-parts-commission-dealer-license-search)
- **Record counts found:**
  - NC: 1,316 safety and 4,983 emissions stations (June 2018) — [NCDOT](https://www.ncdot.gov/news/press-releases/Pages/featured-content/dmv-digits-inspection-stations.aspx)
  - GA: about 700 emissions stations — [GA EPD](https://epd.georgia.gov/node/3606)
  - TX TowCompanies.csv is 1.07 MB. That suggests several thousand rows, but this is an estimate, not a count.

### Inferences
- The TDLR file has no status column, which suggests it lists current certificate holders. Policy cancellation dates can flag lapsed insurance.

### Gaps
- Actual row counts for any file (none were downloaded).
- FDACS registrant count.
- Fields in the OK CSV.

## Q4. Reuse licence / terms of use and privacy

### Takeaway
None of the sources found carry an explicit open licence. Reuse rests on state public-records law (TX PIA, FL Ch. 119), and the sources examined stated no use restrictions. Several registers name sole proprietors personally.

### Cited Findings
- **TDLR:** the license-files page states no licence or usage terms. It links to an Open Records Policy and a Link Policy, which were not read — [licfile.asp](https://www.tdlr.texas.gov/LicenseSearch/licfile.asp)
- **data.gov "TDLR - All Licenses":** the entry is marked "Non-Federal dataset covered by different Terms of Use than Data.gov" — [catalog.data.gov](https://catalog.data.gov/dataset/tdlr-all-licenses)
- **OK UMVPC:** no licence stated; access level "public" — [data.gov entry](https://catalog.data.gov/dataset/used-motor-vehicle-and-parts-commission-dealer-license-search)
- **FLHSMV:** advises that listings are "valid as of the date posted" and that current status should be confirmed with a regional office — [FLHSMV bulletin](https://www.flhsmv.gov/pdf/bulletins/2025/10-27-2025%20Auction%20List.pdf)
- **Privacy:**
  - The TDLR "customer name" field holds the license-holder name, which for sole proprietors is a personal name — [ttvsfformat.txt](https://www.tdlr.texas.gov/dbproduction2/ttvsfformat.txt)
  - The individual tow-operator and VSF-employee files (`Lttowopr.csv`, `Ltvsfemp.csv`) are lists of people, not businesses, and should be excluded from a business map — [licfile.asp](https://www.tdlr.texas.gov/LicenseSearch/licfile.asp)
  - TX DPS disciplinary PDFs name individual inspectors — [DPS May 2026 report](https://www.dps.texas.gov/sites/default/files/documents/rsd/vi/finaldiscactions/stations/202605vistndiscactions.pdf)

### Inferences
- For a public map, display the DBA or business name and site address only. Drop personal names where the DBA is missing, and drop the mailing address, which may be a home address.
- Restrictions under Florida and Texas public-records law on commercial or solicitation use apply mainly to specific categories, such as DHSMV personal driver/vehicle records under the federal DPPA. Business license rosters are generally public. This is inferred and needs legal confirmation.

### Gaps
- The text of the TDLR Open Records Policy.
- FDACS public-records terms and fees for a bulk extract of motor vehicle repair (MV) registrants.
- Whether Texas Gov't Code restrictions on commercial use of certain lists apply. Not researched.
