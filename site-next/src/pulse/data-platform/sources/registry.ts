import italy from '../../../data/pulse-italy/observations.json';
import type {CatalogObservation} from '../schemas/metric';
/**
 * Source registry built from verified Pulse entries — no invented providers.
 * Adapts unique source + URL pairs from site-next/src/data/pulse.ts.
 */
import { REVIEWED_WATER_OBSERVATIONS } from '../../../data/pulse-reviewed-water';
import { BEA_PCE_RELEASE, PULSE_DATASETS } from '../../../data/pulse-timeseries';
import { GROUPS, DEMOGRAPHICS, GLOBE_LABELS, HEADLINE, type PulseEntry } from '../../../data/pulse';

export type PulseSource = {
  source: string;
  sourceUrl: string;
  redistribution: 'api-ok' | 'attribution-required' | 'review-required';
  notes: string;
  license?: CatalogObservation['license'];
};

function redistributionFor(source: string): PulseSource['redistribution'] {
  const s = source.toLowerCase();
  if (/\bfred\b|bea|census|eia|eurostat|statistics canada|usda/.test(s)) return 'api-ok';
  if (/bain|mckinsey|nra|cox|acea|str|costar|world data lab|alpen|globalpetrolprices/.test(s)) {
    return 'review-required';
  }
  return 'attribution-required';
}

export function listSources(entries?: PulseEntry[]): PulseSource[] {
  const all = entries ?? [
    ...GROUPS.flatMap(g => g.sections.flatMap(s => s.entries)),
    ...DEMOGRAPHICS.entries,
    HEADLINE, ...GLOBE_LABELS,
    {source:'BEA state PCE',sourceUrl:BEA_PCE_RELEASE.url},
    ...REVIEWED_WATER_OBSERVATIONS.map(o=>({source:o.source,sourceUrl:o.sourceUrl})),
    ...PULSE_DATASETS.map(d=>({source:d.source,sourceUrl:d.sourceUrl})),
  ];
  const map = new Map<string, PulseSource>();
  for (const entry of all) {
    const key = `${entry.source}::${entry.sourceUrl}`;
    if (map.has(key)) continue;
    map.set(key, {
      source: entry.source,
      sourceUrl: entry.sourceUrl,
      redistribution: redistributionFor(entry.source),
      notes: redistributionFor(entry.source) === 'review-required'
        ? 'Confirm redistribution rights before exposing through a public API product.'
        : 'Cite the primary source on every consumer surface.',
    });
  }
  if(!entries)for(const row of italy.observations as CatalogObservation[])map.set(`${row.source}::${row.sourceUrl}`,{source:row.source,sourceUrl:row.sourceUrl,redistribution:'attribution-required',notes:row.license?.attribution??'Dataset license requires review',license:row.license});
  return [...map.values()].sort((a, b) => a.source.localeCompare(b.source));
}
