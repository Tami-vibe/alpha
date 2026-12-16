"""US vehicles: state registrations (FHWA Highway Statistics 2024, MV-1) and vehicles kept by households for every county
(Census ACS 2020-2024 5-year, B25046). Adapts pulse-italy-aci-parco.py (evidence check, XLSX reader, row shape, sidecar).
Reads cached files only. Gates: a state whose MV-1 total moved more than 50% from the 2023 table is withheld; MV-1 private + public = total and the four types = all vehicles in every row; the 51 state rows
sum to the published Total row. ACS: counties sum exactly to their state except where the table omits a county (recorded);
states (without Puerto Rico) sum exactly to the national row. Nothing is estimated for omitted counties.
Usage: python3 -I scripts/pulse-us-vehicles.py site-next/src/data/pulse-us-auto site-next/pulse/api/v1/hierarchy.json"""
import csv, hashlib, io, json, re, sys
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_xlsx import Workbook

root, hierarchy = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
def cached(name, evidence):
    ev = json.loads((root / 'cache' / evidence).read_text())
    raw = (root / 'cache' / name).read_bytes()
    if hashlib.sha256(raw).hexdigest() != ev['hash']:
        raise SystemExit(f'{name} cache evidence mismatch')
    return ev, raw

nodes = json.loads(hierarchy.read_text())['nodes']
us = next(n for n in nodes if n['id'] == 'US')
states = {n['name']: n for n in nodes if n.get('countryCode') == 'US' and n['level'] == 'admin1'}
state_fips = {n['geoid']: n for n in states.values()}
counties = {n['geoid']: n for n in nodes if n.get('countryCode') == 'US' and n['level'] == 'admin2' and not n.get('historical') and n.get('geoid')}

def obs(node, level, metric, value, ev, *, dataset, label, unit, date, note, basis, method, moe=None, provenance=None, year=None):
    gid = node['id']
    return {'id': f'{dataset}:{gid}:{metric}:{date}', 'metricId': f'{dataset}:{metric}', 'datasetId': dataset, 'label': label,
            'value': str(value), 'valueNumeric': value, 'geographyId': gid, **({} if gid == 'US' else {'geoid': node['geoid']}), 'level': level,
            'sector': 'auto', 'date': date, 'year': year or int(date[-4:]), 'unit': unit, 'source': ev['source'].split(' — ')[0] + ' — ' + ev['source'].split(' — ')[1].split(',')[0],
            'sourceUrl': ev['sourceUrl'], 'sourceHash': ev['hash'], 'retrievedAt': ev['retrievedAt'], 'publicationDate': ev.get('publicationDate'),
            'license': ev['license'] if isinstance(ev['license'], dict) else {'id': ev['license'], 'url': ev.get('termsUrl') or ev.get('documentationUrl') or ev['sourceUrl'],
                                                                              'attribution': ev.get('attribution') or f"Source: {ev['source']}."},  # rows carry {id, url, attribution}
            'status': 'estimate' if moe is not None else 'actual', 'statusBasis': basis, 'methodology': method,
            'note': note + (f' Margin of error ±{moe:,} (90%).' if moe is not None else ''), 'statisticalDefinition': label,
            'provenance': provenance or ('official-census' if dataset.startswith('ACS') else 'official-fhwa'), 'cadence': 'year', 'partial': False,
            'comparisonEligible': False, 'suppressionStatus': 'not-suppressed', 'qualityFlag': None, **({'marginOfError': moe} if moe is not None else {})}

out = []
# ---- FHWA MV-1 2024: states and the national Total row.
ev, raw = cached('fhwa-mv1-2024.xlsx', 'fhwa-mv1-2024.evidence.json')
wb = Workbook(raw)
rows = wb.sheet(next(iter(wb.targets)))
TYPES = {'AUTOMOBILES': ('D', 'Registered cars', 'Passenger cars, including taxis. SUVs, minivans and pickups are counted as trucks by FHWA.'),
         'TRUCKS': ('J', 'Registered trucks, SUVs & pickups', 'Trucks of all sizes, including SUVs, minivans and pickups.'),
         'MOTORCYCLES': ('M', 'Registered motorcycles', 'Motorcycles.'),
         'BUSES': ('G', 'Registered buses', 'Buses.'),
         'TOTAL': ('P', 'All registered vehicles', 'All motor vehicles registered in the state.')}
