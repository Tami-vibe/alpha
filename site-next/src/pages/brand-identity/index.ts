import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { binaryWords, companyName, joinLamed } from './mark';

initializePage('brand-identity');
initializeSecondaryNavigation();

const mark = document.querySelector<HTMLElement>('.brand-mark')!;
const controls = mark.querySelector<HTMLElement>('.brand-transport')!;
const play = mark.querySelector<HTMLButtonElement>('#brand-play')!;
const replay = mark.querySelector<HTMLButtonElement>('#brand-replay')!;
const clock = controls.querySelector('span')!;
const steps = [...mark.querySelectorAll<HTMLInputElement>('input[name="mark"]')];
const captions = [...document.querySelectorAll<HTMLElement>('.brand-detail > div')];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const listeners = new AbortController();
const {signal} = listeners;
let timeline: gsap.core.Timeline | undefined;
let restore: (() => void) | undefined;
let active = false;
let visible = true;
let stage = -1;

function showStage(index: number) {
  if (index === stage && steps[index].checked) return;
  stage = index;
  steps[index].checked = true;
  captions.forEach((caption,i) => {
    caption.hidden = !reduced.matches && i !== index;
    caption.ariaCurrent = i === index ? 'step' : null;
  });
  mark.querySelector('svg')!.setAttribute('aria-labelledby', 'mark-title stage-'+index);
}

function syncPlayback() {
  timeline?.paused(!active || document.hidden || !visible);
}

function stop() {
  active = false;
  play.ariaBusy = null;
  timeline?.revert();
  timeline = undefined;
  restore?.();
  restore = undefined;
  mark.classList.remove('animating');
  play.textContent = 'Play construction';
  replay.hidden = true;
  clock.textContent = '00:00 / 00:10';
}

