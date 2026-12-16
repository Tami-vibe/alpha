/** Read-only bounded checks against archived official source records. No ingestion/network. */
import {readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import type {CatalogObservation} from '../site-next/src/pulse/data-platform/schemas/metric';
export const SAMPLE_COUNTIES=['48201','48215','06037','08035','31005'];
const cache='site-next/src/data/pulse-nationwide/business/cache/';
const json=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
type Raw=Record<string,string|null>;
function table(data:string[][]):Raw[]{return data.slice(1).map(values=>Object.fromEntries(data[0].map((name,i)=>[name,values[i]])));}
const python=`import sys,json,zipfile,csv,io,re,datetime\np=sys.argv[1]\nwith zipfile.ZipFile(p) as z:\n n=next(n for n in z.namelist() if '__ALL_AREAS_' in n and n.endswith('.csv'))\n t=z.read(n).decode('latin1')\n rows=[r for r in csv.DictReader(io.StringIO(t),skipinitialspace=True) if r.get('GeoFIPS','').strip() in sys.argv[2:]]\n release=re.search(r'Last updated: ([A-Za-z]+ \\d{1,2}, \\d{4})',t)\n print(json.dumps({'releaseDate':datetime.datetime.strptime(release.group(1),'%B %d, %Y').strftime('%Y-%m-%d'),'rows':rows}))`;
export function auditSourceSamples(){
 const counties=new Map(SAMPLE_COUNTIES.map(id=>[id,json(`site-next/pulse/api/v1/places/US-${id}.json`)]));
 const checks:{provider:string;geoid:string;metric:string;period:string;value:string|null;unit:string;state:string;sourceUrl:string;retrievedAt:string;recordIds:string[];pass:boolean}[]=[];
 const sources:{file:string;sha256:string;sourceUrl:string;retrievedAt:string;hashBasis?:string;capturedRawHash?:string}[]=[];
 function businessFile(id:string){const bytes=readFileSync(cache+id+'.bin'),meta=json(cache+id+'.bin.json'),hash=createHash('sha256').update(bytes).digest('hex');if(hash!==meta.hash)throw new Error('Official archive hash mismatch: '+id);sources.push({file:id,sha256:hash,sourceUrl:meta.sourceUrl,retrievedAt:meta.retrievedAt});return {bytes,meta};}
 function add(provider:string,id:string,metric:string,period:string,value:string|null,unit:string,sourceUrl:string,retrievedAt:string,match:(o:CatalogObservation)=>boolean,state='available'){
   const records:CatalogObservation[]=counties.get(id).catalog.filter(match);
   const pass=value===null ? records.length===0 : records.length>0 && records.every(o=>o.valueNumeric===Number(value)&&o.unit===unit&&o.date===period&&o.geoid===id&&o.geographyId===`US-${id}`&&new URL(o.sourceUrl).hostname===new URL(sourceUrl).hostname&&new URL(o.sourceUrl).pathname===new URL(sourceUrl).pathname);
   checks.push({provider,geoid:id,metric,period,value,unit,state,sourceUrl,retrievedAt,recordIds:records.map(o=>o.id),pass});
 }
 for(const [file,provider,defs]of [
   ['acs5-2024','ACS5',[['B01003_001E','persons'],['B19013_001E','USD, period-end-year prices'],['B25064_001E','USD / month, period-end-year prices'],['B25001_001E','housing units']]],
   ['cbp-2023-00-county','CBP',[['ESTAB','establishments'],['EMP','employees'],['PAYANN','USD thousands']]],
 ] as const){
   const c=json(`site-next/src/data/pulse-nationwide/cache/${file}.json`),digest=createHash('sha256').update(JSON.stringify(c.data)).digest('hex');sources.push({file,sha256:digest,sourceUrl:c.job.url,retrievedAt:c.retrievedAt,hashBasis:'Normalized cached table; raw API response bytes not retained',capturedRawHash:c.hash});
   const raw=table(c.data);
   for(const id of SAMPLE_COUNTIES){const r=raw.find(r=>r.state===id.slice(0,2)&&r.county===id.slice(2));if(!r)throw new Error('Sample geography absent in '+file+': '+id);
     if(provider==='CBP'&&(r.NAICS2017!=='00'||r.EMPSZES!=='001'))throw new Error('CBP dimensions mismatch');
     for(const [metric,unit]of defs){const period=provider==='ACS5'?'2020–2024':'2023';add(provider,id,metric,period,r[metric],unit,c.job.url,c.retrievedAt,o=>o.datasetId===provider&&o.date===period&&(provider==='ACS5'?o.metricId===`ACS5:${metric}`:o.metricId===`CBP:NAICS2017:00:${metric}:EMPSZES001:LFO001`));}
   }
 }
 const bfs=businessFile('bfs-county');
 const bfsRows:Raw[]=JSON.parse(execFileSync('python3',['scripts/pulse-business/decode-official.py','xlsx',cache+'bfs-county.bin'],{maxBuffer:15e6,encoding:'utf8'}));
 for(const id of SAMPLE_COUNTIES){const r=bfsRows.find(r=>r['County Code']===id && r.state_fips!==null && r.county_fips!==null && r.state_fips+r.county_fips===id);if(!r)throw new Error('BFS county absent: '+id);for(const year of ['2024','2025']){const raw=r['BA'+year];add('BFS',id,'BA',year,/^\d+$/.test(raw??'')?raw:null,'applications',bfs.meta.sourceUrl,bfs.meta.retrievedAt,o=>o.id===`BFS:COUNTY:BA:${id}:${year}`,raw===null?'missing':'available');}}
 const bps=businessFile('bps-202609');const bpsRows=bps.bytes.toString('utf8').split(/\r?\n/).slice(2).map(line=>line.split(',').map(v=>v.trim()));
 for(const id of SAMPLE_COUNTIES){const r=bpsRows.find(r=>r[1]+r[2]===id);for(const [metric,unit,indexes]of [['UNITS','housing units',[7,10,13,16]],['BLDGS','buildings',[6,9,12,15]]] as const){const value=r&&indexes.every(i=>/^\d+$/.test(r[i]))?String(indexes.reduce((sum,i)=>sum+Number(r[i]),0)):null;add('BPS',id,metric,'2026-09',value,unit,bps.meta.sourceUrl,bps.meta.retrievedAt,o=>o.id===`BPS:MONTHLY:${metric}:${id}:2026-09`,value===null?'source missing/unavailable':'available');}}
 for(const [postal,state]of [['tx','48'],['ca','06'],['co','08'],['ne','31']]){const qwi=businessFile(`qwi-${postal}-total`);for(const r of table(JSON.parse(qwi.bytes.toString('utf8')))){const id=r.state!+r.county!;if(!SAMPLE_COUNTIES.includes(id))continue;if(r.state!==state||r.industry!=='00'||r.sex!=='0'||r.agegrp!=='A00'||r.ownercode!=='A00'||r.seasonadj!=='U')throw new Error('QWI dimensions mismatch');for(const [metric,unit]of [['Emp','jobs'],['HirA','hires'],['Sep','separations'],['EarnS','USD / month']]){const value=r[metric],flag=r['s'+metric],missing=value===null||['-1','-2','5','11'].includes(flag??'');add('QWI',id,metric,r.time!,missing?null:value,unit,qwi.meta.sourceUrl,qwi.meta.retrievedAt,o=>o.id===`QWI:2022:00:${metric}:A00:U:${id}:${r.time}`,missing?`source flag ${flag}`:'available');}}}
 for(const [file,tableId]of [['bea-cagdp1','CAGDP1'],['bea-cainc1','CAINC1']]){const bea=businessFile(file);const archive:{releaseDate:string;rows:Record<string,string>[]}=JSON.parse(execFileSync('python3',['-c',python,cache+file+'.bin',...SAMPLE_COUNTIES],{encoding:'utf8',maxBuffer:15e6}));
   const records=archive.rows;
   for(const r of records){const id=r.GeoFIPS.trim(),line=r.LineCode.trim();if(!(tableId==='CAGDP1'?['1','3']:['1','2','3']).includes(line))continue;for(const published of counties.get(id).catalog as CatalogObservation[])if(published.metricId.startsWith(`BEA:${tableId}:${line}`)&&published.publicationDate!==archive.releaseDate)throw new Error('BEA publication date differs from source footer');for(const year of ['2020','2021','2022','2023','2024'])add('BEA',id,`${tableId}:${line}`,year,r[year].trim(),r.Unit.trim(),bea.meta.sourceUrl,bea.meta.retrievedAt,o=>o.date===year&&new RegExp(`^BEA:${tableId}:${line}(?::release-[0-9-]+)?$`).test(o.metricId));}
 }
 return {basis:'Archived official provider records; no claim of current live release verification or exhaustive catalog comparison',counties:SAMPLE_COUNTIES,checks,sources,passed:checks.filter(c=>c.pass).length,failed:checks.filter(c=>!c.pass).length};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const report=auditSourceSamples();writeFileSync('artifacts/pulse-county-reliability/source-samples.json',JSON.stringify(report,null,2));console.log({passed:report.passed,failed:report.failed});if(report.failed)process.exitCode=1;}
