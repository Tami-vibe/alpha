/** Existing versioned snapshots, existing charts, one exact geographic scope per local panel. */
import {withReviewedWater,LEGACY_WATER_CAVEATS} from '../../data/pulse-reviewed-water';
import {comparisonMarkup,comparisonExplanation,metricMeaning,simpleLabel,dualLabel,shownPercent} from './metric-presentation';
import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {GEO_NODES,type GeoNode} from '../../pulse/data-platform/schemas/hierarchy';
import {getCatalogV1} from '../../pulse/data-platform/api/v1/handlers';
import {renderSharedGeographicControls,placeKind} from './geographic-ui';
import {formatObservation,numberLocale,isNumericObservation,observationChange,formatChange,sameSeries,observationOrder} from './financial-model';
import {sectorRows,sectorPolicy,sectorHistory,sectorLabel,sectorScope,latestSectorObservations,ATECO_PLAIN,SECTOR_COUNT_NOTE} from './sector-model';
import {chartHistory} from './chart-history';
import {barChart,lineChart,microBars,magnitude,mountPulseCharts} from './charts';
import {openBusinessList,hydrateOpportunity} from './business-list';
export interface SectorSnapshot {node:GeoNode;catalog:CatalogObservation[];providerCoverage?:{metricId:string;availability:string;latestPublishedPeriod:string;flag:string|number|null}[]}
export const allowsUSBenchmark=(node:GeoNode)=>node.countryCode==='US'&&node.id!=='US';
export function createSectorSnapshotLoader(request:typeof fetch=fetch){
 const cache=new Map<string,Promise<SectorSnapshot>>();
 return (id:string):Promise<SectorSnapshot>=>{
  if(!GEO_NODES.some(n=>n.id===id))return Promise.reject(new Error('Unknown catalog geography'));
  let pending=cache.get(id);if(!pending){pending=(async()=>{
   const response=await request(`/pulse/api/v1/places/${encodeURIComponent(id)}.json`);if(!response.ok)throw new Error('Published snapshot unavailable');
   const data=await response.json() as SectorSnapshot;
   if(data.node?.id!==id||!Array.isArray(data.catalog)||data.catalog.some(o=>o.geographyId!==id))throw new Error('Published geographic scope mismatch');
   return {...data,catalog:withReviewedWater(data.catalog,id)};
  })().catch(error=>{cache.delete(id);throw error;});cache.set(id,pending);}return pending;
 };
}
const loadSnapshot=createSectorSnapshotLoader();
const views=new Map<string,{period:string;benchmark:boolean}>();
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const value=(o:CatalogObservation)=>isNumericObservation(o)?formatObservation(o):o.value;
const source=(o:CatalogObservation)=>`<a href="${esc(o.sourceUrl)}" target="_blank" rel="noopener noreferrer">${esc(o.source)} ↗</a>`;
function details(o:CatalogObservation,rows:CatalogObservation[]):string {
 const c=observationChange(o,rows);
 return `<details class="pulse-county-explanation"><summary>Numbers & source</summary><p>${esc(o.label)}. ${esc(o.note)}</p>${o.metricId.includes(':EarnS:')?'<p>Average monthly earnings for stable jobs, including wages and salaries. This is not a salary rate or household income.</p>':''}<p>Raw value: ${esc(o.value)} · Original unit: ${esc(o.originalUnit??o.unit)} · Method: ${esc(o.methodology??'unknown')}</p><p>Published: ${esc(o.publicationDate??'unknown')} · Retrieved: ${esc(o.retrievedAt??'unknown')} · ${esc(o.status)}${o.partial?' · partial':''}</p><p>${o.industry?`${esc(o.industry.classification)} ${esc(o.industry.code)} · vintage ${esc(o.industry.vintage??'unknown')} · `:''}Quality flag: ${esc(String(o.qualityFlag??'unknown'))} · Release: ${esc(o.releaseId??'unknown')}</p><p>${esc(c.reason)}</p><code>${esc(o.id)}</code></details>`;
}
function movement(o:CatalogObservation,rows:CatalogObservation[]):string {
 return comparisonMarkup(o,rows);
}
export function renderAvailableMeasures(latest:CatalogObservation[],all:CatalogObservation[]):string {
 const ordered=latest.slice().sort((a,b)=>(observationOrder(b)||0)-(observationOrder(a)||0)||a.label.localeCompare(b.label));
 const newestYear=Math.floor((observationOrder(ordered[0])||0)/100);
 const current=ordered.filter(o=>Math.floor((observationOrder(o)||0)/100)===newestYear),historical=ordered.filter(o=>!current.includes(o));
 const list=(rows:CatalogObservation[])=>`<ul class="pulse-measure-list">${rows.map(o=>`<li><div><span>${esc(sectorLabel(o))}</span><small>${esc(o.date)} · ${esc(o.status)}</small></div><div><strong>${esc(value(o))}</strong>${movement(o,all)}</div></li>`).join('')}</ul>`;
 return `<aside class="pulse-primary-trend" aria-label="Sector available measures"><h2>Available measures</h2><p class="pulse-county-footnote">Latest-year indicators · ${newestYear}. Dates follow each source. Green means higher, not necessarily better.</p>${list(current)}${historical.length?`<details class="pulse-county-explanation"><summary>Historical-only indicators · earlier stored years (${historical.length})</summary>${list(historical)}</details>`:''}</aside>`;
}
export function renderSectorShell(section:string,id:string):string {
 const p=sectorPolicy(section)!,node=GEO_NODES.find(n=>n.id===id)!;
 return `<header class="pulse-ops pulse-sector-ops pulse-sx-head"><div class="pulse-sx-head__row"><div><h1 class="pulse-ops__title" tabindex="-1">${esc(p.title)}</h1><p class="pulse-ops__meta">${esc(node.name)}<span data-tech> · ${esc(placeKind(node))} · ${esc(node.geoid??node.id)}</span></p></div>${renderSharedGeographicControls(id)}</div></header><section data-sector-content aria-label="${esc(p.title)} intelligence" aria-live="polite"><p>Loading published records for ${esc(node.name)}…</p></section>`;
}
/** Simple mode keeps one plain source line per section (provider + link + period); details mode has per-figure lines. */
function sourceLine(rows:CatalogObservation[]):string {
 const seen=new Map<string,CatalogObservation>();for(const o of rows)if(!seen.has(o.source))seen.set(o.source,o);
 if(!seen.size)return '';
 const dates=[...new Set(rows.map(o=>o.date))];
 return `<p class="pulse-sx__source" data-simple>Source: ${[...seen.values()].map(source).join(' · ')}${dates.length===1?` · ${esc(dayDate(dates[0]))}`:''}</p>`;
}
/* Banking-style view: one hero figure, compact tiles, and every caveat in one "About this data" drawer. */
const info=(o:CatalogObservation)=>`<a data-tech class="pulse-sx__info" href="#sx-about-${esc(o.id)}" data-sx-info aria-label="About ${esc(sectorLabel(o))}">i</a>`;
const chip=(o:CatalogObservation,all:CatalogObservation[])=>observationChange(o,all).delta!==null?comparisonMarkup(o,all):'';
/** Details mode: "How we know" for one figure. Only fields the record holds; nothing is filled in. */
export const meta=(o:CatalogObservation)=>{
 const x=o as CatalogObservation&{marginOfError?:number|null;coefficientOfVariation?:number};
 const rows:[string,string][]=[['Source',source(o)],['Period',`${esc(dayDate(o.date))} · ${esc(o.status==='forecast'?'outlook':o.status)}${o.partial?' · partial':''}`],
  ...(o.methodology?[['Method',esc(o.methodology)] as [string,string]]:[]),
  ...(x.marginOfError!=null?[['Margin of error',`±${count(x.marginOfError)} (90% confidence)`] as [string,string]]:[]),
  ...(x.coefficientOfVariation!=null?[['Precision',`coefficient of variation ${x.coefficientOfVariation}% (lower is more reliable)`] as [string,string]]:[]),
  ...(o.statusBasis?[['Basis',esc(o.statusBasis)] as [string,string]]:[]),
  ['Dates',`published ${esc(o.publicationDate??'date not stated')} · downloaded ${esc((o.retrievedAt??'').slice(0,10)||'repository snapshot')}`]];
 return `<dl class="pulse-sx__how" data-tech><dt class="pulse-sx__how-title">How we know</dt>${rows.map(([k,v])=>`<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`;
};
function coverageNote(o:CatalogObservation,selectedPeriod:string,coverage:SectorSnapshot['providerCoverage']):string {
 const cell=coverage?.find(c=>c.metricId===o.metricId);
 return cell&&cell.availability!=='available'&&(!selectedPeriod||selectedPeriod===cell.latestPublishedPeriod)?`<p class="pulse-sx__note" data-tech>${esc(`${cell.latestPublishedPeriod}: ${cell.availability}. Latest stored numeric period is shown.`)}</p>`:'';
}
function tile(o:CatalogObservation,all:CatalogObservation[],selectedPeriod:string,coverage:SectorSnapshot['providerCoverage']):string {
 const h=sectorHistory(all,o).filter(isNumericObservation);
 const micro=h.length>1&&h.some(r=>r.valueNumeric!==0)?microBars({data:h.map(r=>({x:r.date,y:r.valueNumeric!})),format:n=>value({...o,valueNumeric:n}),ariaLabel:`${sectorLabel(o)} by period`}):'';
 return `<article class="pulse-sx__tile" data-geography="${esc(o.geographyId)}" data-observation-id="${esc(o.id)}"><div class="pulse-sx__tile-head"><h3>${dualLabel(simpleLabel(o),sectorLabel(o))}</h3>${info(o)}</div><strong class="pulse-sx__value">${magnitude(value(o))}</strong>${chip(o,all)}${micro}${coverageNote(o,selectedPeriod,coverage)}${meta(o)}</article>`;
}
/* Lucide (ISC) plus, arrow-left-right and minus, inlined: icons.ts uses Vite-only ?raw imports. */
export const svg=(d:string)=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const FLOW=[['ACI:PRA:FIRST_REG','New cars',svg('<path d="M5 12h14"/><path d="M12 5v14"/>'),'New cars'],['ACI:PRA:OWNERSHIP_TRANSFER','Used · ownership transfers',svg('<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>'),'Used cars changing hands'],['ACI:PRA:DEREGISTRATION','Deregistered',svg('<path d="M5 12h14"/>'),'Cars deregistered']] as const;
const count=(n:number)=>Math.round(n).toLocaleString(numberLocale());
/** Car market as money in / money out plus category rows; only when all three share period and unit. */
/** Year-on-year only: 'YYYY-MM' (ACI, seasonal) is compared with the same month a year earlier, 'YYYY' (ISTAT) with the year
 * before; same source, measure and place. A missing period means no comparison is shown. */
/** '2026-11-22' -> 'Nov 22, 2026' (register snapshots); any other period string is returned as published. */
const dayDate=(d:string)=>/^\d{4}-\d{2}-\d{2}$/.test(d)?new Date(Number(d.slice(0,4)),Number(d.slice(5,7))-1,Number(d.slice(8))).toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'}):d;
const monthName=(d:string)=>d.length===4?d:new Date(Number(d.slice(0,4)),Number(d.slice(5,7))-1,1).toLocaleString('en-US',{month:'short',year:'numeric'});
/** Is a rise good or bad news for people? Only where it is unambiguous; everything else stays neutral grey.
 * Road harm rising is bad; more businesses or more licensed places is good. */
const tone=(o:CatalogObservation,dir:'up'|'down'|'flat'):'good'|'bad'|'neutral'=>{
 if(dir==='flat')return 'neutral';
 const pol=/^(NHTSA:FARS|ISTAT:ROAD):/.test(o.metricId)?-1:/^(CBP:|CCIAA:)/.test(o.metricId)?1:0;
 return pol===0?'neutral':(dir==='up')===(pol>0)?'good':'bad';
};
function sameMonthLastYear(o:CatalogObservation,all:CatalogObservation[]):string {
 if(!/^\d{4}(-\d{2})?$/.test(o.date))return '';
 const prev=all.find(p=>p.datasetId===o.datasetId&&p.metricId===o.metricId&&p.geographyId===o.geographyId&&p.date===`${Number(o.date.slice(0,4))-1}${o.date.slice(4)}`&&isNumericObservation(p));
 if(!prev||!prev.valueNumeric)return '';
 if(o.qualityFlag==='preliminary'||prev.qualityFlag==='preliminary')return ''; // early figures get revised: no "better"/"worse" until final
 const pct=(o.valueNumeric!-prev.valueNumeric)/prev.valueNumeric*100,dir=pct>0.05?'up':pct<-0.05?'down':'flat';
 // Small counts (under 50, e.g. road deaths in one city): a percentage exaggerates, so show the plain difference.
 const diff=o.valueNumeric!-prev.valueNumeric,size=prev.valueNumeric<50?`${count(Math.abs(diff))} (${count(prev.valueNumeric)} in ${esc(monthName(prev.date))})`:`${Math.abs(pct).toFixed(1)}% vs ${esc(monthName(prev.date))}`;
 const t=tone(o,dir),word=t==='good'?' · better':t==='bad'?' · worse':'';
 return `<small class="pulse-sx__yoy" data-movement="${dir}" data-tone="${t}">${dir==='up'?'↑':dir==='down'?'↓':'→'} ${size}${word}</small>`;
}
function marketFlow(latest:CatalogObservation[],all:CatalogObservation[]=latest):{main:string;side:string;ids:string[];trend:string} {
 const rows=FLOW.map(([id])=>latest.find(o=>o.metricId===id&&isNumericObservation(o)));
 if(rows.some(r=>!r)||new Set(rows.map(r=>`${r!.date}|${r!.unit}`)).size>1)return {main:'',side:'',ids:[],trend:''};
 const r=rows as CatalogObservation[],total=r.reduce((s,o)=>s+o.valueNumeric!,0),max=Math.max(...r.map(o=>o.valueNumeric!)),net=r[0].valueNumeric!-r[2].valueNumeric!;
 const io=(o:CatalogObservation,title:string,sub:string)=>`<div class="pulse-sx__io-card"><span>${title}</span><strong>${count(o.valueNumeric!)}</strong><small>${sub} · ${esc(o.unit)} ${info(o)}</small>${sameMonthLastYear(o,all)}</div>`;
 const used=all.filter(o=>o.metricId===r[1].metricId&&o.geographyId===r[1].geographyId&&o.datasetId===r[1].datasetId&&isNumericObservation(o)&&/^\d{4}-\d{2}$/.test(o.date)).sort((a,b)=>a.date.localeCompare(b.date));
 const trend=used.length>1?`<section class="pulse-sx__card" aria-label="Used cars changing hands, month by month"><div class="pulse-sx__card-head"><h2>Used cars changing hands, month by month</h2><p>Car ownership transfers, ${esc(monthName(used[0].date))} to ${esc(monthName(used.at(-1)!.date))}. Compare a month with the same month a year earlier: car sales are seasonal, and August is always low.</p></div>${lineChart({data:used.map(o=>({x:o.date,y:o.valueNumeric!})),height:220,historical:true,connect:true,periodLabel:d=>monthName(d).replace(' 20',' ’'),format:n=>count(n),ariaLabel:`Used cars changing hands per month, ${monthName(used[0].date)} to ${monthName(used.at(-1)!.date)}`})}<p class="pulse-sx__source">Source: ACI Auto-Trend / PRA, ownership transfers net of minivolture. Each month as first published; ACI may revise later.</p></section>`:'';
 return {ids:r.map(o=>o.id),trend,
  main:`<div class="pulse-sx__hero-main"><p class="pulse-sx__eyebrow">Car market · ${esc(monthName(r[0].date))}</p><div class="pulse-sx__io">${io(r[0],'Cars in','New registrations')}${io(r[2],'Cars out','Deregistered')}</div><p class="pulse-sx__net"><span>Net change</span><strong data-movement="${net>0?'up':net<0?'down':'flat'}">${net>0?'+':net<0?'−':''}${count(Math.abs(net))} ${esc(r[0].unit)}</strong><small data-tech>Cars in minus cars out, calculated from the published counts.</small></p>${meta(r[0])}${sourceLine([r[0]])}</div>`,
  side:`<div class="pulse-sx__cats"><p class="pulse-sx__eyebrow">Share of the three PRA formalities</p><ul>${r.map((o,i)=>`<li><span class="pulse-sx__ico" data-flow-ico="${i}" aria-hidden="true">${FLOW[i][2]}</span><div class="pulse-sx__cat"><span>${dualLabel(FLOW[i][3],FLOW[i][1])}</span><span class="pulse-sx__meter"><i data-flow="${i}" style="width:${(o.valueNumeric!/max*100).toFixed(1)}%"></i></span></div><div class="pulse-sx__cat-num"><strong>${count(o.valueNumeric!)}</strong><small>${(o.valueNumeric!/total*100).toFixed(0)}%</small>${sameMonthLastYear(o,all)}</div>${info(o)}</li>`).join('')}</ul></div>`};
}
/** Rocket Money–style table for a group of related measures: one row each, change only when verified. */
function measureTable(heading:string,rows:CatalogObservation[],all:CatalogObservation[],suffix:string,period:string,coverage:SectorSnapshot['providerCoverage']):string {
 const changeCell=(o:CatalogObservation)=>{const c=observationChange(o,all);if(c.delta===null)return `<span class="pulse-sx__muted" title="${esc(c.reason)}">—</span>`;
  const arrow=c.direction==='up'?'↑':c.direction==='down'?'↓':'→',txt=shownPercent(c)!==null?formatChange(c.percent!):`${c.delta>0?'+':''}${formatObservation({...o,valueNumeric:c.delta})}`;
  return `<span data-movement="${c.direction}">${arrow} ${esc(txt)}</span><small data-tech>vs ${esc(c.previous!.date)} · ${esc(formatObservation(c.previous!))}</small>`;};
 return `<section class="pulse-sx__card" aria-label="${esc(heading)}"><div class="pulse-sx__card-head"><h2>${esc(heading)}</h2></div><div class="pulse-sx__table-wrap"><table class="pulse-sx__table"><thead><tr><th>Measure</th><th>Value</th><th>Change</th><th data-tech>Period · source</th></tr></thead><tbody>${rows.map(o=>`<tr data-geography="${esc(o.geographyId)}" data-observation-id="${esc(o.id)}"><td><div class="pulse-sx__tile-head"><span>${dualLabel(simpleLabel(o),suffix?sectorLabel(o).slice(0,-suffix.length):sectorLabel(o))}</span>${info(o)}</div></td><td><strong>${magnitude(value(o))}</strong>${coverageNote(o,period,coverage)}</td><td>${changeCell(o)}</td><td data-tech>${esc(o.date)} · ${esc(o.status==='forecast'?'outlook':o.status)}<small>${source(o)}</small></td></tr>`).join('')}</tbody></table></div>${sourceLine(rows)}</section>`;
}
/** One comparison row per measure: the local value as a share of each wider area that publishes the same measure. */
interface ShareGroup{label:string;value:number;peer:(s:SectorSnapshot)=>number|undefined;src:CatalogObservation}
function renderShareCompare(local:SectorSnapshot,peers:SectorSnapshot[],groups:ShareGroup[]):string {
 // Ranked table (Mobbin: Searchable "Region | Value | Change", Chatbase country list): one row per measure, one share column per wider area.
 const others=peers.filter(s=>s.node.id!==local.node.id);
 const rows=groups.map(g=>({g,cells:others.map(s=>{const t=g.peer(s);return t&&t>0?g.value/t*100:null;})})).filter(r=>r.cells.some(c=>c!==null));
 if(!rows.length)return '';
 const cols=others.filter((_,i)=>rows.some(r=>r.cells[i]!==null)),idx=cols.map(c=>others.indexOf(c));
 const cell=(p:number|null,area:string)=>p===null?`<td class="pulse-sx__muted" data-label="Share of ${esc(area)}">—</td>`:`<td data-label="Share of ${esc(area)}"><div class="pulse-sx__share-cell"><span class="pulse-sx__meter"><i style="width:${Math.max(1,Math.min(100,p)).toFixed(1)}%"></i></span><b>${p.toFixed(1)}%</b></div></td>`;
 return `<section class="pulse-sx__card pulse-sx__compare" aria-label="Geographic comparison"><div class="pulse-sx__card-head"><h2>Where ${esc(local.node.name)} stands</h2><p data-simple>${esc(local.node.name)}'s share of each wider area.</p><p data-tech>Share of each wider area, calculated from counts published for each geography in the same period. Province figures are never allocated from regional totals.</p></div><div class="pulse-sx__table-wrap"><table class="pulse-sx__rank"><thead><tr><th>Measure</th><th>${esc(local.node.name)}</th>${cols.map(c=>`<th>Share of ${esc(c.node.name)}</th>`).join('')}</tr></thead><tbody>${rows.map(({g,cells})=>`<tr><th scope="row">${g.label}</th><td class="pulse-sx__rank-value">${count(g.value)}</td>${idx.map(i=>cell(cells[i],others[i].node.name)).join('')}</tr>`).join('')}</tbody></table></div>${sourceLine(groups.map(g=>g.src))}</section>`;
}
function aciShareGroups(local:SectorSnapshot):ShareGroup[] {
 const find=(s:SectorSnapshot,m:string,date?:string)=>s.catalog.find(o=>o.metricId===m&&o.geographyId===s.node.id&&isNumericObservation(o)&&(!date||o.date===date));
 return FLOW.flatMap(([m,tech,,simple])=>{const o=find(local,m);return o?[{label:dualLabel(simple,tech),value:o.valueNumeric!,peer:(s:SectorSnapshot)=>find(s,m,o.date)?.valueNumeric,src:o}]:[];});
}
/* Lucide (ISC) industry icons, inlined for the same reason as above. */
const INDUSTRY_ICON:Record<string,string>={
 factory:'<path d="M2 20a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V8l-7 5V8l-7 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/>',
 wine:'<path d="M8 22h8"/><path d="M7 10h10"/><path d="M12 15v7"/><path d="M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z"/>',
 utensils:'<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
 bed:'<path d="M2 4v16"/><path d="M2 8h18a2 2 0 0 1 2 2v10"/><path d="M2 17h20"/><path d="M6 8v9"/>',
 plane:'<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
 map:'<path d="M14.106 5.553a2 2 0 0 0 1.788 0l3.659-1.83A1 1 0 0 1 21 4.619v12.764a1 1 0 0 1-.553.894l-4.553 2.277a2 2 0 0 1-1.788 0l-4.212-2.106a2 2 0 0 0-1.788 0l-3.659 1.83A1 1 0 0 1 3 19.381V6.618a1 1 0 0 1 .553-.894l4.553-2.277a2 2 0 0 1 1.788 0z"/><path d="M15 5.764v15"/><path d="M9 3.236v15"/>',
 shirt:'<path d="M20.38 3.46 16 2a4 4 0 0 1-8 0L3.62 3.46a2 2 0 0 0-1.34 2.23l.58 3.47a1 1 0 0 0 .99.84H6v10c0 1.1.9 2 2 2h8a2 2 0 0 0 2-2V10h2.15a1 1 0 0 0 .99-.84l.58-3.47a2 2 0 0 0-1.34-2.23z"/>',
 fuel:'<path d="M3 22h12"/><path d="M4 9h10"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 4 0V9.83a2 2 0 0 0-.59-1.42L18 5"/>',
 zap:'<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
 droplet:'<path d="M12 22a7 7 0 0 0 7-7c0-2-1-3.9-3-5.5s-3.5-4-4-6.5c-.5 2.5-2 4.9-4 6.5C6 11.1 5 13 5 15a7 7 0 0 0 7 7z"/>',
 car:'<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/>'};
