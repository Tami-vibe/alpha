import { open, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';
import type { CatalogObservation } from '../schemas/metric';
export type CatalogSnapshot={observations:CatalogObservation[];[key:string]:unknown};
/** Row-wise valid JSON avoids V8's single-string limit while preserving the v1 contract. */
export async function writeCatalog(path:string,catalog:CatalogSnapshot,bundle?:Record<string,unknown>){
  await mkdir(dirname(path),{recursive:true});const file=await open(path,'w');
  try{
    const {observations,...meta}=catalog;
    const prefix=bundle?JSON.stringify(bundle).slice(0,-1)+',"catalog":':'';
    await file.write(prefix+JSON.stringify(meta).slice(0,-1)+',"observations":[\n');
    for(let i=0;i<observations.length;i+=250){const lines=observations.slice(i,i+250).map((row,index)=>(i+index?',':'')+JSON.stringify(row));await file.write(lines.join('\n')+'\n');}
    await file.write(bundle?']}}\n':']}\n');await file.sync();
  }finally{await file.close();}
}

/** Add a bounded batch without parsing/re-serializing any existing source record. */
export async function appendCatalog(source:string,target:string,observations:CatalogObservation[],sources:unknown[]=[],counts?:{datasetCount:number;uniqueMetricKeys:number}){
  const {createReadStream}=await import('node:fs');
  const {rename}=await import('node:fs/promises');
  const input=await open(source,'r'),output=await open(target+'.tmp','w');
  try{
    const head=Buffer.alloc(128*1024),{bytesRead}=await input.read(head,0,head.length,0);
    const first=head.subarray(0,bytesRead).indexOf(10);if(first<0)throw new Error('Catalog header exceeds bound');
    const line=head.subarray(0,first).toString(),bundle=line.includes(',"catalog":{');
    const meta=JSON.parse(line.slice(0,-1)+'[]'+'}'.repeat(bundle?2:1));
    const catalog=bundle?meta.catalog:meta;
    catalog.sourceRecordCount+=observations.length;
    catalog.datasetCount=counts?.datasetCount??catalog.datasetCount+new Set(observations.map(r=>r.datasetId)).size;
    catalog.uniqueMetricKeys=counts?.uniqueMetricKeys??catalog.uniqueMetricKeys+new Set(observations.map(r=>r.metricId)).size;
    if(bundle){meta.sources.push(...sources);if(!meta.countries.includes('IT'))meta.countries.push('IT');}
    const {observations:unused,...info}=catalog;
    const {catalog:unusedCatalog,...bundleInfo}=meta;
    const prefix=bundle?JSON.stringify(bundleInfo).slice(0,-1)+',"catalog":':'';
    await output.write(prefix+JSON.stringify(info).slice(0,-1)+',"observations":[\n');
    const size=(await input.stat()).size,footer=Buffer.from(bundle?']}}\n':']}\n');
    const end=Buffer.alloc(footer.length);await input.read(end,0,end.length,size-end.length);
    if(!end.equals(footer))throw new Error('Unexpected catalog terminator');
    for await(const chunk of createReadStream(source,{start:first+1,end:size-footer.length-1}))await output.write(chunk);
    for(const row of observations)await output.write(','+JSON.stringify(row)+'\n');
    await output.write(footer);await output.sync();
  }finally{await input.close();await output.close();}
  await rename(target+'.tmp',target);
}
