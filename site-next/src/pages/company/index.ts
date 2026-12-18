import { publicSeries, comparable, vehicleLabel } from '../pulse/public-series';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './style.css';

initializePage('alpha');
initializeSecondaryNavigation();

// Exercise the same rule the public chart uses. The published readings stay intact.
const readings = publicSeries.find(row => row.name === 'US light vehicle sales');
if (readings && readings.values.length >= 3) {
  const [first, previous, current] = readings.values.slice(-3);
  const test = document.querySelector<HTMLElement>('#comparison-check figure')!;
  const months = test.querySelectorAll('.check-periods dd');
  const dates = test.querySelectorAll('.check-periods dt');
  const output = test.querySelector('output')!;
  const button = test.querySelector('button')!;
  const month = new Intl.DateTimeFormat('en-US', {month:'short', year:'numeric', timeZone:'UTC'});
  test.querySelector('figcaption')!.textContent = vehicleLabel;
  test.querySelector('[data-unit]')!.textContent = readings.unit + (current.status === 'estimate' ? ' · Estimate' : '');
  test.querySelector('small')!.textContent = current.source;
  [first, previous, current].forEach((reading, i) => {
    dates[i].textContent = month.format(new Date(reading.date + '-01T00:00:00Z'));
    months[i].textContent = reading.number.toFixed(3);
  });
  function show(skip: boolean) {
    const start = skip ? first : previous;
    months[1].textContent = skip ? 'Omitted' : previous.number.toFixed(3);
    months[1].classList.toggle('omitted', skip);
    output.textContent = comparable(start, current, 'monthly')
      ? ((current.number / start.number - 1) * 100).toFixed(2) + '% month over month'
      : 'No monthly comparison available';
    button.textContent = skip ? 'Restore the month' : 'Simulate a missing month';
  }
  button.onclick = () => show(!months[1].classList.contains('omitted'));
  show(false);
  test.hidden = false;
}

