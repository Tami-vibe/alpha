/** Plot continuity is separate from approval to publish a percentage-change statistic. */
import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {isNumericObservation,observationChange,observationOrder,sameSeries} from './financial-model';

export function mayConnect(a:CatalogObservation,b:CatalogObservation):boolean {
 if(!sameSeries(a,b)||!isNumericObservation(a)||!isNumericObservation(b)||a.partial||b.partial||a.status==='forecast'||b.status==='forecast')return false;
 if(observationChange(b,[a]).percent!==null)return true;
 // The nationwide BEA adapter conservatively disables all change calculations.
 // Its exact source geography and same-release annual history still define a continuous plot.
 return a.provenance==='official-bea' && b.provenance==='official-bea' &&
   /^BEA_CA(?:GDP1|INC1|EMP25N)$/.test(a.datasetId) && a.cadence==='year' &&
   /^\d{4}$/.test(a.date) && Number(b.date)-Number(a.date)===1 &&
   !!a.releaseId && a.releaseId===b.releaseId && a.publicationDate===a.releaseId && b.publicationDate===b.releaseId &&
   a.sourceGeoFIPS===a.geoid && b.sourceGeoFIPS===b.geoid && !!a.geoid &&
   a.level==='admin2' && !!a.methodology && a.methodology===b.methodology &&
   a.status===b.status && a.statusBasis===b.statusBasis &&
   new URL(a.sourceUrl).hostname==='apps.bea.gov';
}
export function chartHistory(rows:CatalogObservation[]){
 const series=rows.slice().filter(isNumericObservation).sort((a,b)=>observationOrder(a)-observationOrder(b));
 const annual=series.length>0&&series.every(o=>o.cadence==='year'&&/^\d{4}$/.test(o.date));
 const first=annual?Number(series[0].date):0,last=annual?Number(series.at(-1)!.date):0;
 const categories=annual&&last-first<=150?Array.from({length:last-first+1},(_,i)=>String(first+i)):series.map(o=>o.date);
 const byPeriod=new Map(series.map(o=>[o.date,o]));
 const connectedIntervals=categories.slice(0,-1).map((date,i)=>{const a=byPeriod.get(date),b=byPeriod.get(categories[i+1]);return !!a&&!!b&&mayConnect(a,b);});
 return {series,categories,connectedIntervals,connectedPairs:connectedIntervals.filter(Boolean).length,gaps:categories.filter(date=>!byPeriod.has(date)).length};
}
/** One trend line per exact series: metric + dataset + industry + unit + geography. Sub-industry
 * breakdowns stay in Business Activity; the overview keeps the all-industry (TOTAL) line. */
export function overviewTrendGroups(rows:CatalogObservation[]):CatalogObservation[][]{
 const groups=new Map<string,Map<string,CatalogObservation>>();
 for(const o of rows){
  const code=o.industry?.code;if(code&&code!=='TOTAL')continue;
  const key=[o.metricId,o.datasetId,o.geographyId,o.unit,o.industry?.classification??'',code??''].join('|');
  const byDate=groups.get(key)??new Map<string,CatalogObservation>();byDate.set(o.date,o);groups.set(key,byDate);
 }
 return [...groups.values()].map(m=>[...m.values()]);
}
