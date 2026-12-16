# Official registers of named automotive service businesses: Midwest (IL, MI, OH, IN, WI, MN, IA, MO, KS, NE, SD, ND)

Research date: 2026-11-21. Method: web search, direct fetches of agency pages, Socrata catalog API queries, and downloads and parses of the official PDFs (WI, IA). I made about 16 tool calls, so coverage is broad but shallow in places. The Gaps sections say where something was not verified.

## Q1. Which official registers exist, by state and category, and which agency runs each?

### Takeaway
New and used car dealer licensing is the only category that has a statewide official register in every state checked. Across the 12 states I found only one statewide register of repair shops: Michigan Secretary of State's Motor Vehicle Repair Facility registration. The City of Chicago licenses repair, body, tire and towing businesses through its business license system. Emissions-station lists exist only where an inspection and maintenance (I/M) program runs: Chicago metro and Metro-East IL, Lake and Porter counties IN, northeast OH E-Check, St. Louis-area MO, and Milwaukee-area WI (WI not verified). Missouri is the only state here with a statewide safety-inspection station register.

### Cited Findings
**Illinois**
- City of Chicago, Dept. of Business Affairs & Consumer Protection (BACP): a Motor Vehicle Repair license is required for any location that repairs vehicles, does auto-body work, replaces parts or diagnoses malfunctions, and this includes tire work. Sub-classes include Class 1 "Specialty" (glass, upholstery, alarms, stereos, tires). Sources: [Chicago BACP Vehicle Repair](https://www.chicago.gov/city/en/sites/chicago-business-licensing/home/vehiclerepair.html) and the [Motor Vehicle Repair License Fact Sheet](https://www.chicago.gov/dam/city/depts/bacp/general/Motor%20Vehicle%20Repair%20License%20Fact%20Sheet.pdf).
- Chicago also licenses tow trucks and tow storage lots ([BACP Tow Truck and Tow Storage Lot License](https://www.chicago.gov/city/en/sites/chicago-business-licensing/home/towtruckandtowstoragelotlicense.html)) and vehicle rental or sales ([BACP Vehicle Rental or Sales](https://www.chicago.gov/city/en/sites/chicago-business-licensing/home/vehiclerentalorsales.html)).
- Illinois EPA runs emissions testing through Illinois Air Team. A March 2025 state announcement describes 11 Air Team stations in the Chicago area, plus 2 stations and 3 inspection-and-repair (I&R) facilities in Metro-East St. Louis, along with mobile units and kiosks. Sources: [Illinois press release 31043](https://illinois.gov/news/press-release.31043.html) and the [Illinois Air Team station locator](https://illinoisairteam.net/testing-station-locator).
- Cook County Dept. of Revenue publishes a "Registered Businesses" dataset (Socrata ID rfq6-w7ja, updated 2026-10-19). It is a tax registry, not an auto-specific license, and I did not inspect it. Sources: [Cook County data catalog](https://datacatalog.cookcountyil.gov/) and [Socrata catalog API result](https://api.us.socrata.com/api/catalog/v1?q=dealer).

**Michigan**
- The Secretary of State registers motor vehicle repair facilities and licenses dealers. The repair-facilities page links to an online "Vehicle Dealer and Repair Facility Listing" at https://dsvsesvc.sos.state.mi.us/TAP/_/ (link found in the page HTML). Sources: [MI SOS Repair Facilities](https://www.michigan.gov/sos/industry-services/repair-facilities) and the [MI SOS repair-facility FAQ](https://www.michigan.gov/sos/faqs/industry-services/repair-facilities).
- Registration is mandatory by statute. The Michigan Vehicle Code (Act 300 of 1974, the Motor Vehicle Service and Repair Act section) requires the department to keep a complete register of repair facilities and make it available for public inspection at the SOS office ([MCL 257.1314](https://www.legislature.mi.gov/documents/mcl/pdf/mcl-257-1314-amended.pdf)).
- Axios Detroit describes the state's "searchable database" of repair shops and notes that bulk complaint records came through FOIA ([Axios, Jan 2024](https://www.axios.com/local/detroit/2024/01/05/foia-friday-auto-repair-shop-complaints)).

**Ohio**
- Dealers are licensed through BMV Dealer Licensing and the Motor Vehicle Dealers Board. A Legislative Service Commission (LSC) document cites 10,537 licensed locations (dealers, salvage and others). That document is undated budget material, so the count may be stale ([Ohio LSC BMV analysis](https://lsc.ohio.gov/assets/organizations/legislative-service-commission/files/ga-134-bmv-ohio-bureau-of-motor-vehicles.pdf)).
- Ohio EPA's E-Check program covers northeast Ohio with stations and self-service kiosks ([Ohio EPA E-Check 2023 Annual Report](https://dam.assets.ohio.gov/image/upload/epa.ohio.gov/Portals/27/echeck/docs/2023-Annual-Report.pdf)). Station locations are published on ohioecheck.org, which is contractor-run ([LSC E-Check doc](https://www.lsc.ohio.gov/assets/organizations/legislative-service-commission/files/e-check-10019324.pdf)).
- The City of Cincinnati publishes a "Business Licenses" Socrata dataset (ID 7dk3-gngs, updated 2026-11-21). I did not check whether it contains auto license types ([Socrata catalog API](https://api.us.socrata.com/api/catalog/v1?q=dealer)).

**Indiana**
- The Secretary of State's Auto Dealer Services Division licenses dealers and offers a "search the list of valid dealers" tool ([IN SOS dealer FAQ](https://faqs.in.gov/hc/en-us/articles/115005045887-How-do-I-become-an-auto-dealer) and the [IN SOS dealer portal](https://dealers.sos.in.gov/Home/ContactUs)).
- Clean Air Car Check emissions stations operate only in Lake and Porter counties. The BMV lists 7 stations by name and address: Crown Point, Gary, Griffith, Hammond, Hobart, Portage and Valparaiso ([IN BMV Clean Air Car Check stations](https://www.in.gov/bmv/branch-locations-and-hours/bmv-branch-map/clean-air-car-check-stations/)).

**Wisconsin**
- WisDOT DMV publishes PDF lists of currently licensed businesses: Motor Vehicle Dealers, Wholesale Dealers, Buyers, Dealership Owners, BID Card, Salvage Dealers, Auction Dealers, Motorcycle Dealers, RV Dealers and Salespersons ([WisDOT "Dealer and buyer licenses issued"](https://wisconsindot.gov/Pages/dmv/dlr-agents/tips-tls-dlr/buyerslicissued.aspx), also reachable from wisconsindmv.gov/dealerlist).
- Motor Vehicle Dealers PDF: https://www.wisconsindot.gov/generalupload/web-report-dlrs-bus-mv.pdf ([source](https://www.wisconsindot.gov/generalupload/web-report-dlrs-bus-mv.pdf)).

**Minnesota**
- DPS Driver & Vehicle Services (DVS) Dealer Unit licenses dealers. I found no public dealer list or download, and the contact is DVS.Dealerquestion@state.mn.us ([MN DVS Dealers](https://dps.mn.gov/divisions/dvs/business/dealers)).

**Iowa**
- Iowa DOT Motor Vehicle Division publishes a statewide dealer roster PDF, "Iowa DOT - Motor Vehicle Dealers, Effective November 2, 2026" ([Iowa DOT dealers.pdf](https://iowadot.gov/mvd/buyingselling/dealers.pdf); landing page [Iowa DOT dealer](https://iowadot.gov/mvd/buyingselling/buyingselling/dealer)).
- data.iowa.gov has a "Motor Vehicle Service Contract Companies Licensed in Iowa" dataset (Insurance Division). It covers warranty companies, not shops ([data.gov listing](https://catalog.data.gov/dataset/motor-vehicle-service-contract-companies-licensed-in-iowa)).

**Missouri**
- Missouri State Highway Patrol (MSHP) Motor Vehicle Inspection Division licenses official safety inspection stations statewide. Its locator searches by city, ZIP code and vehicle type, and the page notes "the list changes frequently due to stations becoming inactive or not having an inspector". Sources: [MSHP station locator](https://apps.mshp.dps.mo.gov/HP81Web/stationLocations.jsp) and [MSHP MVI FAQ](https://www.mshp.dps.mo.gov/MSHPWeb/PatrolDivisions/MVI/FAQs/faqs.html).
- The Gateway Vehicle Inspection Program (GVIP, St. Louis-area emissions) has its own station map and a list of repair stations ([gatewayvip.mo.gov](https://gatewayvip.mo.gov/?p=612)).

**Kansas**
- KDOR Division of Vehicles Dealer Licensing licenses dealers ([KDOR Dealer Licensing](https://www.ksrevenue.gov/dovdealer.html)). KDOR publishes a public "Dealer Title Service Agent List" with filters for status, name, DBA, address, city and county. That list covers title service agents and may not include all dealers ([KDOR Dealer Title Service List](https://www.kdor.ks.gov/Apps/MotorVehicles/MotorVehicle/Dealer_Title_Service_Lst)).
- Copies of dealer licensing records can be requested on Form D-64 at $0.25 per page plus $25 per hour of search time ([KDOR D-64](https://www.ksrevenue.gov/pdf/d64.pdf)).

**Nebraska**
- The Motor Vehicle Industry Licensing Board (MVILB) publishes an "Active Dealer List" PDF (current edition dated November 9, 2026), a separate WS (wholesale) list, and monthly supplements for January to August 2026 covering new licensees and changes ([MVILB Active Dealers](https://mvilb.nebraska.gov/active-dealers); PDF path /sites/default/files/pdf_links/November%209%202026%20Active%20Dealer%20List.pdf, found in the page HTML).

**South Dakota**
- The Department of Revenue Motor Vehicle Division publishes a "South Dakota Active Dealer List", described as updated daily, with dealer name, dealer number, physical and mailing address, phone and license type ([SD DOR Active Dealer List](https://dor.sd.gov/businesses/motor-vehicle/dealer-vehicle-licenses/south-dakota-active-dealer-list)).

**North Dakota**
- NDDOT runs an "Online Dealer Search" by dealer number, type or city. If you leave all fields blank it returns all dealers, and it is "viewed and PRINTED ONLINE ONLY" ([NDDOT Online Dealer Search](https://apps.nd.gov/dot/mv/mvrenewal/dealerSearch.htm)).

### Inferences
- The search turned up no statewide repair-shop, body-shop, tire-shop or towing licensing in IL (outside Chicago), OH, IN, WI, MN, IA, MO, KS, NE, SD or ND. Absence of evidence is not proof, though. A verified map of repair shops in this region would rely on Michigan (statewide) and Chicago (city).
- Dealer registers are mandatory licensing regimes, so they should be near-complete for licensed dealers. They also include wholesalers, used-parts dealers and dealers with no retail lot, so they need filtering.
- Missouri's safety-inspection stations are mostly working repair shops and service stations. That makes MSHP's register a useful proxy for verified repair shops statewide.

### Gaps
- Michigan: I could not confirm whether the TAP listing (dsvsesvc.sos.state.mi.us/TAP) offers a CSV or Excel export. WebFetch returned HTTP 403 on michigan.gov and I did not open the TAP app. The register is public by statute, so a FOIA request is the fallback.
- Illinois SOS dealer list: the ilsos.gov dealer page returned nothing parseable, so I found no statewide IL dealer list.
- Ohio: I found no BMV or MVDB downloadable dealer list or lookup URL. I did not verify the URL of the ohioecheck.org station list.
- Minnesota, Kansas and Indiana: I found no bulk dealer download, only lookup tools or records requests.
- Wisconsin emissions stations (Milwaukee area): not researched.
- Towing: I found no statewide tow-operator registers. Some states regulate towing through PUC or police rotation lists, which I did not check.

## Q2. What is downloadable as open data, and which datasets have exact URLs?

### Takeaway
Chicago is the only true machine-readable source with an API and coordinates. Wisconsin, Iowa and Nebraska publish downloadable, current statewide dealer PDFs that can be parsed. South Dakota publishes a daily list in an unconfirmed format. Michigan, Missouri, North Dakota and Indiana offer only web lookups. The Socrata catalog shows no state-level auto-business datasets on any state portal in the region.

### Cited Findings
- **Chicago "Business Licenses"**: https://data.cityofchicago.org/resource/r5kz-chrr.json, about 1,212,500 rows including historical records. **"Business Licenses - Current Active"**: https://data.cityofchicago.org/resource/uupf-x98q.json. Both have SODA API plus CSV export ([Chicago data portal API r5kz-chrr metadata](https://data.cityofchicago.org/api/views/r5kz-chrr.json)).
- Auto license types among current active licenses, from my SODA query on 2026-11-21 ([uupf-x98q](https://data.cityofchicago.org/resource/uupf-x98q.json)):
  - "Motor Vehicle Services License" (license code 8340): 1,531 records.
  - "Towing - Tow Truck": 103 records.
  - "Towing - Storage Lot": 27 records.
  - The `business_activity` field separates "Motor Vehicle Repair - Engine and Body Work", "Motor Vehicle Repair - Engine and Transmission Work", "Motor Vehicle Repair - No Engine Work/No Body Work", "Installation/Repair/Changing of Tires", "Engine and Body Work w/ Spray Booth", "Window Tinting, Body Work, Painting", and "Sales / Rental / Lease of Motorized Vehicles".
  - The activity field is pipe-delimited and often lists several activities, so filter with LIKE.
- Wisconsin Motor Vehicle Dealers PDF ([web-report-dlrs-bus-mv.pdf](https://www.wisconsindot.gov/generalupload/web-report-dlrs-bus-mv.pdf)): 121 pages, "Last Refreshed on: 11/20/26", generated by Cadenza Server. My parse found about 6,589 numbered rows.
- Iowa dealer roster PDF ([dealers.pdf](https://iowadot.gov/mvd/buyingselling/dealers.pdf)): 100 pages, exported from Excel on 2026-11-03, effective November 2, 2026. My parse found 3,113 dealer rows: 2,103 Active, 1,078 Revoked and 1 Suspended. The file mixes active and revoked dealers, so filter on status.
- Nebraska Active Dealer List PDF, dated November 9, 2026, plus monthly supplements ([MVILB](https://mvilb.nebraska.gov/active-dealers)).
- South Dakota active dealer list page ([SD DOR](https://dor.sd.gov/businesses/motor-vehicle/dealer-vehicle-licenses/south-dakota-active-dealer-list)). My scripted fetch found no PDF, XLS or CSV link, so the format is unconfirmed.
- Missouri: the MSHP locator is built on ArcGIS (its page script references https://gis.mshp.dps.mo.gov) and includes a commented-out "exportAll" to Excel. I found no public ArcGIS REST endpoint ([MSHP locator](https://apps.mshp.dps.mo.gov/HP81Web/stationLocations.jsp)).
- North Dakota: view or print online only ([NDDOT](https://apps.nd.gov/dot/mv/mvrenewal/dealerSearch.htm)).
- Socrata catalog searches for "dealer", "auto repair", "towing", "emissions", "inspection station" and "motor vehicle" returned no state-level auto business license datasets on data.michigan.gov, data.iowa.gov or other Midwest state portals. Hits were limited to Chicago (towed vehicles, crashes), Cook County, Cincinnati and KCMO ([Socrata Discovery API](https://api.us.socrata.com/api/catalog/v1?q=auto%20repair)).

### Inferences
- The WI, IA and NE PDFs are tabular with fixed columns, so `pdftotext -layout` plus column slicing works. Records wrap onto two lines when the name or DBA is long (seen in WI), so the parser has to handle continuation lines.
- In Missouri, the station data behind the ArcGIS map may be retrievable by inspecting the map's network calls. That is unverified, and a Sunshine Law request is the clean route.

### Gaps
- I did not check the Socrata portals of Detroit, Minneapolis, Milwaukee, Columbus, Cleveland, Kansas City or St. Louis for city auto-repair licenses.
- I did not check ArcGIS Hub portals for state open data (for example gis-michigan, Ohio, Minnesota Geospatial Commons).

## Q3. What fields does each source include (name, DBA, address, license number, status, expiry, lat/long)?

### Takeaway
Chicago has the full field set including lat/long. The state dealer PDFs have name and address but no coordinates, so a map needs geocoding.

### Cited Findings
- Chicago fields ([r5kz-chrr metadata](https://data.cityofchicago.org/api/views/r5kz-chrr.json)):
  - Identity: legal_name, doing_business_as_name, license_id, license_number, license_code, license_description, business_activity_id, business_activity.
  - Address and area: address, city, state, zip_code, ward, precinct, community_area, neighborhood.
  - Dates: application_type, application_created_date, payment_date, license_start_date, expiration_date, date_issued, license_status_change_date.
  - Status and location: license_status, latitude, longitude, location.
- Chicago coordinates: 1,530 of 1,531 active Motor Vehicle Services License records have a latitude ([SODA query on uupf-x98q](https://data.cityofchicago.org/resource/uupf-x98q.json)).
- Wisconsin fields: dealer plate number, name, DBA name, address, city, ZIP, county, state, license expiration date ([WI PDF](https://www.wisconsindot.gov/generalupload/web-report-dlrs-bus-mv.pdf)).
- Iowa fields: name, license number (D####), county, address, status (Active or Revoked) ([IA PDF](https://iowadot.gov/mvd/buyingselling/dealers.pdf)).
- South Dakota fields: dealer name, dealer number, physical and mailing address, phone, dealership license type ([SD DOR](https://dor.sd.gov/businesses/motor-vehicle/dealer-vehicle-licenses/south-dakota-active-dealer-list)).
- Nebraska: license numbers use prefixes such as DL (dealer), TR (trailer) and MF ([MVILB lists](https://mvilb.nebraska.gov/active-dealers)). I did not inspect the other fields.

### Gaps
- I did not inspect the fields of the Nebraska or South Dakota files, or the Michigan, Missouri, North Dakota or Indiana lookup outputs.

## Q4. How often is each source updated, and when was it last updated?

### Takeaway
All the downloadable sources are current as of November 2026. Chicago, Wisconsin and South Dakota appear to refresh daily, Iowa monthly, and Nebraska monthly with supplements.

### Cited Findings
- Chicago: rowsUpdatedAt = 2026-11-21 10:56 UTC for both datasets ([metadata](https://data.cityofchicago.org/api/views/uupf-x98q.json)). The dataset is described as updated daily ([data.gov Business Licenses](https://catalog.data.gov/dataset/business-licenses)).
- Wisconsin: refreshed 11/20/26 ([WI PDF](https://www.wisconsindot.gov/generalupload/web-report-dlrs-bus-mv.pdf)). An earlier search snippet showed 8/15/25, which suggests regular regeneration.
- Iowa: effective November 2, 2026, created 2026-11-03. The September 1, 2026 edition that appeared earlier in search suggests roughly monthly updates ([IA PDF](https://iowadot.gov/mvd/buyingselling/dealers.pdf)).
- Nebraska: list dated November 9, 2026, with monthly supplements ([MVILB](https://mvilb.nebraska.gov/active-dealers)).
- South Dakota: described as updated daily ([SD DOR](https://dor.sd.gov/businesses/motor-vehicle/dealer-vehicle-licenses/south-dakota-active-dealer-list)).
- Missouri: changes frequently ([MSHP](https://apps.mshp.dps.mo.gov/HP81Web/stationLocations.jsp)).

### Gaps
- Update cadence for Michigan TAP, Indiana and North Dakota is unknown, though they are presumably live systems.

## Q5. Approximately how many records does each source hold?

### Cited Findings
- Chicago active licenses: 1,531 motor vehicle services, 103 tow trucks, 27 tow storage lots ([SODA](https://data.cityofchicago.org/resource/uupf-x98q.json)).
- Wisconsin: about 6,589 motor vehicle dealers ([WI PDF](https://www.wisconsindot.gov/generalupload/web-report-dlrs-bus-mv.pdf)).
- Iowa: 3,113 rows, of which 2,103 are active ([IA PDF](https://iowadot.gov/mvd/buyingselling/dealers.pdf)).
- Ohio: 10,537 licensed locations, from an undated LSC document ([LSC](https://lsc.ohio.gov/assets/organizations/legislative-service-commission/files/ga-134-bmv-ohio-bureau-of-motor-vehicles.pdf)).
- Illinois Air Team: 11 Chicago-area stations, plus 2 stations and 3 I&R facilities in Metro-East ([IL press release](https://illinois.gov/news/press-release.31043.html)).
- Indiana Clean Air Car Check: 7 stations ([IN BMV](https://www.in.gov/bmv/branch-locations-and-hours/bmv-branch-map/clean-air-car-check-stations/)).

### Gaps
- No counts found for Michigan repair facilities or dealers, Missouri inspection stations, or the NE, SD, ND, KS, MN, IN and IL dealer registers.

## Q6. What reuse licence or terms of use apply?

### Takeaway
Only Chicago states explicit terms, which are the portal's Terms of Use. The state dealer PDFs carry no licence statement. They are public records, but no open licence is granted.

### Cited Findings
- Chicago datasets: license field "See Terms of Use", attribution "City of Chicago" ([metadata](https://data.cityofchicago.org/api/views/r5kz-chrr.json)).
- Michigan: the repair register is public by statute ([MCL 257.1314](https://www.legislature.mi.gov/documents/mcl/pdf/mcl-257-1314-amended.pdf)).
- Kansas: records are available for a fee via Form D-64 ([KDOR D-64](https://www.ksrevenue.gov/pdf/d64.pdf)).

### Inferences
- State-government works are generally not covered by federal public-domain rules. Absent stated terms, reuse of the WI, IA, NE and SD lists rests on public-records status. A business map republishing names and addresses is low-risk, but this is not legal advice.

### Gaps
- I did not retrieve the text of the Chicago Terms of Use or any state portal terms.

## Q7. Are there privacy concerns?

### Cited Findings
- Wisconsin also publishes "Dealership Owners - Individuals" and "Salesperson License" reports, which name individuals ([WisDOT](https://wisconsindot.gov/Pages/dmv/dlr-agents/tips-tls-dlr/buyerslicissued.aspx)).
- Chicago licence records include sole proprietors, whose legal_name may be a person's name ([Chicago fields](https://data.cityofchicago.org/api/views/r5kz-chrr.json)).
- Minnesota DVS vehicle-record data requires a records access agreement. This applies to vehicle records, not dealer lists ([MN DVS Dealers](https://dps.mn.gov/divisions/dvs/business/dealers)).

### Inferences
- Use only the business-location lists, not the owner or salesperson reports. Display the DBA name in preference to legal_name. Some Iowa addresses may be home-based dealers.

### Gaps
- I found no explicit privacy statements on the dealer lists.
