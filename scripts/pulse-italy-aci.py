"""ACI Auto-Trend monthly provincial PRA ingest. Adapts pulse-italy-movimprese.py
append/evidence/places pattern. Reads cached aci-autotrend-<YYYY-MM>.pdf (+ layout text);
never downloads. Imports prime iscrizioni, passaggi (net of minivolture) and radiazioni
for every published province/region/Italy. Preserves existing observation IDs.
Usage: python3 scripts/pulse-italy-aci.py site-next/src/data/pulse-italy [YYYY-MM]  (default 2026-10)
Each month is the figure as first published in that month's report; ACI may revise it in later reports."""
import hashlib, json, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path

root = Path(sys.argv[1]).resolve()
period = sys.argv[2] if len(sys.argv) > 2 else '2026-10'
if not re.fullmatch(r'20\d{2}-(0[1-9]|1[0-2])', period):
    raise SystemExit('Period must look like 2026-10')
pdf = root / 'cache' / f'aci-autotrend-{period}.pdf'
txt = root / 'cache' / f'aci-autotrend-{period}.txt'
evidence = json.loads((root / 'cache' / f'aci-autotrend-{period}.evidence.json').read_text())
raw = pdf.read_bytes()
if hashlib.sha256(raw).hexdigest() != evidence['hash']:
    raise SystemExit('ACI Auto-Trend cache evidence mismatch')
if not re.fullmatch(r'https://aci\.gov\.it/app/uploads/20\d{2}/\d{2}/autotrend-\d{2}-\d{2}\.pdf', evidence.get('sourceUrl', '')):
    raise SystemExit('Unexpected ACI source URL')
if evidence.get('period') != period:
    raise SystemExit('Unexpected ACI period')
if not txt.exists():
    raise SystemExit(f'Missing layout text; run: pdftotext -layout cache/aci-autotrend-{period}.pdf cache/aci-autotrend-{period}.txt')

text = txt.read_text(encoding='utf-8', errors='replace')
parts = text.split("FORMALITA' PRA AUTOVETTURE NELLE PROVINCE")
if len(parts) < 2:
    raise SystemExit('Provincial Autovetture table not found')
block = parts[1]
# The table title must name this month. A wrong printed year is accepted only when the evidence records it and why.
printed = re.match(r'\s*\(([^)]+)\)', block)
if not printed or (printed.group(1).strip().lower() != evidence['periodLabel'].lower()
                   and f"({printed.group(1).strip()})" not in evidence.get('tableHeaderAsPrinted', '')):
    raise SystemExit(f'Province table title {printed and printed.group(1)!r} does not match {evidence["periodLabel"]!r}')
italia = re.search(r'ITALIA\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)', block)
if not italia:
    raise SystemExit('National ITALIA row missing from provincial table')
cut = block[:italia.end()]

def num(s: str) -> int:
    return int(s.replace('.', '').replace(' ', ''))

national = {
    'FIRST_REG': num(italia.group(1)),
    'OWNERSHIP_TRANSFER': num(italia.group(2)),
    'DEREGISTRATION': num(italia.group(3)),
}
if 'expectedNational' in evidence and national != evidence['expectedNational']:
    raise SystemExit(f'National reconciliation failed: {national} vs {evidence["expectedNational"]}')
# Independent check inside the same report: the national monthly table of net ownership transfers (columns: years, with
# % change columns after the 2nd and later years) must give the same number for this month.
MESI = ['GENNAIO', 'FEBBRAIO', 'MARZO', 'APRILE', 'MAGGIO', 'GIUGNO', 'LUGLIO', 'AGOSTO', 'SETTEMBRE', 'OTTOBRE', 'NOVEMBRE', 'DICEMBRE']
nat = re.search(r"PASSAGGI DI PROPRIETA' AUTOVETTURE AL NETTO DELLE\s+MINIVOLTURE\s+Tabella \d+\s+MESI\s+(\d{4})\s+(\d{4})\s+(\d{4})(.*?)TOTALE", text, re.S)
if not nat:
    raise SystemExit('National monthly transfers table not found')
