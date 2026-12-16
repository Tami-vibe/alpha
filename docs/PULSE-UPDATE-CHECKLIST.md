# Pulse Monthly Update Checklist

This page keeps the Alpha Digital Market Pulse current. Two things happen each month:

1. **The GitHub Action** is configured for the 1st at 06:00 UTC. The implemented adapter fetches FRED series only and requires FRED_API_KEY. It preserves dated history from 2025 and existing data on failure; direct BEA/Census/EIA adapters are not implemented. A configured workflow is not evidence that a successful refresh has occurred.

2. **The report-based numbers** (Bain, McKinsey, NRA, USDA, Eurostat, Statistics Canada, ACEA, STR/CoStar, US Travel Association, World Data Lab) are NOT on a schedule we can automate — they drop when they drop. **That's where I come in.**

## One-time setup (do this once)

- [ ] Go to **GitHub → your repo → Settings → Secrets and variables → Actions**
- [ ] Add a new secret named `FRED_API_KEY`
- [ ] Get your free key at https://fred.stlouisfed.org/docs/api/api_key.html (takes 2 minutes)
- [ ] Verify the workflow by running it manually: Actions tab → "Pulse Monthly Refresh" → Run workflow

## Each month — the 10-minute check

**On or around the 15th of each month**, scan this list. When any source has a new release, ping me in chat with:
- Which source published
- A link to the release (PDF, press release, or data page)
- Any specific numbers you want highlighted

I'll update `src/data/pulse.ts` and `src/data/pulse-timeseries.ts` in that session.

### Monthly checklist

| Source | What to check | Typical release cadence | URL |
|---|---|---|---|
| Cox Automotive | US new-vehicle SAAR | Monthly, around the 25th | https://www.coxautoinc.com/insights/ |
| ACEA | EU new car registrations | Monthly, around the 20th | https://www.acea.auto/pc-registrations/ |
| STR / CoStar | US hotel RevPAR, ADR, occupancy | Monthly, around the 25th | https://www.costar.com/products/str-benchmark/ |
| EIA | US gasoline, electricity, winter fuels | Weekly + monthly STEO | https://www.eia.gov/outlooks/steo/ |
| USDA ERS | Food Expenditure Series | Monthly + annual refresh | https://www.ers.usda.gov/data-products/food-expenditure-series |
| US Census | Advance retail sales (incl clothing) | Monthly, around the 15th | https://www.census.gov/retail/mrts.html |
| US BEA | PCE / Personal Income and Outlays | Monthly, around the 30th | https://www.bea.gov/data/consumer-spending/main |
| Eurostat | Electricity / gas prices (semester) | Twice a year — April + October | https://ec.europa.eu/eurostat |
| Statistics Canada | Household spending | Quarterly | https://www150.statcan.gc.ca/ |

### Each quarter

| Source | Release window |
|---|---|
| World Data Lab × NIQ | Reports throughout the year |
| Bain & Altagamma Luxury | **June** (midyear) + **November** (year-end) |
| BofA Institute Gen Z Report | Irregular — watch for releases |
| U.S. Travel Association Forecast | **Spring** (May) + **Fall** (Nov) |

### Each year

| Source | Typical release | What it covers |
|---|---|---|
| McKinsey & BoF State of Fashion | **Mid-November** | Next year's fashion industry outlook |
| National Restaurant Association State of the Industry | **February** | Full-year US restaurant forecast |
| Deloitte Global Powers of Luxury | **Spring** | Luxury company rankings |
| Statista Market Insights | Updated quarterly | Various sectors |

## What I need from you when a new release drops

Just one message with:

```
New [SOURCE NAME] release — [date]
Link: [URL]
Numbers to grab: [any specific stats, or "update whatever is relevant"]
```

Example:
```
New Bain-Altagamma report released today
Link: https://www.bain.com/insights/finding-a-new-longevity-for-luxury
Numbers to grab: revised 2026 personal luxury forecast, Chinese share update
```

I'll fetch the report, pull the verified numbers, update the data files, and commit. You review the diff, approve, done.

## Where the data lives (for reference)

| File | What's in it |
|---|---|
| `site-next/src/data/pulse.ts` | All stat entries with labels + sources + periods |
| `site-next/src/data/pulse-timeseries.ts` | Chart-ready numeric arrays (monthly fuel prices, SAAR, RevPAR, etc.) |
| `site-next/src/data/pulse.json` | Optional FRED snapshot/history, created only after a successful configured fetch; absent at the recovery audit |
| `site-next/src/pulse/data-platform/` | Reusable schemas, validation, sources, v1 handlers |
| `site-next/pulse/api/v1/` | Published JSON snapshots (`meta`, `metrics`, `geography`, `sources`) |
| `scripts/fetch-pulse.mjs` | The script that pulls FRED/EIA/Census APIs |
| `.github/workflows/pulse-refresh.yml` | The monthly cron workflow (fetch + publish) |

## Verifying the GitHub Action is working

After setup:
- Watch the Actions tab on the 1st of next month
- Should see a green check within 2 minutes
- A commit titled "chore(pulse): monthly auto-refresh YYYY-MM-DD" appears in your branch

If the Action fails:
- Check that `FRED_API_KEY` is set in repo secrets
- Check the Actions logs for the exact error
- Ping me — I'll fix it

## Street map (self-hosted basemap)

The business map draws streets and place names from our own copy of OpenStreetMap (Protomaps format). No Google, no API key: visitors' browsers only talk to our server.

