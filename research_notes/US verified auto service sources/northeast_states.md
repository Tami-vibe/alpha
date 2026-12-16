# Official open-data registers of named automotive service businesses — Northeast / Mid-Atlantic (NY, NJ, PA, CT, MA, RI, VT, NH, ME, MD, DE, DC, VA)

Method note: Socrata datasets were checked directly through their metadata and SODA APIs on 2026-11-21 (`/api/views/{id}.json`, `/resource/{id}.json`, and the Socrata discovery API `api.us.socrata.com/api/catalog/v1`). Counts below are live query results from that date. The DC ArcGIS layer was queried through its REST endpoint. All other states were checked by web search only, which is weaker evidence. "Not found" means I did not find an open dataset. It does not prove that none exists.

## Q1. Which states publish an official, downloadable register, and for which categories?

### Takeaway
Five jurisdictions have official, machine-readable, geocoded registers: New York State (DMV: repair, body, dealers, inspection stations, all in one dataset), New York City (DCWP: tow companies and used-auto dealers), Connecticut (DMV: dealers and general repairers), New Jersey (MVC: inspection and emission-repair facilities) and DC (DLCP business licenses: auto repair, dealers, tow). Maryland only has a small emissions-repair list (129 shops). PA, VA, MA, MD (safety inspection), NH and VT offer web lookups or PDFs but no open data. DE's licensing dataset has no automotive categories. For RI and ME I found nothing. No state in this region publishes an official open dataset of tire shops.

### Cited Findings

