/** County presentation. Published observations are read-only. */
import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {comparisonMarkup,dualLabel,simpleLabel} from './metric-presentation';
import {lineChart} from './charts';
import {chartHistory} from './chart-history';
import {renderCountyCoverage} from './county-coverage';
import {exactSeries, formatChange, formatObservation, isNumericObservation, numberLocale, observationChange, observationOrder} from './financial-model';
import {kpiTile, allocation} from './sector-intelligence';

const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
export const COUNTY_TABS=['Overview','Trends','Business Activity','Housing','Data Explorer'] as const;
export type CountyTab=typeof COUNTY_TABS[number];
export const tabId=(tab:CountyTab)=>tab.toLowerCase().replaceAll(' ','-');
export const periodOrder=observationOrder;
export const COUNTY_METRICS={
  jobs:'QWI:2022:00:Emp:A00:U',earnings:'QWI:2022:00:EarnS:A00:U',applications:'BFS:COUNTY:BA',
  units:'BPS:MONTHLY:UNITS',buildings:'BPS:MONTHLY:BLDGS',income:'ACS1:B19013_001E',rent:'ACS1:B25064_001E',
  gdp:'BEA:CAGDP1:1',hires:'QWI:2022:00:HirA:A00:U',separations:'QWI:2022:00:Sep:A00:U',
  establishments:'CBP:NAICS2017:00:ESTAB:EMPSZES001:LFO001',stock:'ACS5:B25001_001E',
  personalIncome:'BEA:CAINC1:1',population:'BEA:CAINC1:2',perPerson:'BEA:CAINC1:3',
} as const;
export type CountyMetric=keyof typeof COUNTY_METRICS;
export interface CountyCoverage {metricId:string;latestPublishedPeriod:string;availability:string;flag:string|number|null}
export interface CountyView {period?:string;trend?:CountyMetric;geographyName?:string;coverage?:CountyCoverage[]}
const labels:Record<CountyMetric,string>={jobs:'Jobs based here',earnings:'Average monthly earnings',applications:'Business applications',units:'Homes authorized',buildings:'Buildings authorized',income:'Household income',rent:'Monthly rent',gdp:'Local production',hires:'Hires',separations:'Separations',establishments:'Business locations',stock:'Housing stock',personalIncome:'Total personal income',population:'Population',perPerson:'Income per person'};
const meaning:Record<CountyMetric,string>={jobs:'Jobs at local workplaces; not employed residents.',earnings:'Average monthly earnings at stable jobs, including wages and salaries; not a salary rate.',applications:'Requests to start a business; not confirmed openings.',units:'Homes permitted to be built; not completed homes.',buildings:'Buildings allowed by permits; not completed construction.',income:'Half of households earn more; half earn less. Income is not spending.',rent:'Middle monthly rent, including counted utilities. A rise means higher housing costs.',gdp:'Value produced locally, adjusted for prices. This is real GDP, not spending.',hires:'Jobs started during a quarter; not net job growth.',separations:'Jobs ended during a quarter; not business closures.',establishments:'Existing employer business locations, not new openings.',stock:'Housing units counted in a five-year survey estimate.',personalIncome:'Residents’ total income, including benefits and investments.',population:'People living in this county.',perPerson:'Total personal income divided by population; not typical household pay.'};

