import {createHash} from 'node:crypto';
/** Adapts pulse-financial/geographic-options/platform tests for the bounded Italy path. */
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
const listedProvinces=async()=>(await readdir('site-next/pulse/api/v1/business-lists')).filter(f=>/^IT-PROV-\d{3}\.json$/.test(f)).map(f=>f.slice(0,-5));
import {JSDOM} from 'jsdom';
import {parseGDPHistory} from '../site-next/src/pulse/data-platform/validation/validate.ts';
import {stableHash} from '../site-next/src/pulse/data-platform/ingestion/preservation.ts';
import {TARGETS,sourceUrl,parseGDP,ITALY} from '../site-next/scripts/pulse-italy.ts';
import {sha256,publicUrl} from '../scripts/pulse-business/support.ts';
import {GEO_NODES,getGeoAncestors,getGeoSnapshot} from '../site-next/src/pulse/data-platform/schemas/hierarchy.ts';
import {getCountryBundle,listCountryIsos} from '../site-next/src/pulse/data-platform/api/v1/country-bundle.ts';
import {getCatalogV1} from '../site-next/src/pulse/data-platform/api/v1/handlers.ts';
import {normalizeObservation,type CatalogObservation} from '../site-next/src/pulse/data-platform/schemas/metric.ts';
import {observationChange,sameSeries,formatObservation,isNumericObservation} from '../site-next/src/pages/pulse/financial-model.ts';
import {regionOptions,countyOptions,municipalityOptions,sourceAreaOptions} from '../site-next/src/pages/pulse/geographic-options.ts';
import {renderSharedGeographicControls,wireSharedGeographicControls} from '../site-next/src/pages/pulse/geographic-ui.ts';
import {createGeographicSelection} from '../site-next/src/pages/pulse/geographic-state.ts';
import {renderSectorLocal} from '../site-next/src/pages/pulse/sector-intelligence.ts';
import {getHistoricalMonitor} from '../site-next/src/pulse/data-platform/api/v1/market-watch.ts';
import {comparisonMarkup} from '../site-next/src/pages/pulse/metric-presentation.ts';
const allRows=getCatalogV1().observations.filter(r=>r.provenance==='official-eurostat');
const rows=allRows.filter(r=>TARGETS.some(t=>t.geographyId===r.geographyId&&t.dataset===r.datasetId)&&['2022','2023'].includes(r.date));
test('four observations reconcile exactly to two cached official JSON responses',async()=>{
 assert.equal(rows.length,4);
 for(const target of TARGETS){
  const id=`eurostat-${target.nuts.toLowerCase()}-2022-2023`,raw=await readFile(`${ITALY}/cache/${id}.bin`),evidence=JSON.parse(await readFile(`${ITALY}/cache/${id}.evidence.json`,'utf8'));
  assert.equal(sha256(raw),evidence.hash);assert.equal(evidence.sourceUrl,sourceUrl(target));
  assert.deepEqual(parseGDP(JSON.parse(raw.toString()),target,evidence),rows.filter(r=>r.geographyId===target.geographyId));
  const invalid=JSON.parse(raw.toString());invalid.dimension.unit.category.index={EUR_HAB:0};assert.throws(()=>parseGDP(invalid,target,evidence));
  const wrongGeo=JSON.parse(raw.toString());wrongGeo.dimension.geo.category.index={IT:0};assert.throws(()=>parseGDP(wrongGeo,target,evidence));
  const sparse=JSON.parse(raw.toString());delete sparse.value['0'];assert.throws(()=>parseGDP(sparse,target,evidence));
  const flagged=JSON.parse(raw.toString());flagged.status={'0':'b'};const blocked=parseGDP(flagged,target,evidence);assert.equal(observationChange(blocked[1],blocked).delta,null);
  flagged.status={'0':'c'};assert.equal(isNumericObservation(parseGDP(flagged,target,evidence)[0]),false);
 }
});
test('nominal annual GDP growth uses exact compatible consecutive periods',()=>{
 for(const target of TARGETS){
  const series=rows.filter(r=>r.geographyId===target.geographyId),[prior,current]=series,c=observationChange(current,series);
  assert.equal(c.previous?.date,'2022');assert.equal(c.current.date,'2023');assert.equal(c.delta,current.valueNumeric!-prior.valueNumeric!);
  const monitor=getHistoricalMonitor({...getGeoSnapshot(target.geographyId)!,catalog:series})[0];assert.equal(monitor.change,c.percent);
  assert.equal(c.percent,(current.valueNumeric!-prior.valueNumeric!)/prior.valueNumeric!*100);assert.equal(c.direction,'up');
  assert.equal(sameSeries(current,{...prior,currency:'USD'}),false);assert.equal(sameSeries(current,{...prior,priceBasis:'constant-prices'}),false);
  assert.equal(observationChange(current,[current,{...prior,date:'2021',year:2021}]).delta,null);
  assert.match(formatObservation(current),/^€/);assert.match(comparisonMarkup(current,series),/vs 2022/);
  assert.equal(current.publicationDate,null);assert.match(current.providerUpdatedAt!,/^2026-02-10/);assert.match(current.note,/latest stored year/);
 }
});
test('NACE and ATECO retain version identity without leaking into NAICS metadata',()=>{
 const base=rows[0];
 const nace:CatalogObservation={...base,industry:{classification:'NACE',code:'22',vintage:'Rev. 2.1',sector:'Manufacturing',dimensions:{}}};
 const ateco:CatalogObservation={...nace,industry:{...nace.industry!,classification:'ATECO',vintage:'2025'}};
 assert.equal(sameSeries(nace,ateco),false);assert.equal(normalizeObservation(ateco).metadata.naicsCode,null);
 const naics:CatalogObservation={...base,industry:{classification:'NAICS',code:'22',vintage:'2022',sector:'Utilities',dimensions:{}}};
 const before=JSON.stringify(naics);assert.equal(normalizeObservation(naics).metadata.naicsCode,'22');assert.equal(JSON.stringify(naics),before);
});
test('Italy hierarchy distinguishes the province and municipality and never inherits GDP',()=>{
 assert.deepEqual(getGeoAncestors('IT-COM-013075').map(n=>n.id),['world','IT','IT-REG-03','IT-PROV-013','IT-COM-013075']);
 assert.equal(regionOptions(GEO_NODES,'IT').length,20);assert.ok(countyOptions(GEO_NODES,'IT-REG-03').some(n=>n.code==='013'));
 assert.ok(municipalityOptions(GEO_NODES,'IT-PROV-013').some(n=>n.code==='013075'));assert.deepEqual(sourceAreaOptions(GEO_NODES,'IT-PROV-013'),[]);
 assert.equal(getGeoSnapshot('IT-COM-013075')!.catalog.length,0);assert.equal(getGeoSnapshot('IT-PROV-013')!.catalog.filter(r=>r.datasetId==='nama_10r_3gdp').length,24,'own NUTS3 GDP only, nothing inherited');
 assert.match(renderSectorLocal({node:GEO_NODES.find(n=>n.id==='IT-PROV-013')!,catalog:rows},'food'),/No food/);
 const node=GEO_NODES.find(n=>n.id==='IT-PROV-013')!;assert.equal(node.validity?.validFrom,null);assert.equal(node.validity?.asOf,'2026-02-21');
});
test('Comune controls persist exact identity and returning to all municipalities selects province',()=>{
 const dom=new JSDOM(`<main>${renderSharedGeographicControls('IT-COM-013075')}</main>`,{url:'https://pulse.test/pulse/?geo=IT-COM-013075#food'}),win=dom.window;
 const old={HTMLSelectElement:globalThis.HTMLSelectElement,requestAnimationFrame:globalThis.requestAnimationFrame};
 Object.assign(globalThis,{HTMLSelectElement:win.HTMLSelectElement,requestAnimationFrame:()=>0});
 const state=createGeographicSelection(win as unknown as Window),root=win.document.querySelector('main')!,dispose=wireSharedGeographicControls(root,state);
 try{
  assert.equal(root.querySelector<HTMLSelectElement>('[data-shared-county]')!.value,'IT-PROV-013');
  const select=root.querySelector<HTMLSelectElement>('[data-shared-municipality]')!;assert.equal(select.value,'IT-COM-013075');select.value='';select.dispatchEvent(new win.Event('change',{bubbles:true}));assert.equal(state.getId(),'IT-PROV-013');
  state.select('IT-COM-013075');win.location.hash='auto';assert.equal(state.getId(),'IT-COM-013075');assert.equal(win.localStorage.getItem('alpha-pulse-geography'),'IT-COM-013075');
 }finally{dispose();state.dispose();dom.window.close();Object.assign(globalThis,old);}
});
test('public download guard admits only the Eurostat statistics path',()=>{
 assert.equal(publicUrl(sourceUrl(TARGETS[0])).hostname,'ec.europa.eu');
 assert.throws(()=>publicUrl('https://ec.europa.eu/other'));assert.throws(()=>publicUrl('https://ec.europa.eu.evil.test/eurostat/api/dissemination/statistics/1.0/data/x'));
});
test('staged API inventory is additive and each Italian snapshot has exact scope',async()=>{
 const base='artifacts/pulse-italy-foundation/stage/v1',read=async(p:string)=>JSON.parse(await readFile(`${base}/${p}`,'utf8'));
 const certificate=await read('publication.json');assert.equal(certificate.recordCount,838741);assert.equal(certificate.preservedRecords,835617);assert.equal(certificate.stagedOnly,true);
 const index=await read('catalog-pages/index.json'),last=await read(index.pages.at(-1).replace('/pulse/api/v1/',''));assert.deepEqual(last.observations,allRows.slice(3000));
 for(const id of ['IT','IT-REG-03','IT-PROV-013','IT-COM-013075']){const snapshot=await read(`places/${id}.json`);assert.equal(snapshot.node.id,id);assert.ok(snapshot.catalog.every((r:CatalogObservation)=>r.geographyId===id));assert.equal(snapshot.catalog.length,id==='IT'?31:id==='IT-REG-03'?25:id==='IT-PROV-013'?24:0);}
 const report=JSON.parse(await readFile('artifacts/pulse-italy-foundation/completion-after.json','utf8'));assert.equal(report.before.live.sha256,report.after.preservedOriginalDigest);assert.equal(report.published,false);
});

