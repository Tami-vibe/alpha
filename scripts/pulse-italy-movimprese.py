"""Movimprese quarterly CSV ingest. Adapts pulse-italy-istat-hh.py append/evidence pattern.
Reads one cached movimprese-YYYY-qN.csv (default 2026-q3); never downloads. Geography totals and
ATECO Settore/Divisione slices sum leaf division × legal-form rows only (no Totale rows). Preserves
existing IDs; enables QoQ when both quarters exist. Settore/Divisione must not be summed onto totals."""
import csv, hashlib, json, re, sys, unicodedata
from collections import defaultdict
from pathlib import Path

# Pulse sector bridges use these ATECO 2025 codes (never treated as NAICS).
PULSE_SETTORI = set('BCDEGHI')
PULSE_DIVISIONS = {
    'C10', 'C11', 'C13', 'C14', 'C15', 'B06', 'C19', 'C29', 'D35', 'E36', 'H51', 'I55', 'I56', 'O79',
}
PULSE_INDUSTRY = PULSE_SETTORI | PULSE_DIVISIONS

root = Path(sys.argv[1]).resolve()
tag = (sys.argv[2] if len(sys.argv) > 2 else '2026-q3').lower()
if not re.fullmatch(r'20\d{2}-q[1-4]', tag):
    raise SystemExit('Period tag must look like 2026-q2')
csv_path = root / 'cache' / f'movimprese-{tag}.csv'
evidence = json.loads((root / 'cache' / f'movimprese-{tag}.evidence.json').read_text())
raw = csv_path.read_bytes()
if hashlib.sha256(raw).hexdigest() != evidence['hash']:
    raise SystemExit('Movimprese cache evidence mismatch')
period = evidence['period']
if evidence.get('sourceUrl') != 'https://www.infocamere.it/movimprese' or period.lower() != tag:
    raise SystemExit('Unexpected Movimprese evidence metadata')
year, quarter = int(period[:4]), int(period[-1])

def fold(s: str) -> str:
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', s.upper().replace("'", '').replace('’', '').replace('-', ' ').replace('/', ' ')).strip()

def num(x: str) -> int:
    return int(x.replace('.', '').replace(' ', '')) if str(x).strip() else 0

rows = list(csv.DictReader(raw.decode('utf-8-sig').splitlines(), delimiter=';'))
if not rows or {r['Anno'] for r in rows} != {str(year)} or {r['Trimestre'] for r in rows} != {str(quarter)}:
    raise SystemExit(f'CSV is not exclusively {period}')
if any(r['Tipo ricerca'] != 'Totale imprese' for r in rows):
    raise SystemExit('Unexpected Tipo ricerca; refusing mixed universe')

STOCK = {'REGISTRATE', 'ATTIVE'}
MEASURES = [
    ('REGISTRATE', 'Registrate', 'Registered firms', 'End-of-quarter chamber-registered firm stock'),
    ('ATTIVE', 'Attive', 'Active firms', 'End-of-quarter active firm stock'),
    ('ISCRIZIONI', 'Iscrizioni', 'Chamber registrations', 'Quarterly chamber registration flow (iscrizioni); not statistical business births'),
    ('CESSAZIONI', 'Cessazioni non d ufficio', 'Chamber closures', 'Quarterly closure flow excluding office-driven cessations; not statistical business deaths'),
    ('SALDO', 'Saldo', 'Net registration balance', 'Quarterly net registration flow (iscrizioni − cessazioni non d’ufficio)'),
]
national = {m: sum(num(r[col]) for r in rows) for m, col, *_ in MEASURES}
expected = evidence.get('expectedNational')
if expected and any(national[k] != expected[k] for k in expected):
    raise SystemExit(f'National totals failed evidence reconciliation: {national} vs {expected}')

geo = json.loads((root / 'geographies.json').read_text())
regions = {fold(n['name']): n for n in geo['nodes'] if n['level'] == 'admin1'}
regions[fold("VALLE D'AOSTA")] = next(n for n in regions.values() if "Valle d'Aosta" in n['name'])
regions[fold('TRENTINO - ALTO ADIGE')] = next(n for n in regions.values() if 'Trentino' in n['name'])
by_hist = {}
for n in geo['nodes']:
    if n['level'] != 'admin2' or n.get('historical'):
        continue
    by_hist[n['code']] = n
    if n.get('historicalProvinceCode'):
        by_hist[n['historicalProvinceCode']] = n
