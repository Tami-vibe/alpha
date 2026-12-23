/** Validation helpers for Pulse metric records — adapted from pulse.ts field requirements. */
import type { PulseMetricRecord } from '../schemas/metric';

const REQUIRED: (keyof PulseMetricRecord)[] = [
  'id', 'label', 'value', 'source', 'sourceUrl', 'period', 'lastUpdated', 'status',
];

export type ValidationIssue = { id: string; field: string; message: string };

export function validateMetric(record: PulseMetricRecord): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  for (const field of REQUIRED) {
    const value = record[field];
    if (value === undefined || value === null || value === '') {
      issues.push({ id: record.id || '(missing-id)', field, message: `${field} is required` });
    }
  }
  if (record.sourceUrl && !/^https:\/\//i.test(record.sourceUrl)) {
    issues.push({ id: record.id, field: 'sourceUrl', message: 'sourceUrl must be https' });
  }
  return issues;
}

export function validateDataset(records: PulseMetricRecord[]): ValidationIssue[] {
  const seen = new Set<string>();
  const issues: ValidationIssue[] = [];
  for (const record of records) {
    if (seen.has(record.id)) issues.push({ id: record.id, field: 'id', message: 'duplicate id' });
    seen.add(record.id);
    issues.push(...validateMetric(record));
  }
  return issues;
}

/** Bounded Eurostat GDP contract, adapted from this module’s source validators. */
import {normalizeObservation,type CatalogObservation} from '../schemas/metric';
type Download={path:string;sourceUrl:string;retrievedAt:string;checkedAt:string;hash:string;etag:string|null;lastModified:string|null;tag:string;httpStatus:number|null};
import {observationChange} from '../../../pages/pulse/financial-model';
export const TARGETS=[
 {dataset:'nama_10r_2gdp',nuts:'ITC4',label:'Lombardia',geographyId:'IT-REG-03',geoid:'03',level:'admin1'},
 {dataset:'nama_10r_3gdp',nuts:'ITC42',label:'Como',geographyId:'IT-PROV-013',geoid:'013',level:'admin2'},
] as const;
export const LICENSE={id:'Eurostat reuse policy',url:'https://ec.europa.eu/eurostat/help/copyright-notice',attribution:'Source: Eurostat, regional economic accounts (ESA 2010).',redistribution:'permitted' as const};
const correspondence='https://eur-lex.europa.eu/eli/reg/2003/1059/2024-01-01/eng';
export function sourceUrl(target:typeof TARGETS[number]){
 return `https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${target.dataset}?lang=EN&geo=${target.nuts}&unit=MIO_EUR&sinceTimePeriod=2022&untilTimePeriod=2023`;
}
type Dimension={category:{index:Record<string,number>;label:Record<string,string>}};
export type EurostatResponse={version:string;class:string;source:string;label:string;updated:string;id:string[];size:number[];value:Record<string,number>;status?:Record<string,string>;dimension:Record<string,Dimension>;extension:{id:string;annotation?:{type:string;title?:string}[]}};
export function parseGDP(raw:EurostatResponse,target:typeof TARGETS[number],evidence:Pick<Download,'sourceUrl'|'hash'|'retrievedAt'>):CatalogObservation[]{
 const fail=()=>{throw new Error('Eurostat response does not match the bounded GDP contract');};
 if(raw.version!=='2.0'||raw.class!=='dataset'||raw.source!=='ESTAT'||raw.extension?.id!==target.dataset.toUpperCase()||JSON.stringify(raw.id)!==JSON.stringify(['freq','unit','geo','time'])||JSON.stringify(raw.size)!=='[1,1,1,2]'||!Number.isFinite(Date.parse(raw.updated))||evidence.sourceUrl!==sourceUrl(target))return fail();
 const keys=(d:string)=>Object.keys(raw.dimension[d]?.category.index??{});
 if(keys('freq').join()!=='A'||keys('unit').join()!=='MIO_EUR'||keys('geo').join()!==target.nuts||raw.dimension.geo.category.label[target.nuts]!==target.label||keys('time').sort().join()!=='2022,2023')return fail();
 const times=Object.entries(raw.dimension.time.category.index).sort((a,b)=>a[1]-b[1]);
 if(times.some(([,index],i)=>index!==i)||Object.keys(raw.value).sort().join()!=='0,1'||Object.values(raw.value).some(v=>!Number.isFinite(v)||v<0))return fail();
 const rows=times.map(([date,index]):CatalogObservation=>{
  const flag=raw.status?.[String(index)]??null;
  // Fail closed: break, confidential, provisional and unfamiliar flags are not approved growth.
  const eligible=flag===null;
  const value=raw.value[String(index)];
  return normalizeObservation({id:`EUROSTAT:${target.dataset}:${target.nuts}:A:MIO_EUR:${date}`,metricId:`EUROSTAT:${target.dataset}:A:MIO_EUR`,datasetId:target.dataset,label:'GDP at current market prices',value:String(value),valueNumeric:value,
   geographyId:target.geographyId,geoid:target.geoid,level:target.level,sector:'Economic output',date,year:Number(date),unit:'EUR millions',originalUnit:'MIO_EUR',currency:'EUR',priceBasis:'current-prices',
   source:'Eurostat',sourceUrl:evidence.sourceUrl,sourceHash:evidence.hash,retrievedAt:evidence.retrievedAt,license:LICENSE,providerSeriesId:`${target.dataset}/A.MIO_EUR.${target.nuts}`,providerUpdatedAt:raw.updated,
   publicationDate:null,publicationDateSource:null,releaseId:`Eurostat:${target.dataset}:${raw.updated}`,provenance:'official-eurostat',cadence:'year',status:'estimate',statusBasis:'Published ESA 2010 regional accounts estimate; dataset update time is not a separately verified publication date.',partial:false,qualityFlag:flag,suppressionStatus:flag?.includes('c')?'suppressed':'not-suppressed',comparisonEligible:eligible,
   boundaryVintage:'NUTS 2024',statisticalGeography:{scheme:'NUTS',code:target.nuts,vintage:'2024',correspondenceUrl:correspondence},
   statisticalDefinition:'GDP at market prices, total regional production, current euros, annual calendar year; ESA 2010.',methodology:'ESA 2010 regional accounts; current market prices; NUTS 2024; annual calendar years.',
   note:`Value produced by the ${target.level==='admin2'?'province':'region'} in a year, including price changes. Not household spending or municipal GDP. Bounded 2022–2023 history: 2023 is the latest stored year, not a claim about the provider’s latest available year. https://ec.europa.eu/eurostat/cache/metadata/en/reg_eco10_esms.htm`,
  });
 });
 // Approve only after both records passed the same exact response contract.
 if(rows.every(r=>r.comparisonEligible)&&observationChange(rows[1],rows).delta===null)throw new Error('GDP periods failed the shared comparison rules');
 return rows;
}