num = lambda r, c: int(float(r[c]))
seen, total = {}, None
for r in rows:
    name = re.sub(r'\s*\(\d+\)\s*$', '', (r.get('A') or '').strip())
    name = {'Dist. of Col.': 'District of Columbia'}.get(name, name)  # MV-1 abbreviation
    if not r.get('P') or not re.fullmatch(r'[\d.]+', str(r['P'])):
        continue
    for a, b, t in (('B', 'C', 'D'), ('E', 'F', 'G'), ('H', 'I', 'J'), ('K', 'L', 'M'), ('N', 'O', 'P')):
        if num(r, a) + num(r, b) != num(r, t):
            raise SystemExit(f'MV-1 {name}: {a}+{b} != {t}')
    if num(r, 'D') + num(r, 'G') + num(r, 'J') + num(r, 'M') != num(r, 'P'):
        raise SystemExit(f'MV-1 {name}: types do not add up to all vehicles')
    if name == 'Total':
        total = r; continue
    if name not in states:
        raise SystemExit(f'MV-1 state not in hierarchy: {name!r}')
    seen[name] = r
if len(seen) != 51 or total is None:
    raise SystemExit(f'MV-1: expected 51 states and a Total row, got {len(seen)}')
for col in 'DGJMP':
    if sum(num(r, col) for r in seen.values()) != num(total, col):
        raise SystemExit(f'MV-1 column {col}: states do not add up to Total')
# Plausibility gate: FHWA 2024 is state-supplied data with no FHWA review (table footnote 1). A state whose total moved more
# than 50% from FHWA 2023 is withheld, never shown: New York reported 20,991,098 for 2024 against 9,361,933 for 2023, while
# its own DMV register lists about 11.3 million vehicles. The national Total row is FHWA's published figure and is kept, with a note.
prev_ev, prev_raw = cached('fhwa-mv1-2023.xlsx', 'fhwa-mv1-2023.evidence.json')
prev = {}
prev_wb = Workbook(prev_raw)
for r in prev_wb.sheet(next(iter(prev_wb.targets))):
    name = re.sub(r'\s*\(\d+\)\s*$', '', (r.get('A') or '').strip())
    name = {'Dist. of Col.': 'District of Columbia'}.get(name, name)
    if r.get('P') and re.fullmatch(r'[\d.]+', str(r['P'])):
        prev[name] = float(r['P'])
withheld = {n: {'total2024': num(r, 'P'), 'total2023': round(prev[n]), 'change': round(num(r, 'P') / prev[n] - 1, 3)}
            for n, r in seen.items() if n in prev and abs(num(r, 'P') / prev[n] - 1) > 0.5}
if set(seen) - set(prev):
    raise SystemExit(f'MV-1 2023 is missing states: {sorted(set(seen) - set(prev))}')
NOTE = ev['note']
US_NOTE = NOTE + (' The national total includes figures that failed Pulse plausibility checks for ' + ', '.join(sorted(withheld)) + ', so those states are not shown.' if withheld else '')
for metric, (col, label, meaning) in TYPES.items():
    kw = dict(dataset='FHWA:MV1', label=label, unit='vehicles', date='2024', note=f'{meaning} {NOTE}',
              basis='Published state cell; states reconcile to the national Total row.', method='FHWA Highway Statistics 2024, Table MV-1 (private, commercial and publicly owned).')
    out.append(obs(us, 'country', metric, num(total, col), ev, **{**kw, 'note': f'{meaning} {US_NOTE}'}))
    out += [obs(states[n], 'admin1', metric, num(r, col), ev, **kw) for n, r in sorted(seen.items()) if n not in withheld]
fhwa_us = {m: num(total, c) for m, (c, _, _) in TYPES.items()}

# ---- ACS 2020-2024 B25046: aggregate vehicles available (households), counties, states, nation.
ev, raw = cached('acs5-2024-b25046.dat', 'acs5-2024-b25046.evidence.json')
acs = {r['GEO_ID']: r for r in csv.DictReader(io.StringIO(raw.decode('utf-8'), newline=''), delimiter='|')}
kw = dict(dataset='ACS5:B25046', label='Vehicles kept by households', unit='vehicles', date='2020–2024',
          note=ev['note'], basis='Published ACS 5-year estimate.', method='ACS 2020-2024 5-year estimates, table B25046, all households (E001).')
val = lambda g: (int(acs[g]['B25046_E001']), int(acs[g]['B25046_M001']))
county_sum, omitted = defaultdict(int), defaultdict(list)
for fips, node in sorted(counties.items()):
    g = f'0500000US{fips}'
    if g not in acs:
        omitted[fips[:2]].append(fips); continue
    v, m = val(g); county_sum[fips[:2]] += v
    out.append(obs(node, 'admin2', 'E001', v, ev, moe=m, **kw))
state_gaps = {}
for s, node in sorted(state_fips.items()):
    v, m = val(f'0400000US{s}')
    gap = v - county_sum[s]
    if gap and not omitted.get(s) or gap < 0:
        raise SystemExit(f'ACS state {s}: counties {county_sum[s]} vs state {v}')
    if gap:
        state_gaps[s] = {'gap': gap, 'omittedCounties': omitted[s]}
    out.append(obs(node, 'admin1', 'E001', v, ev, moe=m, **kw))