dir_rows = json.loads((root / 'directory-rows.json').read_text())
name_to_code = {fold(r['L']): r['C'].zfill(3) for r in dir_rows}
NAME_ALIAS = {
    'REGGIO EMILIA': "REGGIO NELL'EMILIA", 'REGGIO DI CALABRIA': 'REGGIO CALABRIA',
    'MONZA E BRIANZA': 'MONZA E DELLA BRIANZA', 'VERBANIA': 'VERBANO-CUSIO-OSSOLA',
    'AOSTA': "VALLE D'AOSTA/VALLÉE D'AOSTE", 'BOLZANO': 'BOLZANO/BOZEN',
}

def province_node(label: str):
    code = name_to_code.get(fold(NAME_ALIAS.get(label, label)))
    if not code:
        hits = [c for k, c in name_to_code.items() if fold(label) in k or k in fold(label)]
        code = hits[0] if len(hits) == 1 else None
    node = by_hist.get(code) if code else None
    if not node:
        raise SystemExit(f'Unmapped Movimprese province: {label!r}')
    return node

def settore_code(label: str) -> str:
    m = re.match(r'^([A-ZX])\b', label.strip())
    if not m:
        raise SystemExit(f'Unparsed Settore: {label!r}')
    return m.group(1)

def divisione_code(label: str):
    m = re.match(r'^([A-ZX])\s+(\d+)\b', label.strip())
    if m:
        return f'{m.group(1)}{m.group(2)}'
    if label.strip().startswith('X '):
        return 'X'
    return None

prov_totals, reg_from_prov = defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int))
# (geo_id, ateco_code) → metric totals; Settore letter or Divisione like I56.
prov_ind, reg_ind, nat_ind = defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int)), defaultdict(lambda: defaultdict(int))
ind_meta = {}  # ateco_code → {kind, settoreLabel, divisioneLabel?}
identities = {'settori': sorted({r['Settore'] for r in rows}), 'divisioni': sorted({r['Divisione'] for r in rows}),
              'forme': sorted({r['Forma giuridica'] for r in rows}), 'provinceLabels': sorted({r['Provincia'] for r in rows})}
prov_meta = {}
# Sardinia: Movimprese still publishes 4 areas (CAGLIARI, NUORO, ORISTANO, SASSARI). Their active-firm counts match neither
# the Chamber's 5 pre-2026 areas nor the 2026 provinces (checked 2026-Q3 against cciaa-imprese-attive-ateco6-2026-09-30;
# only the regional total, 142,840, agrees). So Sardinia is published at region and national level only, never per province.
UNPROVEN_REGION = 'IT-REG-20'
for r in rows:
    region = regions.get(fold(r['Regione']))
    if not region:
        raise SystemExit(f'Unmapped Movimprese region: {r["Regione"]!r}')
    node = None if region['id'] == UNPROVEN_REGION else province_node(r['Provincia'])
    if node is None:
        pass
    elif node['parentId'] != region['id']:
        raise SystemExit(f'Province/region mismatch: {r["Provincia"]} vs {r["Regione"]}')
    if node:
        prov_meta[node['id']] = node
    sett = settore_code(r['Settore'])
    div = divisione_code(r['Divisione'])
    ind_meta[sett] = {'kind': 'settore', 'settore': r['Settore'], 'settoreCode': sett}
    if div and div in PULSE_DIVISIONS:
        ind_meta[div] = {'kind': 'divisione', 'settore': r['Settore'], 'settoreCode': sett, 'divisione': r['Divisione'], 'divisioneCode': div}
    for metric, col, *_ in MEASURES:
        v = num(r[col])
        if node:
            prov_totals[node['id']][metric] += v
        reg_from_prov[region['id']][metric] += v
        # Always accumulate every Settore for partition checks; Divisione only when Pulse-mapped.
        for code in (sett, *( [div] if div and div in PULSE_DIVISIONS else [])):
            if node:
                prov_ind[(node['id'], code)][metric] += v
            reg_ind[(region['id'], code)][metric] += v
            nat_ind[code][metric] += v

if len(prov_totals) != 101:  # 105 published areas minus Sardinia's 4 (region-only, see UNPROVEN_REGION)
    raise SystemExit(f'Expected 101 provinces, got {len(prov_totals)}')
