/** Reusable, read-only county coverage. Absence never proves provider unavailability. */
import type {CatalogObservation} from '../../pulse/data-platform/schemas/metric';
import {exactSeries,isNumericObservation,observationChange,observationOrder} from './financial-model';
import {chartHistory} from './chart-history';
type Cell={metricId:string;latestPublishedPeriod:string;latestAvailablePeriod?:string|null;availability:string;flag:string|number|null;datasetId?:string};
const esc=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
function limitation(dataset:string):string {
 if(dataset.startsWith('BEA_'))return dataset==='BEA_CAEMP25N'?'Archived employment ends in 2022; not current jobs. Earlier official history before the stored range is not imported.':'Bounded nationwide history; earlier official history before the stored range is not imported.';
 if(dataset==='ACS1')return 'Single-year estimates for eligible populations (generally 65,000+); 2023–2025 attempted nationwide. Earlier pilot history remains separate. Standard 2020 ACS1 was not released.';
 if(['CAINC1','CAGDP1','CAEMP25N','Census:QWI','Census:Economic Census'].includes(dataset))return 'Legacy Hidalgo pilot scope/history; not a nationwide ingestion contract.';
 if(dataset==='ACS5')return 'Five-year estimates overlap. Coverage is not the same as annual ACS1.';
 if(dataset==='CBP')return 'Employer businesses, selected NAICS 2017 sectors and 2022/2023 only; not all industries/history.';
 if(dataset==='BFS_COUNTY')return 'Annual applications 2005–2025; not births or confirmed openings.';
 if(dataset==='BPS_MONTHLY')return 'January–September 2026 current-month authorizations cached; not completed construction or a full history.';
 if(dataset==='QWI')return 'Total-industry history 2024-Q4–2025-Q3 attempted across states in addition to the recent release; sector histories remain limited. Disclosure and release coverage vary by state.';
 return 'Provider completeness not established from the local snapshot alone.';
}
export interface CountyIndicatorCoverage {
 geoid:string;datasetId:string;metricId:string;label:string;unit:string;source:string;sourceUrl:string;naics:string|null;vintage:string|null;
 records:number;numericRecords:number;firstPeriod:string|null;latestPeriod:string|null;latestProviderPeriod:string|null;availability:string;qualityFlag:string|number|null;
 historyGaps:number;connectedPairs:number;changeComparable:boolean;comparisonReason:string;officialSourceRecords:number;attributedRecords:number;limitation:string;
}
export function countyCoverage(rows:CatalogObservation[],cells:Cell[]=[]){
 const groups=new Map<string,CatalogObservation[]>();
 for(const r of rows){const key=JSON.stringify([r.datasetId,r.metricId,r.unit,r.methodology??null,r.industry?.vintage??null]);groups.set(key,[...(groups.get(key)??[]),r]);}
 const indicators=[...groups.values()].map<CountyIndicatorCoverage>(group=>{
   const anchor=group.slice().sort((a,b)=>observationOrder(b)-observationOrder(a))[0],series=exactSeries(group,anchor),last=series.at(-1),first=series[0];
   const cell=cells.find(c=>c.metricId===anchor.metricId),change=last?observationChange(last,group):undefined,plot=chartHistory(series);
   return {geoid:anchor.geoid??'unknown',datasetId:anchor.datasetId,metricId:anchor.metricId,label:anchor.label,unit:anchor.unit,source:anchor.source,sourceUrl:anchor.sourceUrl,naics:anchor.industry?.code??null,vintage:anchor.industry?.vintage??null,records:group.length,numericRecords:series.length,firstPeriod:first?.date??null,latestPeriod:last?.date??null,latestProviderPeriod:cell?.latestPublishedPeriod??null,availability:cell?.availability??(last?'available':'unknown'),qualityFlag:cell?.flag??null,historyGaps:plot.gaps,connectedPairs:plot.connectedPairs,changeComparable:change?.percent!==null&&change?.percent!==undefined,comparisonReason:change?.reason??'No numeric history',officialSourceRecords:group.filter(r=>r.provenance==='official-bea'||r.provenance==='official-census').length,attributedRecords:group.filter(r=>r.provenance==='repository-attributed').length,limitation:limitation(anchor.datasetId)};
 });
 for(const cell of cells)if(!indicators.some(i=>i.metricId===cell.metricId))indicators.push({geoid:rows[0]?.geoid??'unknown',datasetId:cell.datasetId??'unknown',metricId:cell.metricId,label:cell.metricId,unit:'unknown',source:cell.datasetId??'unknown',sourceUrl:'',naics:null,vintage:null,records:0,numericRecords:0,firstPeriod:null,latestPeriod:null,latestProviderPeriod:cell.latestPublishedPeriod,availability:cell.availability,qualityFlag:cell.flag,historyGaps:0,connectedPairs:0,changeComparable:false,comparisonReason:'No numeric observation; provider coverage state retained',officialSourceRecords:0,attributedRecords:0,limitation:cell.availability==='available'?'Coverage claims availability but no numeric row is indexed; investigate ingestion/indexing.':'Explicit provider missing/suppressed/unavailable state; no zero inferred.'});
 return {records:rows.length,officialSourceRecords:rows.filter(r=>r.provenance.startsWith('official-')).length,attributedRecords:rows.filter(r=>r.provenance==='repository-attributed').length,indicators};
}
export function renderCountyCoverage(rows:CatalogObservation[],cells:Cell[]):string {
 const c=countyCoverage(rows,cells);
 return `<details class="pulse-coverage pulse-county-coverage"><summary>Coverage & history · ${c.indicators.filter(i=>i.numericRecords>0).length} stored series · GEOID ${esc(rows[0]?.geoid??'unknown')}</summary><p>${c.records} records: ${c.officialSourceRecords} carry official-source provenance; ${c.attributedRecords} are repository-attributed. Provenance is not a claim that every cell was independently checked. Duplicate pilot and release-specific series are retained separately.</p><p>Missing history can reflect ingestion scope, not provider absence. ACS1 2023–2025 is attempted for all eligible counties; absent counties may be below population thresholds or have an ingestion failure. Check provider status before assuming eligibility. A county with no source coverage entry has unknown provider availability, not a confirmed unsupported metric.</p><div class="pulse-catalog-table" role="region" tabindex="0" aria-label="County indicator coverage"><table><thead><tr><th>Indicator / provider</th><th>Stored periods</th><th>Source coverage</th><th>Comparability / history</th></tr></thead><tbody>${c.indicators.map(i=>`<tr><td><strong>${esc(i.label)}</strong><small>${esc(i.datasetId)} · ${esc(i.metricId)}${i.naics?` · NAICS ${esc(i.naics)} (${esc(i.vintage??'unknown vintage')})`:''}</small></td><td>${esc(i.firstPeriod??'No numeric record')} → ${esc(i.latestPeriod??'none')}<small>${i.numericRecords} numeric records · ${esc(i.unit)}</small></td><td>${esc(i.availability)}<small>Latest provider period: ${esc(i.latestProviderPeriod??'unknown')}${i.qualityFlag!==null?` · flag ${esc(String(i.qualityFlag))}`:''}</small></td><td>${i.changeComparable?'Change comparable':'Percentage change not approved'}<small>${i.historyGaps} gaps within stored range · ${i.connectedPairs} consecutive plotting pairs. ${esc(i.limitation)}</small><details><summary>Comparison reason</summary>${esc(i.comparisonReason)}</details></td></tr>`).join('')}</tbody></table></div></details>`;
}
