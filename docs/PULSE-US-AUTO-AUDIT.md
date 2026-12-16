# Pulse USA · Automotive — data audit

**Who this is for:** the Pulse team. Same checklist as [PULSE-ITALY-AUTO-AUDIT.md](PULSE-ITALY-AUTO-AUDIT.md).
Run date: 2026-11-21. Free federal sources only; every file is cached with its sha256 in `site-next/src/data/pulse-us-auto/cache/`.

## Sources

| What | Source | Places | Period |
|---|---|---|---|
| Registered vehicles by type | FHWA Highway Statistics, Table MV-1 | 50 states + DC, nation | 2024 |
| Vehicles kept by households | Census ACS 5-year, table B25046 (summary file, no API key) | 3,143 counties, states, nation | 2020–2024 |
| Car service, dealers, towing, insurance agencies | Census County Business Patterns (flat files, NAICS 2017) | counties, states, nation | 2023 (2024 not published yet: checked, 404) |
| Fatal crashes and deaths | NHTSA FARS accident file | counties, states, nation | 2023 final, 2024 early (Annual Report File) |
| New light-vehicle sales pace (national) | BEA Motor Vehicle Unit Retail Sales, Table 6 (checked month by month against the FRED copy) | nation | Jan 2025 – Oct 2026 |
| Car sales by state or county | none: no free official source | — | — |
| Injury crashes by county | none: no national county source | — | — |

Scripts: `scripts/pulse-us-cbp-auto.py`, `scripts/pulse-us-fars.py`, `scripts/pulse-us-vehicles.py`, `scripts/pulse-us-bea-mvsales.py`. Published through the same sidecar checks as Italy (`US_SIDECARS` in `publish.ts`).

## 1. Data is true

