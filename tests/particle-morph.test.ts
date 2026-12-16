import { warpTravel } from '../src/experiments/particle-morph/warp';
import test from 'node:test';
import assert from 'node:assert/strict';
import { sampleMesh, sampleNarrativeTargets } from '../src/experiments/particle-morph/samplers';

test('mesh sampling respects indexed triangle geometry and normalizes its extent',()=>{
  const vertices=[[0,0,0],[2,0,0],[0,2,0],[200,200,200]];
  const geometry={attributes:{position:{count:4,getX:(i:number)=>vertices[i][0],getY:(i:number)=>vertices[i][1],getZ:(i:number)=>vertices[i][2]}},index:{count:3,getX:(i:number)=>i}};
  const samples=sampleMesh(geometry,1500);
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(let i=0;i<samples.length;i+=3){assert.equal(samples[i+2],0);minX=Math.min(minX,samples[i]);maxX=Math.max(maxX,samples[i]);minY=Math.min(minY,samples[i+1]);maxY=Math.max(maxY,samples[i+1]);}
  assert.ok(Math.abs(Math.max(maxX-minX,maxY-minY)-4.2)<.00001);
  assert.deepEqual(samples,sampleMesh(geometry,1500));
});
test('degenerate mesh input is rejected rather than producing invalid particle coordinates',()=>{
  const p={count:3,getX:()=>0,getY:()=>0,getZ:()=>0};
  assert.throws(()=>sampleMesh({attributes:{position:p}},10),/non-degenerate/);
});
test('narrative targets remain stable for reversible scrubbing and contain finite depth',()=>{
  const a=sampleNarrativeTargets(3000),b=sampleNarrativeTargets(3000);
  assert.deepEqual(a,b);assert.equal(a.scatter.length,9000);
  assert.ok(a.scatter.every(Number.isFinite));assert.ok(a.scatter.every(value=>Math.abs(value)<=10));
  let depth=false;for(let i=2;i<a.scatter.length;i+=3)if(Math.abs(a.scatter[i])>3)depth=true;
  assert.ok(depth);
});

test('warp camera accelerates, brakes continuously, and keeps a gentle positive cruise',()=>{
  const speed=(t:number)=>(warpTravel(t+.00001)-warpTravel(t-.00001))/.00002;
  assert.ok(speed(.1)<speed(.25)&&speed(.25)<speed(.45));
  assert.ok(speed(.52)>speed(.65)&&speed(.65)>speed(.74));
  assert.ok(Math.abs(speed(.4999)-speed(.5001))<.01);
  assert.ok(Math.abs(speed(.7499)-speed(.7501))<.01);
  assert.ok(speed(.9)>0&&speed(.9)<speed(.5)/20);
  for(let i=1;i<=100;i++)assert.ok(warpTravel(i/100)>warpTravel((i-1)/100));
});
test('warp targets have true volumetric depth, including near and wide background populations',()=>{
  const {warpField}=sampleNarrativeTargets(6000);
  let minZ=0,maxZ=-Infinity,wide=0,near=0;
  for(let i=0;i<warpField.length;i+=3){minZ=Math.min(minZ,warpField[i+2]);maxZ=Math.max(maxZ,warpField[i+2]);if(Math.abs(warpField[i])>20)wide++;if(Math.abs(warpField[i])<3&&Math.abs(warpField[i+1])<3)near++;}
  assert.ok(minZ< -400&&maxZ> -2);assert.ok(wide>1500);assert.ok(near>1000);
});