test('all official current Italian units have parents and an exact declared boundary',async()=>{
 const italy=GEO_NODES.filter(n=>n.countryCode==='IT'&&!n.historical);
 assert.equal(italy.filter(n=>n.level==='admin1').length,20);assert.equal(italy.filter(n=>n.level==='admin2').length,110);assert.equal(italy.filter(n=>n.level==='admin3').length,7894);
 const byId=new Map(GEO_NODES.map(n=>[n.id,n]));
 for(const node of italy.filter(n=>n.level.startsWith('admin'))){const parent=byId.get(node.parentId!);assert.ok(parent);assert.equal(parent.countryCode,'IT');assert.equal(parent.level,node.level==='admin3'?'admin2':node.level==='admin2'?'admin1':'country');assert.ok(node.boundary?.path);}
 const manifest=JSON.parse(await readFile(`${ITALY}/boundary-manifest.json`,'utf8')),ids=new Set<string>();
 for(const entry of manifest.files){const bytes=await readFile(`${ITALY}/boundaries/${entry.name}`);assert.equal(sha256(bytes),entry.hash);const body=JSON.parse(bytes.toString());assert.equal(body.features.length,entry.features);for(const feature of body.features){assert.ok(feature.geometry);assert.ok(byId.has(feature.properties.geographyId));ids.add(feature.properties.geographyId);}}
 for(const node of italy.filter(n=>n.level!=='statistical'))assert.ok(ids.has(node.id),node.id);
 const como=JSON.parse(await readFile(`${ITALY}/boundaries/municipalities-013.json`,'utf8')).features.find((f:{properties:{geographyId:string}})=>f.properties.geographyId==='IT-COM-013075');
 const pairs:number[][]=[];const walk=(x:unknown)=>{if(Array.isArray(x)){if(typeof x[0]==='number')pairs.push(x as number[]);else x.forEach(walk);}};walk(como.geometry.coordinates);assert.ok(pairs.length>20);assert.ok(pairs.every(p=>p[0]>8.8&&p[0]<9.3&&p[1]>45.6&&p[1]<46));
});
test('2026 historical codes and NUTS correspondences do not allocate provincial GDP',()=>{
 const old=GEO_NODES.find(n=>n.id==='IT-COM-090003')!,next=GEO_NODES.find(n=>n.id==='IT-COM-112001')!;
 assert.equal(old.validity?.validTo,'2025-12-31');assert.equal(old.successorId,next.id);assert.equal(next.validity?.validFrom,'2026-01-01');assert.equal(old.historical,true);
 assert.ok(!municipalityOptions(GEO_NODES,old.parentId!).some(n=>n.id===old.id));
 assert.equal(GEO_NODES.find(n=>n.id==='IT-COM-024129')!.validity?.validFrom,'2026-02-21');
 assert.equal(GEO_NODES.find(n=>n.id==='IT-COM-024027')!.validity?.validTo,'2026-02-20');
 for(const code of ['312','113','114','116','117','318','119'])assert.equal(getGeoSnapshot('IT-PROV-'+code)!.catalog.length,0);
 assert.equal(sourceAreaOptions(GEO_NODES,'IT-REG-20').length,4);assert.ok(getGeoSnapshot('IT-NUTS2024-ITG2D')!.catalog.length>0);
});
test('complete GDP history preserves pilot hashes, source flags and geography-specific latest periods',async()=>{
 assert.equal(getCountryBundle('IT').available,true);assert.ok(listCountryIsos().includes('IT'));
 assert.equal(allRows.length,3124);const baseline=JSON.parse(await readFile('artifacts/pulse-italy-foundation/completion-baseline.json','utf8'));
 for(const prior of baseline.pilot)assert.equal(stableHash(allRows.find(row=>row.id===prior.id)),prior.hash);
 for(const [geo,year,value] of [['IT','2025',2265002.5],['IT-REG-03','2024',504729.96],['IT-PROV-013','2023',20868.35]] as const){const series=allRows.filter(r=>r.geographyId===geo).sort((a,b)=>a.date.localeCompare(b.date)),current=series.at(-1)!;assert.equal(current.date,year);assert.equal(current.valueNumeric,value);assert.notEqual(observationChange(current,series).percent,null);}
 const italy=allRows.filter(r=>r.geographyId==='IT');assert.equal(italy[0].date,'1995');const broken=italy.find(r=>r.date==='2010')!;assert.equal(broken.qualityFlag,'b');assert.equal(observationChange(broken,italy).delta,null);
 const checkpoint=JSON.parse(await readFile(`${ITALY}/history-checkpoint.json`,'utf8'));assert.equal(checkpoint.checks['eurostat-italy-nuts3-history'].availability.ITC42.latestTablePeriod,'2024');assert.equal(checkpoint.checks['eurostat-italy-nuts3-history'].availability.ITC42.latestNumericPeriod,'2023');assert.ok(checkpoint.checks['eurostat-italy-nuts3-history'].availability.ITC42.missingPeriods.includes('2024'));
 const geography=JSON.parse(await readFile(`${ITALY}/geographies.json`,'utf8'));
 for(const [key,dataset] of [['eurostat-italy-nuts2-history','nama_10r_2gdp'],['eurostat-italy-nuts3-history','nama_10r_3gdp']] as const){const bytes=await readFile(`${ITALY}/cache/${key}.bin`),e=JSON.parse(await readFile(`${ITALY}/cache/${key}.evidence.json`,'utf8'));assert.equal(sha256(bytes),e.hash);const parsed=parseGDPHistory(JSON.parse(bytes.toString()),dataset,geography.gdpMappings,e);assert.equal(parsed.observations.length,dataset==='nama_10r_2gdp'?525:2568);}
});

