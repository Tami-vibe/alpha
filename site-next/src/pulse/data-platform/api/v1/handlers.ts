import italy from '../../../../data/pulse-italy/observations.json';
/**
 * Versioned Pulse API handlers — serialize existing verified modules, no duplicated numbers.
 */
import { REVIEWED_WATER_OBSERVATIONS } from '../../../../data/pulse-reviewed-water';
import { GROUPS, DEMOGRAPHICS, PULSE_META, HEADLINE, GLOBE_LABELS, type PulseEntry } from '../../../../data/pulse';
import { BEA_PCE_VALUES, BEA_PCE_LABELS, BEA_PCE_RELEASE, PULSE_DATASETS } from '../../../../data/pulse-timeseries';
import type { CatalogObservation } from '../../schemas/metric';
import { ATLAS_METRICS, entryGeography } from '../../schemas/geography';
import { normalizeObservation, inferStatus, type PulseGeographyPoint, type PulseMetaRecord, type PulseMetricRecord } from '../../schemas/metric';
import { listSources } from '../../sources/registry';
import { validateDataset } from '../../validation/validate';
import { listCountryIsos } from './country-bundle';

export { getCountryBundle, listCountryIsos, countryDisplayName } from './country-bundle';
export type { CountryBundle } from './country-bundle';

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

export function getMetaV1(): PulseMetaRecord {
  const entries = allEntries();
  return {
    version: PULSE_META.version,
    apiVersion: 'v1',
    lastRefresh: PULSE_META.lastRefresh,
    nextScheduledRefresh: PULSE_META.nextScheduledRefresh,
    methodology: PULSE_META.methodology,
    figureCount: entries.length,
  };
}

export function getMetricsV1(): { meta: PulseMetaRecord; metrics: PulseMetricRecord[]; issues: ReturnType<typeof validateDataset> } {
  const metrics = allEntries().map(toRecord);
  return { meta: getMetaV1(), metrics, issues: validateDataset(metrics) };
}

