import{test}from'node:test';import assert from'node:assert/strict';import{readFileSync}from'node:fs';
import{SECTOR_POLICIES,sectorRows,sectorScope,sectorHistory,latestSectorObservations}from'../site-next/src/pages/pulse/sector-model.ts';
import{createSectorSnapshotLoader,renderSectorLocal,sectorRowsToCsv,allowsUSBenchmark}from'../site-next/src/pages/pulse/sector-intelligence.ts';
import type{CatalogObservation}from'../site-next/src/pulse/data-platform/schemas/metric.ts';
const place=(id:string)=>JSON.parse(readFileSync(`site-next/pulse/api/v1/places/${id}.json`,'utf8'));

test('every sector keeps exact geographic scope and explicit broad NAICS definitions',()=>{
 for(const id of ['US-48215','US-48201','US-06037','US-17031','US-12086','US-48301','US-31005']){
  const p=place(id),before=JSON.stringify(p.catalog);
  for(const policy of SECTOR_POLICIES){const selected=sectorRows([...p.catalog,...place('US').catalog],id,policy.id);assert.ok(selected.every(o=>o.geographyId===id));}
  // Automotive = the exact CBP car-service, dealer, towing and insurance industries; broad retail (44-45) never counts.
  assert.ok(sectorRows(p.catalog,id,'auto').every(o=>['NHTSA:FARS','FHWA:MV1','ACS5:B25046','NYDMV:REG','VIUS:2021'].includes(o.datasetId)||(o.datasetId==='CBP'&&/^(8111|81111|81112[12]|81119[128]|441110|441120|441320|488410|524210)$/.test(o.industry?.code??''))),'Broad retail is not automotive');
  assert.equal(sectorRows(p.catalog,id,'fuel').length,0,'Broad retail/mining is not fuel sales');
  for(const o of sectorRows(p.catalog,id,'food')){assert.ok(/^(445|311|3121)/.test(o.industry?.code??''),'Food is stores and makers, never restaurants or hotels');assert.equal(sectorScope(o,'food'),'specific');}
  assert.ok(sectorRows(p.catalog,id,'restaurant').every(o=>/^722/.test(o.industry?.code??'')||o.industry?.code==='72'),'Restaurant page: restaurants (722) or the labelled restaurants+hotels group (72)');
  
  assert.equal(sectorRows(p.catalog,id,'water').some(o=>o.metricId==='ACS5:B25064_001E'),false,'Rent is not a water-sector indicator');
  assert.equal(JSON.stringify(p.catalog),before);
 }
 assert.ok(sectorRows(place('US').catalog,'US','auto').some(o=>o.datasetId==='BEA:MVSALES'));
 assert.equal(allowsUSBenchmark(place('US-48215').node),true);assert.equal(allowsUSBenchmark(place('CA').node),false);assert.equal(allowsUSBenchmark(place('world').node),false);
});
test('snapshot loader deduplicates sector navigation and rejects geographic substitution',async()=>{
 let requests=0;const loader=createSectorSnapshotLoader(async()=>{requests++;return Response.json(place('US-48215'));});
 const[a,b]=await Promise.all([loader('US-48215'),loader('US-48215')]);assert.equal(requests,1);assert.equal(a,b);await loader('US-48215');assert.equal(requests,1);
 const bad=createSectorSnapshotLoader(async()=>Response.json(place('US-48201')));await assert.rejects(bad('US-48215'),/scope mismatch/);
 await assert.rejects(loader('../outside'),/Unknown catalog/);
});
test('sector history does not mix releases and original units remain available in CSV',()=>{
 const p=place('US-48215'),rows=sectorRows(p.catalog,p.node.id,'restaurant'),current=latestSectorObservations(rows)[0];
 const history=sectorHistory([...rows,{...current,id:'incompatible',date:'2025-Q3',releaseId:'other'}],current);
 assert.ok(history.every(o=>o.releaseId===current.releaseId));
 const csv=sectorRowsToCsv(rows);assert.match(csv,/geographyId,geoid/);assert.match(csv,/USD thousands/);assert.ok(!csv.includes('US_SAAR_MONTHLY'));
 const html=renderSectorLocal(p,'auto');assert.match(html,/Car repair &amp; maintenance|Car repair & maintenance/);assert.ok(!/data-geography="(?!US-48215")/.test(html),'county view shows only its own rows');
 const empty=renderSectorLocal(p,'restaurant','1900');assert.match(empty,/No stored match for 1900/);assert.ok(!empty.includes('data-observation-id='));
});

