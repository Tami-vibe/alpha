import { test } from 'node:test';
import italyData from '../site-next/src/data/pulse-italy/observations.json' with {type:'json'};
/** Italy rows join the catalog by design (handlers.ts getCatalogV1); counts below stay exact, Italy included. */
const ITALY=italyData.observations as {id:string;geographyId:string;metricId:string}[];
import preservation from '../site-next/src/data/pulse-preservation.json' with {type:'json'};
/** Legacy records withdrawn on purpose (listed with reason in the preservation lock); every other legacy record must remain. */
const WITHDRAWN=(preservation as {withdrawn?:{id:string;metricId:string}[]}).withdrawn??[];
import assert from 'node:assert/strict';
import { validateDataset, validateMetric } from '../site-next/src/pulse/data-platform/validation/validate.ts';
import { inferStatus, type CatalogObservation } from '../site-next/src/pulse/data-platform/schemas/metric.ts';
import { ATLAS_METRICS } from '../site-next/src/pulse/data-platform/schemas/geography.ts';
import { getMetricsV1, getGeographyV1, getSourcesV1, getCountryBundle, listCountryIsos } from '../site-next/src/pulse/data-platform/api/v1/handlers.ts';

test('inferStatus distinguishes forecast language from actuals', () => {
  assert.equal(inferStatus('2026', 'US travel spending, 2026 forecast'), 'forecast');
  assert.equal(inferStatus('Sep 2026', 'US consumer spending'), 'actual');
  assert.equal(inferStatus('2026', 'Food share', 'estimate of household budgets'), 'estimate');
  assert.equal(inferStatus('2026-2036', 'Cairo added consumer spending'), 'forecast');
});

test('validateMetric requires https source URLs', () => {
  const issues = validateMetric({
    id: 'x',
    label: 'Test',
    value: '1',
    source: 'Test',
    sourceUrl: 'http://example.com',
    period: '2026',
    lastUpdated: '2026-11-19',
    status: 'actual',
  });
  assert.ok(issues.some(i => i.field === 'sourceUrl'));
});

test('v1 metrics serialize verified Pulse entries without empty ids', () => {
  const { metrics, issues } = getMetricsV1();
  assert.ok(metrics.length > 20);
  assert.equal(issues.filter(i => i.field === 'id' && i.message === 'duplicate id').length, 0);
  assert.ok(metrics.every(m => m.sourceUrl.startsWith('https://')));
});

test('atlas geography only includes places with verified numeric values', () => {
  const { points } = getGeographyV1();
  assert.ok(points.length >= 8);
  assert.ok(points.every(p => Number.isFinite(p.value)));
  for (const metric of ATLAS_METRICS) {
    assert.ok(metric.places.length > 0, metric.id);
  }
});

test('source registry flags report-based providers for redistribution review', () => {
  const { sources } = getSourcesV1();
  assert.ok(sources.length > 5);
  assert.ok(sources.some(s => s.redistribution === 'review-required'));
});

test('validateDataset catches duplicate ids', () => {
  const sample = {
    id: 'dup',
    label: 'A',
    value: '1',
    source: 'S',
    sourceUrl: 'https://example.com',
    period: '2026',
    lastUpdated: '2026-11-19',
    status: 'actual' as const,
  };
  const issues = validateDataset([sample, { ...sample }]);
  assert.ok(issues.some(i => i.message === 'duplicate id'));
});

test('getCountryBundle returns verified SA retail figure and empty for uncovered ISO', () => {
  const sa = getCountryBundle('SA');
  assert.equal(sa.iso, 'SA');
  assert.ok(sa.available);
  assert.ok(sa.atlasPoints.some(p => p.metricId === 'gcc-retail' && p.value === 120));
  assert.ok(listCountryIsos().includes('SA'));

  const empty = getCountryBundle('AQ');
  assert.equal(empty.available, false);
  assert.equal(empty.figureCount, 0);
});

import { GEO_NODES, getGeoSnapshot, getGeoAncestors, getGeoChildren } from '../site-next/src/pulse/data-platform/schemas/hierarchy.ts';
test('hierarchy has unique identities, valid parents and four-level paths', () => {
  assert.equal(new Set(GEO_NODES.map(n => n.id)).size, GEO_NODES.length);
  for (const n of GEO_NODES) {
    if (n.parentId) assert.ok(GEO_NODES.some(p => p.id === n.parentId));
    assert.ok(n.sourceUrl.startsWith('https://'));
  }
  assert.deepEqual(getGeoAncestors('US-06037').map(n => n.level), ['global', 'country', 'admin1', 'admin2']);
  assert.equal(getGeoChildren('CA')[0].localType, 'Province');
  assert.equal(getGeoChildren('world').find(n=>n.id === 'EU')!.level, 'aggregate');
});
test('missing subnational data never inherits national observations', () => {
  assert.ok(getGeoSnapshot('US')!.metrics.length);
  for (const id of ['US-06037', 'CA-3520', 'GB-E09000033']) {
    const snapshot = getGeoSnapshot(id)!;
    assert.deepEqual(snapshot.metrics, []);
    assert.deepEqual(snapshot.atlasPoints, []);
    assert.equal(snapshot.coverage.metrics, 'unavailable');
  }
  assert.equal(getGeoSnapshot('INVALID'), null);
});