const CODE_ICON:Record<string,string>={C10:'factory',C11:'wine',I56:'utensils',I55:'bed',H51:'plane',O79:'map',C13:'shirt',C14:'shirt',C15:'shirt',B06:'fuel',C19:'fuel',D35:'zap',D:'zap',E36:'droplet',C29:'car'};
const industryIcon=(code:string)=>svg(INDUSTRY_ICON[CODE_ICON[code]??'factory']);
const signed=(n:number)=>`${n>0?'+':n<0?'−':''}${count(Math.abs(n))}`;
interface BizItem{code:string;name:string;active:CatalogObservation;opened?:CatalogObservation;closed?:CatalogObservation}
export interface BusinessSummary{date:string;items:BizItem[];total:number;delta:number|null;prevDate?:string;opened:number|null;closed:number|null}
/** The sector's own ATECO divisions for one quarter. A parent code (D) is dropped when its child (D35) is present,
 * so nothing is counted twice; a total or change is only summed when every division has that value. */
export function businessSummary(rows:CatalogObservation[],section:string,period=''):BusinessSummary|null {
 const codes=(sectorPolicy(section)?.atecoSpecific??[]).filter((c,_,list)=>!list.some(o=>o!==c&&o.startsWith(c)));
 const movi=rows.filter(o=>o.datasetId==='MOVIMPRESE:QUARTERLY'&&o.industry?.classification==='ATECO'&&codes.includes(o.industry.code)&&isNumericObservation(o));
 const dates=[...new Set(movi.filter(o=>o.metricId==='MOVIMPRESE:ATTIVE').map(o=>o.date))].sort();
 const date=period?(dates.includes(period)?period:''):dates.at(-1);
 if(!date)return null;
 const pick=(code:string,m:string)=>movi.find(o=>o.industry!.code===code&&o.metricId===`MOVIMPRESE:${m}`&&o.date===date);
 const items=codes.flatMap(code=>{const active=pick(code,'ATTIVE');return active?[{code,name:ATECO_PLAIN[code]??active.industry!.sector,active,opened:pick(code,'ISCRIZIONI'),closed:pick(code,'CESSAZIONI')}]:[];}).sort((a,b)=>b.active.valueNumeric!-a.active.valueNumeric!);
 if(!items.length)return null;
 const sum=(vals:(number|null|undefined)[])=>vals.every(v=>typeof v==='number')?(vals as number[]).reduce((a,b)=>a+b,0):null;
 const changes=items.map(i=>observationChange(i.active,rows)),prevDates=new Set(changes.map(c=>c.previous?.date));
 return {date,items,total:sum(items.map(i=>i.active.valueNumeric))!,delta:prevDates.size===1?sum(changes.map(c=>c.delta)):null,prevDate:changes[0].previous?.date,opened:sum(items.map(i=>i.opened?.valueNumeric)),closed:sum(items.map(i=>i.closed?.valueNumeric))};
}
function renderQuarterFlow(b:BusinessSummary):string {
 if(b.opened===null||b.closed===null)return '';
 const net=b.opened-b.closed;
 return `<div class="pulse-sx__flowq"><p class="pulse-sx__eyebrow">Openings and closures · ${esc(b.date)}</p><div class="pulse-sx__io pulse-sx__io--3"><div class="pulse-sx__io-card"><span>Opened</span><strong>${count(b.opened)}</strong></div><div class="pulse-sx__io-card"><span>Closed</span><strong>${count(b.closed)}</strong></div><div class="pulse-sx__io-card"><span>Net</span><strong data-movement="${net>0?'up':net<0?'down':'flat'}">${signed(net)}</strong></div></div><p class="pulse-sx__count-note">Businesses can also pause or restart without opening or closing, so this can differ from the change in active businesses.</p><p class="pulse-sx__meta" data-tech>Chamber registrations (iscrizioni) and closures excluding ex-officio removals (cessazioni non d'ufficio), summed over the divisions above. Net is calculated.</p></div>`;
}
/** Wise-style "spending by category" for businesses: total, plain-name breakdown, and the quarter's openings and closures. */
function renderBusinessBlock(b:BusinessSummary,section:string,place:string,asHero:boolean):string {
 const multi=b.items.length>1,max=b.items[0].active.valueNumeric||1,first=b.items[0].active;
 const change=b.delta!==null&&b.prevDate?`<p class="pulse-sx__delta"><strong data-movement="${b.delta>0?'up':b.delta<0?'down':'flat'}">${signed(b.delta)}</strong> active businesses since ${esc(b.prevDate)}</p>`:'';
 const cats=`<div class="pulse-sx__cats"><p class="pulse-sx__eyebrow">By type of business</p><ul>${b.items.map((it,i)=>`<li><span class="pulse-sx__ico" data-flow-ico="${i%3}" aria-hidden="true">${industryIcon(it.code)}</span><div class="pulse-sx__cat"><span>${esc(it.name)}</span><span class="pulse-sx__meter"><i data-flow="${i%3}" style="width:${(it.active.valueNumeric!/max*100).toFixed(1)}%"></i></span></div><div class="pulse-sx__cat-num"><strong>${count(it.active.valueNumeric!)}</strong><small>${b.total?(it.active.valueNumeric!/b.total*100).toFixed(0):'0'}%</small></div>${info(it.active)}</li>`).join('')}</ul></div>`;
 const flow=renderQuarterFlow(b);
 const main=`<div class="pulse-sx__hero-main"><p class="pulse-sx__eyebrow"><span class="pulse-sx__ico pulse-sx__ico--sm" data-flow-ico="0" aria-hidden="true">${industryIcon(first.industry!.code)}</span>${esc(multi?`${sectorPolicy(section)!.title} businesses`:b.items[0].name)} in ${esc(place)}</p><strong class="pulse-sx__hero-value">${count(b.total)}</strong><p class="pulse-sx__unit">businesses · ${esc(b.date)}${multi?' · <span>total of the types listed</span>':''}</p>${change}<p class="pulse-sx__count-note">${esc(SECTOR_COUNT_NOTE[section]??'')}</p>${sourceLine([first])}${meta(first)}</div>`;
 const tag=`${asHero?'pulse-sx__hero':'pulse-sx__card pulse-sx__biz'}${!multi&&!flow?' pulse-sx__hero--solo':''}`;
 return `<section class="${tag}" data-geography="${esc(first.geographyId)}" data-observation-id="${esc(first.id)}" aria-label="Businesses">${main}${multi?cats:flow||''}</section>${multi&&flow?`<section class="pulse-sx__card" aria-label="Businesses opened and closed">${flow}</section>`:''}`;
}
/* Registered vehicle fleet (ACI Autoritratto, stock at 31 Dec 2025). */
const FLEET_ICON={
 bike:'<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>',
 truck:'<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>'};