**New York State — DMV "Facilities Licensed by the Department of Motor Vehicles (DMV)" (nhjr-rpi2)** — VERIFIED via API
- URL: https://data.ny.gov/Transportation/Facilities-Licensed-by-the-Department-of-Motor-Veh/nhjr-rpi2. CSV: https://data.ny.gov/api/views/nhjr-rpi2/rows.csv?accessType=DOWNLOAD. Also available through the SODA API (JSON/CSV/GeoJSON). Owner: NYS DMV, Vehicle Safety Services. Posting frequency is listed as "Annually", but the rows were last updated 2026-11-02 and the latest `last_renewal_date` is 2026-10-30, so in practice it updates more often than annually. — [data.ny.gov metadata API](https://data.ny.gov/api/views/nhjr-rpi2.json)
- Fields: facility (number), facility_name, facility_name_overflow, facility_street, facility_city, facility_state, facility_zip_code, facility_county, owner_name, owner_name_overflow, business_type, original issuance date, last_renewal_date, expiration_date, georeference (point lat/long). There is no explicit status field and no DBA field. There is one row per facility × license type. — [metadata API](https://data.ny.gov/api/views/nhjr-rpi2.json)
- Important limitation: "Facilities expired less than 6 years are included in the data set." You must filter on `expiration_date` to get current licensees. — [metadata API](https://data.ny.gov/api/views/nhjr-rpi2.json)
- Business type codes (from the column description): DIA Drive-in Appraiser; DIS Dismantler; DLB Boat Dealer; DLN New Car Dealer; DLS Snowmobile Dealer; DLU Used Car Dealer; DLW Wholesale Dealer; ISD Dealer Inspection Station; ISF Fleet Inspection Station; ISP Public Inspection Station; IVC Itinerant Vehicle; MCC Mobile Car Crusher; RS Repair Shop; RSB Repair Shop Body; SCC Scrap Collector; SCP Scrap Processor; SLP Salvage Pool; TRS Transporter; YTB Yacht Broker; ATV ATV-only dealer; ABK Automobile Broker. — [metadata API](https://data.ny.gov/api/views/nhjr-rpi2.json)
- Record count (live, 2026-11-21): 54,508 rows, 33,335 distinct facility numbers, and 52,542 rows with a georeference. Rows with expiration_date on or after 2026-11-21 cover 24,217 distinct facilities. Unexpired counts by type (unexpired / all rows): RS repair shop 13,489 / 18,278; RSB body shop 2,506 / 3,438; ISP public inspection 8,028 / 10,437; ISD 220 / 329; ISF 184 / 223; DLU used dealer 7,585 / 10,744; DLN new dealer 1,030 / 1,339; DLW 992 / 1,447; TRS 1,354 / 1,760; DIS 405 / 545. — computed from the [CSV download](https://data.ny.gov/api/views/nhjr-rpi2/rows.csv?accessType=DOWNLOAD)
- Attachments: Overview, Data Dictionary and Benefits PDFs (NYSDMV_FacilitiesLicensedByDMV_*.pdf). — [metadata API](https://data.ny.gov/api/views/nhjr-rpi2.json)
- Filtered views of the same data: "Vehicle Repair Shops Across New York State" (icjc-x44x), "Vehicle Inspection Stations Across New York State" (2art-mint, map fmuw-smd7), "Car, Boat, and Snowmobile Dealerships Across NYS" (p9e5-nfyh, map c73f-u85v). — [Socrata catalog API](https://api.us.socrata.com/api/catalog/v1?domains=data.ny.gov&q=inspection%20station)
- No NYS DMV tow dataset was found on data.ny.gov. A "tow" search returned only "Ski Tows Registration". — [catalog API](https://api.us.socrata.com/api/catalog/v1?domains=data.ny.gov&q=tow)

**New York City — DCWP** — VERIFIED via API
- "Issued Licenses" (w7w3-xahh) is the dataset formerly known as "Legally Operating Businesses". It has 74,915 rows, updates weekly, and was last updated 2026-11-20. Fields: license_nbr, business_name, dba_trade_name, business_unique_id, business_category, license_type, license_status, license_creation_date, lic_expir_dd, contact_phone, the full address, borough, BIN/BBL, latitude, longitude. — [NYC Open Data metadata](https://data.cityofnewyork.us/api/views/w7w3-xahh.json)
- Auto categories (Active / all rows): Tow Truck Company 226 / 383; Secondhand Dealer – Auto 441 / 703; Garage & Parking Lot 1,778 active; Car Wash 179 active; Tow Truck Driver 3,260 rows (these are individuals). — [SODA query](https://data.cityofnewyork.us/resource/w7w3-xahh.json)
- "DARP-ROTOW Enrollment Status of Active Tow Truck Companies" (q5u8-89nv): 222 active DCWP-licensed tow companies with DARP/ROTOW enrollment, address, and lat/long. Updated monthly, last on 2026-11-02. — [metadata](https://data.cityofnewyork.us/api/views/q5u8-89nv.json)
- "DCWP Licensed Vehicles" (9vpn-rpgs): 1,695 vehicles (tow trucks and others), with no addresses. Last updated 2026-05-02. — [metadata](https://data.cityofnewyork.us/api/views/9vpn-rpgs.json)

**Connecticut — DMV "Licensed Automobile Dealers, Repairers, Leasing Companies and Manufacturers" (apne-w8c6)** — VERIFIED via API
- URL: https://data.ct.gov/d/apne-w8c6. Updated weekly, last on 2026-11-21. License: Public Domain. 5,375 rows (4,990 with state = CT). — [metadata](https://data.ct.gov/api/views/apne-w8c6.json)
- Fields: license_num, dba_indicator, business_name, business_address, note, city, state, zip_code, license_expiration, license_type, geocoded_column (point). The description warns that the license is often held in the corporate name while the address is that of the DBA. — [metadata](https://data.ct.gov/api/views/apne-w8c6.json)
- Types: USED DEALER 2,305; GENERAL REPAIRER 1,580; NEW DEALER 697; LEASING 468; MANUFACTURER 141; RECYCLER 110; ONLINE REG PURPOSES ONLY 74. Body shops and inspection stations are not separate types, and some rows are out-of-state lessors. — [SODA query](https://data.ct.gov/resource/apne-w8c6.json)

**New Jersey — MVC "Vehicle Inspection Facility Locations" (t6tk-mr48)** — VERIFIED via API
- 1,144 rows: Private Inspection Facility 852; Emission Repair Facility 265; State Inspection Facility 24; State Specialty 3. Fields: type, lic_id, st_nm (name), adr_street, adr_city, adr_state, zip, phone_no, county, inspection_type, geocoded_column. Last updated 2026-11-17. The map view "Emission Repair and Private Inspection Facilities" (rggz-cv9v) is listed as updated weekly. No license is stated in the metadata. — [metadata](https://data.nj.gov/api/views/t6tk-mr48.json); [map metadata](https://data.nj.gov/api/views/rggz-cv9v.json)
- I found no NJ open dataset of dealers, repair/body shops or towing companies. — [catalog API](https://api.us.socrata.com/api/catalog/v1?domains=data.nj.gov&q=inspection)

**District of Columbia — DLCP Basic Business License feed (ArcGIS)** — VERIFIED via REST
- Layer: https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCRA/MapServer/0. Hub page: opendata.dc.gov/datasets/DCGIS::basic-business-licenses. The data.gov listing gives a CC-BY license and CSV/GeoJSON/GeoService formats. — [catalog.data.gov](https://catalog.data.gov/dataset/basic-business-licenses); [layer JSON](https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCRA/MapServer/0?f=pjson)
- Fields include LICENSESTATUS, BUSINESSACTIVITY, PREMISEADDRESS, ENTITYNAME, ENTITYTRADENAME, LICENSEENDDATE, BUSINESSOWNERFIRST/LASTNAME, AGENT names, LATITUDE/LONGITUDE, and DATAREFRESHEDON (refreshed 2026-11-20). — [layer JSON](https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCRA/MapServer/0?f=pjson)
- Auto activities (total / Active): "Consumer Goods (Auto Repair)" 862 / 77; "Motor Vehicle Dealer" 816 / 63; "Tow Truck Business" 181 / 62; "Tow Truck Storage Lot" 179 / 57. There are also Auto Wash, Auto Rental and Automobile Repossessor. — [REST queries](https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCRA/MapServer/0/query)
- Note that DC DMV's "DMV Business Information" feed was reported offline as of April 2025. — [catalog.data.gov](https://catalog.data.gov/dataset/dmv-business-information)

**Maryland**
- MDE "Maryland Vehicle Emissions Inspection Program: Certified Emissions Repair Facilities" (7gas-4kz4): 129 shops with name, phone, web, county, address and georef. Public Domain, updated quarterly, last updated 2026-11-18. This is a voluntary certification, not a full register of repair shops. — [metadata](https://opendata.maryland.gov/api/views/7gas-4kz4.json)
- MSP ASED licenses about 1,600 safety inspection stations but only offers an "Inspection Station Lookup" tool. I found no download. — [MSP](https://mdsp.maryland.gov/safety-prevention/vehicle-safety-inspections/inspection-stations-and-mechanics); [MVA](https://mva.maryland.gov/your-mva-guide/businesses/inspection-stations-mechanics)
- On opendata.maryland.gov I found only aggregate MVA sales counts, with no dealer register. — [catalog API](https://api.us.socrata.com/api/catalog/v1?domains=opendata.maryland.gov&q=vehicle%20dealer)

**Pennsylvania**
- data.pa.gov has no inspection station, dealer or repair dataset. Its "Safety & Transportation Related Locations" layer covers only DVS centers and police stations, among others. — [SODA query](https://data.pa.gov/resource/xm6j-3r29.json)
- PennDOT publishes a PDF list of Enhanced Safety Inspection stations by county (dated Dec 11 2024 per the search snippet) and a PDF of suspended stations. I found no full inspection-station download. — [enhanced stations PDF](https://docs.penndot.pa.gov/Public/DVSPubsForms/enhancedstations.pdf); [suspended stations](https://www.pa.gov/agencies/dmv/vehicle-services/inspection-and-safety-requirements/suspended-inspection-stations-inspectors)
- Dealers are licensed by the State Board of Vehicle Manufacturers, Dealers & Salespersons. Lookup is through PALS (pals.pa.gov/verify) and there is a PDF of suspended or revoked licensees. I found no bulk roster. — [DOS consumer info](https://www.dos.pa.gov/ProfessionalLicensing/BoardsCommissions/VehicleManufacturersDealersandSalespersons/Pages/Consumer-Information.aspx)

**Virginia**
- VSP says there is no online list of inspection stations. Its "Find a Safety Office" page (a UAT copy appeared in search) states this. — [VSP Find a Safety Office](https://vsp.virginia.gov/?p=3700)
- The Motor Vehicle Dealer Board has web searches for "active dealers" and "search all" (name, address, license type), but I found no CSV. — [MVDB active dealers](https://mvdb.virginia.gov/search-active-dealers/); [search all](https://mvdb.virginia.gov/search-all/)
- data.virginia.gov returned nothing for "dealer", "inspection" or "motor vehicle". — [catalog API](https://api.us.socrata.com/api/catalog/v1?domains=data.virginia.gov&q=dealer)

**Massachusetts**
- Registration of motor vehicle damage-repair (body) shops and glass shops is mandatory with the Division of Standards (new-shop application fee $450). By statute, the Division "shall annually publish a list of names and addresses of all motor vehicle repair shops ... registered". I did not find that published list online. — [M.G.L. c.100A §6](https://malegislature.gov/Laws/GeneralLaws/PartI/TitleXV/Chapter100A/Section6); [mass.gov registration](https://www.mass.gov/auto-repair-shop-license-registrations)
- Inspection stations and emissions repair shops are available only through the Massachusetts Vehicle Check locator. — [Mass Vehicle Check](https://www.mass.gov/massachusetts-vehicle-check)
- Insurer county lists (GEICO, Plymouth Rock) exist but are not government sources. — [Plymouth Rock example](https://www.plymouthrock.com/pdf/repair-shops/ma/Middlesex.pdf)

**New Hampshire**
- The DMV says there are "currently 2,400 Inspection Stations". I found no download. — [NH DMV inspection stations](https://www.dmv.nh.gov/dmv-partners/inspection-stations)
- Sources conflict on whether inspections are still required. The NH DMV page still describes required safety inspection. A Windham town page says HB 2 repealed mandatory annual safety inspections for most passenger vehicles effective Jan 31, 2026. — [NH DMV](https://dmv.nh.gov/vehicles-boats-or-titles/inspections-emissions); [Windham NH](https://windhamnh.gov/246/Vehicle-Inspections)

**Vermont**
- There are about 1,100–1,120 licensed inspection stations, and the station locator is hosted at vt-avip.com (the state's automated vehicle inspection program). I found no open dataset. — [VT DEC](https://dec.vermont.gov/air-quality/mobile-sources/vehicle-inspections); [VT DMV station registration](https://dmv.vermont.gov/commercial-services/inspection-stations/station-registration)

**Delaware**
- The "Professional and Occupational Licensing" dataset (pjnv-eaih) has 356,169 rows, is Public Domain and updates daily, but it has no auto dealer, repair or towing professions (the full profession list was checked). Delaware dealers are licensed by the DMV, which I did not find as open data. — [metadata](https://data.delaware.gov/api/views/pjnv-eaih.json)

### Inferences
- The best sources for "verified" pins are NY nhjr-rpi2, CT apne-w8c6, NJ t6tk-mr48, NYC w7w3-xahh / q5u8-89nv and the DC BBL layer. All are official, geocoded and current within the last month.
- Completeness depends on whether licensing is mandatory. NY repair shops and dealers (VTL Article 12-A / §415), CT dealers and repairers, and NJ/NY inspection stations are mandatory licenses, so these lists should be near-complete for those categories. The MD CERF list is voluntary and partial.
- Tire shops are not separately licensed in any of these states. In NY and CT they appear only if they hold a repair-shop license.
- DC's low active counts (for example, 77 active auto repair) look small for the city. The feed may cover only one licensing cycle, or DC repair shops may license under other categories. This should be checked before relying on it for completeness.
- PA, VA, MD (safety), MA, NH and VT would need scraping of official lookup tools or public-records requests. A scraped record is still "official", but it has no stable open-data terms.

### Gaps
- Rhode Island (DMV inspection stations; dealer licensing) and Maine (State Police inspection stations; Secretary of State dealer licensing): not researched beyond one combined search that returned nothing. They need a follow-up.
- I found no open data for NJ dealers or repair shops (the NJ MVC licenses dealers), for NY State towing (mostly locally licensed), or for MA/VA/PA/MD/NH/VT towing.
- PASDA's PennDOT "Facilities Locations" dataset was not checked for inspection stations. — [PASDA](https://www.pasda.psu.edu/uci/DataSummary.aspx?dataset=51)

## Q2. Update frequency, terms of use and privacy

### Takeaway
CT, MD and DE are explicitly Public Domain on their dataset metadata, and DC is CC-BY per data.gov. The NY, NYC and NJ dataset metadata state no license, so the portal-level terms apply, and I did not verify those. Owner personal names appear in NY (owner_name), DC (BUSINESSOWNER and AGENT names) and DE (individual names).

### Cited Findings
- CT apne-w8c6: Public Domain, updated weekly. — [metadata](https://data.ct.gov/api/views/apne-w8c6.json)
- MD 7gas-4kz4: Public Domain, updated quarterly. — [metadata](https://opendata.maryland.gov/api/views/7gas-4kz4.json)
- DC Basic Business Licenses: Creative Commons Attribution. — [catalog.data.gov](https://catalog.data.gov/dataset/basic-business-licenses)
- NY nhjr-rpi2: the license field is empty and attribution is "NYS DMV". Posting frequency is "Annually", but the data was refreshed 2026-11-02. — [metadata](https://data.ny.gov/api/views/nhjr-rpi2.json)
- NYC w7w3-xahh: updated weekly with no license field. q5u8-89nv: updated monthly. — [metadata](https://data.cityofnewyork.us/api/views/w7w3-xahh.json)
- NJ t6tk-mr48: posted "On-Demand/As-Needed" and the map is updated weekly, with no license field. — [metadata](https://data.nj.gov/api/views/t6tk-mr48.json)
- NY's `owner_name` contains individual names for sole proprietors (for example, the sample row "VAN BISHKOFF" for "A 1 ALL GERMAN CAR CORP"). — [SODA sample](https://data.ny.gov/resource/nhjr-rpi2.json?$limit=2)
- DC's layer includes BUSINESSOWNERFIRSTNAME/LASTNAME and AGENT name fields. — [layer JSON](https://maps2.dcgis.dc.gov/dcgis/rest/services/FEEDS/DCRA/MapServer/0?f=pjson)

### Inferences
- For a public map, drop the owner and agent personal-name fields and show only the business name, DBA and address.
- NY's lack of a status field means "verified current" should be defined as `expiration_date >= today`.

### Gaps
- I did not fetch or verify the portal-level terms for data.ny.gov, NYC Open Data or data.nj.gov, including any commercial-use restrictions. These need to be checked before commercial reuse.
- I did not review the NY Data Dictionary PDF attachment for field caveats beyond the column descriptions.
