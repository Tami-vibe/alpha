import {test} from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {renderAvailableMeasures} from '../site-next/src/pages/pulse/sector-intelligence.ts';
import {comparisonMarkup} from '../site-next/src/pages/pulse/metric-presentation.ts';
import {REVIEWED_WATER_OBSERVATIONS as rows} from '../site-next/src/data/pulse-reviewed-water.ts';
test('direction markers and comparison periods follow verified numbers, never branding',()=>{
 const current=rows.find(o=>o.metricId==='BMC:BW:retail'&&o.date==='2025')!,previous=rows.find(o=>o.metricId===current.metricId&&o.date==='2024')!;
 assert.match(comparisonMarkup(current,rows),/data-movement="up"/);assert.match(comparisonMarkup(current,rows),/vs 2024/);
 assert.match(comparisonMarkup({...current,valueNumeric:1},[previous]),/data-movement="down"/);
 assert.ok(!comparisonMarkup({...current,comparisonEligible:false},[previous]).includes('data-movement='));
 const css=readFileSync('site-next/src/pages/pulse/style.css','utf8');assert.match(css,/data-movement="up"\] \{ color: var\(--pulse-up\)/);
});
test('available measures sort newest first and disclose earlier-year records without mutations',()=>{
 const a=rows[0],items=[{...a,id:'old',label:'Old',date:'2023',year:2023},{...a,id:'new',label:'Newest',date:'2025',year:2025},{...a,id:'middle',label:'Middle',date:'2024',year:2024}];
 const before=JSON.stringify(items),html=renderAvailableMeasures(items,items);
 assert.ok(html.indexOf('Newest')<html.indexOf('Historical-only'));assert.ok(html.indexOf('Middle')<html.indexOf('Old'));
 assert.match(html,/Green means higher, not necessarily better/);assert.equal(JSON.stringify(items),before);
});

test('a negative baseline (net balance -10 to -12) shows an absolute movement, never a contradictory percentage',()=>{
 const a=rows.find(o=>o.metricId==='BMC:BW:retail'&&o.date==='2025')!,b=rows.find(o=>o.metricId===a.metricId&&o.date==='2024')!;
 const html=comparisonMarkup({...a,valueNumeric:-12},[{...b,valueNumeric:-10}]);
 assert.match(html,/data-movement="down"/);assert.ok(!/\d%/.test(html),'no percentage from a negative base');
});