test('reusable snapshot accepts exact-place observations without inheriting them', () => {
  const observations = [{ geographyId: 'US-CA', id: 'fixture', label: 'Test fixture', value: '12', source: 'Fixture', sourceUrl: 'https://example.com', period: '2025', lastUpdated: '2026-11-19', status: 'actual' as const }];
  assert.equal(getGeoSnapshot('US-CA', observations)!.metrics.length, 1);
  assert.equal(getGeoSnapshot('US-06037', observations)!.metrics.length, 0);
});

import { getMarketWatch } from '../site-next/src/pulse/data-platform/api/v1/market-watch.ts';
test('Italy never receives other-country, global or shared aggregate observations', () => {
  const italy = getGeoSnapshot('IT')!;
  assert.ok(italy);
  assert.ok(italy.metrics.every(m => m.countries?.length === 1 && m.countries[0] === 'IT'));
  assert.ok(italy.atlasPoints.every(p => p.iso === 'IT'));
  for (const metric of ATLAS_METRICS) assert.deepEqual(getMarketWatch(italy, metric), []);
});
test('national metrics exclude shared aggregates for every cataloged country', () => {
  for (const country of getGeoChildren('world').filter(n=>n.level === 'country')) {
    const snapshot = getGeoSnapshot(country.id)!;
    for (const m of snapshot.metrics) {
      if (m.countries?.length) assert.deepEqual(m.countries, [country.id]);
      else assert.equal(m.geographyId, country.id);
    }
  }
});
test('monitor scopes rows exactly and never invents a change from a snapshot', () => {
  const fuel = ATLAS_METRICS.find(m => m.id === 'africa-fuel')!;
  const world = getMarketWatch(getGeoSnapshot('world')!, fuel);
  assert.ok(world.length > 5);
  for (const row of world) {
    assert.equal(row.change, null);
    assert.equal(row.comparisonPeriod, null);
    assert.equal(row.direction, 'neutral');
  }
  assert.deepEqual(getMarketWatch(getGeoSnapshot('US')!, fuel), []);
  assert.equal(getMarketWatch(getGeoSnapshot('MW')!, fuel).length, 1);
  assert.deepEqual(getMarketWatch(getGeoSnapshot('US-CA')!, fuel), []);
  const food = ATLAS_METRICS.find(m => m.id === 'food-share')!;
  assert.equal(getMarketWatch(getGeoSnapshot('US')!, food)[0].unit, '% of disposable income');
});


