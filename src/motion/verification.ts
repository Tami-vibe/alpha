/** Development-only browser verification: REAL Canvas, GSAP and Lenis; no rendering mocks. */
import { createMotionSystem } from './controller';
import { createMotionDependencies } from './scroll';
import type { MotionStats } from './types';
const nativeMedia=window.matchMedia.bind(window),query=nativeMedia('(prefers-reduced-motion: reduce)');
let reduceOverride:boolean|null=null;
const mediaEvents=new EventTarget();
window.matchMedia=(name:string)=>name.includes('prefers-reduced-motion')?{
 get matches(){return reduceOverride??query.matches;},media:name,onchange:null,
 addEventListener:mediaEvents.addEventListener.bind(mediaEvents),removeEventListener:mediaEvents.removeEventListener.bind(mediaEvents),dispatchEvent:mediaEvents.dispatchEvent.bind(mediaEvents),addListener(){},removeListener(){},
} as unknown as MediaQueryList:nativeMedia(name);
const deps=createMotionDependencies();let motion=createMotionSystem(document.body,deps);
const status=document.querySelector<HTMLElement>('#status')!,results=document.querySelector<HTMLElement>('#results')!;
const reportLink=document.querySelector<HTMLAnchorElement>('#report')!;
const wait=(ms:number)=>new Promise<void>(resolve=>setTimeout(resolve,ms));
const reduced=(value:boolean)=>{reduceOverride=value;mediaEvents.dispatchEvent(new Event('change'));};
const checkbox=document.querySelector<HTMLInputElement>('#reduced')!;
checkbox.onchange=()=>reduced(checkbox.checked);
const canvas=()=>document.querySelector<HTMLCanvasElement>('[data-alpha-motion="particles"]')!;
const painted=()=>{const pixels=canvas().getContext('2d')!.getImageData(0,0,canvas().width,canvas().height).data;let count=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i])count++;return count;};
function point(x:number,y:number,type='pointermove',pointerType='mouse'){
 const target=document.elementFromPoint(x,y)??document.body;
 target.dispatchEvent(new PointerEvent(type,{bubbles:true,isPrimary:true,pointerId:1,button:0,pointerType,clientX:x,clientY:y}));
}
function place(selector:string){
 const zone=document.querySelector<HTMLElement>(`${selector} .zone`)!;
 deps.lenis?.scrollTo(zone,{immediate:true,offset:-200});
 if(!deps.lenis)window.scrollTo(0,zone.getBoundingClientRect().top+scrollY-200);
 return zone;
}
function coordinate(zone:Element){const rect=zone.getBoundingClientRect();return {x:rect.left+rect.width*.5,y:rect.top+rect.height*.45};}
function saveReport(report:unknown){reportLink.download=`alpha-motion-browser-${innerWidth}.json`;reportLink.href=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'}));reportLink.hidden=false;}
let busy=false;
document.querySelector<HTMLButtonElement>('#run')!.onclick=async()=>{
 if(busy)return;busy=true;
 const checks:{name:string;pass:boolean;evidence:unknown}[]=[];const add=(name:string,pass:boolean,evidence:unknown)=>checks.push({name,pass,evidence});
 try{
  status.textContent='Running real-browser checks…';reduced(false);checkbox.checked=false;
  const sectionPositions=[...document.querySelectorAll('main section')].map(el=>el.getBoundingClientRect().top+scrollY);
  const zone=place('#build');await wait(150);const p=coordinate(zone);
  point(p.x,p.y);await wait(240);
  add('movement without clicking paints actual pixels',painted()>0,{pixels:painted(),stats:motion.stats()});
  const shapePixels=()=>{
    const stats=motion.stats(),d=stats.dpr,context=canvas().getContext('2d')!;
    const x=Math.max(0,Math.floor((stats.cursorX-22)*d)),y=Math.max(0,Math.floor((stats.cursorY-22)*d));
    const pixels=context.getImageData(x,y,Math.min(44*d,canvas().width-x),Math.min(44*d,canvas().height-y)).data;
    let solid=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>64)solid++;return solid;
  };
  add('decoded shape is visibly painted on first activation',shapePixels()>10,{shapePixels:shapePixels()});
  add('overlay stays transparent outside signals',painted()<canvas().width*canvas().height*.02,{painted:painted(),area:canvas().width*canvas().height});
  let allShapes=true,maxLayers=0;const shapes:Record<string,string>={};
  for(const [selector,expected] of Object.entries({'#build':'cube','#software':'orbit','#growth':'arrow','#process':'flow','#design':'heart','#contact':'off'})){
   const z=place(selector);await wait(130);const q=coordinate(z);point(q.x,q.y);await wait(180);
   shapes[selector]=motion.stats().shape;maxLayers=Math.max(maxLayers,motion.stats().crossfadeLayers);allShapes&&=motion.stats().shape===expected;
  }
  add('configured section identities',allShapes,shapes);
  add('shape identities crossfade',maxLayers>=2,{maxLayers});
  const build=place('#build');await wait(160);const b=coordinate(build);point(b.x,b.y);await wait(200);
  document.documentElement.style.setProperty('--color-blue','#245ba8');await wait(150);const themed=motion.stats().color;
  document.documentElement.style.removeProperty('--color-blue');await wait(150);const restored=motion.stats().color;
  add('CSS token changes and removal are reflected',themed==='#245ba8'&&restored==='#4776ff',{themed,restored});
  point(b.x,b.y);await wait(100);
  const cells=motion.stats().activeCells;await wait(2200);const idleFrames=motion.stats().frames;await wait(300);
  add('field fades and shared RAF sleeps',cells>0&&motion.stats().activeCells===0&&!motion.stats().running&&motion.stats().frames===idleFrames,{cells,after:motion.stats()});
  // Re-resolve at a stationary viewport coordinate while the document scrolls.
  point(b.x,b.y);await wait(120);const software=place('#software');await wait(250);
  add('scroll updates stationary pointer identity',motion.stats().shape==='orbit',{shape:motion.stats().shape,section:motion.stats().section});
  const s=coordinate(software);point(s.x,s.y,'pointerdown');point(s.x,s.y,'pointerup');await wait(100);
  add('click explosions still paint',motion.stats().particles>0&&painted()>0,motion.stats());
  reduced(true);await wait(80);point(s.x+40,s.y);point(s.x,s.y,'pointerdown');point(s.x,s.y,'pointerup');await wait(160);
  add('emulated media preference suspends actual rendering',painted()===0&&!motion.stats().running&&document.querySelectorAll('[data-alpha-motion="decoration"]').length===0,{pixels:painted(),stats:motion.stats()});
  reduced(false);await wait(100);
  const perfZone=place('#build');await wait(160);const pc=coordinate(perfZone);
  const costs:MotionStats[]=[];let peakCells=0;
  for(let i=0;i<150;i++){point(pc.x+Math.sin(i*.12)*80,pc.y+Math.cos(i*.1)*35);await wait(16);const sample=motion.stats();costs.push(sample);peakCells=Math.max(peakCells,sample.activeCells);}
  const performanceSample=motion.stats();add('bounded active field',peakCells<=150,{peakCells,performanceSample});
  await wait(2300);
  const afterPositions=[...document.querySelectorAll('main section')].map(el=>el.getBoundingClientRect().top+scrollY);
  add('no section layout movement',sectionPositions.every((position,i)=>Math.abs(position-afterPositions[i])<1),{before:sectionPositions,after:afterPositions});
  motion.destroy();motion=createMotionSystem(document.body,deps);await wait(100);
  add('remount has one overlay and five decorations',document.querySelectorAll('[data-alpha-motion="particles"]').length===1&&document.querySelectorAll('[data-alpha-motion="decoration"]').length===5,{overlays:document.querySelectorAll('[data-alpha-motion="particles"]').length,decorations:document.querySelectorAll('[data-alpha-motion="decoration"]').length});
  const report={date:new Date().toISOString(),viewport:{width:innerWidth,height:innerHeight,dpr:devicePixelRatio,coarse:nativeMedia('(pointer:coarse)').matches},note:'Canvas/GSAP/Lenis render in Chromium. Pointer events and reduced-motion preference are controlled by this fixture. CPU timing excludes GPU compositing; frame intervals include the page workload.',checks,performance:performanceSample,peakCells};
  results.textContent=JSON.stringify(report,null,2);status.textContent=checks.every(check=>check.pass)?'PASS · all browser checks':'FAIL · inspect results';saveReport(report);
 }catch(error){status.textContent='FAIL';results.textContent=String(error);}finally{busy=false;}
};
document.querySelector<HTMLButtonElement>('#record')!.onclick=async()=>{
 if(busy)return;busy=true;status.textContent='Recording actual canvas renderer…';reduced(false);
 const output=document.querySelector<HTMLCanvasElement>('#capture')!;output.width=Math.min(innerWidth,1440);output.height=Math.min(innerHeight,900);
 const ctx=output.getContext('2d')!,stream=output.captureStream(30),chunks:Blob[]=[];
 const type=MediaRecorder.isTypeSupported('video/webm;codecs=vp9')?'video/webm;codecs=vp9':'video/webm';
 const recorder=new MediaRecorder(stream,{mimeType:type});recorder.ondataavailable=event=>chunks.push(event.data);
 let recording=true,lastSnapshot='';
 const paint=()=>{
  const gradient=ctx.createLinearGradient(0,0,output.width,output.height);gradient.addColorStop(0,'#111621');gradient.addColorStop(1,'#342441');ctx.fillStyle=gradient;ctx.fillRect(0,0,output.width,output.height);
  ctx.fillStyle='#f4f6fb';ctx.font='22px system-ui';ctx.fillText('Alpha Digital · Contextual Motion V2',24,40);
  ctx.font='14px system-ui';ctx.fillText('Actual Canvas renderer · controlled pointer path · transparent signal layer',24,66);
  ctx.drawImage(canvas(),0,0,output.width,output.height);
  const stats=motion.stats();
  ctx.fillStyle='#171c2c';ctx.fillRect(output.width-370,output.height-330,344,280);
  ctx.drawImage(canvas(),(stats.cursorX-80)*stats.dpr,(stats.cursorY-65)*stats.dpr,160*stats.dpr,130*stats.dpr,output.width-358,output.height-318,320,260);
  ctx.fillStyle='#c9cbd7';ctx.font='14px monospace';ctx.fillText(`${stats.section} / ${stats.shape} · ${stats.activeCells} active cells · ${stats.meanDrawMs.toFixed(2)} ms mean CPU`,24,output.height-28);
  if(recording)requestAnimationFrame(paint);
 };
 recorder.start();paint();
 for(const selector of ['#build','#software','#growth','#process','#design']){
  const zone=place(selector);await wait(120);const p=coordinate(zone);
  for(let i=0;i<40;i++){point(p.x+Math.sin(i*.15)*70,p.y+Math.cos(i*.1)*24);await wait(22);}
  lastSnapshot=output.toDataURL('image/png');
 }
 await wait(1400);recording=false;recorder.stop();
 await new Promise(resolve=>recorder.onstop=resolve);stream.getTracks().forEach(track=>track.stop());
 const link=document.querySelector<HTMLAnchorElement>('#recording')!;link.href=URL.createObjectURL(new Blob(chunks,{type:'video/webm'}));link.hidden=false;
 const image=document.querySelector<HTMLAnchorElement>('#snapshot')!;image.href=lastSnapshot;image.hidden=false;
 status.textContent='Recording ready';busy=false;
};
