"""ISTAT accommodation capacity 2025 (establishments, bed-places, hotel rooms) for every comune, province, region and Italy.
Adapts pulse-italy-istat-incidenti.py (evidence check, observation shape, sidecar). Reads the cached SDMX CSV only.
Source: IT1,122_54_DF_DCSC_TUR_1 (Capacity of collective accommodation establishments by type of accommodation, municipal data).
Areas: comuni by ISTAT code; regions/provinces by NUTS code; ISTAT 'IT1xx' codes = the province with that ISTAT code;
Sardinia is published on its pre-2025 provinces (ITG25-28, IT111), which map to the historical province nodes.
Comuni keep the key figures and the types present there; provinces, regions and Italy keep every type and measure.
Gates (every area, every measure): ALL = HOTELLIKE + OTHER; HOTELLIKE = 1-5 star hotels + hotel residences;
OTHER = its published sub-types; regions = sum of their provinces; Italy = sum of regions. '-' (does not exist) is zero.
2025 note: holiday dwellings now include non-business rentals, so 2025 is not comparable with earlier years.
Usage: python3 -I scripts/pulse-italy-istat-capacity.py site-next/src/data/pulse-italy"""
import csv, hashlib, io, json, sys
from collections import defaultdict
from pathlib import Path

root = Path(sys.argv[1]).resolve()
ev = json.loads((root / 'cache' / 'istat-capacity-2025.evidence.json').read_text())
raw = (root / 'cache' / 'istat-capacity-2025.csv').read_bytes()
if hashlib.sha256(raw).hexdigest() != ev['hash']:
    raise SystemExit('ISTAT capacity cache evidence mismatch')
nodes = json.loads((root / 'geographies.json').read_text())['nodes']
SARDINIA_OLD = {'ITG25': 'IT-PROV-090', 'ITG26': 'IT-PROV-091', 'ITG27': 'IT-PROV-292', 'ITG28': 'IT-PROV-095'}  # ISTAT names: Sassari, Nuoro, Cagliari, Oristano
names_raw = (root / 'cache' / 'istat-itter107-names.json').read_bytes()
if hashlib.sha256(names_raw).hexdigest() != json.loads((root / 'cache' / 'istat-itter107-names.evidence.json').read_text())['hash']:
    raise SystemExit('ISTAT area names cache evidence mismatch')
ISTAT_NAME = json.loads(names_raw)
import re, unicodedata
def norm(s):  # official titles removed: 'Libero consorzio di Comuni di Trapani' == 'Trapani'
    s = unicodedata.normalize('NFKD', s or '').encode('ascii', 'ignore').decode().lower()
    s = re.sub(r"\(until \d{4}\)|\(unita statistica\)|provincia autonoma (di )?|provincia (di |del |dell'|della )?|citta metropolitana di |libero consorzio (comunale|di comuni) di |regione ", ' ', s)
    return re.sub(r'[^a-z]+', ' ', s).strip()
area = {'IT': 'IT'}
by_name, by_nuts, by_code = defaultdict(list), {}, {}
for n in nodes:
    if n.get('countryCode') != 'IT':
        continue
    if n['level'] == 'admin3' and not n.get('historical'):
        area[n['code']] = n['id']
    if n['level'] in ('admin1', 'admin2'):
        by_name[(n['level'], norm(n['name']))].append(n['id'])
        by_code[n['code']] = n['id']
        for c in n.get('statisticalCodes', []):
            if c['scheme'] == 'NUTS':
                by_nuts[c['code']] = n['id']
byname_id = {n['id']: n for n in nodes}
for code, name in ISTAT_NAME.items():
    if len(code) < 4 or code in SARDINIA_OLD:
        continue
    level = 'admin2' if len(code) == 5 or code.startswith('IT1') else 'admin1'
    hit = by_code.get(code[2:]) if code.startswith('IT1') else None  # ISTAT 'IT108' = province with ISTAT code 108
    if not hit and code in by_nuts and norm(byname_id[by_nuts[code]]['name']) == norm(name):
        hit = by_nuts[code]  # same NUTS code and the same name (older NUTS vintages reuse no codes with other names)
    if not hit and len(by_name.get((level, norm(name)), [])) == 1:
        hit = by_name[(level, norm(name))][0]
    if hit:
        area[code] = hit