/** Vehicle icons: IconOven (https://iconoven.com/icons), Copyright (c) Appic Marketing, MIT License. Drawn at their native 1.5 line. */
const VEHICLE_ICON={
 car:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><path stroke-width='1.5' d='M2.75 15.75V13.5a1.5 1.5 0 0 1 1.15-1.46l2.6-.64L9 8.2a2 2 0 0 1 1.6-.75h4.15a2 2 0 0 1 1.5.68L19 11.4l1.1.25a1.5 1.5 0 0 1 1.15 1.46v2.64a1 1 0 0 1-1 1H3.75a1 1 0 0 1-1-1m4-4.25h12M12.5 7.75v3.75'/><circle cx='7' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M7 19h.01'/><circle cx='17' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M17 19h.01'/></g>",
 suv:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5'><path d='M2.75 15v-3.25a1.5 1.5 0 0 1 1.2-1.47l1.8-.36l1.8-3.06a2 2 0 0 1 1.72-1.11h9.03a2 2 0 0 1 1.92 1.44l.95 3.26a2 2 0 0 1 .08.56V15a1 1 0 0 1-1 1H3.75a1 1 0 0 1-1-1m3-4.75h15.5m-8-4.5v4.5'/><circle cx='7' cy='16' r='2.5'/><circle cx='17' cy='16' r='2.5'/></g>",
 pickup:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><path stroke-width='1.5' d='M2.75 11.25a1 1 0 0 1 1-1h7.5v-3.5a1 1 0 0 1 1-1h3.4a1.5 1.5 0 0 1 1.3.75L19 10.25h1.25a1 1 0 0 1 1 1v4.5a1 1 0 0 1-1 1H3.75a1 1 0 0 1-1-1Z'/><path stroke-width='1.5' d='M14 5.75v4.5h4'/><circle cx='7' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M7 19h.01'/><circle cx='17' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M17 19h.01'/></g>",
 van:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><path stroke-width='1.5' d='M2.75 15.5v-1.75q0-1.25.78-2.23l3.44-4.29q.78-.98 2.03-.98h11q1.25 0 1.25 1.25v8q0 1.25-1.25 1.25H4q-1.25 0-1.25-1.25m4-4.5h14.5M13.5 6.25v10.5'/><circle cx='7' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M7 19h.01'/><circle cx='17' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M17 19h.01'/></g>",
 box:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><rect width='11.75' height='12' x='2.75' y='4.75' stroke-width='1.5' rx='1.25'/><path stroke-width='1.5' d='M5.75 8.5h5.75m-5.75 3h5.75m5.25 5.25V10.5a1 1 0 0 1 1-1h.85a1.5 1.5 0 0 1 1.25.67L21 11.9a1.5 1.5 0 0 1 .25.83v4.02Zm0-4.25h4.5'/><circle cx='7' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M7 19h.01'/><circle cx='17' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M17 19h.01'/></g>",
 dump:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><path stroke-width='1.5' d='M2.75 15.5v-.25Q2.75 14 4 14h9.25q1.25 0 1.25-1.25V11q0-1.25 1.25-1.25h1.5q1.25 0 2.09.92l1.07 1.16q.84.92.84 2.17v1.5q0 1.25-1.25 1.25H4q-1.25 0-1.25-1.25'/><path stroke-width='1.5' d='m10.55 10.73l-7.1-2.71q-.7-.27-.43-.97l.81-2.1q.27-.7.97-.43l7.1 2.71q.7.27.43.97l-.81 2.1q-.27.7-.97.43'/><circle cx='7' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M7 19h.01'/><circle cx='17' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M17 19h.01'/></g>",
 semi:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><rect width='10.5' height='11' x='2.75' y='5.75' stroke-width='1.5' rx='1'/><path stroke-width='1.5' d='M15.5 16.75v-7a1 1 0 0 1 1-1h1.85a1 1 0 0 1 .97.76l.5 2.1c.85.3 1.43 1.1 1.43 2v3.14Zm0-4.5h5.75'/><circle cx='5' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M5 19h.01'/><circle cx='11.75' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M11.75 19h.01'/><circle cx='18.5' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M18.5 19h.01'/></g>",
 bus:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><rect width='14.5' height='15.5' x='4.75' y='2.75' stroke-width='1.5' rx='2.5'/><rect width='9.5' height='5' x='7.25' y='5.5' stroke-width='1.5' rx='1'/><path stroke-width='2' d='M8 14.75h.01m7.99 0h.01'/><path stroke-width='1.5' d='M7.75 18.25V21m8.5-2.75V21'/></g>",
 moto:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round' stroke-width='1.5'><circle cx='5.75' cy='18' r='3'/><circle cx='18.25' cy='18' r='3'/><path d='M4 10h3.75q1 0 1.5-.87v-.01q.5-.87 1.5-.87H12q1 0 1.38.92l.99 2.41q.38.92-.62.92H4q-1 0-1-1V11q0-1 1-1m10.25-4H16l1.7 9.05'/></g>",
 camper:"<g fill='none' stroke='currentColor' stroke-linecap='round' stroke-linejoin='round'><path stroke-width='1.5' d='m5.03 6.3l.94-2.35q.28-.7 1.03-.7h6q.75 0 1.03.7l.94 2.35q.28.7-.47.7h-9q-.75 0-.47-.7'/><path stroke-width='1.5' d='M4.75 7h9.75q2 0 3.41 1.41l1.93 1.93q1.41 1.41 1.41 3.41v1q0 2-2 2H4.75q-2 0-2-2V9q0-2 2-2'/><path stroke-width='1.5' d='M5.75 10h5v2.5h-5Zm8.25.5h2l1.5 1.75'/><circle cx='7.25' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M7.25 19h.01'/><circle cx='16.75' cy='19' r='2.25' stroke-width='1.5'/><path stroke-width='2' d='M16.75 19h.01'/></g>"};
const fleetRow=(rows:CatalogObservation[],m:string)=>rows.find(o=>o.metricId===`ACI:PARCO:${m}`&&isNumericObservation(o));
type FleetPart={name:string;n:number;ico:string;o?:CatalogObservation};
type AllocPart=FleetPart&{btn?:{code:string;label:string}};
/** Allocation (fintech "portfolio split"): one split bar + rows, largest first. Colour follows the entity: slot = position in the
 * caller's fixed list, never the rank, so a type keeps its colour everywhere. Five validated categorical slots, then a neutral;
 * `ramp` = one hue in ordered steps for ordered sizes. Rows carry name and number, so colour is never the only label. */
