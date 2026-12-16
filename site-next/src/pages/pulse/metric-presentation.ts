import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {formatChange,formatObservation,observationChange} from './financial-model';
import {ATECO_PLAIN} from './sector-model';

export const escapeMetric=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export function comparisonExplanation(o:CatalogObservation,rows:CatalogObservation[]):string {
  const c=observationChange(o,rows);
  if(o.status==='forecast')return 'Forecast, not observed growth.';
  if(!c.previous)return 'Only one matching period is stored.';
  if(o.partial||c.previous.partial)return 'A partial period cannot show a full-period change.';
  if(!o.comparisonEligible||!c.previous.comparisonEligible)return 'Change is not verified for these periods.';
  return 'These periods are not a verified match.';
}
/** Displayed % only from a positive base: from a negative base (net balance -10 to -12) the sign of a
 * percentage contradicts the arrow, so readers get the absolute movement instead. The data layer keeps its signed value. */
export const shownPercent=(c:{percent:number|null;previous?:CatalogObservation}):number|null=>c.percent!==null&&(c.previous?.valueNumeric??0)>0?c.percent:null;
/** One presentation for every KPI and measure list; numerical direction is not a rating. */
export function comparisonMarkup(o:CatalogObservation,rows:CatalogObservation[],contextual=false):string {
  const c=observationChange(o,rows),esc=escapeMetric;
  const valid=c.delta!==null;
  const arrow=c.direction==='up'?'↑':c.direction==='down'?'↓':'→';
  const absolute=c.delta!==null?`${c.delta>0?'+':''}${formatObservation({...o,valueNumeric:c.delta})}`:'';
  const change=shownPercent(c)!==null?`${formatChange(c.percent!)}${absolute?` (${absolute})`:''}`:absolute;
  const kind=o.datasetId==='MOVIMPRESE:QUARTERLY'?(o.metricId.endsWith(':ATTIVE')||o.metricId.endsWith(':REGISTRATE')?'stock':'flow'):'';
  return `<div class="pulse-verified-change ${valid?`pulse-verified-change--${contextual?'context':c.direction}`:'pulse-verified-change--unavailable'}" title="${esc(c.reason)}">
    ${valid?`<strong><span data-movement="${c.direction}">${arrow} ${esc(change)}</span> <span class="pulse-change-period">${esc(o.date)} vs ${esc(c.previous!.date)}${kind?` · ${kind}`:''}</span></strong>`:`<span>${esc(comparisonExplanation(o,rows))}</span>`}
    ${c.previous?`<small>Previous · ${esc(c.previous.date)} <b>${esc(formatObservation(c.previous))}</b></small>`:''}
  </div>`;
}
export function metricMeaning(o:CatalogObservation):string {
  if(o.datasetId==='BMC_BOTTLED_WATER')return o.metricId.endsWith(':retail')?'Money spent on bottled water at U.S. retail prices.':o.metricId.endsWith(':volume')?'Total U.S. bottled-water volume, not dollars or tap-water use.':'Money received by producers, before retail markups.';
  if(o.datasetId==='FACTMR_STILL_WATER')return 'Estimated worldwide sales of non-carbonated bottled water.';
  if(o.metricId.includes(':EarnS:'))return 'Average monthly wages and salaries for jobs held all quarter.';
  if(o.datasetId==='QWI')return o.metricId.includes(':Emp:')?'Jobs at workplaces here, not the number of employed residents.':o.metricId.includes(':HirA:')?'Jobs started during the quarter.':'Jobs ended during the quarter.';
  if(o.datasetId==='CBP')return o.metricId.includes(':ESTAB:')?'Employer business locations, not new business openings.':o.metricId.includes(':PAYANN:')?'Total pay for the year, not pay for one worker.':'Employees counted during the source’s reference week.';
  if(o.datasetId==='ACI:AUTOTREND')return o.metricId.endsWith(':FIRST_REG')?'New factory car registrations at the PRA — not dealer sales.':o.metricId.endsWith(':OWNERSHIP_TRANSFER')?'Used-market ownership transfers net of minivolture — not new vehicle sales.':'Cars deregistered from the PRA — not sales.';
  if(o.datasetId==='MOVIMPRESE:QUARTERLY'&&o.industry?.code==='C29')return 'Chamber-registered vehicle manufacturers (ATECO C29). Not autofficine, carrozzerie, gommisti or dealers.';
  return o.note.split('. ')[0]||'The source’s total for this place and period.';
}
/** Plain-language names for simple mode; the technical label stays available in details mode. */
const SIMPLE_LABELS:Record<string,string>={'ACI:PRA:FIRST_REG':'New cars registered','ACI:PRA:OWNERSHIP_TRANSFER':'Used cars changing hands','ACI:PRA:DEREGISTRATION':'Cars deregistered',
 'MOVIMPRESE:ATTIVE':'Active businesses','MOVIMPRESE:REGISTRATE':'Registered businesses','MOVIMPRESE:ISCRIZIONI':'New businesses','MOVIMPRESE:CESSAZIONI':'Businesses closed','MOVIMPRESE:SALDO':'Net new businesses'};
/** Industry rows always carry their industry, so two different industries never share a label. */
export function simpleLabel(o:CatalogObservation):string|undefined {
  const base=SIMPLE_LABELS[o.metricId],code=o.industry?.classification==='ATECO'?o.industry.code:undefined;
  if(!base||!code||code==='TOTAL')return base;
  return `${ATECO_PLAIN[code]??o.industry!.sector} · ${base.charAt(0).toLowerCase()}${base.slice(1)}`;
}
/** Both names in the markup; CSS shows one per mode, so switching modes needs no re-render. */
export function dualLabel(simple:string|undefined,technical:string):string {
  return simple&&simple!==technical?`<span data-simple>${escapeMetric(simple)}</span><span data-tech>${escapeMetric(technical)}</span>`:escapeMetric(technical);
}
