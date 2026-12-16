"""Chamber of Commerce (Registro Imprese) active businesses by 6-digit ATECO 2025, 30/09/2026:
car service providers for every Italian province, plus region and Italy sums of the published
province cells (same pattern as pulse-italy-movimprese.py). Reads the cached CSV only; never downloads.
Usage: python3 scripts/pulse-italy-cciaa-ateco6.py site-next/src/data/pulse-italy"""
import csv, hashlib, io, json, sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_geo import ItalyGeo
from pulse_italy_places import sidecar_counts

root = Path(sys.argv[1]).resolve()
src = root / 'cache' / 'cciaa-imprese-attive-ateco6-2026-09-30.csv'
evidence = json.loads((root / 'cache' / 'cciaa-imprese-attive-ateco6-2026-09-30.evidence.json').read_text())
raw = src.read_bytes()
if hashlib.sha256(raw).hexdigest() != evidence['hash']:
    raise SystemExit('Chamber of Commerce cache evidence mismatch')
text = raw.decode('utf-8-sig')
if text.splitlines()[0].strip() != evidence['header']:
    raise SystemExit(f'Header changed: {text.splitlines()[0]}')

# Car service providers (ISTAT ATECO 2025 explanatory notes). Glass/windscreen repair is part of 95.31.20.
SERVICES = {
    '953110': ('Mechanics & electrical repair', 'Meccatronica, elettrauto, engine, injection, air-conditioning and LPG/methane systems (ATECO 95.31.10).'),
    '953120': ('Body shops & car glass', 'Carrozzerie: bodywork, painting, windscreen and window repair, seats, wrapping (ATECO 95.31.20).'),
    '953130': ('Tyre shops', 'Gommisti: tyre repair, fitting and replacement, wheel balancing and alignment (ATECO 95.31.30).'),
    '953191': ('Car wash & detailing', 'Lavaggio, detailing and self-service car wash (ATECO 95.31.91).'),
    '953192': ('Camper & caravan repair', 'Repair of camper and caravan living units (ATECO 95.31.92).'),
    '953199': ('Other car repair', 'Other vehicle repair n.e.c., e.g. tow-bar fitting (ATECO 95.31.99).'),
    'UNSPEC': ('Car repair, type not specified', 'Car-repair businesses registered only at class 95.31 / group 95.31.9, without a 6-digit subcategory.'),
    '953200': ('Motorcycle repair', 'Repair, painting and washing of motorcycles (ATECO 95.32.00).'),
    '712022': ('Vehicle inspection centres', 'Revisioni: periodic roadworthiness tests (ATECO 71.20.22).'),
    '522160': ('Towing & roadside assistance', 'Soccorso stradale and towing (ATECO 52.21.60).'),
}
UNSPEC_CODES = {'9531', '95319'}  # class / group rows without a subcategory

geo = json.loads((root / 'geographies.json').read_text())
italy = ItalyGeo(geo)
prov, region_sum, national = defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int)), defaultdict(int)
undefined_territory = defaultdict(int)
prov_node_by_name = {}
for row in csv.DictReader(io.StringIO(text), delimiter=';'):
    sub = row['Sottocategoria'].strip()
    code = 'UNSPEC' if (row['Classe'].strip() == '9531' and sub in UNSPEC_CODES) else sub
    if code not in SERVICES:
        continue
    n = int(row['Imprese Attive'])
    rid = italy.region_id(row['Regione'])
    region_sum[rid][code] += n
    national[code] += n
    name = row['Provincia'].strip()
    if name.lower() == 'territorio non definito':
        undefined_territory[code] += n  # counted in its region and Italy, never in a province
        continue
    if name not in prov_node_by_name:
        prov_node_by_name[name] = italy.province_node(name)
    prov[prov_node_by_name[name]['id']][code] += n

genova = {c: prov['IT-PROV-210'].get(c) for c in evidence['expectedGenova']}
if genova != evidence['expectedGenova']:
    raise SystemExit(f'Genova reconciliation failed: {genova}')
