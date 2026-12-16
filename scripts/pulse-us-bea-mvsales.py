"""US new light-vehicle sales pace, monthly (BEA Motor Vehicle Unit Retail Sales, Table 6), replacing the withdrawn
private Cox Automotive series. Adapts pulse-us-vehicles.py (evidence check, XLSX reader, row shape, sidecar). Cached files only.
Gates: autos + light trucks = light total (rounding 0.002) in every month; every month from 2020 equals the FRED copy of the
same BEA series (ALTSALES, independent channel); the months published are consecutive.
Usage: python3 -I scripts/pulse-us-bea-mvsales.py site-next/src/data/pulse-us-auto"""
import csv, hashlib, io, json, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_xlsx import Workbook

root = Path(sys.argv[1]).resolve()
ev = json.loads((root / 'cache' / 'bea-gap-hist.evidence.json').read_text())
raw = (root / 'cache' / 'bea-gap-hist.xlsx').read_bytes()
fred_raw = (root / 'cache' / ev['crossCheck']['file']).read_bytes()
if hashlib.sha256(raw).hexdigest() != ev['hash'] or hashlib.sha256(fred_raw).hexdigest() != ev['crossCheck']['hash']:
    raise SystemExit('BEA or FRED cache evidence mismatch')
MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
rows = Workbook(raw).sheet('Table 6')
if not any('Light Total -- seasonally adj' in str(r.get('I', '')) for r in rows[:5]):
    raise SystemExit('Table 6 layout changed: column I is not the seasonally adjusted light total')
saar = {}
for r in rows:
    if r.get('A') in MONTHS and r.get('I'):
        key = f"{r['B']}-{MONTHS.index(r['A']) + 1:02d}"
        autos, trucks, light = float(r['G']), float(r['H']), float(r['I'])
        if abs(autos + trucks - light) > 0.002:
            raise SystemExit(f'{key}: autos + light trucks != light total')
        saar[key] = light
fred = {r['observation_date'][:7]: float(r['ALTSALES']) for r in csv.DictReader(io.StringIO(fred_raw.decode('utf-8-sig')))}
for k in (k for k in saar if k >= '2020-01'):
    if k not in fred or abs(saar[k] - fred[k]) > 0.0005:
        raise SystemExit(f'{k}: BEA {saar[k]} differs from the FRED copy {fred.get(k)}')
keep = sorted(k for k in saar if k >= '2025-01')
if keep[-1] != ev['latestMonth'] or len(keep) != (int(keep[-1][:4]) - 2025) * 12 + int(keep[-1][5:]):
    raise SystemExit('Months are not consecutive from 2025-01 to the evidence latest month')
out = []
for k in keep:
    v = round(saar[k], 3)
    out.append({'id': f'BEA:MVSALES:US:LIGHT_SAAR:{k}', 'metricId': 'BEA:MVSALES:LIGHT_SAAR', 'datasetId': 'BEA:MVSALES', 'label': 'New cars & light trucks sold',
                'value': f'{v}', 'valueNumeric': v, 'geographyId': 'US', 'level': 'country', 'sector': 'auto', 'date': k, 'year': int(k[:4]),
                'unit': 'million a year', 'originalUnit': 'millions of units, seasonally adjusted at annual rates', 'source': 'BEA — Motor Vehicle Unit Retail Sales',
                'sourceUrl': ev['sourceUrl'], 'sourceHash': ev['hash'], 'retrievedAt': ev['retrievedAt'], 'publicationDate': None, 'license': ev['license'],
                'status': 'actual', 'statusBasis': 'Published BEA monthly value (Table 6, column I); equal to the FRED ALTSALES copy.',
                'methodology': 'BEA Table 6, light vehicles (autos + light trucks), seasonally adjusted at annual rates, millions of units.',
                'note': ev['note'] + ' Sales pace = this month\'s sales, seasonally adjusted and scaled to a full year.', 'statisticalDefinition': 'New light-vehicle sales pace', 'provenance': 'official-bea', 'cadence': 'month',
                'partial': False, 'comparisonEligible': True, 'suppressionStatus': 'not-suppressed', 'qualityFlag': None})
(root / 'bea-mvsales.json').write_text(json.dumps({'observations': out}, separators=(',', ':')) + '\n')
(root / 'bea-mvsales-checkpoint.json').write_text(json.dumps({'observations': len(out), 'first': keep[0], 'last': keep[-1], 'latest': out[-1]['valueNumeric'],
    'monthsCheckedAgainstFred': sum(1 for k in saar if k >= '2020-01'), 'completed': True}, indent=2) + '\n')
print(json.dumps({'observations': len(out), 'last': keep[-1], 'latest': out[-1]['valueNumeric']}))
