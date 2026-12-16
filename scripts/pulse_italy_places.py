"""Italy sidecar check shared by every Italy ingest script.
Sidecars stay out of the Vite bundle. They reach the live API only through the official publish step
(site-next/src/pulse/data-platform/ingestion/publish.ts, `npm run pulse:publish`), which checks every row against
the cached source evidence and writes catalog pages and place snapshots together. Scripts never write the live API."""
import json
from pathlib import Path

# Same list as ITALY_SIDECARS in publish.ts.
SIDECARS = ('movimprese-industry.json', 'aci-autotrend.json', 'aci-parco.json', 'cciaa-ateco6.json', 'istat-incidenti.json', 'ivass-rui.json')


def sidecar_counts(root: Path) -> dict:
    counts = {name: len(json.loads((root / name).read_text())['observations']) if (root / name).exists() else 0 for name in SIDECARS}
    print('Sidecars updated. Publish with: cd site-next && npm run pulse:publish', counts)
    return counts
