import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { createMotionSystem } from '../src/motion/controller.ts';
import type { MotionDependencies } from '../src/motion/types.ts';

test('controller handles DPR, click/drag, reduced motion, route changes and full cleanup',async()=>{
  const dom=new JSDOM('<main><section id="build"><p id="target">Work</p><header><button>Menu</button></header><input /></section></main>',{pretendToBeVisual:true,url:'http://localhost'});
  const win=dom.window;
  // jsdom has no text-layout engine and omits Range.getClientRects. Supply
  // deterministic text geometry so the real protection path remains exercised.
  let textMeasurements=0;
  Object.defineProperty(win.Range.prototype,'getClientRects',{
    configurable:true,
    value(){textMeasurements++;return [new win.DOMRect(80,80,40,20)];},
  });
  for(const key of ['window','document','HTMLElement','Element','HTMLCanvasElement','MutationObserver','Image'])Object.defineProperty(globalThis,key,{value:key==='window'?win:(win as unknown as Record<string,unknown>)[key],configurable:true});
  Object.assign(globalThis,{innerWidth:1000,innerHeight:800,devicePixelRatio:3,getComputedStyle:win.getComputedStyle.bind(win)});
  Object.defineProperty(win.document,'hidden',{get:()=>false,configurable:true});
  const callbacks=new Set<()=>void>();let reduced=false,coarse=false;
  Object.assign(globalThis,{matchMedia:(query:string)=>({get matches(){return query.includes('reduced')?reduced:coarse;},addEventListener:(_name:string,callback:()=>void)=>callbacks.add(callback),removeEventListener:(_name:string,callback:()=>void)=>callbacks.delete(callback)})});
  const frames=new Map<number,FrameRequestCallback>();let next=0;
  Object.assign(globalThis,{requestAnimationFrame:(callback:FrameRequestCallback)=>{frames.set(++next,callback);return next;},cancelAnimationFrame:(id:number)=>frames.delete(id)});
  let draws=0,reverts=0;
  const clearedRects:number[][]=[];
  const ctx={setTransform(){},clearRect(...rect:number[]){clearedRects.push(rect);},save(){},restore(){},translate(){},rotate(){},drawImage(){draws++;},fillRect(){},globalAlpha:1};
  Object.defineProperty(win.HTMLCanvasElement.prototype,'getContext',{value:()=>ctx});
  Object.defineProperty(win.HTMLImageElement.prototype,'src',{set(){queueMicrotask(()=>this.onload?.(new win.Event('load')));},get(){return '';},configurable:true});
  Object.defineProperties(win.HTMLImageElement.prototype,{naturalWidth:{get:()=>64},naturalHeight:{get:()=>64}});
  const timeline={fromTo(){return this},to(){return this}};
  const dependencies={gsap:{registerPlugin(){},timeline:()=>timeline,context:(callback:()=>void)=>{callback();return {revert(){reverts++;}};}},ScrollTrigger:{update(){},refresh(){}},lenis:{on(){},off(){}}} as unknown as MotionDependencies;
  const config={decorations:[{selector:'#build',pack:'identity'}]};
  const controller=createMotionSystem(win.document.body,dependencies,config);
  await new Promise(resolve=>setTimeout(resolve,0));
  const flush=(time:number)=>{const pending=[...frames.values()];frames.clear();pending.forEach(callback=>callback(time));};
  const target=win.document.getElementById('target')!;
  const fire=(type:string,x=100,y=100,element:Element=target)=>{
    const event=new win.Event(type,{bubbles:true});Object.assign(event,{clientX:x,clientY:y,pointerId:1,isPrimary:true,button:0});element.dispatchEvent(event);
  };
  assert.equal(win.document.querySelectorAll('[data-alpha-motion="particles"]').length,1);
  assert.equal(win.document.querySelector('canvas')?.width,2000,'DPR capped at two');
  assert.equal(win.document.querySelectorAll('[data-alpha-motion="decoration"]').length,1);
  fire('pointerdown');fire('pointerup');flush(0);assert.ok(draws>0,'decoded sprites render');
  flush(3000);assert.equal(frames.size,0,'RAF stops after particles expire');
  const afterDraw=draws;
  fire('pointerdown');fire('pointermove',150,100);fire('pointerup',150,100);assert.equal(controller.stats().particles,0,'drag does not emit a click explosion');flush(6000);flush(9000);
  assert.ok(textMeasurements>0,'cursor protection measures text ranges');
  assert.ok(clearedRects.some(r=>r.join()==="74,75,52,30"),'text protection clears measured bounds plus safety padding');
  fire('pointerdown',100,100,win.document.querySelector('input')!);fire('pointerup',100,100,win.document.querySelector('input')!);assert.equal(draws,afterDraw);
  reduced=true;callbacks.forEach(callback=>callback());assert.equal(win.document.querySelectorAll('[data-alpha-motion="decoration"]').length,0);
  controller.burst(100,100);assert.equal(frames.size,0,'reduced-motion suppresses programmatic bursts');
  reduced=false;coarse=true;callbacks.forEach(callback=>callback());
  controller.burst(100,100);const beforeTouch=draws;flush(4000);assert.equal(draws-beforeTouch,36,'touch capped at 12 particles, three stamps each');flush(7000);
  win.document.querySelector('main')!.innerHTML='<section id="build"><p>New route</p></section>';
  await new Promise(resolve=>setTimeout(resolve,0));flush(8000);await new Promise(resolve=>setTimeout(resolve,0));
  assert.equal(win.document.querySelectorAll('[data-alpha-motion="decoration"]').length,1,'route rebuild has no duplicate decoration');
  controller.destroy();controller.destroy();
  assert.equal(win.document.querySelectorAll('[data-alpha-motion]').length,0);assert.equal(frames.size,0);assert.equal(callbacks.size,0);assert.ok(reverts>=2);
  dom.window.close();
});
