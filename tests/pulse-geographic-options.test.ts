import {test} from 'node:test';
import assert from 'node:assert/strict';
import {GEO_NODES, type GeoNode} from '../site-next/src/pulse/data-platform/schemas/hierarchy.ts';
import {regionOptions,countyOptions,sourceAreaOptions} from '../site-next/src/pages/pulse/geographic-options.ts';

test('US state dropdown contains exactly the 50 states and DC, without cities or source markets',()=>{
  const before=JSON.stringify(GEO_NODES),states=regionOptions(GEO_NODES,'US');
  assert.equal(states.length,51);assert.equal(new Set(states.map(n=>n.geoid)).size,51);
  assert.ok(states.some(n=>n.id==='US-DC'&&n.geoid==='11'));
  assert.ok(states.every(n=>n.level==='admin1'&&n.parentId==='US'&&n.countryCode==='US'));
  assert.ok(!states.some(n=>/CITY|MARKET|BEA/.test(n.id)));
  const territory:GeoNode={id:'US-PR',parentId:'US',level:'admin1',name:'Puerto Rico',localType:'Territory',geoid:'72',countryCode:'US',sourceUrl:'https://www.census.gov/'};
  assert.equal(regionOptions([...GEO_NODES,territory],'US').length,51);
  assert.equal(JSON.stringify(GEO_NODES),before,'Dropdown classification must not mutate identities/relationships');
});

test('US counties require both an administrative parent and the matching state GEOID prefix',()=>{
  const state=GEO_NODES.find(n=>n.id==='US-TX')!,county=GEO_NODES.find(n=>n.id==='US-48215')!;
  const unrelated:GeoNode[]=[
    {...county,id:'wrong-fips',geoid:'06037'},
    {...county,id:'wrong-parent',parentId:'US-CA'},
    {...county,id:'city',level:'statistical',localType:'City'},
    {...county,id:'metro',level:'statistical',localType:'Metropolitan area'},
    {...county,id:'hotel',level:'statistical',localType:'Source-defined hotel market'},
    {...county,id:'state',level:'admin1'},
  ];
  assert.deepEqual(countyOptions([state,county,...unrelated],'US-TX').map(n=>n.id),['US-48215']);
  assert.deepEqual(countyOptions(GEO_NODES,'US-MARKET-NYC'),[]);
  assert.deepEqual(countyOptions(GEO_NODES,''),[]);
  for(const region of regionOptions(GEO_NODES,'US')){
    const counties=countyOptions(GEO_NODES,region.id);assert.ok(counties.length);
    assert.ok(counties.every(n=>n.level==='admin2'&&n.parentId===region.id&&n.geoid?.slice(0,2)===region.geoid));
  }
  assert.ok(countyOptions(GEO_NODES,'US-VA').some(n=>n.name==='Richmond city'),'Official county-equivalent independent cities remain counties');
});

test('cities and source-defined areas stay accessible separately, scoped to their country',()=>{
  const areas=sourceAreaOptions(GEO_NODES,'US');
  for(const id of ['US-CITY-NYC','US-MARKET-NYC','US-MARKET-SF','US-MARKET-SFSM','US-MARKET-LV'])assert.ok(areas.some(n=>n.id===id));
  assert.ok(areas.every(n=>n.level==='statistical'&&n.countryCode==='US'));
  assert.ok(!areas.some(n=>n.id==='EG-CITY-CAIRO'));
  assert.deepEqual(sourceAreaOptions(GEO_NODES,'EG').map(n=>n.id),['EG-CITY-CAIRO']);
  assert.ok(regionOptions(GEO_NODES,'CA').some(n=>n.id==='CA-ON'));
  assert.ok(countyOptions(GEO_NODES,'CA-ON').some(n=>n.id==='CA-3520'));
});

 test('county and state selectors exclude unrelated country-level source areas',()=>{
 assert.deepEqual(sourceAreaOptions(GEO_NODES,'US-TX'),[]);
 assert.deepEqual(sourceAreaOptions(GEO_NODES,'US-48061'),[]);
 const child:GeoNode={id:'verified-local',parentId:'US-48061',level:'statistical',name:'Local area',localType:'City',countryCode:'US',sourceUrl:'https://www.census.gov/'};
 assert.deepEqual(sourceAreaOptions([...GEO_NODES,child],'US-48061').map(n=>n.id),['verified-local']);
 });