import { getCatalogV1 } from '../site-next/src/pulse/data-platform/api/v1/handlers.ts';
import { REVIEWED_WATER_OBSERVATIONS } from '../site-next/src/data/pulse-reviewed-water.ts';
import { PULSE_DATASETS } from '../site-next/src/data/pulse-timeseries.ts';
import { GLOBE_LABELS } from '../site-next/src/data/pulse.ts';
import { getHistoricalMonitor } from '../site-next/src/pulse/data-platform/api/v1/market-watch.ts';
test('catalog conserves every scalar record and numeric source cell without atlas duplication', () => {
  const c=getCatalogV1();
  assert.equal(c.sourceRecordCount,5173-WITHDRAWN.length+REVIEWED_WATER_OBSERVATIONS.length+ITALY.length);
  assert.equal(c.uniqueMetricKeys,148-new Set(WITHDRAWN.map(w=>w.metricId)).size+new Set(REVIEWED_WATER_OBSERVATIONS.map(o=>o.metricId)).size+new Set(ITALY.map(o=>o.metricId)).size);
  assert.equal(new Set(c.observations.map(o=>o.id)).size,5173-WITHDRAWN.length+REVIEWED_WATER_OBSERVATIONS.length+ITALY.length);
  assert.equal(c.observations.filter(o=>o.datasetId === 'pulse').length,69-WITHDRAWN.filter(w=>w.id.startsWith('scalar:')).length);
  for (const m of getMetricsV1().metrics) {
    const row=c.observations.find(o=>o.id===`scalar:${m.id}`)!;
    assert.deepEqual([row.label,row.value,row.date,row.source,row.sourceUrl],[m.label,m.value,m.period,m.source,m.sourceUrl]);
  }
  for (const d of PULSE_DATASETS) {
    const rows=c.observations.filter(o=>o.datasetId === d.id);
    assert.equal(rows.length,d.data.length,d.id);
    assert.deepEqual(rows.map(o=>o.valueNumeric),d.data.map(p=>p.y));
  }
  for (const g of GLOBE_LABELS) assert.ok(c.observations.some(o=>o.id === `scalar:${g.id}`));
  assert.ok(c.observations.every(o=>o.sourceUrl.startsWith('https://') && o.date && o.unit && o.sector));
});
test('complete catalog has strict geographic, sector, period and status filters', () => {
  assert.equal(getCatalogV1({geographyId:'IT'}).observations.length,ITALY.filter(o=>o.geographyId==='IT').length);
  assert.equal(getCatalogV1({geographyId:'US'}).observations.length,171-WITHDRAWN.length+REVIEWED_WATER_OBSERVATIONS.filter(o=>o.geographyId==='US').length);
  assert.equal(getCatalogV1({geographyId:'EU'}).observations.length,27);
  assert.equal(getCatalogV1({geographyId:'CN',metricId:'CHINA_LUXURY_SHARE'}).observations.length,4);
  const rows=getCatalogV1({geographyId:'US',sector:'fuel',status:'actual',date:'Oct 2026'}).observations;
  assert.ok(rows.length);
  assert.ok(rows.every(o=>o.geographyId === 'US' && o.sector === 'fuel' && o.status === 'actual' && o.date === 'Oct 2026'));
  const markets=getCatalogV1({level:'statistical'}).observations.filter(o=>o.geographyId.includes('-MARKET-'));
  assert.equal(markets.length,4);
  assert.ok(markets.every(o=>o.geographyId.startsWith('US-MARKET-')));
  assert.equal(getGeoSnapshot('US-CA')!.catalog.length,96);
  assert.equal(getGeoSnapshot('US-MARKET-NYC')!.catalog.length,1);
});
test('monitor calculations only compare consecutive complete actual source periods', () => {
  const us=getHistoricalMonitor(getGeoSnapshot('US')!);
  const clothing=us.find(r=>r.latest.datasetId === 'US_CLOTHING_MONTHLY')!;
  assert.ok(Math.abs(clothing.change! - ((28.3-27.8)/27.8*100))<1e-10);
  assert.equal(clothing.previous!.date,'Jun 2026');
  assert.equal(us.find(r=>r.latest.datasetId === 'US_FUEL_MONTHLY')!.change,null);
  assert.equal(us.find(r=>r.latest.datasetId === 'US_TRAVEL_HISTORY')!.change,null);
  assert.ok(!getHistoricalMonitor(getGeoSnapshot('EU')!).some(r=>r.latest.datasetId === 'EU_BEV_SHARE'));
  const europe=getHistoricalMonitor(getGeoSnapshot('EU')!).find(r=>r.latest.datasetId === 'EU_ELECTRICITY_SEMESTERS')!;
  assert.equal(europe.change,null);
  assert.equal(europe.latest.comparisonEligible,false);
  assert.equal(europe.previous!.date,'H2 2025');
});

test('explicit source place scopes override broad country and regional tags without losing records',()=>{
  const record=(id:string)=>getCatalogV1().observations.find(o=>o.id === `scalar:${id}`)!;
  assert.equal(record('eu-electricity-highest').geographyId,'IE');
  assert.equal(record('nyc-adr-worldcup').geographyId,'US-CITY-NYC');
  assert.equal(record('cairo-growth').geographyId,'EG-CITY-CAIRO');
  assert.equal(record('eu-revpar-growth').geographyId,'Europe');
  assert.equal(record('gcc-growth').geographyId,'GCC');
  assert.equal(record('mena-fmcg').geographyId,'AE-SA');
  assert.ok(!getCountryBundle('US').metrics.some(m=>m.id === 'nyc-adr-worldcup'));
  assert.ok(getCountryBundle('IE').metrics.some(m=>m.id === 'eu-electricity-highest'));
  assert.equal(getCatalogV1().observations.length,5173-WITHDRAWN.length+REVIEWED_WATER_OBSERVATIONS.length+ITALY.length);
});

test('catalog index supports all requested dimensions without unit conversion or aggregation',()=>{
  const rows=getCatalogV1({geographyId:'US',level:'country',metricId:'US_FUEL_MONTHLY',sector:'fuel',date:'Jan 2026',unit:'USD / gallon',source:'EIA',status:'actual'}).observations;
  assert.equal(rows.length,1);
  assert.equal(rows[0].valueNumeric,2.8);
  assert.equal(getCatalogV1({geographyId:'IE'}).observations.length,1);
  assert.equal(getCatalogV1({geographyId:'US-CITY-NYC'}).observations.length,1);
  assert.equal(getCatalogV1({geographyId:'EG-CITY-CAIRO'}).observations.length,1);
  assert.ok(getCatalogV1().observations.every(o=>o.unit));
});

