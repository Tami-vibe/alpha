"""ISTAT road accidents (incidenti stradali con lesioni a persone): provinces, regions, Italy 2023-2025 and provincial
capitals 2025. Adapts pulse-italy-aci.py (evidence check, observation shape, sidecar). Reads the cached ZIP only.
Tables: 1.5 (province/region/large comuni, 2023-2025), 1.10 (province/region 2025, cross-check), 1.11 (capitals 2025).
Gates: region = sum of its provinces; Italy = sum of regions = release totals; 1.5 (2025) = 1.10; capital subtotals add up;
large comuni in 1.5 (2025) = 1.11. Capital rows are placed on a comune only when that comune is unambiguous.
Usage: python3 -I scripts/pulse-italy-istat-incidenti.py site-next/src/data/pulse-italy   (needs xlrd, requirements-pulse.txt)"""
import hashlib, io, json, sys, zipfile
from collections import defaultdict
from pathlib import Path

import xlrd

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_geo import ItalyGeo, fold

root = Path(sys.argv[1]).resolve()
ev = json.loads((root / 'cache' / 'istat-incidenti-2025.evidence.json').read_text())
raw = (root / 'cache' / 'istat-incidenti-2025-tavole-incidenti-15ottobre2026.zip').read_bytes()
if hashlib.sha256(raw).hexdigest() != ev['hash']:
    raise SystemExit('ISTAT accidents cache evidence mismatch')
zf = zipfile.ZipFile(io.BytesIO(raw))
def sheets(table):
    name = next(n for n in zf.namelist() if n.endswith(f'/2025_tav{table}.xls'))
    return xlrd.open_workbook(file_contents=zf.read(name)).sheets()

geo = json.loads((root / 'geographies.json').read_text())
g = ItalyGeo(geo)
nodes = {n['id']: n for n in geo['nodes']}
METRICS = ('ACCIDENTS', 'DEATHS', 'INJURED')
# Label spellings in these tables that the shared aliases do not cover.
REGIONS = {'TRENTINO A ADIGE': 'IT-REG-04', 'FRIULI VENEZIA GIULIA': 'IT-REG-06', 'EMILIA ROMAGNA': 'IT-REG-08'}
PROVINCES = {'BARLETTA ANDRI TRANI': 'BARLETTA ANDRIA TRANI', 'BOLZANO BOZEN': 'BOLZANO', 'FORLI CESENA': 'FORLI CESENA'}
AOSTA = 'VALLE D AOSTA/VALLEE D AOSTE'  # one row = province of Aosta and the region (same territory)

def num(v):
    if v == '' or v is None:
        raise SystemExit('Empty cell where a count is required')
    return int(round(float(v)))

def region_of(label):
    f = fold(label)
    if f in REGIONS:
        return REGIONS[f]
    try:
        return g.region_id(label)
    except SystemExit:
        return None

# ---- Table 1.5: three years, provinces then their region row, then ITALIA; then the large-comuni section.
prov, reg, italy, big = {}, {}, None, {}
pending, section = defaultdict(lambda: [0] * 9), 'area'
for sh in sheets('1_05'):
    for r in range(sh.nrows):
        label = str(sh.cell_value(r, 0)).strip()
        cells = [sh.cell_value(r, c) for c in (1, 2, 3, 5, 6, 7, 9, 10, 11)]
        if label.startswith('PROVINCE') or label.startswith('PROVINCIA E REGIONE'):
            continue
        if label.upper().startswith('GRANDI COMUNI') or (section == 'area' and italy and label):
            section = 'big'
        if not label or cells[0] == '':
            continue
        vals = [num(v) for v in cells]
        if section == 'big':
            if label != 'Totale':
                big[label] = vals
            continue
        f = fold(label)
        if f == 'ITALIA':
            italy = vals
        elif f == AOSTA:
            prov['IT-PROV-007'] = reg['IT-REG-02'] = vals
        elif region_of(label):
            gid = region_of(label)
            members = [p for p in pending]
            sums = [sum(prov[p][i] for p in members) for i in range(9)]
            if sums != vals:
                raise SystemExit(f'{label}: provinces {sums} do not add up to the region row {vals}')
            reg[gid] = vals
            pending.clear()
        else:
            node = g.province_node(PROVINCES.get(f, label))
            if node['id'] in prov:
                raise SystemExit(f'Duplicate province {label} -> {node["id"]}')
            prov[node['id']] = vals
            pending[node['id']]