test('ACI Auto-Trend October 2026 and Movimprese C29 surface on Automotive for Como',async()=>{
 const evidence=JSON.parse(await readFile('site-next/src/data/pulse-italy/cache/aci-autotrend-2026-10.evidence.json','utf8'));
 const pdf=await readFile('site-next/src/data/pulse-italy/cache/aci-autotrend-2026-10.pdf');
 assert.equal(sha256(pdf),evidence.hash);
 // The sidecar now holds 13 monthly reports; October 2026 alone is still exactly one report's 384 cells.
 const aci=(JSON.parse(await readFile('site-next/src/data/pulse-italy/aci-autotrend.json','utf8')).observations as CatalogObservation[]).filter(o=>o.date==='2026-10');
 assert.equal(aci.length,384);
 const comoAci=aci.filter(o=>o.geographyId==='IT-PROV-013');
 assert.deepEqual(Object.fromEntries(comoAci.map(o=>[o.metricId.split(':').at(-1)!,o.valueNumeric])),evidence.expectedComo);
 assert.ok(comoAci.every(o=>o.sector==='auto'&&o.comparisonEligible===false&&o.provenance==='official-aci'&&o.date==='2026-10'));
 assert.match(comoAci.find(o=>o.metricId.endsWith('FIRST_REG'))!.note,/not dealer retail sales|not vehicle sales/i);
 assert.match(comoAci.find(o=>o.metricId.endsWith('OWNERSHIP_TRANSFER'))!.note,/not new vehicle sales/i);
 const place=JSON.parse(await readFile('site-next/pulse/api/v1/places/IT-PROV-013.json','utf8'));
 const {sectorRows,latestSectorObservations,sectorLabel}=await import('../site-next/src/pages/pulse/sector-model.ts');
 const rows=sectorRows(place.catalog,'IT-PROV-013','auto');
 assert.ok(rows.some(o=>o.datasetId==='ACI:AUTOTREND'));
 const c29=rows.filter(o=>o.industry?.code==='C29'&&o.metricId==='MOVIMPRESE:ATTIVE');
 assert.deepEqual(c29.map(o=>o.date).sort(),['2026-Q1','2026-Q2','2026-Q3']);
 assert.ok(c29.every(o=>o.valueNumeric===18));
 assert.match(sectorLabel(c29[0]!),/vehicle manufacturers/);
 const latest=latestSectorObservations(rows);
 assert.ok(latest.some(o=>o.metricId==='ACI:PRA:FIRST_REG'&&o.valueNumeric===1825));
 assert.ok(latest.some(o=>o.industry?.code==='C29'));
 const main=JSON.parse(await readFile('site-next/src/data/pulse-italy/observations.json','utf8')).observations as {id:string;geographyId:string}[];
 // 5058 stored rows minus exactly the 60 named Sardinian province rows withdrawn by pulse-italy-movimprese.py (areas not proven).
 const withdrawn=JSON.parse(await readFile('site-next/src/data/pulse-italy/movimprese-checkpoint.json','utf8')).withdrawnSardiniaProvinceRows as string[];
 assert.equal(withdrawn.length,60);assert.ok(withdrawn.every(id=>/^MOVIMPRESE:IT-PROV-(114|115|312|318):/.test(id)));
 assert.equal(main.length,5058-withdrawn.length,'Main catalog IDs preserved; ACI stays in sidecar');assert.ok(!main.some(o=>withdrawn.includes(o.id)));
});

