import { warpTravel, smoothRange } from './warp';
import type { MotionDependencies } from '../../motion/types';
import { randomSource, sampleShape, sampleNarrativeTargets, type MorphShape } from './samplers';
import { style } from './style';
import { LineSegments } from 'three';
import { mountFlightSound } from './sound';

export interface ParticleMorphConfig {
  /** Use the homepage's static panels with the same study renderer and timeline. */
  homepage?: boolean;
  shape?: MorphShape;
  /** Desktop count; mobile uses 60%, with a 12,000 particle ceiling. */
  density?: number;
  /** Narrative pace: 0.5–2. Larger values shorten the scroll distance. */
  speed?: number;
  colors?: readonly [string,string,string];
  /** Optional video override for the motion study. */
  videoSrc?: string;
}
export interface ParticleMorphDependencies extends MotionDependencies {
  // Reuse the constructors from the prebuilt Three.js application, without a second bundle.
  three: {Renderer:any;Scene:any;Camera:any;Geometry:any;Attribute:any;Material:any;Points:any};
}
const vertexShader=`
attribute vec3 latinA;attribute vec3 greekAlpha;attribute vec3 alphaLogo;attribute vec3 scatter;attribute vec3 warpField;attribute vec3 color;attribute float size;
uniform float progress;uniform float warp;uniform float pixelRatio;uniform float mobile;uniform float pointerAmount;uniform vec2 pointer;
varying vec3 vColor;varying float vAlpha;
float ease(float a,float b,float p){return smoothstep(a,b,p);}
void main(){
  // A fixed array index is the particle ID in all three immutable target buffers.
  float firstMorph=ease(.12,.34,progress);
  float secondMorph=ease(.46,.70,progress);
  vec3 p=mix(latinA,greekAlpha,firstMorph);
  p=mix(p,alphaLogo,secondMorph);
  p=mix(p,scatter*vec3(.85,.8,1.6),ease(.79,.98,progress));
  float resolve=secondMorph;
  p.x+=mix(1.8,0.,mobile);p.y-=mobile*1.55;
  float departure=ease(.015,.15,warp);
  vec3 space=warpField;
  // Recycle only after a point has passed the near plane. The camera really translates
  // through world-space depth; XY positions never expand radially or form a tunnel.
  space.z-=max(0.,ceil((space.z-cameraPosition.z+.15)/420.))*420.;
  p=mix(p,space,departure);
  vec4 view=modelViewMatrix*vec4(p,1.);
  vec4 projected=projectionMatrix*view;
  vec2 screen=projected.xy/max(projected.w,.001);
  vec2 delta=screen-pointer;float proximity=1.-smoothstep(0.,.48,length(delta));
  view.xy+=normalize(delta+vec2(.0001))*proximity*pointerAmount*.12;
  gl_Position=projectionMatrix*view;
  gl_PointSize=clamp(size*mix(1.,1.18,resolve)*pixelRatio*mix(7.,18.,departure)/max(.18,-view.z),.75*pixelRatio,mix(10.,90.,departure)*pixelRatio);
  #ifdef ALPHA_FLIGHT
  // At speed, let the exposure trail carry the light instead of large square heads.
  gl_PointSize=min(gl_PointSize,mix(10.,3.5,departure)*pixelRatio);
  #endif
  vColor=color;
  float fieldAlpha=mix(1.-ease(.88,.99,progress),1.,ease(.025,.15,warp));
  float reading=ease(.52,.72,warp);
  float textZone=(1.-smoothstep(.44,.7,abs(screen.y)))*(1.-smoothstep(.82,1.1,abs(screen.x)));
  vAlpha=fieldAlpha*smoothstep(.18,1.1,-view.z)*(1.-smoothstep(340.,420.,-view.z));
  vAlpha*=mix(1.,.48,reading)*(1.-textZone*reading*.8);
}`;
const fragmentShader=`precision mediump float;varying vec3 vColor;varying float vAlpha;void main(){if(vAlpha<.01)discard;gl_FragColor=vec4(vColor,vAlpha);}`;
// The paired vertices share a star's world position. Interpolate opacity along
// the camera's actual path, never across the point where a star recycles.
const trailShader = `
attribute vec3 color;
uniform float warp;
uniform float exposure;
varying vec3 vColor;
varying float vAlpha;
void main() {
  vec3 star = position;
  star.z -= max(0.,ceil((star.z-cameraPosition.z+.15)/420.))*420.;
  vec4 view = modelViewMatrix * vec4(star,1.);
  float depth = -view.z;
  float tail = float(gl_VertexID % 2);
  view.z -= tail * clamp(exposure, -depth*.46, depth*.8);
  gl_Position = projectionMatrix * view;
  vAlpha = (1.-tail)*smoothstep(.4,2.,depth)*(1.-smoothstep(22.,250.,depth));
  vAlpha *= smoothstep(.09,.3,warp)*(1.-smoothstep(.47,.64,warp))*.85;
  vColor = color;
}`;
const copy=[
  ['01 / Introduction','From one idea.<br>A connected whole.','Alpha builds software, experiences, and systems around the work your business needs to do.'],
  ['02 / Transformation','A new form.<br>The same idea.','From A to α, the same particles carry one idea forward. The shape changes; the connection remains.'],
  ['03 / Problems','Too many parts.<br>Too little clarity.','Scattered data. Repetitive work. Customer journeys that stop where one system ends and another begins.'],
  ['04 / Solutions','Make the<br>connections count.','Applications, cloud, data, and design, engineered together so information moves and people can move forward.']
];
const markup=(panels?:string)=>`<div class="pm-stage">
  <header class="pm-bar"><div><h2 id="particle-morph-title">Particle Morph — Scroll Narrative</h2><p>An Alpha Digital motion study</p></div><div class="pm-tools">
    <button type="button" class="pm-replay">Replay ↗</button>
    <details class="pm-settings"><summary>Settings</summary><div>
      <label>Source shape<select name="pm-shape"><option value="alpha">Alpha initial</option><option value="text">Text: BUILD</option></select></label>
      <label>Particle density<input name="pm-density" type="range" min="2000" max="10000" step="1000" value="6000"></label>
      <label>Scroll speed<input name="pm-speed" type="range" min="0.5" max="2" step="0.25" value="1"></label>
      <label>Particle colors<span class="pm-colors"><input type="color" name="pm-red" aria-label="First particle color" value="#ef3b36"><input type="color" name="pm-blue" aria-label="Second particle color" value="#3157ff"><input type="color" name="pm-white" aria-label="Third particle color" value="#ffffff"></span></label>
    </div></details></div></header>
  ${panels ?? `${copy.map(([phase,title,description])=>`<article class="pm-copy"><small>${phase}</small><h3>${title}</h3><p>${description}</p></article>`).join('')}
  <article class="pm-video"><small>05 / Video reveal</small><h3>See the whole picture.</h3><div class="pm-video-frame"><p>Demonstration video</p><span>PREVIEW PLACEHOLDER<br>No demonstration film has been supplied for this study.</span></div></article>
  <section class="pm-finale" aria-label="Continue with Alpha Digital">
    <small>06 / The next chapter</small>
    <div class="pm-cta-groups">
      <div class="pm-cta-group"><h3>Inside Alpha</h3><p>See how we build and run our products.</p><a class="pm-cta pm-cta-primary" href="/alpha/">Discover Alpha <span aria-hidden="true">↗</span></a></div>
      <div class="pm-cta-group"><h3>Explore what's possible.</h3><p>Software, data, digital experiences, and demand.</p><a class="pm-cta pm-cta-explore" href="/capabilities"><span class="pm-cta-fill" aria-hidden="true"></span><span class="pm-cta-light">Explore Capabilities</span><span class="pm-cta-dark" aria-hidden="true">Explore Capabilities</span></a></div>
    </div>
  </section>`}
  <footer class="pm-foot"><span class="pm-phase">01 / 06</span><span class="pm-track" aria-hidden="true"><i></i></span><span>Scroll to explore ↓</span></footer>
</div>`;

