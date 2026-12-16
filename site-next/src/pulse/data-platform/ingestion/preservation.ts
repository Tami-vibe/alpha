import { createHash } from 'node:crypto';
import type { CatalogObservation } from '../schemas/metric';
export function stableHash(value:unknown):string{
  const canonical=(item:unknown):unknown=>Array.isArray(item)?item.map(canonical):item&&typeof item==='object'?Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b)).map(([key,v])=>[key,canonical(v)])):item;
  return createHash('sha256').update(JSON.stringify(canonical(value))).digest('hex');
}
export function identityHash(row:CatalogObservation){return stableHash([row.id,row.metricId,row.datasetId,row.geographyId,row.level,row.date,row.unit,row.source,row.sourceUrl]);}
export type PreservationLock={originals:Record<string,string>;identities:Record<string,string>};
export function validatePreservation(rows:readonly CatalogObservation[],lock:PreservationLock){
  const byId=new Map(rows.map(row=>[row.id,row]));
  for(const [id,hash]of Object.entries(lock.originals)){const row=byId.get(id);if(!row||stableHash(row)!==hash)throw new Error(`Immutable original observation changed: ${id}`);}
  for(const [id,hash]of Object.entries(lock.identities)){const row=byId.get(id);if(!row||identityHash(row)!==hash)throw new Error(`Protected observation identity changed: ${id}`);}
}
