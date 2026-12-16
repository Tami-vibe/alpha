"""Shared mapping of Italian statistical publishers' names to Pulse/ISTAT geography nodes.
Used by every province-level Italy import (ACI Autoritratto, Chamber of Commerce ATECO tables),
so all sources resolve the same name to the same node. Unknown names fail loudly; nothing is guessed."""
import re
import unicodedata


def fold(s):
    s = unicodedata.normalize('NFKD', s)
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r'\s+', ' ', re.sub(r"[’'`\-.]", ' ', s.upper())).strip()


REGION_ALIAS = {'TRENTINO ALTO ADIGE': 'IT-REG-04', 'FRIULI VENEZIA GIULIA': 'IT-REG-06', 'EMILIA ROMAGNA': 'IT-REG-08', 'VALLE D AOSTA': 'IT-REG-02'}
PREFIX = re.compile(r'^(PROVINCIA AUTONOMA DI|PROVINCIA DEL|PROVINCIA DELL|PROVINCIA DELLA|PROVINCIA DI|PROVINCIA|CITTA METROPOLITANA DI|LIBERO CONSORZIO COMUNALE DI|LIBERO CONSORZIO DI COMUNI DI)\s+')
# Publishers still use pre-2026 names; codes are ISTAT province codes (historicalProvinceCode where reorganised).
PROV_ALIAS = {'MONZA BRIANZA': '108', 'MONZA E DELLA BRIANZA': '108', 'BARLETTA TRANI': '110', 'BARLETTA ANDRIA TRANI': '110',
              'REGGIO EMILIA': '035', 'REGGIO NELL EMILIA': '035', 'BOLZANO': '021', 'FORLI CESENA': '040',
              'VERBANO CUSIO OSSOLA': '103', 'AOSTA': '007', 'VALLE D AOSTA': '007', 'MASSA CARRARA': '045', 'PESARO E URBINO': '041',
              'SUD SARDEGNA': '111', 'REGGIO CALABRIA': '080', 'REGGIO DI CALABRIA': '080',
              # Sardinia: 2025 publications use the pre-2026 provinces, whose borders differ from the 2026 ones,
              # so they map to the historical province nodes (never to the new provinces with the same name).
              'SASSARI': '090', 'NUORO': '091', 'ORISTANO': '095', 'CAGLIARI': '292'}


class ItalyGeo:
    def __init__(self, geo):
        self.nodes = geo['nodes']
        self.admin1 = [n for n in self.nodes if n['level'] == 'admin1']
        self.admin2 = [n for n in self.nodes if n['level'] == 'admin2']
        self.admin2_by_id = {n['id']: n for n in self.admin2}

    def region_id(self, name):
        f = fold(name)
        if f in REGION_ALIAS:
            return REGION_ALIAS[f]
        hits = [n for n in self.admin1 if fold(n['name']).split('/')[0].strip() == f or fold(n['name']).startswith(f)]
        if len(hits) != 1:
            raise SystemExit(f'Unmapped region {name}')
        return hits[0]['id']

    @staticmethod
    def _core(n):
        return re.sub(r'\s*\(UNITA STATISTICA\)$', '', PREFIX.sub('', fold(n['name'])).split('/')[0].strip())

    def province_node(self, name):
        f = fold(name)
        code = PROV_ALIAS.get(f)
        if code:
            hits = [n for n in self.admin2 if n['code'] == code] or [n for n in self.admin2 if n.get('historicalProvinceCode') == code]
        else:
            hits = [n for n in self.admin2 if self._core(n) == f]
            hits = [n for n in hits if not n.get('historical')] or hits
        if len(hits) != 1:
            raise SystemExit(f'Unmapped or ambiguous province {name}: {[h["id"] for h in hits]}')
        return hits[0]


class ComuneLocator:
    """Point-in-polygon against the cached ISTAT municipality boundaries (boundaries/municipalities-<prov>.json).
    Returns the comune geographyId, or None when the point is outside every loaded comune (never the nearest one)."""
    def __init__(self, root, province_codes, shapes=None):
        """shapes: optional (geographyId, GeoJSON geometry) pairs used instead of the ISTAT files (e.g. Census US counties)."""
        import json
        if shapes is None:
            shapes = [(f['properties']['geographyId'], f['geometry']) for code in province_codes
                      for f in json.loads((root / 'boundaries' / f'municipalities-{code}.json').read_text())['features']]
        self.polys = []
        for gid, g in shapes:
                rings = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
                for poly in rings:
                    xs = [p[0] for p in poly[0]]; ys = [p[1] for p in poly[0]]
                    self.polys.append((gid, (min(xs), min(ys), max(xs), max(ys)), poly))
        # Grid index (0.1° cells) so national runs do not test every comune for every point.
        self.grid = {}
        for item in self.polys:
            x0, y0, x1, y1 = item[1]
            for cx in range(int(x0 * 10), int(x1 * 10) + 1):
                for cy in range(int(y0 * 10), int(y1 * 10) + 1):
                    self.grid.setdefault((cx, cy), []).append(item)

    @staticmethod
    def _inside(x, y, ring):
        hit, j = False, len(ring) - 1
        for i in range(len(ring)):
            xi, yi = ring[i][0], ring[i][1]; xj, yj = ring[j][0], ring[j][1]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / ((yj - yi) or 1e-12) + xi:
                hit = not hit
            j = i
        return hit

    def locate(self, lon, lat):
        for gid, (x0, y0, x1, y1), poly in self.grid.get((int(lon * 10), int(lat * 10)), ()):
            if x0 <= lon <= x1 and y0 <= lat <= y1 and self._inside(lon, lat, poly[0]) and not any(self._inside(lon, lat, h) for h in poly[1:]):
                return gid
        return None


SCOPES = ('liguria', 'italy')

def scope_provinces(root, scope):
    """ISTAT province codes covered by a pipeline scope (current, non-historical provinces only)."""
    import json
    if scope not in SCOPES:
        raise SystemExit(f'Unknown scope {scope!r}; use one of {SCOPES}')
    nodes = json.loads((root / 'geographies.json').read_text())['nodes']
    return [n['code'] for n in nodes if n['level'] == 'admin2' and n.get('countryCode') == 'IT' and not n.get('historical')
            and (scope == 'italy' or n['parentId'] == 'IT-REG-07')]
