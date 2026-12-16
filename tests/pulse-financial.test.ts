import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {formatFinancialValue as fmt,formatObservation,observationChange,sameSeries} from '../site-next/src/pages/pulse/financial-model.ts';
import {changeMarkup,metricSeries} from '../site-next/src/pages/pulse/county-overview.ts';
import {availablePeriods,filterCatalog,latestAvailablePeriod} from '../site-next/src/pages/pulse/catalog-filters.ts';
import type {CatalogObservation} from '../site-next/src/pulse/data-platform/schemas/metric.ts';
const county=(id:string):CatalogObservation[]=>JSON.parse(readFileSync(`site-next/pulse/api/v1/places/${id}.json`,'utf8')).catalog;
const rows=county('US-48215');
const base=rows.find(o=>o.metricId==='BEA:CAGDP1:1'&&o.date==='2024')!;
const previous=rows.find(o=>o.metricId===base.metricId&&o.date==='2023')!;

test('shared formatter scales currency, counts and only explicitly fractional percentages',()=>{
  for(const [value,unit,expected] of [
    [11196170,'USD thousands','$11.20B'],[2269,'USD / month','$2,269/month'],
    [303815,'jobs','303,815 jobs'],[54.8,'%','54.8%'],[0.0548,'ratio','0.0548 ratio'],
    [0.0548,'fractional ratio','5.48%'],[1.234,'USD trillions','$1.23T'],
    [1234567,'EUR','€1.23M'],[2300,'CAD / month','CA$2,300/month'],
    [-1200,'USD','-$1,200'],[0,'housing units','0 housing units'],
  ] as const)assert.equal(fmt({value,unit}),expected);
  assert.equal(fmt({value:0.0548,unit:'ratio',fractionalRatio:true}),'5.48%');
  assert.equal(fmt({value:undefined,unit:'USD'}),'Unavailable');
  assert.equal(fmt({value:Infinity,unit:'USD'}),'Unavailable');
});

test('verified change uses signed denominator and preserves raw figures',()=>{
  const before=JSON.stringify(rows),c=observationChange(base,rows);
  assert.equal(c.previous?.date,'2023');assert.equal(c.percent,(24238655-23626970)/23626970*100);
  assert.equal(c.direction,'up');assert.equal(formatObservation(base),'$24.24B');
  assert.equal(JSON.stringify(rows),before);
  const a={...base,valueNumeric:-5},b={...previous,valueNumeric:-10};
  assert.equal(observationChange(a,[b]).percent,-50);
  assert.equal(observationChange(a,[b]).direction,'up');
  assert.equal(observationChange({...base,valueNumeric:previous.valueNumeric},[previous]).direction,'flat');
});

test('comparison rejects zero, missing, suppression, forecasts, partials, unapproved flags and gaps',()=>{
  const pairs:[CatalogObservation,CatalogObservation][]=[
    [base,{...previous,valueNumeric:0}], [base,{...previous,valueNumeric:undefined}],
    [{...base,qualityFlag:'5'},previous],[base,{...previous,qualityFlag:'11'}],
    [{...base,status:'forecast'},previous], [{...base,partial:true},previous],
    [{...base,comparisonEligible:false},previous],[{...base,comparisonEligible:undefined},previous],
    [{...base,methodology:undefined},{...previous,methodology:undefined}],
    [base,{...previous,date:'2022',year:2022}],
    [{...base,cadence:'five-year',date:'2020–2024'},{...previous,cadence:'five-year',date:'2019–2023'}],
  ];
  for(const [a,b]of pairs)assert.equal(observationChange(a,[b]).percent,null,JSON.stringify([a.id,a.date,b.date,a.comparisonEligible]));
});

