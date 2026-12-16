import {observationChange} from '../../../../pages/pulse/financial-model';
/** Scope-aware cross-sectional monitor. Never treats a forecast growth rate as price movement. */
import type { AtlasMetric } from '../../schemas/geography';
import type { getGeoSnapshot } from '../../schemas/hierarchy';
export function getMarketWatch(snapshot: NonNullable<ReturnType<typeof getGeoSnapshot>>, metric: AtlasMetric) {
  const places = snapshot.node.level === 'global' ? metric.places.filter(p => p.iso) : snapshot.node.level === 'country' ? metric.places.filter(p => p.iso === snapshot.node.id) : [];
  return places.slice().sort((a, b) => b.value - a.value).map(place => ({
    ...place, unit: metric.id === 'food-share' && place.iso === 'US' ? '% of disposable income' : metric.unit,
    change: null, comparisonPeriod: null, direction: 'neutral' as const,
  }));
}

/** Changes require two stored, consecutive, complete actual periods of the same series. */
export function getHistoricalMonitor(snapshot: NonNullable<ReturnType<typeof getGeoSnapshot>>) {
  const groups = new Map<string, typeof snapshot.catalog>();
  for (const o of snapshot.catalog) {
    if (!['month','semester','year','quarter'].includes(o.cadence) || o.date.includes('low') || o.date.includes('high')) continue;
    groups.set(o.metricId, [...(groups.get(o.metricId) ?? []), o]);
  }
  const ordinal = (date: string, cadence: string): number => {
    const year = Number(date.match(/20\d{2}/)?.[0]);
    if (cadence === 'year') return year;
    if (cadence === 'quarter') return year*4+Number(date.match(/Q([1-4])/)?.[1]);
    if (cadence === 'semester') return year * 2 + Number(date.match(/H([12])/)?.[1]);
    if (/^20\d{2}-\d{2}-/.test(date)) return year * 12 + Number(date.slice(5,7)) - 1;
    return year * 12 + ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'].indexOf(date.slice(0,3));
  };
  return [...groups.values()].map(points => {
    const ordered=points.slice().sort((a,b)=>ordinal(a.date,a.cadence)-ordinal(b.date,b.cadence));
    const latest = ordered.at(-1)!, previous = ordered.at(-2);
    if(latest.provenance==='official-eurostat'||latest.provenance==='official-istat'){const movement=observationChange(latest,points);return {latest,previous:movement.previous,change:movement.percent,direction:movement.direction==='up'?'up':movement.direction==='down'?'down':'neutral'};}
    const comparable = previous && latest.comparisonEligible !== false && previous.comparisonEligible !== false && ((latest.status === 'actual' && previous.status === 'actual') || (latest.provenance === 'official-bea' && previous.provenance === 'official-bea' && latest.statusBasis === previous.statusBasis)) && !latest.partial && !previous.partial && latest.unit === previous.unit && ordinal(latest.date,latest.cadence) - ordinal(previous.date,previous.cadence) === 1;
    const delta = comparable ? latest.valueNumeric! - previous.valueNumeric! : null;
    const change = delta !== null && previous!.valueNumeric !== 0 ? delta / Math.abs(previous!.valueNumeric!) * 100 : null;
    return { latest, previous, change, direction: change === null || change === 0 ? 'neutral' : change > 0 ? 'up' : 'down' };
  });
}