test('Italian selector search filters choices without deleting options or changing geography',()=>{
 const dom=new JSDOM(`<main>${renderSharedGeographicControls('IT-PROV-013')}</main>`,{url:'https://pulse.test/pulse/?geo=IT-PROV-013'}),win=dom.window;
 const old={HTMLSelectElement:globalThis.HTMLSelectElement,HTMLInputElement:globalThis.HTMLInputElement,requestAnimationFrame:globalThis.requestAnimationFrame};
 Object.assign(globalThis,{HTMLSelectElement:win.HTMLSelectElement,HTMLInputElement:win.HTMLInputElement,requestAnimationFrame:()=>0});
 const root=win.document.querySelector('main')!,state=createGeographicSelection(win as unknown as Window),dispose=wireSharedGeographicControls(root,state);
 try{const input=root.querySelector<HTMLInputElement>('[aria-label="Cerca comune"]')!,select=root.querySelector<HTMLSelectElement>('[data-shared-municipality]')!;const total=select.options.length;input.value='cantu';input.dispatchEvent(new win.Event('input',{bubbles:true}));assert.equal(select.options.length,total);assert.equal(select.value,'');assert.deepEqual(Array.from(select.options).filter(o=>o.value&&!o.hidden).map(o=>o.value),['IT-COM-013041']);assert.equal(root.querySelector<HTMLSelectElement>('[data-shared-region]')!.value,'IT-REG-03');assert.equal(state.getId(),'IT-PROV-013');}finally{dispose();state.dispose();dom.window.close();Object.assign(globalThis,old);}
});

