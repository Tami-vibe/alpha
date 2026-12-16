import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {chartHistory,mayConnect} from '../site-next/src/pages/pulse/chart-history.ts';
import {metricSeries} from '../site-next/src/pages/pulse/county-overview.ts';
import {observationChange} from '../site-next/src/pages/pulse/financial-model.ts';
import {countyCoverage} from '../site-next/src/pages/pulse/county-coverage.ts';
import {auditSourceSamples,SAMPLE_COUNTIES} from '../scripts/pulse-source-samples.ts';
const place=(id:string)=>JSON.parse(readFileSync(`site-next/pulse/api/v1/places/US-${id}.json`,'utf8'));

test('pilot-only historical observations remain preserved as shared county coverage expands',()=>{
 const h=place('48215').catalog,r=place('48201').catalog;
 assert.ok(h.length>=776);assert.ok(r.length>=216);
 const pilotDatasets=['CAINC1','CAGDP1','CAEMP25N','Census:QWI','Census:Economic Census'];
 const pilot=h.filter((o:{datasetId:string})=>pilotDatasets.includes(o.datasetId));
 assert.equal(pilot.length,400);
 const originalAcs=JSON.parse(readFileSync('artifacts/pulse-foundation/before.json','utf8')).observations.filter((o:{datasetId:string;geographyId:string})=>o.datasetId==='ACS1'&&o.geographyId==='US-48215');
 const indexed=new Map(h.map((o:{id:string})=>[o.id,o]));
 assert.equal(originalAcs.length,160);for(const row of originalAcs){const actual=indexed.get(row.id) as {metadata?:unknown};assert.ok(actual);const{metadata,...original}=actual;assert.deepEqual(original,row);}
});

test('same-release annual GDP is sorted and connected for all sample counties without changing approval flags',()=>{
 for(const id of SAMPLE_COUNTIES){const p=place(id),rows=metricSeries(p.catalog,'gdp'),before=JSON.stringify(p.catalog),plot=chartHistory(rows.slice().reverse());
   assert.ok(plot.connectedPairs>=4,id);assert.equal(plot.gaps,0);assert.equal(plot.series.at(-1)?.date,'2024');
   assert.equal(JSON.stringify(p.catalog),before);
   const c=observationChange(rows.at(-1)!,rows);
   if(id==='48215')assert.equal(c.percent,(24238655-23626970)/23626970*100);
   else assert.equal(c.percent,null,'Plot continuity must not silently override percentage-change restrictions');
 }
});

test('missing years, source definitions, partials, suppression and release/vintage changes break lines',()=>{
 const rows=metricSeries(place('48201').catalog,'gdp'),a=rows[0],b=rows[1];assert.ok(mayConnect(a,b));
 const plan=chartHistory([rows[4],rows[0],rows[1],rows[3]]);assert.equal(plan.gaps,1);assert.deepEqual(plan.connectedIntervals,[true,false,false,true]);
 for(const patch of [{unit:'USD'}, {methodology:'different'}, {sourceGeoFIPS:'48000'}, {releaseId:'different'}, {partial:true}, {qualityFlag:'5'}, {industry:{classification:'NAICS' as const,code:'00',vintage:'2017',sector:'total',dimensions:{}}}])assert.equal(mayConnect(a,{...b,...patch}),false);
 assert.equal(chartHistory([{...a,valueNumeric:undefined},b]).connectedPairs,0);
});

test('coverage distinguishes scoped histories, official-source provenance and explicit missing cells',()=>{
 for(const id of SAMPLE_COUNTIES){const p=place(id),c=countyCoverage(p.catalog,p.providerCoverage);assert.equal(c.records,p.catalog.length);assert.equal(c.officialSourceRecords+c.attributedRecords,c.records);assert.ok(c.indicators.every(i=>i.geoid===id));
 const gdp=c.indicators.find(i=>i.metricId.startsWith('BEA:CAGDP1:1'))!;assert.ok(gdp.connectedPairs>0);
 if(id!=='48215'){assert.equal(gdp.changeComparable,false);assert.match(gdp.limitation,/earlier official history/i);}
 }
 const p=place('31005'),c=countyCoverage(p.catalog,p.providerCoverage);const missing=c.indicators.filter(i=>i.datasetId==='BPS_MONTHLY'&&i.numericRecords===0);assert.ok(missing.length>0);assert.ok(missing.every(i=>i.availability!=='available'));
});

test('official archived source samples match urban, suburban and rural observations across four states',()=>{
 const evidence=auditSourceSamples();assert.equal(evidence.failed,0,JSON.stringify(evidence.checks.filter(c=>!c.pass)));assert.equal(evidence.passed,220);assert.equal(evidence.counties.length,5);
 assert.ok(evidence.checks.some(c=>c.geoid==='48201'&&c.provider==='BEA'));assert.ok(evidence.checks.some(c=>c.geoid==='08035'&&c.provider==='CBP'));assert.ok(evidence.checks.some(c=>c.geoid==='31005'&&c.value===null));
});
