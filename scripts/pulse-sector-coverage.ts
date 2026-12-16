/** Read-only catalog inventory + sector coverage. No provider requests or publication. */
import{readFileSync,writeFileSync}from'node:fs';import{createHash}from'node:crypto';import assert from'node:assert/strict';
import{GEO_NODES}from'../site-next/src/pulse/data-platform/schemas/hierarchy';
import{scanCatalog}from'../site-next/src/pulse/data-platform/ingestion/catalog-reader';
import{SECTOR_POLICIES,sectorRows,sectorScope}from'../site-next/src/pages/pulse/sector-model';
import{observationOrder,isNumericObservation}from'../site-next/src/pages/pulse/financial-model';
const OUT='artifacts/pulse-connected-sectors/';
type Cell={geographyId:string;sector:string;records:number;numeric:number;context:number;latest:string;order:number;datasets:Set<string>;naics:Set<string>;units:Set<string>;officialProvenance:number;attributed:number};
const cells=new Map<string,Cell>(),ids=new Set<string>(),hash=createHash('sha256');
const inventory=scanCatalog('site-next/pulse/api/v1/catalog.json',o=>{
 assert.ok(!ids.has(o.id));ids.add(o.id);hash.update(JSON.stringify(o)+'\n');
 for(const policy of SECTOR_POLICIES){if(!sectorRows([o],o.geographyId,policy.id).length)continue;
 const key=o.geographyId+'|'+policy.id,c=cells.get(key)??{geographyId:o.geographyId,sector:policy.id,records:0,numeric:0,context:0,latest:o.date,order:observationOrder(o),datasets:new Set(),naics:new Set(),units:new Set(),officialProvenance:0,attributed:0};
 c.records++;if(isNumericObservation(o))c.numeric++;if(sectorScope(o,policy.id)==='broad context')c.context++;
 const order=observationOrder(o);if(Number.isFinite(order)&&(!Number.isFinite(c.order)||order>c.order)){c.order=order;c.latest=o.date;}
 c.datasets.add(o.datasetId);if(o.industry)c.naics.add(o.industry.code+'@'+(o.industry.vintage??'unknown'));c.units.add(o.unit);
 if(o.provenance==='official-bea'||o.provenance==='official-census')c.officialProvenance++;else c.attributed++;cells.set(key,c);
 }
});
const baseline=JSON.parse(readFileSync('artifacts/pulse-geographic-classification/integrity.json','utf8'));const digest=hash.digest('hex');assert.equal(inventory.count,835617);assert.equal(digest,baseline.catalogDigest);assert.equal(ids.size,inventory.count);
const matrix=GEO_NODES.flatMap(node=>SECTOR_POLICIES.map(p=>{const c=cells.get(node.id+'|'+p.id);return{geographyId:node.id,geoid:node.geoid??null,name:node.name,level:node.level,sector:p.id,records:c?.records??0,numericRecords:c?.numeric??0,broadContextRecords:c?.context??0,latestStoredPeriod:c?.latest??null,status:!c?'NOT_STORED':c.context===c.records?'BROAD_CONTEXT_ONLY':'STORED',datasets:[...(c?.datasets??[])],naicsVintages:[...(c?.naics??[])],units:[...(c?.units??[])],officialProvenance:c?.officialProvenance??0,repositoryAttributed:c?.attributed??0,limitation:p.missing};}));
const fields=['geographyId','geoid','name','level','sector','records','numericRecords','broadContextRecords','latestStoredPeriod','status','datasets','naicsVintages','units','officialProvenance','repositoryAttributed','limitation'] as const;
const quote=(v:unknown)=>JSON.stringify(Array.isArray(v)?v.join(';'):v??'');
writeFileSync(OUT+'sector-coverage.csv',[fields.join(','),...matrix.map(c=>fields.map(k=>quote(c[k])).join(','))].join('\n')+'\n');
const sampleIds=['US-48215','US-48201','US-06037','US-17031','US-12086','US-48301','US-31005','US-TX','US','world','CA','EU','GB','EG-CITY-CAIRO'];
writeFileSync(OUT+'sector-coverage-samples.json',JSON.stringify(matrix.filter(c=>sampleIds.includes(c.geographyId)),null,2));
writeFileSync(OUT+'integrity.json',JSON.stringify({status:'PASS',records:inventory.count,uniqueIds:ids.size,catalogDigest:digest,allPublishedRecordsUnchanged:true,geographies:GEO_NODES.length,coverageRows:matrix.length,independentProviderVerification:'Not exhaustive; this mission inventories attributed published records and preserves the previous verified catalog.'},null,2));console.log(JSON.stringify({status:'PASS',records:inventory.count,geographies:GEO_NODES.length,coverageRows:matrix.length}));