test('changing Regione from Lombardia/Como to Liguria clears province and syncs URL history',async()=>{
 const {build}=await import('esbuild');
 const bundled=await build({entryPoints:[decodeURIComponent(new URL('../site-next/src/pages/pulse/atlas.ts',import.meta.url).pathname)],bundle:true,write:false,format:'iife',globalName:'PulseItalyGeo',platform:'browser',loader:{'.css':'empty','.svg':'text'},plugins:[{name:'flags',setup(b){b.onLoad({filter:/LICENSE/},async args=>({contents:await readFile(args.path,'utf8'),loader:'text'}));b.onLoad({filter:/pulse\/icons\.ts$/},async args=>({contents:(await readFile(args.path,'utf8')).replace(/^const flagAssets = .*$/m,'const flagAssets: Record<string,string> = {};'),loader:'ts'}));}}]});
 const dom=new JSDOM('<main id="root"><div data-geo-identity></div><div data-county-geography hidden></div><div data-geo-kpis></div><section data-county-dashboard hidden></section><details data-geography-tools open><section class="pulse-ops__grid"><aside class="pulse-market-module"><div data-market-ranking></div></aside></section></details><div data-catalog-workspace></div></main>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://pulse.test/pulse/?geo=IT'});
 const w=dom.window;w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};w.HTMLCanvasElement.prototype.getContext=()=>null;
 w.matchMedia=query=>Object.assign(new w.EventTarget(),{matches:true,media:query,onchange:null,addListener(){},removeListener(){}});
 w.SVGSVGElement.prototype.createSVGRect=()=>new w.DOMRect();
 Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{get(){return 800;}});Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{get(){return 500;}});
 w.fetch=async path=>{const url=String(path);if(url.includes('/boundaries/'))return Response.json({type:'FeatureCollection',features:[]});return Response.json(JSON.parse(await readFile('site-next'+url,'utf8')));};
 w.eval(bundled.outputFiles[0].text+'\nwindow.PulseItalyGeo=PulseItalyGeo;');
 const root=w.document.getElementById('root')!;root.insertAdjacentHTML('beforeend',w.PulseItalyGeo.renderAtlasMarkup());
 const dispose=w.PulseItalyGeo.wireAtlas(root);
 const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setTimeout(r,10));};
 const select=async(selector:string,value:string)=>{const field=root.querySelector(selector);assert.ok(field instanceof w.HTMLSelectElement,selector);field.value=value;field.dispatchEvent(new w.Event('change',{bubbles:true}));await settle();};
 try{
  await settle();
  await select('[data-geo-country]','IT');await select('[data-geo-admin1]','IT-REG-03');await select('[data-geo-admin2]','IT-PROV-013');
  assert.equal(new URL(w.location.href).searchParams.get('geo'),'IT-PROV-013');
  assert.match(root.querySelector('[data-geo-identity]')!.textContent!,/Provincia di Como/);
  assert.ok(root.classList.contains('pulse-county-mode'));
  assert.ok(root.querySelector('[data-county-geography] .pulse-geo-controls'));
  await select('[data-geo-admin1]','IT-REG-07');
  assert.equal(new URL(w.location.href).searchParams.get('geo'),'IT-REG-07');
  assert.equal((root.querySelector('[data-geo-admin1]') as HTMLSelectElement).value,'IT-REG-07');
  assert.equal((root.querySelector('[data-geo-admin2]') as HTMLSelectElement).value,'');
  assert.equal((root.querySelector('[data-geo-admin3]') as HTMLSelectElement).value,'');
  const provinces=[...(root.querySelector('[data-geo-admin2]') as HTMLSelectElement).options].filter(o=>o.value).map(o=>o.value);
  assert.deepEqual(provinces,countyOptions(GEO_NODES,'IT-REG-07').map(n=>n.id));
  assert.ok(!provinces.includes('IT-PROV-013'));
  assert.match(root.querySelector('[data-geo-identity]')!.textContent!,/Liguria/);
  assert.ok(!/Provincia di Como|IT-PROV-013/.test(root.querySelector('[data-geo-identity]')!.textContent!));
  assert.match(root.querySelector('[data-geo-crumbs]')!.textContent!,/Liguria/);
  assert.ok(!/Como/.test(root.querySelector('[data-geo-crumbs]')!.textContent!));
  const back=new Promise<void>(r=>w.addEventListener('popstate',()=>r(),{once:true}));w.history.back();await back;await settle();
  assert.equal(new URL(w.location.href).searchParams.get('geo'),'IT-PROV-013');
  assert.match(root.querySelector('[data-geo-identity]')!.textContent!,/Provincia di Como/);
  const forward=new Promise<void>(r=>w.addEventListener('popstate',()=>r(),{once:true}));w.history.forward();await forward;await settle();
  assert.equal(new URL(w.location.href).searchParams.get('geo'),'IT-REG-07');
  assert.equal((root.querySelector('[data-geo-admin2]') as HTMLSelectElement).value,'');
  assert.match(root.querySelector('[data-geo-identity]')!.textContent!,/Liguria/);
 }finally{dispose();dom.window.close();}
});

