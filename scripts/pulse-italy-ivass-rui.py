"""Insurance agent and broker offices per comune (IVASS RUI public register, CC BY 4.0).
Adapts pulse-italy-istat-incidenti.py (evidence check, observation shape, sidecar). Reads the cached ZIP only.
Counts active registrations (INOPERATIVO = 0) in section A (agents) and B (brokers); an office is a distinct address in a
comune, because an agency firm and its agents often register the same address. Comune rows aggregate published records;
province, region and Italy rows are sums of placed offices (labelled calculated). Names that are not ISTAT comuni
(districts such as Mestre, comuni merged since registration) are never guessed: they are reported as not placed.
The register holds personal data: only counts leave this script.
Usage: python3 -I scripts/pulse-italy-ivass-rui.py site-next/src/data/pulse-italy 2026-11-21"""
import csv, hashlib, io, json, re, sys, zipfile
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_geo import fold

root, day = Path(sys.argv[1]).resolve(), sys.argv[2]
ev = json.loads((root / 'cache' / f'ivass-rui-{day}.evidence.json').read_text())
raw = (root / 'cache' / f'ivass-rui-{day}.zip').read_bytes()
if hashlib.sha256(raw).hexdigest() != ev['hash']:
    raise SystemExit('IVASS RUI cache evidence mismatch')
zf = zipfile.ZipFile(io.BytesIO(raw))
def table(name):
    return csv.DictReader(io.StringIO(zf.read(name).decode('utf-8'), newline=''), delimiter=';')

active = {r['NUMERO_ISCRIZIONE_RUI'] for r in table('ELENCO_INTERMEDIARI.csv') if r['INOPERATIVO'] == '0'}
geo = json.loads((root / 'geographies.json').read_text())
nodes = {n['id']: n for n in geo['nodes'] + ([geo['country']] if geo.get('country') else [])}
dir_rows = json.loads((root / 'directory-rows.json').read_text())
# ISTAT comuni by (name, plate) and by name; a plate's region, so outdated plates (e.g. Sardinia) can still be checked.
by_name_plate, by_name, plate_region = {}, defaultdict(list), {}
for r in dir_rows:
    for n in {fold(r['G']), fold(r['F'])} | set(fold(r['F']).split('/')):
        by_name_plate[(n.strip(), r['O'])] = r
        by_name[n.strip()].append(r)
    plate_region[r['O']] = r['A']
OLD_PLATES = {'OT': '20', 'OG': '20', 'VS': '20', 'CI': '20', 'SU': '20'}  # pre-2026 Sardinian plates -> Sardegna

def comune(name, plate):
    variants = [fold(name)] + [fold(p) for p in re.split(r'\s+-\s+|/', name) if p.strip()]
    for v in variants:
        if (v, plate) in by_name_plate:
            return by_name_plate[(v, plate)]
    region = plate_region.get(plate) or OLD_PLATES.get(plate)
    for v in variants:  # outdated plate: accept only a unique name inside the same region
        hits = {r['E']: r for r in by_name.get(v, []) if r['A'] == region}
        if len(hits) == 1:
            return next(iter(hits.values()))
    return None

offices = defaultdict(set)          # (comuneId, section) -> distinct address keys
unplaced = Counter()
rows = 0
for r in table('ELENCO_SEDI.csv'):
    reg, section = r['NUMERO_ISCRIZIONE_INT'], r['NUMERO_ISCRIZIONE_INT'][:1]
    if section not in 'AB' or reg not in active:
        continue
    rows += 1
    c = comune(r['COMUNE_SEDE'], r['PROVINCIA_SEDE'])
    if not c:
        unplaced[f"{r['COMUNE_SEDE']} ({r['PROVINCIA_SEDE']})"] += 1
        continue
    gid = f"IT-COM-{c['E']}"
    if gid not in nodes or nodes[gid].get('historical'):
        raise SystemExit(f'{gid} is not a current comune')
    offices[(gid, section)].add(re.sub(r'[^A-Z0-9]', '', fold(r['INDIRIZZO_SEDE'] or '')))