test('Italian sector headline sums only the sector\'s own non-overlapping divisions, with distinct plain names',async()=>{
 const {businessSummary}=await import('../site-next/src/pages/pulse/sector-intelligence.ts');
 const como=place('IT-PROV-013'),rows=(s:string)=>sectorRows(como.catalog,'IT-PROV-013',s);
 const food=businessSummary(rows('food'),'food')!;
 assert.deepEqual(food.items.map(i=>i.code).sort(),['C10','C11'],'restaurants (I56) are on the Restaurant page');
 assert.equal(food.total,food.items.reduce((n,i)=>n+i.active.valueNumeric!,0));
 assert.equal(new Set(food.items.map(i=>i.name)).size,2,'every row has its own plain name');
 const power=businessSummary(rows('electricity'),'electricity')!;
 assert.deepEqual(power.items.map(i=>i.code),['D35'],'parent D is not added to its child D35');
 const html=renderSectorLocal(como,'hotel');
 const {JSDOM}=await import('jsdom');const doc=new JSDOM(html).window.document;doc.querySelectorAll('[data-tech]').forEach(e=>e.remove());const simple=doc.body.textContent??'';
 assert.ok(!simple.includes('3,301'),'all hotels+restaurants context stays out of simple mode');
 assert.match(html,/not the number of hotels/);
});

test('car-service rows open named lists at region level as well as province level',()=>{
 for(const id of ['IT-REG-07','IT-PROV-009'])assert.match(renderSectorLocal(place(id),'auto'),/data-service-list="953110"/,`${id} rows are clickable`);
});

