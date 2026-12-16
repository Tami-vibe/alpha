"""Businesses run by the owner alone (no paid staff) for every US county, state and the nation: Census Nonemployer
Statistics 2022 (NAICS 2022). Adapts scripts/pulse-us-cbp-auto.py (evidence check, row shape, sidecar). Reads cached files only.
Nonemployer counts are tax returns (mostly sole proprietors with $1,000+ receipts), not locations: they are shown next to the
CBP employer counts and never added to them.
Gates: counties add up to their state, allowing at most 2 per omitted tiny county cell (none if no cell is omitted or 'S'); states add up exactly to the nation;
7223 is never larger than 722. Suppressed cells write no row.
Usage: python3 -I scripts/pulse-us-nes.py site-next/src/data/pulse-us-auto site-next/pulse/api/v1/hierarchy.json"""
import csv, hashlib, io, json, sys, zipfile
from collections import defaultdict
from pathlib import Path

root, hierarchy = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
CODES = {  # code -> (sector, label, meaning)
    '722': ('restaurant', 'Run by the owner alone', 'Food and drink businesses with no paid staff (NAICS 722), from tax returns.'),
    '7223': ('restaurant', 'Food trucks & caterers run by the owner alone', 'Special food services with no paid staff: food trucks, caterers, contract food (NAICS 7223).'),
    '445': ('food', 'Food sellers run by the owner alone', 'Food and beverage retailers with no paid staff (NAICS 2022 445), including vending-machine operators and market sellers.'),
}
ev, est, ALLC = {}, defaultdict(dict), defaultdict(set)
for g in ('co', 'st', 'us'):
    ev[g] = json.loads((root / 'cache' / f'nonemp22{g}.evidence.json').read_text())
    raw = (root / 'cache' / f'nonemp22{g}.zip').read_bytes()
    if hashlib.sha256(raw).hexdigest() != ev[g]['hash']:
        raise SystemExit(f'NES {g} cache evidence mismatch')
    z = zipfile.ZipFile(io.BytesIO(raw))
    for r in csv.DictReader(io.StringIO(z.read(z.namelist()[0]).decode('latin-1'), newline='')):
        if g == 'co' and r['NAICS'] == '00':
            ALLC[r['ST']].add(r['CTY'])  # every county with any nonemployer business
        if r['NAICS'] not in CODES or r.get('LFO', '-') != '-' or r.get('RCPTOT_SIZE', '001') != '001':  # totals only
            continue
        key = 'US' if g == 'us' else r['ST'] if g == 'st' else r['ST'] + r['CTY']
        est[r['NAICS']][key] = None if r['ESTAB_F'] == 'S' else int(r['ESTAB'])
for code, v in est.items():
    states = [k for k in v if len(k) == 2 and k != 'US']
    if None in [v[k] for k in states] or sum(v[k] for k in states) != v['US']:
        raise SystemExit(f'{code}: states do not add up to the nation')
    for s in states:
        kids = [x for k, x in v.items() if len(k) == 5 and k[:2] == s]
        known, missing = [x for x in kids if x is not None], len(ALLC[s]) - len(kids)  # tiny cells: no row at all
        diff = v[s] - sum(known)
        if diff < 0 or (None not in kids and diff > 2 * missing):  # ponytail: same bound as pulse-us-cbp-auto.py
            raise SystemExit(f'{code}: counties of {s} ({sum(known)}, {missing} omitted) do not add up to the state ({v[s]})')
for k, x in est['7223'].items():
    if x is not None and est['722'].get(k) is not None and x > est['722'][k]:
        raise SystemExit(f'7223 > 722 in {k}')
nodes = [n for n in json.loads(hierarchy.read_text())['nodes'] if n.get('countryCode') == 'US' or n['id'] == 'US']
by_key = {'US': next(n for n in nodes if n['id'] == 'US')}
by_key.update({n['geoid']: n for n in nodes if n['level'] in ('admin1', 'admin2') and n.get('geoid') and not n.get('historical')})
out, unplaced, suppressed = [], defaultdict(int), defaultdict(int)
for code, vals in sorted(est.items()):
    sector, label, meaning = CODES[code]
    for key, value in sorted(vals.items()):
        if value is None:
            suppressed[code] += 1; continue
        node = by_key.get(key)
        if not node:
            unplaced[key] += 1; continue
        e = ev['us' if key == 'US' else 'st' if len(key) == 2 else 'co']
        metric = f'NES:NAICS2022:{code}:ESTAB'
        out.append({'id': f'{metric}:{key}:2022', 'metricId': metric, 'datasetId': 'NES', 'label': label, 'value': str(value), 'valueNumeric': value,
                    'geographyId': node['id'], **({} if key == 'US' else {'geoid': key}), 'level': 'country' if key == 'US' else node['level'],
                    'sector': sector, 'date': '2022', 'year': 2022, 'unit': 'businesses', 'source': 'Census Nonemployer Statistics',
                    'sourceUrl': e['sourceUrl'], 'sourceHash': e['hash'], 'retrievedAt': e['retrievedAt'], 'publicationDate': e['publicationDate'],
                    'publicationDateSource': e['publicationDateSource'], 'license': e['license'], 'status': 'actual',
                    'statusBasis': 'Published Nonemployer Statistics count; counties add up to states and states to the nation.',
                    'methodology': 'NES 2022 flat file; NAICS 2022; all legal forms.', 'note': meaning + ' Counted from tax returns, not visited locations; side businesses count too. Not added to employer counts.',
                    'statisticalDefinition': meaning, 'provenance': 'official-census', 'cadence': 'year', 'partial': False, 'comparisonEligible': False,
                    'suppressionStatus': 'not-suppressed', 'qualityFlag': None,
                    'industry': {'code': code, 'vintage': '2022', 'classification': 'NAICS', 'sector': label}})
unplaced = {k: v for k, v in unplaced.items() if not k.endswith('999')}
if unplaced:
    raise SystemExit(f'Geographies not in the hierarchy: {dict(unplaced)}')
(root / 'nes-food.json').write_text(json.dumps({'observations': out}, separators=(',', ':')) + '\n')
summary = {'observations': len(out), 'national': {c: v['US'] for c, v in est.items()}, 'suppressedCells': dict(suppressed),
           'hidalgoTX': {c: v.get('48215') for c, v in est.items()}}
(root / 'nes-food-checkpoint.json').write_text(json.dumps({**summary, 'completed': True}, indent=2) + '\n')
print(json.dumps(summary))