v, m = val('0100000US')
if v != sum(val(f'0400000US{s}')[0] for s in state_fips):
    raise SystemExit('ACS states do not add up to the nation')
out.append(obs(us, 'country', 'E001', v, ev, moe=m, **kw))

# ---- New York DMV registrations not yet expired, by body type (state's own register; replaces the withheld FHWA row).
ev, raw = cached('nydmv-registrations.json', 'nydmv-registrations.evidence.json')
GROUPS = {  # DMV body codes (official data dictionary) -> plain group. Every other code goes to OTHER, so groups add up to the total.
    'CARS': ('Cars', {'4DSD', '2DSD', 'SEDN', 'CONV'}), 'SUVS': ('SUVs & wagons', {'SUBN'}), 'PICKUPS': ('Pickups', {'PICK'}),
    'VANS': ('Vans', {'VAN'}), 'SEMI_TRACTORS': ('Semi-truck tractors', {'TRAC'}),
    'WORK_TRUCKS': ('Work trucks', {'DUMP', 'FLAT', 'STAK', 'TANK', 'DELV', 'TOW', 'CMIX', 'UTIL', 'REFG'}),
    'BUSES': ('Buses', {'BUS'}), 'MOTORCYCLES': ('Motorcycles & mopeds', {'MCY', 'MOPD'})}
MEANING = {'CARS': 'Sedans and convertibles (DMV body types 4-door sedan, 2-door sedan, sedan, convertible).', 'SUVS': "DMV body type 'Suburban': SUVs and station wagons.",
           'PICKUPS': 'Pick-up trucks.', 'VANS': "DMV body type 'Van truck'.", 'SEMI_TRACTORS': "DMV body type 'Tractor': the cab of a semi-truck.",
           'WORK_TRUCKS': 'Dump, flat bed, stake, tank, delivery, tow, cement mixer, utility and refrigerator trucks.', 'BUSES': 'Buses (omnibus).',
           'MOTORCYCLES': 'Motorcycles and mopeds.', 'OTHER': 'All other body types, such as all-terrain vehicles and motor homes.', 'TOTAL': 'All vehicles (not boats, snowmobiles or trailers).'}
code_group = {c: g for g, (_, codes) in GROUPS.items() for c in codes}
ny_name = {n['name'].upper().replace(' COUNTY', '').replace('.', ''): n for n in counties.values() if n['parentId'] == 'US-NY'}
tally = defaultdict(lambda: defaultdict(int))
for r in json.loads(raw):
    place = (r.get('county') or '').replace('.', '')
    if place != 'OUT-OF-STATE' and place not in ny_name:
        raise SystemExit(f'NY DMV county not in hierarchy: {place!r}')
    g, n = code_group.get(r.get('body_type'), 'OTHER'), int(r['n'])
    for key in ('US-NY', place):
        tally[key][g] += n; tally[key]['TOTAL'] += n
if sum(tally[k]['TOTAL'] for k in ny_name) + tally['OUT-OF-STATE']['TOTAL'] != tally['US-NY']['TOTAL']:
    raise SystemExit('NY DMV: counties + out-of-state != state total')
for key, t in tally.items():
    if sum(v for g, v in t.items() if g != 'TOTAL') != t['TOTAL']:
        raise SystemExit(f'NY DMV {key}: groups do not add up to the total')
labels = {**{g: l for g, (l, _) in GROUPS.items()}, 'OTHER': 'Other vehicles', 'TOTAL': 'All registered vehicles'}
for key, t in tally.items():
    if key == 'OUT-OF-STATE':
        continue
    node, level = (states['New York'], 'admin1') if key == 'US-NY' else (ny_name[key], 'admin2')
    for g, v in t.items():
        out.append(obs(node, level, g, v, ev, dataset='NYDMV:REG', label=labels[g], unit='vehicles', date=ev['asOf'], year=int(ev['asOf'][:4]),
                       note=f"{MEANING[g]} {ev['note']}", basis='Count of registration records in the state register on the date shown.',
                       method='NY DMV registrations, record type VEH, registration expiration on or after the date shown, grouped by body type.',
                       provenance='official-nydmv'))
ny_dmv = dict(tally['US-NY'])

