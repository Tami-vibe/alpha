"""Car service, dealer, towing and insurance establishments for every US county, state and the nation
(Census County Business Patterns 2023, NAICS 2017). Adapts pulse-italy-cciaa-ateco6.py (evidence check, row shape, sidecar).
Reads the cached official ZIPs only; never downloads.
Gates: CBP drops cells under 3 establishments, so each parent minus its published children (counties + statewide 999 -> state,
states -> nation, sub-industries -> 8111) must be between 0 and 2 x the dropped cells; 8111 = its six sub-industries in every
geography; the all-industries county total equals the value already published from the Census API (independent channel).
A county with no row for an industry has fewer than 3 or no employer establishments (not published): no row is written, nothing is estimated.
Usage: python3 -I scripts/pulse-us-cbp-auto.py site-next/src/data/pulse-us-auto site-next/pulse/api/v1/hierarchy.json [auto|hotel|restaurant|food]
Industry sets: auto (default), hotel (accommodation), restaurant (NAICS 722), food (food stores 445 + makers 311, 3121);
each writes cbp-{set}.json; same gates."""
import csv, hashlib, io, json, sys, zipfile
from collections import defaultdict
from pathlib import Path

root, hierarchy = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
SECTOR = sys.argv[3] if len(sys.argv) > 3 else 'auto'
AUTO_CODES = {  # file code -> (label, meaning)
    '8111//': ('Car repair & maintenance, all types', 'All automotive repair and maintenance establishments (NAICS 8111).'),
    '81111/': ('Mechanics & electrical repair', 'General repair plus exhaust, transmission and other mechanical or electrical repair (NAICS 81111).'),
    '811121': ('Body, paint & interior shops', 'Collision, body, paint and interior repair (NAICS 811121).'),
    '811122': ('Car glass shops', 'Automotive glass replacement (NAICS 811122).'),
    '811191': ('Oil change & lube shops', 'Oil change and lubrication shops (NAICS 811191).'),
    '811192': ('Car washes', 'Car washes (NAICS 811192).'),
    '811198': ('Other car repair', 'All other automotive repair and maintenance, e.g. rustproofing, tire repair (NAICS 811198).'),
    '441110': ('New car dealers', 'New car dealers, which often also sell used cars (NAICS 441110).'),
    '441120': ('Used car dealers', 'Used car dealers (NAICS 441120).'),
    '441320': ('Tire dealers', 'Tire dealers, including shops that also repair tires (NAICS 441320).'),
    '488410': ('Towing companies', 'Motor vehicle towing (NAICS 488410).'),
    '524210': ('Insurance agencies & brokers', 'Insurance agencies and brokerages, all lines of insurance, not only car insurance (NAICS 524210).'),
}
HOTEL_CODES = {  # NAICS 2017 721 accommodation
    '721///': ('Lodging businesses, all types', 'Accommodation, all types: hotels, motels, B&Bs, RV parks, camps and rooming houses (NAICS 721).'),
    '7211//': ('Hotels, motels & other lodging, all types', 'Traveler accommodation, all types (NAICS 7211).'),
    '721110': ('Hotels & motels', 'Hotels (except casino hotels) and motels (NAICS 721110).'),
    '721120': ('Casino hotels', 'Hotels with a casino on site (NAICS 721120).'),
    '721191': ('Bed & breakfast inns', 'Bed-and-breakfast inns (NAICS 721191).'),
    '721199': ('Other lodging', 'Other traveler accommodation, such as cabins, cottages and hostels (NAICS 721199).'),
    '7212//': ('RV parks & camps', 'RV parks, campgrounds and recreational camps (NAICS 7212).'),
    '7213//': ('Rooming & boarding houses', 'Rooming and boarding houses, dormitories and workers camps (NAICS 7213).'),
}
RESTAURANT_CODES = {  # NAICS 2017 722 food services and drinking places
    '722///': ('Restaurants, bars & food service, all types', 'Food services and drinking places, all types (NAICS 722).'),
    '7225//': ('Restaurants, cafés & fast food', 'Restaurants and other eating places (NAICS 7225).'),
    '722511': ('Sit-down restaurants', 'Full-service restaurants: you order at the table and pay after eating (NAICS 722511).'),
    '722513': ('Fast food & takeout', 'Limited-service restaurants: you order and pay at the counter (NAICS 722513).'),
    '722514': ('Cafeterias & buffets', 'Cafeterias, grill buffets and buffets (NAICS 722514).'),
    '722515': ('Coffee shops & snack bars', 'Snack and non-alcoholic beverage bars, such as coffee, juice, ice cream and donut shops (NAICS 722515).'),
    '7224//': ('Bars & pubs', 'Drinking places (alcoholic beverages) (NAICS 7224).'),
    '7223//': ('Caterers, food trucks & contract food', 'Special food services, all types (NAICS 7223).'),
    '722310': ('Contract food services', 'Food service contractors, e.g. company, school or hospital cafeterias run by a contractor (NAICS 722310).'),
    '722320': ('Caterers', 'Caterers (NAICS 722320).'),
    '722330': ('Food trucks & carts', 'Mobile food services (NAICS 722330).'),
}
FOOD_CODES = {  # NAICS 2017: stores that sell food and drink to take home, and the makers
    '445///': ('Food & drink stores, all types', 'Food and beverage stores, all types (NAICS 445).'),
    '4451//': ('Grocery & convenience stores', 'Grocery stores, all types (NAICS 4451).'),
    '445110': ('Supermarkets & grocery stores', 'Supermarkets and other grocery stores, except convenience stores (NAICS 445110).'),
    '445120': ('Convenience stores', 'Convenience stores without fuel (NAICS 445120). Gas stations with a shop are counted under gas stations.'),
    '4452//': ('Specialty food stores', 'Specialty food stores: butchers, fish, produce, bakeries, candy and others (NAICS 4452).'),
    '4453//': ('Beer, wine & liquor stores', 'Beer, wine and liquor stores (NAICS 4453).'),
    '311///': ('Food makers', 'Food manufacturing (NAICS 311), including bakeries that mainly sell their own baked goods.'),
    '3121//': ('Drink makers', 'Beverage manufacturing: soft drinks, water, breweries, wineries, distilleries (NAICS 3121).'),
}
# parent -> its published sub-industries (the gate: parent minus children within the CBP disclosure bound)
PARENTS = {'auto': {'8111//': ['81111/', '811121', '811122', '811191', '811192', '811198']},
           'hotel': {'721///': ['7211//', '7212//', '7213//'], '7211//': ['721110', '721120', '721191', '721199']},
           'restaurant': {'722///': ['7223//', '7224//', '7225//'], '7225//': ['722511', '722513', '722514', '722515'], '7223//': ['722310', '722320', '722330']},
           'food': {'445///': ['4451//', '4452//', '4453//'], '4451//': ['445110', '445120']}}[SECTOR]