export function countySeries(rows:CatalogObservation[],metricId:string):CatalogObservation[] {
  const anchor=rows.filter(o=>o.metricId===metricId && o.status!=='forecast' && isNumericObservation(o)).sort((a,b)=>periodOrder(b)-periodOrder(a))[0];
  return anchor ? exactSeries(rows,anchor) : [];
}
/** Fallbacks are explicitly labeled surveys/releases, never combined into one history. */
export function metricSeries(rows:CatalogObservation[],key:CountyMetric):CatalogObservation[] {
  const direct=countySeries(rows,COUNTY_METRICS[key]);
  if(direct.length)return direct;
  if(key==='income'||key==='rent')return countySeries(rows,key==='income'?'ACS5:B19013_001E':'ACS5:B25064_001E');
  if(['gdp','personalIncome','population','perPerson'].includes(key)) {
    const prefix=COUNTY_METRICS[key]+':release-';
    const anchor=rows.filter(o=>o.metricId.startsWith(prefix) && isNumericObservation(o)).sort((a,b)=>periodOrder(b)-periodOrder(a)||(b.publicationDate??'').localeCompare(a.publicationDate??''))[0];
    return anchor ? exactSeries(rows,anchor) : [];
  }
  // Italy Movimprese geography totals — registrations/closures are not statistical births/deaths.
  if(key==='applications')return countySeries(rows,'MOVIMPRESE:ISCRIZIONI');
  if(key==='establishments')return countySeries(rows,'MOVIMPRESE:ATTIVE');
  if(key==='hires')return countySeries(rows,'MOVIMPRESE:REGISTRATE');
  if(key==='separations')return countySeries(rows,'MOVIMPRESE:CESSAZIONI');
  return [];
}
function selected(rows:CatalogObservation[],key:CountyMetric,period='') {
  const series=metricSeries(rows,key);
  return period ? series.find(o=>o.date===period) : series.at(-1);
}
function selectedMetric(rows:CatalogObservation[],metricId:string,period='') {
  const series=countySeries(rows,metricId);
  return period ? series.find(o=>o.date===period) : series.at(-1);
}
const source=(o:CatalogObservation)=>`<a href="${esc(o.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(o.source)} ↗</a>`;
function provenance(o:CatalogObservation,rows:CatalogObservation[]):string {
  const change=observationChange(o,rows);
  return `<details class="pulse-county-explanation" data-tech><summary>Numbers & source</summary><p>${esc(o.label)}. ${esc(o.note)}</p><p>Raw value: ${esc(o.value)} · Original unit: ${esc(o.originalUnit??o.unit)} · Method: ${esc(o.methodology??'unknown')}</p><p>${esc(o.status)}${o.partial?' · partial':''} · Published ${esc(o.publicationDate??'date unavailable')} · Retrieved ${esc(o.retrievedAt??'timestamp unavailable')}</p><p>${esc(change.reason)}${change.previous ? ` Earlier stored record: ${esc(change.previous.value)} ${esc(change.previous.unit)} (${esc(change.previous.date)}).` : ''}</p>${change.percent!==null ? `<p>(${o.valueNumeric} − ${change.previous!.valueNumeric}) ÷ ${change.previous!.valueNumeric} × 100 = ${change.percent}%. Display rounded to two decimal places. This is not a test of statistical significance.</p>`:''}<code>${esc(o.id)}</code></details>`;
}
export function changeMarkup(o:CatalogObservation,rows:CatalogObservation[],contextual=false):string {
  return comparisonMarkup(o,rows,contextual);
}
const brief:Partial<Record<CountyMetric,string>>={jobs:'Local workplace jobs, not employed residents.',earnings:'Pay at stable jobs, not household income.',applications:'Requests, not confirmed openings.',units:'Permits, not completed homes.',income:'Half of households earn more; half earn less.',gdp:'Value made locally, adjusted for prices.'};
function cardValue(o:CatalogObservation):string {
  const formatted=formatObservation(o), count=formatted.match(/^(-?[\d,]+(?:\.\d+)?) (.+)$/);
  return count ? `${esc(count[1])} <span class="pulse-value-unit">${esc(count[2])}</span>` : esc(formatted);
}
function card(rows:CatalogObservation[],key:CountyMetric,view:CountyView):string {
  return observationCard(rows,selected(rows,key,view.period),view,labels[key],brief[key]??meaning[key],COUNTY_METRICS[key],key==='rent');
}
function observationCard(rows:CatalogObservation[],o:CatalogObservation|undefined,view:CountyView,fallbackTitle:string,fallbackSummary:string,coverageMetricId:string,contextual=false):string {
  const coverage=view.coverage?.find(cell=>cell.metricId===(o?.metricId??coverageMetricId));
  const coverageMessage=coverage && coverage.availability!=='available' && (!view.period || view.period===coverage.latestPublishedPeriod) ? `${coverage.latestPublishedPeriod}: ${coverage.availability}. ${o?'Latest numeric value shown.':'Missing is not zero.'}` : '';
  const title=o?.datasetId==='MOVIMPRESE:QUARTERLY'?o.label:fallbackTitle;
  const summary=o?.datasetId==='MOVIMPRESE:QUARTERLY'?o.statisticalDefinition??o.note:fallbackSummary;
  return `<article class="pulse-county-kpi${o && !view.period ? ' pulse-county-kpi--recent':''}"${o?` data-observation-id="${esc(o.id)}"`:' data-missing'}><div class="pulse-county-kpi__top"><h3>${o?dualLabel(simpleLabel(o),title):esc(title)}</h3>${o?`<span class="pulse-latest-badge">${view.period?'Selected':'Latest'}</span>`:''}</div><strong class="pulse-county-kpi__value">${o?cardValue(o):'Unavailable'}</strong><p class="pulse-county-kpi__period">${o?`${esc(o.date)} · ${esc(o.status)}${o.datasetId==='ACS5'?' · 5-year survey':''}`:view.period?`No stored value for ${esc(view.period)}`:'No numeric value stored'}</p><div class="pulse-kpi-movement">${o?changeMarkup(o,rows,contextual): '<p class="pulse-county-footnote">Missing is not zero. No other period or county substituted.</p>'}</div>${coverageMessage?`<p class="pulse-county-availability">${esc(coverageMessage)}</p>`:''}<p class="pulse-county-kpi__summary"${o?.datasetId==='MOVIMPRESE:QUARTERLY'?' data-tech':''}>${esc(summary)}</p>${o?`<div class="pulse-county-kpi__source">${source(o)}</div>${provenance(o,rows)}`:''}</article>`;
}
function primaryTrend(rows:CatalogObservation[],view:CountyView):string {
  const key=view.trend??'gdp',o=selected(rows,key,view.period),series=o?metricSeries(rows,key).filter(r=>periodOrder(r)<=periodOrder(o)).slice(-10):[];
  const options=(Object.keys(COUNTY_METRICS) as CountyMetric[]).filter(k=>metricSeries(rows,k).length || k===key);
  const c=o?observationChange(o,rows):undefined;
  const plot=chartHistory(series);
  return `<section class="pulse-primary-trend" aria-label="Primary economic trend"${o?'':' data-missing'} data-connected-pairs="${plot.connectedPairs}" data-history-gaps="${plot.gaps}"><div class="pulse-county-section-head"><div><h2>${labels[key]}</h2><p>${o?`${esc(o.date)} · ${esc(formatObservation(o))}`:'No observation for this selection'}</p></div><label>Primary trend<select data-county-trend>${options.map(k=>`<option value="${k}"${k===key?' selected':''}>${labels[k]}</option>`).join('')}</select></label></div>${c?.percent!==null && c?.percent!==undefined?`<p class="pulse-primary-signal">${labels[key]} is ${formatChange(c.percent)} compared with ${esc(c.previous!.date)}.</p>`:'<p class="pulse-county-footnote">Stored observations only. A change has not been verified for this selection.</p>'}${series.length>1?lineChart({data:series.map(r=>({x:r.date,y:r.valueNumeric!})),height:180,historical:true,connect:plot.connectedPairs>0,categories:plot.categories,connectedIntervals:plot.connectedIntervals,format:n=>formatObservation({...o!,valueNumeric:n}),ariaLabel:`${labels[key]} in ${view.geographyName??'selected county'}, ${series[0].date} to ${o!.date}, ${o!.unit}`}):'<p class="pulse-county-footnote">Not enough stored observations for a chart. Choose another period or primary trend.</p>'}<p class="pulse-county-chart-meta">${o?`${source(o)} · ${esc(o.unit)}.`:'No substitution from another geography or period.'}</p><details class="pulse-county-explanation"><summary>Chart values & interpretation</summary><table class="pulse-monitor"><thead><tr><th>Period</th><th>Formatted value</th><th>Raw / original unit</th></tr></thead><tbody>${series.map(r=>`<tr><td>${esc(r.date)}</td><td>${esc(formatObservation(r))}</td><td>${esc(r.value)} ${esc(r.unit)}</td></tr>`).join('')}</tbody></table><p>Lines join only consecutive same-definition observations. Blank periods remain gaps. Same-release BEA history can be plotted continuously even when percentage-change approval is absent; the stored approval flag is never changed. Arrows show numerical movement, not good or bad.</p></details></section>`;
}
function industries(rows:CatalogObservation[],view:CountyView):string {
  const ids=[...new Set(rows.filter(o=>o.datasetId==='QWI' && /^QWI:2022:(?!00:).+:Emp:A00:U$/.test(o.metricId)).map(o=>o.metricId))];
  return `<div class="pulse-catalog-table" role="region" tabindex="0" aria-label="Latest county industry employment"><table><thead><tr><th>Industry / NAICS</th><th>Jobs / period</th><th>Source</th></tr></thead><tbody>${ids.map(id=>{const s=countySeries(rows,id),o=view.period?s.find(r=>r.date===view.period):s.at(-1);return o?`<tr><td>NAICS ${esc(o.industry?.code??id.split(':')[2])}<small>Classification ${esc(o.industry?.vintage??'unknown')}</small></td><td>${esc(formatObservation(o))}<small>${esc(o.date)}</small></td><td>${source(o)}${provenance(o,rows)}</td></tr>`:'';}).join('')}</tbody></table></div>`;
}
const MOVIMPRESE_BA_METRICS=['MOVIMPRESE:REGISTRATE','MOVIMPRESE:ATTIVE','MOVIMPRESE:ISCRIZIONI','MOVIMPRESE:CESSAZIONI','MOVIMPRESE:SALDO'] as const;
/** Reuses lineChart + chartHistory for Movimprese quarterly series inside Business Activity. */
function movimpreseTrends(rows:CatalogObservation[],view:CountyView):string {
  const seriesList=MOVIMPRESE_BA_METRICS.map(id=>countySeries(rows,id)).filter(series=>series.length>1);
  if(!seriesList.length)return '';
  return `<div class="pulse-block__head"><h2 class="pulse-block__title">Quarterly registry trends</h2><span class="pulse-block__hint">Source periods preserved · stocks and flows labeled on each series</span></div><div class="pulse-trend-grid">${seriesList.map(series=>{
    const o=view.period?series.find(r=>r.date===view.period)??series.at(-1)!:series.at(-1)!,plot=chartHistory(series);
    return `<article class="pulse-mini-trend"><h3>${esc(o.label)}</h3><p>${esc(o.statisticalDefinition??o.note.split('. ')[0]??'')}</p>${lineChart({data:series.map(r=>({x:r.date,y:r.valueNumeric!})),height:180,historical:true,connect:plot.connectedPairs>0,categories:plot.categories,connectedIntervals:plot.connectedIntervals,format:n=>formatObservation({...o,valueNumeric:n}),ariaLabel:`${o.label} in ${view.geographyName??'selected geography'}, ${series[0].date} to ${series.at(-1)!.date}`})}<p>${esc(o.unit)} · ${source(o)} · ${esc(series[0].date)} to ${esc(series.at(-1)!.date)}</p></article>`;
  }).join('')}</div>`;
}
/** Lucide icons (ISC licence, installed package lucide-static). */
const ICON={people:"<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' /><path d='M16 3.128a4 4 0 0 1 0 7.744' /><path d='M22 21v-2a4 4 0 0 0-3-3.87' /><circle cx='9' cy='7' r='4' />",home:"<path d='M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8' /><path d='M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' />",wallet:"<path d='M19 7V4a1 1 0 0 0-1-1H5a2 2 0 0 0 0 4h15a1 1 0 0 1 1 1v4h-3a2 2 0 0 0 0 4h3a1 1 0 0 0 1-1v-2a1 1 0 0 0-1-1' /><path d='M3 5v14a2 2 0 0 0 2 2h15a1 1 0 0 0 1-1v-4' />",jobs:"<path d='M16 20V4a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16' /><rect width='20' height='14' x='2' y='6' rx='2' />",key:"<path d='M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z' /><circle cx='16.5' cy='7.5' r='.5' fill='currentColor' />",coins:"<path d='M11 15h2a2 2 0 1 0 0-4h-3c-.6 0-1.1.2-1.4.6L3 17' /><path d='m7 21 1.6-1.4c.3-.4.8-.6 1.4-.6h4c1.1 0 2.1-.4 2.8-1.2l4.6-4.4a2 2 0 0 0-2.75-2.91l-4.2 3.9' /><path d='m2 16 6 6' /><circle cx='16' cy='9' r='2.9' /><circle cx='6' cy='5' r='3' />"};
const n=(v:number)=>Math.round(v).toLocaleString(numberLocale());
const latest=(rows:CatalogObservation[],metricId:string)=>countySeries(rows,metricId).at(-1);
/** Fintech snapshot strip: the four figures a marketing team reads first. Tinted + icon; "How we know" in Details mode. */
function snapshotStrip(rows:CatalogObservation[],view:CountyView):string {
  const people=latest(rows,'CENSUS:POPEST2025:POP'),owners=latest(rows,'ACS5:HOUSING:OWNERS'),homes=latest(rows,'ACS5:HOUSING:HOMES'),income=selected(rows,'income',view.period),jobs=selected(rows,'jobs',view.period);
  if(!people&&!owners)return '';
  return `<section class="pulse-sx__card pulse-sx__kpis pulse-county-strip" aria-label="Key figures">
    ${people?kpiTile('People',n(people.valueNumeric!),`Census estimate · 1 Jul ${esc(people.date)}`,people,'',{slot:0,ico:ICON.people}):''}
    ${owners&&homes?kpiTile('Homes owned by the people living in them',n(owners.valueNumeric!),`${Math.round(owners.valueNumeric!/homes.valueNumeric!*100)}% of homes · survey ${esc(owners.date)}`,owners,`Calculated share: ${n(owners.valueNumeric!)} owner homes ÷ ${n(homes.valueNumeric!)} homes lived in.`,{slot:2,ico:ICON.home}):''}
    ${income?kpiTile('Household income',esc(formatObservation(income)),`typical household · ${esc(income.date)}`,income,'',{slot:3,ico:ICON.wallet}):''}
    ${jobs?kpiTile('Jobs based here',n(jobs.valueNumeric!),`local workplaces · ${esc(jobs.date)}`,jobs,'',{slot:1,ico:ICON.jobs}):''}</section>`;
}
/** Homes: owners vs renters, and owners with or without a mortgage (Census ACS). Split bars, plain words. */
function homesCard(rows:CatalogObservation[]):string {
  const g=(m:string)=>latest(rows,`ACS5:HOUSING:${m}`),homes=g('HOMES'),owners=g('OWNERS'),renters=g('RENTERS'),withM=g('WITH_MORTGAGE'),noM=g('NO_MORTGAGE'),cost=g('MORTGAGE_COST');
  if(!homes||!owners||!renters)return '';
  return `<section class="pulse-sx__card pulse-county-homes" aria-label="Homes and homeowners"><div class="pulse-sx__card-head"><h2>Homes and homeowners</h2><p>Census household survey, ${esc(homes.date)} average. ${n(homes.valueNumeric!)} homes are lived in.</p></div>
    <div class="pulse-county-homes__grid">${allocation('Who lives here',homes.valueNumeric!,[{name:'Owners',n:owners.valueNumeric!,ico:ICON.home},{name:'Renters',n:renters.valueNumeric!,ico:ICON.key}])}
    ${withM&&noM?allocation('Owners and mortgages',owners.valueNumeric!,[{name:'Owned outright',n:noM.valueNumeric!,ico:ICON.home},{name:'With a mortgage',n:withM.valueNumeric!,ico:ICON.coins}]):''}</div>
    ${cost?`<p class="pulse-county-homes__cost"><span>Typical monthly cost for owners with a mortgage</span><strong>${esc(formatObservation(cost))}</strong><small>mortgage, taxes, insurance, utilities and fees · median · ${esc(cost.date)}</small></p>`:''}
    <p class="pulse-sx__source">Source: <a href="${esc(homes.sourceUrl)}" target="_blank" rel="noopener noreferrer">U.S. Census Bureau — American Community Survey ↗</a> · ${esc(homes.date)}</p></section>`;
}
export function renderCountyDashboard(rows:CatalogObservation[],active:CountyTab,view:CountyView={}):string {
  const selectedTab=(tab:CountyTab)=>active===tab;
  const periods=[...new Map(rows.slice().sort((a,b)=>periodOrder(b)-periodOrder(a)).map(o=>[o.date,o.date])).keys()];
  return `<div class="pulse-county-navigation"><div class="pulse-county-tabs" role="tablist" aria-label="County intelligence sections">${COUNTY_TABS.map(tab=>`<button type="button" role="tab" id="county-tab-${tabId(tab)}" data-county-tab="${tab}" aria-controls="county-panel-${tabId(tab)}" aria-selected="${selectedTab(tab)}" tabindex="${selectedTab(tab)?0:-1}">${tab}</button>`).join('')}</div><div class="pulse-snapshot-controls"><label class="pulse-snapshot-period">Snapshot period<select data-county-period><option value="">Latest per series</option>${periods.map(p=>`<option${p===view.period?' selected':''}>${esc(p)}</option>`).join('')}</select></label><button type="button" class="pulse-filter-action" data-county-latest>Latest Available</button></div></div>
  <div id="county-panel-overview" role="tabpanel" aria-labelledby="county-tab-overview" ${selectedTab('Overview')?'':'hidden'}>${snapshotStrip(rows,view)}${homesCard(rows)}<div class="pulse-latest-snapshot"><div><span class="pulse-latest-badge">${view.period?'Selected':'Latest'}</span><h2>${view.period?esc(view.period)+' snapshot':'Latest Snapshot'}</h2><p>Periods vary by source. Green means higher, red means lower, not better or worse.</p></div><span class="pulse-snapshot-count">${view.period?rows.filter(o=>o.date===view.period).length:rows.length} matching observations</span></div><div class="pulse-county-kpis" aria-label="Latest county indicators">${(['jobs','earnings','applications','units','income','gdp'] as const).map(key=>card(rows,key,view)).join('')}</div><div class="pulse-county-summary-grid">${primaryTrend(rows,view)}<div data-county-market></div></div>${renderCountyCoverage(rows,view.coverage??[])}<p class="pulse-county-footnote">Current means latest stored, not live. Survey estimates are uncertain. County consumer spending is unavailable. <button type="button" data-county-open="Data Explorer">Inspect source records →</button></p></div>
  <div id="county-panel-business-activity" role="tabpanel" aria-labelledby="county-tab-business-activity" ${selectedTab('Business Activity')?'':'hidden'}><div class="pulse-county-section-head"><h2>Business activity</h2><button type="button" data-county-open="Data Explorer">Inspect source records ↗</button></div><div class="pulse-county-kpis ${rows.some(o=>o.datasetId==='MOVIMPRESE:QUARTERLY')?'pulse-county-kpis--movimprese':'pulse-county-kpis--four'}">${rows.some(o=>o.datasetId==='MOVIMPRESE:QUARTERLY')?MOVIMPRESE_BA_METRICS.map(id=>observationCard(rows,selectedMetric(rows,id,view.period),view,id,'',id)).join(''):(['applications','hires','separations','establishments'] as const).map(key=>card(rows,key,view)).join('')}</div>${rows.some(o=>o.datasetId==='MOVIMPRESE:QUARTERLY')?movimpreseTrends(rows,view):''}<details class="pulse-coverage"><summary>Applications, births, deaths: what is the difference?</summary>${rows.some(o=>o.datasetId==='MOVIMPRESE:QUARTERLY')?'<p>Movimprese figures are chamber-registry stocks and quarterly flows. <strong>Registrations (iscrizioni)</strong> and <strong>closures (cessazioni non d’ufficio)</strong> are administrative events. They are not ISTAT statistical enterprise births or deaths. Active and registered firm counts are stocks, not openings. <strong>Saldo</strong> is the quarterly net registration flow.</p><p>Geography totals sum published ATECO 2025 division × legal-form leaf rows only. Do not add sector or legal-form slices on top of these totals.</p>':'<p>Applications are requests to start a business. Establishments are existing employer business locations. Business births are confirmed new employer establishments under the provider’s definition. Business deaths are employer establishments that ceased operating under that definition. Hires and separations are job flows, not openings or closures.</p><p>No official county business-birth/death series is published in this catalog. Census <a href="https://www.census.gov/programs-surveys/bds/about.html" target="_blank" rel="noopener noreferrer">Business Dynamics Statistics</a> is the verified annual county source for a separate future integration. Those measures have not been imported. Applications are never used as a substitute.</p>'}</details>${rows.some(o=>o.datasetId==='MOVIMPRESE:QUARTERLY')?'':`<details class="pulse-coverage"><summary>Industry employment by NAICS</summary><p>Latest available numeric periods may differ. Missing and suppressed cells are not zero.</p>${industries(rows,view)}</details>`}</div>
  <div id="county-panel-housing" role="tabpanel" aria-labelledby="county-tab-housing" ${selectedTab('Housing')?'':'hidden'}>${homesCard(rows)}<div class="pulse-county-section-head"><h2>Housing</h2><button type="button" data-county-open="Data Explorer">Inspect source records ↗</button></div><div class="pulse-county-kpis pulse-county-kpis--four">${(['units','buildings','rent','stock'] as const).map(key=>card(rows,key,view)).join('')}</div><p class="pulse-county-footnote">Permits authorize construction; they do not count completed homes. Rent changes describe housing costs, not an improvement score.</p></div>`;
}
export function renderCountyMarket(rows:CatalogObservation[],view:CountyView={}):string {
  return `<p class="pulse-market-caption">Same-county comparisons only</p><table class="pulse-monitor"><thead><tr><th>Indicator / period</th><th>Current / change</th></tr></thead><tbody>${(['gdp','personalIncome','population'] as const).map(key=>{const o=selected(rows,key,view.period);return `<tr${o?'':' data-missing'}><td>${labels[key]}<small>${o?esc(o.date):'Unavailable'}</small></td><td>${o?`<strong>${esc(formatObservation(o))}</strong>${changeMarkup(o,rows)}`:'No stored value for this selection'}</td></tr>`;}).join('')}</tbody></table><details class="pulse-county-explanation"><summary>Sources & raw values</summary>${(['gdp','personalIncome','population'] as const).map(key=>{const o=selected(rows,key,view.period);return o?`<p>${labels[key]}: ${source(o)} · ${esc(o.value)} ${esc(o.unit)} · ${esc(o.date)}.</p>${provenance(o,rows)}`:'';}).join('')}</details><p class="pulse-county-footnote">Movement is not a rating. Comparisons stay within this county.</p>`;
}