# ---- Trucks by size, every state except New Hampshire (Census/BTS 2021 VIUS, survey estimate; thousands in the source).
ev, raw = cached('vius2021-gvwr.json', 'vius2021-gvwr.evidence.json')
SIZE = {'D1': ('LIGHT', 'Light trucks: pickups, SUVs & minivans', 'Classes 1–2, up to 10,000 lb: pickups, SUVs, minivans and other light vans.'),
        'D2': ('MEDIUM', 'Medium trucks', 'Classes 3–6, 10,001–26,000 lb: box, delivery and utility trucks.'),
        'D3': ('MEDIUM_HEAVY', 'Medium-heavy trucks', 'Class 7, 26,001–33,000 lb.'),
        'D4': ('HEAVY', 'Heavy trucks, including semi-trucks', 'Class 8, over 33,000 lb: semi-truck tractors and the heaviest trucks.'),
        '00': ('TOTAL', 'All trucks', 'Trucks of every size, Classes 1–8.')}
by_fips = {n['geoid']: n for n in states.values()}
vius = defaultdict(dict)
for r in json.loads(raw):
    vius[r.get('state') or 'US'][r['GVWR']] = (round(float(r['VCOUNT']) * 1000), float(r['VCOUNT_S']))
for g, v in vius.items():
    if abs(sum(v[k][0] for k in ('D1', 'D2', 'D3', 'D4')) - v['00'][0]) > 250:  # thousands rounded to one decimal
        raise SystemExit(f'VIUS {g}: size classes do not add up to all trucks')
for g, v in sorted(vius.items()):
    node, level = (us, 'country') if g == 'US' else (by_fips[g], 'admin1')
    for code, (metric, label, meaning) in SIZE.items():
        n, cv = v[code]
        out.append({**obs(node, level, metric, n, ev, dataset='VIUS:2021', label=label, unit='trucks', date='2021',
                          note=f"{meaning} {ev['note']} Coefficient of variation {cv:g}% (lower is more reliable).", basis='Published VIUS 2021 estimate (thousands, rounded to 100 trucks).',
                          method='VIUS 2021 table VIUS213A, all body types, by gross vehicle weight rating class.', provenance='official-census'),
                    'status': 'estimate', 'coefficientOfVariation': cv})

# ---- People: Census Vintage 2025 resident population, 1 July 2025 (counties, states, nation). Used for per-person ratios.
pop = {}
for name in ('popest2025-states.csv', 'popest2025-counties.csv'):
    ev_pop, raw = cached(name, name.replace('.csv', '.evidence.json'))
    for r in csv.DictReader(io.StringIO(raw.decode('latin-1'))):
        geo = {'010': 'US', '040': r['STATE'], '050': r['STATE'] + r.get('COUNTY', '')}.get(r['SUMLEV'])
        if geo:
            pop[geo] = (int(r['POPESTIMATE2025']), ev_pop)
state_sum = defaultdict(int)
for g, (v, _) in pop.items():
    if len(g) == 5:
        state_sum[g[:2]] += v
for f in state_fips:
    if state_sum[f] != pop[f][0]:
        raise SystemExit(f'Population: counties of {f} do not add up to the state')
if sum(pop[f][0] for f in state_fips) != pop['US'][0]:
    raise SystemExit('Population: states do not add up to the nation')
missing_pop = sorted(f for f in counties if f[:2] in state_fips and f not in pop)
for g, (v, ev_pop) in sorted(pop.items()):
    if g != 'US' and g[:2] not in state_fips:
        continue  # Puerto Rico: outside the 50 states + DC
    node, level = (us, 'country') if g == 'US' else (state_fips[g], 'admin1') if len(g) == 2 else (counties.get(g), 'admin2')
    if node is None:
        raise SystemExit(f'Population: county {g} is not in the hierarchy')
    out.append(obs(node, level, 'POP', v, ev_pop, dataset='CENSUS:POPEST2025', label='People living here', unit='people', date='2025',
                   note=ev_pop['note'], basis='Published Census population estimate.', method='Census Population Estimates Program, Vintage 2025, POPESTIMATE2025.',
                   provenance='official-census') | {'status': 'estimate', 'sector': 'Population'})  # the people category, not automotive

if len({o['id'] for o in out}) != len(out):
    raise SystemExit('Duplicate observation IDs')
(root / 'us-vehicles.json').write_text(json.dumps({'observations': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
summary = {'observations': len(out), 'fhwaUS2024': fhwa_us, 'fhwaWithheld': withheld, 'nyDmvState': ny_dmv, 'viusGeographies': len(vius), 'populationUS2025': pop['US'][0], 'countiesWithoutPopulation': missing_pop, 'acsUS': v, 'acsCounties': sum(1 for o in out if o['level'] == 'admin2'),
           'acsOmittedCounties': {s: x for s, x in omitted.items()}, 'acsStateMinusCounties': state_gaps}
(root / 'us-vehicles-checkpoint.json').write_text(json.dumps({**summary, 'completed': True}, indent=2) + '\n')
print(json.dumps(summary))