import { explainMetric } from '../site-next/src/pulse/data-platform/schemas/metric.ts';
test('official BEA estimates cover 50 states and DC, preserve units and verified release values',()=>{
  const official=getCatalogV1().observations.filter(o=>o.provenance==='official-bea');
  assert.equal(official.length,4992);
  const stateIds=[...new Set(official.filter(o=>o.level==='admin1').map(o=>o.geographyId))];
  assert.equal(stateIds.length,51);
  for(const id of stateIds) assert.equal(official.filter(o=>o.geographyId===id).length,96);
  const counties=GEO_NODES.filter(n=>n.countryCode==='US' && n.level==='admin2' && !n.historical);
  assert.equal(counties.length,3144);
  assert.ok(counties.every(n=>!official.some(o=>o.geographyId===n.id)));
  assert.equal(official.find(o=>o.id==='BEA:SAPCE1:US-CA:1:2025')!.valueNumeric,2757868.2);
  assert.equal(official.find(o=>o.id==='BEA:SAPCE2:US-CA:1:2025')!.valueNumeric,70076);
  assert.ok(official.every(o=>o.status==='estimate' && o.statusBasis.includes('2026-09-30') && o.date.match(/^202[45]$/)));
  assert.equal(getGeoSnapshot('US-CA')!.catalog.length,96);
  assert.equal(getGeoSnapshot('US-06037')!.catalog.length,0);
  const ca=getHistoricalMonitor(getGeoSnapshot('US-CA')!).find(r=>r.latest.metricId==='BEA:SAPCE1:1')!;
  assert.equal(Number(ca.change!.toFixed(1)),4.2);
  const fl=getHistoricalMonitor(getGeoSnapshot('US-FL')!).find(r=>r.latest.metricId==='BEA:SAPCE1:1')!;
  assert.equal(Number(fl.change!.toFixed(1)),7.0);
});
test('plain explanations preserve denominators, spending scope and hotel definitions',()=>{
  assert.match(explainMetric('Food share','% of disposable income',11).meaning,/11 of every 100|11 of every \$100/);
  assert.match(explainMetric('Food share','% of spending',16).meaning,/not income/);
  assert.match(explainMetric('Housing','USD per person per year').meaning,/not a typical/);
  assert.match(explainMetric('RevPAR').meaning,/including empty rooms/);
  assert.match(explainMetric('SAAR').meaning,/not a full year/);
});


import { readFile } from 'node:fs/promises';
import { officialJson, mergeObservations, parseCsv, refreshGeography } from '../scripts/fetch-pulse.mjs';

/** Only the public cached fields used by these regression tests. */
type CachedGeometry = { type: 'Polygon'; coordinates: number[][][] } | { type: 'MultiPolygon'; coordinates: number[][][][] };
type CachedBoundary = { features: { properties: { STATE: string; GEOID: string; NAME: string }; geometry: CachedGeometry }[] };
type CachedPulse = {
  geographicObservations: (CatalogObservation & { valueNumeric: number })[];
  boundaries: Record<string, CachedBoundary>;
  providerChecks: Record<string, import('../scripts/fetch-pulse.mjs').ProviderCheck>;
};
async function readCachedPulse(): Promise<CachedPulse> {
  return JSON.parse(await readFile(new URL('../site-next/src/data/pulse.json', import.meta.url), 'utf8'));
}

