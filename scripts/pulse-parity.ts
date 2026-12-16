/** Bounded county parity: cached BEA history + four ACS jobs + one QWI history request per state.
 * Never replaces an existing economic record. Checkpoints resume completed batches without traffic.
 */
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {acs1Job,parseBatch,planJobs,fetchPublic,type Job} from './pulse-nationwide';
import {atomicJson,download,mapBounded,sha256,ROOT,BUSINESS,type SourceNode,type Download} from './pulse-business/support';
import {decodeOfficial,parseBea,parseQwi,parseQwiVersion} from './pulse-business/adapters';
import type {Manifest,BatchCheck} from './pulse-business/run';
import type {CatalogObservation} from '../site-next/src/pulse/data-platform/schemas/metric';
import {scanCatalog} from '../site-next/src/pulse/data-platform/ingestion/catalog-reader';
const OUT=resolve(ROOT,'site-next/src/data/pulse-nationwide');
type Check={status:'PASS'|'PARTIAL'|'UNAVAILABLE';added:number;sourceUrl:string;sourceHash?:string;periods:string[];returnedGeographies?:number;outsideScope?:string[];message?:string};
type Checkpoint={updatedAt:string;checks:Record<string,Check>;batchLimit:number;attempted:number};
const json=async<T>(path:string):Promise<T>=>JSON.parse(await readFile(path,'utf8'));
export function parityAcsJobs():Job[]{
 const acs5={...planJobs().find(j=>j.id==='acs5-2023')!,id:'acs5-2022',year:2022,publicationDate:null,publicationDateSource:null};acs5.url=acs5.url.replace('/2023/','/2022/');
 return [acs1Job(2025),acs1Job(2024),acs1Job(2023),acs5];
}
export function appendNewRows(previous:CatalogObservation[],incoming:CatalogObservation[],publishedIds:ReadonlySet<string>){
 const byId=new Map(previous.map(r=>[r.id,r]));let added=0;
 for(const row of incoming){if(byId.has(row.id)||publishedIds.has(row.id))continue;byId.set(row.id,row);added++;}
 return {observations:[...byId.values()],added};
}
export async function runParity(maxBatches=60){
 if(!Number.isInteger(maxBatches)||maxBatches<0||maxBatches>60)throw new Error('Parity budget must be 0–60');
 const nodes=(await json<{nodes:SourceNode[]}>(resolve(ROOT,'site-next/pulse/api/v1/hierarchy.json'))).nodes;
 const existingIds=new Set<string>();scanCatalog(resolve(ROOT,'site-next/pulse/api/v1/catalog.json'),r=>existingIds.add(r.id));
 const checkpointPath=resolve(OUT,'parity-checkpoint.json');let checks:Record<string,Check>={};try{checks=(await json<Checkpoint>(checkpointPath)).checks;}catch{}
 let attempted=0;let saveChain=Promise.resolve();
 const save=()=>{saveChain=saveChain.then(()=>atomicJson(checkpointPath,{updatedAt:new Date().toISOString(),checks,batchLimit:maxBatches,attempted}));return saveChain;};
 const reserve=(id:string)=>{if(checks[id]?.status==='PASS')return false;if(attempted>=maxBatches)return false;attempted++;return true;};
 let nationwide=await json<{observations:CatalogObservation[]}>(resolve(OUT,'observations.json'));
 const nationwideCheckpoint=await json<{checks:Record<string,unknown>;missing:unknown[]}>(resolve(OUT,'checkpoint.json'));
 for(const job of parityAcsJobs()){
  if(!reserve(job.id))continue;
  try{
   const path=resolve(OUT,`cache/${job.id}.json`);let cache:{job:Job;data:unknown;retrievedAt:string;hash:string}|undefined;
   try{const prior=await json<typeof cache>(path);if(prior?.job.url===job.url)cache=prior;}catch{}
   if(!cache){const source=await fetchPublic(job.url,{key:process.env.CENSUS_API_KEY});cache={job,...source,retrievedAt:new Date().toISOString()};await atomicJson(path,cache);}
   const batch=parseBatch(cache.data,job,nodes,cache.retrievedAt,cache.hash),next=appendNewRows(nationwide.observations,batch.observations,existingIds);nationwide={observations:next.observations};
   if(!batch.returnedGeographies.length)throw new Error('No verified source geography');
   await atomicJson(resolve(OUT,'observations.json'),nationwide);
   nationwideCheckpoint.checks[job.id]={status:'complete',url:job.url,retrievedAt:cache.retrievedAt,sourceHash:cache.hash,publicationDate:job.publicationDate,observations:batch.observations.length,geographies:batch.returnedGeographies.length,missing:batch.missing.length,outsideScope:batch.outsideScope};
   nationwideCheckpoint.missing=[...nationwideCheckpoint.missing.filter(m=>(m as {jobId?:string}).jobId!==job.id),...batch.missing];
   await atomicJson(resolve(OUT,'checkpoint.json'),nationwideCheckpoint);
   checks[job.id]={status:'PASS',added:next.added,sourceUrl:job.url,sourceHash:cache.hash,periods:[job.provider==='ACS5'?`${job.year-4}–${job.year}`:String(job.year)],returnedGeographies:batch.returnedGeographies.length,outsideScope:batch.outsideScope};
  }catch{checks[job.id]={status:'UNAVAILABLE',added:0,sourceUrl:job.url,periods:[String(job.year)],message:'Provider batch failed validation/request; original rows retained. ACS1 absence is not zero or universal county eligibility.'};}
  await save();console.log(`[parity] ${job.id}: ${checks[job.id].status}, added ${checks[job.id].added}`);
 }
 const manifest=await json<Manifest>(resolve(BUSINESS,'manifest.json'));
 let manifestSaves=Promise.resolve();
 const saveManifest=()=>{manifestSaves=manifestSaves.then(()=>atomicJson(resolve(BUSINESS,'manifest.json'),manifest));return manifestSaves;};
 for(const table of ['CAGDP1','CAINC1','CAEMP25N']){
  const id=`bea-${table.toLowerCase()}`,key=`${id}-history-2015`;
  if(!reserve(key))continue;
  try{
   const prior=manifest.checks[id];if(!prior?.path||!prior.source)throw new Error('Verified archive absent');
   if(sha256(await readFile(prior.source.path))!==prior.source.hash)throw new Error('Source digest mismatch');
   const batch=parseBea(decodeOfficial('bea',prior.source.path,table,2015),table,nodes,prior.source);
   if(batch.geographies.length)throw new Error('Historical geography changes require explicit directory review');
   const shard=await json<{observations:CatalogObservation[];missing:unknown[];metadata:Record<string,unknown>;source:Download}>(resolve(BUSINESS,prior.path));
   const next=appendNewRows(shard.observations,batch.observations,new Set());
   const value={...shard,observations:next.observations,missing:[...shard.missing,...batch.missing.filter(m=>m.period<'2020')],metadata:{...shard.metadata,historyStart:'2015',historyScope:'2015 onward; exact source GEOIDs, no boundary allocation'}};
   await atomicJson(resolve(BUSINESS,prior.path),value);prior.shardHash=sha256(await readFile(resolve(BUSINESS,prior.path)));prior.observations=next.observations.length;prior.metadata=value.metadata;
   await saveManifest();
   checks[key]={status:'PASS',added:next.added,sourceUrl:prior.source.sourceUrl,sourceHash:prior.source.hash,periods:[...new Set(next.observations.map(r=>r.date))].sort()};
  }catch{checks[key]={status:'UNAVAILABLE',added:0,sourceUrl:`https://apps.bea.gov/regional/zip/${table}.zip`,periods:['2015–2019'],message:'Cached history validation failed; retained original shard.'};}
  await save();console.log(`[parity] ${key}: ${checks[key].status}, added ${checks[key].added}`);
 }
 const states=nodes.filter(n=>n.countryCode==='US'&&n.level==='admin1'&&n.geoid&&Number(n.geoid)<=56);
 await mapBounded(states,2,async state=>{
  const postal=state.id.slice(3).toLowerCase(),id=`qwi-${postal}-history-2024q4`,url=new URL('https://api.census.gov/data/timeseries/qwi/sa');
  if(!reserve(id))return;
  try{
   const versionPath=resolve(BUSINESS,`cache/qwi-version-${postal}.bin`),versionMeta=await json<Download>(versionPath+'.json');
   const versionBytes=await readFile(versionPath);if(sha256(versionBytes)!==versionMeta.hash)throw new Error('State schema checksum failed');
   const version=parseQwiVersion(versionBytes.toString('utf8'));
   if(version.end<'2024-Q4') {
    checks[id]={status:'UNAVAILABLE',added:0,sourceUrl:versionMeta.sourceUrl,periods:['2024-Q4–2025-Q3'],message:`Official state release ends ${version.end}; requested history window is unpublished in this endpoint. No request or county substitution needed.`};
    await save();console.log(`[parity] ${id}: UNAVAILABLE; state release ends ${version.end}`);return;
   }
   for(const[k,v]of Object.entries({get:'Emp,HirA,Sep,EarnS,sEmp,sHirA,sSep,sEarnS,industry',for:'county:*',in:`state:${state.geoid}`,sex:'0',agegrp:'A00',ownercode:'A00',seasonadj:'U',firmage:'0',firmsize:'0',industry:'00',time:'from 2024-Q4 to 2025-Q3'}))url.searchParams.set(k,v);
   const source=await download(id,String(url),`${version.build}:history-2024Q4-2025Q3`);
   const batch=parseQwi(await json(source.path),state,version,nodes,source,'total');
   if(batch.observations.some(r=>r.date<'2024-Q4'||r.date>'2025-Q3'))throw new Error('History period outside request');
   if(batch.geographies.length)throw new Error('Unreviewed historical geography');
   let previous:{observations:CatalogObservation[]}={observations:[]};try{previous=await json(resolve(BUSINESS,`shards/${id}.json`));}catch{}
   const next=appendNewRows(previous.observations,batch.observations,existingIds);
   const path=`shards/${id}.json`,value={...batch,observations:next.observations,source,metadata:{...batch.metadata,historyStart:'2024-Q4',historyEnd:'2025-Q3',coverageEnd:version.end}};
   await atomicJson(resolve(BUSINESS,path),value);
   const check:BatchCheck={provider:'QWI',status:'complete',path,shardHash:sha256(await readFile(resolve(BUSINESS,path))),observations:next.observations.length,missing:batch.missing.length,source,metadata:value.metadata};manifest.checks[id]=check;
   await saveManifest();
   checks[id]={status:'PASS',added:next.added,sourceUrl:source.sourceUrl,sourceHash:source.hash,periods:['2024-Q4','2025-Q1','2025-Q2','2025-Q3'],returnedGeographies:new Set(batch.observations.map(r=>r.geographyId)).size};
  }catch{checks[id]={status:'UNAVAILABLE',added:0,sourceUrl:String(url),periods:['2024-Q4–2025-Q3'],message:'State history request/schema failed; no county substitution. Prior records retained.'};}
  await save();console.log(`[parity] ${id}: ${checks[id].status}, added ${checks[id].added}`);
 });
 await atomicJson(resolve(BUSINESS,'manifest.json'),manifest);await save();
 console.log(JSON.stringify({attempted,pass:Object.values(checks).filter(c=>c.status==='PASS').length,unavailable:Object.values(checks).filter(c=>c.status==='UNAVAILABLE').length,added:Object.values(checks).reduce((n,c)=>n+c.added,0)}));
 return checks;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))runParity(Number(process.env.PULSE_PARITY_MAX_BATCHES??60)).catch(()=>{console.error('[parity] stopped; resume checkpoints retained');process.exitCode=1;});