years = [int(nat.group(i)) for i in (1, 2, 3)]
row = re.search(rf'^\s*{MESI[int(period[5:]) - 1]}\s+(.+)$', nat.group(4), re.M | re.I)
cells = row.group(1).split() if row else []
col = {years[0]: 0, years[1]: 1, years[2]: 3}.get(int(period[:4]))
# Same-report tables can differ by 1-2 units (source rounding, as with region rows); a larger gap stops the import.
if col is None or len(cells) <= col or abs(num(cells[col]) - national['OWNERSHIP_TRANSFER']) > 2:
    raise SystemExit(f'Provincial ITALIA transfers {national["OWNERSHIP_TRANSFER"]} do not match the national monthly table {cells}')

# Whole-word plate codes: some reports print Barletta-Andria-Trani as 'BAT', which must not be read as 'AT' (Asti).
prov_rows = [('BT' if plate == 'BAT' else plate, *rest) for plate, *rest in
             re.findall(r'\b([A-Z]{2,3})\s*\(([^)]+)\)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)', cut)]
reg_rows = re.findall(
    r'^(PIEMONTE|VALLE D\'AOSTA|LOMBARDIA|TRENTINO A\.A\.|VENETO|FRIULI V\.G\.|LIGURIA|EMILIA ROMAGNA|TOSCANA|UMBRIA|MARCHE|LAZIO|ABRUZZO|MOLISE|CAMPANIA|PUGLIA|BASILICATA|CALABRIA|SICILIA|SARDEGNA)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*$',
    cut, re.M)
if len(prov_rows) != 107:  # every current Auto-Trend lists 107 provinces (incl. FO and SU plates)
    raise SystemExit(f'Too few province rows: {len(prov_rows)}')

geo = json.loads((root / 'geographies.json').read_text())
dir_rows = json.loads((root / 'directory-rows.json').read_text())
plate_to_code = {}
for r in dir_rows:
    plate_to_code.setdefault(r['O'], r['C'].zfill(3))
# ACI still publishes FO (Forlì) and SU (Sud Sardegna) under PRA plate codes.
PLATE_ALIAS = {'FO': 'FC', 'SU': '111'}
by_hist = {}
for n in geo['nodes']:
    if n.get('level') != 'admin2':
        continue
    by_hist[n['code']] = n
    if n.get('historicalProvinceCode'):
        by_hist[n['historicalProvinceCode']] = n
by_hist['111'] = next(n for n in geo['nodes'] if n['id'] == 'IT-PROV-111')

def fold(s: str) -> str:
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', s.upper().replace("'", '').replace('’', '').replace('-', ' ')).strip()

REGIONS = {
    'PIEMONTE': 'IT-REG-01', "VALLE D'AOSTA": 'IT-REG-02', 'LOMBARDIA': 'IT-REG-03',
    'TRENTINO A.A.': 'IT-REG-04', 'VENETO': 'IT-REG-05', 'FRIULI V.G.': 'IT-REG-06',
    'LIGURIA': 'IT-REG-07', 'EMILIA ROMAGNA': 'IT-REG-08', 'TOSCANA': 'IT-REG-09',
    'UMBRIA': 'IT-REG-10', 'MARCHE': 'IT-REG-11', 'LAZIO': 'IT-REG-12',
    'ABRUZZO': 'IT-REG-13', 'MOLISE': 'IT-REG-14', 'CAMPANIA': 'IT-REG-15',
    'PUGLIA': 'IT-REG-16', 'BASILICATA': 'IT-REG-17', 'CALABRIA': 'IT-REG-18',
    'SICILIA': 'IT-REG-19', 'SARDEGNA': 'IT-REG-20',
}
reg_nodes = {n['id']: n for n in geo['nodes'] if n['level'] == 'admin1'}

