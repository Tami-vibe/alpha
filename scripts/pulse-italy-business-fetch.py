"""Download step for named car-service businesses (Liguria pilot). Run only when refreshing sources;
the build step reads the caches and never downloads. Sources (all free, open licences):
  - Overture Maps Places (CDLA-Permissive-2.0 / Apache-2.0 / CC0 per record), public S3 GeoParquet via DuckDB
  - OpenStreetMap via Overpass API (ODbL)
  - MIT "Officine autorizzate dalla Motorizzazione" (CC-BY-4.0, snapshot 31/12/2019)
US pilot (PULSE_SCOPE=us-ny): same Overture/OSM steps, plus the official NY DMV licensed-facility register (OPEN-NY terms) and
Census TIGERweb county outlines, used to place each business in its county (build step: scripts/pulse-us-business-lists.py).
Requires duckdb (scripts/requirements-pulse.txt). Usage (PULSE_SCOPE=liguria|italy|us-ny, default liguria):
  PULSE_SCOPE=italy python scripts/pulse-italy-business-fetch.py site-next/src/data/pulse-italy [overture-release] [steps]
  PULSE_SCOPE=us-ny python scripts/pulse-italy-business-fetch.py site-next/src/data/pulse-us-auto 2026-11-18.0 overture,osm,nydmv,counties"""
import hashlib, json, os, subprocess, sys
from datetime import datetime, timezone
from pathlib import Path

root = Path(sys.argv[1]).resolve()
release = sys.argv[2] if len(sys.argv) > 2 else '2026-11-18.0'
cache = root / 'cache'
UA = 'PulseDataPipeline/1.0 (Alpha Digital; open-data research)'
now = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
SCOPE = os.environ.get('PULSE_SCOPE', 'liguria')
# lon/lat boxes; rows are later assigned to comuni by ISTAT polygons, so neighbouring countries drop out there.
BBOX, OSM_AREA = {'liguria': ((7.49, 43.75, 10.08, 44.68), '["boundary"="administrative"]["admin_level"="4"]["name"="Liguria"]'),
                  'italy': ((6.6, 35.4, 18.6, 47.1), '["boundary"="administrative"]["admin_level"="2"]["ISO3166-1"="IT"]'),
                  'us-ny': ((-79.77, 40.49, -71.78, 45.02), '["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"="US-NY"]'),
                  'us-ct': ((-73.73, 40.95, -71.78, 42.06), '["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"="US-CT"]'),
                  'us-il': ((-91.52, 36.97, -87.49, 42.51), '["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"="US-IL"]'),
                  'us-tx': ((-106.65, 25.83, -93.50, 36.51), '["boundary"="administrative"]["admin_level"="4"]["ISO3166-2"="US-TX"]')}[SCOPE]
STATE_FIPS = {'us-ny': '36', 'us-ct': '09', 'us-il': '17', 'us-tx': '48'}.get(SCOPE)

def http(url, form=None, timeout=240):
    # curl, not urllib: the macOS system Python's TLS library fails the handshake with some open-data hosts.
    cmd = ['curl', '-sSfL', '--retry', '4', '--retry-delay', '20', '--retry-all-errors', '-m', str(timeout), '-A', UA] + (['--data-urlencode', f'data={form}'] if form else []) + [url]
    return subprocess.run(cmd, check=True, capture_output=True).stdout

# Overture taxonomy values that correspond to car-service ATECO subcategories (mapping lives in the build step).
OVERTURE_CATEGORIES = ['automotive_repair', 'auto_electrical_repair', 'oil_change_station', 'automotive_service',
                       'auto_body_shop', 'auto_glass_service', 'auto_restoration_service', 'auto_upholstery', 'car_window_tinting',
                       'tire_dealer_and_repair', 'tire_shop', 'car_wash', 'auto_detailing', 'recreation_vehicle_repair',
                       'motorcycle_repair', 'emissions_inspection', 'car_inspection', 'towing_service']