test('V2 official Census hierarchy maps Texas and Hidalgo with stable FIPS',()=>{
  assert.equal(GEO_NODES.find(n=>n.id==='US-TX')!.geoid,'48');
  assert.equal(GEO_NODES.find(n=>n.id==='US-48215')!.geoid,'48215');
  assert.deepEqual(getGeoAncestors('US-48215').map(n=>n.id),['world','US','US-TX','US-48215']);
  assert.equal(GEO_NODES.find(n=>n.id==='US-AK')!.geoid,'02');
  assert.equal(GEO_NODES.find(n=>n.id==='US-HI')!.geoid,'15');
});
test('V2 ingester rejects login pages, provider errors and malformed observations',async()=>{
  await assert.rejects(officialJson('https://api.census.gov',async()=>({ok:true,json:async()=>{throw new SyntaxError('HTML');}})));
  await assert.rejects(officialJson('https://apps.bea.gov',async()=>({ok:true,json:async()=>({BEAAPI:{Error:{}}})})));
  await assert.rejects(officialJson('https://api.census.gov',async()=>({ok:false,status:503})));
  assert.throws(()=>mergeObservations([],[{id:'bad',valueNumeric:5,geographyId:'Italy',sourceUrl:'https://example.com'}]));
});
test('V2 history merge keeps prior values as revisions and never deletes unrelated dates',()=>{
  const row={id:'one',valueNumeric:1,geographyId:'US-48215',sourceUrl:'https://apps.bea.gov',publicationDate:'2025-01-01',retrievedAt:'2025-02-01'};
  const history=mergeObservations([{...row,id:'older'},row],[{...row,valueNumeric:2,publicationDate:'2026-02-05'}]);
  assert.equal(history.length,2);assert.equal(history[1].valueNumeric,2);assert.equal(history[1].revisions?.[0].valueNumeric,1);
  assert.deepEqual(mergeObservations(history,[]),history);
});
test('V2 CSV parser preserves quoted commas and missing/suppressed values for validation',()=>{
  const rows=parseCsv('GeoFIPS,Description,2024\n"48215","Income, before purchases",(D)\n');
  assert.equal(rows[0].GeoFIPS,'48215');assert.equal(rows[0].Description,'Income, before purchases');assert.equal(rows[0]['2024'],'(D)');
});
test('V2 real cached polygons identify Texas, Hidalgo, Alaska and Hawaii independently',async()=>{
  const raw=await readCachedPulse();
  const states=raw.boundaries.states.features,counties=raw.boundaries['48'].features;
  assert.equal(counties.length,254);assert.ok(!counties.some(f=>f.properties.STATE!=='48'));
  for(const geoid of ['48','02','15'])assert.ok(states.some(f=>f.properties.GEOID===geoid&&['Polygon','MultiPolygon'].includes(f.geometry.type)));
  const hidalgo=counties.find(f=>f.properties.GEOID==='48215');assert.ok(hidalgo);assert.match(hidalgo.properties.NAME,/Hidalgo/);
  const coords=hidalgo.geometry.type==='Polygon'?hidalgo.geometry.coordinates.flat():hidalgo.geometry.coordinates.flat(2);
  const lon=coords.map(p=>p[0]),lat=coords.map(p=>p[1]);assert.ok(Math.min(...lon)>-99&&Math.max(...lon)<-97);assert.ok(Math.min(...lat)>25&&Math.max(...lat)<28);
  assert.ok(counties.some(f=>f.properties.GEOID==='48061')); // Cameron, neighboring county.
});
test('V2 Hidalgo history is verified economic data, never county consumer expenditure',async()=>{
  const raw=await readCachedPulse();
  const rows=raw.geographicObservations.filter(o=>o.geographyId==='US-48215');
  assert.ok(rows.length>=143);assert.ok(rows.every(o=>o.geoid==='48215'&&o.retrievedAt&&(o.provenance==='official-bea' ? o.publicationDate&&o.sourceHash : o.provenance==='official-census'&&o.sourceUrl.startsWith('https://api.census.gov/'))));
  assert.ok(!rows.some(o=>o.datasetId.startsWith('SAPCE')));
  const population=rows.filter(o=>o.metricId==='BEA:CAINC1:2');assert.ok(population.length>=21);
  for(const [date,expected] of [['2004',653779],['2024',914820]] as const) {const row=population.find(o=>o.date===date);assert.ok(row);assert.ok(row.valueNumeric===expected||row.revisions?.some(r=>r.valueNumeric===expected));}
  assert.equal(Number(((914820/653779-1)*100).toFixed(1)),39.9);
  const bundle=getCatalogV1({},raw.geographicObservations);assert.equal(new Set(bundle.observations.map(o=>o.id)).size,bundle.observations.length);
  assert.equal(bundle.observations.filter(o=>o.geographyId==='IT').length,ITALY.filter(o=>o.geographyId==='IT').length);
  const texas=getGeoSnapshot('US-TX',undefined,bundle.observations)!;
  const pce=getHistoricalMonitor(texas).find(r=>r.latest.metricId==='BEA:SAPCE1:1')!;
  assert.equal(Number(pce.latest.date),Math.max(...texas.catalog.filter(o=>o.metricId==='BEA:SAPCE1:1').map(o=>Number(o.date))));assert.equal(Number(pce.latest.date)-Number(pce.previous!.date),1);
});
test('V2 offline refresh failure retains cached county observations and polygons',async()=>{
  const raw=await readCachedPulse();
  const before=JSON.stringify(raw.geographicObservations);const boundary=JSON.stringify(raw.boundaries);
  const originalFetch=globalThis.fetch;globalThis.fetch=async()=>{throw new Error('Offline');};
  try { await refreshGeography(raw,{force:true}); } finally {globalThis.fetch=originalFetch;}
  assert.equal(JSON.stringify(raw.geographicObservations),before);assert.equal(JSON.stringify(raw.boundaries),boundary);
  assert.ok(Object.values(raw.providerChecks).some(p=>p.status==='unavailable'));
});


