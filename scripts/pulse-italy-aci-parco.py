"""ACI Autoritratto 2025 vehicle fleet (consistenza al 31/12/2025): cars, motorcycles and all
vehicles for every comune, provincia, regione and Italy that ACI publishes. Adapts
pulse-italy-aci.py (evidence check, sidecar, checkpoint). Reads the cached ZIP only; never
downloads. Published cells are kept as-is; arithmetic gaps are recorded, never allocated.
Usage: python3 scripts/pulse-italy-aci-parco.py site-next/src/data/pulse-italy"""
import hashlib, io, json, re, sys, unicodedata, zipfile
from collections import defaultdict
from pathlib import Path

root = Path(sys.argv[1]).resolve()
archive = root / 'cache' / 'aci-autoritratto-2025-parco.zip'
evidence = json.loads((root / 'cache' / 'aci-autoritratto-2025-parco.evidence.json').read_text())
raw = archive.read_bytes()
if hashlib.sha256(raw).hexdigest() != evidence['hash']:
    raise SystemExit('ACI Autoritratto cache evidence mismatch')
if evidence.get('sourceUrl') != 'https://aci.gov.it/app/uploads/2026/06/Autoritratto2025_Parco_veicolare.zip' or evidence.get('period') != '2025':
    raise SystemExit('Unexpected ACI Autoritratto source or period')

# Shared minimal XLSX reader (scripts/pulse_italy_xlsx.py).
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_xlsx import Workbook
sheet = Workbook(zipfile.ZipFile(io.BytesIO(raw)).read(evidence['workbook'])).sheet

def num(v):
    return int(float(v)) if v not in (None, '') else 0

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_geo import ItalyGeo, fold

CATS = ('AUTOVETTURE', 'MOTOCICLI', 'TOTALE')

# --- Province sheet: provinces, region "Totale" rows, national row ---
prov_sheet = sheet(evidence['sheets']['province'])
head = prov_sheet[2]
pcol = {('TOTALE' if v.strip() == 'Totale' else v.strip()): k for k, v in head.items()}
if not all(c in pcol for c in CATS):
    raise SystemExit(f'Province header changed: {head}')
AREAS = {'ITALIA NORD-OCCIDENTALE', 'ITALIA NORD-ORIENTALE', 'ITALIA CENTRALE', 'ITALIA MERIDIONALE', 'ITALIA INSULARE', 'NON DEFINITO'}
provinces, regions, national, unplaced = {}, {}, None, defaultdict(int)
region = None
for row in prov_sheet[3:]:
    if row.get(pcol['AUTOVETTURE']) == 'AUTOVETTURE':  # repeated header
        continue
    vals = {c: num(row.get(pcol[c])) for c in CATS}
    if row.get('B', '').startswith('Totale NAZIONALE'):
        national = vals
        continue
    if row.get('B'):
        region = row['B'].strip()
    name = (row.get('C') or '').strip()
    if name == 'Totale':
        regions[region] = vals
    elif name in AREAS:
        if name == 'NON DEFINITO':
            for c in CATS:
                unplaced[c] += vals[c]
    elif name:
        provinces[(region, name)] = vals
# "NON DEFINITO" = vehicles with no known residence: kept in the national total, never assigned to a place.
undefined_region = regions.pop('NON DEFINITO', None)
provinces = {k: v for k, v in provinces.items() if k[0] != 'NON DEFINITO'}
if national != evidence['expectedNational']:
    raise SystemExit(f'National reconciliation failed: {national} vs {evidence["expectedNational"]}')

# --- Geography mapping (ISTAT nodes) ---
geo = json.loads((root / 'geographies.json').read_text())
nodes = geo['nodes']
italy = ItalyGeo(geo)
admin2 = italy.admin2
province_node, region_id = italy.province_node, italy.region_id

prov_ids = {}
for (reg, name) in provinces:
    node = province_node(name)
    if node['id'] in prov_ids.values():
        raise SystemExit(f'Two ACI provinces map to {node["id"]}')
    prov_ids[(reg, name)] = node['id']
reg_ids = {reg: region_id(reg) for reg in regions}
liguria = regions.get(next(r for r in regions if fold(r) == 'LIGURIA'))
if liguria != evidence['expectedLiguria']:
    raise SystemExit(f'Liguria reconciliation failed: {liguria}')

