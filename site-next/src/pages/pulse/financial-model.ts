/** Shared display and comparison rules. Never modifies a published observation. */
import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';

export interface FinancialValue { value: number | undefined; unit: string; fractionalRatio?: boolean }
// Number style follows the selected place: European grouping (4.412,5) for European places, US (4,412.5) elsewhere.
// Short scales (T, B, M and compact notation) keep US style so "$70.9T" reads the same everywhere.
const EUROPE=new Set('AD AL AT BA BE BG BY CH CY CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS SE SI SK SM UA VA XK EU Europe'.split(' '));
let locale='en-US';
export function setNumberStyle(countryCode:string|undefined):void { locale=countryCode&&EUROPE.has(countryCode)?'de-DE':'en-US'; }
export const numberLocale=():string=>locale;
const decimal = (n: number, digits = 2) => n.toLocaleString(locale,{maximumFractionDigits:digits});
export function formatFinancialValue({value,unit,fractionalRatio=false}: FinancialValue): string {
  if (value === undefined || !Number.isFinite(value)) return 'Unavailable';
  if (fractionalRatio || unit.toLowerCase() === 'fractional ratio') return `${decimal(value*100)}%`;
  if (/^%|percent(?:age)?(?: points)?$/i.test(unit.trim())) return `${decimal(value)}${/points/i.test(unit) ? ' percentage points' : '%'}`;
  const currency = /\bCAD\b|Canadian dollars/i.test(unit) ? 'CA$' : /\bCNY\b/i.test(unit) ? 'CN¥' : /\bEUR\b|euros/i.test(unit) ? '€' : /\bGBP\b|pounds sterling/i.test(unit) ? '£' : /\b(?:USD|dollars)\b|^\$/i.test(unit) ? '$' : null;
  if (currency) {
    const scale = /trillions?|\$T\b/i.test(unit) ? 1e12 : /billions?|\$B\b/i.test(unit) ? 1e9 : /millions?|\$M\b/i.test(unit) ? 1e6 : /thousands?/i.test(unit) ? 1e3 : 1;
    const n=value*scale, abs=Math.abs(n);
    const magnitude=abs>=1e12 ? [1e12,'T'] as const : abs>=1e9 ? [1e9,'B'] as const : abs>=1e6 ? [1e6,'M'] as const : null;
    const amount=magnitude ? `${(Math.abs(n)/magnitude[0]).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}${magnitude[1]}` : decimal(Math.abs(n));
    const cadence=/\/\s*month|per month/i.test(unit) ? '/month' : /per person|per capita/i.test(unit) ? '/person' : /\/\s*year|per year/i.test(unit) ? '/year' : '';
    return `${n<0?'-':''}${currency}${amount}${cadence}`;
  }
  if(unit==='million US gallons')return `${(value/1000).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})}B US gal`;
  return `${decimal(value,6)}${unit ? ` ${unit.replace(/^Number of /i,'')}` : ''}`;
}
export const formatObservation = (o: CatalogObservation) => formatFinancialValue({value:o.valueNumeric,unit:o.unit});

