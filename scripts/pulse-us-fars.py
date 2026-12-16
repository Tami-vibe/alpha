"""Fatal road crashes and deaths for every US county, state and the nation (NHTSA FARS 2023 final, 2024 annual report file).
Adapts pulse-italy-istat-incidenti.py (evidence check, observation shape, sidecar). Reads the cached ZIPs only.
Gates: 50 states + DC = the national totals NHTSA published (evidence 'expected'); counties + unknown-county crashes = state.
FARS is a census of fatal crashes, but a county row is written only where crashes were recorded; county codes FARS uses that
are not current counties (e.g. Connecticut's former counties) go to the former-county node, or stay state-only if none exists.
Usage: python3 -I scripts/pulse-us-fars.py site-next/src/data/pulse-us-auto site-next/pulse/api/v1/hierarchy.json"""
import csv, hashlib, io, json, sys, zipfile
from collections import defaultdict
from pathlib import Path

root, hierarchy = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
nodes = json.loads(hierarchy.read_text())['nodes']
state_by_fips = {n['geoid']: n for n in nodes if n.get('countryCode') == 'US' and n['level'] == 'admin1' and n.get('geoid')}
county_by_fips = {}
for n in nodes:  # current counties win; former counties (e.g. Connecticut pre-2022) fill codes no current county uses
    if n.get('countryCode') == 'US' and n['level'] == 'admin2' and n.get('geoid'):
        if not n.get('historical') or n['geoid'] not in county_by_fips:
            county_by_fips[n['geoid']] = n
UNKNOWN = {'997', '998', '999'}  # FARS: other / not reported / unknown county
LABEL = {'CRASHES': 'Fatal road crashes', 'DEATHS': 'Road deaths'}
UNIT = {'CRASHES': 'crashes', 'DEATHS': 'people'}

out, summary = [], {}
for year in ('2023', '2024'):
    ev = json.loads((root / 'cache' / f'fars{year}.evidence.json').read_text())
    raw = (root / 'cache' / f'fars{year}.zip').read_bytes()
    if hashlib.sha256(raw).hexdigest() != ev['hash']:
        raise SystemExit(f'FARS {year} cache evidence mismatch')
    text = zipfile.ZipFile(io.BytesIO(raw)).read(f'FARS{year}NationalCSV/accident.csv').decode('utf-8-sig', errors='strict')
    state, county, unplaced, cases = defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0]), defaultdict(lambda: [0, 0]), set()
    for r in csv.DictReader(io.StringIO(text, newline='')):
        s = r['STATE'].zfill(2)
        if s in ('43', '52'):
            continue  # Puerto Rico, Virgin Islands: outside the 50 states + DC totals
        if r['ST_CASE'] in cases:
            raise SystemExit(f'Duplicate case {r["ST_CASE"]}')
        cases.add(r['ST_CASE'])
        deaths = int(r['FATALS'])
        state[s][0] += 1; state[s][1] += deaths
        c = r['COUNTY'].zfill(3)
        node = None if c in UNKNOWN else county_by_fips.get(s + c)
        if node:
            county[node['id']][0] += 1; county[node['id']][1] += deaths
        else:
            unplaced[s + c][0] += 1; unplaced[s + c][1] += deaths
    if set(state) != set(state_by_fips):
        raise SystemExit(f'{year}: states in file differ from the 50 states + DC')
    national = [sum(v[0] for v in state.values()), sum(v[1] for v in state.values())]
    if dict(zip(('crashes', 'deaths'), national)) != ev['expected']:
        raise SystemExit(f'{year}: {national} differs from NHTSA published totals {ev["expected"]}')
    if sum(v[1] for v in unplaced.values()) > 0.005 * national[1]:
        raise SystemExit(f'{year}: too many deaths without a county: {dict(unplaced)}')
    final = ev['status'] == 'final'
    def obs(node, level, metric, value):
        gid = node['id']
        return {'id': f'NHTSA:FARS:{gid}:{metric}:{year}', 'metricId': f'NHTSA:FARS:{metric}', 'datasetId': 'NHTSA:FARS', 'label': LABEL[metric],
                'value': str(value), 'valueNumeric': value, 'geographyId': gid, **({} if gid == 'US' else {'geoid': node['geoid']}), 'level': level,
                'sector': 'auto', 'date': year, 'year': int(year), 'unit': UNIT[metric], 'source': 'NHTSA — FARS', 'sourceUrl': ev['sourceUrl'],
                'sourceHash': ev['hash'], 'retrievedAt': ev['retrievedAt'], 'publicationDate': None, 'publicationDateSource': ev['checkSource'],
                'license': ev['license'], 'releaseId': ev['fileRelease'], 'status': 'actual',
                'statusBasis': ('Final file.' if final else 'Annual Report File: early figures, revised when the final file is released.') + ' Counted from crash records; national totals equal NHTSA\'s published figures.',
                'methodology': 'Count of FARS crash records (ACCIDENT file) by state and county code; deaths = sum of FATALS.',
                'note': ev['note'] + (' Former county: FARS still uses this code.' if node.get('historical') else ''),
                'statisticalDefinition': LABEL[metric], 'provenance': 'official-nhtsa', 'cadence': 'year', 'partial': False,
                'comparisonEligible': final, 'suppressionStatus': 'not-suppressed', 'qualityFlag': None if final else 'preliminary'}
    us = next(n for n in nodes if n['id'] == 'US')
    for i, m in enumerate(('CRASHES', 'DEATHS')):
        out.append(obs(us, 'country', m, national[i]))
        out += [obs(state_by_fips[s], 'admin1', m, v[i]) for s, v in sorted(state.items())]
        out += [obs(next(n for n in county_by_fips.values() if n['id'] == gid), 'admin2', m, v[i]) for gid, v in sorted(county.items())]
    for s, v in state.items():  # counties + unknown-county crashes = state
        placed = [sum(cv[i] for gid, cv in county.items() if gid.startswith(f'US-{s}')) for i in (0, 1)]
        rest = [sum(uv[i] for k, uv in unplaced.items() if k[:2] == s) for i in (0, 1)]
        if [placed[0] + rest[0], placed[1] + rest[1]] != v:
            raise SystemExit(f'{year} state {s}: counties do not add up')
    summary[year] = {'crashes': national[0], 'deaths': national[1], 'countiesWithCrashes': len(county),
                     'notPlaced': {k: v for k, v in sorted(unplaced.items())}, 'status': ev['status']}
if len({o['id'] for o in out}) != len(out):
    raise SystemExit('Duplicate observation IDs')
(root / 'nhtsa-fars.json').write_text(json.dumps({'observations': out}, separators=(',', ':')) + '\n')
(root / 'nhtsa-fars-checkpoint.json').write_text(json.dumps({'observations': len(out), **summary, 'completed': True}, indent=2) + '\n')
print(json.dumps({'observations': len(out), **{y: {k: v for k, v in s.items() if k != 'notPlaced'} | {'notPlaced': len(s['notPlaced'])} for y, s in summary.items()}}))
