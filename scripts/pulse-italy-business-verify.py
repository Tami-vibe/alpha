"""Verification step for named car-service businesses (Liguria pilot).
For each place inside Liguria that lists a website: fetch the homepage once, find the Partita IVA that Italian
law requires businesses to publish (art. 35 DPR 633/1972), check its checksum, and confirm it with the EU VIES
service (official: valid/active VAT + registered name and address). Results are cached and resumable; nothing
is inferred. Usage: PULSE_SCOPE=liguria|italy python3 scripts/pulse-italy-business-verify.py site-next/src/data/pulse-italy"""
import html, json, os, re, subprocess, sys, time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pulse_italy_geo import ComuneLocator, scope_provinces

root = Path(sys.argv[1]).resolve()
SCOPE = os.environ.get('PULSE_SCOPE', 'liguria')
places = json.loads((root / 'cache' / f'overture-places-{SCOPE}-2026-11-18.0.json').read_text())
out_path = root / 'cache' / f'business-verification-{SCOPE}.json'
seed = root / 'cache' / 'business-verification-liguria.json'  # national run reuses the Liguria checks (same URLs, same method)
state = json.loads((out_path if out_path.exists() else seed).read_text()) if (out_path.exists() or seed.exists()) else {'sites': {}, 'vies': {}}
UA = 'Mozilla/5.0 (compatible; PulseDataPipeline/1.0; +open-data verification)'
SKIP_HOSTS = ('facebook.', 'instagram.', 'business.site', 'google.', 'goo.gl', 'linktr.ee', 'wa.me', 'tiktok.', 'youtube.')
VAT_NEAR = re.compile(r'(?:partita\s*i\.?\s*v\.?\s*a\.?|p\.?\s*iva|p\.\s*i\.|vat(?:\s*(?:number|no\.?|code))?|c\.?\s*f\.?\s*(?:e|/|&)\s*p\.?\s*iva)\W{0,12}(?:it\s?)?(\d{11})', re.I)
VAT_IT = re.compile(r'\bIT\s?(\d{11})\b')

def now():
    return datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

def piva_ok(v):
    """Italian Partita IVA check digit (Luhn variant)."""
    if not re.fullmatch(r'\d{11}', v) or v == '0' * 11:
        return False
    s = 0
    for i, ch in enumerate(v[:10]):
        d = int(ch)
        if i % 2:
            d *= 2
            d -= 9 if d > 9 else 0
        s += d
    return (10 - s % 10) % 10 == int(v[10])

def fetch(url):
    r = subprocess.run(['curl', '-sL', '-m', '20', '--max-filesize', '3000000', '-A', UA, '-w', '\n__HTTP__%{http_code}', url], capture_output=True)
    body = r.stdout.decode('utf-8', 'replace')
    status = body.rsplit('__HTTP__', 1)[-1].strip() if '__HTTP__' in body else '000'
    return status, body.rsplit('__HTTP__', 1)[0]

def check_site(url):
    status, body = fetch(url)
    text = html.unescape(re.sub(r'<[^>]+>', ' ', re.sub(r'(?is)<(script|style)[^>]*>.*?</\1>', ' ', body)))
    found = [m.group(1) for m in VAT_NEAR.finditer(text)] + [m.group(1) for m in VAT_IT.finditer(text)]
    valid = [v for v in dict.fromkeys(found) if piva_ok(v)]
    return {'url': url, 'http': status, 'checkedAt': now(), 'vatCandidates': list(dict.fromkeys(found))[:5], 'vat': valid[0] if valid else None}

def vies(vat):
    for attempt in range(4):
        r = subprocess.run(['curl', '-s', '-m', '30', f'https://ec.europa.eu/taxation_customs/vies/rest-api/ms/IT/vat/{vat}'], capture_output=True)
        try:
            d = json.loads(r.stdout)
        except ValueError:
            d = {}
        if d.get('userError') in ('VALID', 'INVALID'):
            return {'valid': bool(d.get('isValid')), 'name': (d.get('name') or '').strip(), 'address': (d.get('address') or '').strip(),
                    'requestDate': d.get('requestDate'), 'source': 'EU VIES (Agenzia delle Entrate)'}
        time.sleep(5 * (attempt + 1))  # MS_UNAVAILABLE / rate limit: back off and retry
    return {'valid': None, 'error': 'VIES unavailable after retries', 'checkedAt': now()}

loc = ComuneLocator(root, scope_provinces(root, SCOPE))
targets = {}
for p in places:
    if p['status'] == 'permanently_closed' or not p['websites'] or not loc.locate(p['lon'], p['lat']):
        continue
    url = next((w for w in p['websites'] if not any(h in urlparse(w).netloc for h in SKIP_HOSTS)), None)
    if url and url not in state['sites']:
        targets[url] = True
print('websites to check:', len(targets), '(cached:', len(state['sites']), ')')

def save():
    out_path.write_text(json.dumps(state, ensure_ascii=False, indent=1) + '\n')

with ThreadPoolExecutor(max_workers=6) as pool:
    for i, res in enumerate(pool.map(check_site, list(targets))):
        state['sites'][res['url']] = res
        if i % 50 == 0:
            save(); print('sites', i, '/', len(targets), flush=True)
save()

# Second pass: many sites print the Partita IVA only on contact / about / privacy pages (same site only, max 2 pages).
LEGAL_LINK = re.compile(r'href=["\']([^"\'#]+)["\']', re.I)
LEGAL_WORDS = re.compile(r'contatt|chi-?siamo|azienda|privacy|note-?legali|cookie|impressum|dove-?siamo', re.I)
def deep_check(res):
    from urllib.parse import urljoin
    status, body = fetch(res['url'])
    host = urlparse(res['url']).netloc
    links = [urljoin(res['url'], h) for h in LEGAL_LINK.findall(body) if LEGAL_WORDS.search(h)]
    for link in list(dict.fromkeys(l for l in links if urlparse(l).netloc == host))[:2]:
        page = check_site(link)
        if page['vat']:
            return {**res, 'vat': page['vat'], 'vatPage': link, 'deepChecked': now()}
    return {**res, 'deepChecked': now()}
deep = [r for r in state['sites'].values() if not r.get('vat') and str(r.get('http', '')).startswith('2') and not r.get('deepChecked')]
print('second pass on sites without a VAT on the homepage:', len(deep))
with ThreadPoolExecutor(max_workers=6) as pool:
    for i, res in enumerate(pool.map(deep_check, deep)):
        state['sites'][res['url']] = res
        if i % 50 == 0:
            save(); print('deep', i, '/', len(deep), flush=True)
save()

vats = sorted({s['vat'] for s in state['sites'].values() if s.get('vat')} - {v for v, r in state['vies'].items() if r.get('valid') is not None})
print('VAT numbers to confirm with VIES:', len(vats))
for i, v in enumerate(vats):
    state['vies'][v] = vies(v)
    time.sleep(1.2)  # stay well under VIES rate limits
    if i % 25 == 0:
        save(); print('vies', i, '/', len(vats), flush=True)
save()
sites = list(state['sites'].values())
print(json.dumps({'sitesChecked': len(sites), 'withVat': sum(1 for s in sites if s.get('vat')),
                  'viesValid': sum(1 for r in state['vies'].values() if r.get('valid')), 'viesInvalid': sum(1 for r in state['vies'].values() if r.get('valid') is False)}))
