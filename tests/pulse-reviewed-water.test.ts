import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {REVIEWED_WATER_OBSERVATIONS as rows,WATER_SOURCE_REVIEW,withReviewedWater} from '../site-next/src/data/pulse-reviewed-water.ts';
import {observationChange} from '../site-next/src/pages/pulse/financial-model.ts';
import {comparisonMarkup} from '../site-next/src/pages/pulse/metric-presentation.ts';
import {renderSectorLocal} from '../site-next/src/pages/pulse/sector-intelligence.ts';
const snapshot=(id:string)=>JSON.parse(readFileSync(`site-next/pulse/api/v1/places/${id}.json`,'utf8'));
test('BMC same-release cells retain exact source units, dates and numerical changes',()=>{
 assert.equal(rows.filter(o=>o.datasetId==='BMC_BOTTLED_WATER').length,12);
 for(const key of ['retail','producer','volume'] as const){
  const current=rows.find(o=>o.metricId===`BMC:BW:${key}`&&o.date==='2025')!;
  const c=observationChange(current,rows),raw=WATER_SOURCE_REVIEW.bmcTable;
  assert.equal(c.previous?.valueNumeric,raw[2][key]);assert.equal(current.valueNumeric,raw[3][key]);
  assert.equal(c.percent,(raw[3][key]-raw[2][key])/raw[2][key]*100);assert.equal(c.direction,'up');
  assert.match(comparisonMarkup(current,rows),/Previous · 2024/);
 }
});
test('global estimate is never compared to projected 2026 value or a US series',()=>{
 const current=rows.find(o=>o.datasetId==='FACTMR_STILL_WATER'&&o.date==='2026')!;
 assert.equal(observationChange(current,rows).percent,null);
 assert.match(comparisonMarkup(current,rows),/Forecast, not observed growth/);
 assert.equal(observationChange(rows.find(o=>o.datasetId==='FACTMR_STILL_WATER'&&o.date==='2025')!,rows).previous,undefined);
});
test('additive reviewed data preserve every stored record and cannot leak US values into counties',()=>{
 for(const id of ['US','world','US-48061']){
  const old=snapshot(id),before=JSON.stringify(old.catalog),merged=withReviewedWater(old.catalog,id);
  assert.equal(JSON.stringify(old.catalog),before);
  assert.deepEqual(merged.slice(0,old.catalog.length),old.catalog);
  assert.ok(merged.every(o=>o.geographyId===id));assert.equal(withReviewedWater(merged,id).length,merged.length);
 }
 const html=renderSectorLocal(snapshot('world'),'water');
 assert.match(html,/Source review/);assert.match(html,/Original: Global bottled water market/);
 assert.ok(!html.includes('Comparison coverage'),'No empty trend card');assert.ok(!html.includes('<canvas'));
 const us=renderSectorLocal(snapshot('US'),'water');assert.match(us,/\$51.29B/);assert.match(us,/\+1.45%/);assert.match(us,/\$50.56B/);assert.match(us,/data-chart-type="bar"/);
});
test('a verified zero baseline allows an absolute movement but never a percentage',()=>{
 const a=rows.find(o=>o.metricId==='BMC:BW:retail'&&o.date==='2025')!,b=rows.find(o=>o.metricId===a.metricId&&o.date==='2024')!;
 const c=observationChange(a,[{...b,valueNumeric:0}]);assert.equal(c.percent,null);assert.equal(c.delta,a.valueNumeric);assert.equal(c.direction,'up');
});
