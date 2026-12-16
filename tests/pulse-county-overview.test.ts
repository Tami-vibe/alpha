import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {countySeries, COUNTY_METRICS, periodOrder} from '../site-next/src/pages/pulse/county-overview.ts';
import type {CatalogObservation} from '../site-next/src/pulse/data-platform/schemas/metric.ts';
const rows: CatalogObservation[] = JSON.parse(readFileSync('site-next/pulse/api/v1/places/US-48215.json','utf8')).catalog;

test('county latest snapshot uses exact published series and actual observation periods',()=>{
  const before=JSON.stringify(rows);
  for (const [key,period,value] of [
    ['jobs','2026-Q1',303815],['earnings','2025-Q4',4022],
    ['applications','2025',9978],['units','2026-09',496],['income','2025',55872],
  ] as const) {
    const latest=countySeries(rows,COUNTY_METRICS[key]).at(-1);
    assert.ok(latest);assert.equal(latest.date,period);assert.equal(latest.valueNumeric,value);
    assert.equal(latest.geographyId,'US-48215');assert.ok(latest.sourceUrl.startsWith('https://'));
  }
  assert.equal(JSON.stringify(rows),before,'Presentation must not mutate source rows');
});

test('latest selection excludes missing numeric cells and forecasts; periods are not sorted by retrieval time',()=>{
  const base=rows.find(o=>o.metricId===COUNTY_METRICS.jobs)!;
  const fixtures:CatalogObservation[]=[
    {...base,id:'older',date:'2025-Q4',year:2025,valueNumeric:10,retrievedAt:'2026-12-01T00:00:00Z'},
    {...base,id:'latest',date:'2026-Q1',year:2026,valueNumeric:20,retrievedAt:'2026-10-01T00:00:00Z'},
    {...base,id:'missing',date:'2026-Q2',year:2026,value:'unavailable',valueNumeric:undefined},
    {...base,id:'forecast',date:'2026-Q3',year:2026,valueNumeric:30,status:'forecast'},
  ];
  assert.equal(countySeries(fixtures,base.metricId).at(-1)?.id,'latest');
  assert.deepEqual(countySeries([],base.metricId),[]);
  assert.ok(periodOrder({...base,date:'2020–2024',year:2020})>periodOrder({...base,date:'2023',year:2023}));
});

test('county trend selection never merges incompatible units, datasets or geographies',()=>{
  const base=rows.find(o=>o.metricId===COUNTY_METRICS.units)!;
  const series=countySeries([
    {...base,id:'match',date:'2026-09',year:2026},
    {...base,id:'different-unit',date:'2026-08',unit:'USD'},
    {...base,id:'different-dataset',date:'2026-08',datasetId:'other'},
    {...base,id:'different-county',date:'2026-08',geographyId:'US-06037'},
  ],base.metricId);
  assert.deepEqual(series.map(o=>o.id),['match']);
});

test('overview trend lines never merge industries: one series per line, unique periods',async()=>{
  const {overviewTrendGroups}=await import('../site-next/src/pages/pulse/chart-history.ts');
  const como:CatalogObservation[]=JSON.parse(readFileSync('site-next/pulse/api/v1/places/IT-PROV-013.json','utf8')).catalog;
  const groups=overviewTrendGroups(como);
  for(const g of groups){
    assert.equal(new Set(g.map(o=>o.industry?.code??'')).size,1,'one industry per line');
    assert.equal(new Set(g.map(o=>o.date)).size,g.length,'one point per period');
  }
  const registered=groups.find(g=>g[0].metricId==='MOVIMPRESE:REGISTRATE')!;
  assert.ok(registered.every(o=>o.industry?.code==='TOTAL'),'overview shows all-industry total');
  assert.ok(registered.every(o=>o.valueNumeric!>40000),'Latest and Peak come from the same total series');
});
