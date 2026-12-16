/**
 * Publish Pulse v1 JSON snapshots for static hosting under /pulse/api/v1/.
 * Adapts scripts/fetch-pulse.mjs cadence: ingest APIs separately, then publish verified modules.
 */
import { mkdir, writeFile, readFile, readdir, stat } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import {
  buildV1Bundle,
  getCountryBundle,
  getGeographyV1,
  getMetaV1,
  getMetricsV1,
  getCatalogV1,
  getSourcesV1,
  listCountryIsos,
} from '../api/v1/handlers';

import { validatePreservation, type PreservationLock } from './preservation';
import { atomicPublication } from './atomic-publication';
import { writeCatalog, type CatalogSnapshot } from './json-snapshots';
import type { CatalogObservation } from '../schemas/metric';
import { GEO_NODES, getHierarchyV1, getGeoSnapshot } from '../schemas/hierarchy';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(__dirname, '../../../../pulse/api/v1');

async function writeJsonAt(out:string,name: string, data: unknown): Promise<void> {
  const path = resolve(out, name);
  if(name==='catalog.json'){await writeCatalog(path,data as CatalogSnapshot);return;}
  if(name==='bundle.json'){const {catalog,...rest}=data as Record<string,unknown>&{catalog:CatalogSnapshot};await writeCatalog(path,catalog,rest);return;}
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(data, null, ['catalog.json', 'bundle.json'].includes(name) ? undefined : 2)}\n`, 'utf8');
  if(!name.startsWith('places/IT-'))console.log(`[pulse-api] wrote ${path}`);
}

async function publishInto(out:string): Promise<void> {
  const writeJson=(name:string,data:unknown)=>writeJsonAt(out,name,data);
  const bundle = buildV1Bundle();
  const apiObservations: CatalogObservation[] = [];
  let boundaries: Record<string,unknown> = {}; let providerChecks: Record<string,unknown> = {};
  try {
    const raw = JSON.parse(await readFile(resolve(__dirname,'../../../data/pulse.json'),'utf8'));
    boundaries=raw.boundaries ?? {}; providerChecks=raw.providerChecks ?? {};
    for (const row of raw.geographicObservations ?? []) {
      if (!GEO_NODES.some(n=>n.id===row.geographyId && (n.geoid===row.geoid || row.geoid===n.geoid+'000')) || !Number.isFinite(row.valueNumeric) || !row.sourceUrl?.startsWith('https://')) throw new Error('Invalid cached geographic observation');
      apiObservations.push(row);
    }
    const units: Record<string,string> = { RSCCAS:'USD millions', PCE:'USD billions, SAAR', PCEC96:'chained 2017 USD billions, SAAR' };
    for (const [label, payload] of Object.entries(raw.sources ?? {}) as [string, {seriesId:string; date:string; value:number; history?:{date:string;value:number}[]}][]) {
      if (!units[payload.seriesId]) continue;
      for (const point of payload.history ?? [payload]) {
        if (!Number.isFinite(point.value) || !/^20\d{2}-\d{2}-\d{2}$/.test(point.date)) continue;
        apiObservations.push({id:`FRED:${payload.seriesId}:${point.date}`,metricId:`FRED:${payload.seriesId}`,datasetId:`FRED:${payload.seriesId}`,label,geographyId:'US',level:'country',sector:payload.seriesId === 'RSCCAS' ? 'fashion' : 'demographics',date:point.date,year:Number(point.date.slice(0,4)),value:String(point.value),valueNumeric:point.value,unit:units[payload.seriesId],source:'FRED',sourceUrl:`https://fred.stlouisfed.org/series/${payload.seriesId}`,status:'actual',statusBasis:'API observation',note:'Preserved API history; FRED series units retained. Not merged with differently scaled hand-curated series.',provenance:'repository-attributed',cadence:'month',partial:false});
      }
    }
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  let nationwideChecks: Record<string, unknown> = {};
  let nationwideMissing: { geographyId: string; datasetId: string; observationPeriod: string; variable: string; reason: string }[] = [];
  try {
    const expansion = JSON.parse(await readFile(resolve(__dirname, '../../../data/pulse-nationwide/observations.json'), 'utf8'));
    const legacyIds = new Set(getCatalogV1({}, apiObservations).observations.map(row => row.id));
    for (const row of expansion.observations as CatalogObservation[]) {
      if (legacyIds.has(row.id) || !GEO_NODES.some(n => n.id === row.geographyId && (row.level === 'country' || n.geoid === row.geoid)) || !Number.isFinite(row.valueNumeric) || !row.sourceUrl.startsWith('https://api.census.gov/') || /[?&](key|UserID)=/i.test(row.sourceUrl)) throw new Error('Invalid nationwide observation');
      legacyIds.add(row.id); apiObservations.push(row);
    }
    const checkpoint = JSON.parse(await readFile(resolve(__dirname, '../../../data/pulse-nationwide/checkpoint.json'), 'utf8'));
    nationwideChecks = checkpoint.checks;
    nationwideMissing = checkpoint.missing ?? [];
    const nationwideBoundaries = JSON.parse(await readFile(resolve(__dirname, '../../../data/pulse-nationwide/boundaries.json'), 'utf8'));
    boundaries = { ...nationwideBoundaries, ...boundaries };
  } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error; }
  let businessChecks: Record<string, unknown> = {};
  let businessFreshness: unknown = null;
  const businessMissing: { provider:string;geographyId:string;geoid:string;period:string;metric:string;industry:string|null;state:string;flag:string|null;reason:string;datasetId?:string;metricId?:string }[] = [];
  const ids = new Set(getCatalogV1({},apiObservations).observations.map(row=>row.id));
  const nodeIndex = new Map(GEO_NODES.map(node=>[node.id,node]));
  try {
    const root=resolve(__dirname,'../../../data/pulse-nationwide/business');
    const manifest=JSON.parse(await readFile(resolve(root,'manifest.json'),'utf8'));
    businessChecks=manifest.checks;
    businessFreshness=JSON.parse(await readFile(resolve(root,'freshness.json'),'utf8'));
    for(const [id,check] of Object.entries(manifest.checks) as [string,{path?:string;provider:string;shardHash?:string;source?:{hash:string}}][]){
      if(!check.path)continue;
      if(!/^shards\/[a-z0-9-]+\.json$/.test(check.path))throw new Error('Invalid provider shard path');
      if(!/^[a-z0-9-]+$/.test(id))throw new Error('Invalid source cache identifier');
      const bytes=await readFile(resolve(root,check.path));
      if(!check.shardHash||createHash('sha256').update(bytes).digest('hex')!==check.shardHash)throw new Error('Validated provider shard changed');
      const rawBytes=await readFile(resolve(root,`cache/${id}.bin`));
      if(!check.source?.hash||createHash('sha256').update(rawBytes).digest('hex')!==check.source.hash)throw new Error('Verified source response changed');
      const batch=JSON.parse(bytes.toString('utf8'));
      for(const row of batch.observations as CatalogObservation[]){
        const node=nodeIndex.get(row.geographyId),url=new URL(row.sourceUrl);
        if(ids.has(row.id)||!node||node.level!==row.level||(node.level!=='country'&&node.geoid!==row.geoid)||!Number.isFinite(row.valueNumeric)||url.protocol!=='https:'||!['api.census.gov','www.census.gov','www2.census.gov','apps.bea.gov'].includes(url.hostname)||[...url.searchParams.keys()].some(key=>/^(key|userid|api_key)$/i.test(key)))throw new Error('Invalid business observation');
        ids.add(row.id);apiObservations.push(row);
      }
      for(const missing of batch.missing??[]){
        const datasetId=check.provider==='QWI'?'QWI':check.provider==='BPS'?'BPS_MONTHLY':check.provider==='BFS'?(id==='bfs-county'?'BFS_COUNTY':'BFS_MONTHLY'):`BEA_${id.slice(4).toUpperCase()}`;
        const metricId=check.provider==='QWI'?`QWI:2022:${missing.industry}:${missing.metric}:A00:U`:check.provider==='BPS'?`BPS:MONTHLY:${missing.metric}`:check.provider==='BFS'?(id==='bfs-county'?'BFS:COUNTY:BA':'BFS:MONTHLY:BA:U:TOTAL'):`BEA:${id.slice(4).toUpperCase()}:${missing.metric}:release-${batch.metadata.releaseDate}`;
        businessMissing.push({...missing,datasetId,metricId});
      }
    }
  } catch(error){if((error as NodeJS.ErrnoException).code!=='ENOENT')throw error;}
  // Italy sidecars (kept out of the Vite bundle for size) join the published catalog here, so place snapshots,
  // catalog pages and certification describe the same rows. Each row must be new, sit on an Italian node at its own
  // level, and cite a cached source file whose evidence hash is on disk.
  // The US automotive sidecars (County Business Patterns files) pass the same checks against their own cache.
  for(const [folder,country,names] of [['pulse-italy','IT',ITALY_SIDECARS],['pulse-us-auto','US',US_SIDECARS]] as const){
  const sidecarRoot=resolve(__dirname,'../../../data',folder);
  const evidenceHashes=new Set<string>();
  for(const name of await readdir(resolve(sidecarRoot,'cache')))if(name.endsWith('.evidence.json'))evidenceHashes.add(JSON.parse(await readFile(resolve(sidecarRoot,'cache',name),'utf8')).hash);
  for(const name of names){
    const rows=JSON.parse(await readFile(resolve(sidecarRoot,name),'utf8')).observations as CatalogObservation[];
    for(const row of rows){
      const node=nodeIndex.get(row.geographyId);
      if(ids.has(row.id)||!node||!(node.id===country||node.countryCode===country)||node.level!==row.level||!Number.isFinite(row.valueNumeric)||!row.sourceUrl?.startsWith('https://')||!evidenceHashes.has(String(row.sourceHash))||typeof row.license?.id!=='string'||!row.license.url?.startsWith('https://')||typeof row.license.attribution!=='string')throw new Error(`Invalid ${country} sidecar observation ${row.id}`); // pages read license.id, .url and .attribution
      ids.add(row.id);apiObservations.push(row);
    }
  }
  }
