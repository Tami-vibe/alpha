# Official open-data registers of named automotive service businesses: Western US states (CA, WA, OR, NV, AZ, UT, CO, NM, ID, MT, WY, AK, HI)

Research date: 2026-11-21. About 18 search/fetch calls, so coverage is uneven. California and Washington were checked most closely. NM, MT and WY were barely reached. Anything marked "inference" or "gap" needs checking before anyone relies on it.

## Q1: Which official registers exist, by state and category, and are they downloadable open data?

### Takeaway
Only two sources found are real, current, machine-readable registers. The first is Washington DOL's Socrata dataset (dealers, tow operators, wreckers). It was refreshed about 2026-11-20, has about 38.7k rows and uses the ODbL licence. The second is California DCA's monthly licensee files, which should include BAR-licensed auto repair dealers and smog stations but were not confirmed. Alaska (dealers, XLSX), Idaho (dealers, PDF) and Colorado (dealers, PDF) publish downloadable lists in weaker formats. Everywhere else checked offers only a web lookup, or I found nothing.

### Cited Findings

**California**
- DCA "Public Information" licensee files. Each DCA board or bureau has a folder of disclosable licensee data, and "Data is refreshed automatically at the beginning of each month." The record layout is Agency, License Type, License Number, Indiv/Org flag, Org/Last/First/Middle name, Address 1/2, City, County, State, Zip, Country, Original Issue Date, Expiration Date and License Status (Current/Delinquent/Inactive). The only agencies listed as excluded are the Athletic Commission, CSLB and BPPE. BAR is not on the excluded list — [DCA Public Information](https://www.dca.ca.gov/consumers/public_info/)
- The data is released under Civil Code §1798.61 and B&P Code §161. The page says it is not the place to file Public Records Act requests — [DCA Public Information](https://www.dca.ca.gov/consumers/public_info/)
- The DCA Data Portal has a "Licensee Lists" section, described as "comprehensive lists of professional licensees for all DCA entities in standard file format" — [DCA Open Data Portal](https://solid.dca.ca.gov/data/index.shtml)
- The DCA "All Data Sets" page lists only aggregate data for all of DCA: Annual Licensing Statistics, License Population by County and Enforcement Statistics, as CSV/XLSX/TXT on dca.box.com. It has no BAR-specific licensee dataset — [DCA All Data Sets](https://dca.ca.gov/data/all.html)
- BAR's newsletter says BAR licensing and enforcement data can be viewed, filtered and downloaded on the DCA Open Data Portal by choosing "Bureau of Automotive Repair" as the DCA Entity — [BAR newsletter, Fall 2019](https://www.bar.ca.gov/arsc/newsletters/newsletter/fall-2019/department-of-consumer-affairs-open-data-portal)
- BAR's public-records page points to search.dca.ca.gov for single-license lookups. Unposted data can be requested under the CPRA, but a request may be refused if it would require compiling, extracting or programming — [BAR Public records](https://www.bar.ca.gov/public-records)
- BAR publishes licence counts in "licensing statistics" PDFs, for example for the Oct 2025 Advisory Group — [BAR licensing statistics 202510](https://www.bar.ca.gov/pdf/bag/202510/licensing-statistics.pdf)
- The stale dataset "Approved Auto Repair Facilities" is still listed on the CA open-data portal — [lab.data.ca.gov](https://lab.data.ca.gov/dataset/approved-auto-repair-facilities). I did not open the page to confirm its last-updated date. The brief says 2019.

**Washington**
- Dataset "Department of Licensing's Business Licenses Related to the Transportation Industry", Socrata ID `ucdg-xgbj` (API `https://data.wa.gov/api/views/ucdg-xgbj`). It is a point-in-time list that excludes trucking. Its types include Motor Vehicle Dealer, Motor Vehicle Wholesaler, Registered Tow Truck Operator, Motor Vehicle Wrecker, Hulk Hauler, Salvage Processor, Scrap Metal Processor, Vehicle Transporter, and vessel, ORV, snowmobile and RV dealers. There are 26 columns: License Type/Number/Status, Expiration Date, First Issue Date, Location Name/Street/City/State/Zip, Business Name/address, Phone, and bond fields. It has no lat/long. rowsUpdatedAt is about 2026-11-20. About 38,749 rows. Licence is ODbL 1.0, attributed to "Department of Licensing" — [data.wa.gov API metadata](https://data.wa.gov/api/views/ucdg-xgbj)
- The data.gov catalog copy lists CSV, JSON and XML, with metadata last modified 2026-01-26 — [catalog-beta.data.gov](https://catalog-beta.data.gov/dataset/department-of-licensings-business-licenses-related-to-the-transportation-industry). This conflicts with the Socrata rowsUpdatedAt of Nov 2026. The data.gov date is probably harvest metadata, so treat Socrata as authoritative.
- DOL says it provides "free, unrestricted data" on business and professional licences — [WA DOL data](https://dol.wa.gov/node/3276)
- Tow truck operators must register with DOL, through DOR Business Licensing Service, and each truck needs a permit — [WA DOL RTTO](https://dol.wa.gov/professional-licenses/registered-tow-truck-operators-rtto)
- Washington's emission check program ended on 2020-01-01, so the state has no inspection-station category — [WA Ecology](https://ecology.wa.gov/air-climate/air-quality/vehicle-emissions/emissions-check-ends)

**Oregon**
- DMV's dealer list (current, cancelled, suspended, expired) is available through "DMV2U – Dealer Search", a web lookup. I found no dataset on data.oregon.gov — [ODOT DMV Title & Registration Handbook Ch. R](https://www.oregon.gov/ODOT/DMV/docs/Chapter_R.pdf); [ODOT business regulation](https://www.oregon.gov/odot/DMV/Pages/Dealers/aboutbusreg.aspx)
- DEQ runs Clean Air Stations in the Portland and Medford areas, which form a small, state-run set. I found no station download — [Oregon DEQ vehicle inspection](https://www.oregon.gov/deq/vehicle-inspection/pages/default.aspx)

**Nevada**
- The DMV licenses "vehicle dealers, garages, driving schools and nearly all vehicle-related businesses" — [NV DMV Vehicles in Business](https://dmv.nv.gov/busguide.htm)
- The site offers "DMV Business License Verification" lookups for body shops, dealers and other types, but I found no bulk download — [NV DMV sitemap](https://dmv.nv.gov/sitemap.htm); [NV DMV OBL](https://dmv.nv.gov/olbl.htm)
- Emissions stations are privately owned and decentralized, and are found through an "Online Station Search". I found no download — [NV DMV Emission Control](https://dmv.nv.gov/emission.htm)

**Arizona**
- Emissions testing is run by ADEQ, not ADOT. Stations are listed through myAZcar.com, and I found no downloadable list — [ADOT emissions](https://azdot.gov/motor-vehicles/vehicle-services/vehicle-registration/emissions); [ADEQ fleet](https://azdeq.gov/fleet)
- I found no downloadable ADOT dealer list. The only ADOT "Vendor Branch List" PDF I found covers fuel-tax vendors, not dealers — [ADOT Vendor Branch List](https://apps.azdot.gov/files/26/fuel-tax-docs/Vendor-Branch-List.pdf)

**Utah**
- Dealers are licensed and bonded by the Motor Vehicle Enforcement Division (Tax Commission). I found no public roster download — [Utah MVED dealer license](https://dmv.utah.gov/mved/license-overview/dealer-license/)
- The safety inspection requirement was removed for most vehicles from 2018-01-01 — [Utah DMV inspections](https://dmv.utah.gov/inspection)
- Emissions stations are certified by county health departments (Cache, Davis, Salt Lake, Utah, Weber), not the state. One example is a Weber-Morgan PDF station list dated 2024-06-07, which may be stale — [Weber-Morgan station list](https://site.utah.gov/webermorgan/wp-content/uploads/sites/60/2024/06/Station-List-as-of-6.7.24.pdf); [Salt Lake County](https://www.saltlakecounty.gov/health/air-quality/vehicle/)

**Colorado**
- The Auto Industry Division (Dept. of Revenue, Specialized Business Group) has an "Active License Listings" page. I could not fetch it (403) — [CO AID active license listings](https://sbg.colorado.gov/active-license-listings-auto-industry-division)
- AID posts "Dealers with Sales Teams" PDFs. The latest one found is dated 2025-07-02, about 975 pages — [AID Dealers with Sales Teams 7-2-2025](https://sbg.colorado.gov/sites/sbg/files/documents/AID_Dealers%20with%20Sales%20Teams%207-2-2025.pdf). Older versions exist from 2021, 2022 and 2024.
- The DMV posts a web-page list of Licensed Diesel Emissions Testing Stations, updated Jan 2026 — [CO DMV diesel stations](https://dmv.colorado.gov/licensed-diesel-emissions-testing-stations)
- I found no auto dataset on data.colorado.gov. The only data.gov "DMV Vehicle Inspections" datasets I found are for Washington DC, not Colorado — [data.gov](https://catalog.data.gov/dataset/dmv-vehicle-inspections)

**Idaho**
- ITD hosts the PDF "ActiveIdahoDealers", uploaded in Jan 2026 according to the URL path — [ITD ActiveIdahoDealers.pdf](https://itd.idaho.gov/wp-content/uploads/2026/01/ActiveIdahoDealers.pdf). I did not open it to check fields or count.

**Alaska**
- DMV publishes a "Current Dealer List" as PDF and XLSX. A dealer licence is required to sell 5 or more vehicles a year. The page gives no fields or update date — [AK DMV Dealer Information](https://dmv.alaska.gov/dealer-information/); [dealerlist.pdf](https://dmv.alaska.gov/media/2leknfbo/dealerlist.pdf)

**Hawaii**
- DCCA's Professional and Vocational Licensing (PVL) Division sells customised licensee lists through "List Builder" (pvl.ehawaii.gov/pvllistbuilder). The public search at mypvl.dcca.hawaii.gov has no export — [PVL List Builder](https://cca.hawaii.gov/pvl/?p=35); [PVL](https://cca.hawaii.gov/pvl)
- Motor Vehicle Industry Licensing Board contact for dealers: mvi@dcca.hawaii.gov — [AUTO DEALER Licensure Contacts by State (community college PDF, secondary)](https://mitchellcc.edu/wp-content/uploads/2024/07/AUTO-DEALER-Licensure-Contacts-by-State.pdf)

**New Mexico, Montana, Wyoming**
- Searches turned up only general DMV/MVD contacts and no dealer, repair, towing or inspection lists — [NHTSA state DMV list](https://www.nhtsa.gov/sites/nhtsa.dot.gov/files/statedmv.pdf)

### Inferences
- In California, auto repair dealers and smog check stations must hold a BAR registration or licence. If BAR is in the DCA monthly files, those files would be a near-complete register of CA repair, body and smog shops, with addresses but no lat/long. This would replace the stale 2019 "Approved Auto Repair Facilities" dataset. This is unconfirmed: I could not open the agency folder (bot-blocked) and did not cite the statute.
- Washington licenses dealers and tow operators but not general repair shops, so the WA dataset covers only dealers, towing and wreckers.
- Hawaii licenses motor vehicle repair dealers (Motor Vehicle Repair Industry Board under PVL), so PVL List Builder could give a near-complete repair-shop list. It is a paid list, not open data. This is from memory and not sourced here, so it must be verified.
- In most states, tire shops and body shops are not separately licensed. The exception is Nevada, where body shops and garages are DMV-licensed. So official tire-shop registers probably don't exist in this region.

### Gaps
- California: the exact BAR folder URL, its file format, and record counts by licence type (ARD, smog station). The DCA licensee pages returned "request rejected".
- CA lab.data.ca.gov "Approved Auto Repair Facilities": not opened to confirm the last-updated date.
- Colorado: the contents of the AID active-listings page (403). Colorado's light-duty emissions stations are contractor-run (Air Care Colorado), and I found no list.
- Oregon, Nevada and Arizona: whether bulk dealer, garage or station files are available on request.
- NM, MT, WY: not researched in any depth, so there are no findings.
- Repair shops, body shops, tire shops and towing in every state except WA (towing), NV (garages and body shops, lookup only) and CA (repair, presumed) remain unresearched.

## Q2: Fields, update frequency, record counts

### Takeaway
Only WA and CA give documented field lists and refresh cycles: WA has about 38.7k rows refreshed about Nov 2026, and CA's DCA files refresh monthly. Neither includes lat/long, so addresses must be geocoded.

### Cited Findings
- WA: 26 fields including Location vs Business address, status, expiry and bond. No coordinates. 38,749 rows. Updated about 2026-11-20 — [data.wa.gov](https://data.wa.gov/api/views/ucdg-xgbj)
- CA DCA: name (org or person), address, county, licence number/type/status, issue and expiry dates. Refreshed monthly. No coordinates — [DCA Public Information](https://www.dca.ca.gov/consumers/public_info/)
- CO AID dealer PDF: about 975 pages, dated 2025-07-02 — [AID PDF](https://sbg.colorado.gov/sites/sbg/files/documents/AID_Dealers%20with%20Sales%20Teams%207-2-2025.pdf)

### Inferences
- PDFs (CO, ID, AK-pdf) need parsing. The AK XLSX is usable as-is.

### Gaps
- Record counts for CA BAR, AK, ID and CO lists. Field lists for AK, ID and CO.

## Q3: Licence / terms of use and privacy

### Takeaway
WA uses ODbL 1.0, which allows commercial use with attribution and share-alike for the database. CA releases data under the Information Practices Act and B&P §161, but I did not read its explicit reuse terms. Every other source has no stated open licence.

### Cited Findings
- WA dataset licence: ODbL 1.0, attribution "Department of Licensing" — [data.wa.gov](https://data.wa.gov/api/views/ucdg-xgbj)
- CA: released under Civil Code §1798.61 and B&P §161, with "Conditions of use" linked but not read — [DCA Public Information](https://www.dca.ca.gov/consumers/public_info/)
- HI PVL lists are purchased, not free — [PVL List Builder](https://cca.hawaii.gov/pvl/?p=35)

### Inferences
- Privacy: the CA layout has an Indiv/Org flag and first, middle and last name fields, so sole-proprietor shops will appear under a person's name with the address of record. That address may be a home address. Filter to Org records, or use the business address, before publishing. WA has separate "Location" and "Business" address fields, and the Location address is the one to map.
- ODbL share-alike may affect a derived map database that mixes WA data with other sources. A legal review is advised.

### Gaps
- Explicit reuse or commercial-use terms for CA DCA, AK, ID and CO. Whether CA B&P §161 limits marketing use.