CODES = {'auto': AUTO_CODES, 'hotel': HOTEL_CODES, 'restaurant': RESTAURANT_CODES, 'food': FOOD_CODES}[SECTOR]

def table(scope):
    ev = json.loads((root / 'cache' / f'cbp23{scope}.evidence.json').read_text())
    raw = (root / 'cache' / f'cbp23{scope}.zip').read_bytes()
    if hashlib.sha256(raw).hexdigest() != ev['hash']:
        raise SystemExit(f'CBP {scope} cache evidence mismatch')
    zf = zipfile.ZipFile(io.BytesIO(raw))
    rows = csv.DictReader(io.StringIO(zf.read(zf.namelist()[0]).decode('latin-1'), newline=''))
    return ev, rows

est = defaultdict(dict)  # code -> {geo key: establishments}; keys: 'US', 'ss', 'sssccc'
all_industries = {}
ev = {}
for scope in ('us', 'st', 'co'):
    ev[scope], rows = table(scope)
    for r in rows:
        if r.get('lfo', '-') != '-':
            continue  # legal-form breakdowns; the total row is lfo '-'
        key = 'US' if scope == 'us' else r['fipstate'] if scope == 'st' else r['fipstate'] + r['fipscty']
        if r['naics'] == '------' and scope == 'co':
            all_industries[key] = int(r['est'])
        if r['naics'] in CODES:
            if key in est[r['naics']]:
                raise SystemExit(f'Duplicate {scope} row {key} {r["naics"]}')
            est[r['naics']][key] = int(r['est'])

# Since 2017, CBP drops cells with fewer than 3 establishments; they still count in higher totals. So every
# parent minus its published children must lie in [0, 2 x number of dropped children]. Gaps are recorded, never filled.
STATES = {r['fipstate'] for r in table('st')[1] if r['naics'] == '------' and r['lfo'] == '-'}
COUNTIES = {}  # state -> county codes that have any establishment at all (the all-industries row)
for k in all_industries:
    COUNTIES.setdefault(k[:2], set()).add(k)
gaps = defaultdict(dict)
def bounded(where, parent, children, possible):
    dropped = possible - len(children)
    diff = parent - sum(children)
    if not 0 <= diff <= 2 * dropped:
        raise SystemExit(f'{where}: parent {parent}, published children {sum(children)}, {dropped} dropped cells')
    return diff
