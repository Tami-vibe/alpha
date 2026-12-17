import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './style.css';

initializePage('company');
initializeSecondaryNavigation();

const canvas = document.querySelector<HTMLCanvasElement>('#identity-face')!;
const photo = document.querySelector<HTMLImageElement>('.identity-art img')!;
const toggle = document.querySelector<HTMLButtonElement>('[data-portrait-toggle]');
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let lifecycle: AbortController | undefined;

async function mount(signal: AbortSignal) {
  const context = canvas.getContext('webgl2', {alpha:false,antialias:false,powerPreference:'low-power'});
  if(!context)return;
  const [T, {createPortrait}] = await Promise.all([import('three'),import('./portrait'),photo.decode()]);
  if(signal.aborted)return;
  const renderer=new T.WebGLRenderer({canvas,context});
  const scene=new T.Scene();
  const w=photo.naturalWidth/2,h=photo.naturalHeight/2;
  const camera=new T.OrthographicCamera(-w,w,h,-h,1,1800);
  camera.position.z=1000;
  const portrait=createPortrait(photo);
  scene.add(portrait.head);
  let frame=0,visible=false,previous=0,time=0,goalX=0,goalY=0,yaw=0,pitch=0;
  let gazeX=0,gazeY=0,scroll=0,activeUntil=5;
  let pulse=-1,paused=false,rest=0,nextBlink=performance.now()+1800;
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
    const energy=age<.86?Math.sin(Math.PI*Math.pow(age/.86,.58))**2:0;
    const x=goalX+scroll*.15;
    yaw+=(x*.078+.004*breath-yaw)*follow;
    pitch+=(goalY*.043+scroll*.016+energy*.018+.002*breath-pitch)*follow;
    gazeX+=(x*.082-gazeX)*glance;
    gazeY+=(goalY*.034-gazeY)*glance;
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
      canvas.removeAttribute('data-ready');
      pulse=-1;
    }else direct(0,0);
  }
  setPaused(false);
  toggle?.addEventListener('click',()=>setPaused(!paused),{signal});
  window.addEventListener('alpha:impulse',({detail:{x,y}})=>{
    if(!visible||paused)return;
    pulse=time;
    direct(x/innerWidth*2-1,y/innerHeight*2-1);
  },{signal});
  window.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||!visible)return;
    direct(event.clientX/innerWidth*2-1,event.clientY/innerHeight*2-1);
  },{passive:true,signal});
  document.documentElement.addEventListener('pointerleave',()=>direct(0,0),{signal});
  window.addEventListener('scroll',()=>{
    if(!visible)return;
    scroll=Math.min(1,window.scrollY/innerHeight);
    direct(0,scroll);
  },{passive:true,signal});
  document.addEventListener('visibilitychange',()=>document.hidden?sleep():wake(),{signal});
  canvas.addEventListener('webglcontextlost',()=>{
    sleep();
    canvas.removeAttribute('data-ready');
    if(toggle&&!paused)toggle.hidden=true;
  },{signal});
  canvas.addEventListener('webglcontextrestored',resize,{signal});
  signal.addEventListener('abort',()=>{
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
  window.removeEventListener('pagehide',leave);
  reduced.removeEventListener('change',start);
});
start();