for metric, total in national.items():
    if sum(prov_totals[p][metric] for p in prov_totals) + reg_from_prov[UNPROVEN_REGION][metric] != total or sum(reg_from_prov[r][metric] for r in reg_from_prov) != total:
        raise SystemExit(f'Geography sum drifted from national for {metric}')
# Settore partition must rebuild geography totals; Divisione slices are nested inside Settore.
for metric, total in national.items():
    sett_sum = sum(nat_ind[c][metric] for c, meta in ind_meta.items() if meta['kind'] == 'settore')
    if sett_sum != total:
        raise SystemExit(f'Settore partition drifted for {metric}: {sett_sum} vs {total}')

pub, retrieved = evidence['publicationDate'], evidence['retrievedAt']
source_url, press = evidence['sourceUrl'], evidence.get('pressUrl')
release = 'MOVIMPRESE:QUARTERLY:ATECO-2025'
license_ = {'id': 'InfoCamere-Movimprese', 'url': source_url, 'attribution': 'InfoCamere / Unioncamere — Movimprese quarterly business registry statistics.', 'redistribution': 'restricted'}
method = 'Movimprese provincial CSV leaf rows (ATECO 2025 division × legal form). Geography totals sum published leaf cells only; file contains no Totale sector or Totale legal-form rows.'
note = 'Chamber registry measures. Stocks are end-of-quarter levels; iscrizioni/cessazioni/saldo are quarterly flows, not ISTAT statistical births or deaths. Do not sum sector, division, or legal-form slices on top of geography totals.'
status_basis = 'Published Movimprese quarterly CSV; geography total sums leaf division×legal-form rows; ATECO 2025 Totale imprese.'
forme_dim = '|'.join(identities['forme'])
industry_total = {'classification': 'ATECO', 'vintage': '2025', 'code': 'TOTAL', 'sector': 'All published ATECO divisions', 'dimensions': {
    'legalForm': 'ALL-FOUR-FORMS', 'tipoRicerca': 'Totale imprese', 'aggregation': 'sum-of-leaf-rows', 'forme': forme_dim}}

def industry_for(code: str) -> dict:
    meta = ind_meta[code]
    # Stable dimensions across quarters so sameSeries QoQ stays eligible.
    if meta['kind'] == 'settore':
        return {'classification': 'ATECO', 'vintage': '2025', 'code': code, 'sector': meta['settore'], 'dimensions': {
            'aggregation': 'leaf-sum', 'atecoLevel': 'settore', 'legalForm': 'ALL-FOUR-FORMS'}}
    return {'classification': 'ATECO', 'vintage': '2025', 'code': code, 'sector': meta['divisione'], 'dimensions': {
        'aggregation': 'leaf-sum', 'atecoLevel': 'divisione', 'legalForm': 'ALL-FOUR-FORMS', 'parentSettore': meta['settoreCode']}}

INDUSTRY_METHOD = 'Leaf division×legal-form sum for ATECO code; not NAICS; do not add to geography TOTAL.'
INDUSTRY_NOTE = 'Chamber ATECO slice; already inside geography totals.'
INDUSTRY_BASIS = 'Movimprese CSV leaf sum; ATECO 2025.'

