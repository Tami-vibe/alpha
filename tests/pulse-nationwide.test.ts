import { scanCatalog } from './helpers/catalog-reader.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parseBatch, planJobs, fetchPublic, type Node } from '../scripts/pulse-nationwide.ts';
import { getIndustryComparisonV1 } from '../site-next/src/pulse/data-platform/api/v1/industry-comparison.ts';
import type { CatalogObservation } from '../site-next/src/pulse/data-platform/schemas/metric.ts';
const nodes:Node[]=[{id:'US',parentId:null,level:'country',countryCode:'US'},{id:'US-TX',parentId:'US',level:'admin1',countryCode:'US',geoid:'48'},{id:'US-48215',parentId:'US-TX',level:'admin2',countryCode:'US',geoid:'48215'}];
const job=planJobs().find(j=>j.id==='cbp-2023-44-45-county')!;
const header=['NAME','NAICS2017','EMPSZES','ESTAB','ESTAB_F','EMP','EMP_F','PAYANN','PAYANN_F','state','county'];
const values=['Hidalgo','44-45','001','100',null,'0','D','300',null,'48','215'];

test('CBP preserves NAICS vintage and dimensions; suppression never becomes economic zero',()=>{
  const batch=parseBatch([header,values],job,nodes,'2026-11-19T00:00:00Z','hash');
  assert.equal(batch.observations.length,2);assert.equal(batch.missing.length,1);
  assert.equal(batch.observations[0].industry?.vintage,'2017');
  assert.equal(batch.observations[0].industry?.code,'44-45');
  assert.ok(!batch.observations.some(o=>o.valueNumeric===0));
  assert.equal(batch.observations[1].unit,'USD thousands');
});
test('provider parsing rejects mismatched dimensions, duplicate geography and malformed tables',()=>{
  assert.throws(()=>parseBatch([header,[...values.slice(0,1),'72',...values.slice(2)]],job,nodes,'now','hash'));
  assert.throws(()=>parseBatch([header,values,values],job,nodes,'now','hash'));
  assert.throws(()=>parseBatch('<html>login</html>',job,nodes,'now','hash'));
  assert.throws(()=>parseBatch([['state'],['48']],job,nodes,'now','hash'));
});
test('ACS pooled periods, negative sentinels and margins retain their statistical meaning',()=>{
  const acs=planJobs()[0];
  const batch=parseBatch([['NAME','B01003_001E','B01003_001M','B19013_001E','B19013_001M','B25064_001E','B25064_001M','B25001_001E','B25001_001M','state','county'],['Hidalgo','1000','30','-666666666','-222222222','500','20','300','10','48','215']],acs,nodes,'now','hash');
  assert.equal(batch.observations.length,3);assert.equal(batch.missing.length,1);
  assert.equal(batch.observations[0].date,'2020–2024');assert.equal(batch.observations[0].cadence,'five-year');assert.equal(batch.observations[0].marginOfError,30);assert.equal(batch.observations[0].comparisonEligible,false);
});
test('Census retry handling keeps credentials out of persisted evidence and errors',async()=>{
  let calls=0;const delays:number[]=[];
  const response=await fetchPublic(job.url,{key:'synthetic-secret',delay:async ms=>{delays.push(ms);},request:async url=>{calls++;assert.equal(new URL(String(url)).searchParams.get('key'),'synthetic-secret');return calls===1?new Response('',{status:429}):Response.json([header,values]);}});
  assert.equal(calls,2);assert.equal(delays.length,1);assert.ok(!JSON.stringify(response).includes('synthetic-secret'));
  await assert.rejects(fetchPublic(job.url,{key:'synthetic-secret',delay:async()=>{},request:async()=>new Response('synthetic-secret')}),error=>error instanceof Error&&!error.message.includes('synthetic-secret'));
  await assert.rejects(fetchPublic('https://example.com/',{key:'synthetic-secret'}));
});
test('industry comparisons require the same provider, period, NAICS vintage, measure and dimensions',()=>{
  const row=parseBatch([header,values],job,nodes,'now','hash').observations[0];
  const state={...row,id:'state',geographyId:'US-TX',level:'admin1' as const};
  assert.equal(getIndustryComparisonV1(row,[row,state,{...row,id:'other-year',date:'2022'},{...row,id:'other-vintage',industry:{...row.industry!,vintage:'2022'}},{...row,id:'flagged',qualityFlag:'D'}]).length,2);
});
test('nationwide public snapshots preserve baseline and geographic scope with actual stored coverage',()=>{
  const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
  const before:{observations:CatalogObservation[]}=read('artifacts/pulse-nationwide/before.json');
  const beforeIdsForScan=new Set(before.observations.map(row=>row.id));
  const selectedGeographies=new Set(['US-48215','US-TX','US','world','US-06037','US-17031','US-12086','US-48301','US-02013','US-15001','US-11001','US-09110']);
  const selected:CatalogObservation[]=[];const allIds=new Set<string>();
  const inventory=scanCatalog('site-next/pulse/api/v1/catalog.json',row=>{assert.ok(!allIds.has(row.id));allIds.add(row.id);if(!beforeIdsForScan.has(row.id))assert.ok(!/[?&](key|UserID)=/i.test(row.sourceUrl));if(beforeIdsForScan.has(row.id)||selectedGeographies.has(row.geographyId)||row.datasetId==='CBP')selected.push(row);});
  assert.equal(inventory.sourceRecordCount,allIds.size);
  const after={observations:selected};
  const byId=new Map(after.observations.map(o=>[o.id,o]));assert.equal(byId.size,after.observations.length);
  const withdrawn=new Set((read('site-next/src/data/pulse-preservation.json').withdrawn??[]).map((w:{id:string})=>w.id));
  for(const row of before.observations)if(withdrawn.has(row.id))assert.ok(!byId.has(row.id),row.id);else assert.deepEqual(byId.get(row.id),row,row.id);
  const coverage=read('site-next/pulse/api/v1/coverage.json');assert.equal(coverage.expectedCounties,3144);assert.equal(coverage.countiesWithObservations,3144);
  for(const geoid of ['48215','06037','17031','12086','48301','02013','15001','11001','09110']){
    const id='US-'+geoid, rows=after.observations.filter(o=>o.geographyId===id);assert.ok(rows.some(o=>o.datasetId==='ACS5'),geoid);
    assert.deepEqual(read(`site-next/pulse/api/v1/places/${id}.json`).catalog,rows);
    assert.ok(coverage.counties.find((c:{id:string})=>c.id===id)?.boundaryAvailable,geoid);
  }
  const cbpRow=after.observations.find(o=>o.geographyId==='US-48215'&&o.datasetId==='CBP'&&o.date==='2023'&&o.industry?.code==='44-45')!;
  const comparisons=getIndustryComparisonV1(cbpRow,after.observations);assert.ok(comparisons.some(o=>o.geographyId==='US'));assert.ok(comparisons.some(o=>o.geographyId==='US-TX'));
  const beforeIds=new Set(before.observations.map(o=>o.id));
  for(const row of after.observations.filter(o=>!beforeIds.has(o.id)))assert.ok(!/[?&](key|UserID)=/i.test(row.sourceUrl));
});

test('non-retryable API failures and long Retry-After windows do not cause redundant traffic',async()=>{
  for(const response of [new Response('',{status:404}),new Response('',{status:429,headers:{'Retry-After':'120'}})]){
    let calls=0;
    await assert.rejects(fetchPublic(job.url,{key:'synthetic-secret',delay:async()=>{},request:async()=>{calls++;return response;}}));
    assert.equal(calls,1);
  }
});
