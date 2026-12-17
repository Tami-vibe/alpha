import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { mountCanvas } from '../colophon/math-lab';
import './style.css';

initializePage('products');
initializeSecondaryNavigation();

// Reuse the same limited, attributed series as the public Pulse page.
declare const __PULSE_EXAMPLES__: {
  name:string; unit:string; values:{date:string; number:number; status:string; source:string; url:string}[];
}[];
const series = __PULSE_EXAMPLES__;
const readout = document.querySelector<HTMLElement>('.product-readout')!;
const [prev,next] = readout.querySelectorAll('button');
let index = 0;
function show(i:number) {
  index = (i + series.length) % series.length;
  const { name, unit, values } = series[index];
  const last = values[values.length-1];
  const source = readout.querySelector('a')!;
  readout.querySelector('[data-position]')!.textContent = [index+1, series.length].map(n => String(n).padStart(2,'0')).join(' / ');
  readout.querySelector('h3')!.textContent = name;
  source.textContent = last.source + ' ↗';
  source.href = last.url;
  readout.querySelector('strong')!.textContent = last.number.toLocaleString('en-US',{maximumFractionDigits:3});
  readout.querySelector('p')!.textContent = unit + ' · ' + last.date + (last.status === 'estimate' ? ' · estimate' : '');
  readout.hidden = false;
}
prev.onclick = () => show(index-1);
next.onclick = () => show(index+1);
show(0);

// An abstract ribbon for the product identity. All data appears separately in the readout.
const canvas = document.querySelector<HTMLCanvasElement>('.product-art canvas')!;
const toggle = document.querySelector<HTMLButtonElement>('.product-art button')!;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let paused = false;
let dispose: (() => void) | undefined;
let clock = 0;
function mount() {
  dispose?.();
  let lastTime = 0;
  dispose = mountCanvas(canvas, () => (ctx,w,h,ms) => {
    if (lastTime && !reduced.matches) clock += Math.min(ms-lastTime,60) / 1000;
    lastTime = ms;
    const radius = Math.min(w/2.95,h/2.85);
    const cycle = Math.PI*2, phase = clock*.42;
    const detail = w < 450 ? 64 : 100;
    ctx.clearRect(0,0,w,h);
    ctx.save();
    ctx.translate(w/2,h/2);
    ctx.rotate(-.5);
    ctx.scale(radius,radius*.84);
    const thickness = Math.max(1, radius*.0068) / radius;
    // Project the ribbon once per angle and reuse the path coordinates across all strands.
    const steps = 188;
    const points = Array.from({length:steps}, (_, i) => {
      const t = i/steps*cycle;
      return {x:Math.cos(t),y:Math.sin(t),r:.9+Math.cos(t*3-phase*.7)*.1,z:Math.sin(t*3+phase)*.2,
        c:Math.cos(t*2+phase),s:Math.sin(t*2+phase)};
    });
    function strand(j:number, from:number, to:number) {
      const angle = j/detail*cycle, a = Math.cos(angle), b = Math.sin(angle);
      ctx.beginPath();
      let x = 0, y = 0;
      for (let i=from; i<=to; i++) {
        const p = points[i%steps];
        const r = p.r + (a*p.c - b*p.s)*.32;
        x = p.x*r;
        y = p.y*r + (p.z + .42*(a*p.s + b*p.c))*.76;
        ctx.lineTo(x,y);
      }
      ctx.stroke();
      return {x,y};
    }
    ctx.strokeStyle = '#08080a';
    ctx.lineWidth = thickness;
    for(let j=0; j<detail; j++) strand(j,0,steps);
    const head = steps + Math.round(clock*32);
    ctx.strokeStyle = ctx.fillStyle = '#fff';
    ctx.lineWidth = thickness*1.6;
    const {x,y} = strand(0,head-42,head);
    ctx.beginPath();
    ctx.ellipse(x,y,.031,.037,0,0,cycle);
    ctx.fill();
    ctx.restore();
  }, 0, 30);
  toggle.hidden = reduced.matches;
  if (paused && !reduced.matches) dispose();
}
function unmount() { dispose?.(); dispose=undefined; }
toggle.onclick = () => {
  paused = !paused;
  toggle.setAttribute('aria-label',paused?'Play animation':'Pause animation');
  if (paused) unmount(); else mount();
};
window.addEventListener('pagehide', unmount);
window.addEventListener('pageshow', mount);
reduced.addEventListener('change', mount);
mount();
if(import.meta.hot) import.meta.hot.dispose(() => {
  unmount();
  window.removeEventListener('pagehide', unmount);
  window.removeEventListener('pageshow', mount);
  reduced.removeEventListener('change', mount);
});