import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
test('V2 actual Leaflet DOM drilldown selects Texas then Hidalgo, never the whole US',async()=>{
  const raw=await readCachedPulse();
  const bundled=await build({entryPoints:[decodeURIComponent(new URL('../site-next/src/pages/pulse/atlas.ts',import.meta.url).pathname)],bundle:true,write:false,format:'iife',globalName:'PulseV2',platform:'browser',loader:{'.css':'empty','.svg':'text'},plugins:[{name:'vite-flags-for-dom-test',setup(b){b.onLoad({filter:/LICENSE/},async args=>({contents:await readFile(args.path,'utf8'),loader:'text'}));b.onLoad({filter:/pulse\/icons\.ts$/},async args=>({contents:(await readFile(args.path,'utf8')).replace(/^const flagAssets = .*$/m,'const flagAssets: Record<string,string> = {};'),loader:'ts'}));}}]});
  const dom=new JSDOM('<main id="root"><div data-geo-identity></div><div data-county-geography hidden></div><div data-geo-kpis></div><section data-county-dashboard hidden></section><details data-geography-tools open><section class="pulse-ops__grid"><aside class="pulse-market-module"><div data-market-ranking></div></aside></section></details><div data-catalog-workspace></div></main>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://pulse.test/pulse/'});
  const w=dom.window;w.IntersectionObserver=class {observe(){} unobserve(){} disconnect(){}};w.HTMLCanvasElement.prototype.getContext=()=>null;w.matchMedia=(query)=>Object.assign(new w.EventTarget(),{matches:true,media:query,onchange:null,addListener(){},removeListener(){}});
  w.SVGSVGElement.prototype.createSVGRect=()=>new w.DOMRect();
  Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{get(){return 800;}});Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{get(){return 500;}});
  w.fetch=async path=>Response.json(String(path).includes('/boundaries/')?raw.boundaries[String(path).includes('/48.json')?'48':'states']:getCatalogV1({},raw.geographicObservations));
  w.eval(bundled.outputFiles[0].text+'\nwindow.PulseV2=PulseV2;');
  const root=w.document.getElementById('root');assert.ok(root);
  const element = (selector: string) => { const node = root.querySelector(selector); assert.ok(node, `Missing test element: ${selector}`); return node; };
  const htmlElement = (selector: string) => { const node = element(selector); assert.ok(node instanceof w.HTMLElement); return node; };
  root.insertAdjacentHTML('beforeend',w.PulseV2.renderAtlasMarkup());const dispose=w.PulseV2.wireAtlas(root);
  const settle=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setTimeout(resolve,10));};
  const select=async(selector: string,value: string)=>{const node=element(selector);assert.ok(node instanceof w.HTMLSelectElement);node.value=value;node.dispatchEvent(new w.Event('change',{bubbles:true}));await settle();};
  try {
    await settle();await select('[data-geo-country]','US');assert.equal(element('[data-country="US"]').getAttribute('aria-pressed'),'true');
    await select('[data-geo-admin1]','US-TX');assert.equal(element('[data-country="US"]').getAttribute('aria-pressed'),'false');
    assert.equal(element('[data-geoid="48"]').getAttribute('aria-pressed'),'true');assert.equal(element('[data-geoid="48"]').getAttribute('fill'),'#f24646');
    await select('[data-geo-admin2]','US-48215');const selected=element('[data-geoid="48215"]');assert.ok((selected.getAttribute('d') ?? '').length>30);assert.equal(selected.getAttribute('fill'),'#b92535');
    assert.equal(root.querySelectorAll('[data-geoid]').length,254);assert.equal(element('[data-country="US"]').getAttribute('aria-pressed'),'false');
    assert.equal(element('[data-geoid="48061"]').getAttribute('aria-pressed'),'false');
    const map=htmlElement('[data-atlas-map]');assert.equal(map.dataset.selectedGeoid,'48215');assert.equal(map.dataset.boundaryStatus,'ready');assert.ok(map.dataset.selectedBounds?.startsWith('-98'));
    assert.match(element('[data-geo-kpis]').textContent,/921,549 people/);assert.match(element('[data-geo-kpis]').textContent,/\$55,872\/year/);assert.match(element('[data-geo-kpis]').textContent,/\$1,058\/month/);assert.match(element('[data-catalog-workspace]').textContent,/20 years/);assert.match(element('[data-catalog-workspace]').textContent,/39.9%/);const countyCount=raw.geographicObservations.filter(o=>o.geographyId==='US-48215').length;assert.match(element('[data-catalog-count]').textContent,new RegExp(`${countyCount} of ${countyCount}`));assert.ok(!element('[data-catalog-workspace]').textContent.includes('Not currently cached: median household income'));assert.ok(!element('[data-geo-kpis]').textContent.includes('$914,820/person'));
    await select('[data-geo-admin1]','US-AK');assert.equal(map.dataset.selectedGeoid,'02');const box=(map.dataset.selectedBounds ?? '').split(',').map(Number);assert.ok(box[2]-box[0]<100,'Alaska must not span the whole world');
    await select('[data-geo-admin1]','US-HI');assert.equal(map.dataset.selectedGeoid,'15');
  } finally {dispose();dom.window.close();}
});


