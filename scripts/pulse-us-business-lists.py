"""Build step: named car-service businesses and car dealers for one US state. Reads caches only.
Adapts scripts/pulse-italy-business-lists.py (same output shape, tiers, duplicate merge, publish check). US differences:
  verified     = the place matches a current licence in the state's official register by name and location: repair, body
                 and inspection licences verify repair-type places, dealer licences verify dealers. Licensed businesses with
                 no Overture match are listed from the register itself (name, address, the state's map point). Replaces EU VIES.
  crosschecked = at least 2 independent sources agree on the place, open, confidence >= 0.8 (as Italy)
  unverified   = everything else (shown only in Details mode)
Personal data: owner names are never output; a register name that reads as a person is not published from the register.
Areas come from Census TIGERweb outlines (counties; Connecticut planning regions); official counts from County Business Patterns 2023.
Output: site-next/src/data/pulse-us-auto/business-lists/US-<fips>xxx.json, one per county (+ US-<ST>-counties.json outlines),
then `npm run pulse:publish`. Usage:
  .venv-pulse/bin/python -I scripts/pulse-us-business-lists.py site-next/src/data/pulse-us-auto site-next/pulse/api/v1/hierarchy.json NY|CT"""
import csv, hashlib, io, json, math, re, sys
from collections import Counter, defaultdict
from datetime import date, datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_geo import ComuneLocator

root, hierarchy, ST = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve(), sys.argv[3].upper()
CONFIG = {'NY': {'fips': '36', 'name': 'New York', 'register': 'nydmv-facilities.csv', 'prefix': 'nydmv', 'registerName': 'NY DMV', 'unit': 'county',
                 'hint': 'Matches a current New York DMV licence (repair, body, inspection or dealer) at this address.'},
          'CT': {'fips': '09', 'name': 'Connecticut', 'register': 'ctdmv-licences.csv', 'prefix': 'ctdmv', 'registerName': 'CT DMV', 'unit': 'region',
                 'hint': 'Matches a current Connecticut DMV licence (repairer or dealer) at this address.'},
          'IL': {'fips': '17', 'name': 'Illinois', 'register': 'chicago-licences.csv', 'prefix': 'chicago', 'registerName': 'City of Chicago', 'unit': 'county',
                 'hint': 'Matches a current City of Chicago motor vehicle services or tow truck licence at this address (Chicago only; Illinois has no statewide register).'},
          'TX': {'fips': '48', 'name': 'Texas', 'register': 'tdlr-tow.csv', 'prefix': 'tdlr', 'registerName': 'Texas TDLR', 'unit': 'county',
                 'hint': 'Matches a current Texas TDLR tow company certificate at this address, or a Texas Department of Insurance property & casualty agency licence with the same name in the same ZIP code.'}}[ST]
cache, STATE, FIPS, SCOPE, RELEASE = root / 'cache', f'US-{ST}', CONFIG['fips'], f'us-{ST.lower()}', '2026-11-18.0'
TODAY = date.today()