const canvas = document.querySelector<HTMLCanvasElement>('#identity-face')!;
const photo = document.querySelector<HTMLImageElement>('.identity-art img')!;
const toggle = document.querySelector<HTMLButtonElement>('[data-portrait-toggle]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let lifecycle: AbortController | undefined;

// The supplied shell ends across a chord at y=0. Close that one missing
// segment using the highlights along its rim, with the same projection for
// both the still and the WebGL texture. Leave the original portrait intact.
const shell = photo.decode().then(()=>{
  const still = document.createElement('canvas');
  still.width = photo.naturalWidth;
  still.height = photo.naturalHeight+40;
  const ctx = still.getContext('2d',{alpha:false});
  if(!ctx)return;
  ctx.drawImage(photo,0,40);
  for(let row=0;row<30;row++){
    const t = (row+.5)/30;
    const radius = 132*Math.sqrt(1-t);
    const cx = 691+7*t;
    // Continue the curved seam over the far side of the dome.
    const seam=cx+radius*(-.147+.34*Math.sin(t*Math.PI*.55));
    ctx.drawImage(photo,559,0,113,1,cx-radius,39-row,seam-cx+radius+.5,1);
    ctx.drawImage(photo,672,0,151,1,seam,39-row,cx+radius-seam,1);
  }
  still.setAttribute('aria-hidden','true');
  photo.after(still);
  return still;
}).catch(()=>undefined);

async function mount(signal: AbortSignal) {
  const context = canvas.getContext('webgl2', {alpha:false,antialias:false,powerPreference:'low-power'});
  if(!context)return;
  const [T, {createPortrait},still] = await Promise.all([import('three'),import('./portrait'),shell]);
  if(signal.aborted||!still)return;
  const renderer=new T.WebGLRenderer({canvas,context});
  const scene=new T.Scene();
  const w=photo.naturalWidth/2,h=photo.naturalHeight/2;
  const camera=new T.OrthographicCamera(-w,w,still.height-h,-h,1,1800);
  camera.position.z=1000;
  const portrait=createPortrait(still);
  scene.add(portrait.head);
  const dial=document.querySelector<SVGSVGElement>('.identity-orbit')!;
  const human=dial.querySelector<SVGUseElement>('.identity-human')!;
  const digital=dial.querySelector<SVGUseElement>('.identity-digital')!;
  function resetDial(){
    for(const arm of [human,digital]){
      arm.style.removeProperty('transform');
      arm.style.removeProperty('opacity');
    }
  }
  let frame=0,visible=false,previous=0,time=0,goalX=0,goalY=0,yaw=0,pitch=0;
  let gazeX=0,gazeY=0,scroll=0,activeUntil=5;
  let pulse=-1,paused=false,rest=0,nextBlink=performance.now()+1800;
  let bounds: DOMRect | undefined,near=false,focus=0;
  function draw(now:number){
    frame=0;
    if(paused||document.hidden||!visible||signal.aborted||context!.isContextLost())return;
    if(now-previous<15 && now-previous>0){wake();return;}
    const dt=previous?Math.min(.055,(now-previous)/1000):0;
    previous=now;time+=dt;
    const breath=Math.sin(time*1.59);
    const follow=1-Math.exp(-dt*4);
    const glance=1-Math.exp(-dt*10);
    const age=time-pulse;
    focus+=(Number(near)-focus)*follow;
    const energy=Math.max(.7*focus,age<.86?Math.sin(Math.PI*Math.pow(age/.86,.58))**2:0);
    const x=goalX+scroll*.15;
    yaw+=(x*.092+.004*breath-yaw)*follow;
    pitch+=(goalY*.049+scroll*.016+energy*.022+.002*breath-pitch)*follow;
    gazeX+=(x*.134-gazeX)*glance;
    gazeY+=(goalY*.055-gazeY)*glance;
    // The two arcs share the portrait's gaze. A closer look draws them in.
    const turn=gazeX*154, elevation=gazeY*290, inset=energy*13;
    human.style.transform=`rotate(${180+turn-elevation}deg) translateX(-${inset}px)`;
    digital.style.transform=`rotate(${turn+elevation}deg) translateX(-${inset}px)`;
    human.style.opacity=String(Math.min(1,.9+energy*.16-gazeX*3));
    digital.style.opacity=String(Math.min(1,.9+energy*.16+gazeX*3));
    const phase=(now-nextBlink)/1000;
    if(phase>=.238)nextBlink=now+3800+Math.sin(time)*650;
    const blink=phase<0?0:phase<.085?phase/.085:Math.max(0,1-(phase-.085)/.153);
    portrait.pose(yaw,pitch,breath*1.8,blink*blink*(3-2*blink),gazeX,gazeY,energy);
    renderer.render(scene,camera);
    if (!canvas.hasAttribute('data-ready')) {
      canvas.setAttribute('data-ready','');
      if(toggle)toggle.hidden=false;
    }
    if(time<activeUntil||blink>0)wake();
    else {
      // No continuous render loop while resting between blinks.
      previous=0;
      rest=window.setTimeout(wake,Math.max(16,nextBlink-now));
    }
  }
  function wake(){
    clearTimeout(rest);
    if(!frame&&!paused&&visible&&!document.hidden&&!signal.aborted)frame=requestAnimationFrame(draw);
  }
  function sleep(){
    clearTimeout(rest);
    cancelAnimationFrame(frame);frame=0;previous=0;
  }
  function resize(){
    bounds=undefined;
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,1380/Math.max(1,canvas.clientWidth)));
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    wake();
  }
  const viewport=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible)wake();
    else sleep();
  });
  const observer=new ResizeObserver(resize);
  observer.observe(canvas); viewport.observe(canvas);
  window.addEventListener('resize',()=>{bounds=undefined},{signal});
  function direct(x:number,y:number){
    goalX=x;goalY=y;activeUntil=Math.max(activeUntil,time+1.3);wake();
  }
  function setPaused(value:boolean){
    paused=value;
    if(toggle){
      toggle.dataset.paused=String(value);
      toggle.setAttribute('aria-label',value?'Resume portrait motion':'Pause portrait motion');
    }
    // Present the open-eyed still rather than freezing mid-blink.
    if(value){
      sleep();
      resetDial();
      canvas.removeAttribute('data-ready');
      pulse=-1;near=false;focus=0;
    }else direct(0,0);
  }
  setPaused(false);
  toggle?.addEventListener('click',()=>setPaused(!paused),{signal});
  // Use the eye line, not the screen centre, as the origin of her gaze.
  // The eyes lead the head. Crossing the silhouette wakes the ear lights.
  function attend(x:number,y:number,tap=false) {
    if(!visible||paused)return;
    bounds??=canvas.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    const dx=(x-bounds.left)/bounds.width-.515,dy=(y-bounds.top)/bounds.height-.394;
    const inside=(dx/.25)**2+(dy/.35)**2<1;
    if(tap||(!near&&inside&&time-pulse>.82))pulse=time;
    near=inside&&!tap;
    direct(Math.tanh(dx*6.4),Math.tanh(dy*4));
  }
  window.addEventListener('alpha:impulse',({detail:{x,y}})=>{
    attend(x,y,true);
  },{signal});
  window.addEventListener('pointermove',event=>{
    if(event.pointerType==='mouse'||event.pointerType==='pen')attend(event.clientX,event.clientY);
  },{passive:true,signal});
  document.documentElement.addEventListener('pointerleave',()=>{near=false;direct(0,0)},{signal});
  window.addEventListener('scroll',()=>{
    bounds=undefined;
    if(!visible)return;
    near=false;
    scroll=Math.min(1,window.scrollY/innerHeight);
    direct(0,scroll);
  },{passive:true,signal});
  document.addEventListener('visibilitychange',()=>document.hidden?sleep():wake(),{signal});
  canvas.addEventListener('webglcontextlost',()=>{
    sleep();
    resetDial();
    canvas.removeAttribute('data-ready');
    if(toggle&&!paused)toggle.hidden=true;
  },{signal});
  canvas.addEventListener('webglcontextrestored',resize,{signal});
  signal.addEventListener('abort',()=>{
    resetDial();
    canvas.removeAttribute('data-ready');
    if(toggle)toggle.hidden=true;
    sleep();
    observer.disconnect();viewport.disconnect();
    portrait.dispose();renderer.dispose();
  },{once:true});
  resize();
}
function stop(){lifecycle?.abort();}
function start(){
  stop();
  if(reduced.matches)return;
  lifecycle=new AbortController();
  void mount(lifecycle.signal).catch(()=>canvas.removeAttribute('data-ready'));
}
function leave(event:PageTransitionEvent){ if(!event.persisted)stop(); }
window.addEventListener('pagehide',leave);
reduced.addEventListener('change',start);
if(import.meta.hot)import.meta.hot.dispose(()=>{
  stop();
  void shell.then(still=>still?.remove());
  window.removeEventListener('pagehide',leave);
  reduced.removeEventListener('change',start);
});
start();
