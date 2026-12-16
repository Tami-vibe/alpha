import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parityAcsJobs,appendNewRows} from '../scripts/pulse-parity.ts';
import {parseBatch,acs1Job} from '../scripts/pulse-nationwide.ts';
import type {CatalogObservation} from '../site-next/src/pulse/data-platform/schemas/metric';
test('ACS1 is annual, exact-GEOID, and never creates values for ineligible or sentinel cells',()=>{
 const data=[['NAME','B01003_001E','B19013_001E','B25064_001E','B25001_001E','state','county'],['Harris','5009302','74629','-666666666','2000000','48','201']];
 const batch=parseBatch(data,acs1Job(2024),[{id:'US-48201',parentId:'US-TX',level:'admin2',countryCode:'US',geoid:'48201'}],'2026-11-20T00:00:00Z','test');
 assert.equal(batch.observations.length,3);assert.equal(batch.missing.length,1);const first=batch.observations[0];assert.equal(first.id,'ACS1:48201:B01003_001E:2024');assert.equal(first.date,'2024');assert.equal(first.cadence,'year');assert.equal(first.publicationDate,null);assert.equal(first.geoid,'48201');assert.match(first.note,/eligibility/);assert.equal(first.comparisonEligible,false);
 assert.equal(parityAcsJobs().length,4);assert.throws(()=>acs1Job(2020));
});
test('parity appends histories without rewriting earlier observations or adding duplicate pilot IDs',()=>{
 const row:CatalogObservation=JSON.parse(readFileSync('site-next/pulse/api/v1/places/US-48215.json','utf8')).catalog[0];
 const result=appendNewRows([row],[{...row,value:'999',valueNumeric:999},{...row,id:'pilot'},{...row,id:'new'}],new Set(['pilot']));assert.equal(result.added,1);assert.equal(result.observations[0],row);assert.equal(result.observations.length,2);
});