export function allocation(heading:string,total:number,parts:AllocPart[],ramp=false):string {
 const colour=(i:number)=>ramp?`var(--sx-r${Math.min(i,3)})`:i<5?`var(--sx-c${i})`:'var(--sx-cn)';
 const share=(n:number)=>{const p=n/total*100;return p>0&&p<1?'<1%':`${Math.round(p)}%`;};
 const rows=parts.map((p,i)=>({...p,c:colour(i)}));
 if(!ramp)rows.sort((a,b)=>b.n-a.n); // ordered sizes keep their order
 const bar=`<div class="pulse-sx__split" role="img" aria-label="${esc(heading)}: ${esc(rows.map(r=>`${r.name.replace(/&amp;/g,'&')} ${share(r.n)}`).join(', '))}">${rows.filter(r=>r.n>0).map(r=>`<i style="flex-grow:${r.n};background:${r.c}"></i>`).join('')}</div>`;
 const row=(r:typeof rows[number])=>{const inner=`<span class="pulse-sx__ico" style="--tint:${r.c}" aria-hidden="true">${svg(r.ico)}</span><span class="pulse-sx__alloc-name">${r.name}${r.btn?'<small class="pulse-sx__list-hint">See businesses ›</small>':''}</span><span class="pulse-sx__alloc-share">${share(r.n)}</span><strong class="pulse-sx__alloc-value">${count(r.n)}</strong>`;
  return `<li>${r.btn?`<button type="button" class="pulse-sx__row-btn" data-service-list="${esc(r.btn.code)}" data-service-label="${esc(r.btn.label)}">${inner}</button>`:inner}${r.o?info(r.o):'<span></span>'}</li>`;};
 return `<div class="pulse-sx__alloc"><p class="pulse-sx__eyebrow">${esc(heading)}</p>${bar}<ul>${rows.map(row).join('')}</ul></div>`;
}
/** Vehicle hero (shared by Italy and the USA): one total, optional breakdown by type. */
function fleetHero(total:CatalogObservation,eyebrow:string,unit:string,note:string,parts:FleetPart[],techNote='',heading='By type of vehicle',ramp=false,ico?:string):string {
 return `<section class="pulse-sx__hero${parts.length?'':' pulse-sx__hero--solo'}" data-geography="${esc(total.geographyId)}" data-observation-id="${esc(total.id)}" aria-label="${esc(eyebrow)}"><div class="pulse-sx__hero-main"><p class="pulse-sx__eyebrow"><span class="pulse-sx__ico pulse-sx__ico--sm" data-flow-ico="0" aria-hidden="true">${ico?svg(ico):ramp?svg(FLEET_ICON.truck):industryIcon('C29')}</span>${esc(eyebrow)}</p><strong class="pulse-sx__hero-value">${count(total.valueNumeric!)}</strong><p class="pulse-sx__unit">${esc(unit)}</p><p class="pulse-sx__count-note">${esc(note)}</p>${sourceLine([total])}${meta(total)}</div>${parts.length?`<div>${allocation(heading,total.valueNumeric!,parts,ramp)}${techNote?`<p class="pulse-sx__meta" data-tech>${esc(techNote)}</p>`:''}</div>`:''}</section>`;
}
function renderFleetBlock(rows:CatalogObservation[],place:string):string {
 const cars=fleetRow(rows,'AUTOVETTURE'),moto=fleetRow(rows,'MOTOCICLI'),total=fleetRow(rows,'TOTALE');
 if(!cars||!moto||!total)return '';
 return fleetHero(total,`Vehicles registered in ${place}`,`vehicles of every kind · 31 Dec ${total.date}`,'Vehicles on the PRA public register, counted where the owner lives. This counts vehicles, not owners. Mopeds (ciclomotori) are not on the PRA, so they are not included.',
  [{name:'Cars',n:cars.valueNumeric!,ico:VEHICLE_ICON.car,o:cars},{name:'Motorcycles',n:moto.valueNumeric!,ico:VEHICLE_ICON.moto,o:moto},{name:'Trucks, buses, trailers &amp; other',n:total.valueNumeric!-cars.valueNumeric!-moto.valueNumeric!,ico:VEHICLE_ICON.box}],
  '"Other" is calculated: all vehicles minus cars minus motorcycles, from the same ACI table.');
}
/** Road safety (ISTAT–ACI): police-recorded accidents with injuries, deaths within 30 days, people injured. */
const ROAD=[['ACCIDENTS','Accidents','accidents with injuries'],['DEATHS','Deaths','people killed'],['INJURED','Injured','people hurt']] as const;
function renderRoadSafety(rows:CatalogObservation[],all:CatalogObservation[],place:string):string {
 const pick=(m:string)=>rows.filter(o=>o.datasetId==='ISTAT:INCIDENTI'&&o.metricId===`ISTAT:ROAD:${m}`&&isNumericObservation(o)).sort((a,b)=>b.date.localeCompare(a.date))[0];
 const r=ROAD.map(([m])=>pick(m));
 if(r.some(o=>!o)||new Set(r.map(o=>o!.date)).size>1)return '';
 const card=(o:CatalogObservation,title:string,sub:string)=>`<div class="pulse-sx__io-card"><span>${title}</span><strong>${count(o.valueNumeric!)}</strong><small>${sub} ${info(o)}</small>${sameMonthLastYear(o,all)}</div>`;
 return `<section class="pulse-sx__card" aria-label="Road safety" data-geography="${esc(r[0]!.geographyId)}"><div class="pulse-sx__card-head"><h2>Road safety in ${esc(place)} · ${esc(r[0]!.date)}</h2><p>Road accidents where someone was hurt or killed, as recorded by the police. Crashes with damage only are not counted. ${r[0]!.level==='admin3'?'This figure covers the city itself, not its province.':''}</p></div><div class="pulse-sx__io pulse-sx__io--3">${ROAD.map(([,t,sub],i)=>card(r[i]!,t,sub)).join('')}</div>${sourceLine([r[0]!])}</section>`;
}
/** Insurance agent and broker offices (IVASS RUI register, CC BY 4.0): future partners and part of every driver's journey. */
function renderInsurance(rows:CatalogObservation[],place:string):string {
 const pick=(m:string)=>rows.find(o=>o.datasetId==='IVASS:RUI'&&o.metricId===`IVASS:RUI:${m}`&&isNumericObservation(o));
 const all=pick('OFFICES'),ag=pick('AGENT_OFFICES'),br=pick('BROKER_OFFICES');
 if(!all||!ag||!br)return '';
 const calc=all.qualityFlag==='calculated';
 const card=(o:CatalogObservation,title:string,sub:string)=>`<div class="pulse-sx__io-card"><span>${title}</span><strong>${count(o.valueNumeric!)}</strong><small>${sub} ${info(o)}</small></div>`;
 return `<section class="pulse-sx__card" aria-label="Insurance agents and brokers" data-geography="${esc(all.geographyId)}"><div class="pulse-sx__card-head"><h2>Insurance agents &amp; brokers in ${esc(place)}</h2><p>Offices of insurance agents and brokers that are active in the official IVASS register. One office is one address, so an agency and its agents at the same door count once.${calc?' Added up from the comuni; a few offices listed under old place names are not included.':''}</p></div><div class="pulse-sx__io pulse-sx__io--3">${card(all,'Offices','agent or broker offices')}${card(ag,'Agents','agent offices')}${card(br,'Brokers','broker offices')}</div><p class="pulse-sx__source">Source: IVASS — Registro Unico degli Intermediari (RUI), CC BY 4.0 · register of ${esc(all.date)}. Insurance prices are not shown: IVASS allows its price data for personal use only.</p></section>`;
}
function fleetShareGroups(local:SectorSnapshot):ShareGroup[] {
 const own=(s:SectorSnapshot,m:string)=>fleetRow(s.catalog.filter(o=>o.geographyId===s.node.id),m);
 return ([['AUTOVETTURE','Cars'],['MOTOCICLI','Motorcycles']] as const).flatMap(([m,label])=>{const o=own(local,m);return o?[{label,value:o.valueNumeric!,peer:(s:SectorSnapshot)=>own(s,m)?.valueNumeric,src:o}]:[];});
}
/* Car service providers (Registro Imprese, 6-digit ATECO 2025). Province, region and Italy only. */
const SERVICE_ICON:Record<string,string>={
 wrench:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>',
 roller:'<rect width="16" height="6" x="2" y="2" rx="2"/><path d="M10 16v-2a2 2 0 0 1 2-2h8a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/><rect width="4" height="6" x="8" y="16" rx="1"/>',
 tyre:'<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="4"/>',
 check:'<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="m9 14 2 2 4-4"/>'};
const SERVICE_ORDER:[string,string][]=[['953110',SERVICE_ICON.wrench],['953120',SERVICE_ICON.roller],['953130',SERVICE_ICON.tyre],['953191',INDUSTRY_ICON.droplet],['953200',FLEET_ICON.bike],['712022',SERVICE_ICON.check],['522160',FLEET_ICON.truck],['953192',FLEET_ICON.truck],['953199',SERVICE_ICON.wrench],['UNSPEC',SERVICE_ICON.wrench]];
const serviceRows=(rows:CatalogObservation[])=>rows.filter(o=>o.datasetId==='CCIAA:STOCK-ATECO6'&&isNumericObservation(o));
/** Business-type list card (shared by Italy and the USA). Only Italian provinces and regions have named business lists. */
function serviceBlock(items:{o:CatalogObservation;ico:string;code?:string}[],place:string,unit:string,note:string,node?:GeoNode,listable=false,title='Car service businesses',ico=SERVICE_ICON.wrench,heading='By type of service'):string {
 if(!items.length)return '';
 const total=items.reduce((n,i)=>n+i.o.valueNumeric!,0),first=[...items].sort((a,b)=>b.o.valueNumeric!-a.o.valueNumeric!)[0].o;
 const parts:AllocPart[]=items.map(({o,ico,code})=>({name:esc(o.label),n:o.valueNumeric!,ico,o,...(listable?{btn:{code:code??o.metricId.split(':').pop()!,label:o.label}}:{})}));
 return `<section class="pulse-sx__card pulse-sx__biz" data-geography="${esc(first.geographyId)}" aria-label="${esc(title)}"><div class="pulse-sx__hero-main"><p class="pulse-sx__eyebrow"><span class="pulse-sx__ico pulse-sx__ico--sm" data-flow-ico="0" aria-hidden="true">${svg(ico)}</span>${esc(title)} in ${esc(place)}</p><strong class="pulse-sx__hero-value">${count(total)}</strong><p class="pulse-sx__unit">${esc(unit)}</p><p class="pulse-sx__count-note">${esc(note)}</p>${sourceLine([first])}${meta(first)}</div>${allocation(heading,total,parts)}</section>${listable?`<div data-opportunity="${esc(node!.id)}"></div>`:''}`;
}
function renderCarServices(rows:CatalogObservation[],place:string,node?:GeoNode):string {
 const listable=node?.level==='admin2'||node?.level==='admin1'; // province lists; a region merges its provinces' lists
 const all=serviceRows(rows);if(!all.length)return '';
 const items=SERVICE_ORDER.flatMap(([code,ico])=>{const o=all.find(r=>r.metricId===`CCIAA:ATECO6:${code}`);return o?[{o,ico}]:[];});
 return serviceBlock(items,place,'businesses · 30 Sep 2026 · total of the types listed','Businesses registered with the Chamber of Commerce, by their main activity. One business can run more than one workshop. Car-glass and windscreen repair is classified with body shops.',node,listable);
}
function carServiceShareGroups(local:SectorSnapshot):ShareGroup[] {
 const sum=(s:SectorSnapshot)=>{const r=serviceRows(s.catalog.filter(o=>o.geographyId===s.node.id));return r.length?r.reduce((n,o)=>n+o.valueNumeric!,0):undefined;};
 const mine=sum(local),src=serviceRows(local.catalog)[0];
 return mine&&src?[{label:'Car service businesses',value:mine,peer:sum,src}]:[];
}
/* USA (federal sources only): FHWA MV-1 registrations (states), ACS B25046 household vehicles (counties), County Business
   Patterns 2023 employer establishments, NHTSA FARS fatal crashes. Same card designs as Italy. */
const usRow=(rows:CatalogObservation[],metricId:string,date?:string)=>rows.filter(o=>o.metricId===metricId&&isNumericObservation(o)&&(!date||o.date===date)).sort((a,b)=>b.date.localeCompare(a.date))[0];
const cbpId=(code:string)=>`CBP:NAICS2017:${code}:ESTAB:EMPSZES001:LFO001`;
const isUsAuto=(o:CatalogObservation)=>['FHWA:MV1','ACS5:B25046','NHTSA:FARS','NYDMV:REG','VIUS:2021','ISTAT:CAPACITY','NES'].includes(o.datasetId)||(o.datasetId==='CBP'&&['auto','hotel','restaurant','food'].includes(o.sector)); // rows shown by dedicated cards
const CBP_NOTE='Businesses with paid staff, 2023. Census does not publish a type with fewer than 3 businesses in an area, so small places can show fewer types.';
/** A state's own register (New York DMV), by body type: preferred over FHWA, and published for every county. */
const DMV_GROUPS:[string,string,string][]=[['SUVS','SUVs &amp; wagons',VEHICLE_ICON.suv],['CARS','Cars',VEHICLE_ICON.car],['PICKUPS','Pickups',VEHICLE_ICON.pickup],['VANS','Vans',VEHICLE_ICON.van],
 ['WORK_TRUCKS','Work trucks',VEHICLE_ICON.box],['SEMI_TRACTORS','Semi-truck tractors',VEHICLE_ICON.semi],['BUSES','Buses',VEHICLE_ICON.bus],['MOTORCYCLES','Motorcycles &amp; mopeds',VEHICLE_ICON.moto],['OTHER','Other vehicles',VEHICLE_ICON.camper]];