MEASURES = [
    ('FIRST_REG', 'PRA first registrations (new cars)', 'Prime iscrizioni di autovetture nuove di fabbrica al lordo delle Km. 0. PRA first registrations — not dealer retail sales.'),
    ('OWNERSHIP_TRANSFER', 'PRA ownership transfers (net of minivolture)', 'Passaggi di proprietà al netto delle minivolture e al lordo delle Km. 0. Used-market ownership transfers — not new vehicle sales.'),
    ('DEREGISTRATION', 'PRA deregistrations', 'Radiazioni di autovetture dal PRA. Vehicle deregistrations — not sales.'),
]

prov_vals, prov_meta = {}, {}
for plate, label, a, b, c in prov_rows:
    code = PLATE_ALIAS.get(plate, plate_to_code.get(plate))
    if plate == 'SU':
        code = '111'
    elif plate == 'FO':
        code = plate_to_code['FC']
    node = by_hist.get(code) if code else None
    if not node:
        raise SystemExit(f'Unmapped ACI province plate {plate} ({label})')
    vals = {'FIRST_REG': num(a), 'OWNERSHIP_TRANSFER': num(b), 'DEREGISTRATION': num(c)}
    if node['id'] in prov_vals:
        raise SystemExit(f'Duplicate province mapping for {plate} → {node["id"]}')
    prov_vals[node['id']] = vals
    prov_meta[node['id']] = node

como = prov_vals.get('IT-PROV-013')
if 'expectedComo' in evidence and como != evidence['expectedComo']:
    raise SystemExit(f'Como reconciliation failed: {como}')

reg_vals = {}
for name, a, b, c in reg_rows:
    gid = REGIONS[name]
    reg_vals[gid] = {'FIRST_REG': num(a), 'OWNERSHIP_TRANSFER': num(b), 'DEREGISTRATION': num(c)}
if 'expectedLombardia' in evidence and reg_vals.get('IT-REG-03') != evidence['expectedLombardia']:
    raise SystemExit(f'Lombardia reconciliation failed: {reg_vals.get("IT-REG-03")}')

# Keep every published cell as-is. ACI's printed region rows can differ from the sum of their
# province rows by 1–2 units (source rounding); do not allocate or rewrite either side.
# A larger gap (> 0.5%) means a parsing error, so the import stops.
from_prov = defaultdict(lambda: {'FIRST_REG': 0, 'OWNERSHIP_TRANSFER': 0, 'DEREGISTRATION': 0})
for gid, vals in prov_vals.items():
    parent = prov_meta[gid]['parentId']
    for k, v in vals.items():
        from_prov[parent][k] += v
region_mismatches = {gid: {'published': vals, 'provinceSum': dict(from_prov[gid])} for gid, vals in reg_vals.items() if dict(from_prov[gid]) != vals}
for gid, d in region_mismatches.items():
    for k, v in d['published'].items():
        if abs(d['provinceSum'][k] - v) > max(2, 0.005 * v):
            raise SystemExit(f'{gid} {k}: published {v} vs province sum {d["provinceSum"][k]} — check the parser')
region_sum = {k: sum(v[k] for v in reg_vals.values()) for k in national}
national_mismatch = region_sum != national

year = int(period[:4])
source_url = evidence['sourceUrl']
press = evidence.get('pressUrl') or source_url
retrieved = evidence['retrievedAt']
pub = evidence.get('publicationDate')
release = f'ACI:AUTOTREND:{period}'
license_ = {'id': 'ACI-Auto-Trend', 'url': evidence['indexUrl'], 'attribution': 'Automobile Club d’Italia — Auto-Trend / PRA.', 'redistribution': 'restricted'}
# Same method sentence every month (the month lives in date/releaseId/statusBasis), so monthly bulletins read as one series.
method = f'ACI Auto-Trend provincial table Formalità PRA autovetture. Absolute monthly counts as first published; no parent→child allocation. Compare a month with the same month a year earlier, not with the previous month (strong seasonality).'
note = 'Autovetture only. Prime iscrizioni are new factory registrations (gross of km0), not vehicle sales. Passaggi are ownership transfers net of minivolture (used market), not new sales. Radiazioni are deregistrations.'
status_basis = f'Published ACI Auto-Trend {evidence["periodLabel"]} provincial PRA table; national transfers reconciled to the report\'s national monthly table.'