export function observationOrder(o: CatalogObservation): number {
  const window=o.date.match(/^\d{4}[–-](\d{4})$/);
  if (window) return Number(window[1])*100;
  const q=o.date.match(/^(\d{4})-Q([1-4])$/);
  if(q)return Number(q[1])*100+Number(q[2])*3;
  const m=o.date.match(/^(\d{4})-(\d{2})$/);
  return m ? Number(m[1])*100+Number(m[2]) : (o.year??Number(o.date.slice(0,4)))*100;
}
const stable=(x:Record<string,string> = {})=>JSON.stringify(Object.entries(x).sort(([a],[b])=>a.localeCompare(b)));
const providerOrigin=(url:string)=>{try{return new URL(url).origin;}catch{return null;}};
export function sameSeries(a: CatalogObservation,b: CatalogObservation): boolean {
  return a.metricId===b.metricId && a.datasetId===b.datasetId && a.geographyId===b.geographyId && a.geoid===b.geoid && a.level===b.level && a.unit===b.unit && a.originalUnit===b.originalUnit && a.source===b.source && providerOrigin(a.sourceUrl)!==null && providerOrigin(a.sourceUrl)===providerOrigin(b.sourceUrl) && a.provenance===b.provenance && a.methodology===b.methodology && a.cadence===b.cadence && a.boundaryVintage===b.boundaryVintage && a.industry?.classification===b.industry?.classification && a.currency===b.currency && a.priceBasis===b.priceBasis && a.statisticalDefinition===b.statisticalDefinition && JSON.stringify(a.statisticalGeography)===JSON.stringify(b.statisticalGeography) && a.industry?.code===b.industry?.code && a.industry?.vintage===b.industry?.vintage && stable(a.industry?.dimensions)===stable(b.industry?.dimensions) && a.metadata?.naicsVintage===b.metadata?.naicsVintage && a.metadata?.naicsCode===b.metadata?.naicsCode && a.metadata?.source.id===b.metadata?.source.id;
}
export function isNumericObservation(o: CatalogObservation): boolean {
  return !['suppressed','missing','unknown'].includes(o.suppressionStatus??'') && Number.isFinite(o.valueNumeric) && !['-1','-2','5','11'].includes(String(o.qualityFlag));
}
export function exactSeries(rows: CatalogObservation[],anchor: CatalogObservation): CatalogObservation[] {
  const periods=new Map<string,CatalogObservation>();
  for(const o of rows) if(sameSeries(anchor,o) && o.status!=='forecast' && isNumericObservation(o)) periods.set(o.date,o);
  return [...periods.values()].sort((a,b)=>observationOrder(a)-observationOrder(b));
}
function ordinal(o:CatalogObservation):number|null {
  if(o.cadence==='year' && /^\d{4}$/.test(o.date))return Number(o.date);
  const month=o.date.match(/^(\d{4})-(\d{2})$/);
  if(o.cadence==='month' && month && Number(month[2])>=1 && Number(month[2])<=12)return Number(month[1])*12+Number(month[2])-1;
  const q=o.date.match(/^(\d{4})-Q([1-4])$/);
  if(o.cadence==='quarter' && q)return Number(q[1])*4+Number(q[2])-1;
  return null;
}
export interface ObservationChange { current:CatalogObservation; previous?:CatalogObservation; percent:number|null; delta:number|null; direction:'up'|'down'|'flat'|'unavailable'; reason:string }
export function observationChange(current:CatalogObservation, rows:CatalogObservation[]):ObservationChange {
  const previous=rows.filter(o=>sameSeries(current,o) && observationOrder(o)<observationOrder(current)).sort((a,b)=>observationOrder(b)-observationOrder(a))[0];
  const unavailable=(reason:string):ObservationChange=>({current,previous,percent:null,delta:null,direction:'unavailable',reason});
  if(!isNumericObservation(current))return unavailable('The current value is missing or suppressed.');
  if(!previous)return unavailable('No earlier observation with the same definition is stored.');
  if(!isNumericObservation(previous))return unavailable('The previous value is missing or suppressed.');
  if(current.comparisonEligible!==true || previous.comparisonEligible!==true)return unavailable('Change not verified: the catalog has not approved this comparison.');
  if(!current.methodology || !previous.methodology)return unavailable('The methodology is unknown.');
  if(current.partial || previous.partial)return unavailable('A partial period cannot be compared with a full period.');
  if(current.status==='forecast' || previous.status==='forecast')return unavailable('Forecasts are not observed changes.');
  if(current.status!==previous.status || current.statusBasis!==previous.statusBasis || current.releaseId!==previous.releaseId)return unavailable('The release or statistical basis differs.');
  const now=ordinal(current),then=ordinal(previous);
  if(now===null || then===null || now-then!==1)return unavailable('Periods overlap, have gaps, or use an unsupported comparison interval.');
  const delta=current.valueNumeric!-previous.valueNumeric!;
  if(previous.valueNumeric===0)return {current,previous,percent:null,delta,direction:delta===0?'flat':delta>0?'up':'down',reason:'Absolute change only: percentage change from zero is undefined.'};
  const percent=delta/previous.valueNumeric!*100;
  if(!Number.isFinite(percent))return unavailable('Percentage change cannot be calculated safely.');
  return {current,previous,percent,delta,direction:delta===0?'flat':delta>0?'up':'down',reason:'Same provider, geography, metric, unit, methodology, vintage, release and consecutive period. Numerical movement is not a judgment of good or bad.'};
}
export const formatChange=(n:number)=>`${n>0?'+':''}${n.toFixed(2)}%`;