for code, gid in SARDINIA_OLD.items():
    area[code] = gid
area['ITF65'] = 'IT-PROV-280'  # ISTAT 'Reggio di Calabria' = Città metropolitana di Reggio Calabria (same NUTS code)
DUPLICATES = {'ITD1', 'ITD2'}  # NUTS2 copies of the autonomous provinces Bolzano and Trento (published again as ITD10, ITD20)
byid = {n['id']: n for n in nodes}
TYPES = {  # ISTAT type -> (metric suffix, label)
    'ALL': ('ALL', 'All places to stay'), 'HOTELLIKE': ('HOTELS', 'Hotels'), 'OTHER': ('OTHER', 'Other places to stay'),
    '5_5P_STARSHOTELS': ('HOTEL_5', '5-star hotels'), '4_STARSHOTELS': ('HOTEL_4', '4-star hotels'), '3_STARSHOTELS': ('HOTEL_3', '3-star hotels'),
    '2_STARSHOTELS': ('HOTEL_2', '2-star hotels'), '1_STARSHOTELS': ('HOTEL_1', '1-star hotels'), 'RES': ('HOTEL_RES', 'Hotel residences'),
    'BNB': ('BNB', 'Bed & breakfasts'), 'CAMP_VILL': ('CAMPING', 'Campsites & holiday villages'), 'DWELLINGS': ('HOLIDAY_HOMES', 'Holiday homes & apartments'),
    'FARMHOUSES': ('FARM_STAYS', 'Farm stays (agriturismi)'), 'HOSTELS': ('HOSTELS', 'Hostels'), 'HOMES': ('HOLIDAY_HOUSES', 'Holiday houses (case per ferie)'),
    'MNTREF': ('MOUNTAIN_HUTS', 'Mountain huts'), 'OTHERACCNEC': ('OTHER_NEC', 'Other accommodation')}
MEASURES = {'NUM_EST': ('ESTAB', 'places', 'establishments'), 'BEDS': ('BEDS', 'beds', 'bed-places'), 'BED_RMS': ('ROOMS', 'rooms', 'bedrooms')}
OTHER_PARTS = ['BNB', 'CAMP_VILL', 'DWELLINGS', 'FARMHOUSES', 'HOSTELS', 'HOMES', 'MNTREF', 'OTHERACCNEC']
HOTEL_PARTS = ['5_5P_STARSHOTELS', '4_STARSHOTELS', '3_STARSHOTELS', '2_STARSHOTELS', '1_STARSHOTELS', 'RES']

val, skipped = defaultdict(dict), defaultdict(int)  # (gid, measure) -> {type: value}
for r in csv.DictReader(io.StringIO(raw.decode('utf-8-sig'))):
    code, t, m = r['REF_AREA'], r['TYPE_ACCOMMODATION'], r['DATA_TYPE']
    if m not in MEASURES or t not in TYPES or r['TIME_PERIOD'] != '2025':
        continue
    gid = area.get(code)
    if code in DUPLICATES:
        continue
    if not gid:
        skipped[code if len(code) < 6 else 'comune-not-current'] += 1; continue
    v = 0 if r['OBS_STATUS'] == '-' else (int(float(r['OBS_VALUE'])) if r['OBS_VALUE'] not in ('', None) else None)
    if v is None:
        skipped['no-value'] += 1; continue
    val[(gid, m)][t] = v
macro = {k for k in skipped if len(k) == 3 and k.startswith('IT')}  # NUTS1 macro-areas (ITC, ITF...) are not in the catalog
unexpected = {k: v for k, v in skipped.items() if k not in macro and k not in ('no-value', 'comune-not-current')}
if unexpected:
    raise SystemExit(f'ISTAT areas not matched to the catalog: {unexpected}')

def check(cond, msg):
    if not cond:
        raise SystemExit(msg)