def observation(geography_id, geoid, level, metric, label, meaning, value, industry, id_suffix=''):
    kind = 'end-of-quarter stock' if metric in STOCK else 'quarterly flow'
    series_key = f'{geography_id}/{industry["code"]}' if industry['code'] != 'TOTAL' else geography_id
    if industry['code'] != 'TOTAL':
        return {
            'id': f'MOVIMPRESE:{geography_id}:{metric}{id_suffix}:{period}', 'metricId': f'MOVIMPRESE:{metric}', 'datasetId': 'MOVIMPRESE:QUARTERLY',
            'label': label, 'value': str(value), 'valueNumeric': value, 'geographyId': geography_id, 'geoid': geoid, 'level': level,
            'sector': 'Business registry', 'date': period, 'year': year, 'unit': 'firms', 'originalUnit': 'imprese',
            'source': 'InfoCamere Movimprese', 'sourceUrl': source_url, 'sourceHash': evidence['hash'], 'retrievedAt': retrieved,
            'publicationDate': pub, 'license': {'id': 'InfoCamere-Movimprese', 'url': source_url, 'attribution': 'InfoCamere / Unioncamere — Movimprese.', 'redistribution': 'restricted'},
            'releaseId': release, 'providerSeriesId': f'Movimprese/{period}/{metric}/{series_key}',
            'status': 'actual', 'statusBasis': INDUSTRY_BASIS, 'methodology': INDUSTRY_METHOD, 'note': INDUSTRY_NOTE,
            'provenance': 'official-infocamere', 'cadence': 'quarter', 'partial': False, 'comparisonEligible': True,
            'suppressionStatus': 'not-suppressed', 'qualityFlag': None, 'industry': industry,
        }
    return {
        'id': f'MOVIMPRESE:{geography_id}:{metric}{id_suffix}:{period}', 'metricId': f'MOVIMPRESE:{metric}', 'datasetId': 'MOVIMPRESE:QUARTERLY',
        'label': label, 'value': str(value), 'valueNumeric': value, 'geographyId': geography_id, 'geoid': geoid, 'level': level,
        'sector': 'Business registry', 'date': period, 'year': year, 'unit': 'firms', 'originalUnit': 'imprese',
        'source': 'InfoCamere Movimprese', 'sourceUrl': source_url, 'sourceHash': evidence['hash'], 'retrievedAt': retrieved,
        'publicationDate': pub, 'publicationDateSource': press, 'license': license_, 'releaseId': release,
        'providerSeriesId': f'Movimprese/{period}/{metric}/{series_key}', 'providerUpdatedAt': pub,
        'status': 'actual', 'statusBasis': status_basis,
        'methodology': method, 'note': f'{meaning} ({kind}). {note}', 'provenance': 'official-infocamere', 'cadence': 'quarter',
        'partial': False, 'comparisonEligible': True, 'suppressionStatus': 'not-suppressed', 'qualityFlag': None,
        'industry': industry, 'statisticalDefinition': f'{meaning} ({kind})',
    }

observations = []
for gid, vals in sorted(prov_totals.items()):
    node = prov_meta[gid]
    for metric, _col, label, meaning in MEASURES:
        observations.append(observation(gid, node['geoid'], 'admin2', metric, label, meaning, vals[metric], industry_total))
reg_nodes = {n['id']: n for n in geo['nodes'] if n['level'] == 'admin1'}
for gid, vals in sorted(reg_from_prov.items()):
    node = reg_nodes[gid]
    for metric, _col, label, meaning in MEASURES:
        observations.append(observation(gid, node.get('code') or node['geoid'], 'admin1', metric, label, meaning, vals[metric], industry_total))
for metric, _col, label, meaning in MEASURES:
    observations.append(observation('IT', 'IT', 'country', metric, label, meaning, national[metric], industry_total))

# Industry slices stay out of observations.json (Vite catalog size); sidecar + place snapshots serve sector pages.
industry_obs = []
for (gid, code), vals in sorted(prov_ind.items()):
    if code not in PULSE_INDUSTRY:
        continue
    node = prov_meta[gid]
    ind = industry_for(code)
    for metric, _col, label, meaning in MEASURES:
        industry_obs.append(observation(gid, node['geoid'], 'admin2', metric, label, meaning, vals[metric], ind, f':ATECO-{code}'))
for (gid, code), vals in sorted(reg_ind.items()):
    if code not in PULSE_INDUSTRY:
        continue
    node = reg_nodes[gid]
    ind = industry_for(code)
    for metric, _col, label, meaning in MEASURES:
        industry_obs.append(observation(gid, node.get('code') or node['geoid'], 'admin1', metric, label, meaning, vals[metric], ind, f':ATECO-{code}'))

META = ('comparisonEligible', 'releaseId', 'statusBasis', 'methodology', 'industry', 'note', 'statisticalDefinition', 'publicationDateSource', 'license')
path = root / 'observations.json'
stored = json.loads(path.read_text())
# Withdraw rows an earlier run attached to 2026 Sardinian provinces (wrong areas, see UNPROVEN_REGION). Named in the checkpoint.
sardinia = {n['id'] for n in geo['nodes'] if n.get('parentId') == UNPROVEN_REGION}
withdrawn = sorted(o['id'] for o in stored['observations'] if o.get('datasetId') == 'MOVIMPRESE:QUARTERLY' and o['geographyId'] in sardinia)
stored['observations'] = [o for o in stored['observations'] if o['id'] not in withdrawn]
# Strip any prior industry slices that were mistakenly stored in the main catalog.
stored['observations'] = [o for o in stored['observations'] if not (o.get('datasetId') == 'MOVIMPRESE:QUARTERLY' and (o.get('industry') or {}).get('code', 'TOTAL') != 'TOTAL')]
prior_ids = {o['id'] for o in stored['observations']}
known = {o['id']: o for o in stored['observations']}
added = updated = 0
for obs in observations:
    prior = known.get(obs['id'])
    if prior:
        if prior.get('valueNumeric') != obs['valueNumeric'] or prior.get('unit') != obs['unit']:
            raise SystemExit(f'Stored Movimprese observation changed: {obs["id"]}')
        changed = False
        for key in META:
            if prior.get(key) != obs.get(key):
                prior[key] = obs[key]
                changed = True
        if changed:
            updated += 1
        continue
    stored['observations'].append(obs)
    known[obs['id']] = obs
    added += 1