if len(prov) != 107 or len(reg) != 20 or not italy:
    raise SystemExit(f'Expected 107 provinces, 20 regions and Italy; got {len(prov)}, {len(reg)}, {bool(italy)}')
if [sum(v[i] for v in reg.values()) for i in range(9)] != italy:
    raise SystemExit('Regions do not add up to ITALIA')
for year, off in (('2024', 3), ('2025', 6)):
    if dict(zip(METRICS, italy[off:off + 3])) != ev['expectedNational'][year]:
        raise SystemExit(f'ITALIA {year} {italy[off:off + 3]} differs from the release totals {ev["expectedNational"][year]}')

# ---- Table 1.10 (2025) must equal the 2025 columns of 1.5, row by row.
for sh in sheets('1_10'):
    for r in range(sh.nrows):
        label = str(sh.cell_value(r, 0)).strip()
        if not label or sh.cell_value(r, 1) == '' or label.startswith('PROVINCE'):
            continue
        f = fold(label)
        gid = 'IT-PROV-007' if f == AOSTA else 'IT' if f == 'ITALIA' else region_of(label) or g.province_node(PROVINCES.get(f, label))['id']
        want = italy[6:9] if gid == 'IT' else (prov.get(gid) or reg[gid])[6:9]
        if [num(sh.cell_value(r, c)) for c in (1, 2, 3)] != want:
            raise SystemExit(f'Table 1.10 {label} differs from table 1.5 (2025)')

# ---- Capitals: a row is placed on a comune only when the comune is unambiguous (single official capital).
dir_rows = json.loads((root / 'directory-rows.json').read_text())
capitals = [r for r in dir_rows if r['N'] == '1']
by_name = {fold(r['G']): r for r in capitals}
per_unit = defaultdict(list)
for r in capitals:
    per_unit[r['B']].append(r)
def capital_comune(label):
    f = fold(label)
    if f in by_name:
        return by_name[f]
    node = g.province_node(PROVINCES.get(f, label)) if f != AOSTA else nodes['IT-PROV-007']
    unit = per_unit.get(node.get('code'), [])
    return unit[0] if len(unit) == 1 else None
cap, skipped, block = {}, [], []
for sh in sheets('1_11'):
    for r in range(sh.nrows):
        label = str(sh.cell_value(r, 0)).strip()
        if not label or sh.cell_value(r, 1) == '' or label.startswith('CAPOLUOGHI'):
            continue
        vals = [num(sh.cell_value(r, c)) for c in (1, 2, 3)]
        if label.upper().startswith('TOTALE'):
            if label.upper() != 'TOTALE CAPOLUOGHI':
                if [sum(b[i] for b in block) for i in range(3)] != vals:
                    raise SystemExit(f'{label}: capitals do not add up')
                block = []
            continue
        if fold(label) != AOSTA:  # Valle d'Aosta has a single capital and no regional subtotal row
            block.append(vals)
        row = capital_comune(label)
        if not row:
            skipped.append(label); continue
        gid = f'IT-COM-{row["E"]}'
        if gid not in nodes or nodes[gid].get('historical'):
            raise SystemExit(f'Capital {label} -> {gid} is not a current comune')
        cap[gid] = vals
for label, vals in big.items():
    row = capital_comune(label)
    if not row or cap.get(f'IT-COM-{row["E"]}') != vals[6:9]:
        raise SystemExit(f'Large comune {label}: table 1.5 (2025) differs from table 1.11')

# ---- Observations (sidecar, same shape as the ACI rows).
LABEL = {'ACCIDENTS': 'Road accidents with injuries', 'DEATHS': 'Road deaths', 'INJURED': 'People injured on the roads'}
UNIT = {'ACCIDENTS': 'accidents', 'DEATHS': 'people', 'INJURED': 'people'}
NOTE = ('Police-recorded road accidents with at least one person killed or injured (ISTAT-ACI survey). Damage-only crashes are not '
        'counted. Deaths: within 30 days. A comune figure covers that city only, not its province.')