async function start() {
  if (reduced.matches || play.ariaBusy === 'true') return;
  play.ariaBusy = 'true';
  try {
    // Only load GSAP and the Colophon morph on intentional playback.
    const [{gsap}, {MorphSVGPlugin}] = await Promise.all([import('gsap'), import('gsap/MorphSVGPlugin')]);
    if (signal.aborted || reduced.matches || play.ariaBusy !== 'true') return;
    gsap.registerPlugin(MorphSVGPlugin);
    const select = gsap.utils.selector(mark);
    const letters = mark.querySelector<SVGGElement>('.brand-letters')!;
    const [byte] = select('.brand-byte');
    const [name] = select('.brand-name');
    // Morph copies of the master paths so the construction sheet stays still.
    const paths = ['#lamed-l','#lamed-r'].map(id => {
      const path = mark.querySelector(id)!.cloneNode(true) as SVGPathElement;
      path.removeAttribute('id');
      return path;
    });
    const [left,right] = paths;
    right.setAttribute('fill','var(--alpha-red)');
    const decoded = binaryWords.map(bits => String.fromCharCode(parseInt(bits,2))).join('');
    if (decoded !== companyName) throw Error('Invalid brand binary sequence');
    const originals = [...letters.children];
    restore = () => {
      letters.replaceChildren(...originals);
      name.textContent = companyName;
      byte.textContent = '';
      gsap.set(select('.brand-plate svg > g,.brand-name,.brand-progress'), {clearProps: 'all'});
    };
    letters.replaceChildren(...paths);
    mark.classList.add('animating');
    const length = (_: number, path: SVGPathElement) => path.getTotalLength();
    const tl = gsap.timeline({paused:true, defaults:{ease:'power2.inOut'}, onUpdate() {
      const t = tl.time();
      showStage(t >= 9.75 ? 1 : Math.min(3,Math.floor(t/2)));
      const value = '00:'+String(Math.floor(t)).padStart(2,'0')+' / 00:10';
      if (clock.textContent !== value) clock.textContent = value;
    },onComplete() {
      active = false;
      play.textContent = 'Replay';
      replay.hidden = true;
    }});
    timeline = tl;
    tl.set(select('.brand-full,.brand-digits'),{opacity:0},0)
      .set(letters,{opacity:1},0)
      .set(paths,{stroke:'currentColor',strokeWidth:3,strokeDasharray:length,strokeDashoffset:length,fillOpacity:0},0)
      .set(left,{x:-18,strokeDashoffset:left.getTotalLength() * .96},0).set(right,{x:18,stroke:'var(--alpha-red)'},0)
      .to(paths,{strokeDashoffset:0,duration:.85,stagger:.4,ease:'power1.out'},0)
      .to(paths,{strokeWidth:0,fillOpacity:1,duration:.5,stagger:.25},.76)
      .to(paths,{x:0,duration:.7},1.6)
      .to(left,joinLamed('left',1.1),2).to(right,joinLamed('right',1.1),2)
      .to(right,{fill:'#fafafa',duration:.45},2.66)
      .fromTo(select('.brand-full'),{clipPath:'inset(100% 0 0 0)',opacity:1},{clipPath:'inset(0% 0 0 0)',duration:.88},2.92)
      .to(letters,{opacity:0,duration:.15},3.44)
      .to(select('.brand-digits'),{opacity:1,duration:.26},3.55)
      .to(select('.brand-full'),{opacity:0,duration:.32},4)
      .to(select('.brand-digits'),{scale:1.65,y:84,svgOrigin:'226 216',duration:.7},4)
      .to(select('.brand-code'),{opacity:1,duration:.35},4.8)
      .to(select('.brand-digits,.brand-code'),{opacity:0,duration:.18},5.84)
      .set(select('.brand-sign'),{opacity:1},6)
      .to(select('.brand-name'),{y:-74,duration:.41},7.06)
      .to(select('.brand-sign'),{opacity:0,duration:.28},9.51)
      .set(select('.brand-digits'),{scale:1,y:0},9.65)
      .to(select('.brand-full,.brand-digits'),{opacity:1,duration:.35},9.65)
      .to(select('.brand-progress'),{scaleX:1,duration:10,ease:'none'},0);
    // Schedule every byte explicitly so a slow frame cannot skip a letter.
    binaryWords.forEach((bits, i) => {
      tl.call(() => {
        name.textContent = decoded.slice(0, i);
        byte.textContent = bits;
      }, [], 6 + i * .07);
    });
    tl.call(() => {
      name.textContent = decoded;
      byte.textContent = '';
    }, [], 6 + binaryWords.length * .07);
    active = true;
    play.textContent = 'Pause';
    replay.hidden = false;
    syncPlayback();
  } catch (error) {
    stop();
    play.textContent = 'Retry playback';
    console.warn('Playback unavailable. Use the construction stages.', error);
  } finally {
    play.ariaBusy = null;
  }
}

controls.hidden = false;
captions.forEach((caption,i)=>caption.id='stage-'+i);
showStage(steps.findIndex(input=>input.checked));
steps.forEach((input,i)=>input.addEventListener('click',()=>{stop(); showStage(i);},{signal}));
play.addEventListener('click',()=>{
  if (!timeline) { void start(); return; }
  if (timeline.progress()===1) timeline.pause(0);
  active = !active;
  play.textContent = active ? 'Pause' : 'Resume';
  replay.hidden = false;
  syncPlayback();
},{signal});
replay.addEventListener('click',()=>{
  timeline?.pause(0);
  active = true;
  play.textContent = 'Pause';
  syncPlayback();
},{signal});
const observer = new IntersectionObserver(([entry])=>{visible = entry.isIntersecting; syncPlayback();});
observer.observe(mark);
document.addEventListener('visibilitychange',syncPlayback,{signal});
reduced.addEventListener('change',()=>{
  stop();
  stage = -1;
  showStage(steps.findIndex(input=>input.checked));
},{signal});
window.addEventListener('pagehide',()=>timeline?.pause(),{signal});
window.addEventListener('pageshow',syncPlayback,{signal});
if (import.meta.hot) import.meta.hot.dispose(()=>{listeners.abort();observer.disconnect();stop();});
