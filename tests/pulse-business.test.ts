import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,writeFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseBfsCounty,parseBfsMonthly,parseBps,parseQwi,parseQwiVersion,parseBea } from '../scripts/pulse-business/adapters.ts';
import { discoverBps } from '../scripts/pulse-business/run.ts';
import { mapBounded,type SourceNode,type Download } from '../scripts/pulse-business/support.ts';
import { atomicPublication } from '../site-next/src/pulse/data-platform/ingestion/atomic-publication.ts';
const nodes:SourceNode[]=[{id:'US',parentId:null,level:'country',name:'United States',localType:'Country',countryCode:'US',sourceUrl:'https://www.census.gov'},{id:'US-TX',parentId:'US',geoid:'48',level:'admin1',name:'Texas',localType:'State',countryCode:'US',sourceUrl:'https://www.census.gov'},{id:'US-48215',parentId:'US-TX',geoid:'48215',level:'admin2',name:'Hidalgo County',localType:'County',countryCode:'US',sourceUrl:'https://www.census.gov'}];
const source:Download={path:'fixture',sourceUrl:'https://www.census.gov/econ/bfs/xlsx/bfs_county_apps_annual.xlsx',retrievedAt:'2026-11-19T00:00:00Z',checkedAt:'2026-11-19T00:00:00Z',hash:'fixture',tag:'fixture',etag:null,lastModified:null,httpStatus:200};
test('BFS historical county cells preserve applications and distinguish absent years',()=>{
 const values:Record<string,string>={State:'TX',County:'Hidalgo County','County Code':'48215',state_fips:'48',county_fips:'215'};for(let year=2005;year<=2025;year++)values[`BA${year}`]=year===2005?'D':'10';
 const result=parseBfsCounty([values],nodes,source,'2026-06-10');assert.equal(result.observations.length,20);assert.equal(result.missing[0].state,'suppressed');assert.equal(result.observations[0].unit,'applications');assert.match(result.observations[0].note,/not confirmed openings/);
 const monthly=parseBfsMonthly('sa,naics_sector,series,geo,year,jan,feb,mar,apr,may,jun,jul,aug,sep,oct,nov,dec\nU,TOTAL,BA_BA,TX,2026,1,2,,,,,,,,,,\n',nodes,source,'2026-11-12');assert.equal(monthly.observations.length,2);assert.equal(monthly.observations[0].geographyId,'US-TX');
});
test('QWI schema, publication flags and released distorted values are handled separately',()=>{
 const version=parseQwiVersion('QWI_F TX 48 1995:1-2026:1 V4.14.0 R2026Q4 x\nQWI_FA TX 48 1995:1-2025:4 V4.14.0 R2026Q4 x');assert.equal(version.completeEnd,'2025-Q4');assert.throws(()=>parseQwiVersion('QWI_F TX 48 1995:1-2026:1 V4.13.0 R2026Q4 x'));
 const header=['Emp','HirA','Sep','EarnS','sEmp','sHirA','sSep','sEarnS','industry','time','state','county','sex','agegrp','ownercode','seasonadj'];
 const row=['10','0','0',null,'9','1','5','-1','00','2026-Q1','48','215','0','A00','A00','U'];const result=parseQwi([header,row],nodes[1],version,nodes,{...source,sourceUrl:'https://api.census.gov/data/timeseries/qwi/sa'},'total');assert.equal(result.observations.length,2);assert.equal(result.missing.length,2);assert.equal(result.observations[0].qualityFlag,'9');assert.equal(result.observations[0].industry?.vintage,'2022');assert.equal(result.observations[1].valueNumeric,0);assert.equal(result.missing[0].state,'suppressed');
});
test('BPS discovery excludes YTD files and totals only disjoint structure classes',()=>{
 const files=discoverBps('<a href="co2609c.txt">co2609c.txt</a></td><td align="right">2026-10-27</td><a href="co2609y.txt">co2609y.txt</a></td><td>2026-10-27</td>');assert.equal(files.length,1);
 const values=['202609','48','215','3','7','Hidalgo', '2','2','200','1','2','100','1','3','100','1','5','100', '1','1','100','1','2','100','1','3','100','1','5','100'];
 const text='Survey,FIPS,FIPS\nDate,State,County\n'+values.join(',');const result=parseBps(text,'2026-09',nodes,{...source,sourceUrl:'https://www2.census.gov/econ/bps/County/co2609c.txt'},'2026-10-27');assert.equal(result.observations[0].valueNumeric,5);assert.equal(result.observations[1].valueNumeric,12);assert.equal(result.observations[1].components?.reportedOnly,11);assert.throws(()=>parseBps(text,'2026-08',nodes,source,null));
});
test('BEA combined areas are not allocated to constituent counties and retain source release',()=>{
 const archive={file:'CAGDP1__ALL_AREAS_2001_2024.csv',releaseDate:'2026-02-05',availablePeriods:['2024'],rows:[{GeoFIPS:'48901',GeoName:'Synthetic A + B, TX*',LineCode:'1',IndustryClassification:'...',Description:'Real GDP',Unit:'Thousands of chained 2017 dollars',values:{'2024':'100'}}]};
 const result=parseBea(archive,'CAGDP1',nodes,{...source,sourceUrl:'https://apps.bea.gov/regional/zip/CAGDP1.zip'});assert.equal(result.observations[0].geographyId,'US-BEA-48901');assert.equal(result.geographies[0].level,'statistical');assert.equal(result.observations[0].publicationDate,'2026-02-05');
});
test('provider task concurrency stays bounded',async()=>{let active=0,peak=0;await mapBounded([1,2,3,4,5],2,async n=>{active++;peak=Math.max(peak,active);await new Promise(r=>setTimeout(r,2));active--;return n;});assert.equal(peak,2);});
test('publication rejects invalid candidates and rolls back a post-commit failure atomically',async()=>{
 const root=await mkdtemp(join(tmpdir(),'pulse-publication-')),dest=join(root,'api');
 try{
  await atomicPublication(dest,async stage=>{await writeFile(join(stage,'value.json'),'old');},async()=>{});
  await assert.rejects(atomicPublication(dest,async stage=>{await writeFile(join(stage,'value.json'),'bad');},async()=>{throw new Error('validation failed');}));assert.equal(await readFile(join(dest,'value.json'),'utf8'),'old');
  await assert.rejects(atomicPublication(dest,async stage=>{await writeFile(join(stage,'value.json'),'new');},async()=>{},async()=>{throw new Error('post-commit failure');}));assert.equal(await readFile(join(dest,'value.json'),'utf8'),'old');
  await atomicPublication(dest,async stage=>{await writeFile(join(stage,'value.json'),'new');},async()=>{});assert.equal(await readFile(join(dest,'value.json'),'utf8'),'new');assert.equal(await readFile(join(root,'.pulse-previous/value.json'),'utf8'),'old');
 }finally{await rm(root,{recursive:true,force:true});}
});

