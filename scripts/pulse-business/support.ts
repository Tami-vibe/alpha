import { mkdir, readFile, writeFile, rename, copyFile, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import type { CatalogObservation } from '../../site-next/src/pulse/data-platform/schemas/metric';
import type { Node } from '../pulse-nationwide';
export const ROOT=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
export const BUSINESS=resolve(ROOT,'site-next/src/data/pulse-nationwide/business');
export type Provider='QWI'|'BFS'|'BPS'|'BEA';
export type SourceNode=Node & { name:string; localType:string; countryCode:string; sourceUrl:string; historical?:boolean; sourceDefined?:boolean };
export type Missing={provider:Provider;geographyId:string;geoid:string;period:string;metric:string;industry:string|null;state:'missing'|'suppressed'|'unavailable';flag:string|null;reason:string};
export type Result={observations:CatalogObservation[];missing:Missing[];geographies:SourceNode[];metadata:Record<string,unknown>};
export type Download={path:string;sourceUrl:string;retrievedAt:string;checkedAt:string;hash:string;etag:string|null;lastModified:string|null;tag:string;httpStatus:number|null};
export async function atomicJson(path:string,data:unknown){await mkdir(dirname(path),{recursive:true});await writeFile(path+'.tmp',JSON.stringify(data)+'\n');await rename(path+'.tmp',path);}
export const sha256=(data:Uint8Array|string)=>createHash('sha256').update(data).digest('hex');
const allowed=new Set(['www.census.gov','www2.census.gov','api.census.gov','lehd.ces.census.gov','apps.bea.gov','www.bea.gov','ec.europa.eu']);
export function publicUrl(value:string){const url=new URL(value);if(url.protocol!=='https:'||!allowed.has(url.hostname)||url.username||url.password||[...url.searchParams.keys()].some(k=>/^(key|userid|api_key)$/i.test(k)))throw new Error('Untrusted public source');if(url.hostname==='ec.europa.eu'&&!url.pathname.startsWith('/eurostat/api/dissemination/statistics/1.0/data/'))throw new Error('Untrusted Eurostat endpoint');return url;}
export async function download(id:string,sourceUrl:string,tag='discovery',seed?:string,request:typeof fetch=fetch,cacheRoot=BUSINESS,limits={maxBytes:100_000_000,maxAttempts:3,timeoutMs:45000}):Promise<Download>{
  if(!/^[a-z0-9-]+$/.test(id))throw new Error('Unsafe cache id');
  const url=publicUrl(sourceUrl),path=resolve(cacheRoot,`cache/${id}.bin`),metaPath=path+'.json';
  let prior:Download|undefined;
  try{prior=JSON.parse(await readFile(metaPath,'utf8'));const bytes=await readFile(path);if(bytes.length>limits.maxBytes||sha256(bytes)!==prior?.hash)throw new Error('Cached source hash mismatch');}catch{prior=undefined;}
  if(prior&&prior.sourceUrl!==sourceUrl)prior=undefined;
  if(prior&&seed&&!prior.etag&&!prior.lastModified){try{const time=(await stat(seed)).mtime.toISOString();if(prior.retrievedAt!==time){prior={...prior,retrievedAt:time};await atomicJson(metaPath,prior);}}catch{}}
  if(prior&&prior.tag===tag&&Date.now()-Date.parse(prior.checkedAt)<(tag==='discovery'?3600000:7*86400000))return {...prior,path};
  if(!prior&&seed){try{const bytes=await readFile(seed);await mkdir(dirname(path),{recursive:true});await copyFile(seed,path);const now=new Date().toISOString(),retrievedAt=(await stat(seed)).mtime.toISOString();const meta:Download={path,sourceUrl,retrievedAt,checkedAt:now,hash:sha256(bytes),tag,etag:null,lastModified:null,httpStatus:200};await atomicJson(metaPath,meta);return meta;}catch{}}
  const headers:Record<string,string>={};if(prior?.etag)headers['If-None-Match']=prior.etag;if(prior?.lastModified)headers['If-Modified-Since']=prior.lastModified;
  const authenticated=new URL(url);const key=url.hostname==='api.census.gov'?process.env.CENSUS_API_KEY:undefined;
  if(url.hostname==='api.census.gov'){if(!key)throw new Error('Server credential unavailable');authenticated.searchParams.set('key',key);}
  for(let attempt=0;attempt<limits.maxAttempts;attempt++){
    let response:Response;
    try{response=await request(authenticated,{headers,redirect:'error',signal:AbortSignal.timeout(limits.timeoutMs)});}catch{if(attempt===limits.maxAttempts-1)break;await new Promise(r=>setTimeout(r,1000*2**attempt));continue;}
    const now=new Date().toISOString();
    if(response.status===304&&prior){const meta={...prior,path,checkedAt:now,tag,httpStatus:304};await atomicJson(metaPath,meta);return meta;}
    if(response.status===429||response.status>=500){const retry=response.headers.get('Retry-After');const ms=retry?/^\d+$/.test(retry)?Number(retry)*1000:Math.max(0,Date.parse(retry)-Date.now()):1000*2**attempt;if(ms>60000||attempt===limits.maxAttempts-1)break;await new Promise(r=>setTimeout(r,Number.isFinite(ms)?ms:1000));continue;}
    if(!response.ok)break;
    const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>limits.maxBytes||(key&&bytes.includes(Buffer.from(key))))throw new Error('Unsafe or oversized source response');
    const meta:Download={path,sourceUrl,retrievedAt:now,checkedAt:now,hash:sha256(bytes),tag,etag:response.headers.get('etag'),lastModified:response.headers.get('last-modified'),httpStatus:response.status};
    await mkdir(dirname(path),{recursive:true});await mkdir(resolve(cacheRoot,'cache/blobs'),{recursive:true});if(prior){try{const oldBytes=await readFile(path);if(sha256(oldBytes)===prior.hash)await writeFile(resolve(cacheRoot,`cache/blobs/${prior.hash}.bin`),oldBytes);}catch{}}await writeFile(resolve(cacheRoot,`cache/blobs/${meta.hash}.bin`),bytes);await writeFile(path+'.tmp',bytes);await rename(path+'.tmp',path);await atomicJson(metaPath,meta);return meta;
  }
  throw new Error('Official source unavailable; previous published batch retained');
}
export function sourceNode(fips:string,name:string,nodes:readonly SourceNode[],geographies:SourceNode[],provider:Provider,combined=false):SourceNode|undefined{
  if(!/^\d{5}$/.test(fips))throw new Error('Invalid source GEOID');
  const state=nodes.find(n=>n.level==='admin1'&&n.countryCode==='US'&&n.geoid===fips.slice(0,2));if(!state)return undefined;
  const reportingAggregate=combined||fips.endsWith('000');
  const id=reportingAggregate?`US-${provider}-${fips}`:`US-${fips}`;
  const existing=nodes.find(n=>n.id===id)||geographies.find(n=>n.id===id);if(existing)return existing;
  const node:SourceNode={id,parentId:state.id,level:reportingAggregate?'statistical':'admin2',name,localType:reportingAggregate?`${provider} source-defined statistical area`:'Historical county equivalent (source geography)',countryCode:'US',geoid:fips,sourceUrl:({BEA:'https://apps.bea.gov/regional/downloadzip.htm',BFS:'https://www.census.gov/econ/bfs/data/county.html',BPS:'https://www2.census.gov/econ/bps/County/',QWI:'https://lehd.ces.census.gov/data/schema/latest/lehd_public_use_schema.html'})[provider],...(reportingAggregate?{sourceDefined:true}:{historical:true})};geographies.push(node);return node;
}
export type ObservationArgs={provider:Provider;datasetId:string;metricId:string;id:string;label:string;node:SourceNode;period:string;value:string;unit:string;cadence:string;sourceUrl:string;retrievedAt:string;publicationDate:string|null;methodology:string;note:string;releaseId?:string;industry?:CatalogObservation['industry'];flag?:string|null;status?:CatalogObservation['status']};
export function observation(a:ObservationArgs):CatalogObservation{
  if(!/^-?\d+(?:\.\d+)?$/.test(a.value)||!Number.isFinite(Number(a.value)))throw new Error('Invalid economic value');
  publicUrl(a.sourceUrl);
  return {id:a.id,metricId:a.metricId,datasetId:a.datasetId,label:a.label,value:a.value,valueNumeric:Number(a.value),geographyId:a.node.id,...(a.node.geoid?{geoid:a.node.geoid}:{}),level:a.node.level as CatalogObservation['level'],sector:a.provider==='QWI'?'Employment & earnings':a.provider==='BFS'?'Business applications':a.provider==='BPS'?'Residential construction':'Regional economy',date:a.period,year:Number(a.period.slice(0,4)),unit:a.unit,source:a.provider==='BEA'?'BEA Regional':`Census ${a.provider}`,sourceUrl:a.sourceUrl,status:a.status??'estimate',statusBasis:'Official released statistic; source definitions and quality flags retained.',note:a.note,provenance:a.provider==='BEA'?'official-bea':'official-census',cadence:a.cadence,partial:false,comparisonEligible:false,publicationDate:a.publicationDate,retrievedAt:a.retrievedAt,methodology:a.methodology,...(a.flag?{qualityFlag:a.flag}:{}),...(a.industry?{industry:a.industry}:{}),...(a.releaseId?{releaseId:a.releaseId}:{})};
}
export async function mapBounded<T,R>(items:readonly T[],limit:number,fn:(item:T)=>Promise<R>):Promise<R[]>{
  if(!Number.isInteger(limit)||limit<1||limit>4)throw new Error('Concurrency must be 1–4');
  const results:R[]=new Array(items.length);let cursor=0;
  await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{for(;;){const i=cursor++;if(i>=items.length)return;results[i]=await fn(items[i]);}}));return results;
}