function renderUsFleet(rows:CatalogObservation[],place:string):string {
 const dmv=usRow(rows,'NYDMV:REG:TOTAL');
 if(dmv)return fleetHero(dmv,`Vehicles registered in ${place}`,`vehicles with a current registration · ${dayDate(dmv.date)}`,'Counted from the New York DMV register: every vehicle whose registration has not expired, by body type. Boats, snowmobiles and trailers are not included.',
  DMV_GROUPS.flatMap(([m,name,ico])=>{const o=usRow(rows,`NYDMV:REG:${m}`,dmv.date);return o?[{name,n:o.valueNumeric!,ico,o}]:[];}));
 const total=usRow(rows,'FHWA:MV1:TOTAL');
 if(total){
  const part=(m:string,name:string,ico:string)=>{const o=usRow(rows,`FHWA:MV1:${m}`);return o?[{name,n:o.valueNumeric!,ico,o}]:[];};
  return fleetHero(total,`Vehicles registered in ${place}`,`vehicles of every kind · ${total.date}`,`Registrations the state reported to FHWA. FHWA counts SUVs, minivans and pickups as trucks, so most family vehicles are in that group.${usRow(rows,'VIUS:2021:TOTAL')?' See “Trucks by size” below for pickups and SUVs apart from medium and heavy trucks.':''}`,
   [...part('AUTOMOBILES','Cars',VEHICLE_ICON.car),...part('TRUCKS','Trucks, SUVs &amp; pickups (FHWA counts them together)',VEHICLE_ICON.pickup),...part('MOTORCYCLES','Motorcycles',VEHICLE_ICON.moto),...part('BUSES','Buses',VEHICLE_ICON.bus)]);
 }
 const hh=usRow(rows,'ACS5:B25046:E001');
 if(hh&&!usRow(rows,'NYDMV:REG:TOTAL')&&!usRow(rows,'FHWA:MV1:TOTAL'))return ''; // shown in the snapshot strip (Vehicles tile) instead of a one-number card
 const moe=(hh as (CatalogObservation&{marginOfError?:number})|undefined)?.marginOfError;
 return hh?fleetHero(hh,`Vehicles kept by households in ${place}`,`vehicles · survey average ${hh.date}`,`Cars, vans and trucks kept at home for household use${moe!=null?` (Census survey estimate, margin of error ±${count(moe)})`:''}. This is not a registration count: business fleets are not included.`,[]):'';
}
/** Trucks by size (Census/BTS VIUS 2021, survey estimate), every state except New Hampshire. Sizes keep their order (one hue, light to dark). */
function renderUsTrucks(rows:CatalogObservation[],place:string):string {
 const total=usRow(rows,'VIUS:2021:TOTAL');if(!total)return '';
 const parts=([['LIGHT','Pickups, SUVs &amp; minivans',VEHICLE_ICON.suv],['MEDIUM','Medium trucks (box, delivery)',VEHICLE_ICON.box],['MEDIUM_HEAVY','Medium-heavy trucks',VEHICLE_ICON.dump],['HEAVY','Heavy trucks &amp; semi-trucks',VEHICLE_ICON.semi]] as const)
  .flatMap(([m,name,ico])=>{const o=usRow(rows,`VIUS:2021:${m}`);return o?[{name,n:o.valueNumeric!,ico,o}]:[];});
 return fleetHero(total,`Trucks by size in ${place}`,'trucks of every size · 2021 survey estimate','From pickups, SUVs and minivans (up to 10,000 lb) to semi-trucks (over 33,000 lb). A survey estimate for 2021, so small groups are less precise.',parts,'',`By weight class`,true);
}
/** Market snapshot (fintech KPI strip): who lives here, what they drive, how many businesses serve them. Ratios are calculated
 * from the official counts shown and say so; periods differ and are printed on each tile. */
/** Snapshot tile (fintech KPI): label, figure, source line; key tiles get a tint + icon. Shared with the county Overview. */
export const kpiTile=(label:string,value:string,sub:string,o?:CatalogObservation,how='',key?:{slot:number;ico:string})=>`<div class="pulse-sx__kpi${key?' pulse-sx__kpi--key':''}"${key?` style="--tint:var(--sx-c${key.slot})"`:''}>${key?`<span class="pulse-sx__kpi-ico" aria-hidden="true">${svg(key.ico)}</span>`:''}<span>${label}</span><strong>${value}</strong><small>${sub}${o?` ${info(o)}`:''}</small>${o?meta(o):''}${how?`<p class="pulse-sx__meta" data-tech>${how}</p>`:''}</div>`;
function renderUsSnapshot(rows:CatalogObservation[],place:CatalogObservation[]):string {
 const people=usRow(place,'CENSUS:POPEST2025:POP');if(!people)return ''; // population lives in the Population category
 const registered=usRow(rows,'NYDMV:REG:TOTAL')??usRow(rows,'FHWA:MV1:TOTAL'),household=usRow(rows,'ACS5:B25046:E001');
 const vehicles=registered??household; // a county without a registration count uses the Census household survey (labelled as such)
 const shops=US_SERVICES.flatMap(([c])=>{const o=usRow(rows,cbpId(c));return o?[o]:[];}),shopsTotal=shops.reduce((n,o)=>n+o.valueNumeric!,0);
 const tile=kpiTile; // key tiles (people, vehicles, businesses) get a tint + icon; calculated ratios stay plain
 const vSub=!vehicles?'':vehicles===household?`kept by households · survey ${esc(vehicles.date)}`:`registered · ${vehicles.datasetId==='NYDMV:REG'?'NY DMV register':'FHWA'} · ${esc(dayDate(vehicles.date))}`;
 return `<section class="pulse-sx__card pulse-sx__kpis" aria-label="Market snapshot">
  ${tile('People',count(people.valueNumeric!),`Census estimate · 1 Jul ${people.date}`,people,'',{slot:0,ico:"<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' /><path d='M16 3.128a4 4 0 0 1 0 7.744' /><path d='M22 21v-2a4 4 0 0 0-3-3.87' /><circle cx='9' cy='7' r='4' />"})}
  ${vehicles?tile('Vehicles',count(vehicles.valueNumeric!),vSub,vehicles,'',{slot:1,ico:VEHICLE_ICON.car}):''}
  ${shopsTotal?tile('Car service businesses',count(shopsTotal),`with paid staff · Census ${esc(shops[0].date)}`,shops[0],`Sum of ${shops.length} published types (County Business Patterns).`,{slot:2,ico:SERVICE_ICON.wrench}):''}
  ${vehicles?tile('Vehicles per 1,000 people',count(Math.round(vehicles.valueNumeric!/people.valueNumeric!*1000)),'calculated from the two counts',undefined,`Calculated: ${count(vehicles.valueNumeric!)} vehicles ÷ ${count(people.valueNumeric!)} people × 1,000. Periods differ: ${esc(vehicles.date)} and ${esc(people.date)}.`):''}
  ${shopsTotal&&vehicles?tile('Vehicles per car service business',count(Math.round(vehicles.valueNumeric!/shopsTotal)),'calculated average · higher = more cars for each shop',undefined,`Calculated: ${count(vehicles.valueNumeric!)} vehicles ÷ ${count(shopsTotal)} businesses.`):''}</section>`;
}
/** Lodging icons: Lucide (ISC licence, installed package lucide-static). */
const STAY_ICON={hotel:"<path d='M10 22v-6.57' /><path d='M12 11h.01' /><path d='M12 7h.01' /><path d='M14 15.43V22' /><path d='M15 16a5 5 0 0 0-6 0' /><path d='M16 11h.01' /><path d='M16 7h.01' /><path d='M8 11h.01' /><path d='M8 7h.01' /><rect x='4' y='2' width='16' height='20' rx='2' />",bed:"<path d='M2 20v-8a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v8' /><path d='M4 10V6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v4' /><path d='M12 4v6' /><path d='M2 18h20' />",tent:"<path d='M3.5 21 14 3' /><path d='M20.5 21 10 3' /><path d='M15.5 21 12 15l-3.5 6' /><path d='M2 21h20' />",home:"<path d='M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8' /><path d='M3 10a2 2 0 0 1 .709-1.528l7-6a2 2 0 0 1 2.582 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z' />",farm:"<path d='m10 11 11 .9a1 1 0 0 1 .8 1.1l-.665 4.158a1 1 0 0 1-.988.842H20' /><path d='M16 18h-5' /><path d='M18 5a1 1 0 0 0-1 1v5.573' /><path d='M3 4h8.129a1 1 0 0 1 .99.863L13 11.246' /><path d='M4 11V4' /><path d='M7 15h.01' /><path d='M8 10.1V4' /><circle cx='18' cy='18' r='2' /><circle cx='7' cy='15' r='5' />",hostel:"<path d='M10 12h4' /><path d='M10 8h4' /><path d='M14 21v-3a2 2 0 0 0-4 0v3' /><path d='M6 10H4a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-2' /><path d='M6 21V5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16' />",mountain:"<path d='m8 3 4 8 5-5 5 15H2L8 3z' />",other:"<path d='M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z' /><circle cx='16.5' cy='7.5' r='.5' fill='currentColor' />",coffee:"<path d='M10 2v2' /><path d='M14 2v2' /><path d='M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1' /><path d='M6 2v2' />",star:"<path d='M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z' />",users:"<path d='M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2' /><path d='M16 3.128a4 4 0 0 1 0 7.744' /><path d='M22 21v-2a4 4 0 0 0-3-3.87' /><circle cx='9' cy='7' r='4' />",caravan:"<path d='M18 19V9a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v8a2 2 0 0 0 2 2h2' /><path d='M2 9h3a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H2' /><path d='M22 17v1a1 1 0 0 1-1 1H10v-9a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v9' /><circle cx='8' cy='19' r='2' />"};
const ITALY_STAY:[string,string,string][]=[['HOTELS','Hotels',STAY_ICON.hotel],['HOLIDAY_HOMES','Holiday homes & apartments',STAY_ICON.home],['BNB','Bed & breakfasts',STAY_ICON.coffee],
 ['FARM_STAYS','Farm stays (agriturismi)',STAY_ICON.farm],['CAMPING','Campsites & holiday villages',STAY_ICON.tent],['HOSTELS','Hostels',STAY_ICON.hostel],
 ['HOLIDAY_HOUSES','Holiday houses (case per ferie)',STAY_ICON.home],['MOUNTAIN_HUTS','Mountain huts',STAY_ICON.mountain],['OTHER_NEC','Other places to stay',STAY_ICON.other]];