for row in stored['observations']:
    if row.get('datasetId') != 'MOVIMPRESE:QUARTERLY' or row.get('provenance') != 'official-infocamere':
        continue
    if (row.get('industry') or {}).get('code', 'TOTAL') != 'TOTAL':
        continue
    if row.get('releaseId') != release or row.get('statusBasis') != status_basis or row.get('comparisonEligible') is not True:
        if row.get('methodology') and row.get('methodology') != method:
            raise SystemExit(f'Movimprese methodology drift blocks QoQ: {row["id"]}')
        row['releaseId'] = release
        row['statusBasis'] = status_basis
        row['comparisonEligible'] = True
        row['methodology'] = method
        row['industry'] = industry_total
        updated += 1
if any(i not in known for i in prior_ids):
    raise SystemExit('Existing observation IDs were dropped')
path.write_text(json.dumps(stored, ensure_ascii=False, separators=(',', ':')) + '\n')

# Merge this period into the industry sidecar (other quarters preserved).
ind_path = root / 'movimprese-industry.json'
prior_ind = json.loads(ind_path.read_text())['observations'] if ind_path.exists() else []
kept_ind = [o for o in prior_ind if o.get('date') != period and o['geographyId'] not in sardinia]
merged_ind = kept_ind + industry_obs
ind_path.write_text(json.dumps({'observations': merged_ind}, ensure_ascii=False, separators=(',', ':')) + '\n')

# Refresh Italy place snapshots (main rows + every sidecar) so sector pages see ATECO slices.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_places import sidecar_counts
sidecar_counts(root)

como = dict(prov_totals['IT-PROV-013'])
lombardia = dict(reg_from_prov['IT-REG-03'])
como_ind = {code: dict(vals) for (gid, code), vals in prov_ind.items() if gid == 'IT-PROV-013' and code in PULSE_INDUSTRY}
lomb_ind = {code: dict(vals) for (gid, code), vals in reg_ind.items() if gid == 'IT-REG-03' and code in PULSE_INDUSTRY}
cp_path = root / 'movimprese-checkpoint.json'  # keep the withdrawal record across later quarter runs
withdrawn_all = sorted(set(withdrawn) | set(json.loads(cp_path.read_text()).get('withdrawnSardiniaProvinceRows', []) if cp_path.exists() else []))
(root / 'movimprese-checkpoint.json').write_text(json.dumps({
    'provider': 'InfoCamere Movimprese', 'period': period, 'sourceUrl': source_url, 'pressUrl': press,
    'hash': evidence['hash'], 'national': national, 'provinces': len(prov_totals), 'regions': len(reg_from_prov),
    'observations': len(observations), 'industryObservations': len(industry_obs), 'industrySidecar': len(merged_ind),
    'added': added, 'updated': updated, 'preservedIds': len(prior_ids),
    'withdrawnSardiniaProvinceRows': withdrawn_all,
    'pulseIndustryCodes': sorted(PULSE_INDUSTRY),
    'lombardia': lombardia, 'como': como, 'comoIndustry': como_ind, 'lombardiaIndustry': lomb_ind,
    'identities': {k: (v if k == 'forme' else len(v)) for k, v in identities.items()},
    'completed': True,
}, indent=2) + '\n')
print(json.dumps({
    'period': period, 'importedTotals': len(observations), 'importedIndustry': len(industry_obs),
    'added': added, 'updated': updated, 'national': national, 'como': como, 'lombardia': lombardia,
    'comoIndustrySample': {k: como_ind[k] for k in ('G', 'I', 'I56', 'D') if k in como_ind},
}))