for c, v in evidence['expectedItalySumOfRows'].items():
    if national[c] != v:
        raise SystemExit(f'Italy reconciliation failed for {c}: {national[c]} vs {v}')
if len({nid for nid in prov}) != len(prov_node_by_name):
    raise SystemExit('Two publisher provinces map to one node')

release = 'CCIAA:STOCK-ATECO6:2026-Q3'
license_ = {'id': 'CC-BY-4.0', 'url': evidence['license'], 'attribution': 'Camera di Commercio delle Marche — Registro Imprese, Sistema camerale.', 'redistribution': 'allowed-with-attribution'}
def dotted(code):
    return f'{code[:2]}.{code[2:4]}.{code[4:]}' if code != 'UNSPEC' else '95.31'
def observation(gid, geoid, level, code, value, aggregated):
    label, meaning = SERVICES[code]
    return {
        'id': f'CCIAA:ATECO6:{gid}:{code}:2026-Q3', 'metricId': f'CCIAA:ATECO6:{code}', 'datasetId': 'CCIAA:STOCK-ATECO6',
        'label': label, 'value': str(value), 'valueNumeric': value,
        'geographyId': gid, 'geoid': geoid, 'level': level, 'sector': 'auto', 'date': '2026-Q3', 'year': 2026,
        'unit': 'businesses', 'originalUnit': 'sedi di impresa attive', 'source': 'Registro Imprese / Camera di Commercio',
        'sourceUrl': evidence['sourceUrl'], 'sourceHash': evidence['hash'], 'retrievedAt': evidence['retrievedAt'],
        'publicationDate': evidence['catalogModified'], 'publicationDateSource': evidence['catalogUrl'], 'license': license_,
        'releaseId': release, 'providerSeriesId': f'CCIAA/ATECO6/2026-Q3/{code}/{gid}',
        'industry': {'classification': 'ATECO', 'code': dotted(code), 'sector': label, 'vintage': '2025'},
        'status': 'actual',
        'statusBasis': ('Sum of the published province cells of the same table (calculated).' if aggregated else 'Published province cell.') + ' Reconciled to Genova cells and Italy row sums.',
        'methodology': 'Active registered businesses (sedi di impresa attive) at 30/09/2026 by 6-digit ATECO 2025 subcategory. Counts businesses, not workshops or local units.',
        'note': meaning, 'statisticalDefinition': meaning,
        'provenance': 'official-cciaa', 'cadence': 'quarter', 'partial': False, 'comparisonEligible': False,
        'suppressionStatus': 'not-suppressed', 'qualityFlag': None,
    }

observations = []
for pid, vals in sorted(prov.items()):
    node = italy.admin2_by_id[pid]
    observations += [observation(pid, node.get('geoid') or node['code'], 'admin2', c, v, False) for c, v in sorted(vals.items())]
for rid, vals in sorted(region_sum.items()):
    observations += [observation(rid, rid, 'admin1', c, v, True) for c, v in sorted(vals.items())]
observations += [observation('IT', 'IT', 'country', c, v, True) for c, v in sorted(national.items())]
if len({o['id'] for o in observations}) != len(observations):
    raise SystemExit('Duplicate observation IDs')

(root / 'cciaa-ateco6.json').write_text(json.dumps({'observations': observations}, ensure_ascii=False, separators=(',', ':')) + '\n')
sidecars = sidecar_counts(root)
(root / 'cciaa-ateco6-checkpoint.json').write_text(json.dumps({
    'provider': evidence['publisher'], 'period': '2026-Q3', 'sourceUrl': evidence['sourceUrl'], 'hash': evidence['hash'],
    'provinces': len(prov), 'regions': len(region_sum), 'observations': len(observations),
    'genova': genova, 'italy': dict(national), 'undefinedTerritory': dict(undefined_territory), 'sidecars': sidecars,
    'completed': True,
}, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({'imported': len(observations), 'provinces': len(prov), 'regions': len(region_sum), 'italy': dict(national), 'genova': genova}))
