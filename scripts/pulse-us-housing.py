"""US homeowners: owners vs renters, owners with a mortgage, and typical monthly owner cost with a mortgage, for every county,
state and the nation (Census ACS 2020-2024 5-year, tables B25003, B25081, B25088; summary files, no API key).
Adapts the ACS section of scripts/pulse-us-vehicles.py (evidence check, row shape, sidecar). Reads cached files only.
Gates: owner + renter = homes lived in; with + without a mortgage = owner homes (same universe); counts in counties add up
to their state and states to the nation, except where the table omits a county (recorded). Medians are never added up.
Usage: python3 -I scripts/pulse-us-housing.py site-next/src/data/pulse-us-auto site-next/pulse/api/v1/hierarchy.json"""
import csv, hashlib, io, json, sys
from collections import defaultdict
from pathlib import Path

root, hierarchy = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
nodes = json.loads(hierarchy.read_text())['nodes']
us = next(n for n in nodes if n['id'] == 'US')
state_fips = {n['geoid']: n for n in nodes if n.get('countryCode') == 'US' and n['level'] == 'admin1' and n.get('geoid')}
counties = {n['geoid']: n for n in nodes if n.get('countryCode') == 'US' and n['level'] == 'admin2' and not n.get('historical') and n.get('geoid')}

def table(t):
    ev = json.loads((root / 'cache' / f'acs5-2024-{t}.evidence.json').read_text())
    raw = (root / 'cache' / f'acs5-2024-{t}.dat').read_bytes()
    if hashlib.sha256(raw).hexdigest() != ev['hash']:
        raise SystemExit(f'{t} cache evidence mismatch')
    return ev, {r['GEO_ID']: r for r in csv.DictReader(io.StringIO(raw.decode('utf-8'), newline=''), delimiter='|')}

# metric -> (table, column, label, unit, summable, meaning)
METRICS = {'HOMES': ('b25003', 'B25003_E001', 'Homes lived in', 'homes', True, 'Occupied homes (households), owned or rented.'),
           'OWNERS': ('b25003', 'B25003_E002', 'Homes lived in by their owner', 'homes', True, 'Owner-occupied homes.'),
           'RENTERS': ('b25003', 'B25003_E003', 'Rented homes', 'homes', True, 'Renter-occupied homes.'),
           'WITH_MORTGAGE': ('b25081', 'B25081_E002', 'Owners with a mortgage', 'homes', True, 'Owner homes with a mortgage, contract to purchase or similar debt.'),
           'NO_MORTGAGE': ('b25081', 'B25081_E009', 'Owners without a mortgage', 'homes', True, 'Owner homes owned free and clear.'),
           'MORTGAGE_COST': ('b25088', 'B25088_E002', 'Typical monthly cost for owners with a mortgage', 'USD / month', False,
                             'Median selected monthly owner costs for homes with a mortgage: mortgage payment, taxes, insurance, utilities and fees.')}
tabs = {t: table(t) for t in ('b25003', 'b25081', 'b25088')}
geo = {'US': ('0100000US', us, 'country'), **{f: (f'0400000US{f}', n, 'admin1') for f, n in state_fips.items()},
       **{f: (f'0500000US{f}', n, 'admin2') for f, n in counties.items()}}

def num(t, gid, col):
    r = tabs[t][1].get(gid)
    v = r and r.get(col)
    return int(float(v)) if v not in (None, '', 'null') and float(v) >= 0 else None  # negative = Census 'not available' codes

out, omitted, report = [], [], defaultdict(int)
for key, (gid, node, level) in sorted(geo.items()):
    vals = {m: num(t, gid, c) for m, (t, c, *_) in METRICS.items()}
    if vals['HOMES'] is None:
        omitted.append(key); continue
    if vals['OWNERS'] + vals['RENTERS'] != vals['HOMES']:
        raise SystemExit(f'{key}: owners + renters != homes')
    total_b25081 = num('b25081', gid, 'B25081_E001')
    if total_b25081 != vals['OWNERS'] or vals['WITH_MORTGAGE'] + vals['NO_MORTGAGE'] != total_b25081:
        raise SystemExit(f'{key}: mortgage status does not add up to owner homes')
    for m, (t, col, label, unit, _, meaning) in METRICS.items():
        v = vals[m]
        if v is None:
            report['notPublished'] += 1; continue  # e.g. a median Census does not publish for a small area
        ev = tabs[t][0]
        moe = num(t, gid, col.replace('_E', '_M'))
        out.append({'id': f'ACS5:{t.upper()}:{node["id"]}:{m}:2020-2024', 'metricId': f'ACS5:HOUSING:{m}', 'datasetId': f'ACS5:{t.upper()}', 'label': label,
                    'value': str(v), 'valueNumeric': v, 'geographyId': node['id'], **({} if node['id'] == 'US' else {'geoid': node['geoid']}), 'level': level,
                    'sector': 'Housing', 'date': '2020–2024', 'year': 2024, 'unit': unit, 'source': 'U.S. Census Bureau — American Community Survey 2020-2024 5-year',
                    'sourceUrl': ev['sourceUrl'], 'sourceHash': ev['hash'], 'retrievedAt': ev['retrievedAt'], 'publicationDate': ev['publicationDate'], 'license': ev['license'],
                    'status': 'estimate', 'statusBasis': 'Published ACS 5-year estimate.', 'methodology': f'ACS 2020-2024 5-year, table {t.upper()} ({col.replace("_E", "_")}).',
                    'note': meaning + (f' Margin of error ±{moe:,} (90%).' if moe is not None else ''), 'statisticalDefinition': label,
                    'provenance': 'official-census', 'cadence': 'five-year', 'partial': False, 'comparisonEligible': False, 'suppressionStatus': 'not-suppressed',
                    'qualityFlag': None, **({'marginOfError': moe} if moe is not None else {})})
# Counts add up: counties -> state (unless a county is omitted), states -> nation.
by = {(o['geographyId'], o['metricId']): o['valueNumeric'] for o in out}
for m, (*_, summable, _m) in METRICS.items():
    if not summable:
        continue
    for f, s in state_fips.items():
        kids = [by.get((c['id'], f'ACS5:HOUSING:{m}')) for k, c in counties.items() if k[:2] == f]
        if None not in kids and sum(kids) != by[(s['id'], f'ACS5:HOUSING:{m}')]:
            raise SystemExit(f'{m}: counties of {f} do not add up to the state')
    if sum(by[(s['id'], f'ACS5:HOUSING:{m}')] for s in state_fips.values()) != by[('US', f'ACS5:HOUSING:{m}')]:
        raise SystemExit(f'{m}: states do not add up to the nation')
if len({o['id'] for o in out}) != len(out):
    raise SystemExit('Duplicate observation IDs')
(root / 'us-housing.json').write_text(json.dumps({'observations': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
summary = {'observations': len(out), 'omittedPlaces': omitted, **report, 'usOwners': by[('US', 'ACS5:HOUSING:OWNERS')], 'usWithMortgage': by[('US', 'ACS5:HOUSING:WITH_MORTGAGE')]}
(root / 'us-housing-checkpoint.json').write_text(json.dumps({**summary, 'completed': True}, indent=2) + '\n')
print(json.dumps(summary))