/** Extend the pilot JSON-stat contract to bounded Italy-only annual history grids. */
export type GDPMapping={geographyId:string;geoid:string;level:CatalogObservation['level'];nuts:string;correspondenceUrl:string};
export function parseGDPHistory(raw:EurostatResponse,dataset:'nama_10r_2gdp'|'nama_10r_3gdp'|'nama_10_gdp',mappings:Record<string,GDPMapping>,evidence:Pick<Download,'sourceUrl'|'hash'|'retrievedAt'>){
 const national=dataset==='nama_10_gdp',unit=national?'CP_MEUR':'MIO_EUR',dimensions=national?['freq','unit','na_item','geo','time']:['freq','unit','geo','time'];
 const fail=(message:string):never=>{throw new Error(`GDP history contract: ${message}`);};
 const url=new URL(evidence.sourceUrl);
 if(url.origin!=='https://ec.europa.eu'||url.pathname!==`/eurostat/api/dissemination/statistics/1.0/data/${dataset}`||url.username||url.password||url.searchParams.get('unit')!==unit||url.searchParams.get('freq')!=='A'||(national&&url.searchParams.get('na_item')!=='B1GQ'))fail('unexpected source URL');
 if(raw.class!=='dataset'||raw.version!=='2.0'||raw.source!=='ESTAT'||raw.extension.id!==dataset.toUpperCase()||JSON.stringify(raw.id)!==JSON.stringify(dimensions)||raw.size.length!==dimensions.length||!Number.isFinite(Date.parse(raw.updated)))fail('schema or dataset');
 const keys=(dimension:string)=>Object.entries(raw.dimension[dimension]?.category.index??{}).sort((a,b)=>a[1]-b[1]).map(([key,index],i)=>{if(index!==i)fail('non-dense dimension index');return key;});
 const geos=keys('geo'),periods=keys('time'),requested=[...url.searchParams.getAll('geo')].sort();
 if(keys('freq').join()!=='A'||keys('unit').join()!==unit||(national&&keys('na_item').join()!=='B1GQ')||JSON.stringify([...geos].sort())!==JSON.stringify(requested)||geos.some(g=>!mappings[g])||periods.some(p=>!/^\d{4}$/.test(p)||Number(p)<1970||Number(p)>2026))fail('geography, frequency, unit or period');
 if(raw.size.some((size,i)=>size!==keys(dimensions[i]).length)||raw.size.reduce((a,b)=>a*b,1)>5000)fail('grid exceeds the Italy-only request bound');
 const count=raw.size.reduce((a,b)=>a*b,1),rows:CatalogObservation[]=[],availability:Record<string,{firstPeriod:string|null;latestNumericPeriod:string|null;latestTablePeriod:string;numericCount:number;missingPeriods:string[]}>={};
 for(const geo of geos)availability[geo]={firstPeriod:null,latestNumericPeriod:null,latestTablePeriod:periods.at(-1)!,numericCount:0,missingPeriods:[]};
 for(const [position,numeric] of Object.entries(raw.value))if(!/^\d+$/.test(position)||Number(position)>=count||!Number.isFinite(numeric)||numeric<0)fail('invalid numeric cell');
 for(const [geoIndex,geo] of geos.entries())for(const [timeIndex,date] of periods.entries()){
  const index=geoIndex*periods.length+timeIndex,value=raw.value[String(index)],flag=raw.status?.[String(index)]??null,map=mappings[geo];
  if(value===undefined){availability[geo].missingPeriods.push(date);continue;}
  const suppressed=!!flag&&/[c:]/.test(flag),forecast=!!flag&&flag.includes('f');
  const estimated=!national||!!flag&&/[ep]/.test(flag),status=forecast?'forecast':estimated?'estimate':'actual';
  const statDefinition=national?'GDP at market prices, total national production, current euros, annual calendar year; ESA 2010.':'GDP at market prices, total regional production, current euros, annual calendar year; ESA 2010.';
  const row=normalizeObservation({id:`EUROSTAT:${dataset}:${geo}:A:${unit}:${date}`,metricId:`EUROSTAT:${dataset}:A:${unit}`,datasetId:dataset,label:'GDP at current market prices',value:String(value),valueNumeric:value,geographyId:map.geographyId,geoid:map.geoid,level:map.level,sector:'Economic output',date,year:Number(date),unit:'EUR millions',originalUnit:unit,currency:'EUR',priceBasis:'current-prices',source:'Eurostat',sourceUrl:evidence.sourceUrl,sourceHash:evidence.hash,retrievedAt:evidence.retrievedAt,license:LICENSE,providerSeriesId:`${dataset}/A.${unit}.${national?'B1GQ.':''}${geo}`,providerUpdatedAt:raw.updated,publicationDate:null,publicationDateSource:null,releaseId:`Eurostat:${dataset}:${raw.updated}`,provenance:'official-eurostat',cadence:'year',status,statusBasis:national?'Published ESA 2010 national accounts observation; source flags retained.':'Published ESA 2010 regional accounts estimate; dataset update time is not a separately verified publication date.',partial:false,qualityFlag:flag,suppressionStatus:suppressed?'suppressed':'not-suppressed',comparisonEligible:flag===null,boundaryVintage:national?'IT national territory':'NUTS 2024',...(national?{}:{statisticalGeography:{scheme:'NUTS' as const,code:geo,vintage:'2024',correspondenceUrl:correspondence}}),statisticalDefinition:statDefinition,methodology:national?'ESA 2010 national accounts; current market prices; annual calendar years.':'ESA 2010 regional accounts; current market prices; NUTS 2024; annual calendar years.',note:`Value produced in this exact ${national?'country':'NUTS 2024 area'} during the stated year, including price changes. Not household spending, inflation-adjusted growth or municipal GDP. Missing source periods are not interpolated. Dataset updated ${raw.updated}; a separate publication date is unknown.`});
  rows.push(row);
  if(!suppressed&&!forecast){const a=availability[geo];a.firstPeriod??=date;a.latestNumericPeriod=date;a.numericCount++;}
 }
 return {observations:rows,availability,updated:raw.updated};
}