- **File:** `~/tools/pmtiles/italy.pmtiles` (1.2 GB; Italy border, zoom 0–14). Kept outside the project folder on purpose.
- **Dev:** `npm run dev` serves it automatically at `/basemap/italy.pmtiles` (folder can be changed with `PULSE_BASEMAP_DIR`).
- **Monthly refresh** (new streets): pick the newest date at https://build.protomaps.com, then in Terminal:
  ```
  cd ~/tools/pmtiles
  ./pmtiles extract https://build.protomaps.com/YYYYMMDD.pmtiles italy.pmtiles --region="/Users/panda/Alpha Digital site/site-next/src/data/pulse-italy/boundaries/country.json" --maxzoom=14
  ```
- **Before launch:** upload the file to object storage that supports HTTP range requests (e.g. Cloudflare R2), allow our domain in its CORS settings, then build with `VITE_BASEMAP_URL=https://<storage-domain>/italy.pmtiles`. Without that setting the live map still works, just without streets.
- **Credit line** (required by the OpenStreetMap licence) is shown on the map automatically: "Protomaps © OpenStreetMap".
- **US states** (same tool, one file per state; area = the state's box, so neighbours' edges are included):
  ```
  cd ~/tools/pmtiles
  ./pmtiles extract https://build.protomaps.com/YYYYMMDD.pmtiles us-tx.pmtiles --bbox=-106.65,25.83,-93.50,36.51 --maxzoom=14
  ```
  Boxes: `us-ny -79.77,40.49,-71.78,45.02` · `us-ct -73.73,40.95,-71.78,42.06` · `us-il -91.52,36.97,-87.49,42.51` · `us-tx -106.65,25.83,-93.50,36.51`.
  Sizes (Nov 2026): NY 612 MB, CT 83 MB, IL 290 MB, TX 661 MB. **Always give `--bbox`**: without it the tool downloads the whole planet.
- **Production for all areas:** upload every file to one folder and build with `VITE_BASEMAP_BASE=https://<storage-domain>/<folder>`. Each list names its file (`area.basemap`: `italy`, `us-tx`…).
- **Finder (US lists):** ZIP search uses `US-<ST>-zips.json`, built from the Census 2024 ZCTA Gazetteer (no lookup service). "Use my location" stays in the browser. Directions open Google Maps, Apple Maps or Waze only when the driver taps one.

## Accuracy audit (business lists)

Before we show any accuracy score, a person checks real places by hand.

1. **Draw the sample** (re-draw after each national rebuild, so Verified places cover all of Italy):
   `python3 scripts/pulse-italy-audit-sample.py site-next/pulse/api/v1/business-lists artifacts/pulse-business-audit/italy-sample-50.csv`
2. **Check each row:** open `lookup_url`, call or visit the website if needed, and fill `exists_Y_N`, `correct_service_Y_N`, `open_Y_N`, `checked_by`, `checked_on`.
3. **Score it:** `python3 scripts/pulse-italy-audit-sample.py --score artifacts/pulse-business-audit/italy-sample-50.csv`
4. Publish the score **with its range** (e.g. "92%, between 75% and 98%"). With 25 places per tier the range is wide; check more places to narrow it.

`liguria-crosschecked-sample-50.csv` is the older Liguria-only pilot; use the Italy sheet from now on.

## Road accidents (ISTAT, once a year)

ISTAT publishes national figures in July and the province tables in October (release "Incidenti stradali in Italia — aggiornamento dati provinciali").

1. Download the new `tavole-incidenti-*.zip` from the release page into `site-next/src/data/pulse-italy/cache/` and write its evidence file (URL, sha256, date, and the national totals printed in the release PDF).
2. Run with the pipeline environment (needs `xlrd`, see `scripts/requirements-pulse.txt`):
   `python3 -I scripts/pulse-italy-istat-incidenti.py site-next/src/data/pulse-italy`
   It stops if provinces, regions, Italy or the release totals disagree.
3. `cd site-next && npm run pulse:publish`.

Comune figures exist only for provincial capitals. Forlì-Cesena, Pesaro e Urbino, Massa-Carrara and Barletta-Andria-Trani have more than one capital, so they stay at province level.

## Insurance agents & brokers (IVASS RUI, monthly is enough)

The IVASS register is open data (CC BY 4.0) and updated daily.

1. Download the export into `site-next/src/data/pulse-italy/cache/ivass-rui-YYYY-MM-DD.zip`:
   `curl -L -o ivass-rui-YYYY-MM-DD.zip https://ruipubblico.ivass.it/inquiry-public-manager/inquiry-public/esporta-registro`
   and write its evidence file (copy the last one, update hash, size, date).
2. `python3 -I scripts/pulse-italy-ivass-rui.py site-next/src/data/pulse-italy YYYY-MM-DD`
3. `cd site-next && npm run pulse:publish`

The register contains people's names and birth data. Pulse publishes office counts only. IVASS insurance **prices** (IPER) are not used: their terms allow personal use only.

## USA Automotive (yearly)

1. Download the new official file into `site-next/src/data/pulse-us-auto/cache/` and write its `.evidence.json` (URL, sha256, date, licence):
   - County Business Patterns `cbp{YY}co/st/us.zip` (usually late June). Check whether the NAICS vintage changed (2022 codes from CBP 2024).
   - NHTSA FARS `FARS{YYYY}NationalCSV.zip` (spring). Put NHTSA's published national crashes and deaths in `expected`.
   - FHWA MV-1 `mv1.xlsx` (Highway Statistics, winter). ACS `acsdt5y{YYYY}-b25046.dat` (December or January).
2. Run `scripts/pulse-us-cbp-auto.py`, `scripts/pulse-us-fars.py` and `scripts/pulse-us-vehicles.py` (each argument is `site-next/src/data/pulse-us-auto site-next/pulse/api/v1/hierarchy.json`). If a reconciliation gate fails, stop and investigate. Never loosen a gate to make it pass.
3. Run `npm run build` in `site-next`, then the tests, then update `docs/PULSE-US-AUTO-AUDIT.md`.