| Check | Result |
|---|---|
| FHWA: private + public = total, and the four types = all vehicles in every row; 51 states = Total row | **PASS** (297,525,836 vehicles) |
| ACS: counties = state exactly; states = nation exactly | **PASS**. Texas is 30 vehicles short because the table omits Loving County; this is recorded |
| CBP: Census drops cells under 3 businesses ([FAQ](https://www.census.gov/programs-surveys/cbp/about/faqs.html)), so each parent minus its published children must be between 0 and 2 × the dropped cells (counties → state, states → nation, sub-types → 8111) | **PASS** for all 12 industries |
| CBP county file vs the value already published from the Census API (Harris County, all industries 111,215) | **PASS** |
| FARS national totals = NHTSA's published figures: 2023 is 37,769 crashes and 41,025 deaths; 2024 is 36,297 crashes and 39,254 deaths | **PASS** |
| FARS counties + unknown-county crashes = state | **PASS**. 5 crashes have no county code and count at state level only |
| Spot check against the raw file with separate code (6 county cells) | **PASS**, 6 of 6 |

## 2. Nothing missing, nothing made up

- A county with no CBP row has fewer than 3 or no businesses of that type. The page says "None published for this county", never 0.
- Connecticut: FARS still uses the 8 former counties, so crash rows sit on those nodes; the planning regions show "None published".
- Loving County, TX: no ACS vehicles row (Census omits it).
- FHWA registrations are state data only; counties show "State & national only".

## 3. Page (desktop 1440px and phone 390px: US, Texas, Harris County, Loving County, Capitol Planning Region)

| Check | Result |
|---|---|
| No script errors, no sideways scroll | **PASS** |
| Labels in plain words (no NAICS codes on cards); US number style | **PASS** |
| Italy pages unchanged | **PASS** |
| Tests (`npx tsx --test tests/*.test.ts` from the repo root) | **PASS**: 126 of 126 |

## Open items

- **FIXED:** the national sales chart and the "full year 2026" figure came from Cox Automotive, a private company, and the figure was a forecast. All 12 records were withdrawn and recorded with their reason in `pulse-preservation.json` (`withdrawn`). Tests and certification now require that withdrawn records stay unpublished and every other baseline record stays unchanged. The chart is replaced by BEA's official monthly sales pace. Its gates: cars + light trucks = total every month, and BEA = FRED for every month since 2020. The shorter unit ("million a year") fixed the overlapping labels.
- **DONE (New York pilot):** named car-service list and map. See the section below.
- **Refresh:** CBP 2024, expected mid-2026 but not yet published; FARS 2024 final file, early 2027; FHWA 2025 edition.

## Named car-service businesses — New York pilot (2026-11-22)

Same design as Italy, with the official state licence register in place of EU VIES. Research and source choice: [reports/US verified auto service sources.md](../reports/US%20verified%20auto%20service%20sources.md).

| Item | Detail |
|---|---|
| Places | Overture Maps Places, release 2026-11-18.0 (same as Italy) |
| **Verified** | Matches a **current** NY DMV licence (repair shop, body shop or public inspection station) by name **and** location. Licences that expired are ignored (the file keeps them up to 6 years). Licensed repair shops that no Overture place matched are listed directly from the register |
| Cross-checked | 2 or more independent sources, confidence at least 0.8 (as Italy). OpenStreetMap is used only to corroborate and is never copied |
| Unverified | Shown only in Details mode |
| Register terms | OPEN-NY Terms of Use: free use for any lawful purpose, no attribution or share-alike required |
| Files | one per county (`US-36xxx.json`, 62 files, largest 2.7 MB) plus `US-NY-counties.json` (Census outlines). Built by `scripts/pulse-us-business-lists.py`; downloads by `scripts/pulse-italy-business-fetch.py` (`PULSE_SCOPE=us-ny`) |

**Results:**
- 28,465 places listed: 15,647 verified, 7,082 cross-checked.
- Of the 16,061 facilities with a current licence, 7,138 matched an Overture place; 8,365 are listed from the register.

**Checks (all PASS):**
- **Name matching:** words from the street name do not count. One shared word is accepted only with the same house number.
- **Match accuracy:** 120 random matches were checked by hand against the raw register, and all were the same business at the same address. The first check found 3 wrong matches out of 60 ("Astoria Auto Spa" vs "Astoria Discount Tire"), so the rule was tightened.
- **County placement:** 99.2% of register places land in the county the DMV records. The 67 that do not are left out rather than pinned in the wrong county.
- **Privacy:**
  - Owner names are never output.
  - 55 register entries whose business name is just the owner's own name are left out.
  - The rule is tested: `tests/pulse-sector-intelligence.test.ts`.
- **Duplicates:** one DMV licence = one listing per service (646 duplicates merged).
- **Page checks:** desktop and phone, New York State, Albany and Kings counties: no script errors. Italy's Genova list is unchanged. Tests 127 of 127; build passes.

**Known limits (shown on the page or recorded here):**
- Places listed from the register have no phone, website or email, because the register does not publish them. The page says so instead of "not found online".
- Map positions for those places are the state portal's geocode of the official address.
- There is no tire-shop or car-wash licence in New York, so those reach "cross-checked" at most.
- No street basemap for the US yet, so the map shows county outlines only.
- **Fixed in the shared map (Italy too):** the "Full screen" button covered "Near me".

**Next states (from the research):** Connecticut, New Jersey, Chicago, Washington, Texas.

## Vehicles split by type, people, and redesign (2026-11-22)

| Item | Source | Check |
|---|---|---|
| **FHWA New York 2024 withheld** | FHWA MV-1 2024 is "State-supplied data without FHWA estimation procedures applied" (table footnote 1). New York reported 20,991,098 vehicles, against 9,361,933 in 2023, more than its 20.0 million residents. The state's own DMV register lists 11.0 million | Gate in `pulse-us-vehicles.py`: a state whose total moves more than 50% in one year is not shown (only New York; every other state is within ±19%). The US total is FHWA's published figure, kept with a note. Tested |
| New York vehicles by body type, every county | NY DMV *Vehicle, Snowmobile, and Boat Registrations* (OPEN-NY terms): vehicles whose registration has not expired on 22 Nov 2026 | 11,003,093 vehicles. Groups use only the DMV dictionary codes; the groups add up to the total, and counties plus out-of-state equal the state. Tested |
| Trucks by size (light, medium, medium-heavy, heavy/semi) | Census/BTS VIUS 2021, table VIUS213A, every state except New Hampshire (not published) | Sizes add up to all trucks for every state; survey estimate with coefficient of variation |
| People | Census Vintage 2025 (1 July 2025), every county, state and the nation | Counties add up to states, and states to the US, exactly. Shown in the Automotive snapshot and in "Who is spending" |
| Snapshot ratios | Vehicles per 1,000 people; vehicles per car service business (average market size per shop) | Labelled "calculated" on the page; periods printed on each tile |

**Live population clock:**
- The Census Bureau's Pop Clock (US and world) is a projection, and its data feed blocks automated access, so it is not built.
- No official clock exists for a single state.

**Design:**
- Snapshot strip (Quicken style); one split bar plus clean rows (Origin and Copilot style).
- Palette checked with the dataviz validator, in light and dark mode.
- Italy uses the same components.

**Fixes found while checking:**
- New rows stored the licence as plain text, which crashed the data-explorer table. Rows now carry `{id, url, attribution}`, and `publish.ts` refuses any row without them.

## Connecticut business map and car dealers (2026-11-22)

**Connecticut:**
- **Register:** Connecticut DMV *Licensed Automobile Dealers, Repairers, Leasing Companies and Manufacturers*. Public Domain, updated weekly, with map points.
- **Licences used:** general repairers, new dealers, used dealers.
- **Areas:** 9 planning regions (Census TIGERweb), matched to the hierarchy and to CBP 2023.
- **Results:** 7,443 places, of which 3,312 are verified and 2,660 cross-checked.
- **Match accuracy:** 60 random matches checked against the raw register, all the same business.

**Privacy (Connecticut has no owner column):**
- A licence is listed from the register only under a name that reads as a business (company suffix or trade word).
- The "doing business as" row is sometimes the owner's own name; that name is never shown.
- 34 licences left out. Regression test with names found in the data.

**Car dealers (New York and Connecticut):**
- Overture `auto_dealer` / `used_auto_dealer` places are verified by a current new- or used-dealer licence.
- Licensed dealers with no map record are listed from the register.
- The New car / Used car dealer cards open the list.

**Build script:** `pulse-us-business-lists.py` now takes the state (`NY` or `CT`). Rebuilding one state never touches another state's files.

**Italy:** lists rebuilt with the completed VIES check (9,271 VAT numbers).

## Illinois / Chicago (2026-11-22)

**Register:** City of Chicago *Business Licenses – Current Active*.
- **Licences used:** Motor Vehicle Services (repair, body, **tires**) and Tow Truck.
- **Terms:** City of Chicago Data Terms of Use.
  - The required disclaimer is shown word for word in every Illinois list (tested).
  - The terms also contain an indemnity clause (users defend the City against claims arising from their use). This needs owner/legal review before public launch.

**Coverage:**
- Illinois has no statewide repair register.
- The verified tier exists only inside Chicago. The other 101 counties are cross-checked at most, and the page says so.

**Results:** 22,307 places across 102 counties. 1,668 are verified, including 313 tire shops and 53 tow companies; 13,841 are cross-checked.

**Checks:**
- 40 random matches checked against the raw licences, all the same business.
- Register names are business names only (24 left out).
- New York and Connecticut rebuilt identically after the change.

**Download change:** the OpenStreetMap request was reduced to 256 MB / 5 minutes. The public server refused 1 GB requests (HTTP 502); results are a few MB.

**List view:** a merged state or region list now shows verified places first. This applies to Italy too.

## Texas (2026-11-22)

| Item | Source | Rule |
|---|---|---|
| Places | Overture 2026-11-18.0, all 254 counties (7 have none) | as other states |
| Tow companies, verified | TDLR *Tow Companies* daily file (public information; TDLR reserves only its logo) | Name and location match. Register-only tow companies are pinned with the **Census Geocoder**, exact matches only (928 not placed) |
| Insurance agencies, verified | TDI agency licences (data.texas.gov), property & casualty or personal lines only. All business entities | No street address, so the match is the same ZIP code **and** two distinctive words in common, or the identical name without legal endings. The first rule (one shared word) passed "Legacy Group" ≈ "Legacy Partners" and was tightened |
| Dealers, repair, tire | No Texas register | Cross-checked at most |

**Results:** 93,871 places. 5,137 are verified (about 2,500 insurance agencies and about 2,600 tow companies); 56,198 are cross-checked.

**Checks:** by hand, 30 of 30 insurance matches correct after tightening; 29 of 30 tow matches correct (1 doubtful: "North Park" collision centre vs dealership).

**Open item:** the data.texas.gov insurance dataset states no licence. It is official Texas public information; confirm with the owner/legal before public launch.

**Build speed:** OpenStreetMap corroboration and the duplicate merge are indexed (same results for NY, CT and IL); Texas builds in about 1 minute.

## Dashboard: Coverage map, Overview and homeowners (2026-11-22)

**Coverage map (new start screen):**
- Marketing teams see which places are ready. Blue means ready; grey means coming soon.
- The ready list (`/pulse/api/v1/coverage/ready.json`) is written by `publish.ts` from the published business lists: Italy province lists, or a US state's county lists. It is never typed by hand, and a test checks it matches.
- Outlines: world from the atlas (Natural Earth); US states from Census TIGERweb (hash-checked; 50 states + DC).

**Homeowners (all US counties, states, nation):**
- Source: Census ACS 2020–2024, tables B25003, B25081 and B25088 (summary files). Covers owners vs renters, owners with or without a mortgage, and the typical monthly cost with a mortgage.
- Gates: owners + renters = homes; with + without a mortgage = owner homes; counties add up to states and states to the nation, all exactly.
- 19,169 rows. 7 small-area medians are not published by Census and are left out.

**Overview:**
- The key-figure strip shows people (Census 2025), homes owned by their occupants, household income and jobs. It uses the same tinted tiles as Automotive.
- The Homes card has two split bars and the typical monthly cost.
- "Numbers & source" panels appear in Details mode only.

**Place names:** one shared label rule (`placeLabel` / `placeKind` in `geographic-ui.ts`) is used by every selector and heading. "County equivalent" can no longer appear for a uniquely named county (tested).

**Not done:** household debt by county. No verified official county source found yet.