if sum(unplaced.values()) > 0.02 * rows:
    raise SystemExit(f'Too many offices not placed: {sum(unplaced.values())} of {rows}')

METRIC = {'A': 'AGENT_OFFICES', 'B': 'BROKER_OFFICES', 'AB': 'OFFICES'}
LABEL = {'AGENT_OFFICES': 'Insurance agent offices', 'BROKER_OFFICES': 'Insurance broker offices', 'OFFICES': 'Insurance agent & broker offices'}
counts = defaultdict(Counter)       # geographyId -> metric -> n
for gid in {g for g, _ in offices}:
    a, b = offices.get((gid, 'A'), set()), offices.get((gid, 'B'), set())
    vals = {'AGENT_OFFICES': len(a), 'BROKER_OFFICES': len(b), 'OFFICES': len(a | b)}
    chain = [gid]
    while nodes[chain[-1]].get('parentId') and nodes[chain[-1]]['parentId'] != 'world':
        chain.append(nodes[chain[-1]]['parentId'])
    for g in chain:
        counts[g].update(vals)
license_ = {'id': 'CC-BY-4.0', 'url': 'https://creativecommons.org/licenses/by/4.0/', 'attribution': ev['attribution']}
NOTE = ('Offices of insurance agents (RUI section A) and brokers (section B) that are active in the register. One office = one '
        'distinct address in the comune. Banks, post offices and agents\' collaborators are not included.')
out = []
for gid, vals in sorted(counts.items()):
    n = nodes[gid]
    level = 'country' if gid == 'IT' else n['level']
    calc = level != 'admin3'
    for metric, v in vals.items():
        out.append({'id': f'IVASS:RUI:{gid}:{metric}:{day}', 'metricId': f'IVASS:RUI:{metric}', 'datasetId': 'IVASS:RUI',
                    'label': LABEL[metric], 'value': str(v), 'valueNumeric': v, 'geographyId': gid,
                    'geoid': 'IT' if gid == 'IT' else n.get('geoid') or n.get('code'), 'level': level, 'sector': 'auto',
                    'date': day, 'year': int(day[:4]), 'unit': 'offices', 'originalUnit': 'sedi (indirizzi distinti)',
                    'source': 'IVASS — RUI', 'sourceUrl': ev['sourceUrl'], 'sourceHash': ev['hash'], 'retrievedAt': ev['retrievedAt'],
                    'publicationDate': day, 'license': license_, 'releaseId': f'IVASS:RUI:{day}',
                    'providerSeriesId': f'IVASS/RUI/{metric}/{gid}/{day}', 'status': 'actual',
                    'statusBasis': 'Calculated: sum of offices placed in this area\'s comuni.' if calc else 'Count of register records for this comune.',
                    'methodology': 'Daily public RUI export; active registrations only; distinct addresses per comune.',
                    'note': NOTE, 'provenance': 'official-ivass', 'cadence': 'snapshot', 'partial': calc and bool(unplaced),
                    'comparisonEligible': False, 'suppressionStatus': 'not-suppressed', 'qualityFlag': 'calculated' if calc else None,
                    'statisticalDefinition': LABEL[metric]})
(root / 'ivass-rui.json').write_text(json.dumps({'observations': out}, ensure_ascii=False, separators=(',', ':')) + '\n')
from pulse_italy_places import sidecar_counts
sidecar_counts(root)
summary = {'activeOfficeRecords': rows, 'officesNotPlaced': sum(unplaced.values()), 'notPlacedNames': unplaced.most_common(25),
           'comuni': sum(1 for o in out if o['level'] == 'admin3' and o['metricId'].endswith(':OFFICES')),
           'italy': dict(counts['IT']), 'observations': len(out)}
(root / 'ivass-rui-checkpoint.json').write_text(json.dumps({**summary, 'source': ev['source'], 'hash': ev['hash'], 'completed': True}, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({k: v for k, v in summary.items() if k != 'notPlacedNames'}, ensure_ascii=False))