bundle.catalog = getCatalogV1({}, apiObservations);
  const preservation:PreservationLock=JSON.parse(await readFile(resolve(__dirname,'../../../data/pulse-preservation.json'),'utf8'));
  validatePreservation(bundle.catalog.observations,preservation);
  const byGeography=new Map<string,CatalogObservation[]>();
  for(const row of bundle.catalog.observations){const list=byGeography.get(row.geographyId)??[];list.push(row);byGeography.set(row.geographyId,list);}
  bundle.sources=[...new Map([...bundle.sources,...apiObservations.map(o=>({source:o.source,sourceUrl:o.sourceUrl,redistribution:'api-ok' as const,notes:'Official public provider; retain source attribution, release date and geographic definition.'}))].map(s=>[s.sourceUrl,s])).values()];
  if (bundle.validation.length) {
    console.warn(`[pulse-api] ${bundle.validation.length} validation issue(s)`);
    for (const issue of bundle.validation.slice(0, 20)) {
      console.warn(`  - ${issue.id}.${issue.field}: ${issue.message}`);
    }
  }
  const counties = GEO_NODES.filter(n => n.countryCode === 'US' && n.level === 'admin2' && !n.historical);
  const matrix=new Map<string,{datasetId:string;geographyId:string;metricId:string;industry:string|null;vintage:string|null;latestPublishedPeriod:string;latestAvailablePeriod:string|null;numericObservations:number;availability:string;flag:string|number|null}>();
  for(const row of bundle.catalog.observations){const key=JSON.stringify([row.datasetId,row.geographyId,row.metricId,row.industry?.code??null]);const existing=matrix.get(key);if(existing){existing.numericObservations++;if(row.date>existing.latestPublishedPeriod)existing.latestPublishedPeriod=row.date;if(!existing.latestAvailablePeriod||row.date>existing.latestAvailablePeriod)existing.latestAvailablePeriod=row.date;}else matrix.set(key,{datasetId:row.datasetId,geographyId:row.geographyId,metricId:row.metricId,industry:row.industry?.code??null,vintage:row.industry?.vintage??null,latestPublishedPeriod:row.date,latestAvailablePeriod:row.date,numericObservations:1,availability:'available',flag:row.qualityFlag??null});}
  for(const row of businessMissing){const key=JSON.stringify([row.datasetId,row.geographyId,row.metricId,row.industry]);const existing=matrix.get(key);if(existing){if(row.period>=existing.latestPublishedPeriod){existing.latestPublishedPeriod=row.period;existing.availability=row.state;existing.flag=row.flag;}}else matrix.set(key,{datasetId:row.datasetId!,geographyId:row.geographyId,metricId:row.metricId!,industry:row.industry,vintage:row.provider==='QWI'?'2022':null,latestPublishedPeriod:row.period,latestAvailablePeriod:null,numericObservations:0,availability:row.state,flag:row.flag});}
  const ensureUnavailable=(datasetId:string,geographyId:string,metricId:string,industry:string|null,vintage:string|null,period:string)=>{
    const key=JSON.stringify([datasetId,geographyId,metricId,industry]);
    const existing=matrix.get(key);
    if(existing&&period!=='unknown'&&existing.latestPublishedPeriod<period){existing.latestPublishedPeriod=period;existing.availability='unavailable';existing.flag=null;}
    if(!existing)matrix.set(key,{datasetId,geographyId,metricId,industry,vintage,latestPublishedPeriod:period,latestAvailablePeriod:null,numericObservations:0,availability:'unavailable',flag:null});
  };
  const qwiCodes=['00','11','21','22','23','31-33','42','44-45','48-49','51','52','53','54','55','56','61','62','71','72','81','92'];
  const providerMeta=(id:string)=>(businessChecks[id] as {metadata?:Record<string,unknown>}|undefined)?.metadata??{};
  const bfsPeriods=providerMeta('bfs-county').years as string[]|undefined;
  const bpsPeriods=Object.keys(businessChecks).filter(id=>/^bps-\d{6}$/.test(id)).map(id=>String(providerMeta(id).period??'')).sort();
  for(const county of counties){
    const state=GEO_NODES.find(node=>node.id===county.parentId),postal=state?.id.slice(3).toLowerCase();
    for(const code of qwiCodes)for(const metric of ['Emp','HirA','Sep','EarnS'])ensureUnavailable('QWI',county.id,`QWI:2022:${code}:${metric}:A00:U`,code,'2022',String(providerMeta(`qwi-${postal}-${code==='00'?'total':'sectors-0'}`)['end']??'unknown'));
    ensureUnavailable('BFS_COUNTY',county.id,'BFS:COUNTY:BA',null,null,bfsPeriods?.at(-1)??'unknown');
    for(const metric of ['BLDGS','UNITS'])ensureUnavailable('BPS_MONTHLY',county.id,`BPS:MONTHLY:${metric}`,null,null,bpsPeriods.at(-1)??'unknown');
    for(const [table,lines]of [['CAINC1',['1','2','3']],['CAGDP1',['1','3']],['CAEMP25N',['10','700']]] as const){const meta=providerMeta(`bea-${table.toLowerCase()}`);for(const line of lines)ensureUnavailable(`BEA_${table}`,county.id,`BEA:${table}:${line}:release-${meta.releaseDate}`,table==='CAEMP25N'&&line==='700'?'44-45':null,null,(meta.availablePeriods as string[]|undefined)?.at(-1)??'unknown');}
  }
  const matrixRows=[...matrix.values()];
  const matrixByGeography=new Map<string,typeof matrixRows>();
  for(const cell of matrixRows){const list=matrixByGeography.get(cell.geographyId)??[];list.push(cell);matrixByGeography.set(cell.geographyId,list);}
  await writeJson('coverage-matrix.json',{apiVersion:'v1',rows:matrixRows});
  for(let offset=0;offset<bundle.catalog.observations.length;offset+=1000)await writeJson(`catalog-pages/${String(offset/1000).padStart(4,'0')}.json`,{observations:bundle.catalog.observations.slice(offset,offset+1000)});
  await writeJson('catalog-pages/index.json',{sourceRecordCount:bundle.catalog.observations.length,pages:Array.from({length:Math.ceil(bundle.catalog.observations.length/1000)},(_,i)=>`/pulse/api/v1/catalog-pages/${String(i).padStart(4,'0')}.json`)});
  await writeJson('catalog.json', bundle.catalog);
  const publicBusinessChecks=Object.fromEntries(Object.entries(businessChecks).map(([id,value])=>{const check=value as Record<string,unknown>&{source?:Record<string,unknown>};const {path,...rest}=check;if(rest.source){const {path:privatePath,...source}=rest.source;rest.source=source;}return[id,rest];}));
  await writeJson('provider-status.json',{...providerChecks, nationwide:nationwideChecks,business:publicBusinessChecks});
  await writeJson('freshness.json',businessFreshness);
  const missingByGeo=new Map<string,typeof businessMissing>();for(const row of businessMissing){const list=missingByGeo.get(row.geographyId)??[];list.push(row);missingByGeo.set(row.geographyId,list);}
  await writeJson('coverage.json', { apiVersion:'v1', expectedCounties:counties.length, countiesWithObservations:counties.filter(n => byGeography.has(n.id)).length, checks:nationwideChecks, counties:counties.map(n => { const rows=byGeography.get(n.id)??[]; return {id:n.id,geoid:n.geoid,observations:rows.length,datasets:[...new Set(rows.map(o => o.datasetId))],periods:[...new Set(rows.map(o => o.date))],boundaryAvailable:Boolean(boundaries[n.geoid!.slice(0,2)]),unsupported:['County consumer expenditure: not published by these providers'],missingProviderValues:[...nationwideMissing.filter(m => m.geographyId === n.id),...(missingByGeo.get(n.id)??[])],missing:['QWI','BFS_COUNTY','BPS_MONTHLY','BEA_CAINC1','BEA_CAGDP1','BEA_CAEMP25N'].filter(dataset=>!rows.some(row=>row.datasetId===dataset)).map(dataset=>`${dataset}: no numeric published source cells for this exact geography; no inheritance`),availability:rows.length?'available':'unavailable'}; }) });
  for(const [key,data] of Object.entries(boundaries)) if (/^(states|\d{2})$/.test(key)) await writeJson(`boundaries/${key}.json`,data);
  await copyItalyBoundaries(out);
  await copyBusinessLists(out,'pulse-italy',/^IT-PROV-\d{3}\.json$/,'admin2');
  await copyBusinessLists(out,'pulse-us-auto',/^US-\d{5}\.json$/,'admin2');
  await writeCoverage(out);
  await writeJson('hierarchy.json', getHierarchyV1());
  await writeJson('countries/EU.json', { kind:'regional-aggregate', canonical:'/pulse/api/v1/places/EU.json', ...getGeoSnapshot('EU', undefined, byGeography.get('EU')??[]) });
  for (const node of GEO_NODES) { const snapshot = getGeoSnapshot(node.id, undefined, byGeography.get(node.id)??[])!; await writeJson(`places/${node.id}.json`, {...snapshot,providerAvailability:missingByGeo.get(node.id)??[],providerCoverage:matrixByGeography.get(node.id)??[]}); }
  await writeJson('publication.json',{apiVersion:'v1',recordCount:bundle.catalog.observations.length,uniqueIds:new Set(bundle.catalog.observations.map(row=>row.id)).size,countyCount:counties.length,validated:true});
  await writeJson('meta.json', getMetaV1());
  await writeJson('metrics.json', getMetricsV1());
  await writeJson('geography.json', getGeographyV1());
  await writeJson('sources.json', {meta:getMetaV1(),sources:bundle.sources});
  await writeJson('bundle.json', bundle);
  const countries = listCountryIsos();
  await writeJson('countries/index.json', { meta: getMetaV1(), countries });
  for (const iso of countries) {
    await writeJson(`countries/${iso}.json`, { ...getCountryBundle(iso), catalog: byGeography.get(iso)??[] });
  }
}