# --- Comune sheet ---
com_sheet = sheet(evidence['sheets']['comuni'])
chead = com_sheet[2]
ccol = {('TOTALE' if v.strip() == 'Totale' else v.strip()): k for k, v in chead.items()}
if not all(c in ccol for c in CATS):
    raise SystemExit(f'Comune header changed: {chead}')
by_parent = defaultdict(list)
for n in nodes:
    if n['level'] == 'admin3':
        by_parent[n['parentId']].append(n)
admin2_by_id = italy.admin2_by_id
def comune_key(s):
    return fold(s).split('/')[0].strip()
# Deterministic spelling rules only; a rule counts as a match only when it finds exactly one comune.
CONNECTORS = {'DI', 'DEL', 'DELLA', 'DELLE', 'DEGLI', 'DEI', 'DE', 'D', 'SULLA', 'SUL', 'SULLO', 'IN', 'AL', 'ALLA', 'ALLO', 'A', 'E'}
def loose(s):
    return tuple(t for t in fold(s).split() if t not in CONNECTORS)
def name_keys(node_name):
    parts = [node_name] + re.split(r'[/]', node_name) + re.split(r'-', node_name.split('/')[0])
    return {loose(p) for p in parts if p.strip()}
def aci_variants(name):
    toks = loose(name)
    out = {toks}
    if 'S' in toks:
        for saint in ('SAN', 'SANTA', 'SANTO', 'SANT'):
            out.add(tuple(saint if t == 'S' else t for t in toks))
    return out
def loose_hits(pool, name):
    want = aci_variants(name)
    return [n for n in pool if name_keys(n['name']) & want]
