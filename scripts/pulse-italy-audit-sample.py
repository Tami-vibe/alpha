"""Human audit of the published car-service lists (Italy).
Draw:  python3 scripts/pulse-italy-audit-sample.py site-next/pulse/api/v1/business-lists artifacts/pulse-business-audit/italy-sample-50.csv
Score: python3 scripts/pulse-italy-audit-sample.py --score artifacts/pulse-business-audit/italy-sample-50.csv
The sample is random within each shown tier (25 verified + 25 cross-checked), fixed by SEED so anyone can re-draw it.
A place counts as correct only when the reviewer marks exists, correct service and open all Y.
The score reports a 95% Wilson interval: with 25 places per tier the margin is wide, so it is shown, never hidden."""
import csv, glob, json, math, random, sys
from urllib.parse import urlencode

SEED, PER_TIER = 20261121, 25
COLUMNS = ['id', 'tier', 'name', 'service', 'comune', 'province', 'address', 'phone', 'website', 'lookup_url',
           'exists_Y_N', 'correct_service_Y_N', 'open_Y_N', 'checked_by', 'checked_on', 'notes']


def wilson(k, n, z=1.96):
    if not n:
        return None
    p = k / n
    d = 1 + z * z / n
    c = (p + z * z / (2 * n)) / d
    h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return round(100 * p, 1), round(100 * (c - h), 1), round(100 * (c + h), 1)


if sys.argv[1] == '--score':
    rows = list(csv.DictReader(open(sys.argv[2], encoding='utf-8')))
    out = {}
    for tier in ('verified', 'crosschecked'):
        done = [r for r in rows if r['tier'] == tier and r['exists_Y_N'].strip().upper() in ('Y', 'N')]
        ok = sum(all(r[k].strip().upper() == 'Y' for k in ('exists_Y_N', 'correct_service_Y_N', 'open_Y_N')) for r in done)
        acc = wilson(ok, len(done))
        out[tier] = {'checked': len(done), 'correct': ok, 'accuracyPercent': acc and acc[0], 'range95': acc and [acc[1], acc[2]]}
    print(json.dumps(out, indent=2))
    sys.exit()

pool = {'verified': [], 'crosschecked': []}
for path in sorted(glob.glob(f'{sys.argv[1]}/IT-PROV-*.json')):
    lst = json.load(open(path, encoding='utf-8'))
    for b in lst['businesses']:
        if b['tier'] in pool:
            pool[b['tier']].append({**b, 'province': lst['province']})
rng = random.Random(SEED)
with open(sys.argv[2], 'w', newline='', encoding='utf-8') as f:
    w = csv.DictWriter(f, COLUMNS)
    w.writeheader()
    for tier, places in pool.items():
        for b in rng.sample(sorted(places, key=lambda b: b['id']), PER_TIER):
            query = ' '.join(x for x in (b['name'], b['address'], b['comune']) if x)
            w.writerow({'id': b['id'], 'tier': tier, 'name': b['name'], 'service': b['serviceLabel'], 'comune': b['comune'], 'province': b['province'],
                        'address': b['address'] or '', 'phone': b['phone'] or '', 'website': b['website'] or '',
                        'lookup_url': 'https://www.google.com/maps/search/?' + urlencode({'api': 1, 'query': query})})
print({tier: len(p) for tier, p in pool.items()}, '->', sys.argv[2])
