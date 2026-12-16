import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SignalField } from '../src/motion/field.ts';
import { ContextualCursor } from '../src/motion/cursor.ts';
test('sparse field is bounded and fades completely without fresh input',()=>{
 const field=new SignalField(8,70);
 for(let i=0;i<300;i++)field.excite(i*3,120,48,.8,'#4776ff');
 assert.ok(field.activeCount>0&&field.activeCount<=70);
 field.step(2);assert.equal(field.activeCount,0);
});
test('cursor follows without presses and crossfades section identities',()=>{
 const cursor=new ContextualCursor();
 cursor.move(100,200,1,.016);cursor.setProfile('#build',{mode:'shape',sprite:'cube'},null);cursor.step(.1,1.1);
 const before=cursor.x;cursor.move(200,200,1.11,.016);cursor.step(.05,1.16);
 assert.ok(cursor.x>before&&cursor.x<226);
 cursor.setProfile('#design',{mode:'shape',sprite:'heart'},null);
 cursor.step(.02,1.18);assert.equal(cursor.layerCount,2);
 cursor.step(.1,3);for(let i=0;i<20;i++)cursor.step(.1,3+i*.1);
 assert.equal(cursor.alive,false,'idle follower sleeps');
});

test('a sprite decoded after profile activation reaches the already active layer',()=>{
 const cursor=new ContextualCursor();cursor.move(100,100,1,.016);
 const profile={mode:'shape' as const,sprite:'cube'};
 cursor.setProfile('#build',profile,null);cursor.step(.1,1.1);
 cursor.setProfile('#build',profile,{image:{naturalWidth:64,naturalHeight:64} as HTMLImageElement});
 let draws=0;const context={save(){},restore(){},translate(){},rotate(){},globalAlpha:1,drawImage(){draws++;}} as unknown as CanvasRenderingContext2D;
 cursor.draw(context,1.1);assert.equal(draws,1);
});