def observation(geography_id, geoid, level, metric, label, meaning, value):
    return {
        'id': f'ACI:PRA:{geography_id}:{metric}:{period}', 'metricId': f'ACI:PRA:{metric}', 'datasetId': 'ACI:AUTOTREND',
        'label': label, 'value': f'{value:,}'.replace(',', '.'), 'valueNumeric': value,
        'geographyId': geography_id, 'geoid': geoid, 'level': level, 'sector': 'auto', 'date': period, 'year': year,
        'unit': 'vehicles', 'originalUnit': 'formalità PRA (autovetture)', 'source': 'ACI Auto-Trend / PRA',
        'sourceUrl': source_url, 'sourceHash': evidence['hash'], 'retrievedAt': retrieved, 'publicationDate': pub,
        'publicationDateSource': press, 'license': license_, 'releaseId': release,
        'providerSeriesId': f'ACI/Auto-Trend/{period}/{metric}/{geography_id}',
        'status': 'actual', 'statusBasis': status_basis, 'methodology': method, 'note': meaning + ' ' + note,
        'provenance': 'official-aci', 'cadence': 'month', 'partial': False, 'comparisonEligible': False,
        'suppressionStatus': 'not-suppressed', 'qualityFlag': None,
        'statisticalDefinition': meaning,
    }

observations = []
for gid, vals in sorted(prov_vals.items()):
    node = prov_meta[gid]
    for metric, label, meaning in MEASURES:
        observations.append(observation(gid, node.get('geoid') or node['code'], 'admin2', metric, label, meaning, vals[metric]))
for gid, vals in sorted(reg_vals.items()):
    node = reg_nodes[gid]
    for metric, label, meaning in MEASURES:
        observations.append(observation(gid, node.get('code') or node.get('geoid'), 'admin1', metric, label, meaning, vals[metric]))
for metric, label, meaning in MEASURES:
    observations.append(observation('IT', 'IT', 'country', metric, label, meaning, national[metric]))

# Sidecar keeps Vite catalog lean; place snapshots serve Automotive section.
sidecar = root / 'aci-autotrend.json'
prior = json.loads(sidecar.read_text())['observations'] if sidecar.exists() else []
kept = [o for o in prior if o.get('date') != period]
merged = kept + observations
sidecar.write_text(json.dumps({'observations': merged}, ensure_ascii=False, separators=(',', ':')) + '\n')

# Do not alter observations.json IDs; refresh Italy place catalogs with every stored sidecar.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_places import sidecar_counts
sidecar_counts(root)

(root / 'aci-autotrend-checkpoint.json').write_text(json.dumps({
    'provider': 'ACI Auto-Trend / PRA', 'period': period, 'sourceUrl': source_url, 'pressUrl': press,
    'hash': evidence['hash'], 'national': national, 'provinces': len(prov_vals), 'regions': len(reg_vals),
    'observations': len(observations), 'sidecar': len(merged),
    'como': como, 'lombardia': reg_vals['IT-REG-03'],
    'sourceArithmeticNotes': {'regionVsProvinceSum': region_mismatches, 'nationalVsRegionSum': {'published': national, 'regionSum': region_sum} if national_mismatch else None},
    'completed': True,
}, indent=2) + '\n')
print(json.dumps({
    'period': period, 'imported': len(observations), 'provinces': len(prov_vals), 'regions': len(reg_vals),
    'national': national, 'como': como, 'lombardia': reg_vals['IT-REG-03'],
    'regionMismatches': list(region_mismatches),
}))
