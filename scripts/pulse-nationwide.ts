/** Bounded, resumable public-data expansion. Credentials never enter cache keys or evidence. */
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import type { CatalogObservation } from '../site-next/src/pulse/data-platform/schemas/metric';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = resolve(ROOT, 'site-next/src/data/pulse-nationwide');
export type Node = { id: string; geoid?: string; level: string; countryCode?: string; parentId: string | null };
export type Job = { id: string; provider: 'ACS1' | 'ACS5' | 'CBP' | 'TIGER'; url: string; year: number; scope: 'county' | 'state' | 'us'; industry?: string; publicationDate: string | null; publicationDateSource: string | null; ttlDays: number };
type Table = (string | null)[][];
type Quality = { geographyId: string; datasetId: string; observationPeriod: string; jobId: string; variable: string; raw: string | null; reason: string };
export type Batch = { observations: CatalogObservation[]; missing: Quality[]; outsideScope: string[]; returnedGeographies: string[] };
const metrics = {
  B01003_001E: ['Population (ACS 5-year estimate)', 'persons', 'Population'],
  B19013_001E: ['Median household income (ACS 5-year estimate)', 'USD, period-end-year prices', 'Income'],
  B25064_001E: ['Median monthly gross rent (ACS 5-year estimate)', 'USD / month, period-end-year prices', 'Housing'],
  B25001_001E: ['Housing units (ACS 5-year estimate)', 'housing units', 'Housing'],
} as const;
const cbp = { ESTAB: ['Employer establishments', 'establishments'], EMP: ['Employment during week of March 12', 'employees'], PAYANN: ['Annual payroll', 'USD thousands'] } as const;
const sectors: Record<string,string> = {'00':'All covered industries','44-45':'Retail trade','72':'Accommodation and food services'};
export function planJobs(): Job[] {
  const jobs: Job[] = [];
  for (const year of [2024, 2023, 2022]) {
    const url = new URL(`https://api.census.gov/data/${year}/acs/acs5`);
    url.searchParams.set('get', ['NAME', ...Object.keys(metrics).flatMap(k=>[k,k.replace(/E$/, 'M')])].join(','));
    url.searchParams.set('for','county:*'); url.searchParams.set('in','state:*');
    jobs.push({id:`acs5-${year}`,provider:'ACS5',url:String(url),year,scope:'county',publicationDate:year===2024?'2026-01-29':null,publicationDateSource:year===2024?'https://www.census.gov/programs-surveys/acs/news/data-releases/2024/release.html':null,ttlDays:30});
  }
  for (const year of [2023,2022]) for (const industry of year===2023 ? ['00','44-45','72'] : ['00']) for (const scope of ['county','state','us'] as const) {
    const url = new URL(`https://api.census.gov/data/${year}/cbp`);
    url.searchParams.set('get','NAME,NAICS2017,ESTAB,ESTAB_F,EMP,EMP_F,EMP_N,PAYANN,PAYANN_F,PAYANN_N');
    url.searchParams.set('for',`${scope}:*`); if(scope==='county')url.searchParams.set('in','state:*');
    url.searchParams.set('NAICS2017',industry); url.searchParams.set('EMPSZES','001');
    if(scope!=='county')url.searchParams.set('LFO','001');
    jobs.push({id:`cbp-${year}-${industry}-${scope}`,provider:'CBP',url:String(url),year,scope,industry,publicationDate:year===2023?'2025-06-26':'2024-06-27',publicationDateSource:`https://www.census.gov/newsroom/press-releases/${year+2}/${year===2023?'2023-':''}county-business-patterns.html`,ttlDays:30});
  }
  jobs.push(...[2025,2024,2023].map(acs1Job));
  return jobs;
}
/** Verified annual schema; ACS1 only covers eligible populations, never every county. */
export function acs1Job(year:number):Job {
  if(![2023,2024,2025].includes(year))throw new Error('Outside verified ACS1 batch scope');
  const url=new URL(`https://api.census.gov/data/${year}/acs/acs1`);
  url.searchParams.set('get',['NAME',...Object.keys(metrics).flatMap(k=>[k,k.replace(/E$/,'M')])].join(','));
  url.searchParams.set('for','county:*');url.searchParams.set('in','state:*');
  return {id:`acs1-${year}`,provider:'ACS1',url:String(url),year,scope:'county',publicationDate:null,publicationDateSource:null,ttlDays:30};
}
function tableOf(data: unknown): Table {
  if (!Array.isArray(data) || data.length<2 || !data.every(row=>Array.isArray(row)&&row.every(v=>v===null||typeof v==='string')) || !data[0].every((v:unknown)=>typeof v==='string') || data.some(row=>row.length!==data[0].length)) throw new Error('Invalid provider table');
  return data;
}
export function parseBatch(data: unknown, job: Job, nodes: readonly Node[], retrievedAt: string, sourceHash: string): Batch {
  const table=tableOf(data), header=table[0] as string[];
  const acs=job.provider==='ACS5'||job.provider==='ACS1', annual=job.provider==='ACS1';
  const required=acs?Object.keys(metrics):[...Object.keys(cbp),'NAICS2017','EMPSZES'];
  for(const key of [...required,job.scope==='us'?'us':'state',...(job.scope==='county'?['county']:[])])if(!header.includes(key))throw new Error('Missing provider column');
  const known=new Map(nodes.filter(n=>n.countryCode==='US').map(n=>[`${n.level}:${n.geoid}`,n]));
  const result:Batch={observations:[],missing:[],outsideScope:[],returnedGeographies:[]};
  const ids=new Set<string>();
  for(const values of table.slice(1)) {
    const row=Object.fromEntries(header.map((key,i)=>[key,values[i]]));
    if(job.scope!=='us' && !/^\d{2}$/.test(row.state??''))throw new Error('Invalid state FIPS');
    if(job.scope==='county' && !/^\d{3}$/.test(row.county??''))throw new Error('Invalid county FIPS');
    if(job.scope==='us' && row.us!=='1')throw new Error('Invalid national geography');
    const geoid=job.scope==='county'?row.state!+row.county!:job.scope==='state'?row.state!:'US';
    const node=job.scope==='us'?nodes.find(n=>n.id==='US'):known.get(`${job.scope==='county'?'admin2':'admin1'}:${geoid}`);
    if(!node){result.outsideScope.push(geoid);continue;}
    if(job.provider==='CBP' && (row.NAICS2017!==job.industry || row.EMPSZES!=='001' || (row.LFO!==undefined && row.LFO!=='001')))throw new Error('Provider dimensions do not match request');
    if(result.returnedGeographies.includes(node.id))throw new Error('Duplicate provider geography');
    result.returnedGeographies.push(node.id);
    const definitions=acs?metrics:cbp;
    for(const [variable,[label,unit]] of Object.entries(definitions)) {
      const raw=row[variable], flag=row[variable+'_F']??null;
      // Census sentinel values and disclosure flags are never converted into economic zeroes.
      if(raw===null || raw===undefined || !/^\d+(?:\.\d+)?$/.test(raw) || (flag!==null && flag!=='')){
        result.missing.push({geographyId:node.id,datasetId:job.provider,observationPeriod:job.provider==='ACS5'?`${job.year-4}–${job.year}`:String(job.year),jobId:job.id,variable,raw:raw??null,reason:flag?`Provider flag ${flag}`:'Missing, suppressed, or nonnumeric provider value'});continue;
      }
      const date=job.provider==='ACS5'?`${job.year-4}–${job.year}`:String(job.year);
      const metricId=acs?`${job.provider}:${variable}`:`CBP:NAICS2017:${job.industry}:${variable}:EMPSZES001:LFO001`;
      const id=annual?`ACS1:${geoid}:${variable}:${job.year}`:`${metricId}:${geoid}:${job.year}`;if(ids.has(id))throw new Error('Duplicate observation');ids.add(id);
      const moe=row[variable.replace(/E$/,'M')];
      result.observations.push({id,metricId,datasetId:acs?job.provider:'CBP',label:acs?(annual?label.replace('5-year','1-year'):label):`${label}: ${sectors[job.industry!]}`,value:raw,valueNumeric:Number(raw),geographyId:node.id,...(job.scope==='us'?{}:{geoid}),level:job.scope==='county'?'admin2':job.scope==='state'?'admin1':'country',sector:acs?Object.entries(metrics).find(([k])=>k===variable)![1][2]:sectors[job.industry!],date,year:job.year,unit,source:acs?(annual?'Census ACS 1-year':'Census ACS 5-year'):'Census County Business Patterns',sourceUrl:job.url.split('?')[0],status:acs?'estimate':'actual',statusBasis:acs?(annual?'Published ACS single-year survey estimate; population eligibility applies.':'Published ACS five-year survey estimate.'):'Published CBP employer-business statistic; disclosure avoidance applies.',note:acs?(annual?'Single-year ACS; population eligibility applies. Standard 2020 ACS1 was not published. Nominal dollars and source-year boundaries; income is not spending.':'Pooled five-year survey estimate; adjacent windows overlap. Income is not spending. Dollar basis and boundaries vary by release.'):'Employer businesses only; CBP industry exclusions apply. Workplace jobs, annual payroll: neither household income nor spending. Totals overlap sectors.',provenance:'official-census',cadence:acs?(annual?'year':'five-year'):'year',partial:false,comparisonEligible:false,publicationDate:job.publicationDate,retrievedAt,methodology:acs?(annual?'ACS1 Detailed Tables; MOE at 90% confidence':'ACS5 Detailed Tables; MOE at 90% confidence'):'CBP; NAICS2017; EMPSZES=001; LFO=001 where provided',qualityFlag:flag,...(acs?{marginOfError:moe&&/^\d+(?:\.\d+)?$/.test(moe)?Number(moe):null}:{}),...(acs?{}:{industry:{code:job.industry!,vintage:'2017',classification:'NAICS' as const,sector:sectors[job.industry!],dimensions:{EMPSZES:'001',LFO:'001'}}}),...(!acs?{noiseFlag:row[variable+'_N']??null}:{})});
    }
  }
  return result;
}
class StopRetry extends Error {}
export async function fetchPublic(url: string, options: { request?: typeof fetch; key?: string; delay?: (ms:number)=>Promise<void> } = {}): Promise<{ data: unknown; hash: string }> {
  const clean=new URL(url);
  if(!['api.census.gov','tigerweb.geo.census.gov'].includes(clean.hostname) || clean.protocol!=='https:' || clean.searchParams.has('key'))throw new Error('Untrusted provider URL');
  const authenticated=new URL(clean);if(clean.hostname==='api.census.gov'){if(!options.key)throw new Error('Census server credential unavailable');authenticated.searchParams.set('key',options.key);}
  const request=options.request??fetch, delay=options.delay??(ms=>new Promise(r=>setTimeout(r,ms)));
  for(let attempt=0;attempt<3;attempt++) {
    try {
      const response=await request(authenticated,{signal:AbortSignal.timeout(30000),redirect:'error'});
      if(response.status===429||response.status>=500){
        const retryAfter=response.headers.get('Retry-After');
        const retryMs=retryAfter ? /^\d+$/.test(retryAfter) ? Number(retryAfter)*1000 : Math.max(0,Date.parse(retryAfter)-Date.now()) : 1000*2**attempt;
        if(retryMs>60000)throw new StopRetry('Provider retry window exceeds batch budget');
        if(attempt<2){await delay(Number.isFinite(retryMs)?retryMs:1000*2**attempt);continue;}throw new StopRetry('Provider temporarily unavailable');
      }
      if(!response.ok)throw new StopRetry(`Provider HTTP ${response.status}`);
      const text=await response.text();
      // Neither error pages nor any accidental key echo may be persisted.
      if(options.key&&text.includes(options.key))throw new StopRetry('Unsafe provider response');
      let data:unknown;try{data=JSON.parse(text);}catch{throw new StopRetry('Invalid provider response');}
      if(!data||typeof data!=='object'||('error' in data))throw new StopRetry('Invalid provider response');
      return {data,hash:createHash('sha256').update(text).digest('hex')};
    }catch(error){if(error instanceof StopRetry||attempt===2)throw new Error('Provider request failed; cached batch retained');await delay(1000*2**attempt);}
  }
  throw new Error('Provider unavailable');
}
async function atomic(path:string,data:unknown){await mkdir(dirname(path),{recursive:true});await writeFile(path+'.tmp',JSON.stringify(data)+'\n');await rename(path+'.tmp',path);}
type Cache = { job:Job; retrievedAt:string; hash:string; data:unknown };
async function cachedJob(job:Job):Promise<Cache> {
  const path=resolve(OUT,`cache/${job.id}.json`);
  try{const cached:Cache=JSON.parse(await readFile(path,'utf8'));if(cached.job.url===job.url&&Date.now()-Date.parse(cached.retrievedAt)<job.ttlDays*86400000)return cached;}catch{}
  await new Promise(r=>setTimeout(r,400));
  const result=await fetchPublic(job.url,{key:process.env.CENSUS_API_KEY});
  const cache={job,retrievedAt:new Date().toISOString(),...result};
  await atomic(path,cache);return cache;
}
export async function runNationwide(maxBatches=100) {
  const nodes:Node[]=JSON.parse(await readFile(resolve(ROOT,'site-next/pulse/api/v1/hierarchy.json'),'utf8')).nodes;
  const jobs=planJobs();
  const legacy=JSON.parse(await readFile(resolve(ROOT,'site-next/src/data/pulse.json'),'utf8'));
  const immutablePilotIds=new Set<string>((legacy.geographicObservations??[]).map((row:CatalogObservation)=>row.id));
  const states=nodes.filter(n=>n.countryCode==='US'&&n.level==='admin1'&&n.geoid);
  for(const state of states){const url=new URL('https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/1/query');for(const [key,value] of Object.entries({where:`STATE='${state.geoid}'`,outFields:'GEOID,STATE,COUNTY,NAME',f:'geojson',outSR:'4326',geometryPrecision:'4',maxAllowableOffset:'0.01',resultRecordCount:'1000'}))url.searchParams.set(key,value);jobs.push({id:`boundary-${state.geoid}`,provider:'TIGER',url:String(url),year:2026,scope:'county',publicationDate:null,publicationDateSource:null,ttlDays:180});}
  let previous:{observations:CatalogObservation[]}={observations:[]};try{previous=JSON.parse(await readFile(resolve(OUT,'observations.json'),'utf8'));}catch{}
  const observations=new Map(previous.observations.map(row=>[row.id,row]));
  const checks:Record<string,unknown>={};let missing:Quality[]=[];
  try { const checkpoint=JSON.parse(await readFile(resolve(OUT,'checkpoint.json'),'utf8')); Object.assign(checks,checkpoint.checks??{});missing=(checkpoint.missing??[]).filter((item:Quality)=>Boolean(item.jobId)); } catch {}
  let boundaries:Record<string,unknown>={};
  try { boundaries=JSON.parse(await readFile(resolve(OUT,'boundaries.json'),'utf8')); } catch {}
  let attempted=0;
  for(const job of jobs){
    try {
      let cache:Cache;
      const existing=job.provider==='TIGER'?legacy.boundaries?.[job.id.slice(-2)]:null;
      if(existing){boundaries[job.id.slice(-2)]=existing;checks[job.id]={status:'retained-existing',url:job.url};continue;}
      if(attempted>=maxBatches){checks[job.id]={status:'pending',url:job.url};continue;}attempted++;
      cache=await cachedJob(job);
      if(job.provider==='TIGER'){
        const data=cache.data as {type?:string;features?:{properties?:{GEOID?:string;STATE?:string};geometry?:{type?:string}}[];exceededTransferLimit?:boolean};
        const expected=nodes.filter(n=>n.parentId===states.find(n=>n.geoid===job.id.slice(-2))?.id&&n.level==='admin2');
        if(data.type!=='FeatureCollection'||!data.features?.length||data.exceededTransferLimit||data.features.some(f=>f.properties?.STATE!==job.id.slice(-2)||!['Polygon','MultiPolygon'].includes(f.geometry?.type??''))||expected.some(n=>!data.features!.some(f=>f.properties?.GEOID===n.geoid)))throw new Error('Incomplete boundary batch');
        boundaries[job.id.slice(-2)]={...data,sourceUrl:job.url,retrievedAt:cache.retrievedAt,boundaryVintage:'2026 TIGERweb service (retrieval vintage; source release date unknown)',methodology:'Official TIGERweb; generalized display boundaries, not cadastral precision.'};
        checks[job.id]={status:'complete',url:job.url,count:data.features.length};
      }else {
        const batch=parseBatch(cache.data,job,nodes,cache.retrievedAt,cache.hash);
        for(const row of batch.observations){if(immutablePilotIds.has(row.id))continue;const prior=observations.get(row.id);if(prior?.revisions)row.revisions=prior.revisions;if(prior&&prior.value!==row.value){row.revisions=[...(prior.revisions??[]),{valueNumeric:prior.valueNumeric!,publicationDate:prior.publicationDate,retrievedAt:prior.retrievedAt,sourceHash:prior.sourceHash}];}observations.set(row.id,row);}
        missing=missing.filter(item=>item.jobId!==job.id);missing.push(...batch.missing);
        checks[job.id]={status:'complete',url:job.url,retrievedAt:cache.retrievedAt,sourceHash:cache.hash,publicationDate:job.publicationDate,publicationDateSource:job.publicationDateSource,observations:batch.observations.length,geographies:batch.returnedGeographies.length,missing:batch.missing.length,outsideScope:[...new Set(batch.outsideScope)]};
      }
      if(job.provider!=='TIGER')await atomic(resolve(OUT,'observations.json'),{observations:[...observations.values()]});
      else await atomic(resolve(OUT,'boundaries.json'),boundaries);
      console.log(`[nationwide] ${job.id}: complete`);
    }catch{checks[job.id]={status:'unavailable',url:job.url,message:'Provider batch invalid or unavailable; previous observations retained.'};console.log(`[nationwide] ${job.id}: unavailable; prior cache retained`);}
    await atomic(resolve(OUT,'checkpoint.json'),{updatedAt:new Date().toISOString(),checks});
  }
  await atomic(resolve(OUT,'observations.json'),{observations:[...observations.values()]});
  await atomic(resolve(OUT,'boundaries.json'),boundaries);
  await atomic(resolve(OUT,'checkpoint.json'),{updatedAt:new Date().toISOString(),checks,missing});
  const unavailable=Object.values(checks).filter(value=>(value as {status:string}).status==='unavailable').length;
  const pending=Object.values(checks).filter(value=>(value as {status:string}).status==='pending').length;
  console.log(`[nationwide] ${observations.size} observations; ${Object.keys(boundaries).length} state boundary bundles; ${unavailable} unavailable batches; ${pending} pending batches`);
  return {unavailable,pending};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))runNationwide(Number(process.env.PULSE_MAX_BATCHES??100)).then(result=>{if(result.unavailable)process.exitCode=1;}).catch(()=>{console.error('[nationwide] stopped; checkpoints retained');process.exitCode=1;});
