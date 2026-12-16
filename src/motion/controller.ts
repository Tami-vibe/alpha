import { ParticlePool, presets } from './engine';
import { alphaPacks, loadPacks, spriteUrl } from './sprites';
import { ContextualCursor } from './cursor';
import { SignalField } from './field';
import { readSignalPalette } from './theme';
import type { LoadedSprite } from './sprites';
import type { CursorSection, MotionConfig, MotionController, MotionDependencies, MotionStats } from './types';

export const alphaMotionConfig: MotionConfig = {
  clickPack:'digital', maxParticles:144, maxDpr:2,
  sections:{'#build':'engineering','#software':'engineering','#growth':'digital','#process':'engineering','#design':'identity','#contact':'identity'},
  cursor:{enabled:true,idleDelay:.65,smoothing:13,cellSize:8,maxCells:150,radius:48,sections:{
    '#top':{pack:'engineering',sprite:'orbit',mode:'shape',size:56},
    '#build':{pack:'engineering',sprite:'cube',mode:'shape',size:56},
    '#software':{pack:'engineering',sprite:'orbit',mode:'shape',size:58},
    '#growth':{pack:'digital',sprite:'arrow',mode:'shape',size:54},
    '#process':{pack:'engineering',mode:'flow',size:54},
    '#design':{pack:'identity',sprite:'heart',mode:'shape',size:54},
    '#contact':{mode:'off'},
    'footer':{mode:'off'},
  }},
  decorations:[
    {selector:'#build',pack:'engineering',sprite:'cube',x:.96,y:.05,size:44,travel:70,rotation:55},
    {selector:'#software',pack:'engineering',sprite:'orbit',x:.95,y:.15,size:58,travel:110,rotation:-70},
    {selector:'#growth',pack:'digital',sprite:'arrow',x:.96,y:.08,size:46,travel:85,rotation:115},
    {selector:'#process',pack:'digital',sprite:'star',x:.95,y:.04,size:38,travel:60,rotation:-40},
    {selector:'#design',pack:'identity',sprite:'heart',x:.94,y:.06,size:60,travel:95,rotation:45},
  ],
};
/** One overlay and RAF, shared by the original pooled bursts and contextual signals. */
export function createMotionSystem(root:HTMLElement,dependencies:MotionDependencies,options:MotionConfig={}):MotionController {
  const config={...alphaMotionConfig,...options};
  const cursorConfig={...alphaMotionConfig.cursor,...options.cursor};
  const packs={...alphaPacks,...config.packs};
  const {gsap,ScrollTrigger,lenis}=dependencies;gsap.registerPlugin(ScrollTrigger);
  const canvas=document.createElement('canvas');canvas.dataset.alphaMotion='particles';canvas.setAttribute('aria-hidden','true');
  Object.assign(canvas.style,{position:'fixed',inset:'0',width:'100%',height:'100%',pointerEvents:'none',zIndex:'60',contain:'strict'});
  document.body.append(canvas);
  const ctx=canvas.getContext('2d'),pool=new ParticlePool(config.maxParticles);
  const media=matchMedia('(prefers-reduced-motion: reduce)'),coarse=matchMedia('(pointer: coarse)');
  const cursor=new ContextualCursor(cursorConfig.smoothing,cursorConfig.idleDelay);
  const field=new SignalField(cursorConfig.cellSize,Math.min(cursorConfig.maxCells??150,innerWidth<640?70:180));
  let ready=new Map<string,LoadedSprite[]>(),disposed=false,raf=0,width=0,height=0,dpr=1,lastBurst=-Infinity;
  let last:number|null=null,routeFrame=0,pointerSeen=false,contextDirty=false,boundsDirty=true;
  let pointerX=0,pointerY=0,pointerTime=0,section='',shape='off',activeHost:Element|null=null,activeKey='';
  let protectedRects:{x:number;y:number;width:number;height:number}[]=[];
  const pointer={target:null as Element|null,touch:false};
  let pressedPointerId:number|null=null;
  let down:{id:number;x:number;y:number;time:number}|null=null;
  const cleanupDecorations:(()=>void)[]=[],positionedHosts=new Map<HTMLElement,string>();
  const spriteCache=new Map<string,LoadedSprite|null>();const pendingSprites=new Set<string>();
  let paletteHost:Element|null=null,palette=readSignalPalette(root);
  let drawSamples:number[]=[],intervalSamples:number[]=[],frames=0,lastPublish=-Infinity;
  const disabled=()=>disposed||config.enabled===false||media.matches||document.hidden;
  const stats=():MotionStats=>{
    const sorted=[...drawSamples].sort((a,b)=>a-b),mean=(values:number[])=>values.length?values.reduce((sum,value)=>sum+value,0)/values.length:0;
    return {running:!!raf,frames,meanDrawMs:mean(drawSamples),p95DrawMs:sorted[Math.floor(Math.max(0,sorted.length-1)*.95)]??0,maxDrawMs:sorted.at(-1)??0,meanIntervalMs:mean(intervalSamples),activeCells:field.activeCount,particles:pool.activeCount,section,shape,color:cursor.profile.color??'',crossfadeLayers:cursor.layerCount,cursorX:cursor.x,cursorY:cursor.y,velocity:cursor.speed,reducedMotion:media.matches,dpr};
  };
  const publish=()=>{canvas.dataset.motionStats=JSON.stringify(stats());};
  const clear=()=>{cancelAnimationFrame(raf);raf=0;last=null;pressedPointerId=null;pool.clear();field.clear();cursor.clear();pointerSeen=false;activeKey='';shape='off';ctx?.clearRect(0,0,width,height);publish();};
  const wake=()=>{if(!raf&&!disabled()&&ctx){last=null;raf=requestAnimationFrame(frame);}};
  const resize=()=>{
    width=innerWidth;height=innerHeight;dpr=Math.min(devicePixelRatio||1,config.maxDpr??2);
    canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);ctx?.setTransform(dpr,0,0,dpr,0,0);
    boundsDirty=true;if(pointerSeen){contextDirty=true;wake();}
  };
  const excluded=(target:EventTarget|null)=>target instanceof Element&&!!target.closest('header,form,input,textarea,select,[contenteditable="true"],[data-motion-ignore]');
  const cursorExcluded=(target:Element|null)=>!target||excluded(target)||!!target.closest('button,[role="button"],video[controls]')||document.getSelection()?.isCollapsed===false;
  function resolveContext(now:number){
    contextDirty=false;if(!pointerSeen)return;
    const target=pointer.target;
    let nextSection='',profile:CursorSection={pack:'digital',sprite:'grid',mode:'shape',size:52,radius:48,opacity:.7},host:Element=root;
    for(const [selector,rule] of Object.entries(cursorConfig.sections??{})){
      const candidate=target?.closest(selector);if(candidate){nextSection=selector;profile=rule;host=candidate;break;}
    }
    if(cursorConfig.enabled===false||pointer.touch||coarse.matches||cursorExcluded(target))profile={mode:'off'};
    if(host!==paletteHost){palette=readSignalPalette(host);paletteHost=host;}
    const color=profile.color??(profile.sprite==='heart'?palette.red:profile.sprite==='orbit'?palette.violet:palette.blue);
    profile={...profile,color,radius:profile.radius??cursorConfig.radius??48,opacity:profile.opacity??.75};
    section=nextSection;shape=profile.mode==='shape'?(profile.sprite??'shape'):(profile.mode??'pixels');
    if(host!==activeHost){activeHost=host;boundsDirty=true;}
    const key=`${nextSection}:${shape}:${color}`;activeKey=key;
    const cached=spriteCache.get(key)??null;
    cursor.setProfile(section,profile,cached);
    if(profile.mode==='off'){cursor.hide();field.clear();return;}
    cursor.wake(now);
    if(profile.mode==='shape'&&!spriteCache.has(key)&&!pendingSprites.has(key)){
      const sprite=packs[profile.pack??'digital']?.sprites.find(sprite=>sprite.id===profile.sprite);
      if(sprite){
        pendingSprites.add(key);
        loadPacks({cursor:{sprites:[sprite],colors:[color]}}).then(result=>{
          pendingSprites.delete(key);if(disposed)return;
          const loaded=result.get('cursor')?.[0]??null;spriteCache.set(key,loaded);
          if(activeKey===key&&performance.now()/1000-cursor.lastActivity<(cursorConfig.idleDelay??.65)){
            cursor.setProfile(section,profile,loaded);wake();
          }
        });
      }
    }
    field.excite(pointerX,pointerY,profile.radius!, .36+Math.min(1,cursor.speed/800)*.45,color);
  }
  function measureProtection(){
    boundsDirty=false;protectedRects=[];if(!activeHost)return;
    for(const node of [...activeHost.querySelectorAll('h1,h2,h3,p,button,a,input,textarea,select,label,[contenteditable="true"]'),...root.querySelectorAll('.marquee-track')]){
      // Protect rendered copy, not the empty full-width box surrounding a heading.
      const rectangles:DOMRect[]=[];
      if(node.matches('h1,h2,h3,p')){
        const walker=document.createTreeWalker(node,4); // Text nodes only.
        const range=document.createRange();
        let text:Node|null;
        while((text=walker.nextNode())){
          if(!text.textContent?.trim())continue;
          range.selectNodeContents(text);
          rectangles.push(...Array.from(range.getClientRects()));
        }
      }else rectangles.push(node.getBoundingClientRect());
      for(const rect of rectangles){
        if(rect.width&&rect.height&&rect.bottom>0&&rect.top<height)protectedRects.push({x:rect.left-6,y:rect.top-5,width:rect.width+12,height:rect.height+10});
      }
    }
  }
  function frame(time:number){
    raf=0;if(disabled()||!ctx){clear();return;}
    const started=performance.now(),dt=last===null?1/60:Math.max(0,(time-last)/1000),now=time/1000;
    if(last!==null){intervalSamples.push(time-last);if(intervalSamples.length>512)intervalSamples.shift();}last=time;
    if(contextDirty)resolveContext(now);if(boundsDirty)measureProtection();
    pool.step(dt);field.step(dt);cursor.step(Math.min(dt,.1),now);
    ctx.clearRect(0,0,width,height);
    field.draw(ctx,now);
    for(const rect of protectedRects)ctx.clearRect(rect.x,rect.y,rect.width,rect.height);
    // Follower stays in the foreground, including over headings and text rows.
    cursor.draw(ctx,now);
    pool.draw(ctx);
    frames++;drawSamples.push(performance.now()-started);if(drawSamples.length>512)drawSamples.shift();
    if(pool.activeCount||field.activeCount||cursor.alive)raf=requestAnimationFrame(frame);else last=null;
    if(time-lastPublish>250||!raf){lastPublish=time;publish();}
  }
  const burst:MotionController['burst']=(x,y,pack=config.clickPack??'digital',override={})=>{
    if(disabled()||!ctx)return;
    const preset={...presets.precise,...config.click,...override};preset.quantity=Math.min(coarse.matches?12:48,Math.max(0,Math.floor(preset.quantity)));
    if(coarse.matches)preset.force*=.78;
    pool.burst(x,y,ready.get(pack)??ready.get('digital')??[],preset);if(pool.activeCount)wake();
  };
  const pointerdown=(event:PointerEvent)=>{
    if(event.isPrimary&&event.button===0)pressedPointerId=event.pointerId;
    cursor.hide();field.clear();
    if(!event.isPrimary||event.button!==0||excluded(event.target)){down=null;wake();return;}
    down={id:event.pointerId,x:event.clientX,y:event.clientY,time:performance.now()};wake();
  };
  const pointermove=(event:PointerEvent)=>{
    if(down&&event.pointerId===down.id&&Math.hypot(event.clientX-down.x,event.clientY-down.y)>9)down=null;
    if(disabled())return;
    const now=performance.now()/1000;
    pointer.touch=event.pointerType==='touch';pointer.target=event.target instanceof Element?event.target:null;
    pointerX=event.clientX;pointerY=event.clientY;pointerSeen=true;
    cursor.move(pointerX,pointerY,now,pointerTime?now-pointerTime:1/60);pointerTime=now;
    contextDirty=true;wake();
  };
  const pointerup=(event:PointerEvent)=>{
    if(event.pointerId===pressedPointerId)pressedPointerId=null;
    const start=down;down=null;
    if(!start||event.pointerId!==start.id||excluded(event.target)||performance.now()-lastBurst<90)return;
    lastBurst=performance.now();let pack=config.clickPack;
    if(event.target instanceof Element){for(const [selector,name] of Object.entries(config.sections??{}))if(event.target.closest(selector)){pack=name;break;}pack=event.target.closest<HTMLElement>('[data-motion-pack]')?.dataset.motionPack??pack;}
    const charge=Math.min(1,(performance.now()-start.time)/1800);
    burst(event.clientX,event.clientY,pack,{force:(config.click?.force??presets.precise.force)*(1+charge*.5)});
  };
  const cancel=()=>{down=null;pressedPointerId=null;cursor.hide();wake();};
  const leave=()=>{pointerSeen=false;cursor.hide();wake();};
  const selection=()=>{if(document.getSelection()?.isCollapsed===false){cursor.hide();field.clear();wake();}};
  const scroll=()=>{
    if(!pointerSeen||disabled())return;
    pointer.target=document.elementFromPoint(pointerX,pointerY);contextDirty=true;boundsDirty=true;wake();
  };
  function removeDecorations(){cleanupDecorations.splice(0).forEach(cleanup=>cleanup());for(const [host,position] of positionedHosts)host.style.position=position;positionedHosts.clear();}
  function decorate(){
    removeDecorations();if(disabled())return;
    for(const [index,decoration] of (config.decorations??[]).entries()){
      const host=root.matches(decoration.selector)?root:root.querySelector<HTMLElement>(decoration.selector);
      const pack=packs[decoration.pack??'digital'];
      if(!host||!pack?.sprites.length)continue;
      if(!positionedHosts.has(host)){positionedHosts.set(host,host.style.position);if(getComputedStyle(host).position==='static')host.style.position='relative';}
      const layer=document.createElement('div');layer.dataset.alphaMotion='decoration';layer.setAttribute('aria-hidden','true');
      Object.assign(layer.style,{position:'absolute',inset:'0',overflow:'hidden',pointerEvents:'none',contain:'paint'});
      const image=document.createElement('img');image.alt='';image.draggable=false;
      const seed=(config.seed??13)+index*7;
      const sprite=pack.sprites.find(sprite=>sprite.id===decoration.sprite)??pack.sprites[seed%pack.sprites.length];
      const ambientCube=decoration.selector==='#build'&&sprite.id==='cube';
      image.src=spriteUrl(sprite,ambientCube?'#8b919b':pack.colors[index%pack.colors.length]??'#4776ff');
      const size=decoration.size??48;
      Object.assign(image.style,{position:'absolute',width:`clamp(24px, 4vw, ${size}px)`,height:`clamp(24px, 4vw, ${size}px)`,objectFit:'contain',left:`${(decoration.x??.95)*100}%`,top:`${(decoration.y??.1)*100}%`,transform:'translateX(-50%)',opacity:'0'});
      layer.append(image);host.append(layer);
      const travel=decoration.travel??90,turn=decoration.rotation??60;
      const context=gsap.context(()=>{
        const timeline=gsap.timeline({scrollTrigger:{trigger:host,start:'top bottom',end:'bottom top',scrub:.75,invalidateOnRefresh:true}});
        timeline.fromTo(image,{autoAlpha:0,y:travel*.55,rotation:-turn*.45,scale:.65},
          {autoAlpha:ambientCube?.22:.36,y:travel*.08,rotation:turn*.05,scale:1,duration:.24,ease:'power3.out'})
          .to(image,{y:-travel*.35,x:index%2?-10:8,rotation:turn*.6,duration:.48,ease:'none'})
          .to(image,{autoAlpha:0,y:-travel,rotation:turn,scale:.78,duration:.28,ease:'power2.in'});
      },layer);
      cleanupDecorations.push(()=>{context.revert();layer.remove();});
    }
  }
  const preference=()=>{clear();decorate();};
  const visibility=()=>{clear();if(!document.hidden)decorate();};
  resize();loadPacks(packs).then(result=>{if(!disposed)ready=result;});
  const observer=new MutationObserver(records=>{
    if(records.some(record=>Array.from(record.addedNodes).some(node=>node instanceof HTMLElement&&!node.dataset.alphaMotion&&!node.closest('[data-alpha-motion]')))){
      cancelAnimationFrame(routeFrame);routeFrame=requestAnimationFrame(()=>{decorate();boundsDirty=true;activeKey='';scroll();ScrollTrigger.refresh();});
    }
  });
  observer.observe(root.querySelector('main')??root,{childList:true,subtree:true});
  // Attribute observation is scoped by ancestry; ordinary GSAP transforms never wake this layer.
  const themeObserver=new MutationObserver(records=>{
    let changed=false;
    for(const record of records){
      if(!(record.target instanceof Element)||!activeHost||!(record.target===activeHost||record.target.contains(activeHost)))continue;
      if(record.attributeName==='style'){
        const signature=(record.target.getAttribute('style')?.match(/--[^;]+/g)??[]).join(';');
        const previous=(record.oldValue?.match(/--[^;]+/g)??[]).join(';');
        if(previous===signature)continue;
      }
      changed=true;
    }
    if(changed){paletteHost=null;contextDirty=true;if(pointerSeen)wake();}
  });
  themeObserver.observe(document.documentElement,{attributes:true,subtree:true,attributeOldValue:true,attributeFilter:['class','style','data-theme']});
  document.addEventListener('pointerdown',pointerdown,{passive:true});document.addEventListener('pointermove',pointermove,{passive:true});
  document.addEventListener('pointerup',pointerup,{passive:true});document.addEventListener('pointercancel',cancel,{passive:true});
  document.addEventListener('pointerleave',leave,{passive:true});document.addEventListener('selectionchange',selection);
  document.addEventListener('visibilitychange',visibility);window.addEventListener('blur',leave);window.addEventListener('resize',resize,{passive:true});
  window.addEventListener('scroll',scroll,{passive:true});media.addEventListener('change',preference);
  const update=()=>{ScrollTrigger.update();scroll();};lenis?.on('scroll',update);
  decorate();publish();
  return {burst,stats,refresh(){decorate();boundsDirty=true;scroll();ScrollTrigger.refresh();},destroy(){
    if(disposed)return;disposed=true;clear();cancelAnimationFrame(routeFrame);observer.disconnect();themeObserver.disconnect();removeDecorations();ready.clear();spriteCache.clear();canvas.remove();
    document.removeEventListener('pointerdown',pointerdown);document.removeEventListener('pointermove',pointermove);document.removeEventListener('pointerup',pointerup);document.removeEventListener('pointercancel',cancel);
    document.removeEventListener('pointerleave',leave);document.removeEventListener('selectionchange',selection);
    document.removeEventListener('visibilitychange',visibility);window.removeEventListener('resize',resize);window.removeEventListener('scroll',scroll);window.removeEventListener('blur',leave);
    media.removeEventListener('change',preference);lenis?.off('scroll',update);
  }};
}