# ACI short spellings and official renames, each checked by hand against the ISTAT directory (audit 2026-11-21).
# A name is placed only if it equals exactly one current comune in the region. 2026 mergers (Lirio, Castegnero, Nanto) are not listed.
ACI_NAMES = {
    ('ALESSANDRIA', 'MURISENGO'): 'Murisengo Monferrato', ('ASTI', "VIALE D'ASTI"): 'Viale',
    ('BERGAMO', 'SOTTOILMONTEGIOVANNIXXIII'): 'Sotto il Monte Giovanni XXIII',
    ('CREMONA', "CORTE DE' CORTESI CIGNONE"): "Corte de' Cortesi con Cignone", ('CREMONA', 'GRUMELLO CREMONESE UNITI'): 'Grumello Cremonese ed Uniti',
    ('VARESE', 'BARDELLO MALGESSO BRE.'): 'Bardello con Malgesso e Bregano', ('VARESE', 'MACCAGNO PINO VEDDASCA'): 'Maccagno con Pino e Veddasca',
    ('IMPERIA', 'BAIARDO'): 'Bajardo', ('SAVONA', 'CASTELVECCHIO ROCCA BARB.'): 'Castelvecchio di Rocca Barbena',
    ('UDINE', 'FIUMICELLO VILLA VICENTIN'): 'Fiumicello Villa Vicentina', ('BOLZANO', 'MONTAGNA'): 'Montagna sulla strada del vino',
    ('BOLZANO', 'TRODENA PARCO NATURALE'): 'Trodena nel parco naturale', ('TRENTO', 'PRIMIERO S MART CASTROZZA'): 'Primiero San Martino di Castrozza',
    ('VICENZA', 'POIANA MAGGIORE'): 'Pojana Maggiore', ("FORLI'-CESENA", 'CASTROCARO TERME T.D.SOLE'): 'Castrocaro Terme e Terra del Sole',
    ('RIETI', 'PAGANICO'): 'Paganico Sabino', ('PESCARA', 'S.VALENTINO ABRUZZO'): 'San Valentino in Abruzzo Citeriore',
    ('TERAMO', 'CASTIGLIONE MESS.RAIMONDO'): 'Castiglione Messer Raimondo', ('CATANZARO', 'S.ANDREA JONIO'): "Sant'Andrea Apostolo dello Ionio",
    ('CATANZARO', 'S.CATERINA JONIO'): 'Santa Caterina dello Ionio', ('CATANZARO', 'SAN VITO SULLO JONIO'): 'San Vito sullo Ionio',
    ('COSENZA', 'CASSANO ALLO JONIO'): "Cassano all'Ionio", ('REGGIO CALABRIA', "SANT'ILARIO DELLO JONIO"): "Sant'Ilario dello Ionio",
    ('MESSINA', 'MOJO ALCANTARA'): 'Moio Alcantara', ('PALERMO', 'SAN GIUSEPPE IATO'): 'San Giuseppe Jato',
    ('SASSARI', "NUGHEDU DI SAN NICOLO'"): 'Nughedu San Nicolò', ('SASSARI', "TRINITA' AGULTU VIGNOLA"): "Trinità d'Agultu e Vignola",
}
comuni, unmatched, loose_matches = {}, [], []
reg = prov = None
for row in com_sheet[3:]:
    if row.get(ccol['AUTOVETTURE']) == 'AUTOVETTURE':  # repeated header
        continue
    if row.get('B'):
        reg = row['B'].strip()
    if row.get('C'):
        prov = row['C'].strip()
    name = (row.get('D') or '').strip()
    if not name or name.startswith('Totale') or (reg, prov) not in prov_ids:
        if name and not name.startswith('Totale'):
            unmatched.append(f'{prov}/{name} (province not published)')
        continue
    vals = {c: num(row.get(ccol[c])) for c in CATS}
    pid = prov_ids[(reg, prov)]
    # Search the province first, then its whole region (Sardinian comuni moved province in 2026).
    pool = [n for n in by_parent[pid] if not n.get('historical')]
    hits = [n for n in pool if comune_key(n['name']) == comune_key(name)]
    if not hits:
        rid = admin2_by_id[pid]['parentId']
        pool = [n for p in admin2 if p['parentId'] == rid for n in by_parent[p['id']] if not n.get('historical')]
        hits = [n for n in pool if comune_key(n['name']) == comune_key(name)]
    if not hits:
        pool = [n for n in by_parent[pid] if not n.get('historical')]
        hits = loose_hits(pool, name)
        if len(hits) == 1:
            loose_matches.append(f'{prov}/{name} -> {hits[0]["name"]}')
    if not hits and (prov, name) in ACI_NAMES:
        want = comune_key(ACI_NAMES[(prov, name)]); rid = admin2_by_id[pid]['parentId']
        hits = [n for p in admin2 if p['parentId'] == rid for n in by_parent[p['id']] if not n.get('historical') and comune_key(n['name']) == want]
        if len(hits) == 1:
            loose_matches.append(f'{prov}/{name} -> {hits[0]["name"]} (checked name table)')
        else:
            raise SystemExit(f'Checked name {prov}/{name} found {len(hits)} comuni')
    if len(hits) != 1:
        unmatched.append(f'{prov}/{name}')
        continue
    gid = hits[0]['id']
    if gid in comuni:
        raise SystemExit(f'Two ACI comuni map to {gid}')
    comuni[gid] = (hits[0], vals, prov_ids[(reg, prov)])
if sum('(checked name table)' in m for m in loose_matches) != len(ACI_NAMES):
    raise SystemExit('A checked ACI name was not found in the workbook')
genova = next((v for n, v, _ in comuni.values() if n['id'] and fold(n['name']) == 'GENOVA'), None)
if genova != evidence['expectedGenovaComune']:
    raise SystemExit(f'Genova comune reconciliation failed: {genova}')

# Arithmetic notes (published cells kept; nothing allocated).
com_sum = defaultdict(lambda: dict.fromkeys(CATS, 0))
for _, vals, pid in comuni.values():
    for c in CATS:
        com_sum[pid][c] += vals[c]
prov_gaps = {pid: {'published': provinces[k], 'matchedComuniSum': dict(com_sum[pid])} for k, pid in prov_ids.items() if dict(com_sum[pid]) != provinces[k]}
reg_sum = {c: sum(v[c] for v in regions.values()) for c in CATS}
national_note = {'published': national, 'regionSum': reg_sum, 'notAssignedToAProvince': dict(unplaced), 'undefinedRegionRow': undefined_region}

