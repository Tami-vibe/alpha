import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer, request } from 'node:http';
import { pulseApiMiddleware } from '../site-next/src/pulse/data-platform/api/dev-middleware.ts';
import { scanCatalog, catalogDigest } from './helpers/catalog-reader.ts';
import { normalizeObservation, type CatalogObservation } from '../site-next/src/pulse/data-platform/schemas/metric.ts';

test('API containment uses only synthetic fixtures; normal routes fall through', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'pulse-security-'));
  mkdirSync(join(dir, 'api')); writeFileSync(join(dir,'api','valid.json'), '{"ok":true}');
  writeFileSync(join(dir,'outside.json'), '{"synthetic":true}');
  symlinkSync(join(dir,'outside.json'),join(dir,'api','link.json'));
  const middleware = pulseApiMiddleware(join(dir,'api'));
  const server = createServer((req,res)=>middleware(req,res,()=>{res.statusCode=202;res.end('normal');}));
  await new Promise<void>(r=>server.listen(0,'127.0.0.1',r));
  const port = (server.address() as {port:number}).port;
  const get = (path:string) => new Promise<{status:number;body:string}>((resolve,reject)=>{
    const req=request({hostname:'127.0.0.1',port,path},res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode!,body}));});req.on('error',reject);req.end();
  });
  try {
    for (const tail of ['../outside.json','%2e%2e/outside.json','%252e%252e/outside.json','..%2foutside.json','..%5coutside.json','link.json','.pulse-candidate-test/catalog.json','.pulse-previous/catalog.json']) {
      assert.equal((await get('/pulse/api/'+tail)).status,403,tail);
    }
    assert.deepEqual(await get('/pulse/api/valid.json?x=1'),{status:200,body:'{"ok":true}'});
    assert.equal((await get('/pulse/api/')).status,404);
    assert.equal((await get('/pulse/api/missing.json')).status,404);
    assert.equal((await get('/pulse/api/%zz')).status,400);
    assert.equal((await get('/pulse/')).status,202);
    assert.equal((await get('/src/main.ts')).status,202);
  } finally { await new Promise<void>(r=>server.close(()=>r())); rmSync(dir,{recursive:true,force:true}); }
});

test('published inventory preserves every original field and canonical metadata', () => {
  const before=JSON.parse(readFileSync('artifacts/pulse-foundation/before.json','utf8'));
  const originalIds=new Set(before.observations.map((row:CatalogObservation)=>row.id));
  const selectedGeographies=new Set(['US-48215','US-TX','US','world']);
  const selected:CatalogObservation[]=[];const uniqueIds=new Set<string>();
  const inventory=scanCatalog('site-next/pulse/api/v1/catalog.json',row=>{assert.ok(!uniqueIds.has(row.id),row.id);uniqueIds.add(row.id);if(originalIds.has(row.id)||selectedGeographies.has(row.geographyId))selected.push(row);});
  const after={observations:selected};
  assert.equal(before.observations.length,6836); assert.ok(inventory.count >= 6836);
  const indexed=new Map(after.observations.map((o:CatalogObservation)=>[o.id,o])); assert.equal(indexed.size,after.observations.length);
  const withdrawn=new Set((JSON.parse(readFileSync('site-next/src/data/pulse-preservation.json','utf8')).withdrawn??[]).map((w:{id:string})=>w.id));
  for (const row of before.observations) {
    if(withdrawn.has(row.id)){assert.ok(!indexed.has(row.id),`withdrawn ${row.id} still published`);continue;}
    const actual=indexed.get(row.id); assert.ok(actual); const {metadata,...original}=actual;
    assert.deepEqual(original,row,row.id); assert.deepEqual(metadata,normalizeObservation(row).metadata);
  }
  for(const id of ['US-48215','US-TX','US','world']) {
    const rows=after.observations.filter((o:CatalogObservation)=>o.geographyId===id);assert.ok(rows.length,id);
    const place=JSON.parse(readFileSync(`site-next/pulse/api/v1/places/${id}.json`,'utf8'));
    assert.deepEqual(place.catalog,rows);
  }
  assert.deepEqual(catalogDigest('site-next/pulse/api/v1/bundle.json'),catalogDigest('site-next/pulse/api/v1/catalog.json'));
  assert.equal(uniqueIds.size,inventory.sourceRecordCount);
});