for (gid, m), v in val.items():
    if {'ALL', 'HOTELLIKE', 'OTHER'} <= v.keys():
        check(v['ALL'] == v['HOTELLIKE'] + v['OTHER'], f'{gid} {m}: all != hotels + other')
    if all(t in v for t in HOTEL_PARTS) and 'HOTELLIKE' in v:
        check(v['HOTELLIKE'] == sum(v[t] for t in HOTEL_PARTS), f'{gid} {m}: hotels != stars + residences')
    if all(t in v for t in OTHER_PARTS) and 'OTHER' in v:
        check(v['OTHER'] == sum(v[t] for t in OTHER_PARTS), f'{gid} {m}: other != its types')
provs_with = defaultdict(list)
for (gid, m) in val:
    n = byid.get(gid)
    if n and n['level'] == 'admin2':
        provs_with[(n['parentId'], m)].append(gid)
for (reg, m), provs in provs_with.items():
    if (reg, m) in val and 'ALL' in val[(reg, m)]:
        check(sum(val[(p, m)].get('ALL', 0) for p in provs) == val[(reg, m)]['ALL'], f'{reg} {m}: provinces do not add up to the region')
regs = [g for (g, m) in val if byid.get(g, {}).get('level') == 'admin1' and m == 'NUM_EST']
check(sum(val[(g, 'NUM_EST')]['ALL'] for g in regs) == val[('IT', 'NUM_EST')]['ALL'], 'regions do not add up to Italy')

lic = ev['license']
out = []
for (gid, m), v in sorted(val.items()):
    n = byid.get(gid) or {'id': 'IT', 'level': 'country', 'code': 'IT'}
    msuffix, unit, orig = MEASURES[m]
    for t, x in v.items():
        if m == 'BED_RMS' and t not in ('ALL', 'HOTELLIKE', *HOTEL_PARTS):
            continue  # ISTAT publishes rooms for hotels; other types report beds only
        if n['level'] == 'admin3':  # comuni: key figures, plus how many of each type exist there (zeros left out; provinces keep everything)
            key = t in ('ALL', 'HOTELLIKE', 'OTHER')
            if not ((key and (m != 'BED_RMS' or t == 'HOTELLIKE')) or (not key and m == 'NUM_EST' and x > 0)):
                continue
        tsuffix, label = TYPES[t]
        mid = f'ISTAT:CAPACITY:{tsuffix}:{msuffix}'
        out.append({'id': f'{mid}:{gid}:2025', 'metricId': mid, 'datasetId': 'ISTAT:CAPACITY', 'label': f'{label}: {unit}', 'value': str(x), 'valueNumeric': x,
                    'geographyId': gid, 'geoid': n.get('code', 'IT'), 'level': n['level'], 'sector': 'hotel', 'date': '2025', 'year': 2025, 'unit': unit,
                    'originalUnit': orig, 'source': 'ISTAT — Capacità degli esercizi ricettivi', 'sourceUrl': ev['sourceUrl'], 'sourceHash': ev['hash'],
                    'retrievedAt': ev['retrievedAt'], 'publicationDate': '2026-01-27', 'license': lic, 'status': 'actual',
                    'statusBasis': 'Published ISTAT annual capacity count.' + (' Pre-2025 Sardinian province, as ISTAT publishes it.' if n.get('historical') else ''),
                    'methodology': 'ISTAT capacity survey (CTT/4), 2025.',
                    'note': f'{label}. 2025 counts holiday homes rented privately too, so it is not comparable with earlier years.', 'statisticalDefinition': f'{label} ({orig})', 'provenance': 'official-istat', 'cadence': 'year',
                    'partial': False, 'comparisonEligible': False, 'suppressionStatus': 'not-suppressed', 'qualityFlag': None})
if len({o['id'] for o in out}) != len(out):
    raise SystemExit('Duplicate observation IDs')
(root / 'istat-capacity.json').write_text(json.dumps({'observations': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
summary = {'observations': len(out), 'italy': {m: val[('IT', m)].get('ALL') for m in MEASURES}, 'italyHotels': val[('IT', 'NUM_EST')].get('HOTELLIKE'),
           'skipped': dict(skipped)}
(root / 'istat-capacity-checkpoint.json').write_text(json.dumps({**summary, 'completed': True}, indent=2) + '\n')
print(json.dumps(summary))
