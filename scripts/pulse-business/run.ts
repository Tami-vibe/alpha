/** Provider-specific discovery and bounded incremental shards in the existing nationwide cache. */
import { readFile, writeFile, readdir, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicJson, download, mapBounded, sha256, ROOT, BUSINESS, type Download, type Provider, type SourceNode, type Result } from './support';
import { decodeOfficial, parseBfsCounty, parseBfsMonthly, parseBps, parseQwi, parseQwiVersion, parseBea } from './adapters';
import type { CatalogObservation } from '../../site-next/src/pulse/data-platform/schemas/metric';
export type BatchCheck={provider:Provider;status:'complete'|'unavailable'|'pending';path?:string;shardHash?:string;observations?:number;missing?:number;source?:Download;metadata?:Record<string,unknown>;message?:string};
export type Manifest={checkedAt:string;checks:Record<string,BatchCheck>;geographies:SourceNode[]};
const evidence=resolve(ROOT,'artifacts/pulse-mission-2b/source-pages');
function previousQuarter(period:string){const year=Number(period.slice(0,4)),q=Number(period.at(-1));return q===1?`${year-1}-Q4`:`${year}-Q${q-1}`;}
export function discoverBps(index:string){
  const records=[...index.matchAll(/href="(co(\d{2})(\d{2})c\.txt)">[^<]+<\/a><\/td><td[^>]*>(\d{4}-\d{2}-\d{2})/g)];
  const latestYear=Math.max(...records.map(m=>2000+Number(m[2])));
  if(!Number.isFinite(latestYear))throw new Error('No official monthly county files discovered');
  return records.filter(m=>2000+Number(m[2])===latestYear).map(m=>({name:m[1],period:`${latestYear}-${m[3]}`,revisionDate:m[4]})).sort((a,b)=>a.period.localeCompare(b.period));
}
function verifiedDate(html:string):string|null{
  const plain=html.replace(/<[^>]+>/g,' ').replace(/&nbsp;/g,' ');
  const match=plain.match(/(?:FOR IMMEDIATE RELEASE[:\s]*|released on\s+)(?:(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday),?\s+)?([A-Za-z]+\s+\d{1,2},\s+20\d{2})/i);
  if(!match)return null;const time=Date.parse(match[1]+' UTC');return Number.isFinite(time)?new Date(time).toISOString().slice(0,10):null;
}
async function persistBatch(id:string,provider:Provider,source:Download,result:Result,checks:Record<string,BatchCheck>){
  const path=`shards/${id}.json`;let previous:CatalogObservation[]=[];
  try{previous=JSON.parse(await readFile(resolve(BUSINESS,path),'utf8')).observations;}catch{}
  const byId=new Map(previous.map(row=>[row.id,row]));
  for(const row of result.observations){const prior=byId.get(row.id);if(prior?.revisions)row.revisions=prior.revisions;if(prior&&(prior.valueNumeric!==row.valueNumeric||prior.publicationDate!==row.publicationDate||prior.releaseId!==row.releaseId||prior.qualityFlag!==row.qualityFlag))row.revisions=[...(prior.revisions??[]),{valueNumeric:prior.valueNumeric!,publicationDate:prior.publicationDate,retrievedAt:prior.retrievedAt,sourceHash:prior.sourceHash}];byId.set(row.id,row);}
  const observations=[...byId.values()];if(new Set(observations.map(row=>row.id)).size!==observations.length||observations.some(row=>!Number.isFinite(row.valueNumeric)))throw new Error('Batch identity/numeric validation failed');
  await atomicJson(resolve(BUSINESS,path),{observations,missing:result.missing,metadata:result.metadata,source});
  const shardHash=sha256(await readFile(resolve(BUSINESS,path)));
  checks[id]={provider,status:'complete',path,shardHash,observations:observations.length,missing:result.missing.length,source,metadata:result.metadata};
}
export async function runBusiness(maxBatches=320){
  if(!Number.isInteger(maxBatches)||maxBatches<0||maxBatches>400)throw new Error('Batch budget must be 0–400');
  const supersededSourceIds=new Set(['US-23000','US-26000','US-30000','US-35000','US-41000','US-55901']);
  const current:SourceNode[]=JSON.parse(await readFile(resolve(ROOT,'site-next/pulse/api/v1/hierarchy.json'),'utf8')).nodes;
  let old:Manifest={checkedAt:'',checks:{},geographies:[]};try{old=JSON.parse(await readFile(resolve(BUSINESS,'manifest.json'),'utf8'));}catch{}
  const directory=current.filter(n=>!supersededSourceIds.has(n.id));
  const priorGeographies=old.geographies.filter(n=>!supersededSourceIds.has(n.id));
  const nodes=[...directory,...priorGeographies.filter(g=>!directory.some(n=>n.id===g.id))],geographies=[...priorGeographies];
  const checks={...old.checks};
  for(const key of Object.keys(checks))if(/^qwi-[a-z]{2}-sectors$/.test(key)&&!checks[key].path)delete checks[key];
  let batches=0;
  let saving=Promise.resolve();
  const save=()=>{
    saving=saving.then(async()=>{
    const verified=[...new Map(geographies.map(g=>[g.id,g])).values()];
    await atomicJson(resolve(BUSINESS,'manifest.json'),{checkedAt:new Date().toISOString(),checks,geographies:verified});
    await writeFile(resolve(ROOT,'site-next/src/data/pulse-source-geographies.ts'),`/** Official historical counties and BEA combined areas; no crosswalk or allocation. */\nexport const SOURCE_GEOGRAPHIES = ${JSON.stringify(verified,null,2)} as const;\n`);
    });return saving;
  };
  const run=async(id:string,provider:Provider,work:()=>Promise<{source:Download;result:Result}>)=>{
    if(batches>=maxBatches){checks[id]={...checks[id],provider,status:'pending',message:'Batch budget exhausted; prior observations retained.'};return;}batches++;
    try{const {source,result}=await work();for(const node of result.geographies){if(!nodes.some(n=>n.id===node.id))nodes.push(node);if(!geographies.some(n=>n.id===node.id))geographies.push(node);}await persistBatch(id,provider,source,result,checks);console.log(`[business] ${id}: ${checks[id].observations} observations`);}
    catch{checks[id]={...checks[id],provider,status:'unavailable',message:'Official source or validation failed; prior observations retained.'};console.log(`[business] ${id}: unavailable; prior shard retained`);}
    await save();
  };
  await run('bfs-county','BFS',async()=>{
    const page=await download('bfs-county-page','https://www.census.gov/econ/bfs/data/county.html','discovery',resolve(evidence,'bfs-county.txt'));
    const html=await readFile(page.path,'utf8'),url=html.match(/https:\/\/www\.census\.gov\/econ\/bfs\/xlsx\/[^"\s]+\.xlsx/)?.[0];if(!url)throw new Error('BFS workbook absent');
    const publicationDate=verifiedDate(html);if(!publicationDate)throw new Error('BFS annual publication date unverified');
    const source=await download('bfs-county',url,publicationDate,resolve(evidence,'bfs-county.xlsx'));
    return {source,result:parseBfsCounty(decodeOfficial('xlsx',source.path),nodes,source,publicationDate)};
  });
  await run('bfs-monthly','BFS',async()=>{
    const page=await download('bfs-current-page','https://www.census.gov/econ/bfs/current/index.html');const publicationDate=verifiedDate(await readFile(page.path,'utf8'));if(!publicationDate)throw new Error('BFS monthly release date absent');
    const source=await download('bfs-monthly','https://www.census.gov/econ/bfs/csv/bfs_monthly.csv',publicationDate,resolve(evidence,'bfs-monthly.csv'));
    return {source,result:parseBfsMonthly(await readFile(source.path,'utf8'),nodes,source,publicationDate)};
  });
  const bpsIndex=await download('bps-index','https://www2.census.gov/econ/bps/County/','discovery',resolve(evidence,'bps-directory.txt'));
  const bpsFiles=discoverBps(await readFile(bpsIndex.path,'utf8'));
  for(const file of bpsFiles)await run(`bps-${file.period.replace('-','')}`,'BPS',async()=>{
    const source=await download(`bps-${file.period.replace('-','')}`,`https://www2.census.gov/econ/bps/County/${file.name}`,file.revisionDate,file.name==='co2609c.txt'?resolve(evidence,'bps-sample.txt'):undefined);
    const result=parseBps(await readFile(source.path,'utf8'),file.period,nodes,source,file.period==='2026-09'?'2026-10-27':null);result.metadata={period:file.period,revisionDate:file.revisionDate,publicationDateSource:file.period==='2026-09'?'https://www.census.gov/construction/bps/schedule.html':null,monthlyFileKind:'current-month c; never YTD y'};return{source,result};
  });
  for(const [table,seed]of [['CAINC1','bea-cainc1.zip'],['CAGDP1','bea-cagdp1.zip'],['CAEMP25N','bea-caemp25n.zip']])await run(`bea-${table.toLowerCase()}`,'BEA',async()=>{
    const source=await download(`bea-${table.toLowerCase()}`,`https://apps.bea.gov/regional/zip/${table}.zip`,'discovery',resolve(evidence,seed));return{source,result:parseBea(decodeOfficial('bea',source.path,table,Number(process.env.PULSE_BEA_START_YEAR??2020)),table,nodes,source)};
  });
  const states=nodes.filter(n=>n.countryCode==='US'&&n.level==='admin1'&&n.geoid);
  await mapBounded(states,2,async state=>{
    const postal=state.id.slice(3).toLowerCase();let version;
    try{const source=await download(`qwi-version-${postal}`,`https://lehd.ces.census.gov/data/qwi/latest_release/${postal}/version_qwi.txt`,'discovery',postal==='tx'?resolve(evidence,'qwi-version-tx.txt'):undefined);version=parseQwiVersion(await readFile(source.path,'utf8'));}
    catch{checks[`qwi-${postal}-discovery`]={provider:'QWI',status:'unavailable',message:'State release/schema metadata unavailable; no quarter/vintage assumed.'};await save();return;}
    const sectorCodes=['11','21','22','23','31-33','42','44-45','48-49','51','52','53','54','55','56','61','62','71','72','81','92'];
    const plans=[{id:'total',mode:'total' as const,codes:['00']},...Array.from({length:4},(_,i)=>({id:`sectors-${i}`,mode:'sectors' as const,codes:sectorCodes.slice(i*5,i*5+5)}))];
    for(const plan of plans)await run(`qwi-${postal}-${plan.id}`,'QWI',async()=>{
      const mode=plan.mode;
      const url=new URL('https://api.census.gov/data/timeseries/qwi/sa');url.searchParams.set('get','Emp,HirA,Sep,EarnS,sEmp,sHirA,sSep,sEarnS,industry');url.searchParams.set('for','county:*');url.searchParams.set('in',`state:${state.geoid}`);url.searchParams.set('sex','0');url.searchParams.set('agegrp','A00');url.searchParams.set('ownercode','A00');url.searchParams.set('seasonadj','U');url.searchParams.set('firmage','0');url.searchParams.set('firmsize','0');
      if(mode==='total'){url.searchParams.set('industry','00');const from=previousQuarter(version.end)<version.completeEnd?previousQuarter(version.end):version.completeEnd;url.searchParams.set('time',`from ${from} to ${version.end}`);}else{for(const code of plan.codes)url.searchParams.append('industry',code);url.searchParams.set('time',`from ${version.completeEnd} to ${version.end}`);}
      const id=`qwi-${postal}-${plan.id}`,baseTag=`${version.release}:${version.end}:${version.completeEnd}:${plan.id}`,priorBuild=checks[id]?.metadata?.build,priorTag=checks[id]?.source?.tag;
      const tag=priorBuild===version.build&&priorTag?.startsWith(baseTag)?priorTag:priorBuild&&priorBuild!==version.build?`${baseTag}:${version.build}`:baseTag;
      const source=await download(id,String(url),tag);
      const result=parseQwi(JSON.parse(await readFile(source.path,'utf8')),state,version,nodes,source,mode);return{source,result};
    });
  });
  await save();
  const required=Object.values(checks);const summary={complete:required.filter(c=>c.status==='complete').length,unavailable:required.filter(c=>c.status==='unavailable').length,pending:required.filter(c=>c.status==='pending').length};
  const qwiStateCoverage=Object.entries(checks).filter(([id,check])=>/^qwi-[a-z]{2}-total$/.test(id)&&check.status==='complete').map(([id,check])=>({state:id.slice(4,6).toUpperCase(),latestPublishedQuarter:String(check.metadata?.end??'unknown'),latestCompleteQuarter:String(check.metadata?.completeEnd??'unknown'),release:check.metadata?.release}));
  const latestStateQuarter=qwiStateCoverage.map(state=>state.latestPublishedQuarter).sort().at(-1);
  await atomicJson(resolve(BUSINESS,'freshness.json'),{checkedAt:new Date().toISOString(),observationTimeIsRetrieval:false,qwiCoverage:{latestStateQuarter,states:qwiStateCoverage,statesBehindLatestStateQuarter:qwiStateCoverage.filter(state=>state.latestPublishedQuarter!==latestStateQuarter),note:'Acquisition PASS does not imply current-quarter economic data; provider-reported state coverage is explicit.'},policy:{discoveryCacheHours:1,dataCacheHours:168,concurrency:2,qwiSectorBatchSize:5,conditionalDownloads:true},summary,providers:['QWI','BFS','BPS','BEA'].map(provider=>{const selected=Object.entries(checks).filter(([,c])=>c.provider===provider);return {provider,status:selected.length&&selected.every(([,c])=>c.status==='complete')?'PASS':'FAIL',batches:selected.map(([id,c])=>({id,status:c.status,checkedAt:c.source?.checkedAt,retrievedAt:c.source?.retrievedAt,ageHoursSinceChecked:c.source?Number(((Date.now()-Date.parse(c.source.checkedAt))/3600000).toFixed(2)):null,archived:id==='bea-caemp25n',metadata:c.metadata,sourceUrl:c.source?.sourceUrl}))};})});
  await atomicJson(resolve(BUSINESS,'refresh-status.json'),{status:summary.unavailable||summary.pending?'FAIL':'PASS',attemptedAt:new Date().toISOString(),summary});
  console.log(`[business] ${JSON.stringify(summary)}`);return summary;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))runBusiness(Number(process.env.PULSE_BUSINESS_MAX_BATCHES??320)).then(result=>{if(result.unavailable||result.pending)process.exitCode=1;}).catch(async()=>{await atomicJson(resolve(BUSINESS,'refresh-status.json'),{status:'FAIL',attemptedAt:new Date().toISOString(),message:'Source discovery failed; prior publication retained'});console.error('[business] discovery failed; prior publication retained');process.exitCode=1;});
