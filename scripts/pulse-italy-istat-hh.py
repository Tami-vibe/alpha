"""ISTAT 2025 household consumption ingest. Adapts pulse-italy-geography.py XLSX ZIP/XML parsing.
Reads the cached SR-Spese-2025_Tavole-allegate.xlsx only; never downloads. Appends national + regional
mean/food observations where published. Preserves existing observation IDs."""
import hashlib, json, re, sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

root = Path(sys.argv[1]).resolve()
xlsx = root / 'cache' / 'istat-hh-consumption-2025.xlsx'
evidence = json.loads((root / 'cache' / 'istat-hh-consumption-2025.evidence.json').read_text())
raw = xlsx.read_bytes()
if hashlib.sha256(raw).hexdigest() != evidence['hash']:
    raise SystemExit('ISTAT household consumption cache evidence mismatch')
if evidence.get('sourceUrl') != 'https://www.istat.it/wp-content/uploads/2026/10/SR-Spese-2025_Tavole-allegate.xlsx':
    raise SystemExit('Unexpected ISTAT source URL')

NS = {'m': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
with zipfile.ZipFile(xlsx) as archive:
    shared = [''.join(item.itertext()) for item in ET.fromstring(archive.read('xl/sharedStrings.xml'))]
    wb = ET.fromstring(archive.read('xl/workbook.xml'))
    rels = {rel.attrib['Id']: rel.attrib['Target'] for rel in ET.fromstring(archive.read('xl/_rels/workbook.xml.rels'))}
    sheets = {}
    for sheet in wb.findall('m:sheets/m:sheet', NS):
        target = rels[sheet.attrib['{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id']]
        sheets[sheet.attrib['name']] = target if target.startswith('xl/') else f'xl/{target}'

    def col_row(ref):
        m = re.match(r'([A-Z]+)(\d+)$', ref)
        n = 0
        for ch in m.group(1):
            n = n * 26 + ord(ch) - 64
        return n, int(m.group(2))

    def grid(name, max_r=40, max_c=16):
        cells = {}
        for cell in ET.fromstring(archive.read(sheets[name])).findall('.//m:c', NS):
            ref = cell.attrib.get('r')
            if not ref:
                continue
            c, r = col_row(ref)
            if r > max_r or c > max_c:
                continue
            value = cell.find('m:v', NS)
            if value is None or value.text is None:
                text = ''
            elif cell.attrib.get('t') == 's':
                text = shared[int(value.text)]
            else:
                try:
                    text = float(value.text)
                except ValueError:
                    text = value.text
            cells[(r, c)] = text
        return cells

    p1, p2 = grid('PROSPETTO 1'), grid('PROSPETTO 2', 30, 8)
# Italia columns in PROSPETTO 1: 2024=12, 2025=13 (verified against press €2,755 / €2,782 and food €533/€552)
national = {
    2024: {'mean': float(p1[(7, 12)]), 'food': float(p1[(8, 12)])},
    2025: {'mean': float(p1[(7, 13)]), 'food': float(p1[(8, 13)])},
}
if round(national[2025]['mean'], 2) != 2782.36 or round(national[2024]['mean'], 2) != 2755.09:
    raise SystemExit(f'National means failed press reconciliation: {national}')
if round(national[2025]['food'], 2) != 552.06 or round(national[2024]['food'], 2) != 532.85:
    raise SystemExit(f'National food failed table reconciliation: {national}')

geo = json.loads((root / 'geographies.json').read_text())
regions = {n['name']: n for n in geo['nodes'] if n.get('level') == 'admin1' or str(n.get('id', '')).startswith('IT-REG-')}

def norm(name: str) -> str:
    return re.sub(r'\s*/\s*', '/', name.replace('\u2019', "'").replace('\u2018', "'").strip())

by_norm = {norm(n['name']): n for n in regions.values()}
# PROSPETTO 2: region rows 5–26; skip province lines starting with '-'
regional = []
for r in range(5, 27):
    label = str(p2.get((r, 1), '')).strip()
    if not label or label.startswith('-') or norm(label) in {'Italia', ''}:
        continue
    node = by_norm.get(norm(label))
    if not node:
        raise SystemExit(f'Unmapped ISTAT region label: {label!r}')
    mean = p2.get((r, 3))
    food = p2.get((r, 4))
    if not isinstance(mean, (int, float)) or not isinstance(food, (int, float)):
        raise SystemExit(f'Non-numeric regional cell for {label}')
    regional.append((node, float(mean), float(food)))
if len(regional) != 20:
    raise SystemExit(f'Expected 20 regions, got {len(regional)}')

press = evidence.get('pressUrl', 'https://www.istat.it/comunicato-stampa/spese-per-consumi-delle-famiglie-anno-2025/')
source_url = evidence['sourceUrl']
pub = evidence.get('publicationDate', '2026-10-08')
retrieved = evidence['retrievedAt']
release = f"ISTAT:SR-Spese-2025:{pub}"
license_ = {
    'id': 'ISTAT-open-data',
    'url': press,
    'attribution': 'ISTAT — Spese per consumi delle famiglie. Anno 2025 (tavole allegate).',
    'redistribution': 'attribution-required',
}
method = 'ISTAT household budget survey; average monthly household expenditure, current euros (valori stimati). Nominal change is not inflation-adjusted.'
note = 'Average monthly household spending in current euros. Not GDP, income, or municipal expenditure. Regional figures published for 2025 only in this release; YoY uses national PROSPETTO 1 only where both years appear.'

def row(*, geography_id, geoid, level, year, metric, label, sector, value, compare):
    mid = f'ISTAT:HH-CONSUMPTION:{metric}'
    return {
        'id': f'ISTAT:HH-CONSUMPTION:{geography_id}:{metric}:{year}',
        'metricId': mid,
        'datasetId': 'ISTAT:HH-CONSUMPTION-2025',
        'label': label,
        'value': f'{value:.2f}',
        'valueNumeric': round(value, 2),
        'geographyId': geography_id,
        'geoid': geoid,
        'level': level,
        'sector': sector,
        'date': str(year),
        'year': year,
        'unit': 'EUR per household per month',
        'originalUnit': 'EUR/month',
        'currency': 'EUR',
        'priceBasis': 'current-prices',
        'source': 'ISTAT',
        'sourceUrl': source_url,
        'sourceHash': evidence['hash'],
        'retrievedAt': retrieved,
        'publicationDate': pub,
        'publicationDateSource': press,
        'license': license_,
        'releaseId': release,
        'providerSeriesId': f'SR-Spese-2025/{metric}/{geography_id}',
        'providerUpdatedAt': pub,
        'status': 'estimate',
        'statusBasis': 'ISTAT estimated household expenditure from the 2025 release tables; same release publishes comparable prior-year national cells.',
        'methodology': method,
        'note': note,
        'provenance': 'official-istat',
        'cadence': 'year',
        'partial': False,
        'comparisonEligible': compare,
        'suppressionStatus': 'not-suppressed',
        'qualityFlag': None,
    }

observations = []
for year, vals in national.items():
    observations.append(row(geography_id='IT', geoid='IT', level='country', year=year, metric='MEAN',
                            label='Average monthly household expenditure', sector='Consumer spending',
                            value=vals['mean'], compare=True))
    observations.append(row(geography_id='IT', geoid='IT', level='country', year=year, metric='FOOD',
                            label='Food and non-alcoholic beverages', sector='Food',
                            value=vals['food'], compare=True))
for node, mean, food in regional:
    observations.append(row(geography_id=node['id'], geoid=node.get('code') or node['id'], level='admin1', year=2025,
                            metric='MEAN', label='Average monthly household expenditure', sector='Consumer spending',
                            value=mean, compare=False))
    observations.append(row(geography_id=node['id'], geoid=node.get('code') or node['id'], level='admin1', year=2025,
                            metric='FOOD', label='Food and non-alcoholic beverages', sector='Food',
                            value=food, compare=False))

path = root / 'observations.json'
stored = json.loads(path.read_text())
known = {o['id']: o for o in stored['observations']}
added = 0
for obs in observations:
    prior = known.get(obs['id'])
    if prior:
        if prior.get('valueNumeric') != obs['valueNumeric'] or prior.get('unit') != obs['unit']:
            raise SystemExit(f'Stored ISTAT observation changed: {obs["id"]}')
        continue
    stored['observations'].append(obs)
    known[obs['id']] = obs
    added += 1
path.write_text(json.dumps(stored, ensure_ascii=False, indent=2) + '\n')
(root / 'istat-hh-checkpoint.json').write_text(json.dumps({
    'provider': 'ISTAT',
    'dataset': 'SR-Spese-2025_Tavole-allegate.xlsx',
    'pressUrl': press,
    'sourceUrl': source_url,
    'publicationDate': pub,
    'hash': evidence['hash'],
    'national': national,
    'regions': len(regional),
    'observations': len(observations),
    'added': added,
    'completed': True,
}, indent=2) + '\n')
print(json.dumps({'imported': len(observations), 'added': added, 'national2025': national[2025]['mean'], 'regions': len(regional)}))