test('activated Census cache preserves exact scope, margins, quality flags and safe comparison rules',async()=>{
  const raw=await readCachedPulse();
  const rows=raw.geographicObservations.filter(o=>o.provenance==='official-census');
  assert.equal(rows.length,417);
  assert.ok(rows.every(o=>o.geoid==='48215'&&o.geographyId==='US-48215'&&o.comparisonEligible===false&&o.publicationDate===null));
  assert.ok(rows.every(o=>!/[?&](key|UserID)=/i.test(o.sourceUrl)));
  const income=rows.find(o=>o.id==='ACS1:48215:B19013_001E:2025');assert.ok(income);assert.equal(income.valueNumeric,55872);assert.equal(income.marginOfError,3049);
  assert.ok(!rows.some(o=>o.datasetId==='ACS1'&&o.date==='2020'));
  assert.equal(rows.find(o=>o.id==='Census:QWI:48215:Emp:2026-Q1')?.valueNumeric,303815);
  const snapshot=getGeoSnapshot('US-48215',undefined,getCatalogV1({},raw.geographicObservations).observations)!;
  const monitor=getHistoricalMonitor(snapshot);assert.equal(monitor.find(r=>r.latest.metricId==='Census:QWI:Emp')?.change,null);
  assert.equal(monitor.find(r=>r.latest.metricId==='ACS1:B19013_001E')?.change,null);
  assert.match(explainMetric('Retail business sales and receipts').meaning,/not just local households/);
});