license_ = {'id': 'CC-BY-4.0', 'url': 'https://www.istat.it/note-legali/', 'attribution': 'Fonte: Istat — Incidenti stradali.'}
def obs(gid, level, metric, year, value, table):
    n = nodes.get(gid, {})
    return {'id': f'ISTAT:INCIDENTI:{gid}:{metric}:{year}', 'metricId': f'ISTAT:ROAD:{metric}', 'datasetId': 'ISTAT:INCIDENTI',
            'label': LABEL[metric], 'value': f'{value:,}'.replace(',', '.'), 'valueNumeric': value, 'geographyId': gid,
            'geoid': 'IT' if gid == 'IT' else n.get('geoid') or n.get('code'), 'level': level, 'sector': 'auto', 'date': str(year),
            'year': year, 'unit': UNIT[metric], 'originalUnit': {'ACCIDENTS': 'incidenti', 'DEATHS': 'morti', 'INJURED': 'feriti'}[metric],
            'source': 'ISTAT — Incidenti stradali', 'sourceUrl': ev['sourceUrl'], 'sourceHash': ev['hash'], 'retrievedAt': ev['retrievedAt'],
            'publicationDate': ev['publicationDate'], 'publicationDateSource': ev['pressUrl'], 'license': license_,
            'releaseId': 'ISTAT:INCIDENTI:2025-PROVINCIALE', 'providerSeriesId': f'ISTAT/Incidenti/Tav{table}/{metric}/{gid}/{year}',
            'status': 'actual', 'statusBasis': f'ISTAT table {table}, reconciled to the release totals.',
            'methodology': f'ISTAT table {table} ({ev["tables"][table]}). Annual counts as published; no allocation between areas.',
            'note': NOTE, 'provenance': 'official-istat', 'cadence': 'year', 'partial': False, 'comparisonEligible': True,
            'suppressionStatus': 'not-suppressed', 'qualityFlag': None, 'statisticalDefinition': ev['definitions'][metric]}
rows = []
for (gid, vals), level in [*((x, 'admin2') for x in prov.items()), *((x, 'admin1') for x in reg.items()), ((('IT', italy)), 'country')]:
    for y, off in ((2023, 0), (2024, 3), (2025, 6)):
        rows += [obs(gid, level, m, y, vals[off + i], '1.5') for i, m in enumerate(METRICS)]
big_ids = {f'IT-COM-{capital_comune(l)["E"]}': v for l, v in big.items()}
for gid, vals in big_ids.items():
    for y, off in ((2023, 0), (2024, 3)):
        rows += [obs(gid, 'admin3', m, y, vals[off + i], '1.5') for i, m in enumerate(METRICS)]
for gid, vals in cap.items():
    rows += [obs(gid, 'admin3', m, 2025, vals[i], '1.11') for i, m in enumerate(METRICS)]
if len({o['id'] for o in rows}) != len(rows):
    raise SystemExit('Duplicate observation IDs')
(root / 'istat-incidenti.json').write_text(json.dumps({'observations': rows}, ensure_ascii=False, separators=(',', ':')) + '\n')
from pulse_italy_places import sidecar_counts
sidecar_counts(root)
(root / 'istat-incidenti-checkpoint.json').write_text(json.dumps({
    'source': ev['source'], 'hash': ev['hash'], 'observations': len(rows), 'provinces': len(prov), 'regions': len(reg),
    'capitalsPlaced': len(cap), 'largeComuniWithHistory': len(big_ids), 'capitalsNotPlaced': skipped,
    'capitalsNotPlacedReason': 'Province has more than one official capital (ISTAT flag), so the row cannot be tied to one comune.',
    'italy2025': dict(zip(METRICS, italy[6:9])), 'completed': True}, indent=2, ensure_ascii=False) + '\n')
print(json.dumps({'observations': len(rows), 'provinces': len(prov), 'regions': len(reg), 'capitals': len(cap), 'skipped': skipped,
                  'large': len(big_ids), 'italy2025': italy[6:9]}, ensure_ascii=False))