for code, vals in est.items():
    states = [v for k, v in vals.items() if len(k) == 2 and k != 'US']
    gaps[code.rstrip('/')]['US'] = bounded(f'{code} national', vals['US'], states, len(STATES))
    for s in STATES:
        if s not in vals:
            continue
        counties = [v for k, v in vals.items() if len(k) == 5 and k[:2] == s]
        gaps[code.rstrip('/')][s] = bounded(f'{code} state {s}', vals[s], counties, len(COUNTIES.get(s, ())))
for parent, children in PARENTS.items():
    for key in est[parent]:
        subs = [est[c][key] for c in children if key in est[c]]
        bounded(f'{parent} in {key}', est[parent][key], subs, len(children))
national_gaps = {c: g['US'] for c, g in gaps.items() if g['US']}
unpublished_in_states = {c: sum(v for k, v in g.items() if k != 'US') for c, g in gaps.items()}
nodes = [n for n in json.loads(hierarchy.read_text())['nodes'] if n.get('countryCode') == 'US' or n['id'] == 'US']
by_key = {'US': next(n for n in nodes if n['id'] == 'US')}
by_key.update({n['geoid']: n for n in nodes if n['level'] in ('admin1', 'admin2') and n.get('geoid') and not n.get('historical')})
api_check = [(k, v) for k, v in all_industries.items() if k == '48201']
for k, v in api_check:  # Harris County, TX: value previously published from api.census.gov/data/2023/cbp
    if v != 111215:
        raise SystemExit(f'All-industries {k} differs from the API value: {v}')

statewide, unplaced, out = defaultdict(int), defaultdict(int), []
for code, vals in sorted(est.items()):
    clean = code.rstrip('/')
    label, meaning = CODES[code]
    for key, value in sorted(vals.items()):
        if len(key) == 5 and key.endswith('999'):
            statewide[clean] += value  # statewide establishments: in the state total, not in any county
            continue
        node = by_key.get(key)
        if not node:
            unplaced[f'{key}:{clean}'] += value
            continue
        scope = 'us' if key == 'US' else 'st' if len(key) == 2 else 'co'
        e = ev[scope]
        level = 'country' if key == 'US' else node['level']
        metric = f'CBP:NAICS2017:{clean}:ESTAB:EMPSZES001:LFO001'
        out.append({
            'id': f'{metric}:{key}:2023', 'metricId': metric, 'datasetId': 'CBP', 'label': label, 'value': str(value), 'valueNumeric': value,
            'geographyId': node['id'], **({} if key == 'US' else {'geoid': key}), 'level': level, 'sector': SECTOR, 'date': '2023', 'year': 2023,
            'unit': 'establishments', 'source': 'Census County Business Patterns', 'sourceUrl': e['sourceUrl'], 'sourceHash': e['hash'],
            'retrievedAt': e['retrievedAt'], 'publicationDate': e['publicationDate'], 'publicationDateSource': e['publicationDateSource'],
            'license': e['license'], 'status': 'actual', 'statusBasis': 'Published CBP employer-establishment count; reconciled county → state → nation.',
            'methodology': 'CBP 2023 flat file; NAICS 2017; all establishment sizes and legal forms.', 'note': meaning + ' Employer businesses only: owners working alone are not counted.',
            'statisticalDefinition': meaning, 'provenance': 'official-census', 'cadence': 'year', 'partial': False, 'comparisonEligible': False,
            'suppressionStatus': 'not-suppressed', 'qualityFlag': None,
            'industry': {'code': clean, 'vintage': '2017', 'classification': 'NAICS', 'sector': label, 'dimensions': {'EMPSZES': '001', 'LFO': '001'}},
        })
if unplaced:
    raise SystemExit(f'Geographies not in the hierarchy: {dict(unplaced)}')
if len({o['id'] for o in out}) != len(out):
    raise SystemExit('Duplicate observation IDs')
(root / f'cbp-{SECTOR}.json').write_text(json.dumps({'observations': out}, separators=(',', ':')) + '\n')
summary = {'observations': len(out), 'national': {c.rstrip('/'): v['US'] for c, v in est.items()},
           'countiesWithParent': {p: sum(1 for k in est[p] if len(k) == 5 and not k.endswith('999')) for p in PARENTS}, 'statewideNotInCounties': dict(statewide), 'nationalMinusSumOfStates': national_gaps, 'stateMinusPublishedCounties': unpublished_in_states}
(root / f'cbp-{SECTOR}-checkpoint.json').write_text(json.dumps({**summary, 'source': 'CBP 2023', 'hashes': {s: e['hash'] for s, e in ev.items()}, 'completed': True}, indent=2) + '\n')
print(json.dumps(summary))