export async function publishV1():Promise<void>{
  await atomicPublication(OUT,publishInto,async stage=>{
    const certificate=JSON.parse(await readFile(resolve(stage,'publication.json'),'utf8'));
    const pages=JSON.parse(await readFile(resolve(stage,'catalog-pages/index.json'),'utf8'));
    if(!certificate.validated||certificate.recordCount!==certificate.uniqueIds||certificate.recordCount<70065||certificate.recordCount!==pages.sourceRecordCount)throw new Error('Publication certificate invalid');
    for(const name of ['catalog.json','bundle.json','coverage.json','freshness.json'])if((await stat(resolve(stage,name))).size===0)throw new Error('Incomplete staged publication');
  });
}

const isMain = process.argv[1] != null && fileURLToPath(import.meta.url) === resolve(process.argv[1]);
if (isMain) {
  // `--italy-boundaries`: only the hash-verified ISTAT copy into the live API (no catalog republish).
  (process.argv[2]==='--italy-boundaries' ? copyItalyBoundaries(OUT) : publishV1()).catch(error => {
    console.error('[pulse-api] publish failed', error);
    process.exit(1);
  });
}

/** Italy sidecar files written by scripts/pulse-italy-*.py (same list as scripts/pulse_italy_places.py SIDECARS). */
const US_SIDECARS=['cbp-auto.json','nhtsa-fars.json','us-vehicles.json','bea-mvsales.json','us-housing.json','cbp-hotel.json','cbp-restaurant.json','cbp-food.json','nes-food.json'];
const ITALY_SIDECARS=['movimprese-industry.json','aci-autotrend.json','aci-parco.json','cciaa-ateco6.json','istat-incidenti.json','ivass-rui.json','istat-capacity.json'];

