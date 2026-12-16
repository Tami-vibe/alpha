import{test}from'node:test';import assert from'node:assert/strict';import{readFile}from'node:fs/promises';import{build}from'esbuild';import{JSDOM,VirtualConsole}from'jsdom';

test('actual Pulse routing keeps geographic scope across sections, controls, breadcrumbs and history',async()=>{
 const bundle=await build({entryPoints:[decodeURIComponent(new URL('../site-next/src/pages/pulse/index.ts',import.meta.url).pathname)],bundle:true,write:false,format:'iife',platform:'browser',loader:{'.css':'empty','.svg':'text'},plugins:[{name:'browser-platform-fixtures',setup(b){
  b.onLoad({filter:/shared\/layout\.ts$/},()=>({contents:'export function initializePage(){}',loader:'ts'}));
  b.onLoad({filter:/shared\/secondary-navigation\.ts$/},()=>({contents:'export function initializeSecondaryNavigation(){}',loader:'ts'}));
  b.onLoad({filter:/LICENSE/},async args=>({contents:await readFile(args.path,'utf8'),loader:'text'}));
  b.onLoad({filter:/pulse\/icons\.ts$/},async args=>({contents:(await readFile(args.path,'utf8')).replace(/^const flagAssets = .*$/m,'const flagAssets: Record<string,string> = {};'),loader:'ts'}));
 }}]});
 const errors:string[]=[],requests:string[]=[],vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));
 const dom=new JSDOM('<main class="pulse-app"><div data-pulse-topbar></div><aside data-pulse-sidebar></aside><div data-pulse-main></div></main>',{runScripts:'outside-only',pretendToBeVisual:true,url:'https://pulse.test/pulse/?geo=US-48215#overview',virtualConsole:vc}),w=dom.window;
 w.IntersectionObserver=class{observe(){}unobserve(){}disconnect(){}};w.HTMLCanvasElement.prototype.getContext=()=>null;
 w.matchMedia=query=>Object.assign(new w.EventTarget(),{matches:true,media:query,onchange:null,addListener(){},removeListener(){}});w.SVGSVGElement.prototype.createSVGRect=()=>new w.DOMRect();w.HTMLElement.prototype.scrollIntoView=()=>{};w.scrollTo=()=>{};
 Object.defineProperty(w.HTMLElement.prototype,'clientWidth',{get(){return 800;}});Object.defineProperty(w.HTMLElement.prototype,'clientHeight',{get(){return 500;}});
 w.fetch=async path=>{const url=String(path);requests.push(url);assert.match(url,/^\/pulse\/api\/v1\/(places|boundaries)\/[A-Za-z0-9-]+\.json$/);return Response.json(JSON.parse(await readFile('site-next'+url,'utf8')));};
 const element=(selector:string)=>{const e=w.document.querySelector(selector);assert.ok(e,selector);return e;};
 const settle=async()=>{for(let i=0;i<8;i++)await new Promise(r=>setTimeout(r,10));};
 const navigate=async(section:string)=>{const a=element(`[data-screen="${section}"]`);assert.ok(a instanceof w.HTMLAnchorElement);a.click();await settle();assert.equal(w.document.querySelector('[data-screen-id]')?.getAttribute('data-screen-id'),section);};
 const select=async(selector:string,value:string)=>{const field=element(selector);assert.ok(field instanceof w.HTMLSelectElement);field.value=value;field.dispatchEvent(new w.Event('change',{bubbles:true}));await settle();};
 try{
  w.eval(bundle.outputFiles[0].text);await settle();assert.match(element('[data-geo-identity]').textContent,/Hidalgo/);
  for(const section of ['auto','food','travel','electricity','water','restaurant','fashion','luxury','hotel','fuel','demographics']){
   await navigate(section);assert.match(element('[aria-label="Breadcrumb"]').textContent,/United States.*Texas.*Hidalgo/s);
   const local=element('.pulse-sector-local');assert.equal(local.getAttribute('data-geography'),'US-48215');assert.ok([...local.querySelectorAll('[data-geography]')].every(e=>e.getAttribute('data-geography')==='US-48215'));
   assert.equal(new URL(w.location.href).searchParams.get('geo'),'US-48215');
  }
  await navigate('auto');assert.match(element('.pulse-sector-local').textContent,/Car repair & maintenance/);assert.doesNotMatch(element('.pulse-sector-local').textContent,/No automotive observations/);
  const benchmark=element('[data-sector-benchmark]');assert.ok(benchmark instanceof w.HTMLButtonElement);benchmark.click();await settle();assert.match(element('[data-benchmark-geography="US"]').textContent,/Not Hidalgo County statistics/);assert.ok(w.document.querySelector('[data-benchmark-geography="US"] [data-geography="US"]'));
  await select('[data-shared-county]','US-48201');assert.equal(element('.pulse-sector-local').getAttribute('data-geography'),'US-48201');assert.match(element('[aria-label="Breadcrumb"]').textContent,/Harris/);
  const back=new Promise<void>(r=>w.addEventListener('popstate',()=>r(),{once:true}));w.history.back();await back;await settle();assert.equal(element('.pulse-sector-local').getAttribute('data-geography'),'US-48215');
  const forward=new Promise<void>(r=>w.addEventListener('popstate',()=>r(),{once:true}));w.history.forward();await forward;await settle();assert.equal(element('.pulse-sector-local').getAttribute('data-geography'),'US-48201');
  const crumb=element('[data-geographic-crumb="US-TX"]');assert.ok(crumb instanceof w.HTMLAnchorElement);crumb.click();await settle();assert.equal(element('.pulse-sector-local').getAttribute('data-geography'),'US-TX');
  await navigate('food');await select('[data-shared-region]','US-CA');await select('[data-shared-county]','US-06037');assert.equal(element('.pulse-sector-local').getAttribute('data-geography'),'US-06037');
  await navigate('overview');assert.match(element('[data-geo-identity]').textContent,/Los Angeles/);
  assert.equal(requests.filter(url=>url==='/pulse/api/v1/places/US-48215.json').length,2,'One Atlas read and one shared sector-cache read across all sector pages');
  assert.equal(errors.length,0,errors.join('\n'));
 }finally{w.close();}
});