test('comparisons cannot cross provider, geography, unit, methodology, release or industry vintage',()=>{
  const changes:Partial<CatalogObservation>[]=[{source:'Other'},{sourceUrl:'https://other.test/'},{geographyId:'US-06037'},{unit:'USD'},{originalUnit:'USD'},{methodology:'different'},{datasetId:'other'},{metricId:'other'},{boundaryVintage:'other'},{industry:{classification:'NAICS',code:'00',vintage:'2017',sector:'total',dimensions:{}}}];
  for(const change of changes){assert.equal(sameSeries(base,{...previous,...change}),false);assert.equal(observationChange(base,[{...previous,...change}]).percent,null);}
  assert.equal(observationChange(base,[{...previous,statusBasis:'a different release'}]).percent,null);
});

test('monthly and quarterly comparisons handle year boundaries without changing cadence',()=>{
  for(const [cadence,currentDate,previousDate] of [['month','2026-01','2025-12'],['quarter','2026-Q1','2025-Q4']] as const){
    const a={...base,cadence,date:currentDate,valueNumeric:110,year:2026},b={...previous,cadence,date:previousDate,valueNumeric:100,year:2025};
    assert.equal(observationChange(a,[b]).percent,10);
  }
});

test('available periods depend on category/status/search; conflicting selections never silently substitute',()=>{
  const filters={sector:'Business applications'};
  assert.ok(availablePeriods(rows,filters).includes('2025'));
  assert.ok(!availablePeriods(rows,filters).includes('2026-09'));
  assert.equal(filterCatalog(rows,{...filters,date:'2026-09'}).length,0);
  assert.equal(latestAvailablePeriod(rows,{...filters,date:'2026-09'}),'2025');
  assert.equal(filterCatalog(rows,{}).length,rows.length);assert.ok(rows.length>=776);
  assert.equal(latestAvailablePeriod(rows,{search:'no-such-metric'}),undefined);
  assert.equal(filterCatalog(rows,{search:'BPS:MONTHLY:UNITS',date:'2026-09'})[0]?.valueNumeric,496);
});

test('five counties retain local series, explicit ACS5 windows and release-specific BEA definitions',()=>{
  const evidence=[];
  for(const id of ['US-48215','US-06037','US-17031','US-48261','US-31005']){
    const records=county(id), before=JSON.stringify(records);
    const metrics=(['jobs','earnings','applications','units','income','gdp'] as const).map(key=>{
      const series=metricSeries(records,key),current=series.at(-1);
      assert.ok(series.every(o=>o.geographyId===id));
      if(key==='gdp'||key==='income')assert.ok(current,`${id} ${key}`);
      if(key==='income') {
        const annual=records.some(o=>o.metricId==='ACS1:B19013_001E');
        assert.equal(current?.datasetId,annual?'ACS1':'ACS5');
        assert.equal(current?.cadence,annual?'year':'five-year');
      }
      const c=current?observationChange(current,records):undefined;
      if(id!=='US-48215')assert.equal(c?.percent??null,null,'Never override catalog comparability flags');
      return {key,id:current?.id??null,value:current?formatObservation(current):'Unavailable',period:current?.date??null,percent:c?.percent??null,reason:c?.reason??'No stored record'};
    });
    assert.equal(JSON.stringify(records),before);evidence.push({geography:id,count:records.length,metrics});
  }
  writeFileSync('artifacts/pulse-financial-experience/five-county-evidence.json',JSON.stringify(evidence,null,2));
});

test('same provider source files may vary by observation year without discarding stored history',()=>{
  const a={...base,sourceUrl:'https://api.census.gov/data/2024/acs/acs1'},b={...previous,sourceUrl:'https://api.census.gov/data/2023/acs/acs1'};
  assert.equal(sameSeries(a,b),true);
  assert.equal(metricSeries(rows,'income').find(r=>r.date==='2024')?.valueNumeric,56720);
  assert.equal(metricSeries(rows,'units').length,9);
});


test('cost changes use contextual neutral presentation instead of a good/bad color',()=>{
  const html=changeMarkup(base,[previous],true);
  assert.match(html,/pulse-verified-change--context/);
  assert.match(html,/↑ \+2.59%/);
  assert.ok(!html.includes('pulse-verified-change--up'));
});