/** Named car-service lists built by scripts/pulse-italy-business-lists.py (one file per province) and
 * scripts/pulse-us-business-lists.py (one file per county, plus <state>-counties.json map outlines).
 * Published only after a structural check: every place inside that province (in a comune of it) or that county, a known tier, real coordinates, unique IDs. */
async function copyBusinessLists(out:string,folder:string,name:RegExp,level:'admin2'){
 const {copyFile}=await import('node:fs/promises');
 const dir=resolve(__dirname,`../../../data/${folder}/business-lists`);
 let files:string[];try{files=await readdir(dir);}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')return;throw error;}
 await mkdir(resolve(out,'business-lists'),{recursive:true});
 const nodes=new Map(GEO_NODES.map(n=>[n.id,n]));
 for(const file of files){
  const zipFile=/^(US-[A-Z]{2})-zips\.json$/.exec(file);
  if(zipFile&&folder==='pulse-us-auto'){const z=JSON.parse(await readFile(resolve(dir,file),'utf8')) as Record<string,[number,number,string]>;
   if(!Object.keys(z).length||Object.entries(z).some(([k,[la,lo,g]])=>!/^\d{5}$/.test(k)||!Number.isFinite(la)||!Number.isFinite(lo)||nodes.get(g)?.parentId!==zipFile[1]))throw new Error(`Invalid ZIP file ${file}`);
   await copyFile(resolve(dir,file),resolve(out,'business-lists',file));continue;}
  const outline=/^(US-[A-Z]{2})-counties\.json$/.exec(file);
  if(outline&&folder==='pulse-us-auto'){const g=JSON.parse(await readFile(resolve(dir,file),'utf8')) as {features:{properties:{geographyId:string}}[]};
   if(!g.features.length||g.features.some(f=>nodes.get(f.properties.geographyId)?.parentId!==outline[1]))throw new Error(`Invalid outlines ${file}`);
   await copyFile(resolve(dir,file),resolve(out,'business-lists',file));continue;}
  if(!name.test(file))throw new Error(`Unexpected business list file ${file}`);
  const id=file.slice(0,-5),list=JSON.parse(await readFile(resolve(dir,file),'utf8')) as {provinceId:string;businesses:{id:string;comuneId:string;tier:string;lat:number;lon:number}[]};
  const seen=new Set<string>();
  if(list.provinceId!==id||nodes.get(id)?.level!==level||!Array.isArray(list.businesses))throw new Error(`Invalid business list ${file}`);
  for(const b of list.businesses){
   if(seen.has(b.id)||(folder==='pulse-us-auto'?b.comuneId!==id:nodes.get(b.comuneId)?.parentId!==id)||!['verified','crosschecked','unverified'].includes(b.tier)||!Number.isFinite(b.lat)||!Number.isFinite(b.lon))throw new Error(`Invalid business ${b.id} in ${file}`);
   seen.add(b.id);
  }
  await copyFile(resolve(dir,file),resolve(out,'business-lists',file));
 }
}

