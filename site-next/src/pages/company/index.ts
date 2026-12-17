import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './style.css';

initializePage('company');
initializeSecondaryNavigation();

const canvas = document.querySelector<HTMLCanvasElement>('#identity-face')!;
const photo = document.querySelector<HTMLImageElement>('.identity-art img')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let lifecycle: AbortController | undefined;

async function mount(signal: AbortSignal) {
  const context = canvas.getContext('webgl2', {alpha:false,antialias:false,powerPreference:'low-power'});
  if(!context)return;
  const [T, {createPortrait}] = await Promise.all([import('three'),import('./portrait'),photo.decode()]);
  if(signal.aborted)return;
  const renderer=new T.WebGLRenderer({canvas,context});
  const scene=new T.Scene();
  const camera=new T.OrthographicCamera(-627,627,627,-627,1,1800);
  camera.position.z=1000;
  const portrait=createPortrait(photo);
  scene.add(portrait.head);
  let frame=0,visible=false,previous=0,time=0,goalX=0,goalY=0,yaw=-.038,pitch=.012;
  let gazeX=0,gazeY=0,scroll=0,activeUntil=5;
  function draw(now:number){
    frame=0;
    if(document.hidden||!visible||signal.aborted||context!.isContextLost())return;
    if(now-previous<15 && now-previous>0){wake();return;}
    const dt=previous?Math.min(.055,(now-previous)/1000):0;
    previous=now;time+=dt;
    const breath=Math.sin(time*1.59);
    const follow=1-Math.exp(-dt*4);
    const glance=1-Math.exp(-dt*10);
    const x=goalX-scroll*.55;
    yaw+=(x*.064+.004*breath-yaw)*follow;
    pitch+=(goalY*.036+scroll*.018+.002*breath-pitch)*follow;
    gazeX+=(x*.057-gazeX)*glance;
    gazeY+=(goalY*.022-gazeY)*glance;
    const phase=(time+2.25)%4.05;
    const blink=phase<.085?phase/.085:Math.max(0,1-(phase-.085)/.153);
    portrait.pose(yaw,pitch,breath*1.8,blink*blink*(3-2*blink),gazeX,gazeY);
    renderer.render(scene,camera);
    if (!canvas.hasAttribute('data-ready')) canvas.setAttribute('data-ready','');
    if(time<activeUntil||blink>0)wake();
    else previous=0;
  }
  function wake(){
    if(!frame&&visible&&!document.hidden&&!signal.aborted)frame=requestAnimationFrame(draw);
  }
  function resize(){
    renderer.setPixelRatio(Math.min(2,devicePixelRatio,1380/Math.max(1,canvas.clientWidth)));
    renderer.setSize(canvas.clientWidth,canvas.clientHeight,false);
    wake();
  }
  const viewport=new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;
    if(visible)wake();
    else {cancelAnimationFrame(frame);frame=0;previous=0;}
  });
  const observer=new ResizeObserver(resize);
  observer.observe(canvas); viewport.observe(canvas);
  function direct(x:number,y:number){
    goalX=x;goalY=y;activeUntil=Math.max(activeUntil,time+1.3);wake();
  }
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
  document.addEventListener('visibilitychange',wake,{signal});
  canvas.addEventListener('webglcontextlost',()=>canvas.removeAttribute('data-ready'),{signal});
  canvas.addEventListener('webglcontextrestored',resize,{signal});
  signal.addEventListener('abort',()=>{
    canvas.removeAttribute('data-ready');
    cancelAnimationFrame(frame);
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
function restore(event:PageTransitionEvent){if(event.persisted)start();}
window.addEventListener('pagehide',stop);
window.addEventListener('pageshow',restore);
reduced.addEventListener('change',start);
if(import.meta.hot)import.meta.hot.dispose(()=>{
  stop();
  window.removeEventListener('pagehide',stop);
  window.removeEventListener('pageshow',restore);
  reduced.removeEventListener('change',start);
});
start();
