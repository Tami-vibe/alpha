/** Bounded Eurostat adapter. Adapts scripts/pulse-business/support.ts download/cache and
 * ingestion/preservation.ts; stages through existing snapshots, never atomicPublication. */
import {readFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {atomicJson,download,sha256, type Download} from '../../scripts/pulse-business/support';
import {type CatalogObservation} from '../src/pulse/data-platform/schemas/metric';
const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export const ITALY=resolve(ROOT,'site-next/src/data/pulse-italy');
export {TARGETS,parseGDP,sourceUrl} from '../src/pulse/data-platform/validation/validate';
import {TARGETS,parseGDP,sourceUrl} from '../src/pulse/data-platform/validation/validate';
export async function ingestGDP(fetchMissing=false){
 const observations:CatalogObservation[]=[],checks:Record<string,unknown>={};
 for(const target of TARGETS){
  const id=`eurostat-${target.nuts.toLowerCase()}-2022-2023`,url=sourceUrl(target),path=resolve(ITALY,`cache/${id}.bin`);
  const bytes=await readFile(path).catch(error=>{if(!fetchMissing)throw error;return undefined;});
  let evidence:Download;
  if(bytes){
   const saved=JSON.parse(await readFile(resolve(ITALY,`cache/${id}.evidence.json`),'utf8'));
   if(saved.sourceUrl!==url||saved.hash!==sha256(bytes)||bytes.length>100000||!Number.isFinite(Date.parse(saved.retrievedAt)))throw new Error('Cached GDP evidence mismatch');
   evidence={path,sourceUrl:url,hash:saved.hash,retrievedAt:saved.retrievedAt,checkedAt:saved.retrievedAt,etag:saved.headers?.ETag??null,lastModified:saved.headers?.['Last-Modified']??null,tag:'italy-foundation',httpStatus:saved.httpStatus};
   await atomicJson(path+'.json',evidence);
  }else{
   evidence=await download(id,url,'italy-foundation',undefined,fetch,ITALY,{maxBytes:100000,maxAttempts:1,timeoutMs:18000});
   await atomicJson(resolve(ITALY,`cache/${id}.evidence.json`),{...evidence,headers:{}});
  }
  const raw=await readFile(evidence.path);if(sha256(raw)!==evidence.hash||raw.length>100000)throw new Error('GDP cache integrity failed');
  observations.push(...parseGDP(JSON.parse(raw.toString()),target,evidence));
  checks[id]={sourceUrl:url,hash:evidence.hash,retrievedAt:evidence.retrievedAt,bytes:raw.length,completed:true,periods:['2022','2023']};
  await atomicJson(resolve(ITALY,'checkpoint.json'),{provider:'Eurostat',boundedRequests:2,checks});
 }
 const stored=await readFile(resolve(ITALY,'observations.json'),'utf8').then(text=>JSON.parse(text).observations as CatalogObservation[]).catch(error=>{if(error.code!=='ENOENT')throw error;return [] as CatalogObservation[];});
 const known=new Map(stored.map(row=>[row.id,row]));
 for(const row of observations){const prior=known.get(row.id);if(prior&&(prior.valueNumeric!==row.valueNumeric||prior.unit!==row.unit))throw new Error('Pilot source changed; stored history retained');if(!prior){stored.push(row);known.set(row.id,row);}}
 await atomicJson(resolve(ITALY,'observations.json'),{observations:stored});
 return stored;
}
/** Cached Italy-only history, preserving the immutable pilot records verbatim. */
export async function ingestCompleteGDP(){
 const {parseGDPHistory}=await import('../src/pulse/data-platform/validation/validate');
 const {stableHash}=await import('../src/pulse/data-platform/ingestion/preservation');
 const geography=JSON.parse(await readFile(resolve(ITALY,'geographies.json'),'utf8'));
 const baseline=JSON.parse(await readFile(resolve(ROOT,'artifacts/pulse-italy-foundation/completion-baseline.json'),'utf8'));
 const observations:CatalogObservation[]=[...baseline.pilotRecords],byId=new Map(observations.map(r=>[r.id,r]));
 const checks:Record<string,unknown>={};
 for(const [key,dataset] of [['eurostat-italy-nuts2-history','nama_10r_2gdp'],['eurostat-italy-nuts3-history','nama_10r_3gdp'],['eurostat-it-history','nama_10_gdp']] as const){
  const bytes=await readFile(resolve(ITALY,`cache/${key}.bin`)),evidence=JSON.parse(await readFile(resolve(ITALY,`cache/${key}.evidence.json`),'utf8'));
  if(bytes.length>5000000||sha256(bytes)!==evidence.hash)throw new Error('GDP history cache evidence mismatch');
  const mappings=dataset==='nama_10_gdp'?{IT:{geographyId:'IT',geoid:'IT',level:'country' as const,nuts:'IT',correspondenceUrl:geography.source.sourceUrl}}:geography.gdpMappings;
  const parsed=parseGDPHistory(JSON.parse(bytes.toString()),dataset,mappings,evidence);
  for(const row of parsed.observations){const existing=byId.get(row.id);if(existing){if(existing.valueNumeric!==row.valueNumeric||existing.releaseId!==row.releaseId)throw new Error('Pilot revision requires explicit reconciliation');}else{observations.push(row);byId.set(row.id,row);}}
  checks[key]={sourceUrl:evidence.sourceUrl,hash:evidence.hash,retrievedAt:evidence.retrievedAt,updated:parsed.updated,observations:parsed.observations.length,availability:parsed.availability,completed:true};
  await atomicJson(resolve(ITALY,'history-checkpoint.json'),{provider:'Eurostat',scope:'Italy only; three named annual GDP datasets',checks});
 }
 for(const prior of baseline.pilot)if(stableHash(byId.get(prior.id))!==prior.hash)throw new Error('Immutable Italy pilot changed');
 await atomicJson(resolve(ITALY,'observations.json'),{observations});return observations;
}
/** Three explicit resumable provider requests; no all-provider or all-country discovery. */
export async function fetchCompleteGDP(){
 const geography=JSON.parse(await readFile(resolve(ITALY,'geographies.json'),'utf8'));
 const profiles=[['eurostat-italy-nuts2-history','nama_10r_2gdp',4],['eurostat-italy-nuts3-history','nama_10r_3gdp',5],['eurostat-it-history','nama_10_gdp',2]] as const;
 for(const [key,dataset,length] of profiles){
  const geos=dataset==='nama_10_gdp'?['IT']:Object.keys(geography.gdpMappings).filter(code=>code.length===length).sort();
  if(geos.length!==(length===4?21:length===5?107:1))throw new Error('Unexpected Italy GDP scope');
  const query=dataset==='nama_10_gdp'?'lang=EN&geo=IT&unit=CP_MEUR&na_item=B1GQ&freq=A':new URLSearchParams([['lang','EN'],['unit','MIO_EUR'],['freq','A'],...geos.map(code=>['geo',code])]).toString();
  const url=`https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data/${dataset}?${query}`;
  let evidence:Download;
  const cached=await readFile(resolve(ITALY,`cache/${key}.evidence.json`),'utf8').then(JSON.parse).catch(error=>{if(error.code!=='ENOENT')throw error;return undefined;});
  if(cached){const bytes=await readFile(resolve(ITALY,`cache/${key}.bin`));if(cached.sourceUrl!==url||sha256(bytes)!==cached.hash||bytes.length>5000000)throw new Error('History checkpoint failed integrity check');continue;}
  evidence=await download(key,url,'italy-history',undefined,fetch,ITALY,{maxBytes:5000000,maxAttempts:1,timeoutMs:18000});
  await atomicJson(resolve(ITALY,`cache/${key}.evidence.json`),{...evidence,headers:{}});
 }
 return ingestCompleteGDP();
}
const main=process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url);
if(main){
 const mode=process.argv[2];
 if(mode==='--normalize'||mode==='--fetch')console.log(JSON.stringify({imported:(await ingestGDP(mode==='--fetch')).length}));
 else if(mode==='--fetch-history')console.log(JSON.stringify({imported:(await fetchCompleteGDP()).length}));
 else if(mode==='--history')console.log(JSON.stringify({imported:(await ingestCompleteGDP()).length}));
 else if(mode==='--geography'){
  const {execFileSync}=await import('node:child_process');
  console.log(execFileSync('python3',[resolve(ROOT,'scripts/pulse-italy-geography.py'),ITALY],{encoding:'utf8',env:{...process.env,PROJ_NETWORK:'OFF'}}));
 }else if(mode==='--istat-hh'){
  const {execFileSync}=await import('node:child_process');
  console.log(execFileSync('python3',[resolve(ROOT,'scripts/pulse-italy-istat-hh.py'),ITALY],{encoding:'utf8'}));
 }else if(mode==='--movimprese'){
  const {execFileSync}=await import('node:child_process');
  const period=process.argv[3]??'2026-q3';
  console.log(execFileSync('python3',[resolve(ROOT,'scripts/pulse-italy-movimprese.py'),ITALY,period],{encoding:'utf8'}));
 }else if(mode==='--stage'){
  const {stageItalyFoundation}=await import('../src/pulse/data-platform/ingestion/publish');await stageItalyFoundation();
 }else throw new Error('Choose --normalize, --fetch, --geography, --istat-hh, --movimprese, --fetch-history, --history or --stage; no publication is performed');
}