/** Coverage map: which places are ready, read from what is actually published (never typed by hand), plus US state outlines.
 * A place is "Automotive ready" when its named business lists are published: Italy (province lists), a US state (county lists). */
async function writeCoverage(out:string){
 const lists=await readdir(resolve(out,'business-lists')).catch(()=>[] as string[]);
 const nodes=new Map(GEO_NODES.map(n=>[n.id,n]));
 const italy=lists.filter(f=>/^IT-PROV-\d{3}\.json$/.test(f)).length;
 const states=[...new Set(lists.map(f=>/^(US-[A-Z]{2})-counties\.json$/.exec(f)?.[1]).filter((x):x is string=>!!x))].sort();
 const ready=[...(italy?[{id:'IT',name:'Italy',level:'country',sectors:['auto'],areas:italy,areaLabel:'provinces'}]:[]),
  ...states.map(id=>({id,name:nodes.get(id)?.name??id,level:'admin1',parentId:'US',sectors:['auto'],areas:lists.filter(f=>f.startsWith(`US-${nodes.get(id)?.geoid}`)&&/^US-\d{5}\.json$/.test(f)).length,areaLabel:GEO_NODES.some(c=>c.parentId===id&&!c.historical&&/Planning Region$/.test(c.name))?'planning regions':'counties'}))];
 const ev=JSON.parse(await readFile(resolve(__dirname,'../../../data/pulse-us-auto/cache/tiger-states-simple.evidence.json'),'utf8')) as {hash:string;sourceUrl:string};
 const raw=await readFile(resolve(__dirname,'../../../data/pulse-us-auto/cache/tiger-states-simple.json'));
 if(createHash('sha256').update(raw).digest('hex')!==ev.hash)throw new Error('US state outlines changed since their evidence was written');
 const geo=JSON.parse(raw.toString()) as {type:string;features:{properties:{GEOID:string;NAME:string;STUSAB:string}}[]};
 geo.features=geo.features.filter(f=>nodes.get(`US-${f.properties.STUSAB}`)?.level==='admin1'); // 50 states + DC; territories are not in the catalog
 await mkdir(resolve(out,'coverage'),{recursive:true});
 await writeFile(resolve(out,'coverage/us-states.json'),JSON.stringify(geo));
 await writeFile(resolve(out,'coverage/ready.json'),JSON.stringify({generatedAt:new Date().toISOString(),source:ev.sourceUrl,ready},null,1));
}