/** Italy: ISTAT accommodation capacity 2025 (official): snapshot strip, places by type, hotels by star rating. */
function renderStayItaly(rows:CatalogObservation[],place:string):string {
 const g=(m:string)=>rows.find(o=>o.metricId===`ISTAT:CAPACITY:${m}`&&isNumericObservation(o));
 const all=g('ALL:ESTAB'),beds=g('ALL:BEDS'),hotels=g('HOTELS:ESTAB'),rooms=g('HOTELS:ROOMS');if(!all)return '';
 const strip=`<section class="pulse-sx__card pulse-sx__kpis" aria-label="Places to stay at a glance">
  ${kpiTile('Places to stay',count(all.valueNumeric!),'all types · ISTAT 2025',all,'',{slot:0,ico:STAY_ICON.bed})}
  ${beds?kpiTile('Beds',count(beds.valueNumeric!),'bed-places · ISTAT 2025',beds,'',{slot:1,ico:STAY_ICON.bed}):''}
  ${hotels?kpiTile('Hotels',count(hotels.valueNumeric!),'of all star ratings · ISTAT 2025',hotels,'',{slot:2,ico:STAY_ICON.hotel}):''}
  ${rooms?kpiTile('Hotel rooms',count(rooms.valueNumeric!),'bedrooms in hotels · ISTAT 2025',rooms):''}</section>`;
 const parts=ITALY_STAY.flatMap(([m,name,ico])=>{const o=g(`${m}:ESTAB`);return o&&o.valueNumeric!>0?[{name,n:o.valueNumeric!,ico,o}]:[];});
 const stars=([['HOTEL_1','1 star'],['HOTEL_2','2 stars'],['HOTEL_3','3 stars'],['HOTEL_4','4 stars'],['HOTEL_5','5 stars & luxury'],['HOTEL_RES','Hotel residences']] as const)
  .flatMap(([m,name])=>{const o=g(`${m}:ESTAB`);return o&&o.valueNumeric!>0?[{name,n:o.valueNumeric!,ico:STAY_ICON.star,o}]:[];});
 const types=parts.length>1?fleetHero(all,`Places to stay in ${place}`,'places of every kind · 2025',
  'Hotels and every other kind of lodging the comuni register with ISTAT. From 2025 this also counts homes rented to tourists by private owners, so it is not comparable with earlier years.',parts,'','By type of stay',false,STAY_ICON.bed):'';
 const starCard=stars.length>1&&hotels?`<section class="pulse-sx__card pulse-sx__biz" aria-label="Hotels by star rating"><div class="pulse-sx__hero-main"><p class="pulse-sx__eyebrow">Hotels in ${esc(place)}</p><strong class="pulse-sx__hero-value">${count(hotels.valueNumeric!)}</strong><p class="pulse-sx__unit">hotels · 2025${rooms?` · ${count(rooms.valueNumeric!)} rooms`:''}</p><p class="pulse-sx__count-note">Official star ratings set by each region. Hotel residences (residenze turistico-alberghiere) are listed apart.</p>${sourceLine([hotels])}</div>${allocation('By star rating',hotels.valueNumeric!,stars,true)}</section>`:'';
 return strip+types+starCard;
}
const US_STAY:[string,string][]=[['721110',STAY_ICON.hotel],['721191',STAY_ICON.coffee],['721199',STAY_ICON.home],['721120',STAY_ICON.hotel],['7212',STAY_ICON.caravan],['7213',STAY_ICON.hostel]];
/** USA: Census County Business Patterns 2023 lodging businesses (official): snapshot strip and split by type. */
function renderStayUs(rows:CatalogObservation[],place:CatalogObservation[],name:string):string {
 const all=usRow(rows,cbpId('721'));if(!all)return '';
 const people=usRow(place,'CENSUS:POPEST2025:POP'),hotels=usRow(rows,cbpId('721110')),bnb=usRow(rows,cbpId('721191'));
 const strip=`<section class="pulse-sx__card pulse-sx__kpis" aria-label="Lodging at a glance">
  ${people?kpiTile('People',count(people.valueNumeric!),`Census estimate · 1 Jul ${esc(people.date)}`,people,'',{slot:0,ico:STAY_ICON.users}):''}
  ${kpiTile('Lodging businesses',count(all.valueNumeric!),'all types, with paid staff · Census 2023',all,'',{slot:1,ico:STAY_ICON.bed})}
  ${hotels?kpiTile('Hotels & motels',count(hotels.valueNumeric!),'with paid staff · Census 2023',hotels,'',{slot:2,ico:STAY_ICON.hotel}):''}
  ${bnb?kpiTile('Bed & breakfast inns',count(bnb.valueNumeric!),'with paid staff · Census 2023',bnb):''}</section>`;
 const items=US_STAY.flatMap(([code,ico])=>{const o=usRow(rows,cbpId(code));return o?[{o,ico,code}]:[];});
 return strip+(items.length>1?serviceBlock(items,name,'businesses · 2023 · total of the types listed',CBP_NOTE+' RV parks, camps and rooming houses are included.',undefined,false,'Lodging businesses',STAY_ICON.bed,'By type of place'):'');
}
const FOOD_ICON={utensils:"<path d='M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2' /> <path d='M7 2v20' /> <path d='M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7' />",fastfood:"<path d='M12 16H4a2 2 0 1 1 0-4h16a2 2 0 1 1 0 4h-4.25' /> <path d='M5 12a2 2 0 0 1-2-2 9 7 0 0 1 18 0 2 2 0 0 1-2 2' /> <path d='M5 16a2 2 0 0 0-2 2 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 2 2 0 0 0-2-2q0 0 0 0' /> <path d='m6.67 12 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2' />",coffee:"<path d='M10 2v2' /> <path d='M14 2v2' /> <path d='M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1' /> <path d='M6 2v2' />",bar:"<path d='M17 11h1a3 3 0 0 1 0 6h-1' /> <path d='M9 12v6' /> <path d='M13 12v6' /> <path d='M14 7.5c-1 0-1.44.5-3 .5s-2-.5-3-.5-1.72.5-2.5.5a2.5 2.5 0 0 1 0-5c.78 0 1.57.5 2.5.5S9.44 2 11 2s2 1.5 3 1.5 1.72-.5 2.5-.5a2.5 2.5 0 0 1 0 5c-.78 0-1.5-.5-2.5-.5Z' /> <path d='M5 8v12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8' />",truck:"<path d='M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2' /> <path d='M15 18H9' /> <path d='M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14' /> <circle cx='17' cy='18' r='2' /> <circle cx='7' cy='18' r='2' />",chef:"<path d='M10 11v5' /> <path d='M14 11v5' /> <path d='M6 12.65c0-.457-.316-.844-.727-1.041A4 4 0 017.52 4.034a1.53 1.53 0 001.367-.547 4 4 0 016.225 0 1.53 1.53 0 001.367.547 4 4 0 012.248 7.575c-.411.197-.727.584-.727 1.04V19a2 2 0 01-2 2H8a2 2 0 01-2-2z' /> <path d='M6 16h12' />",cart:"<path d='m2.05 2.05 1.099-.028a1 1 0 0 1 1.008.815l2.69 14.347A1 1 0 0 0 7.83 18H18' /> <path d='M4.563 5h16.435a1 1 0 0 1 .981 1.204l-1.026 6.226A2 2 0 0 1 18.962 14H6.25' /> <circle cx='18' cy='20' r='2' /> <circle cx='8' cy='20' r='2' />",store:"<path d='M15 21v-5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v5' /> <path d='M17.774 10.31a1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.451 0 1.12 1.12 0 0 0-1.548 0 2.5 2.5 0 0 1-3.452 0 1.12 1.12 0 0 0-1.549 0 2.5 2.5 0 0 1-3.77-3.248l2.889-4.184A2 2 0 0 1 7 2h10a2 2 0 0 1 1.653.873l2.895 4.192a2.5 2.5 0 0 1-3.774 3.244' /> <path d='M4 10.95V19a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8.05' />",croissant:"<path d='M10.2 18H4.774a1.5 1.5 0 0 1-1.352-.97 11 11 0 0 1 .132-6.487' /> <path d='M18 10.2V4.774a1.5 1.5 0 0 0-.97-1.352 11 11 0 0 0-6.486.132' /> <path d='M18 5a4 3 0 0 1 4 3 2 2 0 0 1-2 2 10 10 0 0 0-5.139 1.42' /> <path d='M5 18a3 4 0 0 0 3 4 2 2 0 0 0 2-2 10 10 0 0 1 1.42-5.14' /> <path d='M8.709 2.554a10 10 0 0 0-6.155 6.155 1.5 1.5 0 0 0 .676 1.626l9.807 5.42a2 2 0 0 0 2.718-2.718l-5.42-9.807a1.5 1.5 0 0 0-1.626-.676' />",wine:"<path d='M8 22h8' /> <path d='M7 10h10' /> <path d='M12 15v7' /> <path d='M12 15a5 5 0 0 0 5-5c0-2-.5-4-2-8H9c-1.5 4-2 6-2 8a5 5 0 0 0 5 5Z' />",factory:"<path d='M12 16h.01' /> <path d='M16 16h.01' /> <path d='M3 19a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8.5a.5.5 0 0 0-.769-.422l-4.462 2.844A.5.5 0 0 1 15 10.5v-2a.5.5 0 0 0-.769-.422L9.77 10.922A.5.5 0 0 1 9 10.5V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2z' /> <path d='M8 16h.01' />",soda:"<path d='m6 8 1.75 12.28a2 2 0 0 0 2 1.72h4.54a2 2 0 0 0 2-1.72L18 8' /> <path d='M5 8h14' /> <path d='M7 15a6.47 6.47 0 0 1 5 0 6.47 6.47 0 0 0 5 0' /> <path d='m12 8 1-6h2' />",buffet:"<path d='m2.37 11.223 8.372-6.777a2 2 0 0 1 2.516 0l8.371 6.777' /> <path d='M21 15a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1h-5.25' /> <path d='M3 15a1 1 0 0 0-1 1v2a1 1 0 0 0 1 1h9' /> <path d='m6.67 15 6.13 4.6a2 2 0 0 0 2.8-.4l3.15-4.2' /> <rect width='20' height='4' x='2' y='11' rx='1' />"}; // lucide-static 1.74.0 (ISC)
/** USA: Census County Business Patterns 2023 (official). Restaurants: NAICS 722 split into types that do not overlap. */
const US_EAT:[string,string][]=[['722511',FOOD_ICON.utensils],['722513',FOOD_ICON.fastfood],['722515',FOOD_ICON.coffee],['7224',FOOD_ICON.bar],['722514',FOOD_ICON.buffet],['722320',FOOD_ICON.chef],['722330',FOOD_ICON.truck],['722310',FOOD_ICON.factory]];
function renderRestaurantUs(rows:CatalogObservation[],place:CatalogObservation[],name:string):string {
 const all=usRow(rows,cbpId('722'));if(!all)return '';
 const people=usRow(place,'CENSUS:POPEST2025:POP'),sit=usRow(rows,cbpId('722511')),fast=usRow(rows,cbpId('722513')),solo=usRow(rows,'NES:NAICS2022:722:ESTAB'),trucks=usRow(rows,'NES:NAICS2022:7223:ESTAB');
 const strip=`<section class="pulse-sx__card pulse-sx__kpis" aria-label="Restaurants at a glance">
  ${people?kpiTile('People',count(people.valueNumeric!),`Census estimate · 1 Jul ${esc(people.date)}`,people,'',{slot:0,ico:STAY_ICON.users}):''}
  ${kpiTile('Restaurants, bars & food service',count(all.valueNumeric!),'all types, with paid staff · Census 2023',all,'',{slot:1,ico:FOOD_ICON.utensils})}
  ${solo?kpiTile('Run by the owner alone',count(solo.valueNumeric!),`no paid staff${trucks?` · ${count(trucks.valueNumeric!)} are food trucks & caterers`:''} · Census 2022, tax returns`,solo,'',{slot:2,ico:FOOD_ICON.truck}):''}
  ${sit?kpiTile('Sit-down restaurants',count(sit.valueNumeric!),'with paid staff · Census 2023',sit,'',{slot:3,ico:FOOD_ICON.utensils}):''}
  ${fast?kpiTile('Fast food & takeout',count(fast.valueNumeric!),'with paid staff · Census 2023',fast,'',{slot:4,ico:FOOD_ICON.fastfood}):''}</section>
 <p class="pulse-sx__scope">Two separate official counts: businesses with paid staff (2023) and businesses run by the owner alone (2022, from tax returns). Do not add them together.</p>`;
 const items=US_EAT.flatMap(([code,ico])=>{const o=usRow(rows,cbpId(code));return o?[{o,ico,code}]:[];});
 return strip+(items.length>1?serviceBlock(items,name,'businesses · 2023 · total of the types listed',CBP_NOTE+' Hotel restaurants are counted with hotels.',undefined,false,'Places to eat and drink',FOOD_ICON.utensils,'By type of place'):'');
}
/** USA: food and drink to take home: stores (NAICS 445, types do not overlap) and makers (311, 3121). Restaurants are not here. */
const US_FOODSTORE:[string,string][]=[['445110',FOOD_ICON.cart],['445120',FOOD_ICON.store],['4452',FOOD_ICON.croissant],['4453',FOOD_ICON.wine]];
function renderFoodUs(rows:CatalogObservation[],place:CatalogObservation[],name:string):string {
 const stores=usRow(rows,cbpId('445')),food=usRow(rows,cbpId('311')),drink=usRow(rows,cbpId('3121'));if(!stores&&!food&&!drink)return '';
 const people=usRow(place,'CENSUS:POPEST2025:POP'),solo=usRow(rows,'NES:NAICS2022:445:ESTAB');
 const strip=`<section class="pulse-sx__card pulse-sx__kpis" aria-label="Food and drink at a glance">
  ${people?kpiTile('People',count(people.valueNumeric!),`Census estimate · 1 Jul ${esc(people.date)}`,people,'',{slot:0,ico:STAY_ICON.users}):''}
  ${stores?kpiTile('Food & drink stores',count(stores.valueNumeric!),'with paid staff · Census 2023',stores,'',{slot:1,ico:FOOD_ICON.cart}):''}
  ${solo?kpiTile('Food sellers run by the owner alone',count(solo.valueNumeric!),'no paid staff · includes market & vending sellers · Census 2022, tax returns',solo,'',{slot:4,ico:FOOD_ICON.store}):''}
  ${food?kpiTile('Food makers',count(food.valueNumeric!),'food plants & bakeries that bake on site · Census 2023',food,'',{slot:2,ico:FOOD_ICON.factory}):''}
  ${drink?kpiTile('Drink makers',count(drink.valueNumeric!),'breweries, wineries, soft drinks · Census 2023',drink,'',{slot:3,ico:FOOD_ICON.soda}):''}</section>${solo?`
 <p class="pulse-sx__scope">Two separate official counts: businesses with paid staff (2023) and businesses run by the owner alone (2022, from tax returns). Do not add them together.</p>`:''}`;
 const items=US_FOODSTORE.flatMap(([code,ico])=>{const o=usRow(rows,cbpId(code));return o?[{o,ico,code}]:[];});
 return strip+(items.length>1?serviceBlock(items,name,'stores · 2023 · total of the types listed',CBP_NOTE+' Gas stations with a shop are not included. Restaurants, bars and cafés are on the Restaurant & Foodservice page.',undefined,false,'Food & drink stores',FOOD_ICON.cart,'By type of store'):'');
}
const US_SERVICES:[string,string][]=[['81111',SERVICE_ICON.wrench],['811121',SERVICE_ICON.roller],['811122',SERVICE_ICON.check],['811191',INDUSTRY_ICON.droplet],['811192',INDUSTRY_ICON.droplet],['811198',SERVICE_ICON.wrench],['441320',SERVICE_ICON.tyre],['488410',FLEET_ICON.truck]];
const US_LISTED=new Set(['US-NY','US-CT','US-IL','US-TX']); // states with a named business list (scripts/pulse-us-business-lists.py)
const US_INSURANCE_LISTED=new Set(['US-TX']); // named insurance agencies (Texas Department of Insurance register)
const usListed=(node?:GeoNode)=>!!node&&(US_LISTED.has(node.id)||US_LISTED.has(node.parentId??''));
function renderUsCarServices(rows:CatalogObservation[],place:string,node?:GeoNode):string {
 const items=US_SERVICES.flatMap(([code,ico])=>{const o=usRow(rows,cbpId(code));return o?[{o,ico,code}]:[];});
 const listable=usListed(node);
 return serviceBlock(items,place,'businesses · 2023 · total of the types listed',CBP_NOTE+' Tire dealers and towing companies are included.',node,listable);
}
function renderUsDealersInsurance(rows:CatalogObservation[],place:string,node?:GeoNode):string {
 const listable=usListed(node); // dealer cards open the named dealer list where a state register backs it
 const cards=([['441110','New car dealers','dealerships'],['441120','Used car dealers','dealerships'],['524210','Insurance agencies','all lines, not only car']] as const).flatMap(([code,title,sub])=>{const o=usRow(rows,cbpId(code));if(!o)return [];
  const open=listable&&(code!=='524210'||US_INSURANCE_LISTED.has(node!.id)||US_INSURANCE_LISTED.has(node!.parentId??''));
  const body=`<span>${title}</span><strong>${count(o.valueNumeric!)}</strong><small>${sub}${open?` · <span class="pulse-sx__list-hint">See ${code==='524210'?'agencies':'dealers'} ›</span>`:''}</small>`;
  return [open?`<div class="pulse-sx__io-card pulse-sx__io-card--btn"><button type="button" class="pulse-sx__card-btn" data-service-list="${code}" data-service-label="${title}">${body}</button>${info(o)}</div>`:`<div class="pulse-sx__io-card">${body.replace('</small>',` ${info(o)}</small>`)}</div>`];});
 const first=usRow(rows,cbpId('441110'))??usRow(rows,cbpId('441120'))??usRow(rows,cbpId('524210'));
 return first?`<section class="pulse-sx__card" aria-label="Car dealers and insurance agencies" data-geography="${esc(first.geographyId)}"><div class="pulse-sx__card-head"><h2>Car dealers &amp; insurance agencies in ${esc(place)}</h2><p>${esc(CBP_NOTE)}</p></div><div class="pulse-sx__io${cards.length===3?' pulse-sx__io--3':''}">${cards.join('')}</div>${sourceLine([first])}</section>`:'';
}
function renderUsRoadSafety(rows:CatalogObservation[],all:CatalogObservation[],place:string):string {
 const deaths=usRow(rows,'NHTSA:FARS:DEATHS');if(!deaths)return '';
 const crashes=usRow(rows,'NHTSA:FARS:CRASHES',deaths.date);if(!crashes)return '';
 const early=deaths.qualityFlag==='preliminary';
 const card=(o:CatalogObservation,title:string,sub:string)=>`<div class="pulse-sx__io-card"><span>${title}</span><strong>${count(o.valueNumeric!)}</strong><small>${sub} ${info(o)}</small>${sameMonthLastYear(o,all)}</div>`;
 return `<section class="pulse-sx__card" aria-label="Road safety" data-geography="${esc(deaths.geographyId)}"><div class="pulse-sx__card-head"><h2>Road safety in ${esc(place)} · ${esc(deaths.date)}${early?' (early figures)':''}</h2><p>Crashes on public roads in which someone died within 30 days, from NHTSA's record of every fatal crash.${early?' These figures will be revised when the final file comes out.':''} Crashes where people were only hurt have no national county source, so they are not shown.</p></div><div class="pulse-sx__io">${card(crashes,'Fatal crashes','crashes')}${card(deaths,'Deaths','people killed')}</div>${sourceLine([deaths])}</section>`;
}
function usShareGroups(local:SectorSnapshot):ShareGroup[] {
 const own=(s:SectorSnapshot,m:string,date?:string)=>usRow(s.catalog.filter(o=>o.geographyId===s.node.id),m,date);
 return ([['NYDMV:REG:TOTAL','Registered vehicles'],['FHWA:MV1:TOTAL','Registered vehicles'],['ACS5:B25046:E001','Vehicles kept by households'],[cbpId('8111'),'Car repair shops'],[cbpId('441110'),'New car dealers'],['NHTSA:FARS:DEATHS','Road deaths']] as const).flatMap(([m,label])=>{const o=own(local,m);return o?[{label,value:o.valueNumeric!,peer:(s:SectorSnapshot)=>own(s,m,o.date)?.valueNumeric,src:o}]:[];});
}
/** Automotive ecosystem map: what is integrated today and which official source fills each gap. */
function autoEcosystem(all:CatalogObservation[],level:string,country:'IT'|'US',peerRows:CatalogObservation[]=[]):string {
 const has=(test:(o:CatalogObservation)=>boolean)=>all.some(test);
 const here=level==='admin3'?'here' as const:false; // integrated, but the source lists nothing for this comune
 const groups:[string,string,boolean|'area'|'here'|'licence'|null][]=[
  // Integrated sources that do not publish comune figures say so instead of 'Not yet integrated'.
  ['New, used & deregistered cars','ACI Auto-Trend / PRA',has(o=>o.datasetId==='ACI:AUTOTREND')||(level==='admin3'?'area':false)],
  ['Vehicle manufacturers','Movimprese · ATECO C29',has(o=>o.industry?.code==='C29')||(level==='admin3'?'area':false)],
  ['Registered cars & motorcycles','ACI Autoritratto / PRA',has(o=>o.datasetId==='ACI:AUTORITRATTO')||here],
  ['Car service providers','Registro Imprese · ATECO 95.31, 95.32',has(o=>o.datasetId==='CCIAA:STOCK-ATECO6')||(level==='admin3'?'area':false)],
  ['Insurance agents & brokers','IVASS RUI register',has(o=>o.datasetId==='IVASS:RUI')||here],
  ['Car insurance prices','IVASS IPER (personal use only)','licence'],
  ['Rental & leasing','Movimprese · ATECO O77 (broad)',false],
  ['Road accidents','ISTAT – ACI',has(o=>o.datasetId==='ISTAT:INCIDENTI')||(level==='admin3'?'area':false)],
  ['Cars for sale','No official source',null]];
 // USA: free federal sources only. County Business Patterns NAICS codes as published (2017/2022 vintages share these codes).
 const cbp=(re:RegExp)=>has(o=>o.datasetId==='CBP'&&re.test(o.metricId));
 const stateOnly=level==='admin2'&&peerRows.some(o=>o.datasetId==='FHWA:MV1')?'area' as const:false; // a county shows it only when its state has it
 const county=level==='admin2'?'here' as const:false; // integrated, but nothing published for this county
 const us:typeof groups=[
  ['Registered vehicles','FHWA Highway Statistics MV-1; New York DMV register',has(o=>o.datasetId==='FHWA:MV1'||o.datasetId==='NYDMV:REG')||stateOnly],
  ['Vehicles kept by households','Census ACS 5-year · B25046',has(o=>o.metricId.startsWith('ACS5:B25046'))||county],
  ['Car service providers','County Business Patterns · NAICS 8111',cbp(/:8111\d*:/)||county],
  ['Car & tire dealers','County Business Patterns · NAICS 4411, 4413',cbp(/:441[13]\d*:/)||county],
  ['Towing','County Business Patterns · NAICS 488410',cbp(/:488410:/)||county],
  ['Insurance agents & brokers','County Business Patterns · NAICS 524210',cbp(/:524210:/)||county],
  ['Fatal road crashes','NHTSA FARS',has(o=>o.datasetId==='NHTSA:FARS')||county],
  ['Injury crashes by county','No national county source',null],
  ['Car sales by state or county','No free official source',null]];
 if(country==='US')groups.splice(0,groups.length,...us);
 const row=([name,src,live]:typeof groups[number])=>`<li><div><span>${esc(name)}</span><small data-tech>${esc(src)}</small></div><em data-status="${live===null||live==='licence'?'none':live==='area'||live==='here'?'area':live?'live':'planned'}">${live===null?'No official source':live==='licence'?'Not licensed for reuse':live==='area'?(country==='US'?'State & national only':'Province & region only'):live==='here'?(country==='US'?'None published for this county':'None listed for this comune'):live?'Live':'Not yet integrated'}</em></li>`;
 // Grouped list (Mobbin: Apollo "Connected integrations / Available", folk status pills).
 const isLive=(g:typeof groups[number])=>g[2]===true||g[2]==='area'||g[2]==='here';
 const live=groups.filter(isLive),rest=groups.filter(g=>!isLive(g));
 return `<section class="pulse-sx__card pulse-sx__eco" aria-label="Automotive ecosystem coverage"><div class="pulse-sx__card-head"><h2>Automotive ecosystem</h2><p>What this view covers today.</p></div><h3>Live in Pulse <span>${live.length}</span></h3><ul>${live.map(row).join('')}</ul><h3>Not yet available <span>${rest.length}</span></h3><ul>${rest.map(row).join('')}</ul></section>`;
}
export function renderSectorLocal(snapshot:SectorSnapshot,section:string,period='',geoPeers:SectorSnapshot[]=[]):string {
 const p=sectorPolicy(section)!,all=sectorRows(withReviewedWater(snapshot.catalog,snapshot.node.id),snapshot.node.id,section),rows=period?all.filter(o=>o.date===period):all;
 // Fleet stock (ACI Autoritratto) has its own block; it never becomes the generic hero or a tile.
 const latest=latestSectorObservations(rows).filter(o=>o.datasetId!=='ACI:AUTORITRATTO'&&o.datasetId!=='CCIAA:STOCK-ATECO6'&&o.datasetId!=='ISTAT:INCIDENTI'&&o.datasetId!=='IVASS:RUI'&&!isUsAuto(o)),periods=[...new Set(all.map(o=>o.date))].sort().reverse();
 const anchor=latest.find(o=>sectorHistory(all,o).length>1),history=anchor?sectorHistory(all,anchor):[],plot=chartHistory(history);
 const numericLatest=latest.filter(isNumericObservation);
 const hasBroad=rows.some(o=>sectorScope(o,section)==='broad context');
 const chart=history.length>1?plot.connectedPairs>0?lineChart({data:history.map(o=>({x:o.date,y:o.valueNumeric!})),height:180,historical:true,categories:plot.categories,connectedIntervals:plot.connectedIntervals,connect:true,format:n=>value({...anchor!,valueNumeric:n}),ariaLabel:`${sectorLabel(anchor!)} in ${snapshot.node.name}`}):barChart({data:history.map(o=>({x:o.date,y:o.valueNumeric!})),height:180,format:n=>value({...anchor!,valueNumeric:n}),ariaLabel:`Stored ${sectorLabel(anchor!)} in ${snapshot.node.name}; changes not approved`}):'';
 const jobs=numericLatest.find(o=>o.datasetId==='QWI'&&o.metricId.includes(':Emp:'));
 const peers=jobs?numericLatest.filter(o=>o.datasetId==='QWI'&&o.metricId.includes(':Emp:')&&o.date===jobs.date&&o.unit===jobs.unit&&o.industry?.vintage===jobs.industry?.vintage&&o.releaseId===jobs.releaseId&&o.methodology===jobs.methodology):[];
 const italy=snapshot.node.countryCode==='IT'||snapshot.node.id==='IT',missing=italy&&p.missingIT?p.missingIT:p.missing,biz=italy?businessSummary(all,section,period):null;
 const lead=latest[0],flow=section==='auto'?marketFlow(latest,all):{main:'',side:'',ids:[],trend:''};
 const side=flow.side||(chart&&anchor===lead?`<div class="pulse-sx__hero-chart">${chart}</div>`:'');
 const tiles=latest.slice(1).filter(o=>!flow.ids.includes(o.id)).slice(0,8);
 const labels=tiles.map(sectorLabel),cut=labels[0]?.lastIndexOf(' · ')??-1,suffix=tiles.length>1&&cut>0&&labels.every(l=>l.endsWith(labels[0].slice(cut))&&l.length>labels[0].length-cut)?labels[0].slice(cut):'';
 const shown=1+flow.ids.filter(id=>id!==lead?.id).length+tiles.length;
 const trendCard=chart&&!side.includes(chart)&&!tiles.includes(anchor!)?`<section class="pulse-sx__card" aria-label="Sector historical trend"><div class="pulse-sx__card-head"><h2>${esc(sectorLabel(anchor!))}</h2><p>${source(anchor!)} · ${esc(anchor!.unit)} · ${esc(history[0].date)} to ${esc(history.at(-1)!.date)}. Only stored observations are plotted; gaps remain gaps.</p></div>${chart}</section>`:'';
 const scope=hasBroad?`<p class="pulse-sx__scope"${section==='restaurant'||section==='hotel'?'':' data-tech'}>${section==='restaurant'?'The jobs and pay figures below are for restaurants and hotels together. Census does not publish them for restaurants alone in each county.':section==='water'?'Utility jobs below include electricity and gas. They are not bottled-water sales.':section==='hotel'?'The jobs and pay figures below are for restaurants and hotels together. They do not measure hotels alone.':section==='travel'?'Transportation includes freight. These figures do not measure visitor spending.':'Some figures cover a broader industry. See About this data for the exact scope.'}</p>`:'';
 const here=snapshot.catalog.filter(o=>o.geographyId===snapshot.node.id);
 const fleet=section==='food'?renderFoodUs(rows,here,snapshot.node.name):section==='restaurant'?renderRestaurantUs(rows,here,snapshot.node.name):section==='hotel'?renderStayItaly(rows,snapshot.node.name)+renderStayUs(rows,snapshot.catalog.filter(o=>o.geographyId===snapshot.node.id),snapshot.node.name):section==='auto'?renderFleetBlock(rows,snapshot.node.name)+renderCarServices(rows,snapshot.node.name,snapshot.node)+renderRoadSafety(rows,all,snapshot.node.name)+renderInsurance(rows,snapshot.node.name)+renderUsSnapshot(rows,snapshot.catalog.filter(o=>o.geographyId===snapshot.node.id))+renderUsFleet(rows,snapshot.node.name)+renderUsTrucks(rows,snapshot.node.name)+renderUsCarServices(rows,snapshot.node.name,snapshot.node)+renderUsRoadSafety(rows,all,snapshot.node.name)+renderUsDealersInsurance(rows,snapshot.node.name,snapshot.node):'';
 const shareGroups:ShareGroup[]=[...(section==='auto'?[...fleetShareGroups(snapshot),...carServiceShareGroups(snapshot),...aciShareGroups(snapshot),...usShareGroups(snapshot)]:[]),...(biz?[{label:'Businesses',value:biz.total,peer:(s:SectorSnapshot)=>businessSummary(sectorRows(s.catalog,s.node.id,section),section,biz.date)?.total,src:biz.items[0].active}]:[])];
 return `<div class="pulse-sector-local pulse-sx" data-geography="${esc(snapshot.node.id)}"><div class="pulse-sx__bar"><div><span class="pulse-latest-badge">${period?'Selected':'Latest'}</span><h2>${period?'Selected period':'At a glance'}</h2><p data-tech>Each figure keeps its own date.</p></div><div class="pulse-snapshot-controls" data-tech><label class="pulse-snapshot-period">Period<select data-sector-period><option value="">Latest per series</option>${periods.map(date=>`<option${date===period?' selected':''}>${esc(date)}</option>`).join('')}</select></label>${period?'<button class="pulse-filter-action" data-sector-latest>Latest Available</button>':''}</div></div>${scope}
 ${fleet}
 ${lead?`${biz&&section!=='auto'?renderBusinessBlock(biz,section,snapshot.node.name,true):`<section class="pulse-sx__hero${side?'':' pulse-sx__hero--solo'}" data-geography="${esc(lead.geographyId)}" data-observation-id="${esc(lead.id)}">${flow.main||`<div class="pulse-sx__hero-main"><p class="pulse-sx__eyebrow">${dualLabel(simpleLabel(lead),sectorLabel(lead))} ${info(lead)}</p><strong class="pulse-sx__hero-value">${magnitude(value(lead))}</strong>${chip(lead,all)}${coverageNote(lead,period,snapshot.providerCoverage)}${meta(lead)}${sourceLine([lead])}</div>`}${side}</section>`}
 ${flow.trend}${biz&&section==='auto'?renderBusinessBlock(biz,section,snapshot.node.name,false):''}
 ${biz?'<div class="pulse-sx__techwrap" data-tech>':''}${tiles.length?suffix?measureTable(suffix.slice(3).replace(/^./,c=>c.toUpperCase()),tiles,all,suffix,period,snapshot.providerCoverage):`<div class="pulse-sx__tiles">${tiles.map(o=>tile(o,all,period,snapshot.providerCoverage)).join('')}</div>${sourceLine(tiles)}`:''}
 ${trendCard||latest.length>shown?`<div class="pulse-sx__pair${trendCard&&latest.length>shown?'':' pulse-sx__pair--one'}">${trendCard}${latest.length>shown?renderAvailableMeasures(latest,all):''}</div>`:''}${biz?'</div>':''}
 ${renderShareCompare(snapshot,geoPeers,shareGroups)}`:fleet?renderShareCompare(snapshot,geoPeers,shareGroups):`<div class="pulse-sector-empty"><h2>No ${esc(p.title.toLowerCase())} observations for this selection</h2><p>${esc(period?`No stored match for ${period}. Use Latest Available to recover.`:missing)}</p><p>No other geography or period has been substituted.</p>${period?'<button class="pulse-filter-action" data-sector-latest>Latest Available</button>':''}</div>`}
 ${section==='auto'&&(italy||snapshot.node.countryCode==='US'||snapshot.node.id==='US')?autoEcosystem(all,snapshot.node.level,italy?'IT':'US',geoPeers.flatMap(s=>s.catalog)):''}
 ${peers.length>1?`<details class="pulse-coverage"><summary>Industry comparison · ${esc(jobs!.date)} · QWI NAICS ${esc(jobs!.industry!.vintage??'unknown')}</summary><p>Same source, period, unit and classification. Broad and narrow categories must not be added together.</p><table class="pulse-monitor"><thead><tr><th>Industry</th><th>Workplace jobs</th></tr></thead><tbody>${peers.map(o=>`<tr><td>${esc(o.industry!.sector)} · NAICS ${esc(o.industry!.code)}</td><td>${esc(value(o))}</td></tr>`).join('')}</tbody></table></details>`:''}
 ${section==='water'&&snapshot.node.id==='world'?`<details class="pulse-coverage pulse-source-review"><summary>Source review · global estimates & original records</summary><p>Verified from Fact.MR: 2025 base estimate $288.7B; 2026 outlook $304.3B. An outlook is not measured growth. No earlier matching observed value was verified in the public report.</p><a href="https://www.factmr.com/report/still-bottled-water-market" target="_blank" rel="noopener noreferrer">Read the publisher’s report ↗</a>${all.filter(o=>LEGACY_WATER_CAVEATS[o.metricId]).map(o=>`<p><strong>Original: ${esc(o.label)} · ${esc(o.value)} · ${esc(o.date)}</strong><br>${esc(LEGACY_WATER_CAVEATS[o.metricId])} ${source(o)}</p>`).join('')}</details>`:''}
 <details class="pulse-coverage pulse-sx__about" data-sx-about data-tech><summary>About this data · definitions, sources & ${rows.length} records</summary>
 ${[...latest,...rows.filter(o=>o.datasetId==='ACI:AUTORITRATTO'||o.datasetId==='CCIAA:STOCK-ATECO6')].map(o=>`<section class="pulse-sx__about-item" id="sx-about-${esc(o.id)}"><h3>${esc(sectorLabel(o))}</h3><p>${esc(metricMeaning(o))}</p><p class="pulse-sx__meta">${esc(value(o))} · ${esc(o.date)} · ${esc(o.status)} · ${source(o)}</p><p class="pulse-sx__meta">${esc(comparisonExplanation(o,all))}</p>${details(o,all)}</section>`).join('')}
 <section class="pulse-sx__about-item"><h3>Coverage & definitions</h3><p>${esc(p.meaning)}</p><p>${esc(missing)}</p><p>Source availability outside this catalog is not established by missing rows. Data are not live measurements. Forecasts, pooled ACS windows, vintage changes and suppressed cells are not comparable observed growth. Arrows show numerical movement, not whether a change is good or bad.</p>${section==='auto'?`<p>Italy: ACI Auto-Trend October 2026 PRA formalities (first registrations, ownership transfers net of minivolture, deregistrations) and Movimprese ATECO C29 vehicle manufacturers for Q1–Q3 2026. Autofficine, carrozzerie and gommisti are unavailable until verified class-level counts exist. <a href="https://aci.gov.it/attivita-e-progetti/studi-e-ricerche/auto-trend/" target="_blank" rel="noopener noreferrer">ACI Auto-Trend ↗</a> · <a href="https://www.infocamere.it/movimprese" target="_blank" rel="noopener noreferrer">Movimprese ↗</a></p><p>US: TxDMV county registration and title reports are not integrated. <a href="https://www.txdmv.gov/publications/vehicle-titles-and-registration-data" target="_blank" rel="noopener noreferrer">Registration source ↗</a></p>`:''}<a href="/pulse/api/v1/places/${encodeURIComponent(snapshot.node.id)}.json">Original geographic snapshot ↗</a>${all.some(o=>o.datasetId==='BMC_BOTTLED_WATER'||o.datasetId==='FACTMR_STILL_WATER')?'<p>Reviewed water records are included in this view and its CSV export. The original snapshot remains unchanged.</p>':''}</section>
 <details class="pulse-coverage"><summary>Data Explorer · ${rows.length} source records</summary><div class="pulse-catalog-table" role="region" tabindex="0" aria-label="Sector source records"><table><thead><tr><th>Indicator</th><th>Value / period</th><th>Source</th></tr></thead><tbody>${rows.slice(0,500).map(o=>`<tr data-geography="${esc(o.geographyId)}" data-observation-id="${esc(o.id)}"><td>${esc(sectorLabel(o))}<small>${esc(o.metricId)}</small></td><td>${esc(value(o))}<small>${esc(o.date)} · ${esc(o.status)}</small></td><td>${source(o)}${details(o,all)}</td></tr>`).join('')}</tbody></table></div>${rows.length>500?'<p>First 500 rows shown; all matching records remain in the API and CSV export.</p>':''}</details></details></div>`;
}
export function mountSectorIntelligence(root:HTMLElement,section:string,id:string,onRows:(rows:CatalogObservation[])=>void):()=>void {
 const host=root.querySelector<HTMLElement>('[data-sector-content]');if(!host)return()=>undefined;
 const key=`${id}|${section}`,view=views.get(key)??{period:'',benchmark:false};views.set(key,view);
 let renders=0,disposed=false,snapshot:SectorSnapshot|undefined,benchmark:SectorSnapshot|undefined,geoPeers:SectorSnapshot[]=[],disposeCharts:(()=>void)|undefined;
 const node=GEO_NODES.find(n=>n.id===id)!;
 // US Automotive national rows (BEA, CBP, FARS, FHWA) are published in places/US.json, not in the browser bundle.
 const canBenchmark=allowsUSBenchmark(node)&&(section==='auto'||sectorRows(getCatalogV1().observations,'US',section).length>0);
 const render=()=>{
  if(disposed||!snapshot)return;disposeCharts?.();
  host.innerHTML=renderSectorLocal(snapshot,section,view.period,geoPeers)+(canBenchmark?`<section class="pulse-sector-benchmark" data-benchmark-geography="US"><h2>United States benchmark</h2><p>National context only. Not ${esc(snapshot.node.name)} statistics. Periods and definitions may differ.</p><button class="pulse-filter-action" data-sector-benchmark>${view.benchmark?'Hide':'Show'} United States benchmark</button>${view.benchmark?(benchmark?`<div class="pulse-sx__tiles">${latestSectorObservations(sectorRows(benchmark.catalog,'US',section)).slice(0,4).map(o=>tile(o,benchmark!.catalog,'',benchmark!.providerCoverage)).join('')}</div>`:'<p data-benchmark-loading>Loading national records…</p>'):''}</section>`:'');
  // Animate the entrance once; later re-renders (peer data, period change) swap content without replaying it.
  if(renders++)host.querySelector('.pulse-sx')?.classList.add('is-settled');
  disposeCharts=mountPulseCharts(host);hydrateOpportunity(host);onRows(sectorRows(snapshot.catalog,id,section).filter(o=>!view.period||o.date===view.period));
 };
 const load=async()=>{try{snapshot=await loadSnapshot(id);render();
  // Wider areas for the share table: Italy in every view; the USA in Automotive only (state files are large).
  if(node.countryCode==='IT'||(node.countryCode==='US'&&section==='auto')){const ids=[node.parentId,node.parentId&&GEO_NODES.find(n=>n.id===node.parentId)?.parentId,node.countryCode].filter((v,i,a)=>!!v&&v!==id&&v!=='world'&&a.indexOf(v)===i) as string[];
   geoPeers=(await Promise.all(ids.map(gid=>loadSnapshot(gid).catch(()=>undefined)))).filter((s):s is SectorSnapshot=>!!s);render();}
  if(view.benchmark&&!benchmark){benchmark=await loadSnapshot('US');render();}}catch(error){console.error('[pulse] sector view failed',error);if(!disposed)host.innerHTML='<p role="status">The published snapshot could not be read. No other geography has been substituted.</p><button class="pulse-filter-action" data-sector-retry>Retry snapshot</button>';}};
 const change=(event:Event)=>{const field=event.target;if(field instanceof HTMLSelectElement&&field.matches('[data-sector-period]')){view.period=field.value;render();host.querySelector<HTMLSelectElement>('[data-sector-period]')?.focus({preventScroll:true});}};
 const click=(event:Event)=>{const target=event.target as Element;const serviceBtn=target.closest<HTMLButtonElement>('[data-service-list]');if(serviceBtn){openBusinessList(host,id,node.name,serviceBtn.dataset.serviceList!,serviceBtn.dataset.serviceLabel!);return;}const infoLink=target.closest<HTMLAnchorElement>('[data-sx-info]');if(infoLink){event.preventDefault();const entry=document.getElementById(decodeURIComponent(infoLink.hash.slice(1)));const drawer=host.querySelector<HTMLDetailsElement>('[data-sx-about]');if(drawer)drawer.open=true;entry?.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});entry?.classList.add('is-target');setTimeout(()=>entry?.classList.remove('is-target'),1600);}if(target.closest('[data-sector-latest]')){view.period='';render();host.querySelector<HTMLButtonElement>('[data-sector-latest]')?.focus({preventScroll:true});}if(target.closest('[data-sector-retry]'))void load();if(target.closest('[data-sector-benchmark]')){view.benchmark=!view.benchmark;render();if(view.benchmark&&!benchmark)void loadSnapshot('US').then(data=>{benchmark=data;render();}).catch(()=>{if(!disposed)host.querySelector('[data-benchmark-loading]')!.textContent='National snapshot unavailable; local geography is unchanged.';});}};
 host.addEventListener('change',change);host.addEventListener('click',click);void load();
 return()=>{disposed=true;disposeCharts?.();host.removeEventListener('change',change);host.removeEventListener('click',click);};
}
export function sectorRowsToCsv(rows:CatalogObservation[]):string {
 const keys=['id','geographyId','geoid','datasetId','metricId','label','value','unit','date','status','source','sourceUrl','publicationDate','retrievedAt'] as const;
 const quote=(v:unknown)=>`"${String(v??'').replace(/"/g,'""')}"`;
 return [keys.join(','),...rows.map(o=>keys.map(k=>quote(o[k])).join(','))].join('\n');
}