# --- Observations ---
release = 'ACI:AUTORITRATTO:2025'
license_ = {'id': 'ACI-Autoritratto', 'url': evidence['indexUrl'], 'attribution': 'Automobile Club d’Italia — Autoritratto 2025 / PRA.', 'redistribution': 'restricted'}
MEASURES = {
    'AUTOVETTURE': ('Registered cars', 'Passenger cars on the PRA at 31 December 2025 — vehicles, not owners.'),
    'MOTOCICLI': ('Registered motorcycles', 'Motorcycles on the PRA at 31 December 2025. Mopeds (ciclomotori) are not on the PRA and are not included.'),
    'TOTALE': ('All registered vehicles', 'Every vehicle category on the PRA at 31 December 2025: cars, motorcycles, trucks, buses, trailers, tractors and special vehicles.'),
}
def observation(gid, geoid, level, metric, value):
    label, meaning = MEASURES[metric]
    return {
        'id': f'ACI:PARCO:{gid}:{metric}:2025', 'metricId': f'ACI:PARCO:{metric}', 'datasetId': 'ACI:AUTORITRATTO',
        'label': label, 'value': f'{value:,}'.replace(',', '.'), 'valueNumeric': value,
        'geographyId': gid, 'geoid': geoid, 'level': level, 'sector': 'auto', 'date': '2025', 'year': 2025,
        'unit': 'vehicles', 'originalUnit': f'veicoli iscritti al PRA ({metric.lower()})', 'source': 'ACI Autoritratto / PRA',
        'sourceUrl': evidence['sourceUrl'], 'sourceHash': evidence['hash'], 'retrievedAt': evidence['retrievedAt'],
        'publicationDate': evidence['publicationDate'], 'publicationDateSource': evidence['indexUrl'], 'license': license_,
        'releaseId': release, 'providerSeriesId': f'ACI/Autoritratto/2025/{metric}/{gid}',
        'status': 'actual', 'statusBasis': 'Published ACI Autoritratto 2025 fleet tables (Parco_veicolare_2025.xlsx); reconciled to the national, Liguria and Genova cells.',
        'methodology': 'Stock of vehicles registered on the PRA at 31/12/2025 by residence of the registered owner, as published per comune, provincia and regione. No parent-to-child allocation.',
        'note': meaning, 'statisticalDefinition': meaning,
        'provenance': 'official-aci', 'cadence': 'year', 'partial': False, 'comparisonEligible': False,
        'suppressionStatus': 'not-suppressed', 'qualityFlag': None,
    }
observations = []
for (gid_node, vals, _) in sorted(comuni.values(), key=lambda t: t[0]['id']):
    observations += [observation(gid_node['id'], gid_node.get('geoid') or gid_node['code'], 'admin3', m, vals[m]) for m in CATS]
for key, pid in sorted(prov_ids.items(), key=lambda t: t[1]):
    node = admin2_by_id[pid]
    observations += [observation(pid, node.get('geoid') or node['code'], 'admin2', m, provinces[key][m]) for m in CATS]
for name, rid in sorted(reg_ids.items(), key=lambda t: t[1]):
    observations += [observation(rid, rid, 'admin1', m, regions[name][m]) for m in CATS]
observations += [observation('IT', 'IT', 'country', m, national[m]) for m in CATS]
if len({o['id'] for o in observations}) != len(observations):
    raise SystemExit('Duplicate observation IDs')

(root / 'aci-parco.json').write_text(json.dumps({'observations': observations}, ensure_ascii=False, separators=(',', ':')) + '\n')
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_places import sidecar_counts
sidecars = sidecar_counts(root)
(root / 'aci-parco-checkpoint.json').write_text(json.dumps({
    'provider': 'ACI Autoritratto / PRA', 'period': '2025', 'sourceUrl': evidence['sourceUrl'], 'hash': evidence['hash'],
    'national': national, 'liguria': liguria, 'genovaComune': genova,
    'regions': len(reg_ids), 'provinces': len(prov_ids), 'comuni': len(comuni), 'observations': len(observations),
    'unmatchedComuni': unmatched, 'spellingRuleMatches': loose_matches, 'sidecars': sidecars,
    'sourceArithmeticNotes': {'provinceVsMatchedComuni': prov_gaps, 'national': national_note},
    'completed': True,
}, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({'imported': len(observations), 'regions': len(reg_ids), 'provinces': len(prov_ids), 'comuni': len(comuni),
                  'unmatchedComuni': len(unmatched), 'provinceGaps': len(prov_gaps), 'national': national, 'liguria': liguria, 'genova': genova}))