test('nationwide existing DOM navigation loads diverse county snapshots without downloading the full catalog',async()=>{
  const requests: string[] = [];
  const bundled=await build({entryPoints:[decodeURIComponent(new URL('../site-next/src/pages/pulse/atlas.ts',import.meta.url).pathname)],bundle:true,write:false,format:'iife',globalName:'PulseV2',platform:'browser',loader:{'.css':'empty','.svg':'text'},plugins:[{name:'vite-flags-for-dom-test',setup(b){b.onLoad({filter:/LICENSE/},async args=>({contents:await readFile(args.path,'utf8'),loader:'text'}));b.onLoad({filter:/pulse\/icons\.ts$/},async args=>({contents:(await readFile(args.path,'utf8')).replace(/^const flagAssets = .*$/m,'const flagAssets: Record<string,string> = {};'),loader:'ts'}));}}]});
  const dom=new JSDOM('<main id="root"><div data-geo-identity></div><div data-county-geography hidden></div><div data-geo-kpis></div><section data-county-dashboard hidden></section><details data-geography-tools open><section class="pulse-ops__grid"><aside class="pulse-market-module"><div data-market-ranking></div></aside></section></details><div data-catalog-workspace></div></main>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://pulse.test/pulse/'});
  const w=dom.window;w.IntersectionObserver=class {observe(){} unobserve(){} disconnect(){}};w.HTMLCanvasElement.prototype.getContext=()=>null;w.matchMedia=(query)=>Object.assign(new w.EventTarget(),{matches:true,media:query,onchange:null,addListener(){},removeListener(){}});
  w.SVGSVGElement.prototype.createSVGRect=()=>new w.DOMRect();
  Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{get(){return 800;}});Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{get(){return 500;}});
  w.fetch=async path=>{
    const url=String(path);requests.push(url);
    assert.match(url, /^\/pulse\/api\/v1\/(places|boundaries)\/[A-Za-z0-9-]+\.json$/);
    return new Response(await readFile(new URL('../site-next'+url, import.meta.url),'utf8'),{headers:{'Content-Type':'application/json'}});
  };
  w.eval(bundled.outputFiles[0].text+'\nwindow.PulseV2=PulseV2;');
  const root=w.document.getElementById('root');assert.ok(root);
  const element = (selector: string) => { const node = root.querySelector(selector); assert.ok(node, `Missing test element: ${selector}`); return node; };
  const htmlElement = (selector: string) => { const node = element(selector); assert.ok(node instanceof w.HTMLElement); return node; };
  root.insertAdjacentHTML('beforeend',w.PulseV2.renderAtlasMarkup());const dispose=w.PulseV2.wireAtlas(root);
  const settle=async()=>{for(let i=0;i<5;i++)await new Promise(resolve=>setTimeout(resolve,10));};
  const select=async(selector: string,value: string)=>{const node=element(selector);assert.ok(node instanceof w.HTMLSelectElement);node.value=value;node.dispatchEvent(new w.Event('change',{bubbles:true}));await settle();};
  try {
    await settle();await select('[data-geo-country]','US');
    const stateOptions=[...element('[data-geo-admin1]').querySelectorAll('option')].filter(o=>o.value);
    assert.equal(stateOptions.length,51,'Only 50 states and DC belong in the US state selector');
    assert.ok(stateOptions.every(o=>GEO_NODES.some(n=>n.id===o.value&&n.level==='admin1'&&n.parentId==='US')));
    for(const id of ['US-CITY-NYC','US-MARKET-NYC','US-MARKET-SF','US-MARKET-SFSM','US-MARKET-LV']){
      assert.ok(!stateOptions.some(o=>o.value===id));
      assert.ok(element('[data-geo-source-area]').querySelector(`option[value="${id}"]`));
    }
    await select('[data-geo-source-area]','US-MARKET-NYC');
    assert.match(element('[data-geo-identity]').textContent,/New York City/);
    assert.equal((element('[data-geo-admin1]') as HTMLSelectElement).value,'');
    assert.equal((element('[data-geo-admin2]') as HTMLSelectElement).disabled,true);
    await select('[data-geo-source-area]','US-CITY-NYC');
    assert.match(element('[data-geo-identity]').textContent,/City \(source scope\)/);
    for (const [state,county] of [['US-CA','US-06037'],['US-IL','US-17031'],['US-FL','US-12086'],['US-TX','US-48301'],['US-TX','US-48261'],['US-NE','US-31005']]) {
      await select('[data-geo-admin1]',state);await select('[data-geo-admin2]',county);
      const parent=GEO_NODES.find(n=>n.id===state)!;
      const countyOptions=[...element('[data-geo-admin2]').querySelectorAll('option')].filter(o=>o.value);
      assert.ok(countyOptions.every(o=>GEO_NODES.some(n=>n.id===o.value&&n.level==='admin2'&&n.parentId===state&&n.geoid?.slice(0,2)===parent.geoid)));
      assert.equal((element('[data-geo-source-area]') as HTMLSelectElement).value,'','Administrative navigation clears source-area selection');
      assert.equal(htmlElement('[data-atlas-map]').dataset.selectedGeoid,county.slice(3));
      const workspace=element('[data-catalog-workspace]').textContent;
      assert.match(workspace,/ACS5:B01003_001E/);
      assert.match(workspace,/2020–2024/);
      assert.match(workspace,/not endorsed or certified/);
      assert.match(workspace,/County consumer expenditure is unsupported/);
      assert.match(element('[data-geo-kpis]').textContent,/people/);
    }
    await select('[data-geo-admin1]','US-TX');await select('[data-geo-admin2]','US-48215');
    assert.match(element('#county-panel-overview').textContent,/\+2.59%/);
    assert.match(element('#county-panel-overview').textContent,/vs 2023/);
    assert.equal(root.querySelectorAll('.pulse-county-kpi canvas').length,0,'KPI cards must not contain redundant miniature charts');
    assert.equal(root.querySelectorAll('.pulse-primary-trend canvas').length,1,'Full historical chart remains available');
    await select('[data-county-period]','2024');
    assert.match(element('#county-panel-overview').textContent,/\$56,720/);
    assert.ok(!element('#county-panel-overview').textContent.includes('303,815 jobs'));
    htmlElement('[data-county-latest]').click();
    assert.equal(root.querySelectorAll('#county-panel-overview .pulse-county-kpi').length,6);
    assert.equal(root.querySelectorAll('#county-panel-overview .pulse-county-kpi--recent').length,6);
    assert.match(element('#county-panel-overview').textContent,/303,815/);
    assert.match(element('#county-panel-overview').textContent,/2026-09/);
    const explorerTab=htmlElement('[data-county-tab="Data Explorer"]');explorerTab.click();
    assert.equal(explorerTab.getAttribute('aria-selected'),'true');
    assert.equal(htmlElement('[data-catalog-explorer]').hidden,false);
    assert.equal(htmlElement('#county-panel-overview').hidden,true);
    const storedCounty=JSON.parse(await readFile('site-next/pulse/api/v1/places/US-48215.json','utf8')).catalog.length;
    assert.equal(element('[data-catalog-count]').textContent,`${storedCounty} of ${storedCounty} source records shown`);
    await select('[data-catalog-filter=date]','2026-09');
    await select('[data-catalog-filter=sector]','Business applications');
    assert.equal(element('[data-catalog-count]').textContent,`0 of ${storedCounty} source records shown`);
    assert.match(element('[data-catalog-notice]').textContent,/No other period has been substituted/);
    const availableOptions=[...element('[data-catalog-filter=date]').querySelectorAll('option')].filter(o=>!o.disabled).map(o=>o.value);
    assert.ok(!availableOptions.includes('2026-09'));assert.ok(availableOptions.includes('2025'));
    htmlElement('[data-catalog-latest]').click();
    assert.match(element('[data-catalog-rows]').textContent,/9,978 applications/);
    htmlElement('[data-catalog-clear]').click();
    assert.equal(element('[data-catalog-count]').textContent,`${storedCounty} of ${storedCounty} source records shown`);

    htmlElement('[data-county-tab="Data Explorer"]').dispatchEvent(new w.KeyboardEvent('keydown',{key:'Home',bubbles:true}));
    assert.equal(element('[data-county-tab="Overview"]').getAttribute('aria-selected'),'true');
    assert.equal(htmlElement('[data-catalog-workspace]').hidden,true);
    assert.equal(htmlElement('[data-county-geography] .pulse-geo-controls').hidden,false);
    await select('[data-geo-admin2]','');
    assert.equal(root.classList.contains('pulse-county-mode'),false);
    assert.equal(htmlElement('[data-county-dashboard]').hidden,true);
    assert.ok(hostForControls());
    function hostForControls() { return root!.querySelector('[data-atlas] .pulse-geo-controls'); }
    assert.ok(requests.includes('/pulse/api/v1/places/US-06037.json'));
    assert.ok(!requests.includes('/pulse/api/v1/catalog.json'));
  } finally {dispose();dom.window.close();}
});