if SCOPE.startswith('us-'):  # US lists also cover car dealers (state dealer licences verify them); Italy's build is unchanged
    OVERTURE_CATEGORIES += ['auto_dealer', 'used_auto_dealer', 'insurance_agency', 'auto_insurance']

def save(name, payload, evidence):
    raw = json.dumps(payload, ensure_ascii=False, separators=(',', ':')).encode()
    (cache / name).write_bytes(raw)
    evidence.update({'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now})
    (cache / name.replace('.json', '.evidence.json')).write_text(json.dumps(evidence, indent=2, ensure_ascii=False) + '\n')
    print(name, evidence['records'], 'records')

def fetch_overture():
    import duckdb
    con = duckdb.connect()
    con.execute("INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2';")
    src = f's3://overturemaps-us-west-2/release/{release}/theme=places/type=place/*'
    cats = ','.join(f"'{c}'" for c in OVERTURE_CATEGORIES)
    x0, y0, x1, y1 = BBOX
    q = f"""SELECT id, names."primary", taxonomy."primary", taxonomy.alternates, (bbox.xmin+bbox.xmax)/2, (bbox.ymin+bbox.ymax)/2,
      addresses[1].freeform, addresses[1].locality, addresses[1].postcode, phones, websites, emails, operating_status, confidence,
      list_transform(sources, s -> struct_pack(dataset := s.dataset, record_id := s.record_id, license := s.license, update_time := s.update_time))
      FROM read_parquet('{src}', hive_partitioning=1)
      WHERE bbox.xmin BETWEEN {x0} AND {x1} AND bbox.ymin BETWEEN {y0} AND {y1} AND taxonomy."primary" IN ({cats})"""
    keys = ['id', 'name', 'category', 'alternates', 'lon', 'lat', 'street', 'locality', 'postcode', 'phones', 'websites', 'emails', 'status', 'confidence', 'sources']
    rows = [dict(zip(keys, r)) for r in con.execute(q).fetchall()]
    save(f'overture-places-{SCOPE}-{release}.json', rows, {
        'source': 'Overture Maps Foundation — Places', 'release': release, 'sourceUrl': src,
        'docsUrl': 'https://docs.overturemaps.org/guides/places/', 'license': 'CDLA-Permissive-2.0 / Apache-2.0 / CC0-1.0 (per record, see sources[].license)',
        'attribution': '© Overture Maps Foundation and contributors', 'bbox': BBOX, 'categories': OVERTURE_CATEGORIES, 'records': len(rows)})

def fetch_osm():
    tags = ['"shop"="car_repair"', '"craft"="car_repair"', '"shop"="tyres"', '"amenity"="car_wash"', '"shop"="motorcycle_repair"', '"amenity"="vehicle_inspection"']
    body = ''.join(f'nwr[{t}](area.a);' for t in tags)
    # 256 MB / 5 min is ample (results are a few MB); the public server refuses 1 GB reservations when busy (HTTP 502).
    q = f'[out:json][timeout:300][maxsize:268435456];area{OSM_AREA}->.a;({body});out tags center;'
    data = json.loads(http('https://overpass-api.de/api/interpreter', form=q, timeout=1000))
    rows = [{'id': f"osm:{e['type']}/{e['id']}", 'lon': (e.get('center') or e)['lon'], 'lat': (e.get('center') or e)['lat'], 'tags': e.get('tags', {})}
            for e in data['elements'] if 'lon' in (e.get('center') or e)]
    save(f'osm-car-services-{SCOPE}-{now[:10]}.json', rows, {
        'source': 'OpenStreetMap via Overpass API', 'sourceUrl': 'https://overpass-api.de/api/interpreter', 'query': q,
        'osmBase': data.get('osm3s', {}).get('timestamp_osm_base'), 'license': 'ODbL-1.0', 'attribution': '© OpenStreetMap contributors', 'records': len(rows)})

def fetch_mit():
    url = 'https://dati.mit.gov.it/catalog/dataset/4d84821e-3bf0-412c-8e69-5262fc0e0eda/resource/901bb7d9-147f-4c80-8fd9-7fc626d67bd3/download/officineautorizzatemotorizzazione.csv'
    raw = http(url, timeout=120)
    (cache / 'mit-officine-autorizzate-2019.csv').write_bytes(raw)
    (cache / 'mit-officine-autorizzate-2019.evidence.json').write_text(json.dumps({
        'source': 'Ministero delle Infrastrutture e dei Trasporti — Officine autorizzate dalla Motorizzazione', 'sourceUrl': url,
        'datasetUrl': 'https://dati.mit.gov.it/catalog/dataset/4d84821e-3bf0-412c-8e69-5262fc0e0eda', 'license': 'CC-BY-4.0',
        'referenceDate': '2019-12-31', 'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now,
        'note': 'Snapshot at 31/12/2019: used only as a corroborating source, never as proof that a business is active today.'}, indent=2) + '\n')
    print('mit-officine-autorizzate-2019.csv', len(raw), 'bytes')

def fetch_nydmv():
    # Every row of the register (all licence types, current and expired up to 6 years); the build keeps unexpired licences.
    meta_url, url = 'https://data.ny.gov/api/views/nhjr-rpi2.json', 'https://data.ny.gov/api/views/nhjr-rpi2/rows.csv?accessType=DOWNLOAD'
    meta, raw = json.loads(http(meta_url, timeout=60)), http(url, timeout=600)
    (cache / 'nydmv-facilities.csv').write_bytes(raw)
    (cache / 'nydmv-facilities.evidence.json').write_text(json.dumps({
        'source': 'New York State DMV — Facilities Licensed by the Department of Motor Vehicles', 'sourceUrl': url,
        'datasetUrl': 'https://data.ny.gov/Transportation/Facilities-Licensed-by-the-Department-of-Motor-Veh/nhjr-rpi2',
        'rowsUpdatedAt': datetime.fromtimestamp(meta['rowsUpdatedAt'], timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'attribution': meta.get('attribution'),
        'license': 'OPEN-NY Terms of Use (free use for any lawful purpose; no attribution or share-alike required)',
        'termsUrl': 'https://data.ny.gov/download/77gx-ii52/application/pdf',
        'note': 'Licences that expired up to 6 years ago stay in the file and there is no status column: current = expiration month not yet passed. Owner names are personal data and are never copied out.',
        'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now}, indent=2) + '\n')
    print('nydmv-facilities.csv', len(raw), 'bytes')

def fetch_counties():
    # Census TIGERweb (public domain). Full detail places businesses in counties; the simplified copy is the map outline.
    base = f'https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1/query?where=STATE%3D%27{STATE_FIPS}%27&outFields=GEOID,NAME&outSR=4326&f=geojson'
    st = SCOPE[3:]
    for name, extra in ((f'tiger-counties-{st}.json', ''), (f'tiger-counties-{st}-simple.json', '&maxAllowableOffset=0.002&geometryPrecision=4')):
        raw = http(base + extra, timeout=300)
        n = len(json.loads(raw)['features'])
        if not n:
            raise SystemExit(f'{name}: no counties returned')  # the build checks them against the hierarchy
        (cache / name).write_bytes(raw)
        (cache / name.replace('.json', '.evidence.json')).write_text(json.dumps({
            'source': 'U.S. Census Bureau — TIGERweb, Counties (State_County layer 1)', 'sourceUrl': base + extra, 'license': 'Public domain (U.S. Government work)',
            'records': n, 'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now}, indent=2) + '\n')
        print(name, n, 'counties', len(raw), 'bytes')

def fetch_ctdmv():
    # Connecticut DMV licensed dealers and repairers (Public Domain, updated weekly). One row per licence name: the licence
    # holder and, where filed, its doing-business-as name share one licence number.
    meta_url, url = 'https://data.ct.gov/api/views/apne-w8c6.json', 'https://data.ct.gov/api/views/apne-w8c6/rows.csv?accessType=DOWNLOAD'
    meta, raw = json.loads(http(meta_url, timeout=60)), http(url, timeout=600)
    (cache / 'ctdmv-licences.csv').write_bytes(raw)
    (cache / 'ctdmv-licences.evidence.json').write_text(json.dumps({
        'source': 'Connecticut DMV — Licensed Automobile Dealers, Repairers, Leasing Companies and Manufacturers', 'sourceUrl': url,
        'datasetUrl': 'https://data.ct.gov/Business/Licensed-Automobile-Dealers-Repairers-Leasing-Comp/apne-w8c6',
        'rowsUpdatedAt': datetime.fromtimestamp(meta['rowsUpdatedAt'], timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'attribution': meta.get('attribution'),
        'license': (meta.get('license') or {}).get('name'), 'termsUrl': 'https://data.ct.gov/Business/Licensed-Automobile-Dealers-Repairers-Leasing-Comp/apne-w8c6',  # the page states the licence
        'note': 'Licence holders may trade under another name (DBA). There is no owner column: names that read as a person are never published from the register.',
        'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now}, indent=2) + '\n')
    print('ctdmv-licences.csv', len(raw), 'bytes')

CHICAGO_DISCLAIMER = ('This site provides applications using data that has been modified for use from its original source, www.cityofchicago.org, '
    'the official website of the City of Chicago. The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness of any '
    'of the data provided at this site. The data provided at this site is subject to change at any time. It is understood that the data provided at '
    'this site is being used at one’s own risk.')  # required wording, City of Chicago Data Terms of Use

def fetch_chicago():
    # City of Chicago business licences with future expiry: motor vehicle services (repair, body, tires) and tow trucks.
    from urllib.parse import urlencode
    meta = json.loads(http('https://data.cityofchicago.org/api/views/uupf-x98q.json', timeout=60))
    url = 'https://data.cityofchicago.org/resource/uupf-x98q.csv?' + urlencode({'$where': "license_description in('Motor Vehicle Services License','Towing - Tow Truck')", '$limit': 50000})
    raw = http(url, timeout=600)
    (cache / 'chicago-licences.csv').write_bytes(raw)
    (cache / 'chicago-licences.evidence.json').write_text(json.dumps({
        'source': 'City of Chicago — Business Licenses, Current Active', 'sourceUrl': url, 'datasetUrl': 'https://data.cityofchicago.org/Community-Economic-Development/Business-Licenses-Current-Active/uupf-x98q',
        'rowsUpdatedAt': datetime.fromtimestamp(meta['rowsUpdatedAt'], timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'attribution': meta.get('attribution'),
        'license': 'City of Chicago Data Terms of Use', 'termsUrl': 'https://www.chicago.gov/city/en/narr/foia/data_disclaimer.html', 'disclaimer': CHICAGO_DISCLAIMER,
        'note': 'Licences inside the City of Chicago only. Legal names can be a person; only business-like names are published from the register.',
        'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now}, indent=2, ensure_ascii=False) + '\n')
    print('chicago-licences.csv', len(raw), 'bytes')

def fetch_tdlr():
    # Texas TDLR tow companies (daily file; public information, TDLR claims rights only in its logos) and their site
    # addresses placed on the map by the Census Bureau geocoder (public domain), so register-only tow companies can be pinned.
    import csv as _csv, io as _io, tempfile
    url = 'https://www.tdlr.texas.gov/dbproduction2/TowCompanies.csv'
    raw = http(url, timeout=300)
    (cache / 'tdlr-tow.csv').write_bytes(raw)
    (cache / 'tdlr-tow.evidence.json').write_text(json.dumps({
        'source': 'Texas Department of Licensing and Regulation — Tow Companies', 'sourceUrl': url, 'datasetUrl': 'https://www.tdlr.texas.gov/LicenseSearch/licfile.asp',
        'formatUrl': 'https://www.tdlr.texas.gov/dbproduction2/ttvsfformat.txt', 'license': 'Texas public information (TDLR policy: rights reserved only in TDLR logos)',
        'termsUrl': 'https://www.tdlr.texas.gov/disclaimer.htm', 'note': 'Certificates in the daily file; a cancelled insurance policy date in the past means the certificate is not counted.',
        'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now}, indent=2) + '\n')
    rows = list(_csv.DictReader(_io.StringIO(raw.decode('latin-1'))))
    batch = ''.join(f'"{r["CERTIFICATE_NUMBER"]}","{r["SITE_ADDR1"].replace(chr(34), "")}","{r["SITE_CITY"]}","{r["SITE_STATE"]}","{r["SITE_ZIP_PREFIX"]}"\n' for r in rows if r['SITE_ADDR1'])
    with tempfile.NamedTemporaryFile('w', suffix='.csv', delete=False) as f:
        f.write(batch)
    gurl = 'https://geocoding.geo.census.gov/geocoder/locations/addressbatch'
    geo = subprocess.run(['curl', '-sSf', '-m', '900', '-F', f'addressFile=@{f.name}', '-F', 'benchmark=Public_AR_Current', gurl], check=True, capture_output=True).stdout
    (cache / 'tdlr-tow-geocoded.csv').write_bytes(geo)
    (cache / 'tdlr-tow-geocoded.evidence.json').write_text(json.dumps({
        'source': 'U.S. Census Bureau — Geocoder (address batch, benchmark Public_AR_Current)', 'sourceUrl': gurl, 'license': 'Public domain (U.S. Government work)',
        'input': 'tdlr-tow.csv site addresses', 'note': 'Only "Exact" matches are used to place a tow company on the map.',
        'hash': hashlib.sha256(geo).hexdigest(), 'bytes': len(geo), 'retrievedAt': now}, indent=2) + '\n')
    print('tdlr-tow.csv', len(rows), 'rows; geocoded', geo.count(b'\n'), 'lines')

def fetch_tdi():
    # Texas Department of Insurance agency licences with property & casualty or personal lines authority (car insurance).
    from urllib.parse import urlencode
    meta = json.loads(http('https://data.texas.gov/api/views/3yqc-fcdt.json', timeout=60))
    url = 'https://data.texas.gov/resource/3yqc-fcdt.csv?' + urlencode({'$where': "qualification in('Property and Casualty','Personal Lines Prop and Cas')", '$limit': 100000})
    raw = http(url, timeout=600)
    (cache / 'tdi-agencies.csv').write_bytes(raw)
    (cache / 'tdi-agencies.evidence.json').write_text(json.dumps({
        'source': 'Texas Department of Insurance — Insurance agencies and businesses', 'sourceUrl': url, 'datasetUrl': 'https://data.texas.gov/dataset/3yqc-fcdt',
        'rowsUpdatedAt': datetime.fromtimestamp(meta['rowsUpdatedAt'], timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), 'attribution': meta.get('attribution'),
        'license': 'Texas public information (no licence stated on the dataset)', 'termsUrl': 'https://data.texas.gov/dataset/3yqc-fcdt',
        'note': 'Business entities only (agency licences). No street address: an agency is verified when a map place of the same name is in the same ZIP code.',
        'hash': hashlib.sha256(raw).hexdigest(), 'bytes': len(raw), 'retrievedAt': now}, indent=2) + '\n')
    print('tdi-agencies.csv', len(raw), 'bytes')

for step in (sys.argv[3].split(',') if len(sys.argv) > 3 else ['overture', 'osm', 'mit']):
    {'overture': fetch_overture, 'osm': fetch_osm, 'mit': fetch_mit, 'nydmv': fetch_nydmv, 'ctdmv': fetch_ctdmv, 'chicago': fetch_chicago, 'tdlr': fetch_tdlr, 'tdi': fetch_tdi, 'counties': fetch_counties}[step]()
