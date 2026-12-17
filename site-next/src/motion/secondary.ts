import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

type Render = (ctx:CanvasRenderingContext2D,w:number,h:number,step:number,time:number) => void;

/** Preserve native scrolling. The explainer and its diagram share one playhead. */
export function initializeApproachMotion(root:HTMLElement, render:Render) {
  const stage = root.querySelector<HTMLElement>('.approach-stage')!;
  const canvas = stage.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  gsap.registerPlugin(ScrollTrigger);
  const copies = [...stage.querySelectorAll<HTMLElement>('.approach-copy')];
  const rail = stage.querySelector<HTMLElement>('.approach-steps')!;
  const buttons = [...rail.querySelectorAll('button')];
  const towers = stage.querySelector<HTMLElement>('.approach-towers')!;
  const fill = stage.querySelector<HTMLElement>('[data-fill]')!;
  const header = document.querySelector('body>header')!;
  const state = {step:0,time:1};
  let media: gsap.MatchMedia | undefined;
  let width=0, height=0;
  function draw() {
    if (width && height) render(ctx!,width,height,state.step,state.time);
  }
  function resize() {
    const scale = Math.min(2,devicePixelRatio);
    width=canvas.clientWidth; height=canvas.clientHeight;
    canvas.width=Math.round(width*scale); canvas.height=Math.round(height*scale);
    ctx!.setTransform(scale,0,0,scale,0,0);
    draw();
  }
  const observer = new ResizeObserver(resize);
  function mount() {
    if (media) return;
    observer.observe(canvas);
    media = gsap.matchMedia();
    media.add('(prefers-reduced-motion:no-preference) and (min-height:620px) and (min-width:340px)', () => {
      const events = new AbortController();
      root.dataset.step='1';
      rail.hidden=false;
      const last=copies.length-1;
      function paint(progress:number) {
        state.step=progress*last;
        const current=Math.round(state.step);
        root.dataset.step=String(current+1);
        for (const [i,panel] of copies.entries()) {
          const delta=i-state.step;
          const visible=i===current;
          panel.style.opacity=visible?String(Math.min(1,(.66-Math.abs(delta))*4)):'0';
          panel.style.transform='translateY('+Math.min(32,Math.max(-32,delta*60))+'px)';
          panel.style.pointerEvents=visible?'auto':'none';
          if (visible) buttons[i].setAttribute('aria-current','step');
          else buttons[i].removeAttribute('aria-current');
        }
        towers.style.opacity=String(Math.min(1, Math.max(0,(state.step-1.5)*3)));
        fill.style.transform='scaleX('+((state.step+1)/copies.length)+')';
        draw();
      }
      const timeline = ScrollTrigger.create({
        trigger:root, start:()=>'top '+header.clientHeight, end:'bottom bottom',
        onUpdate:t=>paint(t.progress),onRefresh:t=>paint(t.progress)
      });
      paint(timeline.progress);
      const goTo=(i:number) => window.scrollTo({top:timeline.start+i/last*(timeline.end-timeline.start),behavior:'instant'});
      buttons.forEach((button,i)=>button.addEventListener('click',()=>goTo(i),{signal:events.signal}));
      copies[last].addEventListener('focusin',()=>goTo(last),{signal:events.signal});
      if (timeline.progress===0) gsap.fromTo(state,{time:0},{
        time:1,duration:4.1,ease:'power2.out',onUpdate:()=>{ if (state.step<1) draw(); }
      });
      return () => {
        events.abort();
        delete root.dataset.step;
        rail.hidden=true;
        for (const panel of copies) panel.removeAttribute('style');
        towers.style.opacity='0';
        state.step=0;state.time=1;
        draw();
      };
    });
    ScrollTrigger.refresh();
  }
  function dispose():void { observer.disconnect();media?.revert();media=undefined; }
  window.addEventListener('pagehide',dispose);
  window.addEventListener('pageshow',mount);
  mount();
  if (import.meta.hot) import.meta.hot.dispose(()=>{
    dispose();
    window.removeEventListener('pagehide',dispose);
    window.removeEventListener('pageshow',mount);
  });
  return draw;
}
