"""Build step: named car-service businesses per province (Liguria pilot). Reads caches only.
Primary records: Overture Maps Places (permissive licences). Corroboration only (never copied in):
OpenStreetMap (ODbL, share-alike) and the MIT 2019 list of authorised inspection workshops (CC-BY-4.0).
Tiers:  verified     = VAT number published on the business's own website is active in EU VIES and the
                       registered name matches the business name
        crosschecked = at least 2 independent sources agree on the place, open, confidence >= 0.8
        unverified   = everything else (shown only in Details mode)
Output: site-next/src/data/pulse-italy/business-lists/<province>.json (then `npm run pulse:publish`)
Usage: PULSE_SCOPE=liguria|italy python3 scripts/pulse-italy-business-lists.py site-next/src/data/pulse-italy"""
import csv, hashlib, io, json, math, os, re, sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_geo import ComuneLocator, fold, scope_provinces

root = Path(sys.argv[1]).resolve()
cache = root / 'cache'
SCOPE = os.environ.get('PULSE_SCOPE', 'liguria')
PROVINCES = {code: f'IT-PROV-{code}' for code in scope_provinces(root, SCOPE)}

def load_checked(name):
    ev = json.loads((cache / name.replace('.json', '.evidence.json').replace('.csv', '.evidence.json')).read_text())
    raw = (cache / name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != ev['hash']:
        raise SystemExit(f'Evidence mismatch for {name}')
    return raw, ev

ov_raw, ov_ev = load_checked(f'overture-places-{SCOPE}-2026-11-18.0.json')
osm_name = sorted(p.name for p in cache.glob(f'osm-car-services-{SCOPE}-*.json') if not p.name.endswith('.evidence.json'))[-1]
osm_raw, osm_ev = load_checked(osm_name)
mit_raw, mit_ev = load_checked('mit-officine-autorizzate-2019.csv')
ver_path = cache / f'business-verification-{SCOPE}.json'
verification = json.loads(ver_path.read_text()) if ver_path.exists() else {'sites': {}, 'vies': {}}

SERVICE = {  # Overture taxonomy -> ATECO 2025 subcategory used by the Chamber of Commerce counts
    'automotive_repair': ('953110', None), 'auto_electrical_repair': ('953110', 'Auto electrician'), 'oil_change_station': ('953110', 'Oil change'),
    'automotive_service': ('953199', None), 'auto_body_shop': ('953120', None), 'auto_glass_service': ('953120', 'Car glass'),
    'auto_restoration_service': ('953120', 'Restoration'), 'auto_upholstery': ('953120', 'Upholstery'), 'car_window_tinting': ('953120', 'Window tinting'),
    'tire_dealer_and_repair': ('953130', None), 'tire_shop': ('953130', None), 'car_wash': ('953191', None), 'auto_detailing': ('953191', 'Detailing'),
    'recreation_vehicle_repair': ('953192', None), 'motorcycle_repair': ('953200', None),
    'emissions_inspection': ('712022', None), 'car_inspection': ('712022', None), 'towing_service': ('522160', None)}
LABEL = {'953110': 'Mechanics & electrical repair', '953120': 'Body shops & car glass', '953130': 'Tyre shops', '953191': 'Car wash & detailing',
         '953192': 'Camper & caravan repair', '953199': 'Other car repair', '953200': 'Motorcycle repair', '712022': 'Vehicle inspection centres', '522160': 'Towing & roadside assistance'}
OSM_SERVICE = {('shop', 'car_repair'): '953110', ('craft', 'car_repair'): '953110', ('shop', 'tyres'): '953130', ('amenity', 'car_wash'): '953191',
               ('shop', 'motorcycle_repair'): '953200', ('amenity', 'vehicle_inspection'): '712022'}
# Names that plainly describe another trade: excluded from car-service lists (counted in the build report).
NOT_AUTO = re.compile(r'ELETTRODOMESTIC|COMPUTER|INFORMATIC|CELLULAR|SMARTPHONE|TELEFONI|LAVANDERIA|SARTORIA|OROLOG|CALZOLAI|CICLI\b|BICI', re.I)
# Building trades that Overture files under auto_electrical_repair & co. (home electricians, plumbers, antenna fitters).
# Excluded only when the name has no car word, so 'Automobili' or 'Autolavaggio Giardino' stay. Counted in the report.
OTHER_TRADE = re.compile(r'IMPIANTI ELETTRICI|ELETTRICISTA|ANTENNIST|TERMOIDRAUL|IDRAULIC|CALDAI|RISCALDAMENT|CONDIZIONAMENT|FOTOVOLTAIC|\bEDIL|SERRAMENT|INFISSI|FERRAMENTA|\bMOBILI\b|ARREDAMENT|DOMOTICA|TINTEGGIAT', re.I)
CAR_WORD = re.compile(r'AUTO|\bCAR\b|MOTO|OFFICINA|CARROZZ|GOMM|PNEUMAT|VEICOL|TRUCK|CAMPER|REVISION|LAVAGGIO|CAR ?WASH|TYRE|TIRE|SOCCORSO STRADALE|CARRO ATTREZZI', re.I)
LEGAL = {'SRL', 'SRLS', 'SNC', 'SAS', 'SPA', 'S', 'R', 'L', 'C', 'DI', 'DEL', 'DELLA', 'E', 'F', 'LLI', 'FLLI', 'FRATELLI', 'SOCIETA', 'SOC', 'COOP', 'IT', 'ITALIA', 'AUTO', 'AUTOFFICINA', 'OFFICINA', 'CARROZZERIA', 'GOMME', 'GOMMISTA', 'SERVICE', 'SERVIZI', 'CENTRO'}
PHONE_IT = re.compile(r'\+39\d{6,11}')  # Italian numbering plan length; malformed numbers are not shown
SKIP_HOSTS = ('facebook.', 'instagram.', 'business.site', 'google.', 'goo.gl', 'linktr.ee', 'wa.me', 'tiktok.', 'youtube.')

NOT_A_SITE = re.compile(r'\.(png|jpe?g|gif|webp|svg|pdf)(\?|$)', re.I)  # image/document links are not business websites

def site_of(urls):
    return next((w for w in (urls or []) if not any(h in urlparse(w).netloc for h in SKIP_HOSTS) and not NOT_A_SITE.search(w)), None)

def tokens(name):
    return {t for t in fold(name or '').split() if len(t) >= 3 and t not in LEGAL}

def names_agree(a, b):
    ta, tb = tokens(a), tokens(b)
    return bool(ta and tb and (ta & tb))

def metres(a, b):
    dx = (a[0] - b[0]) * 111320 * math.cos(math.radians(a[1])); dy = (a[1] - b[1]) * 110540
    return math.hypot(dx, dy)

geo = json.loads((root / 'geographies.json').read_text())
node = {n['id']: n for n in geo['nodes']}
loc = ComuneLocator(root, list(PROVINCES))

# Corroborating sources, indexed by service family.
osm = []
for e in json.loads(osm_raw):
    code = next((OSM_SERVICE[(k, v)] for k, v in e['tags'].items() if (k, v) in OSM_SERVICE), None)
    if code:
        osm.append(((e['lon'], e['lat']), code, e['tags'].get('name')))
mit = []
for r in csv.DictReader(io.StringIO(mit_raw.decode('utf-8', 'replace'))):
    if (SCOPE == 'italy' or r['regione'].strip().lower() == 'liguria') and r['lat'] and r['lon']:
        mit.append(((float(r['lon']), float(r['lat'])), '712022', r['denominazione']))

def corroborated(pt, code, name, pool, radius):
    return any(metres(pt, p) <= radius and (c == code or code == '953199') and (names_agree(name, n) or (not n and metres(pt, p) <= 30)) for p, c, n in pool)

report = Counter()
lists = defaultdict(list)
for p in json.loads(ov_raw):
    code, subtype = SERVICE[p['category']]
    if p['status'] == 'permanently_closed':
        report['excludedClosed'] += 1; continue
    if NOT_AUTO.search(p['name'] or '') or (OTHER_TRADE.search(p['name'] or '') and not CAR_WORD.search(p['name'] or '')):
        report['excludedOtherTrade'] += 1; continue
    if not p['name']:
        report['excludedNoName'] += 1; continue
    gid = loc.locate(p['lon'], p['lat'])
    if not gid:
        report['outsideScope'] += 1; continue
    pid = node[gid]['parentId']
    pt = (p['lon'], p['lat'])
    # Overture lists its own conflated record as a source; only external datasets count as independent.
    datasets = sorted({s['dataset'] for s in (p['sources'] or [])} - {'Overture'})
    on_osm = corroborated(pt, code, p['name'], osm, 75)
    on_mit = code == '712022' and corroborated(pt, code, p['name'], mit, 120)
    website = site_of(p['websites'])
    site = verification['sites'].get(website) if website else None
    vat = site.get('vat') if site else None
    v = verification['vies'].get(vat) if vat else None
    vat_verified = bool(v and v.get('valid') and names_agree(p['name'], v.get('name')))
    independent = len(datasets) + on_osm + on_mit
    site_dead = bool(site) and not str(site.get('http', '')).startswith(('2', '3'))
    tier = 'verified' if vat_verified else 'crosschecked' if independent >= 2 and (p['confidence'] or 0) >= 0.8 and not site_dead else 'unverified'
    report[tier] += 1
    lists[pid].append({
        'id': p['id'], 'name': p['name'], 'service': code, 'serviceLabel': LABEL[code], 'subtype': subtype,
        'comuneId': gid, 'comune': node[gid]['name'], 'address': p['street'], 'postcode': p['postcode'],
        'lat': round(p['lat'], 6), 'lon': round(p['lon'], 6),
        'phone': next((ph for ph in (p['phones'] or []) if PHONE_IT.fullmatch(ph.replace(' ', ''))), None), 'website': website or next((w for w in (p['websites'] or []) if not NOT_A_SITE.search(w)), None), 'email': (p['emails'] or [None])[0],
        'tier': tier, 'status': p['status'] or 'unknown', 'confidence': round(p['confidence'] or 0, 2),
        'evidence': {
            'sources': [{'dataset': s['dataset'], 'license': s['license'], 'recordId': s['record_id'], 'updated': s['update_time']} for s in (p['sources'] or [])],
            'alsoOnOpenStreetMap': on_osm, 'onMitInspectionList2019': on_mit,
            'vat': vat if vat_verified else None, 'viesName': v.get('name') if vat_verified else None,
            'viesCheckedAt': v.get('requestDate') if vat_verified else None, 'websiteCheckedAt': site.get('checkedAt') if site else None,
            'websiteHttp': site.get('http') if site else None, 'independentSources': independent}})

# Merge duplicate records of one place: same service, same phone or website, within 200 m. Keep the best evidence.
RANK = {'verified': 0, 'crosschecked': 1, 'unverified': 2}
def addr_key(a):  # 'Via Aurelia, 85' == 'VIA AURELIA 85'
    return ' '.join(re.sub(r'[^A-Z0-9 ]', ' ', fold(a or '')).split())
for pid, rows in lists.items():
    kept = []
    for r in sorted(rows, key=lambda r: (RANK[r['tier']], -r['confidence'])):
        keys = {k for k in (r['phone'], (urlparse(r['website']).netloc.removeprefix('www.') if r['website'] else None)) if k}
        dup = next((k for k in kept if k['service'] == r['service'] and keys & k['_keys'] and (metres((r['lon'], r['lat']), (k['lon'], k['lat'])) <= 200
                    or (r['comuneId'] == k['comuneId'] and addr_key(r['address']) and addr_key(r['address']) == addr_key(k['address'])))), None)
        if dup:
            dup['evidence'].setdefault('mergedRecords', []).append(r['id']); report['mergedDuplicates'] += 1; report[r['tier']] -= 1
        else:
            r['_keys'] = keys; kept.append(r)
    for r in kept:
        r.pop('_keys')
    lists[pid] = kept

register = defaultdict(dict)
for o in json.loads((root / 'cciaa-ateco6.json').read_text())['observations']:
    if o['geographyId'] in PROVINCES.values():
        register[o['geographyId']][o['metricId'].split(':')[-1]] = o['valueNumeric']

# Per-comune demand (official ACI fleet) next to listed supply, for the opportunity view.
fleet = defaultdict(dict)
for o in json.loads((root / 'aci-parco.json').read_text())['observations']:
    if o['level'] == 'admin3':
        fleet[o['geographyId']][o['metricId'].split(':')[-1]] = o['valueNumeric']

out_dir = root / 'business-lists'  # published by `npm run pulse:publish` after a structural check (publish.ts)
out_dir.mkdir(parents=True, exist_ok=True)
generated = datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
summary = {}
for pid, rows in sorted(lists.items()):
    rows.sort(key=lambda r: ({'verified': 0, 'crosschecked': 1, 'unverified': 2}[r['tier']], fold(r['name'])))
    coverage = {code: {'listed': sum(1 for r in rows if r['service'] == code),
                       'verified': sum(1 for r in rows if r['service'] == code and r['tier'] == 'verified'),
                       'crosschecked': sum(1 for r in rows if r['service'] == code and r['tier'] == 'crosschecked'),
                       'registeredBusinesses': register[pid].get(code)} for code in LABEL}
    (out_dir / f'{pid}.json').write_text(json.dumps({
        'provinceId': pid, 'province': node[pid]['name'], 'generatedAt': generated,
        'note': 'Places (sites) are not the same unit as registered businesses: one business can run several sites, and some businesses have no listed site.',
        'sources': [
            {'name': ov_ev['source'], 'release': ov_ev['release'], 'license': ov_ev['license'], 'attribution': ov_ev['attribution'], 'url': ov_ev['docsUrl'], 'hash': ov_ev['hash']},
            {'name': 'EU VIES (VAT Information Exchange System)', 'use': 'confirms the VAT number published on the business website is active', 'url': 'https://ec.europa.eu/taxation_customs/vies/'},
            {'name': osm_ev['source'], 'use': 'corroboration only, records not copied', 'license': osm_ev['license'], 'attribution': osm_ev['attribution'], 'hash': osm_ev['hash']},
            {'name': mit_ev['source'], 'use': 'corroboration only (31/12/2019 snapshot)', 'license': mit_ev['license'], 'url': mit_ev['datasetUrl'], 'hash': mit_ev['hash']},
            {'name': 'Registro Imprese / Camera di Commercio (counts)', 'use': 'registered businesses per service, for coverage', 'license': 'CC-BY-4.0'}],
        'coverage': coverage,
        'comuni': [{'comuneId': c['id'], 'comune': c['name'], 'cars': fleet[c['id']].get('AUTOVETTURE'), 'motorcycles': fleet[c['id']].get('MOTOCICLI'),
                    'places': dict(Counter(r['service'] for r in rows if r['comuneId'] == c['id'] and r['tier'] != 'unverified'))}
                   for c in geo['nodes'] if c.get('parentId') == pid and c['level'] == 'admin3' and not c.get('historical')],
        'businesses': rows}, ensure_ascii=False, separators=(',', ':')) + '\n')
    summary[pid] = {'listed': len(rows), 'verified': sum(r['tier'] == 'verified' for r in rows), 'crosschecked': sum(r['tier'] == 'crosschecked' for r in rows)}
(root / 'business-lists-checkpoint.json').write_text(json.dumps({'generatedAt': generated, 'report': dict(report), 'provinces': summary}, indent=2) + '\n')
print(json.dumps({'report': dict(report), 'provinces': summary}))