test('US named car-service lists (NY, CT, IL, TX): in their county, verified = current DMV licence, no personal names, no OSM records',async()=>{
 const {readdir,readFile}=await import('node:fs/promises');
 const dir='site-next/pulse/api/v1/business-lists',files=(await readdir(dir)).filter(f=>/^US-\d{5}\.json$/.test(f));
 assert.equal(files.filter(f=>f.startsWith('US-36')).length,62,'one list per New York county');
 assert.equal(files.filter(f=>f.startsWith('US-09')).length,9,'one list per Connecticut planning region');
 assert.equal(files.filter(f=>f.startsWith('US-17')).length,102,'one list per Illinois county');
 assert.equal(files.filter(f=>f.startsWith('US-48')).length,247,'Texas: one list per county with places (7 rural counties have none)');
 const owners=new Map<string,string>(),norm=(s:string)=>s.toUpperCase().replace(/['’]/g,'').replace(/[^A-Z0-9 ]/g,' ').split(/\s+/).filter(Boolean).join(' ');
 const csv=readFileSync('site-next/src/data/pulse-us-auto/cache/nydmv-facilities.csv','utf8').split('\n').slice(1);
 for(const line of csv){const c=line.split(',');if(c.length>9)owners.set(c[0],norm(`${c[8]} ${c[9]}`));} // facility # -> owner (comparison only)
 for(const f of files){
  const list=JSON.parse(await readFile(`${dir}/${f}`,'utf8')),id=f.slice(0,-5),built=list.generatedAt.slice(0,10);
  assert.equal(list.provinceId,id);
  if(id.startsWith('US-17'))assert.match(list.note,/The City of Chicago makes no claims as to the content, accuracy, timeliness, or completeness/,'Chicago terms require their disclaimer');
  for(const b of list.businesses){
   assert.equal(b.comuneId,id,`${b.name} sits in ${id}`);
   assert.ok(!String(b.id).startsWith('osm:'),'ODbL records are corroboration only');
   if(b.tier==='verified')assert.ok(b.evidence.licence?.licences.some((l:{expires:string})=>l.expires>=built),`${b.name}: verified needs a current DMV licence`);
   if(b.tier==='crosschecked')assert.ok(new Set(b.evidence.sources.map((s:{dataset:string})=>s.dataset).filter((d:string)=>d!=='Overture')).size+(b.evidence.alsoOnOpenStreetMap?1:0)>=2,`${b.name}: two independent sources`);
   // Same rule as the build: a register name equal to its owner's is published only for an organisation (INC, LLC, CO…).
   if(String(b.id).startsWith('ctdmv:'))assert.ok(!['MAHER ROBERT E','STEVEN LINGENHELD','AUCLAIR GEORGE E'].includes(norm(b.name)),`${b.id}: a person's own name is not published`);
   if(String(b.id).startsWith('nydmv:')&&!/\b(INC|LLC|CORP|CORPORATION|LTD|CO|LP|LLP|PC)\b/.test(norm(b.name)))assert.notEqual(norm(b.name),owners.get(String(b.id).split(':')[1]),`${b.id}: a person's own name is not published`);
  }
  for(const [code,c] of Object.entries(list.coverage) as [string,{listed:number}][])assert.equal(c.listed,list.businesses.filter((b:{service:string})=>b.service===code).length);
 }
});

test('US vehicles: implausible FHWA state rows are withheld; NY DMV body groups add up to the total everywhere',()=>{
 const rows=JSON.parse(readFileSync('site-next/src/data/pulse-us-auto/us-vehicles.json','utf8')).observations as {geographyId:string;metricId:string;valueNumeric:number}[];
 assert.ok(!rows.some(o=>o.geographyId==='US-NY'&&o.metricId.startsWith('FHWA:MV1')),'NY 2024 FHWA total (+124% in a year, double the DMV register) is not published');
 const byGeo=new Map<string,Map<string,number>>();
 for(const o of rows.filter(o=>o.metricId.startsWith('NYDMV:REG:')))(byGeo.get(o.geographyId)??byGeo.set(o.geographyId,new Map()).get(o.geographyId)!).set(o.metricId.split(':')[2],o.valueNumeric);
 assert.equal(byGeo.size,63,'New York State and its 62 counties');
 for(const [geo,m] of byGeo)assert.equal([...m].filter(([k])=>k!=='TOTAL').reduce((n,[,v])=>n+v,0),m.get('TOTAL'),geo);
});

test('Coverage map: the ready list is generated from what is published, never typed by hand',async()=>{
 const {readdir}=await import('node:fs/promises');
 const api='site-next/pulse/api/v1',lists=await readdir(`${api}/business-lists`);
 const {ready}=JSON.parse(readFileSync(`${api}/coverage/ready.json`,'utf8')) as {ready:{id:string;areas:number;sectors:string[]}[]};
 const states=new Set(lists.map(f=>/^(US-[A-Z]{2})-counties\.json$/.exec(f)?.[1]).filter(Boolean));
 assert.deepEqual(ready.filter(r=>r.id.startsWith('US-')).map(r=>r.id).sort(),[...states].sort(),'every state with published lists is shown, and only those');
 assert.equal(ready.find(r=>r.id==='IT')?.areas,lists.filter(f=>/^IT-PROV-\d{3}\.json$/.test(f)).length);
 const outlines=JSON.parse(readFileSync(`${api}/coverage/us-states.json`,'utf8')) as {features:unknown[]};
 assert.equal(outlines.features.length,51,'50 states + DC (territories are not in the catalog)');
});

test('Restaurant and Food pages keep employer and owner-only counts separate, never summed',()=>{
 const p=place('US-48215'),get=(m:string)=>p.catalog.find(o=>o.metricId===m)?.valueNumeric;
 assert.equal(get('CBP:NAICS2017:722:ESTAB:EMPSZES001:LFO001'),1226,'CBP 2023 county file = Census API');
 assert.equal(get('NES:NAICS2022:722:ESTAB'),3154,'NES 2022 county file = Census API');
 const html=renderSectorLocal(p,'restaurant');
 assert.match(html,/Do not add them together/);assert.ok(!html.includes('4,380'),'1,226 + 3,154 is never shown as a total');
 assert.ok(sectorRows(p.catalog,p.node.id,'food').every(o=>!/^72/.test(o.industry?.code??'')),'no restaurants or hotels on Food');
});
