/**
 * Alpha Digital — Market Pulse refresh script.
 *
 * Pulls the subset of pulse figures that are available via free, verifiable APIs
 * and writes them to src/data/pulse.json. The rest of the dataset in
 * src/data/pulse.ts stays hand-sourced (Bain, McKinsey, NRA, etc. — report PDFs,
 * no public API).
 *
 * Run monthly: `node scripts/fetch-pulse.mjs`
 * Automate via GitHub Action on cron '0 6 1 * *' (6am UTC, 1st of each month).
 *
 * APIs used (all free, no key required for most endpoints):
 *   - FRED (St. Louis Fed) — US retail clothing sales, PCE
 *       https://fred.stlouisfed.org/docs/api/fred/
 *   - BEA — Personal Consumption Expenditures releases
 *       https://apps.bea.gov/API/signup/
 *   - US Census Bureau Advance Retail Sales
 *       https://www.census.gov/data/developers.html
 *
 * FRED requires a free API key: get one at https://fred.stlouisfed.org/docs/api/api_key.html
 * Set it as env var: FRED_API_KEY=your_key
 */

import { writeFile, mkdir, readFile, mkdtemp, rm, rename } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_PATH = resolve(__dirname, '..', 'site-next', 'src', 'data', 'pulse.json');

const FRED_API_KEY = process.env.FRED_API_KEY;

/** FRED series IDs we track. */
const FRED_SERIES = {
  // Advance Retail Sales: Clothing and Clothing Accessory Stores (seasonally adjusted, $M)
  clothingStores: 'RSCCAS',
  // Personal Consumption Expenditures (SAAR, $B)
  pce: 'PCE',
  // Real Personal Consumption Expenditures (chained 2017 $B, SAAR)
  realPce: 'PCEC96',
};

async function fetchFredSeries(seriesId) {
  if (!FRED_API_KEY) {
    console.warn(`[skip ${seriesId}] FRED_API_KEY not set — skipping FRED fetches.`);
    return null;
  }
  const url = new URL('https://api.stlouisfed.org/fred/series/observations');
  url.searchParams.set('series_id', seriesId);
  url.searchParams.set('api_key', FRED_API_KEY);
  url.searchParams.set('file_type', 'json');
  url.searchParams.set('sort_order', 'asc');
  url.searchParams.set('observation_start', '2025-01-01');

  const response = await fetch(url);
  if (!response.ok) {
    console.error(`[fail ${seriesId}] FRED returned ${response.status}`);
    return null;
  }
  const data = await response.json();
  const history = (data.observations ?? []).filter(o => o.date <= new Date().toISOString().slice(0,10) && Number.isFinite(Number(o.value))).map(o => ({ seriesId, value:Number(o.value), date:o.date, fetchedAt:new Date().toISOString(), sourceUrl:`https://fred.stlouisfed.org/series/${seriesId}` }));
  return history.length ? { ...history.at(-1), history } : null;
}