/** Verify the deterministic conversion before reusing boundaries in any candidate. */
async function copyItalyBoundaries(out:string){
 const {copyFile}=await import('node:fs/promises');
 const italy=resolve(__dirname,'../../../data/pulse-italy'),manifest=JSON.parse(await readFile(resolve(italy,'boundary-manifest.json'),'utf8'));
 const source=await readFile(resolve(italy,'cache/istat-boundaries-2026.bin'));
 if(createHash('sha256').update(source).digest('hex')!==manifest.sourceHash)throw new Error('Official ISTAT boundary cache changed');
 await mkdir(resolve(out,'boundaries/IT'),{recursive:true});
 for(const file of manifest.files as {name:string;hash:string;features:number}[]){
  if(!/^[a-z0-9-]+\.json$/.test(file.name))throw new Error('Unsafe Italy boundary path');
  const path=resolve(italy,'boundaries',file.name),bytes=await readFile(path),body=JSON.parse(bytes.toString());
  if(createHash('sha256').update(bytes).digest('hex')!==file.hash||body.type!=='FeatureCollection'||body.features.length!==file.features||body.features.some((f:{geometry:unknown;properties:{geographyId:string}})=>!f.geometry||!GEO_NODES.some(n=>n.id===f.properties.geographyId)))throw new Error('Invalid converted ISTAT boundary');
  await copyFile(path,resolve(out,'boundaries/IT',file.name));
 }
}

/** Atomic local candidate only: the live API and publication entry point are unchanged.
 * Adapts publishInto and appendCatalog; original rows and pilot identities are immutable. */
