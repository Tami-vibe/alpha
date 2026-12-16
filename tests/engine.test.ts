import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ParticlePool, positionAt, presets } from '../src/motion/engine.ts';
import type { LoadedSprite } from '../src/motion/sprites.ts';
const sprite={} as LoadedSprite;
test('every particle starts at the exact cursor and has an independent trajectory',()=>{
  let seed=7;const rng=()=>((seed=seed*16807%2147483647)-1)/2147483646;
  const pool=new ParticlePool(40,rng);pool.burst(123.5,81.25,[sprite],presets.precise);
  assert.equal(pool.activeCount,14);
  const live=pool.particles.filter(p=>p.active);
  assert.ok(live.every(p=>p.x===123.5&&p.y===81.25));
  assert.equal(new Set(live.map(p=>p.vx)).size,14);
});
test('bursts reuse a bounded pool and expiry releases every sprite',()=>{
  const pool=new ParticlePool(12);const original=[...pool.particles];
  for(let i=0;i<50;i++)pool.burst(0,0,[sprite],presets.bloom);
  assert.equal(pool.activeCount,12);assert.ok(pool.particles.every((p,i)=>p===original[i]));
  pool.step(3);assert.equal(pool.activeCount,0);assert.ok(pool.particles.every(p=>p.sprite===null));
});
test('physics are time based, damp velocity and apply gravity',()=>{
  const p={x:10,y:20,vx:100,vy:0,drag:2,gravity:300};
  const [x,y]=positionAt(p,1);assert.ok(x>50&&x<60);assert.equal(y,170);
  assert.deepEqual(positionAt(p,0),[10,20]);
});
test('empty asset packs and invalid origins emit nothing',()=>{
  const pool=new ParticlePool();pool.burst(0,0,[],presets.precise);pool.burst(NaN,0,[sprite],presets.precise);assert.equal(pool.activeCount,0);
});