/** Reject HTTP-200 login/error pages; keys are server-only and never enter cached URLs. */
export async function officialJson(url, request = fetch) {
  const response=await request(url,{signal:AbortSignal.timeout(20000)});
  if(!response.ok) throw new Error(`Provider HTTP ${response.status}`);
  const data=await response.json();
  if(data?.error || data?.BEAAPI?.Error) throw new Error('Provider returned an error');
  return data;
}
export function mergeObservations(previous, incoming) {
  const records=new Map(previous.map(o=>[o.id,o]));
  for(const row of incoming) {
    if(!Number.isFinite(row.valueNumeric) || !/^US-(?:[A-Z]{2}|\d{5})$/.test(row.geographyId) || !row.sourceUrl.startsWith('https://') || (row.geoid && !/^\d{2}(?:\d{3})?$/.test(row.geoid)) || (row.date && !/^20\d{2}(?:-Q[1-4])?$/.test(row.date))) throw new Error('Invalid geography observation');
    const prior=records.get(row.id);
    const revisions=[...(prior?.revisions ?? [])];
    if(prior && (prior.valueNumeric!==row.valueNumeric || prior.publicationDate!==row.publicationDate)) revisions.push({valueNumeric:prior.valueNumeric,publicationDate:prior.publicationDate,retrievedAt:prior.retrievedAt,sourceHash:prior.sourceHash});
    records.set(row.id,{...row,revisions});
  }
  return [...records.values()];
}
export function parseCsv(text) {
  const rows=text.split(/\r?\n/).filter(Boolean).map(line=>[...line.matchAll(/(?:^|,)\s*("(?:[^"]|"")*"|[^,]*)/g)].map(m=>m[1].trim().replace(/^"|"$/g,'').replace(/""/g,'"')));
  const header=rows.shift();return rows.map(row=>Object.fromEntries(header.map((key,i)=>[key,row[i] ?? ''])));
}
export async function refreshGeography(payload, {force=false}={}) {
  const now=new Date().toISOString();
  const hierarchy=JSON.parse(await readFile(resolve(__dirname,'../site-next/pulse/api/v1/hierarchy.json'),'utf8')).nodes;
  const requested=(process.env.PULSE_GEOIDS ?? '48215,48000').split(',');
  const countyIds=requested.filter(id=>/^\d{5}$/.test(id)&&!id.endsWith('000'));
  const stateFips=[...new Set(requested.map(id=>id.slice(0,2)))];
  const geoId=fips=>fips.endsWith('000') ? hierarchy.find(n=>n.level==='admin1'&&n.geoid===fips.slice(0,2))?.id : hierarchy.find(n=>n.geoid===fips&&n.level==='admin2')?.id;
  if(requested.some(id=>!geoId(id))) throw new Error('Requested FIPS not in Census hierarchy');
  payload.geographicObservations ??=[];
  for(const row of payload.geographicObservations) if(row.level==='admin1' && /^\d{5}$/.test(row.geoid??'')) {row.sourceGeoFIPS=row.geoid;row.geoid=row.geoid.slice(0,2);}
  payload.providerChecks ??={}; payload.boundaries ??={};
  for(const key of ['BEA Regional API','Census Economic Census','Census QWI']) if(payload.providerChecks[key]?.status==='not-connected')delete payload.providerChecks[key];
  async function check(key,days,action) {
    const prior=payload.providerChecks[key];
    if(!force && prior?.lastSuccess && Date.now()-Date.parse(prior.lastSuccess)<days*86400000) return;
    try {await action();payload.providerChecks[key]={lastSuccess:now,lastAttempt:now,status:'available',checkIntervalDays:days};}
    catch {payload.providerChecks[key]={...prior,lastAttempt:now,status:'unavailable',message:'Provider unavailable, response invalid, or server credential missing. Cached observations preserved.',checkIntervalDays:days};console.warn(`[pulse] ${key}: unavailable; prior cache retained.`);}
  }
  const temp=await mkdtemp(resolve(tmpdir(),'pulse-official-'));
  try {
    for(const [table,lines] of [['CAINC1',[1,2,3]],['CAGDP1',[1,3]],['CAEMP25N',[10,700]],['SAPCE1',null],['SAPCE2',null]]) await check(`BEA:${table}:${requested.join(',')}`,30,async()=>{
      const archive=table.startsWith('SAPCE') ? 'SAPCE' : table;
      const sourceUrl=`https://apps.bea.gov/regional/zip/${archive}.zip`;
      const response=await fetch(sourceUrl,{signal:AbortSignal.timeout(20000)});if(!response.ok)throw new Error('Download failed');
      const bytes=Buffer.from(await response.arrayBuffer());const sourceHash=createHash('sha256').update(bytes).digest('hex');
      const path=resolve(temp,`${table}.zip`);await writeFile(path,bytes);
      const names=execFileSync('unzip',['-Z1',path],{encoding:'utf8',timeout:10000});
      const file=names.split('\n').find(n=>n.includes(`${table}__ALL_AREAS_`)&&n.endsWith('.csv'));if(!file)throw new Error('Archive table missing');
      const text=execFileSync('unzip',['-p',path,file],{maxBuffer:100*1024*1024,timeout:15000}).toString('latin1');
      const release=text.match(/Last updated: ([A-Za-z]+ \d{1,2}, \d{4})/);const publicationDate=release ? new Date(release[1]+' UTC').toISOString().slice(0,10) : null;
      const incoming=[];
      for(const row of parseCsv(text)) {
        const fips=row.GeoFIPS?.trim();if(!requested.includes(fips)||!row.LineCode)continue;
        if(table.startsWith('SAPCE')&&!fips.endsWith('000'))continue;
        const line=Number(row.LineCode);if(lines&&!lines.includes(line))continue;
        const geographyId=geoId(fips);if(!geographyId)throw new Error('Unknown FIPS');
        for(const [date,raw] of Object.entries(row)) if(/^20\d{2}$/.test(date)&&Number(date)>=2004&&Number(date)<=new Date().getUTCFullYear()&&/^-?\d+(?:\.\d+)?$/.test(raw)) {
          const sector=table.startsWith('SAPCE') ? line===9?'Food':line===15?'Housing & Utilities':[4,11,17].includes(line)?'Transport':line===16?'Health':[10,5].includes(line)?'Retail':line===19?'Food & Travel':'Consumer spending' : table==='CAINC1'&&line===2 ? 'Population' : table==='CAINC1' ? 'Income' : table==='CAGDP1' ? 'Economic output' : 'Employment';
          incoming.push({id:`BEA:${table}:${geographyId}:${line}:${date}`,metricId:`BEA:${table}:${line}`,datasetId:table,label:row.Description.trim().replace(/\s*\d+\/$/,''),value:raw,valueNumeric:Number(raw),geographyId,geoid:fips.endsWith('000')?fips.slice(0,2):fips,sourceGeoFIPS:fips,level:fips.endsWith('000')?'admin1':'admin2',sector,date,year:Number(date),unit:table==='SAPCE1'?'USD millions, current prices':table==='SAPCE2'?'USD per person per year, current prices':row.Unit.trim(),originalUnit:row.Unit.trim(),source:'BEA Regional',sourceUrl,status:'estimate',statusBasis:`Official BEA release ${publicationDate ?? 'publication date unavailable'}; archive ${sourceHash}`,note:table.startsWith('SAPCE')?'State consumer spending by or on behalf of residents; overlapping categories must not be summed.':table==='CAEMP25N'?'Historical full-time and part-time jobs including proprietors; not a count of employed residents. Retail trade here measures jobs, not sales. Archived series ends at its last published year.':table==='CAINC1'?'Population and personal income, not consumer expenditure. Per-capita personal income is not median household income.': 'County production, not household purchases. Real GDP uses chained 2017 dollars; nominal GDP includes price changes.',provenance:'official-bea',cadence:'year',partial:false,comparisonEligible:true,publicationDate,retrievedAt:now,sourceHash,boundaryVintage:'Provider historical county definitions; see BEA geographic notes',methodology:table});
        }
      }
      if(!incoming.length)throw new Error('No valid requested observations');
      payload.geographicObservations=mergeObservations(payload.geographicObservations,incoming);
    });
    for(const [key,layer,where] of [['states',0,'1=1'],...stateFips.map(fips=>[fips,1,`STATE='${fips}'`])]) await check(`TIGER:${key}`,180,async()=>{
      const url=new URL(`https://tigerweb.geo.census.gov/arcgis/rest/services/TIGERweb/State_County/MapServer/${layer}/query`);
      for(const [k,v] of Object.entries({where,outFields:'GEOID,STATE,NAME,STUSAB',f:'geojson',outSR:'4326',geometryPrecision:'5',maxAllowableOffset:key==='states'?'0.01':'0.001'}))url.searchParams.set(k,v);
      // County layers do not expose STUSAB.
      if(key!=='states')url.searchParams.set('outFields','GEOID,STATE,COUNTY,NAME');
      const data=await officialJson(url);
      if(data.type!=='FeatureCollection'||!data.features?.length||data.exceededTransferLimit||data.features.some(f=>!/^\d{2}(?:\d{3})?$/.test(f.properties?.GEOID)||!['Polygon','MultiPolygon'].includes(f.geometry?.type)))throw new Error('Invalid or truncated polygons');
      payload.boundaries[key]={...data,sourceUrl:String(url),retrievedAt:now,boundaryVintage:'2026-01-01',methodology:'Official Census TIGERweb, derived from TIGER/Line; display-generalized, not cadastral precision.'};
    });
    // Credential-gated official APIs supplement bulk data; HTTP 200 HTML is never data.
    const acsMetrics={B01003_001E:['Population','persons'],B19013_001E:['Median household income','USD, survey-year prices'],B25064_001E:['Median monthly gross rent','USD / month'],B25070_001E:['Cash-rent households','households'],B25070_007E:['Rent 30–34.9% of income','households'],B25070_008E:['Rent 35–39.9% of income','households'],B25070_009E:['Rent 40–49.9% of income','households'],B25070_010E:['Rent 50%+ of income','households']};
    for(const fips of countyIds) await check(`Census:ACS:${fips}`,30,async()=>{
      if(!process.env.CENSUS_API_KEY)throw new Error('Server key missing');
      const incoming=[];
      for(let year=2005;year<new Date().getUTCFullYear();year++) {
        if(year===2020)continue; // Standard 2020 ACS1 was not released.
        const url=new URL(`https://api.census.gov/data/${year}/acs/acs1`);url.searchParams.set('get','NAME,'+Object.keys(acsMetrics).flatMap(k=>[k,k.replace(/E$/,'M')]).join(','));url.searchParams.set('for',`county:${fips.slice(2)}`);url.searchParams.set('in',`state:${fips.slice(0,2)}`);url.searchParams.set('key',process.env.CENSUS_API_KEY);
        let data;try{data=await officialJson(url);}catch{continue;}
        if(!Array.isArray(data)||!Array.isArray(data[0]))continue;
        const header=data[0];url.searchParams.delete('key');
        for(const values of data.slice(1)) {const row=Object.fromEntries(header.map((h,i)=>[h,values[i]]));if(row.state+row.county!==fips)throw new Error('Census geography mismatch');
          for(const [variable,[label,unit]] of Object.entries(acsMetrics)) if(/^\d+(?:\.\d+)?$/.test(row[variable]??''))incoming.push({id:`ACS1:${fips}:${variable}:${year}`,metricId:`ACS1:${variable}`,datasetId:'ACS1',label,value:row[variable],valueNumeric:Number(row[variable]),geographyId:geoId(fips),geoid:fips,level:'admin2',sector:variable.startsWith('B25')?'Housing':'Income & population',date:String(year),year,unit,source:'Census ACS 1-year',sourceUrl:String(url),status:'estimate',statusBasis:'ACS survey estimate; margin of error retained, not a precise census count.',note:'Single-year ACS; 2020 standard release absent. Dollar values use each survey year’s prices; long-term nominal change is not inflation-adjusted. Boundaries follow each release.',provenance:'official-census',cadence:'year',partial:false,comparisonEligible:false,publicationDate:null,retrievedAt:now,marginOfError:Number(row[variable.replace(/E$/,'M')])>=0?Number(row[variable.replace(/E$/,'M')]):null,methodology:'ACS1'});
        }
      }
      if(!incoming.length)throw new Error('No valid ACS observations');payload.geographicObservations=mergeObservations(payload.geographicObservations,incoming);
    });
    for(const fips of countyIds) {
      for(const [provider,path,metrics,extra,cadence,days] of [
        ['Economic Census','2022/ecnbasic',{ESTAB:['Retail establishments','establishments'],EMP:['Retail employees','employees'],RCPTOT:['Retail business sales and receipts','USD thousands']},{NAICS2022:'44-45'},'census',90],
        ['QWI','timeseries/qwi/sa',{Emp:['Beginning-of-quarter employment','jobs'],EarnS:['Stable-job average monthly earnings','USD / month'],HirA:['Hires during quarter','hires']},{industry:'00',sex:'0',agegrp:'A00',race:'A0',seasonadj:'U',ethnicity:'A0',education:'E0',firmage:'0',firmsize:'0',ownercode:'A00','time':'from 2005-Q1 to 2026-Q4'},'quarter',90],
      ]) await check(`Census:${provider}:${fips}`,days,async()=>{
        if(!process.env.CENSUS_API_KEY)throw new Error('Server credential missing');
        const url=new URL(`https://api.census.gov/data/${path}`);
        url.searchParams.set('get',(provider==='QWI'?'':'NAME,')+Object.keys(metrics).flatMap(k=>provider==='QWI'?[k,'s'+k]:[k]).join(','));url.searchParams.set('for',`county:${fips.slice(2)}`);url.searchParams.set('in',`state:${fips.slice(0,2)}`);
        for(const [k,v] of Object.entries(extra))url.searchParams.set(k,v);
        url.searchParams.set('key',process.env.CENSUS_API_KEY);const data=await officialJson(url);url.searchParams.delete('key');
        if(!Array.isArray(data)||!Array.isArray(data[0]))throw new Error('Invalid Census response');
        const incoming=[];
        for(const values of data.slice(1)) {const row=Object.fromEntries(data[0].map((h,i)=>[h,values[i]]));if(row.state+row.county!==fips)throw new Error('Census geography mismatch');
          const date=provider==='QWI'?row.time:'2022';if(!date||!/^20\d{2}(?:-Q[1-4])?$/.test(date))continue;
          for(const [variable,[label,unit]] of Object.entries(metrics)) {
            if(!/^\d+(?:\.\d+)?$/.test(row[variable]??''))continue;
            // QWI quality flags are retained; no automatic growth is inferred from these series.
            incoming.push({id:`Census:${provider}:${fips}:${variable}:${date}`,metricId:`Census:${provider}:${variable}`,datasetId:`Census:${provider}`,label,value:row[variable],valueNumeric:Number(row[variable]),geographyId:geoId(fips),geoid:fips,level:'admin2',sector:provider==='QWI'?'Employment':'Retail business activity',date,year:Number(date.slice(0,4)),unit,source:`Census ${provider}`,sourceUrl:String(url),status:'estimate',statusBasis:'Official Census response; quality flags retained; no automatic comparability assertion.',note:provider==='QWI'?`QWI workplace-based jobs, not resident employment. Quality flag: ${row['s'+variable]??'not supplied'}. Quarterly observations are not annual totals.`:'NAICS 44-45 retail businesses. Receipts are business revenue, not household purchases; suppressed or nonnumeric values omitted.',qualityFlag:row['s'+variable]??null,provenance:'official-census',cadence,partial:false,comparisonEligible:false,publicationDate:null,retrievedAt:now,methodology:provider==='QWI'?'QWI sex-by-age dataset, seasonadj=U (not seasonally adjusted), source-defined workforce coverage':'Economic Census 2022 NAICS 44-45'});
          }
        }
        if(!incoming.length)throw new Error('No usable observations');payload.geographicObservations=mergeObservations(payload.geographicObservations,incoming);
      });
      await check(`BEA:RegionalAPI:${fips}`,30,async()=>{
        if(!process.env.BEA_API_KEY)throw new Error('Server credential missing');
        const url=new URL('https://apps.bea.gov/api/data/');for(const [k,v] of Object.entries({UserID:process.env.BEA_API_KEY,method:'GetData',datasetname:'Regional',TableName:'CAINC1',LineCode:'1,2,3',GeoFIPS:fips,Year:'ALL',ResultFormat:'JSON'}))url.searchParams.set(k,v);
        const data=await officialJson(url);url.searchParams.delete('UserID');
        const rows=data?.BEAAPI?.Results?.Data;if(!Array.isArray(rows)||!rows.length)throw new Error('Invalid BEA Regional response');
        // Bulk release remains authoritative until API release date/line metadata can be reconciled.
        if(rows.some(r=>r.GeoFips?.trim()!==fips&&r.GeoFIPS?.trim()!==fips))throw new Error('BEA geography mismatch');
        payload.providerChecks[`BEA:RegionalAPI:${fips}:response`]={status:'validated-not-published',rowCount:rows.length,retrievedAt:now,sourceUrl:String(url),message:'API connectivity verified; historical observations are published from dated BEA archives to retain release provenance.'};
      });
    }
  } finally {await rm(temp,{recursive:true,force:true});}
}

async function main() {
  console.log('[pulse] Refreshing from APIs…');

  let previous = { sources:{} };
  try { previous = JSON.parse(await readFile(OUTPUT_PATH, 'utf8')); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  const payload = { ...previous, sources:{...previous.sources} };
  let changed = false;
  for (const [key, seriesId] of Object.entries(FRED_SERIES)) {
    const result = await fetchFredSeries(seriesId);
    if (!result) continue;
    const prior = previous.sources?.[key];
    const history = new Map((prior?.history ?? (prior ? [prior] : [])).map(o=>[o.date,o]));
    for (const observation of result.history) history.set(observation.date,observation);
    payload.sources[key] = { ...result, history:[...history.values()].sort((a,b)=>a.date.localeCompare(b.date)) };
    changed = true;
  }
  if (process.env.PULSE_REFRESH_GEOGRAPHY==='1') { await refreshGeography(payload,{force:process.argv.includes('--force')}); changed=true; }
  if (!changed) { console.log('[pulse] No successful API updates; existing observations were preserved.'); return; }
  payload.refreshedAt = new Date().toISOString();
  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH+'.tmp', JSON.stringify(payload, null, 2) + '\n', 'utf8');
  await rename(OUTPUT_PATH+'.tmp',OUTPUT_PATH);
  console.log(`[pulse] Wrote ${OUTPUT_PATH}`);
  console.log(`[pulse] ${Object.keys(payload.sources).length} FRED series cached; ${payload.geographicObservations?.length ?? 0} geographic observations cached.`);

  if (!FRED_API_KEY) {
    console.log('\n[pulse] NOTE: No FRED_API_KEY set. Get a free key at:');
    console.log('  https://fred.stlouisfed.org/docs/api/api_key.html');
    console.log('  Then: export FRED_API_KEY=your_key && node scripts/fetch-pulse.mjs');
  }
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(error => {
  console.error('[pulse] Fetch failed; cache preserved.');
  process.exit(1);
});