export function mountParticleMorph(section:HTMLElement,deps:ParticleMorphDependencies,config:ParticleMorphConfig={}){
  const original = config.homepage ? section.innerHTML : undefined;
  section.classList.add('particle-morph');section.innerHTML=markup(original);
  const sheet=document.createElement('style');sheet.textContent=style;section.prepend(sheet);
  const stage=section.querySelector<HTMLElement>('.pm-stage')!,articles=[...section.querySelectorAll<HTMLElement>('.pm-copy')];
  const videoPanel=section.querySelector<HTMLElement>('.pm-video')!,videoFrame=section.querySelector<HTMLElement>('.pm-video-frame')!;
  const finalePanel=section.querySelector<HTMLElement>('.pm-finale')!,fillLayer=section.querySelector<HTMLElement>('.pm-cta-fill')!,darkLabel=section.querySelector<HTMLElement>('.pm-cta-dark')!;
  const phaseLabel=section.querySelector<HTMLElement>('.pm-phase')!,progressBar=section.querySelector<HTMLElement>('.pm-track i')!;
  const settings=section.querySelector<HTMLDetailsElement>('.pm-settings')!,shapeSelect=section.querySelector<HTMLSelectElement>('[name=pm-shape]')!;
  const densityInput=section.querySelector<HTMLInputElement>('[name=pm-density]')!,speedInput=section.querySelector<HTMLInputElement>('[name=pm-speed]')!;
  const colorInputs=[...section.querySelectorAll<HTMLInputElement>('.pm-colors input')];
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const state={progress:0,overall:0,warp:0,fill:0,cameraDistance:8,cameraX:0,rotation:0};
  let ambientDistance=0;
  const sound = config.homepage ? mountFlightSound(stage) : undefined;
  let trails: LineSegments | undefined;
  let trailMaterial: any;
  let lastWarp = 0, lastOverall = 0, direction = 1;
  const pointer={x:0,y:0,amount:0,target:0};
  let destroyed=false,visible=false,frame=0,last=0,timeline:gsap.core.Timeline|undefined,trigger:ReturnType<MotionDependencies['ScrollTrigger']['create']>|undefined;
  let geometry:any,points:any,renderer:any,scene:any,camera:any,material:any,revision=0,currentPhase=-1;
  let shape: MorphShape=config.shape??{kind:'alpha'};
  let density=Math.max(2000,Math.min(12000,config.density??6000));
  let speed=Math.max(.5,Math.min(2,config.speed??1));
  let colors=[...(config.colors??['#ef3b36','#3157ff','#ffffff'])];
  let video = videoFrame.querySelector('video') ?? undefined;
  let filmStarted = false;
  function markFilmStarted() { filmStarted = true; }
  function openFilm() {
    if (location.hash !== '#film' || !trigger || destroyed) return;
    const top = trigger.start + (trigger.end - trigger.start) * (1.13 / 1.9);
    window.scrollTo({top,behavior:'instant'});
  }
  function pauseInBackground() {
    if (document.hidden) video?.pause();
  }
  let compact:boolean|undefined;
  if(config.videoSrc){video=document.createElement('video');video.controls=true;video.playsInline=true;video.preload='metadata';video.src=config.videoSrc;video.setAttribute('aria-label','Alpha Digital demonstration video');videoFrame.replaceChildren(video);}
  densityInput.value=String(density);speedInput.value=String(speed);colorInputs.forEach((input,i)=>input.value=colors[i]);
  const colorize=(array:Float32Array)=>{
    for(let i=0;i<array.length/3;i++){
      const hex=colors[i%3].replace('#',''),number=parseInt(hex,16);
      array[i*3]=((number>>16)&255)/255;array[i*3+1]=((number>>8)&255)/255;array[i*3+2]=(number&255)/255;
    }
  };
  function render(time:number){
    frame=0;if(destroyed||!renderer)return;
    const ambient=visible&&!reduced.matches&&state.warp>.52;
    // Only idle drift uses the study's 30 Hz budget. Scrubbed flight follows the display.
    const scrubbing = config.homepage && state.overall !== lastOverall;
    lastOverall = state.overall;
    if(ambient&&!scrubbing&&time-last<1000/30-1){frame=requestAnimationFrame(render);return;}
    const dt=Math.min((time-last)/1000||1/60,.05);last=time;
    if(ambient)ambientDistance+=dt*.25;
    pointer.amount+=(pointer.target-pointer.amount)*(1-Math.exp(-dt*10));
    material.uniforms.pointerAmount.value=reduced.matches?0:pointer.amount;
    material.uniforms.pointer.value[0]=pointer.x;material.uniforms.pointer.value[1]=pointer.y;
    material.uniforms.progress.value=reduced.matches?0:state.progress;
    material.uniforms.warp.value=reduced.matches?0:state.warp;
    camera.position.z=reduced.matches?11:state.cameraDistance*(stage.clientWidth<=800?1.55:1)-warpTravel(state.warp)-ambientDistance*smoothRange(.52,.72,state.warp);
    camera.position.x=state.cameraX;camera.lookAt(camera.position.x,0,camera.position.z-1);points.rotation.y=state.rotation;
    if (trails) {
      trails.visible = state.warp > .09 && state.warp < .64;
      if (state.warp !== lastWarp) direction = Math.sign(state.warp - lastWarp);
      lastWarp = state.warp;
      if (trails.visible) {
        trails.rotation.y = points.rotation.y;
        const speed = warpTravel(state.warp) - warpTravel(state.warp - .04);
        trailMaterial.uniforms.exposure.value = speed * direction * (compact ? .7 : 1.15);
      }
    }
    renderer.render(scene,camera);
    section.dataset.phase=String(currentPhase < 0 ? 1 : currentPhase + 1);
    section.dataset.progress=state.progress.toFixed(4);
    section.dataset.overall=state.overall.toFixed(4);
    section.dataset.warp=state.warp.toFixed(4);section.dataset.fill=state.fill.toFixed(4);
    section.dataset.cameraZ=camera.position.z.toFixed(3);
    if(visible&&(ambient||scrubbing||Math.abs(pointer.amount-pointer.target)>.001))frame=requestAnimationFrame(render);
  }
  function wake(){if(!destroyed&&visible&&!frame){last=performance.now();frame=requestAnimationFrame(render);}}
  async function rebuildGeometry(){
    const version=++revision,count=Math.round(density*(stage.clientWidth<=800?.6:1));
    const [latinA,greekAlpha,alphaLogo]=await Promise.all([sampleShape(shape,count),sampleShape({kind:'greek'},count),sampleShape({kind:'brand'},count)]);if(destroyed||version!==revision)return;
    const targets=sampleNarrativeTargets(count),random=randomSource(63),sizes=new Float32Array(count),palette=new Float32Array(count*3);
    for(let i=0;i<count;i++)sizes[i]=.8+Math.pow(random(),3)*3.4;
    colorize(palette);
    const next=new deps.three.Geometry();
    for(const [name,array,size] of [['latinA',latinA,3],['greekAlpha',greekAlpha,3],['alphaLogo',alphaLogo,3],['scatter',targets.scatter,3],['warpField',targets.warpField,3],['size',sizes,1],['color',palette,3]] as const)next.setAttribute(name,new deps.three.Attribute(array,size));
    next.setAttribute('position',next.attributes.latinA);
    if(points){const old=geometry;points.geometry=next;geometry=next;old.dispose();}
    else{geometry=next;points=new deps.three.Points(geometry,material);points.frustumCulled=false;scene.add(points);}
    if (config.homepage) {
      const nextLines = new deps.three.Geometry();
      for (const [name, source] of [['position',targets.warpField], ['color',palette]] as const) {
        const pair = new Float32Array(count * 6);
        for (let j=0; j<source.length; j+=3) {
          for (let k=0; k<3; k++) pair[j*2+k]=pair[j*2+k+3]=source[j+k];
        }
        nextLines.setAttribute(name,new deps.three.Attribute(pair,3));
      }
      if (trails) {
        trails.geometry.dispose();
        trails.geometry = nextLines;
      } else {
        trailMaterial = new deps.three.Material({transparent:true,depthWrite:false,
          vertexShader:trailShader,fragmentShader,uniforms:{warp:material.uniforms.warp,exposure:{value:0}}});
        trails = new LineSegments(nextLines,trailMaterial);
        trails.frustumCulled=false;
        scene.add(trails);
      }
    }
    section.dataset.particles=String(count);section.dataset.particleRevision=String(version);wake();
  }
  function setScrollLength(){
    // Extend the ending while retaining the original five-chapter scroll distance.
    section.style.setProperty('--pm-scroll',`calc(${(600/speed-100)*1.9+100}svh + 64.8px)`);
  }
  function updateFill(value:number){
    fillLayer.style.transform=`scaleX(${value})`;
    darkLabel.style.clipPath=`inset(0 ${(1-value)*100}% 0 0)`;
  }
  function configureNarrative(){
    trigger?.kill();timeline?.kill();timeline=undefined;trigger=undefined;
    section.classList.toggle('pm-reduced',reduced.matches);
    setScrollLength();
    deps.gsap.set([...articles,videoPanel,finalePanel,...finalePanel.querySelectorAll('.pm-cta-group p,.pm-cta')],{clearProps:'all'});
    state.progress=state.overall=state.warp=state.fill=0;state.cameraDistance=8;state.cameraX=0;state.rotation=0;ambientDistance=0;
    if(reduced.matches){currentPhase=-1;videoPanel.inert=finalePanel.inert=false;articles.forEach(el=>el.inert=false);updateFill(1);wake();return;}
    deps.gsap.set([...articles,videoPanel,finalePanel],{autoAlpha:0,y:18});deps.gsap.set(articles[0],{autoAlpha:1,y:0});
    timeline=deps.gsap.timeline({paused:true,onUpdate:()=>{syncAccessibility();wake();}});
    timeline.to(state,{overall:1,duration:1.9,ease:'none'},0)
      .to(state,{progress:1,duration:1,ease:'none'},0)
      .to(state,{cameraDistance:7.5,cameraX:0,rotation:0,duration:.24,ease:'sine.inOut'},.46)
      .to(state,{cameraDistance:.6,cameraX:.1,rotation:.08,duration:.21,ease:'sine.inOut'},.79);
    articles.forEach((article,i)=>{
      if(i>0)timeline!.to(article,{autoAlpha:1,y:0,duration:.035,ease:'sine.out'},i*.2+.015);
      timeline!.to(article,{autoAlpha:0,y:-14,duration:.035,ease:'sine.in'},i*.2+.165);
    });
    timeline.to(videoPanel,{autoAlpha:1,y:0,duration:.08,ease:'sine.out'},.90)
      .to(videoPanel,{autoAlpha:0,y:-18,duration:.10,ease:'sine.inOut'},1.14)
      .to(state,{cameraX:0,rotation:0,duration:.10,ease:'sine.inOut'},1.04)
      .to(state,{warp:1,duration:.76,ease:'none'},1.14)
      .to(finalePanel,{autoAlpha:1,y:0,duration:.10,ease:'sine.out'},1.57)
      .fromTo(finalePanel.querySelectorAll('.pm-cta-group p,.pm-cta'),{y:12,opacity:0},{y:0,opacity:1,duration:.06,stagger:.01,ease:'sine.out'},1.60)
      .to(state,{fill:1,duration:.20,ease:'none'},1.70);
    // Only the homepage film grows to the viewport. Scrubbing backwards closes it.
    if (config.homepage) {
      timeline.fromTo(videoFrame, {clipPath:'inset(30% 17%)'},
        {clipPath:'inset(0% 0%)',duration:.105,ease:'power2.inOut'}, .96);
      // Keep the entire film and native controls inside the expanding aperture.
      if (video) timeline.fromTo(video, {width:'66%',height:'40%'},
        {width:'100%',height:'100%',duration:.105,ease:'power2.inOut'}, .96);
      timeline.to(phaseLabel.parentElement!, {autoAlpha:0,duration:.08}, 1.04)
        .to(phaseLabel.parentElement!, {autoAlpha:1,duration:.08}, 1.22);
    }
    trigger=deps.ScrollTrigger.create({trigger:section,start:'top top+=72',end:'bottom bottom',animation:timeline,scrub:.4,invalidateOnRefresh:true});
    syncAccessibility();wake();
  }
  function syncAccessibility(){
    if (config.homepage) {
      const time = state.overall * 1.9;
      sound?.update(time);
      section.classList.toggle('pm-screen', time > 1.045 && time < 1.22);
    }
    const phase=(config.homepage ? state.overall >= 1.57/1.9 : state.warp > .01) ? 5 : Math.min(4,Math.floor(state.progress*5));
    progressBar.style.transform=`scaleX(${state.overall})`;updateFill(state.fill);
    if(currentPhase!==phase){
      currentPhase=phase;phaseLabel.textContent=`0${phase+1} / 06`;
      articles.forEach((article,i)=>article.inert=i!==phase);
    }
    const videoActive=state.progress>=.9&&state.warp<.14;
    videoPanel.inert=!videoActive;videoPanel.style.pointerEvents=videoActive?'auto':'none';
    finalePanel.inert=state.overall<1.57/1.9;
    if (video && config.homepage) {
      // Wait for the full frame. Scrubbing and manual pauses must not restart playback.
      if (!videoActive) filmStarted = false;
      const time = state.overall * 1.9;
      if (time >= 1.065 && time < 1.14 && !filmStarted && !document.hidden && video.paused) {
        filmStarted = true;
        video.muted = true;
        void video.play().catch(() => { /* Native controls remain available. */ });
      }
    }
    if(!videoActive&&!video?.paused)video?.pause();
  }
  function resize(){
    if(!renderer)return;
    const width=stage.clientWidth,height=reduced.matches?400:stage.clientHeight;
    renderer.setSize(width,height,false);camera.aspect=width/height;camera.updateProjectionMatrix();
    const nextCompact=width<=800;
    material.uniforms.mobile.value=nextCompact?1:0;
    if(compact!==undefined&&compact!==nextCompact)void rebuildGeometry().catch(showError);
    compact=nextCompact;wake();
  }
  const resizeObserver=new ResizeObserver(resize),intersection=new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)wake();else{cancelAnimationFrame(frame);frame=0;video?.pause();}},{rootMargin:'120px'});
  const move=(event:PointerEvent)=>{
    if(reduced.matches||event.pointerType==='touch')return;
    const bounds=stage.getBoundingClientRect();pointer.x=(event.clientX-bounds.left)/bounds.width*2-1;pointer.y=1-(event.clientY-bounds.top)/bounds.height*2;pointer.target=1;wake();
  };
  const leave=()=>{pointer.target=0;wake();};
  const replay=()=>{
    settings.open=false;video?.pause();ambientDistance=0;
    deps.ScrollTrigger.refresh();
    const top=trigger?.start??section.getBoundingClientRect().top+scrollY-72;
    if(deps.lenis)deps.lenis.scrollTo(top,{immediate:true});else window.scrollTo({top,behavior:'instant'});
  };
  const settingsChange=(event:Event)=>{
    const input=event.target as HTMLInputElement|HTMLSelectElement;
    if(input===shapeSelect||input===densityInput){if(input===shapeSelect)shape=shapeSelect.value==='text'?{kind:'text',text:'BUILD'}:{kind:'alpha'};density=Number(densityInput.value);void rebuildGeometry().catch(showError);}
    if(input===speedInput){speed=Number(speedInput.value);const progress=state.overall;setScrollLength();deps.ScrollTrigger.refresh();if(trigger){const top=trigger.start+(trigger.end-trigger.start)*progress;if(deps.lenis)deps.lenis.scrollTo(top,{immediate:true});else window.scrollTo(0,top);}}
    if(colorInputs.some(el=>el===input)){colors=colorInputs.map(el=>el.value);if(geometry){colorize(geometry.attributes.color.array);geometry.attributes.color.needsUpdate=true;wake();}}
  };
  const preference=()=>{pointer.target=pointer.amount=0;configureNarrative();resize();deps.ScrollTrigger.refresh();};
  function showError(error:unknown){
    if(destroyed)return;
    if (config.homepage) {
      dispose();
      console.warn('Using static homepage content', error);
      return;
    }
    console.error('Particle Morph:',error);
    const note=document.createElement('p');note.className='pm-error';note.textContent='The particle source could not be loaded. The narrative remains available below.';note.setAttribute('role','status');
    stage.append(note);trigger?.kill();timeline?.kill();section.classList.add('pm-reduced');deps.gsap.set([...articles,videoPanel,finalePanel,...finalePanel.querySelectorAll('.pm-cta-group p,.pm-cta')],{clearProps:'all'});videoPanel.inert=finalePanel.inert=false;updateFill(1);articles.forEach(el=>el.inert=false);
  }
  const replayButton=section.querySelector<HTMLButtonElement>('.pm-replay')!;
  if (config.homepage) {
    stage.querySelector('.pm-bar')?.remove();
    window.addEventListener('hashchange',openFilm);
    video?.addEventListener('play',markFilmStarted);
    document.addEventListener('visibilitychange',pauseInBackground);
  } else {
    replayButton.addEventListener('click',replay);
    settings.addEventListener('change',settingsChange);
    reduced.addEventListener('change',preference);
  }
  stage.addEventListener('pointermove',move,{passive:true});
  stage.addEventListener('pointerleave',leave);
  try{
    const T=deps.three;renderer=new T.Renderer({alpha:false,antialias:false,powerPreference:'low-power'});renderer.setClearColor(0x000000,1);renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.domElement.className='pm-canvas';renderer.domElement.setAttribute('aria-hidden','true');stage.prepend(renderer.domElement);
    scene=new T.Scene();camera=new T.Camera(44,1,.1,600);
    material=new T.Material({defines:config.homepage ? {ALPHA_FLIGHT:1} : {},transparent:true,depthWrite:false,vertexShader,fragmentShader,uniforms:{progress:{value:0},warp:{value:0},pixelRatio:{value:Math.min(devicePixelRatio,1.5)},mobile:{value:0},pointer:{value:new Float32Array(2)},pointerAmount:{value:0}}});
    void rebuildGeometry().then(()=>{if(destroyed)return;configureNarrative();resizeObserver.observe(stage);intersection.observe(stage);resize();deps.ScrollTrigger.refresh();
      if (config.homepage) requestAnimationFrame(openFilm);
    }).catch(showError);
  }catch(error){showError(error);}
  return dispose;
  function dispose(){
    if (destroyed) return;
    destroyed=true;revision++;cancelAnimationFrame(frame);trigger?.kill();timeline?.kill();resizeObserver.disconnect();intersection.disconnect();video?.pause();
    replayButton.removeEventListener('click',replay);settings.removeEventListener('change',settingsChange);stage.removeEventListener('pointermove',move);stage.removeEventListener('pointerleave',leave);reduced.removeEventListener('change',preference);
    if (config.homepage) {
      window.removeEventListener('hashchange',openFilm);
      video?.removeEventListener('play',markFilmStarted);
      document.removeEventListener('visibilitychange',pauseInBackground);
      section.classList.remove('pm-screen');
    }
    sound?.dispose();trails?.geometry.dispose();trailMaterial?.dispose();
    geometry?.dispose();material?.dispose();renderer?.dispose();section.replaceChildren();
    if (original !== undefined) {
      section.innerHTML=original;
      section.classList.remove('particle-morph','pm-reduced');
      section.style.removeProperty('--pm-scroll');
      for (const key of ['phase','progress','overall','warp','fill','cameraZ','particles','particleRevision']) delete section.dataset[key];
    }
  };
}
