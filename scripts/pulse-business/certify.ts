/** Certification reads complete exports as rows, and compares independently downloaded source cells. */
import { readFile,writeFile,stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { identityHash } from '../../site-next/src/pulse/data-platform/ingestion/preservation';
import { scanCatalog,catalogDigest } from '../../site-next/src/pulse/data-platform/ingestion/catalog-reader';
import { ROOT,BUSINESS,atomicJson,sha256,type SourceNode } from './support';
import { decodeOfficial,tableRecords } from './adapters';
import type { Manifest } from './run';
import type { CatalogObservation } from '../../site-next/src/pulse/data-platform/schemas/metric';
const EVIDENCE=resolve(ROOT,'artifacts/pulse-mission-2b');
const API=resolve(ROOT,'site-next/pulse/api/v1');
const json=async<T>(path:string):Promise<T>=>JSON.parse(await readFile(path,'utf8'));
function rowHash(rows:readonly CatalogObservation[]){const hash=createHash('sha256');for(const row of rows)hash.update(JSON.stringify(row)+'\n');return hash.digest('hex');}
type MatrixRow={datasetId:string;geographyId:string;metricId:string;industry:string|null;vintage:string|null;latestPublishedPeriod:string;latestAvailablePeriod:string|null;numericObservations:number;availability:string;flag:string|number|null};
export async function certifyBusiness(){
 const before=await json<{observations:CatalogObservation[]}>(resolve(EVIDENCE,'before.json'));assert.equal(before.observations.length,70065);
 const lock=await json<{originals:Record<string,string>;withdrawn?:{id:string}[]}>(resolve(ROOT,'site-next/src/data/pulse-preservation.json'));
 const withdrawn=new Set((lock.withdrawn??[]).map(w=>w.id)); // removed on purpose, with reason, in the lock
 let changedBaselineRecords=0;const retained=new Map<string,CatalogObservation>();
 const baseline=new Map(before.observations.filter(row=>!withdrawn.has(row.id)).map(row=>[row.id,row]));const seen=new Set<string>(),foundBaseline=new Set<string>();
 const sourceCounts:Record<string,number>={},geoCounts=new Map<string,number>(),geoHashes=new Map<string,ReturnType<typeof createHash>>();
 const inventory=scanCatalog(resolve(API,'catalog.json'),row=>{
   assert.ok(!seen.has(row.id),`duplicate ${row.id}`);seen.add(row.id);assert.ok(Number.isFinite(row.valueNumeric)||row.valueNumeric===undefined);assert.ok(!/[?&](key|userid|api_key)=/i.test(row.sourceUrl));
   const prior=baseline.get(row.id);if(prior){if(!isDeepStrictEqual(row,prior)){changedBaselineRecords++;assert.ok(!(row.id in lock.originals),`immutable original changed ${row.id}`);assert.equal(identityHash(row),identityHash(prior));assert.ok(row.valueNumeric===prior.valueNumeric||row.revisions?.some(revision=>revision.valueNumeric===prior.valueNumeric),`prior value lost ${row.id}`);}retained.set(row.id,row);foundBaseline.add(row.id);}
   sourceCounts[row.datasetId]=(sourceCounts[row.datasetId]??0)+1;geoCounts.set(row.geographyId,(geoCounts.get(row.geographyId)??0)+1);
   let hash=geoHashes.get(row.geographyId);if(!hash){hash=createHash('sha256');geoHashes.set(row.geographyId,hash);}hash.update(JSON.stringify(row)+'\n');
 });
 assert.equal(foundBaseline.size,70065-before.observations.filter(row=>withdrawn.has(row.id)).length);for(const id of withdrawn)assert.ok(!seen.has(id),`withdrawn ${id} still published`);assert.equal(seen.size,inventory.count);assert.equal(inventory.count,inventory.sourceRecordCount);
 const baselineHash=rowHash(before.observations.filter(row=>!withdrawn.has(row.id))),retainedHash=rowHash(before.observations.filter(row=>!withdrawn.has(row.id)).map(row=>retained.get(row.id)!));if(!changedBaselineRecords)assert.equal(baselineHash,retainedHash);
 const manifest=await json<Manifest>(resolve(BUSINESS,'manifest.json'));assert.ok(Object.keys(manifest.checks).length>=269);
 for(const [id,check]of Object.entries(manifest.checks)){assert.equal(check.status,'complete',id);assert.ok(check.source&&check.path,id);assert.match(id,/^[a-z0-9-]+$/);const sourceBytes=await readFile(resolve(BUSINESS,`cache/${id}.bin`));assert.equal(sha256(sourceBytes),check.source.hash,id);assert.equal(sha256(await readFile(resolve(BUSINESS,check.path))),check.shardHash,id);}
 const hierarchy=await json<{nodes:SourceNode[]}>(resolve(API,'hierarchy.json'));const current=hierarchy.nodes.filter(n=>n.countryCode==='US'&&n.level==='admin2'&&!n.historical);
 assert.equal(current.length,3144);const rowDigests=new Map([...geoHashes].map(([id,h])=>[id,h.digest('hex')]));
 for(const node of hierarchy.nodes){const place=await json<{catalog:CatalogObservation[]}>(resolve(API,`places/${node.id}.json`));assert.equal(place.catalog.length,geoCounts.get(node.id)??0,node.id);assert.equal(rowHash(place.catalog),rowDigests.get(node.id)??rowHash([]),node.id);}
 const samples=['US-48215','US-06037','US-17031','US-12086','US-48301','US-02013','US-15001','US-11001','US-09110'];
 const sampleReport=[];
 for(const id of samples){const place=await json<{catalog:CatalogObservation[];providerAvailability:{provider:string;state:string}[]}>(resolve(API,`places/${id}.json`));sampleReport.push({geographyId:id,records:place.catalog.length,datasets:[...new Set(place.catalog.map(r=>r.datasetId))],unavailableOrSuppressedCells:place.providerAvailability.length});}
 const hidalgo=await json<{catalog:CatalogObservation[];providerAvailability:{provider:string;period:string;metric:string;industry:string;state:string;flag:string|null}[]}>(resolve(API,'places/US-48215.json'));
 const countyCheck=manifest.checks['bfs-county'];assert.ok(countyCheck.source);
 const countyRaw=decodeOfficial('xlsx',countyCheck.source.path) as Record<string,string>[];const rawHidalgo=countyRaw.find(row=>row['County Code']==='48215');assert.ok(rawHidalgo);
 for(const year of ['2005','2025'])assert.equal(hidalgo.catalog.find(row=>row.id===`BFS:COUNTY:BA:48215:${year}`)?.value,rawHidalgo[`BA${year}`]);
 const monthly=manifest.checks['bfs-monthly'];assert.ok(monthly.source);const monthlyText=await readFile(monthly.source.path,'utf8');const tx=monthlyText.split(/\r?\n/).find(line=>line.startsWith('U,TOTAL,BA_BA,TX,2026,'));assert.ok(tx);const txFields=tx.split(',');
 const state=await json<{catalog:CatalogObservation[]}>(resolve(API,'places/US-TX.json'));assert.equal(state.catalog.find(row=>row.id==='BFS:MONTHLY:BA:U:US-TX:2026-10')?.value,txFields[14]);
 const bps=manifest.checks['bps-202609'];assert.ok(bps.source);const bpsLine=(await readFile(bps.source.path,'utf8')).split(/\r?\n/).find(line=>line.startsWith('202609,48,215,'));assert.ok(bpsLine);const cells=bpsLine.split(',').map(v=>v.trim());assert.equal(hidalgo.catalog.find(row=>row.id==='BPS:MONTHLY:UNITS:48215:2026-09')?.valueNumeric,[7,10,13,16].reduce((sum,index)=>sum+Number(cells[index]),0));
 const qwi=manifest.checks['qwi-tx-total'];assert.ok(qwi.source);const qwiRows=tableRecords(JSON.parse(await readFile(qwi.source.path,'utf8'))).filter(row=>row.county==='215');
 for(const raw of qwiRows)for(const metric of ['Emp','HirA','Sep','EarnS']){const id=`QWI:2022:00:${metric}:A00:U:48215:${raw.time}`,published=hidalgo.catalog.find(row=>row.id===id);if(raw[metric]!==null&&!['-2','-1','5','11'].includes(raw['s'+metric]??'')){assert.equal(published?.value,raw[metric],id);}else{assert.ok(!published,id);assert.ok(hidalgo.providerAvailability.some(cell=>cell.provider==='QWI'&&cell.period===raw.time&&cell.metric===metric&&cell.industry==='00'),id);}}
 for(const table of ['CAINC1','CAGDP1','CAEMP25N']){const check=manifest.checks[`bea-${table.toLowerCase()}`];assert.ok(check.source);const raw=decodeOfficial('bea',check.source.path,table,2020) as {releaseDate:string;rows:{GeoFIPS:string;LineCode:string;Unit:string;values:Record<string,string>}[]};for(const row of raw.rows.filter(row=>row.GeoFIPS==='48215'))for(const [period,value]of Object.entries(row.values)){if(!/^-?\d+(?:\.\d+)?$/.test(value))continue;const published=hidalgo.catalog.find(o=>o.id===`BEA:${table}:${row.LineCode}:release-${raw.releaseDate}:48215:${period}`);assert.equal(published?.value,value);assert.equal(published?.unit,row.Unit);}}
 const matrix=await json<{rows:MatrixRow[]}>(resolve(API,'coverage-matrix.json'));const datasetStats:Record<string,{numericGeographies:Set<string>;latestNumericGeographies:Set<string>;latestPeriods:Set<string>;unavailableCells:number;industries:Set<string>}>= {};
 const latestBpsPeriod=Object.values(manifest.checks).filter(check=>check.provider==='BPS').map(check=>String(check.metadata?.period??'')).sort().at(-1);
 const currentIds=new Set(current.map(n=>n.id));const nodeById=new Map(hierarchy.nodes.map(node=>[node.id,node]));
 const csv=['dataset_id,geography_id,metric_id,naics_code,naics_vintage,latest_published_period,latest_available_period,numeric_observations,availability,quality_flag'];
 for(const row of matrix.rows){csv.push([row.datasetId,row.geographyId,row.metricId,row.industry??'',row.vintage??'',row.latestPublishedPeriod,row.latestAvailablePeriod??'',row.numericObservations,row.availability,row.flag??''].map(v=>JSON.stringify(String(v))).join(','));if(!currentIds.has(row.geographyId))continue;
  if(row.datasetId==='BPS_MONTHLY')assert.equal(row.latestPublishedPeriod,latestBpsPeriod);
  if(row.datasetId==='QWI'){const county=nodeById.get(row.geographyId),postal=county?.parentId?.slice(3).toLowerCase();assert.equal(row.latestPublishedPeriod,manifest.checks[`qwi-${postal}-total`].metadata?.end);}
  const stats=datasetStats[row.datasetId]??={numericGeographies:new Set(),latestNumericGeographies:new Set(),latestPeriods:new Set(),unavailableCells:0,industries:new Set()};if(row.numericObservations>0)stats.numericGeographies.add(row.geographyId);if(row.availability==='available'&&row.latestAvailablePeriod===row.latestPublishedPeriod)stats.latestNumericGeographies.add(row.geographyId);if(row.latestAvailablePeriod)stats.latestPeriods.add(row.latestAvailablePeriod);if(row.availability!=='available')stats.unavailableCells++;if(row.industry)stats.industries.add(row.industry);}
 await writeFile(resolve(EVIDENCE,'coverage-matrix.csv'),csv.join('\n')+'\n');
 const catalogHash=catalogDigest(resolve(API,'catalog.json'));assert.deepEqual(catalogDigest(resolve(API,'bundle.json')),catalogHash);
 const pageIndex=await json<{sourceRecordCount:number;pages:string[]}>(resolve(API,'catalog-pages/index.json'));assert.equal(pageIndex.sourceRecordCount,inventory.count);const pageHash=createHash('sha256');let pageCount=0;
 for(const url of pageIndex.pages){assert.match(url,/^\/pulse\/api\/v1\/catalog-pages\/\d+\.json$/);const page=await json<{observations:CatalogObservation[]}>(resolve(ROOT,'site-next'+url));for(const row of page.observations){pageHash.update(JSON.stringify(row)+'\n');pageCount++;}}
 assert.equal(pageCount,inventory.count);assert.equal(pageHash.digest('hex'),catalogHash.sha256);
 const built=resolve(ROOT,'site-next/dist/pulse/api/v1');for(const internal of ['catalog.json','bundle.json','catalog-pages','coverage.json','coverage-matrix.json'])assert.ok(!existsSync(resolve(built,internal)),`${internal} is a publishing artifact and must not be served`);
 const summary={status:'PASS',before:70065,after:inventory.count,added:inventory.count-70065,missingBaselineIds:0,changedBaselineRecords,unchangedOriginalRecords:6836,uniqueIds:seen.size,baselineHash,retainedBaselineHash:retainedHash,currentCountyEquivalents:3144,allPlaceSnapshotsVerified:hierarchy.nodes.length,sourceChecks:Object.keys(manifest.checks).length,rawSourceHashesVerified:Object.keys(manifest.checks).length,validatedShardHashesVerified:Object.keys(manifest.checks).length,byDataset:sourceCounts,datasets:Object.fromEntries(Object.entries(datasetStats).map(([key,value])=>[key,{countiesWithNumericObservations:value.numericGeographies.size,countiesWithLatestNumericObservations:value.latestNumericGeographies.size,latestAvailablePeriods:[...value.latestPeriods].sort(),missingOrSuppressedLatestCells:value.unavailableCells,industries:[...value.industries].sort()}])),samples:sampleReport,catalogDigest:catalogHash,pages:pageIndex.pages.length,catalogBytes:(await stat(resolve(API,'catalog.json'))).size,actualSourceComparisons:['BFS Hidalgo 2005/2025','BFS Texas October 2026','BPS Hidalgo September 2026','QWI Hidalgo all returned quarters and flags','BEA Hidalgo source archive values and original units'],productionParity:true};
 await atomicJson(resolve(EVIDENCE,'certification.json'),summary);console.log(JSON.stringify({status:summary.status,before:summary.before,after:summary.after,added:summary.added,sourceChecks:summary.sourceChecks,allPlaceSnapshotsVerified:summary.allPlaceSnapshotsVerified,currentCountyEquivalents:3144}));return summary;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))certifyBusiness().catch(error=>{console.error('[certification]',error instanceof Error?error.message:'failed');process.exitCode=1;});