test('ACI Autoritratto 2025 fleet: cached source verified, published cells imported as-is, no unpublished comuni',async()=>{
 const evidence=JSON.parse(await readFile('site-next/src/data/pulse-italy/cache/aci-autoritratto-2025-parco.evidence.json','utf8'));
 const zip=await readFile('site-next/src/data/pulse-italy/cache/aci-autoritratto-2025-parco.zip');
 assert.equal(createHash('sha256').update(zip).digest('hex'),evidence.hash);
 const rows=JSON.parse(await readFile('site-next/src/data/pulse-italy/aci-parco.json','utf8')).observations as CatalogObservation[];
 const v=(g:string,m:string)=>rows.find(o=>o.geographyId===g&&o.metricId===`ACI:PARCO:${m}`)?.valueNumeric;
 for(const m of ['AUTOVETTURE','MOTOCICLI','TOTALE']){
  assert.equal(v('IT',m),evidence.expectedNational[m]);
  assert.equal(v('IT-REG-07',m),evidence.expectedLiguria[m]);
  assert.equal(v('IT-COM-010025',m),evidence.expectedGenovaComune[m]);
 }
 assert.equal(new Set(rows.map(o=>o.id)).size,rows.length);
 assert.ok(rows.every(o=>o.provenance==='official-aci'&&o.date==='2025'&&o.comparisonEligible===false&&o.sourceHash===evidence.hash));
 const checkpoint=JSON.parse(await readFile('site-next/src/data/pulse-italy/aci-parco-checkpoint.json','utf8'));
 assert.equal(rows.filter(o=>o.level==='admin3').length,checkpoint.comuni*3,'only matched comuni get rows; unmatched names are listed, never guessed');
 assert.ok(!rows.some(o=>['IT-PROV-114','IT-PROV-115','IT-PROV-312','IT-PROV-318'].includes(o.geographyId)),'pre-2026 Sardinian provinces never land on 2026 provinces');
});

test('Registro Imprese 6-digit car services: source verified, Genova cells exact, Sardinia kept on pre-2026 provinces',async()=>{
 const evidence=JSON.parse(await readFile('site-next/src/data/pulse-italy/cache/cciaa-imprese-attive-ateco6-2026-09-30.evidence.json','utf8'));
 assert.equal(createHash('sha256').update(await readFile('site-next/src/data/pulse-italy/cache/cciaa-imprese-attive-ateco6-2026-09-30.csv')).digest('hex'),evidence.hash);
 const rows=JSON.parse(await readFile('site-next/src/data/pulse-italy/cciaa-ateco6.json','utf8')).observations as CatalogObservation[];
 const v=(g:string,c:string)=>rows.find(o=>o.geographyId===g&&o.metricId===`CCIAA:ATECO6:${c}`)?.valueNumeric;
 for(const [c,n] of Object.entries(evidence.expectedGenova))assert.equal(v('IT-PROV-210',c),n);
 for(const [c,n] of Object.entries(evidence.expectedItalySumOfRows))assert.equal(v('IT',c),n);
 assert.equal(rows.find(o=>o.metricId==='CCIAA:ATECO6:953120')!.industry!.code,'95.31.20');
 assert.ok(rows.every(o=>o.level!=='admin3'),'source is province-level: no comune rows');
 assert.ok(!rows.some(o=>['IT-PROV-114','IT-PROV-115','IT-PROV-312','IT-PROV-318'].includes(o.geographyId)));
 assert.ok(rows.filter(o=>o.level!=='admin2').every(o=>/calculated/.test(o.statusBasis!)),'region/Italy sums are labelled calculated');
});