export function getGeographyV1(): { meta: PulseMetaRecord; points: PulseGeographyPoint[] } {
  const points: PulseGeographyPoint[] = ATLAS_METRICS.flatMap(metric =>
    metric.places.map(place => ({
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
  return { meta: getMetaV1(), points };
}

export function getSourcesV1() {
  return { meta: getMetaV1(), sources: listSources() };
}

export function buildV1Bundle() {
  return {
    meta: getMetaV1(),
    metrics: getMetricsV1().metrics,
    geography: getGeographyV1().points,
    sources: getSourcesV1().sources,
    validation: getMetricsV1().issues,
    countries: listCountryIsos(),
    catalog: getCatalogV1(),
  };
}

/** Complete UI-independent inventory. Atlas rows are adapters, never counted again. */
export function getCatalogV1(filters: Partial<Record<'geographyId' | 'level' | 'metricId' | 'sector' | 'date' | 'unit' | 'source' | 'status', string>> = {}, apiObservations: CatalogObservation[] = []) {
  const levelOf = (id: string): CatalogObservation['level'] => id === 'world' ? 'global' : (id.includes('-MARKET-') || id.includes('-CITY-')) ? 'statistical' : /^[A-Z]{2}$/.test(id) && id !== 'EU' ? 'country' : 'aggregate';
  const geoOf = entryGeography;
  const sectorOf = new Map(GROUPS.flatMap(g => g.sections.flatMap(s => s.entries.map(e => [e.id, s.id] as const))));
  const scalars: CatalogObservation[] = allEntries().map(e => ({
    id: `scalar:${e.id}`, metricId: e.id, datasetId: 'pulse', label: e.label, value: e.value, valueNumeric: e.valueNumeric,
    geographyId: geoOf(e), level: levelOf(geoOf(e)), sector: sectorOf.get(e.id) ?? 'demographics', date: e.period,
    year: Number(e.period.match(/20\d{2}/)?.[0]) || null, unit: e.valueUnit ?? (/\d/.test(e.value) ? e.value.replace(/^[~+−]*/, '').replace(/\+$/, '').replace(/[\d.,]+(?:[–-][\d.,]+)?/,'').trim() : 'qualitative'), source: e.source, sourceUrl: e.sourceUrl,
    status: inferStatus(e.period, e.label, `${e.context ?? ''} ${e.value}`), statusBasis: 'Inferred from original period/label/context; original wording retained.',
    note: `${e.context ?? ''}${geoOf(e) !== (e.countries?.length === 1 ? e.countries[0] : e.region === 'Global' ? 'world' : e.region) ? ' Scope corrected from the explicit place/area in the original label or context; original region preserved in the scalar API.' : ''}`, members: e.countries, provenance: 'repository-attributed', cadence: 'scalar', partial: false,
  }));
  const numeric: CatalogObservation[] = PULSE_DATASETS.flatMap(d => d.data.map((p, index) => {
    const geographyId = d.places?.[p.x] ?? d.geographyId;
    const date = d.period ?? (d.cadence === 'month' || d.cadence === 'cumulative' ? `${p.x} 2026` : d.id === 'GEN_SPENDING' ? p.x.match(/20\d{2}/)![0] : p.x);
    const year = Number(date.match(/20\d{2}/)?.[0]) || null;
    const forecast = d.id === 'FASHION_GROWTH_BY_REGION' || year === 2036 || (year === 2026 && ['US_TRAVEL_HISTORY','US_RESTAURANT_SALES','LUXURY_MARKET_SIZE','US_TRAVEL_SPLIT'].includes(d.id));
    const estimate = d.id === 'FOOD_SHARE_BY_REGION' || d.id === 'GEN_SPENDING';
    const component = d.components ? p.x.replace(/ 20\d{2}$/, '') : '';
    return { id: `${d.id}:${index}`, metricId: d.id + (component ? `:${component}` : ''), datasetId: d.id,
      label: d.components ? `${d.label}: ${component}` : d.places ? `${d.label}: ${p.x}` : d.label,
      value: String(p.y), valueNumeric: p.y, geographyId, level: levelOf(geographyId), sector: d.sector, date, year,
      unit: d.id === 'FOOD_SHARE_BY_REGION' && geographyId === 'US' ? '% of disposable income' : d.unit,
      source: d.source, sourceUrl: d.sourceUrl, status: forecast ? 'forecast' : estimate ? 'estimate' : 'actual',
      statusBasis: 'Adapted from repository dataset metadata; not independently reverified in this audit.',
      note: d.note ?? '', provenance: 'repository-attributed', cadence: d.cadence,
      partial: d.id === 'US_FUEL_MONTHLY' && p.x === 'Nov', comparisonEligible:d.comparisonEligible !== false,
    };
  }));
  const official: CatalogObservation[] = BEA_PCE_VALUES.flatMap(([geographyId,table,line,a,b]) => [2024,2025].map((year,i) => ({
    id:`BEA:${table}:${geographyId}:${line}:${year}`, metricId:`BEA:${table}:${line}`,datasetId:table,
    label:line===1 && table==='SAPCE1' ? 'Personal consumption expenditures' : BEA_PCE_LABELS[line],value:String(i ? b : a),valueNumeric:i ? b : a,geographyId,
    level:geographyId==='US' ? 'country' : 'admin1',sector:line===9 ? 'Food' : line===15 ? 'Housing & Utilities' : [4,11,17].includes(line) ? 'Transport' : line===16 ? 'Health' : [10,5].includes(line) ? 'Retail' : line===19 ? 'Food & Travel' : 'Consumer spending',
    date:String(year),year,unit:table==='SAPCE1' ? 'USD millions, current prices' : 'USD per person per year, current prices',
    source:'BEA state PCE',sourceUrl:BEA_PCE_RELEASE.url,status:'estimate',statusBasis:`Official BEA estimates, same release ${BEA_PCE_RELEASE.date}; archive SHA256 ${BEA_PCE_RELEASE.sha256}`,
    note:'Spending by or on behalf of residents, including imputed housing and third-party payments. Per capita is a population average, not a typical household bill. Categories overlap: never sum parent and child lines. Current prices include inflation.',
    provenance:'official-bea',cadence:'year',partial:false,comparisonEligible:true,
  })));
  const records = [...scalars, ...numeric, ...official, ...REVIEWED_WATER_OBSERVATIONS, ...(italy.observations as CatalogObservation[]), ...apiObservations];
  const byId = new Map<string, CatalogObservation>();
  for (const row of records) {
    const prior = byId.get(row.id);
    if (prior && (prior.metricId !== row.metricId || prior.geographyId !== row.geographyId || prior.date !== row.date || prior.unit !== row.unit)) throw new Error(`Incompatible observation ID: ${row.id}`);
    byId.set(row.id, row);
  }
  const all = [...byId.values()].map(normalizeObservation);
  const observations = all.filter(o => Object.entries(filters).every(([key,value]) => o[key as keyof CatalogObservation] === value));
  return { apiVersion: 'v1', sourceRecordCount: all.length, uniqueMetricKeys: new Set(all.map(o=>o.metricId)).size,
    datasetCount: new Set(all.map(o=>o.datasetId)).size, chartDatasetCount: PULSE_DATASETS.length, observations, note: 'Counts are source records/cells, not independent or additive economic totals. Legacy periods and forecasts are preserved. Atlas aliases are not additional records.' };
}

export { getIndustryComparisonV1 } from './industry-comparison';