def load_checked(name):
    ev = json.loads((cache / re.sub(r'\.(json|csv|zip)$', '.evidence.json', name)).read_text())
    raw = (cache / name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != ev['hash']:
        raise SystemExit(f'Evidence mismatch for {name}')
    return raw, ev

ov_raw, ov_ev = load_checked(f'overture-places-{SCOPE}-{RELEASE}.json')
osm_raw, osm_ev = load_checked(sorted(p.name for p in cache.glob(f'osm-car-services-{SCOPE}-*.json') if not p.name.endswith('.evidence.json'))[-1])
dmv_raw, dmv_ev = load_checked(CONFIG['register'])
cty_raw, cty_ev = load_checked(f'tiger-counties-{ST.lower()}.json')
simple_raw, _ = load_checked(f'tiger-counties-{ST.lower()}-simple.json')

nodes = {n['id']: n for n in json.loads(hierarchy.read_text())['nodes']}
counties = {f"US-{f['properties']['GEOID']}": f['geometry'] for f in json.loads(cty_raw)['features']}
if set(counties) != {i for i, n in nodes.items() if n.get('parentId') == STATE and n['level'] == 'admin2' and not n.get('historical')}:
    raise SystemExit(f"TIGERweb counties differ from the {CONFIG['name']} counties in the hierarchy")
loc = ComuneLocator(root, [], shapes=list(counties.items()))

# Overture taxonomy -> NAICS 2017 code of the County Business Patterns row the page shows. Motorcycle repair is not car service.
SERVICE = {'automotive_repair': ('81111', None), 'auto_electrical_repair': ('81111', 'Auto electrician'), 'oil_change_station': ('811191', None),
           'automotive_service': ('811198', None), 'auto_body_shop': ('811121', None), 'auto_restoration_service': ('811121', 'Restoration'),
           'auto_upholstery': ('811121', 'Upholstery'), 'auto_glass_service': ('811122', None), 'car_window_tinting': ('811122', 'Window tinting'),
           'tire_dealer_and_repair': ('441320', None), 'tire_shop': ('441320', None), 'car_wash': ('811192', None), 'auto_detailing': ('811192', 'Detailing'),
           'recreation_vehicle_repair': ('811198', 'RV repair'), 'emissions_inspection': ('811198', 'Inspection'), 'car_inspection': ('811198', 'Inspection'),
           'towing_service': ('488410', None), 'auto_dealer': ('441110', None), 'used_auto_dealer': ('441120', None),
           'insurance_agency': ('524210', None), 'auto_insurance': ('524210', 'Car insurance')}
DEALERS = {'441110', '441120'}
OSM_SERVICE = {('shop', 'car_repair'): '81111', ('craft', 'car_repair'): '81111', ('shop', 'tyres'): '441320', ('amenity', 'car_wash'): '811192',
               ('amenity', 'vehicle_inspection'): '811198'}
cbp = defaultdict(dict)
for o in json.loads((root / 'cbp-auto.json').read_text())['observations']:
    cbp[o['geographyId']][o['metricId'].split(':')[2]] = (o['valueNumeric'], o['label'])
LABEL = {code: next(v[1] for g in cbp.values() for c, v in g.items() if c == code) for code in {c for c, _ in SERVICE.values()}}
# Words every garage name shares; matching needs a distinctive word in common.
GENERIC = {'LLC', 'INC', 'CORP', 'CORPORATION', 'CO', 'COMPANY', 'LTD', 'THE', 'AND', 'OF', 'AUTO', 'AUTOS', 'AUTOMOTIVE', 'REPAIR', 'REPAIRS',
           'SERVICE', 'SERVICES', 'SVC', 'CENTER', 'CENTRE', 'CAR', 'CARS', 'COLLISION', 'BODY', 'SHOP', 'TIRE', 'TIRES', 'GARAGE', 'MOTOR', 'MOTORS',
           'SALES', 'INSPECTION', 'STATION', 'TOWING', 'TOW', 'WASH', 'GLASS', 'NY', 'NEW', 'YORK', 'DBA', 'DEALER', 'USED', 'CT', 'CONNECTICUT',
           'INSURANCE', 'AGENCY', 'AGENCIES', 'ASSOCIATES', 'FINANCIAL', 'BROKERS', 'BROKERAGE', 'GROUP', 'PARTNERS', 'SOLUTIONS', 'TEXAS', 'WRECKER', 'RECOVERY'}
# A register name with none of these words may be a person (sole trader); it is only published when a map source confirms the place.
BUSINESS = re.compile(r'\b(INC|LLC|L L C|CORP|CORPORATION|CO|LTD|LP|LLP|PC|COMPANY|AUTO\w*|MOTOR\w*|GARAGE|SERVICE\w*|SVC|REPAIR\w*|COLLISION|BODY|TIRE\w*|'
                      r'CARS?|SALES|TRUCK\w*|TOW\w*|CENTER|CENTRE|GROUP|ENTERPRISES?|IMPORTS?|DEALER\w*|LEASING|FORD|CHEVROLET|TOYOTA|HONDA|NISSAN|SUBARU|'
                      r'HYUNDAI|KIA|BMW|MERCEDES|AUDI|VOLKSWAGEN|JEEP|DODGE|CHRYSLER|BUICK|GMC|CADILLAC|LEXUS|ACURA|MAZDA|VOLVO|PORSCHE|TESLA|'
                      r'AUTOBODY|PAINT|GLASS|DIESEL|PERFORMANCE|SPEED|CUSTOMS?|MECHANIC\w*|TRANSMISSION\w*|BROS|BROTHERS|SONS|FAMILY)\b')
PHONE_US = re.compile(r'\+1\d{10}')
SKIP_HOSTS = ('facebook.', 'instagram.', 'business.site', 'google.', 'goo.gl', 'linktr.ee', 'wa.me', 'tiktok.', 'youtube.')
NOT_A_SITE = re.compile(r'\.(png|jpe?g|gif|webp|svg|pdf)(\?|$)', re.I)

def norm(s):
    return ' '.join(re.sub(r'[^A-Z0-9 ]', ' ', (s or '').upper().replace("'", '').replace('’', '')).split())
def tokens(name):
    return {t for t in norm(name).split() if len(t) >= 3 and t not in GENERIC}
def names_agree(a, b, streets=(), same_house=False):
    """Distinctive words in common: two or more, the same distinctive name, or one plus the same house number.
    Street words do not count ('767 Bruckner Auto' is not 'Bruckner Express'); one shared word alone is too weak
    ('Astoria Auto Spa' is not 'Astoria Discount Tire'). Checked by hand on 60 random matches."""
    street = set().union(*(norm(s).split() for s in streets)) if streets else set()
    ta, tb = tokens(a) - street, tokens(b) - street
    shared = ta & tb
    return bool(shared) and (len(shared) >= 2 or ta == tb or same_house)
def metres(a, b):
    return math.hypot((a[0] - b[0]) * 111320 * math.cos(math.radians(a[1])), (a[1] - b[1]) * 110540)
def house(street):  # first standalone number: '46 Mechanic St', 'PB285 46 MECHANIC ST' -> '46'
    m = re.search(r'(?:^|\s)(\d+)', street or '')
    return m.group(1) if m else None
def site_of(urls):
    return next((w for w in (urls or []) if not any(h in urlparse(w).netloc for h in SKIP_HOSTS) and not NOT_A_SITE.search(w)), None)
def display(name):  # register names are upper case; legal suffixes stay upper case
    return ' '.join(w if w in {'LLC', 'INC', 'II', 'III', 'USA', 'NY', 'NYC', 'CT', 'BMW', 'GMC'} or '&' in w else w.capitalize() for w in name.split())  # '3RD' -> '3rd', 'R&R' stays
def any_agree(name, f, street, same_house):
    return any(names_agree(name, n, (street, f['street']), same_house) for n in f['names'])

# ---- Official register: one facility per licence (NY facility number; CT licence number), current licences only.
# kind -> plain label; REPAIR_KINDS verify repair-type places, DEALER_KINDS verify dealers.
KIND = {'repair': 'Repair shop', 'body': 'Body repair shop', 'inspection': 'Public inspection station', 'new_dealer': 'New car dealer', 'used_dealer': 'Used car dealer',
        'tire': 'Tire sales or service', 'tow': 'Tow truck', 'insurance': 'Insurance agency (property & casualty)'}
REPAIR_KINDS, DEALER_KINDS = {'repair', 'body', 'inspection', 'tire', 'tow'}, {'new_dealer', 'used_dealer'}
# Register-only listings: one per group a licence covers (suffix, kinds, service code).
GROUPS = [('', {'repair', 'body'}, lambda t: '811121' if 'body' in t else '81111'), (':tire', {'tire'}, lambda t: '441320'),
          (':tow', {'tow'}, lambda t: '488410'), (':dealer', DEALER_KINDS, lambda t: '441110' if 'new_dealer' in t else '441120')]
verify_kinds = lambda code: DEALER_KINDS if code in DEALERS else {'insurance'} if code == '524210' else REPAIR_KINDS
group_of = lambda code: {'441320': ':tire', '488410': ':tow', '441110': ':dealer', '441120': ':dealer'}.get(code, '')
fac, report = {}, Counter()
def add(fid, kind, expires, **f):  # expires None: the register lists current holders only (daily file)
    if expires is not None and expires < TODAY:
        report['registerExpiredLicences'] += 1; return
    rec = fac.setdefault(fid, {'id': fid, 'types': {}, **f})
    for n in f.get('names', []):
        if n not in rec['names']:
            rec['names'].append(n)
    rec['types'][kind] = max(rec['types'].get(kind, ''), expires.isoformat() if expires else 'listed in the current daily file')
if ST == 'NY':  # NY DMV: owner names are compared only, never output
    NY_KIND = {'RS': 'repair', 'RSB': 'body', 'ISP': 'inspection', 'DLN': 'new_dealer', 'DLU': 'used_dealer'}
    for r in csv.DictReader(io.StringIO(dmv_raw.decode('utf-8-sig'), newline='')):
        if r['Business Type'] not in NY_KIND:
            continue
        m, d, y = map(int, r['Expiration Date'].split('/'))
        pt = re.fullmatch(r'POINT \((-?[\d.]+) (-?[\d.]+)\)', r['Georeference'] or '')
        name = f"{r['Facility Name']} {r['Facility Name Overflow']}".strip()
        add(r['Facility #'], NY_KIND[r['Business Type']], date(y, m, d), names=[name], street=r['Facility Street'], county=r['Facility County'],
            personal=norm(name) == norm(f"{r['Owner Name ']} {r['Owner Name Overflow']}") and not re.search(r'\b(INC|LLC|CORP|CORPORATION|LTD|CO|LP|LLP|PC)\b', norm(name)),
            zip=r['Facility Zip Code'], pt=(float(pt[1]), float(pt[2])) if pt else None)
elif ST == 'CT':  # CT DMV: a licence has the holder's name and, where filed, a doing-business-as row with the same number; no owner column
    CT_KIND = {'GENERAL REPAIRER': 'repair', 'NEW DEALER': 'new_dealer', 'USED DEALER': 'used_dealer'}
    for r in csv.DictReader(io.StringIO(dmv_raw.decode('utf-8-sig'), newline='')):
        if r['License Type'] not in CT_KIND or r['State'] != 'CT':
            continue
        pt = re.search(r'POINT \((-?[\d.]+) (-?[\d.]+)\)', r.get('New Georeferenced Column') or '')
        name = re.sub(r'^DBA\s+', '', r['Business Name'].strip())
        m, d, y = map(int, r['License Expiration'].split()[0].split('/'))  # '03/31/2028 12:00:00 AM'
        add(r['License Num'], CT_KIND[r['License Type']], date(y, m, d), names=[name], street=r['Business Address'], county=None,
            zip=r['Zip Code '][:5], pt=(float(pt[1]), float(pt[2])) if pt else None, dba=name if r['DBA Indicator'] == 'DBA' else None)  # 'Zip Code ' has a trailing space in the export
        rec = fac.get(r['License Num'])
        if rec and r['DBA Indicator'] == 'DBA':
            rec['dba'] = name  # the trading name is the one customers see
            if pt and not rec['pt']:
                rec['pt'] = (float(pt[1]), float(pt[2]))
elif ST == 'TX':  # TDLR tow companies; map point = Census geocoder exact match of the site address (cached with evidence)
    geo_raw, _ = load_checked('tdlr-tow-geocoded.csv')
    geo = {r[0]: tuple(map(float, r[5].split(','))) for r in csv.reader(io.StringIO(geo_raw.decode('utf-8', 'replace'))) if len(r) > 5 and r[2] == 'Match' and r[3] == 'Exact'}
    for r in csv.DictReader(io.StringIO(dmv_raw.decode('latin-1'), newline='')):
        cancel = r['CANCEL_EFF_DATE'].split()[0] if r['CANCEL_EFF_DATE'] else ''
        if cancel and date(*(lambda m, d, y: (y, m, d))(*map(int, cancel.split('/')))) <= TODAY:
            report['registerCancelled'] += 1; continue
        if r['SITE_STATE'] != 'TX':
            continue
        names = [n.strip() for n in (r['CUSTOMER_DBA_NAME'], r['CUSTOMER_NAME']) if n.strip()]
        add(r['CERTIFICATE_NUMBER'], 'tow', None, names=names, street=r['SITE_ADDR1'], county=r['SITE_COUNTY'], zip=r['SITE_ZIP_PREFIX'][:5],
            pt=geo.get(r['CERTIFICATE_NUMBER']), dba=names[0])
    # TDI agencies (business entities only, no street address): matched to insurance places by name within the same ZIP code.
    tdi_raw, tdi_ev = load_checked('tdi-agencies.csv')
    tdi_by_zip = defaultdict(list)
    for r in csv.DictReader(io.StringIO(tdi_raw.decode('utf-8-sig'), newline='')):
        if r['expiration_date'] and date.fromisoformat(r['expiration_date'][:10]) >= TODAY and r['state'] == 'TX':
            tdi_by_zip[r['pstl_cd'][:5]].append({'id': r['agency_license_number'], 'name': r['org_name'], 'expires': r['expiration_date'][:10], 'qualification': r['qualification']})
else:  # City of Chicago licences: one facility per account site; activities say what the site does. Legal names can be a person.
    for r in csv.DictReader(io.StringIO(dmv_raw.decode('utf-8-sig'), newline='')):
        act = r['business_activity'] or ''
        kinds = ({'tow'} if r['license_description'] == 'Towing - Tow Truck' else set()) | ({'body'} if re.search(r'Body Work|Spray Booth', act) else set()) \
            | ({'repair'} if re.search(r'Motor Vehicle Repair|Engine Repairs|Oil Change|Car Batteries|Transmission', act) else set()) | ({'tire'} if 'Tires' in act else set())
        if not kinds or not r['latitude']:
            report['registerOtherActivity' if not kinds else 'registerNoLocation'] += 1; continue
        names = [n for n in (r['doing_business_as_name'].strip(), r['legal_name'].strip()) if n]
        for k in kinds:
            add(f"{r['account_number']}-{r['site_number']}", k, date.fromisoformat(r['expiration_date'][:10]), names=names, street=r['address'], county=None,
                zip=r['zip_code'][:5], pt=(float(r['longitude']), float(r['latitude'])), dba=names[0])
if ST != 'NY':
    for rec in fac.values():  # show a name that reads as a business; the DBA row is sometimes the owner's own name
        biz = [n for n in rec['names'] if BUSINESS.search(norm(n))]
        rec['personal'] = not biz
        rec['dba'] = rec['dba'] if rec.get('dba') in biz else (biz[0] if biz else None)
grid, by_zip = defaultdict(list), defaultdict(list)
for f in fac.values():
    by_zip[f['zip']].append(f)
    if f['pt']:
        grid[(int(f['pt'][0] * 100), int(f['pt'][1] * 100))].append(f)

def dmv_match(pt, name, street, postcode, kinds):
    """Licence of a fitting kind with matching names (see names_agree), within 250 m, or at the same ZIP and house number."""
    ok = lambda f: kinds & set(f['types'])
    near = [f for dx in (-1, 0, 1) for dy in (-1, 0, 1) for f in grid.get((int(pt[0] * 100) + dx, int(pt[1] * 100) + dy), ()) if ok(f)]
    num = house(street)
    hits = [f for f in near if metres(pt, f['pt']) <= 250 and any_agree(name, f, street, bool(num) and num == house(f['street']))]
    hits += [f for f in by_zip.get(str(postcode or '')[:5], ()) if ok(f) and num and house(f['street']) == num and any_agree(name, f, street, True) and f not in hits]
    return min(hits, key=lambda f: metres(pt, f['pt']) if f['pt'] else 1e9) if hits else None

osm = defaultdict(list)  # grid of 0.01° cells (about 1 km), so each place is compared only with nearby records
for e in json.loads(osm_raw):
    code = next((OSM_SERVICE[(k, v)] for k, v in e['tags'].items() if (k, v) in OSM_SERVICE), None)
    if code:
        osm[(int(e['lon'] * 100), int(e['lat'] * 100))].append(((e['lon'], e['lat']), code, e['tags'].get('name')))
def on_osm(pt, code, name):
    near = (x for dx in (-1, 0, 1) for dy in (-1, 0, 1) for x in osm.get((int(pt[0] * 100) + dx, int(pt[1] * 100) + dy), ()))
    return any(metres(pt, p) <= 75 and (c == code or code == '811198') and (names_agree(name, n) or (not n and metres(pt, p) <= 30)) for p, c, n in near)

def licence_evidence(f):
    reg = 'Texas Department of Insurance' if f.get('agency') else CONFIG['registerName']
    return {'register': reg, 'facility': f['id'], 'licences': [{'type': KIND[t], 'expires': e} for t, e in sorted(f['types'].items())]}

lists, used = [], set()
for p in json.loads(ov_raw):
    if p['category'] not in SERVICE:
        continue
    code, subtype = SERVICE[p['category']]
    if p['status'] == 'permanently_closed':
        report['excludedClosed'] += 1; continue
    if not p['name']:
        report['excludedNoName'] += 1; continue
    gid = loc.locate(p['lon'], p['lat'])
    if not gid:
        report['outsideState'] += 1; continue
    pt = (p['lon'], p['lat'])
    f = dmv_match(pt, p['name'], p['street'], p['postcode'], verify_kinds(code)) if code != '524210' else None
    if code == '524210' and ST == 'TX':  # same distinctive name (two or more words, or the whole name) and same ZIP; street words do not exist here
        # No street to confirm, so stricter than places: 2+ distinctive words in common, or the same name once legal endings are removed
        # ('Legacy Group Insurance' is not 'Legacy Partners Insurance Agency'). Checked by hand on 40 random matches.
        bare = lambda n: re.sub(r'\b(LLC|L L C|INC|CORP|CORPORATION|CO|LTD|LP|LLP|PC|THE)\b', ' ', norm(n)).split()
        a = next((a for a in tdi_by_zip.get(str(p['postcode'] or '')[:5], ())
                  if len(tokens(p['name']) & tokens(a['name'])) >= 2 or (tokens(p['name']) & tokens(a['name']) and bare(p['name']) == bare(a['name']))), None)
        if a:
            f = {'id': a['id'], 'types': {'insurance': a['expires']}, 'agency': a}
            report['insuranceMatched'] += 1
    if f:
        used.update({(f['id'], group_of(code))} | ({(f['id'], '')} if code not in DEALERS else set()))  # the licence is shown by this place
        if code in DEALERS and 'new_dealer' not in f['types']:
            code = '441120'  # the licence says used-car dealer
        elif code in DEALERS and 'used_dealer' not in f['types']:
            code = '441110'
    datasets = sorted({s['dataset'] for s in (p['sources'] or [])} - {'Overture'})
    osm_hit = on_osm(pt, code, p['name'])
    independent = len(datasets) + osm_hit
    tier = 'verified' if f else 'crosschecked' if independent >= 2 and (p['confidence'] or 0) >= 0.8 else 'unverified'
    report[tier] += 1
    lists.append({'id': p['id'], 'name': p['name'], 'service': code, 'serviceLabel': LABEL[code], 'subtype': subtype,
        'comuneId': gid, 'comune': nodes[gid]['name'], 'address': p['street'], 'postcode': p['postcode'], 'lat': round(p['lat'], 6), 'lon': round(p['lon'], 6),
        'phone': next((ph for ph in (p['phones'] or []) if PHONE_US.fullmatch(ph.replace(' ', ''))), None),
        'website': site_of(p['websites']) or next((w for w in (p['websites'] or []) if not NOT_A_SITE.search(w)), None), 'email': (p['emails'] or [None])[0],
        'tier': tier, 'status': p['status'] or 'unknown', 'confidence': round(p['confidence'] or 0, 2),
        'evidence': {'sources': [{'dataset': s['dataset'], 'license': s['license'], 'recordId': s['record_id'], 'updated': s['update_time']} for s in (p['sources'] or [])],
                     'alsoOnOpenStreetMap': osm_hit, 'vat': None, 'viesName': None, 'viesCheckedAt': None,
                     'licence': licence_evidence(f) if f else None, 'independentSources': independent}})

# Licensed businesses that no Overture place matched: listed from the register, one listing for repair and one for dealing.
# The map point is the portal's geocode of the official address; where the register records a county (NY), the point must fall in
# the county most facilities with that code fall in, otherwise the place is left out rather than pinned in the wrong county.
seen_county = defaultdict(Counter)
for f in fac.values():
    if f['county'] and f['pt'] and (g := loc.locate(*f['pt'])):
        seen_county[f['county']][g] += 1
dmv_county = {c: n.most_common(1)[0][0] for c, n in seen_county.items()}
for f in fac.values():
    for suffix, kinds, code_for in GROUPS:
        if (f['id'], suffix) in used or not (kinds & set(f['types'])):
            continue
        gid = f['pt'] and loc.locate(*f['pt'])
        if not gid:
            report['registerNoLocation'] += 1; continue
        if f['county'] and gid != dmv_county.get(f['county']):
            report['registerCountyMismatch'] += 1; continue
        if f['personal']:
            report['registerPersonalName'] += 1; continue
        code = code_for(f['types'])
        report['registerOnly'] += 1; report['verified'] += 1
        lists.append({'id': f"{CONFIG['prefix']}:{f['id']}{suffix}", 'name': display(f.get('dba') or f['names'][0]), 'service': code, 'serviceLabel': LABEL[code], 'subtype': None,
            'comuneId': gid, 'comune': nodes[gid]['name'], 'address': display(f['street']), 'postcode': f['zip'], 'lat': round(f['pt'][1], 6), 'lon': round(f['pt'][0], 6),
            'phone': None, 'website': None, 'email': None, 'contactsChecked': False, 'tier': 'verified', 'status': 'open', 'confidence': None,
            'evidence': {'sources': [{'dataset': dmv_ev['source'], 'license': dmv_ev['license']}], 'alsoOnOpenStreetMap': False,
                         'vat': None, 'viesName': None, 'viesCheckedAt': None, 'licence': licence_evidence(f), 'independentSources': 1}})

# Merge duplicate records of one place (as Italy): same service, same phone or website within 200 m, or the same DMV licence. Keep the best evidence.
RANK = {'verified': 0, 'crosschecked': 1, 'unverified': 2}
kept, by_key = [], defaultdict(list)  # key -> kept rows carrying it (insertion order), so the first match is found without a full scan
for r in sorted(lists, key=lambda r: (RANK[r['tier']], -(r['confidence'] or 1))):
    lic = r['evidence'].get('licence')
    keys = {k for k in (r['phone'], urlparse(r['website']).netloc.removeprefix('www.') if r['website'] else None, lic and f"dmv:{lic['facility']}") if k}  # per service, see below
    # One DMV licence = one listing per service, even when two map records sit a little apart.
    cands = sorted({id(k): k for key in keys for k in by_key[key]}.values(), key=lambda k: k['_i'])
    dup = next((k for k in cands if k['service'] == r['service']
                and (metres((r['lon'], r['lat']), (k['lon'], k['lat'])) <= 200 or any(x.startswith('dmv:') for x in keys & k['_keys']))), None)
    if dup:
        dup['evidence'].setdefault('mergedRecords', []).append(r['id']); report['mergedDuplicates'] += 1; report[r['tier']] -= 1
    else:
        r['_keys'], r['_i'] = keys, len(kept); kept.append(r)
        for key in keys:
            by_key[key].append(r)
for r in kept:
    r.pop('_keys'); r.pop('_i')
if len({r['id'] for r in kept}) != len(kept):
    raise SystemExit('Duplicate business IDs')

vehicles = json.loads((root / 'us-vehicles.json').read_text())['observations']
dmv_fleet = {o['geographyId']: o['valueNumeric'] for o in vehicles if o['metricId'] == 'NYDMV:REG:TOTAL'} if ST == 'NY' else {}
fleet = dmv_fleet or {o['geographyId']: o['valueNumeric'] for o in vehicles if o['metricId'] == 'ACS5:B25046:E001'}
codes = sorted(LABEL)
kept.sort(key=lambda r: (RANK[r['tier']], norm(r['name'])))
generated = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
out_dir = root / 'business-lists'
out_dir.mkdir(parents=True, exist_ok=True)
for old in out_dir.glob(f'US-{FIPS}???.json'):
    old.unlink()  # this state's files are rebuilt below; other states' files are untouched; a county with no places gets no file
AREA = {'unit': CONFIG['unit'], 'mechanic': '81111', 'fleetLabel': 'Registered vehicles' if dmv_fleet else 'Vehicles kept by households', 'fleetNoun': 'vehicles',
        'fleetSource': 'NY DMV register (current registrations)' if dmv_fleet else 'Census ACS 2020–2024, official survey estimate',
        'registerLabel': 'businesses with paid staff (Census, 2023)', 'outlines': f'/pulse/api/v1/business-lists/{STATE}-counties.json',
        'zips': f'/pulse/api/v1/business-lists/{STATE}-zips.json', 'basemap': f'us-{ST.lower()}',  # finder: ZIP search + self-hosted street map
        'verifiedHint': CONFIG['hint']}
SOURCES = [
    {'name': ov_ev['source'], 'release': ov_ev['release'], 'license': ov_ev['license'], 'attribution': ov_ev['attribution'], 'url': ov_ev['docsUrl'], 'hash': ov_ev['hash']},
    {'name': dmv_ev['source'], 'use': 'verified tier: current licences only; personal names not published', 'license': dmv_ev['license'], 'url': dmv_ev['datasetUrl'], 'hash': dmv_ev['hash']},
    {'name': osm_ev['source'], 'use': 'corroboration only, records not copied', 'license': osm_ev['license'], 'attribution': osm_ev['attribution'], 'hash': osm_ev['hash']},
    {'name': cty_ev['source'], 'use': 'county of each place, map outlines', 'license': cty_ev['license'], 'hash': cty_ev['hash']},
    {'name': 'Census County Business Patterns 2023 (counts)', 'use': 'businesses with paid staff per service, for coverage', 'license': 'Public domain'}]
if ST == 'TX':
    SOURCES[2:2] = [{'name': tdi_ev['source'], 'use': 'verified tier for insurance agencies: same name and ZIP code; business entities only', 'license': tdi_ev['license'], 'url': tdi_ev['datasetUrl'], 'hash': tdi_ev['hash']},
                    {'name': 'U.S. Census Bureau Geocoder', 'use': 'map point of tow companies listed from the register (exact address matches only)', 'license': 'Public domain', 'url': 'https://geocoding.geo.census.gov/geocoder/'}]
per_county = {}
for gid in sorted(counties):  # one file per county, as Italy has one per province; a state view merges them
    rows = [r for r in kept if r['comuneId'] == gid]
    if not rows:
        continue
    (out_dir / f'{gid}.json').write_text(json.dumps({
        'provinceId': gid, 'province': nodes[gid]['name'], 'generatedAt': generated,
        'note': 'Places (sites) are not the same unit as businesses counted by the Census: one business can run several sites, and Census counts only businesses with paid staff.'
                + (f" {dmv_ev['disclaimer']}" if dmv_ev.get('disclaimer') else ''),  # wording the register's terms require
        'area': AREA, 'sources': SOURCES,
        'coverage': {c: {'listed': sum(r['service'] == c for r in rows), 'verified': sum(r['service'] == c and r['tier'] == 'verified' for r in rows),
                         'crosschecked': sum(r['service'] == c and r['tier'] == 'crosschecked' for r in rows), 'registeredBusinesses': cbp[gid].get(c, (None,))[0]} for c in codes},
        'comuni': [{'comuneId': gid, 'comune': nodes[gid]['name'], 'cars': fleet.get(gid),
                    'places': dict(Counter(r['service'] for r in rows if r['tier'] != 'unverified'))}],
        'businesses': rows}, ensure_ascii=False, separators=(',', ':')) + '\n')
    per_county[gid] = len(rows)
# ZIP search for the finder: Census 2024 ZCTA internal points inside this state's counties (no lookup service, nothing sent).
import zipfile
zraw, _ = load_checked('gaz-zcta-2024.zip')
zf = zipfile.ZipFile(io.BytesIO(zraw))
zips = {}
for line in zf.read(zf.namelist()[0]).decode('latin-1').splitlines()[1:]:
    c = line.split('\t')
    lat, lon = float(c[5]), float(c[6].strip())
    g = loc.locate(lon, lat)
    if g:
        zips[c[0]] = [round(lat, 5), round(lon, 5), g]
(out_dir / f'{STATE}-zips.json').write_text(json.dumps(zips, separators=(',', ':')) + '\n')
outline = json.loads(simple_raw)
for f in outline['features']:
    f['properties'] = {'geographyId': f"US-{f['properties']['GEOID']}", 'NAME': f['properties']['NAME']}
(out_dir / f'{STATE}-counties.json').write_text(json.dumps(outline, separators=(',', ':')) + '\n')
summary = {'listed': len(kept), 'verified': sum(r['tier'] == 'verified' for r in kept), 'crosschecked': sum(r['tier'] == 'crosschecked' for r in kept),
           'zipCodes': len(zips), 'registerCurrentLicences': len(fac), 'registerMatchedToOverture': len(used), 'countyFiles': len(per_county), 'report': dict(report)}
ck = root / 'business-lists-checkpoint.json'
state = {k: v for k, v in (json.loads(ck.read_text()) if ck.exists() else {}).items() if k.startswith('US-')}
(ck).write_text(json.dumps({'generatedAt': generated, **state, STATE: summary}, indent=2) + '\n')
print(json.dumps({'report': dict(report), STATE: summary}))
