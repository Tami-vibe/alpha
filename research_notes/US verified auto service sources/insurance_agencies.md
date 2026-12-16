# Official sources for licensed insurance AGENCIES (business-entity producers) in the USA — reuse terms

Research date: 2026-11-21. Scope: government or regulator-run sources only. Third-party scrapers (Apify and similar) came up in searches. They are not official and are listed only as a warning.

## 1. NIPR / NAIC State Based Systems (SBS) / Producer Database (PDB): is any data public and free in bulk?

### Takeaway
No. The national PDB is not open data. Access is restricted under the FCRA to subscribers with a "permissible purpose", and it is sold as per-report or subscription products. Individuals can get one free copy of their own report for personal, non-commercial use only. There is no free bulk national file of agencies. Some states route paid "licensee list" purchases through the NAIC SBS portal. That is a state-by-state product, not national open data.

### Cited Findings
- NIPR's PDB report download page says individual requesters must agree the report is "for personal and non-commercial use only". Individuals get one free copy every 12 months. Business entities "are not subject to the FCRA and therefore are not entitled to a free report every 12 months". Authorized representatives of business entities can download a report by paying the fee. — [NIPR: Download a PDB Report](https://nipr.com/node/1852)
- "The information contained in the PDB is subject to the Fair Credit Reporting Act (FCRA). Only entities with a 'permissible purpose' will be allowed to access this information." — [NIPR: Verify existing licenses](https://nipr.com/licensing/verify-existing-licenses) (quoted in search summary; I did not fetch the page)
- NIPR sells "Producer Reports" giving "instant access to up-to-date licensing, appointment, and regulatory data for insurance producers nationwide" through subscriber services. The products page does not state any free bulk tier. — [NIPR Products & Services](https://nipr.com/products-and-services)
- NIPR keeps a list of authorized resellers, which points to licensed commercial redistribution rather than open data. — [NIPR Resellers](https://nipr.com/node/15)
- A free public NPN lookup exists. It works one record at a time. — [NIPR NPN lookup](https://nipr.com/find-a-national-producer-number-npn-)
- Arizona DIFI tells users to go to the NAIC State Based Systems website to search for licensees or to "purchase a list of licensees". Delaware also offers "Request and download a list of licensees" through SBS online services. — [AZ DIFI License Search](https://difi.az.gov/license-search); [Delaware DOI](https://insurance.delaware.gov/services/allservicesbusiness/renewlicense) (search summaries)
- About 36 or more states use NAIC SBS for licensing. Maine and Mississippi were announced in 2026. — [NAIC newsroom](https://content.naic.org/article/maine-and-mississippi-license-state-based-systems); [NAIC: South Dakota 36th](https://content.naic.org/article/south-dakota-becomes-36th-naic-member-implement-state-based-systems)

### Inferences
- NIPR/PDB should not be used as a source for a published map. The FCRA permissible-purpose gating and the subscriber terms make it unsuitable for republishing.
- In SBS states (likely including CO, MI, GA, NC and others, but not verified state by state), the realistic route is the state's paid licensee-list report through SBS. Each state's own terms apply.

### Gaps
- I did not find the full text of NIPR's general Terms of Use or the subscriber agreement, so I could not quote the exact redistribution or resale clauses.
- I could not fetch the SBS "purchase licensee list" report page, or its fees and fields, for each SBS state.

## 2. State-by-state: downloadable licensee lists that include business entities

### Takeaway
Only **Texas** publishes a free, machine-readable open-data file of licensed agencies (data.texas.gov). It has city, state and ZIP but **no street address**. CA, PA and OH offer paid or generated lists that include agencies, with mailing addresses. FL has an official download tool that is limited to appointment-based queries. WA restricts lists by statute. I found no official bulk agency file for NY (data.ny.gov), IL, GA, NC, CO or MI.

### Cited Findings

**Texas TDI — best open source (verified via the Socrata API on 2026-11-21)**
- Dataset: "Insurance agencies and businesses approved to manage insurance-related products", ID `3yqc-fcdt`. URL: https://data.texas.gov/d/3yqc-fcdt. API: `https://data.texas.gov/resource/3yqc-fcdt.json`. Formats: CSV/JSON via Socrata. "This data set includes a row for each license held by an agency or business. An agency or business with more than one license will be listed in multiple rows." — [data.texas.gov](https://data.texas.gov/d/3yqc-fcdt); [catalog.data.gov entry](https://catalog.data.gov/dataset/insurance-agencies-and-businesses-approved-to-manage-insurance-related-products)
- Fields: `npn`, `agency_license_number`, `org_name`, `agency_type`, `license_type`, `qualification`, `license_issue_date`, `expiration_date`, `city`, `state`, `pstl_cd`, `county` (county applies to title agencies). **No street address, phone or email.** — [data.texas.gov API metadata](https://data.texas.gov/api/views/3yqc-fcdt.json)
- Record count on 2026-11-21: 57,509 rows and 49,696 distinct agency license numbers. Rows were updated 2026-11-21 (the dataset looks like it refreshes daily). Out-of-state (non-resident) agencies are included, for example a NY-based agency. — [data.texas.gov API](https://data.texas.gov/resource/3yqc-fcdt.json)
- The metadata has no explicit license field (`license: null`). The publisher is Texas Department of Insurance. — [API metadata](https://data.texas.gov/api/views/3yqc-fcdt.json)
- A separate TDI dataset covers individuals ("Insurance agents, adjusters, and people…", `kxv3-diwf`). Do NOT use it, because it holds individuals' personal data. — [catalog.data.gov](https://catalog.data.gov/dataset/insurance-agents-adjusters-and-people-approved-to-manage-insurance-related-products-or-cla)
- Related TDI datasets cover agency appointments with insurers and agent–agency–insurer relationships. — [catalog.data.gov](https://catalog.data.gov/dataset/business-relationships-between-agents-agencies-adjusters-and-insurance-companies)
- TDI links to a per-record "Detailed reports" tool. — https://appscenter.tdi.texas.gov/reports/p/sirconReport (link taken from the dataset description)

**California CDI — paid lists**
- Legal basis: Ins. Code §1751.6 ("the Commissioner may prepare a list of all currently licensed producers"). The Producer Licensing Bureau sells lists of agents, **agencies** and insurers. Available lists include "Property and Casualty Broker-Agents, and Personal Lines Broker-Agents". — [CDI Mailing Lists](https://insurance.ca.gov/0200-industry/0130-mailing-lists)
- Format: ASCII flat text file, zipped, sent by email. Price: $75 minimum up to more than $4,000, depending on the number of records. Company appointment list: $363 per NAIC number. CDI withholds "phone numbers, social security numbers, residence addresses" and personal-use emails. Producer emails on file ARE included. No use or resale restriction is stated on the FAQ page. — [CDI Mailing List FAQs](https://www.insurance.ca.gov/0200-industry/0130-mailing-lists/faqs.cfm)
- Order by form and check, or contact listings@insurance.ca.gov or (916) 492-3063. — [CDI Mailing Lists](https://insurance.ca.gov/0200-industry/0130-mailing-lists)
- Free lookup, one record at a time: [CDI Find an Agent or Broker](https://interactive.web.insurance.ca.gov/apex_extprd/f?p=119)

**Pennsylvania PID — paid list, $350**
- The list covers currently licensed "individuals and firms (agencies)", resident and non-resident, across producer, limited lines, surplus lines, public adjuster, motor vehicle physical damage appraiser and other license types. Fields: name, license number, NPN, license type, **lines of authority**, issue date, expiration date and **mailing address**. No phone or email. Format: raw data, too large for Excel. Fee: $350, non-refundable. Request by emailing RA-INSPECTIALTYMAIL@PA.GOV. The certification covers only accuracy and the public nature of the data. **The form has no use restriction.** — [PA Licensee List Request Form (PDF)](https://www.pa.gov/content/dam/copapwp-pagov/en/insurance/documents/licensing/producer-agent/licensee-listing-request-form.pdf)

**Ohio ODI — online list generator**
- The Agent/Agency Mailing Lists report generator has these filters: **Business Entity** or Individual; Resident or Non-Resident; license type (Major Lines, Limited Lines, Surplus Lines, etc.); line of authority (including **Casualty, Personal Property**, Auto Rental, etc.); appointing company; issue-date range. The page does not state format, fee, fields or use terms. — [ODI Mailing Lists](https://gateway.insurance.ohio.gov/UI/ODI.Agent.Public.UI/MailingList.mvc)

**Florida DFS — official download, appointment-based**
- The Licensee Appointment Download "will produce licensees' official business address records on file with the Department". Results include county code, name, business address, **month of birth**, appointment expiration date and original issue date. Files "may be downloaded as formatted files for use in mailings, databases, etc." You must enter an appointing entity (insurer) number or name. The DFS disclaimer says the data is "not guaranteed to be accurate or timely". **The page has no redistribution clause.** — [FL DFS Licensee Appointment Download](https://www.myfloridacfo.com/DATA/PNSLicenseSearch/appointment.htm)
- The FL licensee search FAQ describes the data as near-real-time, with more than 1 million records. — [FL DFS FAQ](https://www.myfloridacfo.com/apppages/agents/licenseesearch/faqs.html) (search summary)
- An unofficial Apify page claims a non-redistribution clause and a restriction under Fla. Stat. 626.9541(1)(c). I could not find this on the official page. **Unverified. Do not rely on it.** — [Apify (not official)](https://apify.com/stackrelay/florida-dfs-insurance-license/examples/download-florida-licensed-insurance-agencies-list.md)

**Washington OIC — statutory restriction**
- OIC disclaimer: "RCW 42.56.070(8), within the Public Records Act, prevents our agency from releasing lists of licensee names" if "the requester would use it for purposes of contacting the licensee named or otherwise personally affecting the licensee in any profit-seeking activity." — [WA OIC Disclaimer](https://www.insurance.wa.gov/disclaimer)
- OIC's "Requesting a list of individuals" page says requesters must declare their purpose, and that revenue-generating activity counts as commercial purpose. — [WA OIC: Request a list of individuals](https://www.insurance.wa.gov/about-us/request-public-records/request-list-individuals) (search summary)

**New York DFS**
- I found no agent/broker/agency licensee dataset on data.ny.gov. A Socrata catalog query for "insurance agents" on data.ny.gov returned no relevant dataset. DFS points users to its "Who We Supervise" portal lookup. Bulk lists would likely need a FOIL request. — [DFS Agents & Brokers](https://www.dfs.ny.gov/apps-and-licensing/agents-and-brokers); [DFS FOIL](https://www.dfs.ny.gov/foil)

**Other states found along the way**
- Utah: lists are available by records request and may be denied. A licensee may order a custom list only for an insurance business purpose. — [Utah Insurance: List of Licensees](https://insurance.utah.gov/licensees/producers/licensee-list) (search summary)
- Rhode Island posts a free quarterly "Active Insurance Producer list" download (as of 10-01-2026). — [RI DBR Insurance Professionals](https://dbr.ri.gov/insurance/insurance-professionals) (search summary; I did not check whether it includes entities)

### Inferences
- Texas is the only zero-cost, API-accessible, daily-refreshed official agency file found. It needs geocoding at the ZIP or city level, or enrichment with street addresses (for example from TDI detailed reports or the Texas SOS), before it can serve as a point map.
- Paid lists (CA, PA, OH, SBS states) mix individuals and entities. Filter strictly to business-entity records before publishing.
- The FL download includes month of birth, which is individual personal data. Exclude that field and all individual records.

### Gaps
- **IL, GA, NC, CO (DORA), MI (DIFS):** I found no official bulk download page. These are probably SBS states (paid list via SBS) or available through public-records requests, but I could not verify that. URLs, fields, fees and record counts are unknown.
- Record counts for the CA, PA, OH and FL lists are unknown.
- Explicit reuse licenses (CC or similar) are not stated for any source, including Texas.

## 3. Can lines of authority filter to P&C / personal lines (auto)?

### Takeaway
Yes, in Texas, Pennsylvania, Ohio and California. Texas can be filtered on the `qualification` or `license_type` fields with no extra work. No source flags "auto" specifically. Auto is covered by the P&C or Personal Lines authority.

### Cited Findings
- Texas `qualification` counts (rows): "Property and Casualty" 22,664; "Personal Lines Prop and Cas" 976; "MGA - P&C" 698. `license_type`: "General Lines Agency" 46,082 (includes Life/A&H qualifications); "Pers Lines Prop and Cas Agency" 976. Distinct agency licenses with a Property, Casualty or Personal qualification: **23,640**. — [data.texas.gov API query](https://data.texas.gov/resource/3yqc-fcdt.json)
- CA sells separate "Property and Casualty Broker-Agents, and Personal Lines Broker-Agents" lists. — [CDI Mailing Lists](https://insurance.ca.gov/0200-industry/0130-mailing-lists)
- The PA list includes "lines of authority held". — [PA form](https://www.pa.gov/content/dam/copapwp-pagov/en/insurance/documents/licensing/producer-agent/licensee-listing-request-form.pdf)
- The OH generator has Casualty and Personal Property line-of-authority filters, plus a Business Entity filter. — [ODI Mailing Lists](https://gateway.insurance.ohio.gov/UI/ODI.Agent.Public.UI/MailingList.mvc)

### Inferences
- In Texas, filter on `qualification IN ('Property and Casualty','Personal Lines Prop and Cas')`. That gives about 23.6k agency licenses (some are out-of-state non-residents). Drop rows where `state != 'TX'` for an in-state map.
- A P&C license does not prove the agency writes auto. Label these records "licensed for P&C/personal lines", not "auto insurance agency".

### Gaps
- No source has an auto-only flag. Appointment data (insurer relationships) might be a proxy but was not analyzed.

## 4. Restrictions on using these lists for marketing / solicitation

### Takeaway
The only explicit statutory restriction confirmed is **Washington (RCW 42.56.070(8))**: no lists of licensee names for contacting licensees for profit. Utah limits custom lists to insurance business purposes. CA, PA, OH, FL and TX state no use restriction on the pages reviewed. CA and PA do strip phones and residence addresses. NIPR's PDB is FCRA-gated and personal-use-only for free individual reports.

### Cited Findings
- WA: RCW 42.56.070(8) bars release of licensee name lists for contacting or "personally affecting the licensee in any profit-seeking activity". — [WA OIC Disclaimer](https://www.insurance.wa.gov/disclaimer)
- Utah: custom lists only for an insurance business purpose, and may be denied under its records act. — [Utah licensee list](https://insurance.utah.gov/licensees/producers/licensee-list) (search summary)
- NIPR: free individual report is "for personal and non-commercial use only", and PDB access requires FCRA permissible purpose. — [NIPR](https://nipr.com/node/1852)
- CA: no use restriction stated, and sensitive fields are excluded. — [CDI FAQ](https://www.insurance.ca.gov/0200-industry/0130-mailing-lists/faqs.cfm)
- PA: the certification covers only public nature and accuracy. No use restriction. — [PA form](https://www.pa.gov/content/dam/copapwp-pagov/en/insurance/documents/licensing/producer-agent/licensee-listing-request-form.pdf)
- FL: disclaimer only, with no redistribution clause on the official page. The claim about Fla. Stat. 626.9541(1)(c) is from a non-official source and unverified. — [FL DFS download](https://www.myfloridacfo.com/DATA/PNSLicenseSearch/appointment.htm)

### Inferences
- Publishing business-entity name, city and license type on a map is lower risk than mailing or solicitation. WA-sourced lists still cannot be obtained for profit-seeking contact.
- Privacy: in these sources, sole-proprietor or individual records sit next to entities. Keep only `Business Entity` / `org_name` records. Exclude month of birth (FL), individual NPNs and producer emails (CA).

### Gaps
- I did not search state public-records statutes for anti-solicitation clauses (for example in GA, NC, IL, CO or MI). Check those before using any list from those states.
- The Texas Open Data Portal terms of use were not reviewed. The dataset itself has no license field.
- The NIPR Terms of Use text and the SBS list-purchase terms were not retrieved.
