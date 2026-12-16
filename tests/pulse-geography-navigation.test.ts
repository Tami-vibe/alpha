import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {revealSelectedGeography} from '../site-next/src/pages/pulse/geography-navigation.ts';

test('geographic reveal accounts for sticky layers and preserves focus with reduced motion',()=>{
 const dom=new JSDOM('<header class="site-header"></header><div class="pulse-topbar"></div><button class="pulse-sidebar__toggle">Sections</button><main><section class="pulse-ops"><select><option>County</option></select></section></main>');
 const saved=Object.getOwnPropertyDescriptors(globalThis);
 const win=dom.window,root=win.document.querySelector('main')!;
 const rect=(top:number,height:number)=>({top,bottom:top+height,height,left:0,right:320,width:320,x:0,y:top,toJSON(){return {};}});
 for(const [selector,top,height] of [['.site-header',0,72],['.pulse-topbar',72,56],['.pulse-sidebar__toggle',128,48],['.pulse-ops',-900,400]] as const)win.document.querySelector(selector)!.getBoundingClientRect=()=>rect(top,height);
 const select=root.querySelector('select')!;select.focus();let requested:ScrollToOptions|undefined;
 Object.defineProperties(win,{scrollY:{value:1800},matchMedia:{value:()=>({matches:true})},scrollTo:{value:(options:ScrollToOptions)=>{requested=options;}}});
 Object.assign(globalThis,{window:win,document:win.document,getComputedStyle:()=>({display:'block',fontSize:'16px'})});
 try {revealSelectedGeography(root);assert.deepEqual(requested,{top:708,behavior:'instant'});assert.equal(win.document.activeElement,select);}
 finally{for(const name of ['window','document','getComputedStyle']){if(saved[name])Object.defineProperty(globalThis,name,saved[name]);else Reflect.deleteProperty(globalThis,name);}win.close();}
});
