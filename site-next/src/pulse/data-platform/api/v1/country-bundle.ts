import italy from '../../../../data/pulse-italy/observations.json';
/**
 * Country data bundle — all verified Pulse figures for one ISO-3166-1 alpha-2 code.
 * Adapts handlers.ts + geography series; never invents values for uncovered countries.
 */
import { GROUPS, DEMOGRAPHICS, HEADLINE, GLOBE_LABELS, PULSE_META, type PulseEntry, type Region } from '../../../../data/pulse';
import { ATLAS_METRICS, entryGeography } from '../../schemas/geography';
import { inferStatus, type PulseGeographyPoint, type PulseMetaRecord, type PulseMetricRecord } from '../../schemas/metric';

/** Regions that are themselves ISO countries in Pulse data. */
const REGION_AS_ISO: Partial<Record<Region, string>> = {
  US: 'US',
  CA: 'CA',
};

function toRecord(entry: PulseEntry): PulseMetricRecord {
  return {
    id: entry.id,
    geographyId: entryGeography(entry),
    label: entry.label,
    value: entry.value,
    valueNumeric: entry.valueNumeric,
    valueUnit: entry.valueUnit,
    context: entry.context,
    region: entry.region,
    countries: entry.countries,
    source: entry.source,
    sourceUrl: entry.sourceUrl,
    period: entry.period,
    lastUpdated: entry.lastUpdated,
    status: inferStatus(entry.period, entry.label, `${entry.context ?? ''} ${entry.value}`),
  };
}

function allEntries(): PulseEntry[] {
  return [
    HEADLINE,
    ...GLOBE_LABELS,
    ...GROUPS.flatMap(g => g.sections.flatMap(s => s.entries)),
    ...DEMOGRAPHICS.entries,
  ];
}

function entryTouchesIso(entry: PulseEntry, iso: string): boolean {
  return entryGeography(entry) === iso;
}

export type CountryBundle = {
  meta: PulseMetaRecord;
  iso: string;
  name: string;
  available: boolean;
  metrics: PulseMetricRecord[];
  atlasPoints: PulseGeographyPoint[];
  figureCount: number;
};

export function countryDisplayName(iso: string): string {
  try {
    return new Intl.DisplayNames(['en'], { type: 'region' }).of(iso) ?? iso;
  } catch {
    return iso;
  }
}

/** Every ISO that currently has at least one verified Pulse figure or atlas point. */
export function listCountryIsos(): string[] {
  const set = new Set<string>();
  for (const entry of allEntries()) {
    const exact = entryGeography(entry);
    if (/^[A-Z]{2}$/.test(exact) && exact !== 'EU') set.add(exact);
    entry.countries?.forEach(c => set.add(c.toUpperCase()));
    const regionIso = entry.region ? REGION_AS_ISO[entry.region] : undefined;
    if (regionIso) set.add(regionIso);
  }
  for (const metric of ATLAS_METRICS) {
    for (const place of metric.places) {
      if (place.iso && place.iso !== 'EU') set.add(place.iso.toUpperCase());
    }
  }
  if(italy.observations.some(row=>row.geographyId==='IT'))set.add('IT');
  return [...set].sort();
}

export function getCountryBundle(isoInput: string): CountryBundle {
  const iso = isoInput.trim().toUpperCase();
  const metrics = allEntries().filter(e => entryTouchesIso(e, iso)).map(toRecord);
  const atlasPoints: PulseGeographyPoint[] = ATLAS_METRICS.flatMap(metric =>
    metric.places
      .filter(place => place.iso?.toUpperCase() === iso)
      .map(place => ({
        metricId: metric.id,
        placeId: place.id,
        label: place.label,
        iso: place.iso,
        lat: place.lat,
        lon: place.lon,
        value: place.value,
        formatted: place.formatted,
        unit: metric.unit,
        period: place.period,
        source: place.source,
      sourceUrl: place.sourceUrl,
        status: place.status,
      })),
  );
  const figureCount = metrics.length + atlasPoints.length + (iso==='IT'?italy.observations.filter(row=>row.geographyId==='IT').length:0);
  const all = allEntries();
  const meta: PulseMetaRecord = {
    version: PULSE_META.version,
    apiVersion: 'v1',
    lastRefresh: PULSE_META.lastRefresh,
    nextScheduledRefresh: PULSE_META.nextScheduledRefresh,
    methodology: PULSE_META.methodology,
    figureCount: all.length,
  };
  return {
    meta,
    iso,
    name: countryDisplayName(iso),
    available: figureCount > 0,
    metrics,
    atlasPoints,
    figureCount,
  };
}