import { download } from '../scripts/pulse-business/support.ts';
import { stableHash, identityHash, validatePreservation } from '../site-next/src/pulse/data-platform/ingestion/preservation.ts';
test('conditional provider refresh uses validators and never persists credentials',async()=>{
 const root=await mkdtemp(join(tmpdir(),'pulse-conditional-'));const oldKey=process.env.CENSUS_API_KEY;process.env.CENSUS_API_KEY='synthetic-only';let calls=0;
 try{
  const request:typeof fetch=async(url,init)=>{calls++;assert.equal(new URL(String(url)).searchParams.get('key'),'synthetic-only');if(calls===1)return new Response('[ ["public"], ["data"] ]',{headers:{ETag:'fixture-v1','Last-Modified':'Thu, 19 Nov 2026 00:00:00 GMT'}});assert.equal((init?.headers as Record<string,string>)['If-None-Match'],'fixture-v1');return new Response(null,{status:304});};
  const first=await download('fixture','https://api.census.gov/data/fixture','release-1',undefined,request,root);
  const second=await download('fixture','https://api.census.gov/data/fixture','release-2',undefined,request,root);
  assert.equal(calls,2);assert.equal(second.httpStatus,304);assert.equal(second.hash,first.hash);assert.equal(second.retrievedAt,first.retrievedAt);assert.ok(!(await readFile(second.path+'.json','utf8')).includes('synthetic-only'));
 }finally{if(oldKey===undefined)delete process.env.CENSUS_API_KEY;else process.env.CENSUS_API_KEY=oldKey;await rm(root,{recursive:true,force:true});}
});
test('publication preservation lock rejects original value changes and protected identity drift',()=>{
 const row=parseBfsMonthly('sa,naics_sector,series,geo,year,jan,feb,mar,apr,may,jun,jul,aug,sep,oct,nov,dec\nU,TOTAL,BA_BA,TX,2026,1,,,,,,,,,,,\n',nodes,source,null).observations[0];
 const lock={originals:{[row.id]:stableHash(row)},identities:{[row.id]:identityHash(row)}};
 validatePreservation([row],lock);assert.throws(()=>validatePreservation([{...row,value:'2',valueNumeric:2}],lock));assert.throws(()=>validatePreservation([{...row,unit:'openings'}],{originals:{},identities:lock.identities}));
});

import { certifyBusiness } from '../scripts/pulse-business/certify.ts';
test('actual downloaded provider cells, all published places and protected baseline records certify',async()=>{const result=await certifyBusiness();assert.equal(result.status,'PASS');assert.equal(result.missingBaselineIds,0);});

import { getIndustryComparisonV1 } from '../site-next/src/pulse/data-platform/api/v1/industry-comparison.ts';
test('QWI comparisons exclude distorted flags, incompatible vintages and different releases',()=>{
 const version=parseQwiVersion('QWI_F TX 48 1995:1-2026:1 V4.14.0 R2026Q4 x\nQWI_FA TX 48 1995:1-2025:4 V4.14.0 R2026Q4 x');
 const header=['Emp','HirA','Sep','EarnS','sEmp','sHirA','sSep','sEarnS','industry','time','state','county','sex','agegrp','ownercode','seasonadj'];const values=['10','1','2','100','1','1','1','1','00','2025-Q4','48','215','0','A00','A00','U'];
 const ref=parseQwi([header,values],nodes[1],version,nodes,{...source,sourceUrl:'https://api.census.gov/data/timeseries/qwi/sa'},'total').observations[0];
 const peer={...ref,id:'peer',geographyId:'US-06037'};
 assert.equal(getIndustryComparisonV1(ref,[ref,peer,{...peer,id:'distorted',qualityFlag:'9'},{...peer,id:'old-release',releaseId:'R2026Q3'},{...peer,id:'old-naics',industry:{...peer.industry!,vintage:'2017'}}]).length,2);
});
