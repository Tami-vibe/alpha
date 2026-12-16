import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { parseCsv } from '../fetch-pulse.mjs';
import { observation, sourceNode, ROOT, type Result, type SourceNode, type Download, type Missing } from './support';
const empty=():Result=>({observations:[],missing:[],geographies:[],metadata:{}});
export function decodeOfficial(mode:'xlsx'|'bea',path:string,table='',startYear=2020):unknown{
  return JSON.parse(execFileSync('python3',[resolve(ROOT,'scripts/pulse-business/decode-official.py'),mode,path,...(mode==='bea'?[table,String(startYear)]:[])],{encoding:'utf8',maxBuffer:50*1024*1024}));
}
function records(value:unknown):Record<string,string>[] {
  if(!Array.isArray(value)||value.some(row=>!row||typeof row!=='object'||Object.values(row).some(v=>typeof v!=='string')))throw new Error('Invalid source records');
  return value as Record<string,string>[];
}
export function parseBfsCounty(value:unknown,nodes:readonly SourceNode[],source:Download,publicationDate:string|null):Result{
  const rows=records(value),result=empty(),years=Object.keys(rows[0]??{}).filter(k=>/^BA20\d{2}$/.test(k)).sort();
  if(years[0]!=='BA2005'||!years.includes('BA2025'))throw new Error('Unexpected BFS county schema');
  const seen=new Set<string>();
  for(const row of rows){const fips=row['County Code'];if(!/^\d{5}$/.test(fips)||fips!==row.state_fips+row.county_fips)throw new Error('BFS FIPS mismatch');
    const node=sourceNode(fips,row.County,nodes,result.geographies,'BFS');if(!node)continue;
    for(const column of years){const period=column.slice(2),raw=row[column];const id=`BFS:COUNTY:BA:${fips}:${period}`;if(seen.has(id))throw new Error('Duplicate BFS county cell');seen.add(id);
      if(!/^\d+$/.test(raw)){result.missing.push({provider:'BFS',geographyId:node.id,geoid:fips,period,metric:'BA',industry:null,state:raw?'suppressed':'missing',flag:raw||null,reason:'Source county/year cell not numeric; no value inferred'});continue;}
      result.observations.push(observation({provider:'BFS',datasetId:'BFS_COUNTY',metricId:'BFS:COUNTY:BA',id,label:'Annual business applications',node,period,value:raw,unit:'applications',cadence:'year',sourceUrl:source.sourceUrl,retrievedAt:source.retrievedAt,publicationDate,methodology:'BFS county annual BA; source-year geography; disclosure avoidance',note:'EIN applications, not confirmed openings or operating employers. County disclosure-avoidance noise applies; no inferred boundary crosswalk.'}));
    }
  }
  result.metadata={years:years.map(y=>y.slice(2)),geographicBasis:'Source-year FIPS; historical counties separate from current planning regions'};return result;
}
export function parseBfsMonthly(text:string,nodes:readonly SourceNode[],source:Download,publicationDate:string|null):Result{
  const rows=parseCsv(text),result=empty(),months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  if(!rows[0]||!['sa','naics_sector','series','geo','year',...months].every(k=>k in rows[0]))throw new Error('Unexpected BFS monthly schema');
  const seen=new Set<string>();
  for(const row of rows){if(row.series!=='BA_BA'||row.sa!=='U'||row.naics_sector!=='TOTAL')continue;
    const node=nodes.find(n=>n.id===(row.geo==='US'?'US':`US-${row.geo}`)&&['country','admin1'].includes(n.level));if(!node)continue;
    if(!/^20\d{2}$/.test(row.year))throw new Error('Invalid BFS year');
    for(let m=0;m<12;m++){const raw=row[months[m]],period=`${row.year}-${String(m+1).padStart(2,'0')}`;if(!raw)continue;
      const id=`BFS:MONTHLY:BA:U:${node.id}:${period}`;if(seen.has(id))throw new Error('Duplicate BFS month');seen.add(id);
      if(!/^\d+$/.test(raw)){result.missing.push({provider:'BFS',geographyId:node.id,geoid:node.geoid??'US',period,metric:'BA',industry:null,state:'suppressed',flag:raw,reason:'Nonnumeric source month'});continue;}
      result.observations.push(observation({provider:'BFS',datasetId:'BFS_MONTHLY',metricId:'BFS:MONTHLY:BA:U:TOTAL',id,label:'Monthly business applications (not seasonally adjusted)',node,period,value:raw,unit:'applications',cadence:'month',sourceUrl:source.sourceUrl,retrievedAt:source.retrievedAt,publicationDate,methodology:'BFS BA_BA; TOTAL; sa=U; state and US only',note:'EIN applications, not confirmed openings. Unadjusted monthly counts; no national-to-county allocation.'}));
    }
  }
  return result;
}
export function parseBps(text:string,period:string,nodes:readonly SourceNode[],source:Download,publicationDate:string|null):Result{
  const lines=text.trim().split(/\r?\n/),result=empty();
  if(!lines[0].startsWith('Survey,FIPS,FIPS')||!lines[1].startsWith('Date,State,County'))throw new Error('Unexpected BPS header');
  const seen=new Set<string>();
  for(const line of lines.slice(2).filter(line=>line.trim())){const cells=line.split(',').map(v=>v.trim());if(cells.length!==30)throw new Error('Unexpected BPS row width');
    if(cells[0]!==period.replace('-',''))throw new Error('BPS monthly/YTD period mismatch');
    const fips=cells[1]+cells[2],node=sourceNode(fips,cells[5],nodes,result.geographies,'BPS');if(!node)continue;
    if(seen.has(fips))throw new Error('Duplicate BPS county');seen.add(fips);
    for(const [metric,label,unit,indices] of [['BLDGS','Residential buildings authorized by permits','buildings',[6,9,12,15]],['UNITS','Residential housing units authorized by permits','housing units',[7,10,13,16]]] as const){
      const values=indices.map(i=>cells[i]);if(values.some(v=>!/^\d+$/.test(v))){result.missing.push({provider:'BPS',geographyId:node.id,geoid:fips,period,metric,industry:null,state:'missing',flag:values.join('|'),reason:'At least one structure class is missing; total not inferred'});continue;}
      const total=values.reduce((sum,v)=>sum+Number(v),0);const reported=indices.map(i=>cells[i+12]);
      const row=observation({provider:'BPS',datasetId:'BPS_MONTHLY',metricId:`BPS:MONTHLY:${metric}`,id:`BPS:MONTHLY:${metric}:${fips}:${period}`,label,node,period,value:String(total),unit,cadence:'month',sourceUrl:source.sourceUrl,retrievedAt:source.retrievedAt,publicationDate,methodology:'BPS county current-month c-file; sum of four disjoint structure classes',note:'Residential authorizations, not completed construction or starts. Published totals include imputation; reported-only counts retained separately.'});
      row.components={structureClasses:Object.fromEntries(indices.map((i,n)=>[['1-unit','2-units','3-4-units','5-plus-units'][n],Number(cells[i])])),reportedOnly:reported.every(v=>/^\d+$/.test(v))?reported.reduce((sum,v)=>sum+Number(v),0):null};result.observations.push(row);
    }
  }
  return result;
}
export function tableRecords(data:unknown):Record<string,string|null>[] {
  if(!Array.isArray(data)||data.length<2||!Array.isArray(data[0])||!data[0].every((v:unknown)=>typeof v==='string'))throw new Error('Invalid Census response table');
  const header=data[0] as string[];return data.slice(1).map((values:unknown)=>{
    if(!Array.isArray(values)||values.length!==header.length||values.some(v=>v!==null&&typeof v!=='string'))throw new Error('Malformed Census row');
    const row:Record<string,string|null>={};header.forEach((key,i)=>{if(key in row&&row[key]!==values[i])throw new Error('Conflicting duplicate provider column');row[key]=values[i];});return row;
  });
}
export type QwiVersion={release:string;end:string;completeEnd:string;schema:string;build:string};
export function parseQwiVersion(text:string):QwiVersion{
  const all=text.split(/\r?\n/).map(l=>l.trim().split(/\s+/));
  const standard=all.find(row=>row[0]==='QWI_F'),complete=all.find(row=>row[0]==='QWI_FA');
  if(!standard||!complete||!/^R20\d{2}Q[1-4]$/.test(standard[5])||!/^V4\.14\./.test(standard[4]))throw new Error('Unverified QWI release/schema; reverify NAICS vintage before ingestion');
  const end=(row:string[])=>{const match=row[3].match(/-(20\d{2}):([1-4])$/);if(!match)throw new Error('Missing QWI end period');return `${match[1]}-Q${match[2]}`;};
  return {release:standard[5],end:end(standard),completeEnd:end(complete),schema:standard[4],build:standard[6]??'unknown'};
}
const qwiMetrics={Emp:['Beginning-of-quarter employment','jobs'],HirA:['Hires during quarter','hires'],Sep:['Separations during quarter','separations'],EarnS:['Stable-job average monthly earnings','USD / month']} as const;
export function parseQwi(data:unknown,state:SourceNode,version:QwiVersion,nodes:readonly SourceNode[],source:Download,mode:'total'|'sectors'):Result{
  const rows=tableRecords(data),result=empty(),seen=new Set<string>();
  for(const row of rows){if(row.state!==state.geoid||!/^\d{3}$/.test(row.county??''))throw new Error('QWI geography mismatch');
    if(row.sex!=='0'||row.agegrp!=='A00'||row.ownercode!=='A00'||row.seasonadj!=='U'||(row.firmage!==undefined&&row.firmage!=='0')||(row.firmsize!==undefined&&row.firmsize!=='0'))throw new Error('QWI dimensions mismatch');
    const industry=row.industry,period=row.time;
    if(!industry||!period||!/^20\d{2}-Q[1-4]$/.test(period)||(mode==='total'?industry!=='00':!/^\d{2}(?:-\d{2})?$/.test(industry)))throw new Error('QWI industry/period mismatch');
    if(mode==='sectors'&&(period<version.completeEnd||period>version.end))throw new Error('QWI sector quarter mismatch');
    const fips=row.state!+row.county!,node=sourceNode(fips,fips,nodes,result.geographies,'QWI');if(!node)continue;
    for(const [metric,[label,unit]]of Object.entries(qwiMetrics)){if(!(metric in row)||!('s'+metric in row))throw new Error('Missing QWI measure/flag');
      const flag=row['s'+metric],raw=row[metric],id=`QWI:2022:${industry}:${metric}:A00:U:${fips}:${period}`;if(seen.has(id))throw new Error('Duplicate QWI cell');seen.add(id);
      if(!raw||!/^\d+(?:\.\d+)?$/.test(raw)||!flag||['-2','-1','5','11'].includes(flag)){
        result.missing.push({provider:'QWI',geographyId:node.id,geoid:fips,period,metric,industry,state:flag==='5'||flag==='11'?'suppressed':raw===null?'unavailable':'missing',flag,reason:'Provider quality/publication flag; no suppressed value inferred'});continue;
      }
      if(!['1','6','7','9','10','12'].includes(flag))throw new Error('Unknown QWI quality flag');
      result.observations.push(observation({provider:'QWI',datasetId:'QWI',metricId:`QWI:2022:${industry}:${metric}:A00:U`,id,label,node,period,value:raw,unit,cadence:'quarter',sourceUrl:'https://api.census.gov/data/timeseries/qwi/sa',retrievedAt:source.retrievedAt,publicationDate:null,releaseId:version.release,methodology:`QWI sa; ${version.schema}; all sex/age/firm groups; A00 ownership; unadjusted`,note:'Workplace-based covered jobs; excludes self-employment/federal employment. Quality flags retained. Earnings are stable-job monthly averages; no cross-provider or vintage comparison.',flag,industry:{classification:'NAICS',code:industry,vintage:'2022',sector:industry==='00'?'All covered industries':`NAICS ${industry}`,dimensions:{sex:'0',agegrp:'A00',ownercode:'A00',seasonadj:'U',firmage:'0',firmsize:'0'}}}));
    }
  }
  result.metadata={...version,mode,naicsVintage:'2022',sourceSchema:'https://lehd.ces.census.gov/data/schema/latest/lehd_public_use_schema.html'};return result;
}
type BeaArchive={file:string;releaseDate:string;availablePeriods:string[];rows:{GeoFIPS:string;GeoName:string;LineCode:string;IndustryClassification:string;Description:string;Unit:string;values:Record<string,string>}[]};
export function parseBea(value:unknown,table:string,nodes:readonly SourceNode[],source:Download):Result{
  const archive=value as BeaArchive;if(!archive.rows?.length||!/^\d{4}-\d{2}-\d{2}$/.test(archive.releaseDate)||!archive.file.startsWith(table+'__ALL_AREAS_'))throw new Error('Unexpected BEA archive schema');
  const result=empty(),seen=new Set<string>();
  for(const row of archive.rows){let node:SourceNode|undefined;
    if(row.GeoFIPS==='00000')node=nodes.find(n=>n.id==='US');
    else if(row.GeoFIPS.endsWith('000'))node=nodes.find(n=>n.level==='admin1'&&n.geoid===row.GeoFIPS.slice(0,2)&&n.countryCode==='US');
    else node=sourceNode(row.GeoFIPS,row.GeoName,nodes,result.geographies,'BEA',/\+|\bincludes\b/i.test(row.GeoName));
    if(!node)continue;
    for(const [period,raw]of Object.entries(row.values)){const metricId=`BEA:${table}:${row.LineCode}:release-${archive.releaseDate}`,id=`${metricId}:${row.GeoFIPS}:${period}`;if(seen.has(id))throw new Error('Duplicate BEA source cell');seen.add(id);
      if(!/^-?\d+(?:\.\d+)?$/.test(raw)){result.missing.push({provider:'BEA',geographyId:node.id,geoid:row.GeoFIPS,period,metric:row.LineCode,industry:null,state:raw==='(D)'?'suppressed':'missing',flag:raw,reason:'BEA disclosure/missing cell; no numeric substitution'});continue;}
      const record=observation({provider:'BEA',datasetId:`BEA_${table}`,metricId,id,label:row.Description.replace(/\s*\d+\/$/,''),node,period,value:raw,unit:row.Unit,cadence:'year',sourceUrl:source.sourceUrl,retrievedAt:source.retrievedAt,publicationDate:archive.releaseDate,releaseId:archive.releaseDate,methodology:`${table}; original BEA source geography; same-release history`,note:table==='CAEMP25N'?'Archived full/part-time jobs, including proprietors; discontinued after 2022. Not employed residents or current employment.':'Official BEA income or production, not consumer expenditure. Combined source areas remain separate from constituent counties.'});
      if(/^\d{2}(?:-\d{2})?$/.test(row.IndustryClassification))record.industry={classification:'NAICS',code:row.IndustryClassification,vintage:null,sector:row.Description,dimensions:{table,line:row.LineCode}};
      record.sourceGeoFIPS=row.GeoFIPS;result.observations.push(record);
    }
  }
  result.metadata={archive:archive.file,releaseDate:archive.releaseDate,availablePeriods:archive.availablePeriods,importedPeriods:[...new Set(result.observations.map(r=>r.date))],discontinued:table==='CAEMP25N'};return result;
}