export async function stageItalyFoundation(){
 const {cp,constants}=await import('node:fs/promises');
 const {scanCatalog,catalogDigest}=await import('./catalog-reader');
 const {stableHash}=await import('./preservation');
 const {appendCatalog}=await import('./json-snapshots');
 const {parseGDPHistory}=await import('../validation/validate');
 const root=resolve(__dirname,'../../../../..'),artifact=resolve(root,'artifacts/pulse-italy-foundation'),destination=resolve(artifact,'stage/v1'),italy=resolve(__dirname,'../../../data/pulse-italy');
 const baseline=JSON.parse(await readFile(resolve(artifact,'completion-baseline.json'),'utf8'));
 const geography=JSON.parse(await readFile(resolve(italy,'geographies.json'),'utf8'));
 const additions=JSON.parse(await readFile(resolve(italy,'observations.json'),'utf8')).observations as CatalogObservation[];
 const byId=new Map(additions.map(row=>[row.id,row]));if(byId.size!==additions.length||additions.length>5000)throw new Error('Duplicate or unbounded Italy batch');
 const verified=new Map<string,CatalogObservation>();
 for(const [key,dataset] of [['eurostat-italy-nuts2-history','nama_10r_2gdp'],['eurostat-italy-nuts3-history','nama_10r_3gdp'],['eurostat-it-history','nama_10_gdp']] as const){
  const raw=await readFile(resolve(italy,`cache/${key}.bin`)),evidence=JSON.parse(await readFile(resolve(italy,`cache/${key}.evidence.json`),'utf8'));
  if(createHash('sha256').update(raw).digest('hex')!==evidence.hash)throw new Error('GDP source evidence changed');
  const mappings=dataset==='nama_10_gdp'?{IT:{geographyId:'IT',geoid:'IT',level:'country' as const,nuts:'IT',correspondenceUrl:geography.source.sourceUrl}}:geography.gdpMappings;
  for(const row of parseGDPHistory(JSON.parse(raw.toString()),dataset,mappings,evidence).observations)verified.set(row.id,row);
 }
 for(const prior of baseline.pilotRecords as CatalogObservation[]){const source=verified.get(prior.id);if(!source||source.valueNumeric!==prior.valueNumeric||source.releaseId!==prior.releaseId)throw new Error('Pilot no longer matches verified GDP');verified.set(prior.id,prior);}
 const gdpRows=additions.filter(row=>row.provenance==='official-eurostat');
 const istatRows=additions.filter(row=>row.provenance==='official-istat');
 if(gdpRows.length+istatRows.length!==additions.length)throw new Error('Italy batch contains unsupported provenance');
 if(verified.size!==gdpRows.length||gdpRows.some(row=>stableHash(row)!==stableHash(verified.get(row.id))))throw new Error('Italy GDP rows differ from verified source records');
 if(istatRows.length){
  const hh=JSON.parse(await readFile(resolve(italy,'istat-hh-checkpoint.json'),'utf8'));
  const evidence=JSON.parse(await readFile(resolve(italy,'cache/istat-hh-consumption-2025.evidence.json'),'utf8'));
  if(hh.hash!==evidence.hash||istatRows.some(row=>row.sourceHash!==evidence.hash||row.datasetId!=='ISTAT:HH-CONSUMPTION-2025'))throw new Error('ISTAT household rows failed cache evidence check');
 }
 for(const prior of baseline.pilot)if(stableHash(byId.get(prior.id))!==prior.hash)throw new Error('Original Italy pilot changed');
 const allIds=new Set<string>(),datasets=new Set<string>(),metrics=new Set<string>();
 const inventory=scanCatalog(resolve(OUT,'catalog.json'),row=>{if(allIds.has(row.id))throw new Error('Duplicate original ID');allIds.add(row.id);datasets.add(row.datasetId);metrics.add(row.metricId);});
 const original=catalogDigest(resolve(OUT,'catalog.json'));
 if(inventory.count!==baseline.live.count||original.sha256!==baseline.live.sha256||catalogDigest(resolve(OUT,'bundle.json')).sha256!==original.sha256)throw new Error('US/original baseline changed');
 for(const row of additions)if(allIds.has(row.id))throw new Error('Italy ID collides with preserved data');
 const total=inventory.count+additions.length,checkpoints=JSON.parse(await readFile(resolve(italy,'history-checkpoint.json'),'utf8'));
 const coverage:{datasetId:string;geographyId:string;metricId:string|null;industry:null;vintage:string|null;latestPublishedPeriod:string;latestAvailablePeriod:string|null;numericObservations:number;availability:string;flag:null;missingPeriods:string[]}[]=[];
 for(const [key,check] of Object.entries(checkpoints.checks) as [string,{availability:Record<string,{firstPeriod:string|null;latestNumericPeriod:string|null;latestTablePeriod:string;numericCount:number;missingPeriods:string[]}>}][]){
  const dataset=key.includes('nuts2')?'nama_10r_2gdp':key.includes('nuts3')?'nama_10r_3gdp':'nama_10_gdp';
  for(const [code,a] of Object.entries(check.availability)){
   const mapping=code==='IT'?{geographyId:'IT'}:geography.gdpMappings[code],anchor=additions.find(row=>row.datasetId===dataset&&row.geographyId===mapping.geographyId);
   coverage.push({datasetId:dataset,geographyId:mapping.geographyId,metricId:anchor?.metricId??null,industry:null,vintage:code==='IT'?null:'NUTS 2024',latestPublishedPeriod:a.latestTablePeriod,latestAvailablePeriod:a.latestNumericPeriod,numericObservations:a.numericCount,availability:a.latestNumericPeriod===a.latestTablePeriod?'available':'missing-latest-period',flag:null,missingPeriods:a.missingPeriods});
  }
 }
 await atomicPublication(destination,async stage=>{
  await cp(OUT,stage,{recursive:true,force:true,mode:constants.COPYFILE_FICLONE});
  const sources=additions.filter((r,i,a)=>a.findIndex(x=>x.sourceUrl===r.sourceUrl)===i).map(r=>({source:r.source,sourceUrl:r.sourceUrl,redistribution:'attribution-required',license:r.license,notes:r.license?.attribution}));
  const counts={datasetCount:new Set([...datasets,...additions.map(r=>r.datasetId)]).size,uniqueMetricKeys:new Set([...metrics,...additions.map(r=>r.metricId)]).size};
  await appendCatalog(resolve(OUT,'catalog.json'),resolve(stage,'catalog.json'),additions,[],counts);
  await appendCatalog(resolve(OUT,'bundle.json'),resolve(stage,'bundle.json'),additions,sources,counts);
  const pages=JSON.parse(await readFile(resolve(stage,'catalog-pages/index.json'),'utf8'));
  for(let at=0;at<additions.length;at+=1000){const page=`catalog-pages/${String(pages.pages.length).padStart(4,'0')}.json`;await writeJsonAt(stage,page,{observations:additions.slice(at,at+1000)});pages.pages.push(`/pulse/api/v1/${page}`);}
  pages.sourceRecordCount=total;await writeJsonAt(stage,'catalog-pages/index.json',pages);
  await writeJsonAt(stage,'hierarchy.json',getHierarchyV1());await copyItalyBoundaries(stage);
  const matrix=JSON.parse(await readFile(resolve(stage,'coverage-matrix.json'),'utf8'));matrix.rows.push(...coverage);await writeJsonAt(stage,'coverage-matrix.json',matrix);
  const byGeo=new Map<string,CatalogObservation[]>();for(const row of additions){const list=byGeo.get(row.geographyId)??[];list.push(row);byGeo.set(row.geographyId,list);}
  for(const node of GEO_NODES.filter(node=>node.countryCode==='IT')){
   const catalog=byGeo.get(node.id)??[];const snapshot={...getGeoSnapshot(node.id,undefined,catalog),providerCoverage:coverage.filter(row=>row.geographyId===node.id)};
   await writeJsonAt(stage,`places/${node.id}.json`,snapshot);
  }
  const countries=JSON.parse(await readFile(resolve(stage,'countries/index.json'),'utf8'));if(!countries.countries.includes('IT'))countries.countries.push('IT');await writeJsonAt(stage,'countries/index.json',countries);
  await writeJsonAt(stage,'countries/IT.json',{...getCountryBundle('IT'),catalog:byGeo.get('IT')??[]});
  const registry=JSON.parse(await readFile(resolve(stage,'sources.json'),'utf8'));registry.sources.push(...sources);await writeJsonAt(stage,'sources.json',registry);
  const checks=JSON.parse(await readFile(resolve(stage,'provider-status.json'),'utf8'));checks.italy=checkpoints;await writeJsonAt(stage,'provider-status.json',checks);
  await writeJsonAt(stage,'publication.json',{apiVersion:'v1',recordCount:total,uniqueIds:total,countyCount:3144,validated:true,stagedOnly:true,preservedRecords:inventory.count,preservedItalyPilot:baseline.pilot.length,originalRowsDigest:original.sha256,geographyCounts:geography.counts});
 },async stage=>{
  for(const name of ['catalog.json','bundle.json'])if(catalogDigest(resolve(stage,name),inventory.count).sha256!==original.sha256||catalogDigest(resolve(stage,name)).count!==total)throw new Error('Preserved records changed in candidate');
  for(const prior of baseline.pilotRecords as CatalogObservation[]){const snapshot=JSON.parse(await readFile(resolve(stage,`places/${prior.geographyId}.json`),'utf8'));if(stableHash(snapshot.catalog.find((row:CatalogObservation)=>row.id===prior.id))!==stableHash(prior))throw new Error('Staged pilot changed');}
 });
 await writeJsonAt(artifact,'completion-after.json',{before:{live:baseline.live,stagedRecords:baseline.stage.count,italyPilot:baseline.pilot.length},after:{stagedRecords:total,italyRecords:additions.length,addedSincePilot:total-baseline.stage.count,changedOriginalRecords:0,removedOriginalRecords:0,preservedOriginalDigest:original.sha256,geographyCounts:geography.counts},published:false,stage:destination});
 console.log(`[pulse-italy] atomic local candidate verified: ${total} records; original data and pilot preserved; not published`);
}
