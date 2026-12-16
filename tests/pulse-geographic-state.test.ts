import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {createGeographicSelection} from '../site-next/src/pages/pulse/geographic-state.ts';
import {renderGeographicBreadcrumbs,renderSharedGeographicControls} from '../site-next/src/pages/pulse/geographic-ui.ts';

test('shared selection survives sector navigation, refresh and browser Back/Forward',async()=>{
 const dom=new JSDOM('',{url:'https://pulse.test/pulse/#overview'}),w=dom.window,state=createGeographicSelection(w as unknown as Window);
 try{
  state.select('US');state.select('US-TX');state.select('US-48215');
  assert.equal(new URL(w.location.href).searchParams.get('geo'),'US-48215');
  w.history.pushState(null,'','?geo=US-48215#auto');state.sync();assert.equal(state.getId(),'US-48215');
  const refreshed=new JSDOM('',{url:w.location.href}),fresh=createGeographicSelection(refreshed.window as unknown as Window);
  assert.equal(fresh.getId(),'US-48215');fresh.dispose();refreshed.window.close();
  state.select('US-48201');assert.equal(w.location.hash,'#auto');
  const back=new Promise<void>(r=>w.addEventListener('popstate',()=>r(),{once:true}));w.history.back();await back;assert.equal(state.getId(),'US-48215');
  const forward=new Promise<void>(r=>w.addEventListener('popstate',()=>r(),{once:true}));w.history.forward();await forward;assert.equal(state.getId(),'US-48201');
 }finally{state.dispose();w.close();}
});
test('URL selection wins over persisted state; storage-free mode and invalid URLs are explicit',()=>{
 const dom=new JSDOM('',{url:'https://pulse.test/pulse/?geo=US-48215#food'}),w=dom.window;
 w.localStorage.setItem('alpha-pulse-geography','US-48201');const state=createGeographicSelection(w as unknown as Window);
 try{assert.equal(state.getId(),'US-48215');assert.throws(()=>state.select('invented'));
 w.history.replaceState(null,'','?geo=not-cataloged#food');state.sync();assert.match(state.getNotice(),/not cataloged/);assert.equal(state.getId(),'world');}
 finally{state.dispose();w.close();}
 const saved=new JSDOM('',{url:'https://pulse.test/pulse/#travel'});saved.window.localStorage.setItem('alpha-pulse-geography','US-48215');const restored=createGeographicSelection(saved.window as unknown as Window);assert.equal(restored.getId(),'US-48215');assert.match(saved.window.location.search,/geo=US-48215/);restored.dispose();saved.window.close();
 const privateDom=new JSDOM('',{url:'https://pulse.test/pulse/?geo=US-31005#food'});Object.defineProperty(privateDom.window,'localStorage',{get(){throw new Error('blocked');}});const privateState=createGeographicSelection(privateDom.window as unknown as Window);privateState.select('US-48301');assert.equal(privateState.getId(),'US-48301');privateState.dispose();privateDom.window.close();
});
test('sector breadcrumbs preserve exact ancestors and controls preserve selected county classification',()=>{
 const html=renderGeographicBreadcrumbs('US-48215','Automotive','auto'),dom=new JSDOM(html);
 assert.deepEqual([...dom.window.document.querySelectorAll('a')].map(a=>a.textContent),['United States','Texas','Hidalgo County']);
 assert.ok([...dom.window.document.querySelectorAll('a')].every(a=>a.href.endsWith('#auto')));assert.equal(dom.window.document.querySelector('[aria-current="page"]')?.textContent,'Automotive');
 dom.window.close();const controls=new JSDOM(renderSharedGeographicControls('US-48215'));
 assert.equal(controls.window.document.querySelector<HTMLSelectElement>('[data-shared-country]')?.value,'US');assert.equal(controls.window.document.querySelector<HTMLSelectElement>('[data-shared-region]')?.value,'US-TX');assert.equal(controls.window.document.querySelector<HTMLSelectElement>('[data-shared-county]')?.value,'US-48215');
 assert.equal(controls.window.document.querySelectorAll('[data-shared-region] option').length,52);controls.window.close();
});

test('place selectors and headings use plain names: no "County equivalent" unless two places share a name',async()=>{
 const {placeLabel,placeKind}=await import('../site-next/src/pages/pulse/geographic-ui.ts');
 const {GEO_NODES}=await import('../site-next/src/pulse/data-platform/schemas/hierarchy.ts');
 const tx=GEO_NODES.filter(n=>n.parentId==='US-TX'&&n.level==='admin2');
 assert.ok(tx.length>200);
 assert.ok(tx.every(n=>!placeLabel(n,tx).includes('·')),'Texas counties have unique names, so no type is shown');
 assert.equal(placeKind({name:'Hidalgo County',localType:'County equivalent'}),'County');
 assert.ok(!renderSharedGeographicControls('US-48215').includes('County equivalent'),'Automotive/sector selector');
 const {readFileSync}=await import('node:fs');
 for(const f of ['atlas.ts','geographic-ui.ts','index.ts','sector-intelligence.ts'])
  assert.ok(!/localType\.toLowerCase\(\)|\$\{esc\(n\.localType\)\}/.test(readFileSync(`site-next/src/pages/pulse/${f}`,'utf8')),`${f}: place labels must go through placeLabel/placeKind`);
});
