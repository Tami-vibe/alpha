import { vehicleComparisonUrl, latestComparison, vehicleLabel, vehicleCoverage, vehicleRate } from '../pulse/public-series';
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import { initializeTorus } from './torus';
import './style.css';

initializePage('technology');
initializeSecondaryNavigation();

const section = document.querySelector<HTMLElement>('#engineering')!;
const stage = section.querySelector<HTMLElement>('.tech-stage')!;
const tabs = [...stage.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
const [caption, reading] = stage.querySelectorAll('figcaption span');
const events = new AbortController();
const reduced = matchMedia('(prefers-reduced-motion: reduce)');

function comparison(): string[] {
  document.querySelector('[data-series]')!.textContent = 'Pulse / ' + vehicleLabel;
  stage.querySelector('[data-coverage]')!.textContent = vehicleCoverage;
  const pair = latestComparison('US light vehicle sales', 'monthly');
  if (!pair) return [];
  const {previous:a, current:b, unit, fraction} = pair;
  const period = new Intl.DateTimeFormat('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
  const month = (date:string) => period.format(new Date(date+'-01T00:00:00Z'));
  const evidence = document.querySelector<HTMLElement>('.tech-evidence')!;
  [a,b].forEach((row,i) => {
    evidence.querySelectorAll('dt')[i].textContent = month(row.date);
    evidence.querySelectorAll('dd')[i].textContent = row.number.toFixed(3);
  });
  evidence.querySelector('[data-source]')!.textContent = b.source;
  evidence.querySelector('[data-unit]')!.textContent = unit + (b.status === 'estimate' ? ' · Estimate' : '');
  const change = fraction*100;
  const delta = (change>0 ? '+' : '')+change.toFixed(2)+'%';
  document.getElementById('comparison-title')!.textContent = delta;
  document.querySelector('[data-explanation]')!.textContent = vehicleRate;
  const movement = change === 0 ? 'held steady' : (change > 0 ? 'rose ' : 'fell ') + Math.abs(change).toFixed(2) + '%';
  stage.querySelector('#layer-3')!.textContent =
    `The US sales pace ${movement} from ${month(a.date)} to ${month(b.date)}. A dealer can compare that change with local sales.`;
  evidence.querySelector('[data-calculation]')!.textContent =
    `(${b.number.toFixed(3)} − ${a.number.toFixed(3)}) ÷ ${a.number.toFixed(3)} ≈ ${delta}`;
  document.querySelector<HTMLAnchorElement>('.tech-sample a')!.href = vehicleComparisonUrl(b.date);
  evidence.hidden = false;
  return ['United States', month(a.date)+' → '+month(b.date), delta+' month over month'];
}
const readings = comparison();
let start = 0, distance = 0, layer = -1, progress = -1;
function render(value: number) {
  if (progress === value) return;
  progress = value;
  const selected = Math.round(progress);
  if (layer !== selected) {
    layer = selected;
    tabs.forEach((tab,i) => {
      tab.setAttribute('aria-selected', String(i === layer));
      tab.tabIndex = i === layer ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')!)!.hidden = i !== layer;
    });
    stage.dataset.layer = String(layer + 1);
    caption.textContent = tabs[layer].textContent!.replace(/^([0-9]+) /, '$1 / ');
    reading.textContent = readings[layer] ?? '';
  }
  stage.dispatchEvent(new Event('layerchange'));
}
function followScroll() {
  if (distance) render(Math.min(2, Math.max(0, (scrollY - start) * 2 / distance)));
}
function measure() {
  const available = innerHeight - parseFloat(getComputedStyle(stage).getPropertyValue('--header-height'));
  const overflow = Math.max(0, stage.offsetHeight - available);
  // A tall mobile layout pins only once the figure and tabs fit together.
  distance = reduced.matches || available < 450 || overflow > stage.querySelector<HTMLElement>('.tech-model')!.offsetTop
    ? 0 : Math.round(available * 1.35);
  section.style.height = distance ? stage.getBoundingClientRect().height+distance+'px' : '';
  stage.style.top = distance ? 'calc(var(--header-height) - '+overflow+'px)' : 'auto';
  start = overflow;
  if (distance) followScroll();
  else render(Math.max(layer,0));
}
function select(i:number) {
  // Move the underlying scroll position while the stage stays in place. The
  // next wheel gesture can continue in either direction from the chosen layer.
  if (distance) window.scrollTo({top:start+i*distance/2,behavior:'instant'});
  render(i);
}
tabs.forEach((tab,i) => {
  tab.addEventListener('click', () => select(i), events);
  tab.addEventListener('keydown', event => {
    const next: Record<string,number> = {
      ArrowRight: (i+1)%tabs.length, ArrowLeft: (i+tabs.length-1)%tabs.length, Home: 0, End: tabs.length-1,
    };
    if (!Object.hasOwn(next,event.key)) return;
    event.preventDefault();
    const index = next[event.key];
    select(index);
    tabs[index].focus({preventScroll:true});
  },events);
});
const sizing = new ResizeObserver(measure);
sizing.observe(stage);
window.addEventListener('scroll', followScroll, {passive:true, signal:events.signal});
window.addEventListener('resize',measure,events);
reduced.addEventListener('change',measure,events);
if (import.meta.hot) import.meta.hot.dispose(() => {events.abort(); sizing.disconnect();});
measure();
initializeTorus(() => progress);