test('named car-service lists: inside their province, no closed places, tiers backed by evidence, OSM never copied',async()=>{
 const geo=JSON.parse(await readFile('site-next/src/data/pulse-italy/geographies.json','utf8')).nodes as {id:string;parentId:string}[];
 const parent=new Map(geo.map(n=>[n.id,n.parentId]));
 for(const pid of await listedProvinces()){
  const list=JSON.parse(await readFile(`site-next/pulse/api/v1/business-lists/${pid}.json`,'utf8'));
  for(const b of list.businesses){
   assert.equal(parent.get(b.comuneId),pid,`${b.name} is placed in a comune of ${pid}`);
   assert.notEqual(b.status,'permanently_closed');
   assert.ok(!String(b.id).startsWith('osm:'),'ODbL records are corroboration only');
   if(b.tier==='verified')assert.ok(b.evidence.vat&&b.evidence.viesName&&b.evidence.viesCheckedAt,'verified needs VIES evidence');
   if(b.tier==='crosschecked')assert.ok(new Set(b.evidence.sources.map((s:{dataset:string})=>s.dataset).filter((d:string)=>d!=='Overture')).size+(b.evidence.alsoOnOpenStreetMap?1:0)+(b.evidence.onMitInspectionList2019?1:0)>=2,`${b.name}: Overture's own record is not an independent source`);
   if(b.tier==='crosschecked'&&b.evidence.websiteHttp)assert.match(String(b.evidence.websiteHttp),/^[23]/,'a dead website cannot support cross-checked');
  }
  for(const [code,c] of Object.entries(list.coverage) as [string,{listed:number}][])assert.equal(c.listed,list.businesses.filter((b:{service:string})=>b.service===code).length);
  // Opportunity counts use checked places only, and building trades never pass as car services.
  for(const c of list.comuni??[])for(const [code,n] of Object.entries(c.places) as [string,number][])assert.equal(n,list.businesses.filter((b:{comuneId:string;service:string;tier:string})=>b.comuneId===c.comuneId&&b.service===code&&b.tier!=='unverified').length,`${c.comune} ${code}`);
  for(const b of list.businesses as {name:string}[])assert.ok(!(/IMPIANTI ELETTRICI|ELETTRICISTA|ANTENNIST|TERMOIDRAUL|CALDAI|RISCALDAMENT/i.test(b.name)&&!/AUTO|MOTO|OFFICINA|CARROZZ|GOMM|VEICOL/i.test(b.name)),`${b.name} is not a car service`);
 }
});
test('business map: every listed comune has a published, hash-verified ISTAT outline the map can load',async()=>{
 const manifest=JSON.parse(await readFile('site-next/src/data/pulse-italy/boundary-manifest.json','utf8')) as {files:{name:string;hash:string}[]};
 for(const pid of await listedProvinces()){
  const list=JSON.parse(await readFile(`site-next/pulse/api/v1/business-lists/${pid}.json`,'utf8'));
  for(const path of new Set(list.businesses.map((b:{comuneId:string})=>GEO_NODES.find(n=>n.id===b.comuneId)?.boundary?.path))){
   assert.match(String(path),/^\/pulse\/api\/v1\/boundaries\/IT\/[a-z0-9-]+\.json$/);
   const name=String(path).split('/').at(-1)!,bytes=await readFile(`site-next/pulse/api/v1/boundaries/IT/${name}`);
   assert.equal(createHash('sha256').update(bytes).digest('hex'),manifest.files.find(f=>f.name===name)?.hash,`${name} matches the ISTAT manifest`);
  }
  assert.ok(list.businesses.every((b:{lat:number;lon:number})=>b.lat>35.4&&b.lat<47.1&&b.lon>6.6&&b.lon<18.6),`${pid}: every dot sits inside Italy`);
 }
});
test('tracking is off until launch and the cookie banner follows the Garante rules',async()=>{
 const dom=new JSDOM('<main></main><footer><a href="/cookies/">Cookie Policy</a></footer>',{url:'https://example.it/'});
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,location:dom.window.location});
 const t=await import('../site-next/src/shared/tracking.ts');
 t.initTracking();t.track('Pulse businesses','map_open','Liguria');
 assert.equal(document.querySelector('script[data-matomo]'),null,'no analytics script without launch config');
 assert.equal(dom.window._paq,undefined,'no events queued without launch config');
 assert.equal(document.querySelector('.consent'),null,'no banner while no marketing tag exists');
 assert.equal(t.consentChoice(),null,'no consent is ever assumed');
 const src=await readFile('site-next/src/shared/tracking.ts','utf8');
 assert.match(src,/'disableCookies'/);assert.match(src,/data-consent="no" aria-label="Close and reject"/);assert.match(src,/182 \* 24/);
 const list=await readFile('site-next/src/pages/pulse/business-list.ts','utf8');
 for(const call of list.matchAll(/track\(([^;]+)\)/g))assert.doesNotMatch(call[1],/\bb\.(name|email|phone)\b|coords|latitude|longitude|\bhere\b|find\.value/,'events never carry business, personal or location data');
});
test('ACI used-car history: 13 monthly reports, every province, wrong printed years documented, Genova year-on-year renders',async()=>{
 const rows=JSON.parse(await readFile('site-next/src/data/pulse-italy/aci-autotrend.json','utf8')).observations as {date:string;level:string;metricId:string;geographyId:string;valueNumeric:number;sourceHash:string}[];
 const months=[...new Set(rows.map(r=>r.date))].sort();assert.deepEqual([months[0],months.at(-1),months.length],['2025-10','2026-10',13]);
 for(const m of months){const prov=rows.filter(r=>r.date===m&&r.level==='admin2'&&r.metricId==='ACI:PRA:OWNERSHIP_TRANSFER');assert.equal(prov.length,107,m);
  const ev=JSON.parse(await readFile(`site-next/src/data/pulse-italy/cache/aci-autotrend-${m}.evidence.json`,'utf8'));assert.equal(createHash('sha256').update(await readFile(`site-next/src/data/pulse-italy/cache/aci-autotrend-${m}.pdf`)).digest('hex'),ev.hash,m);
  assert.ok(rows.filter(r=>r.date===m).every(r=>r.sourceHash===ev.hash),m);}
 for(const m of ['2026-05','2026-06'])assert.match(JSON.parse(await readFile(`site-next/src/data/pulse-italy/cache/aci-autotrend-${m}.evidence.json`,'utf8')).tableHeaderNote,/wrong year/);
 const g=(d:string)=>rows.find(r=>r.geographyId==='IT-PROV-210'&&r.date===d&&r.metricId==='ACI:PRA:OWNERSHIP_TRANSFER')!.valueNumeric;
 assert.deepEqual([g('2025-10'),g('2026-10')],[3303,3088]);
 const {renderSectorLocal}=await import('../site-next/src/pages/pulse/sector-intelligence.ts');
 const html=renderSectorLocal(JSON.parse(await readFile('site-next/pulse/api/v1/places/IT-PROV-210.json','utf8')),'auto');
 assert.match(html,/6\.5% vs Oct 2025/);assert.match(html,/Used cars changing hands, month by month/);
});
test('ISTAT road accidents: release totals, every province, capitals placed only when unambiguous, small counts shown as differences',async()=>{
 const rows=JSON.parse(await readFile('site-next/src/data/pulse-italy/istat-incidenti.json','utf8')).observations as {geographyId:string;level:string;date:string;metricId:string;valueNumeric:number;sourceHash:string}[];
 const ev=JSON.parse(await readFile('site-next/src/data/pulse-italy/cache/istat-incidenti-2025.evidence.json','utf8'));
 assert.equal(createHash('sha256').update(await readFile('site-next/src/data/pulse-italy/cache/istat-incidenti-2025-tavole-incidenti-15ottobre2026.zip')).digest('hex'),ev.hash);
 const v=(g:string,y:string,m:string)=>rows.find(r=>r.geographyId===g&&r.date===y&&r.metricId===`ISTAT:ROAD:${m}`)?.valueNumeric;
 for(const y of ['2024','2025'])for(const m of ['ACCIDENTS','DEATHS','INJURED'])assert.equal(v('IT',y,m),ev.expectedNational[y][m],`${y} ${m}`);
 assert.equal(new Set(rows.filter(r=>r.level==='admin2'&&r.date==='2025').map(r=>r.geographyId)).size,107);
 assert.equal(v('IT-COM-103072','2025','ACCIDENTS'),122,'Verbano-Cusio-Ossola row is Verbania');
 for(const id of ['IT-COM-040012','IT-COM-041044','IT-COM-045010','IT-COM-110002'])assert.ok(!rows.some(r=>r.geographyId===id),`${id}: multi-capital province is never placed on one comune`);
 assert.ok(rows.every(r=>r.sourceHash===ev.hash));
 const {renderSectorLocal}=await import('../site-next/src/pages/pulse/sector-intelligence.ts');
 const html=renderSectorLocal(JSON.parse(await readFile('site-next/pulse/api/v1/places/IT-COM-010025.json','utf8')),'auto');
 assert.match(html,/Road safety in Genova · 2025/);assert.match(html,/↑ 8 \(13 in 2024\)/);assert.match(html,/covers the city itself/);
});
test('IVASS RUI insurance offices: counts only (no personal data), active registrations, nothing guessed, province sums labelled calculated',async()=>{
 const text=await readFile('site-next/src/data/pulse-italy/ivass-rui.json','utf8');
 const rows=JSON.parse(text).observations as {geographyId:string;level:string;metricId:string;valueNumeric:number;qualityFlag:string|null;sourceHash:string}[];
 const ev=JSON.parse(await readFile('site-next/src/data/pulse-italy/cache/ivass-rui-2026-11-21.evidence.json','utf8'));
 assert.equal(createHash('sha256').update(await readFile('site-next/src/data/pulse-italy/cache/ivass-rui-2026-11-21.zip')).digest('hex'),ev.hash);
 assert.equal(ev.license,'CC-BY-4.0');
 assert.doesNotMatch(text,/COGNOME|DATA_NASCITA|NUMERO_ISCRIZIONE|\b[ABE]0{3}\d{6}\b/,'no names, birth data or registration numbers are published');
 const v=(g:string,m:string)=>rows.find(r=>r.geographyId===g&&r.metricId===`IVASS:RUI:${m}`);
 assert.deepEqual([v('IT-COM-010025','OFFICES')!.valueNumeric,v('IT-COM-010025','OFFICES')!.qualityFlag],[304,null]);
 assert.equal(v('IT-PROV-210','OFFICES')!.qualityFlag,'calculated');
 const cp=JSON.parse(await readFile('site-next/src/data/pulse-italy/ivass-rui-checkpoint.json','utf8'));
 assert.ok(cp.officesNotPlaced<=0.02*cp.activeOfficeRecords);assert.ok(cp.notPlacedNames.some(([n]:[string])=>n.startsWith('MESTRE')),'districts are reported, not guessed');
 // A comune with only broker offices truly has 0 agent offices; every listed place has at least one office.
 assert.ok(rows.every(r=>r.sourceHash===ev.hash&&r.valueNumeric>=0));assert.ok(rows.filter(r=>r.metricId==='IVASS:RUI:OFFICES').every(r=>r.valueNumeric>0));
});
