import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { MotionDependencies } from './types';

/** For a NEW React app only. Existing apps should pass their own scroll instances. */
export function createMotionDependencies(): MotionDependencies & {destroy():void} {
  gsap.registerPlugin(ScrollTrigger);
  const preference=matchMedia('(prefers-reduced-motion: reduce)');
  let lenis:Lenis|null=null;
  const update=()=>ScrollTrigger.update();
  const tick=(seconds:number)=>lenis?.raf(seconds*1000);
  const configure=()=>{
    lenis?.destroy();lenis=null;
    if(!preference.matches){lenis=new Lenis({duration:1.05,smoothWheel:true});lenis.on('scroll',update);}
    ScrollTrigger.refresh();
  };
  configure();gsap.ticker.add(tick);preference.addEventListener('change',configure);
  return {gsap,ScrollTrigger,get lenis(){return lenis;},destroy(){
    preference.removeEventListener('change',configure);gsap.ticker.remove(tick);lenis?.destroy();lenis=null;
  }};
}
