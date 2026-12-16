# Pulse · Hotels & Accommodation audit (2026-11-22)

## Italy — ISTAT accommodation capacity 2025
- Source: ISTAT SDMX dataflow `122_54_DF_DCSC_TUR_1` (Capacità degli esercizi ricettivi), cached with sha256 evidence.
- Script: `scripts/pulse-italy-istat-capacity.py` → `site-next/src/data/pulse-italy/istat-capacity.json` (85,427 rows).
- Levels: Italy, regions, provinces (every type and measure), comuni (key figures + types present).
- Italy totals: 738,751 places to stay, 7,687,036 beds, 1,098,451 rooms, 33,281 hotels.
- Gates (script fails if wrong): all = hotels + other; hotels = 1–5 stars + residences; other = its sub-types; provinces add up to regions; regions add up to Italy.
- Area mapping: ISTAT `IT1xx` → province code; NUTS + same name; Sardinia pre-2025 provinces (ITG25–28) → historical nodes; ITD1/ITD2 duplicates skipped. Unmatched areas stop the script.
- Caveat shown to users: 2025 counts privately rented holiday homes too, so it is not comparable with earlier years (no year-on-year shown).

## United States — Census County Business Patterns, accommodation
- Script: `scripts/pulse-us-cbp-auto.py … hotel` → `cbp-hotel.json` (NAICS 7211, 721110, 721120, 721191, 721199, 7212, 7213).
- Gates: sub-industries never exceed their parent; auto output unchanged (byte-identical).

## Fix: sector scope
- Context codes (e.g. NAICS `72`) now match exactly; only specific codes match sub-industries. Before, hotel codes 7211… leaked into Food & Beverages.

## Next
- ISTAT arrivals and nights per comune (`DF_BULK_DCSC_OCCUPCOLLE`).
- Named hotel lists (Overture lodging + VIES in Italy; crosschecked in the US).

## Food & Beverages vs Restaurant & Foodservice (2026-11-22)
Problem: on US county pages both showed only NAICS 72 "Accommodation & food services" (restaurants + bars + hotels, no grocery stores).
- Definitions now: **Food & Beverages** = food and drink to take home: stores (NAICS 445) and makers (311, 3121; Italy ATECO C10, C11). **Restaurant & Foodservice** = places to eat and drink (NAICS 722; Italy I56).
- New data (same cached CBP 2023 files, same gates): `cbp-restaurant.json` (722 and 10 sub-types; parents 722, 7225, 7223 checked), `cbp-food.json` (445, 4451, 445110, 445120, 4452, 4453, 311, 3121; parents 445, 4451 checked). US: 714,532 places to eat and drink; 160,298 food and drink stores.
- NAICS 72 is now labelled "restaurants and hotels together", with a visible note on the Restaurant and Hotels pages.
- Hotels tile now uses NAICS 721 (all lodging incl. RV parks), so it matches the breakdown total (Hidalgo: 103).
- Hidalgo County, TX check: 277 food & drink stores (87 grocery, 79 convenience, 70 specialty, 41 liquor), 94 food makers, 4 drink makers; 1,226 places to eat and drink (522 fast food, 455 sit-down, 131 coffee/snack).

## Owner-only businesses (Census Nonemployer Statistics 2022) — 2026-11-22
- Script `scripts/pulse-us-nes.py` → `nes-food.json` (NAICS 2022: 722, 7223, 445). Gates: states = nation exactly; counties ≤ state with at most 2 per omitted tiny cell; 7223 ≤ 722.
- Cross-checks against the live Census API: Hidalgo 722 = 3,154 (NES), 722 = 1,226 (CBP 2023 API = our file), Economic Census 2022 county = 1,196, McAllen city = 427.
- Shown as a separate tile with its own year; a note says the two counts must not be added. Test enforces this.
- NAICS 2022 445 includes vending-machine operators (Hidalgo: 83), stated on the tile.
- Not used: Texas Comptroller mixed-beverage permits (data.texas.gov naix-2893): no stated licence → request listed in MARKETING.md §9. Latest month is incomplete for ~2 months (late filings).
- Rejected third-party figures: Rentech Digital (commercial, unverifiable), "Map AI" hubs, "Frontera Signal" 68 permits (official count: 418).
