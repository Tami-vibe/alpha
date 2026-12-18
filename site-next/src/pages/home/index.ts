/// <reference types="vite/client" />
import { initializePage } from '../../shared/layout';
import { mountPreview } from '../pulse/preview';
import { latestComparison, vehicleComparisonUrl } from '../pulse/public-series';
import './style.css';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('home');
initializeSecondaryNavigation();

// The HTML remains readable while the WebGL chunk loads or if it fails.
const journey = document.querySelector<HTMLElement>('#journey')!;
const preview = journey.querySelector<HTMLElement>('[data-market-preview]')!;
mountPreview(preview, true);
const film = journey.querySelector<HTMLVideoElement>('#film video')!;
const transcript = document.querySelector<HTMLDialogElement>('#film-description')!;
const tools = journey.querySelector<HTMLElement>('.film-tools')!;
const open = tools.querySelector<HTMLAnchorElement>('[data-open]')!;
const replay = tools.querySelector<HTMLButtonElement>('[data-replay]')!;
const events = new AbortController();
const { signal } = events;

// Both cuts are clean plates. These HTML cues inherit the page language and
// remain within the frame, including in square and right-to-left layouts.
const cues = [...journey.querySelectorAll<HTMLElement>('[data-cue]')];
const caption = journey.querySelector<HTMLElement>('.film-context')!;
const comparison = latestComparison('US light vehicle sales','monthly');
const context = [caption.textContent!, 'Alpha Pulse · US new car and light truck sales',
  'See the market comparison in Pulse', 'US new car and light truck sales',
  'The dealer checks local inventory', 'Alpha Digital Company · Pulse'];
if (comparison && comparison.current.date === '2026-10') {
  const {previous, current, fraction, unit} = comparison;
  const date = (d:string) => new Date(d+'-01T00:00:00Z').toLocaleDateString(document.documentElement.lang,{month:'short',year:'numeric',timeZone:'UTC'});
  const readings = date(previous.date)+' · '+previous.number+' → '+date(current.date)+' · '+current.number;
  const change = new Intl.NumberFormat(document.documentElement.lang,{style:'percent',minimumFractionDigits:2}).format(Math.abs(fraction));
  const discovery = fraction ? 'US sales pace '+(fraction<0?'fell ':'rose ')+change+'.' : 'US sales pace was unchanged.';
  journey.querySelector('[data-discovery]')!.textContent = discovery;
  context[2] = readings;
  context[3] = unit+' · BEA';
  transcript.querySelector('[data-observations]')!.textContent = [readings,unit+'.',discovery,current.source].join(' ');
  document.querySelectorAll<HTMLAnchorElement>('[data-vehicle]').forEach(link=>link.href=vehicleComparisonUrl(current.date));
}
function syncTitle() {
  const index = cues.filter(c=>Number(c.dataset.cue)<=film.currentTime).length-1;
  cues.forEach((cue,i)=>cue.hidden=i!==index);
  if (caption.textContent!==context[index]) caption.textContent=context[index];
  film.parentElement?.classList.toggle('film-playing',!film.paused);
  open.hidden = index!==5;
  replay.hidden = !film.ended;
}
for (const name of ['timeupdate','seeked','ended','play','pause']) film.addEventListener(name,syncTitle,{signal});
replay.onclick = () => { film.currentTime=0; void film.play().catch(()=>{}); film.focus({preventScroll:true}); };
function readStory() { film.pause(); transcript.showModal(); }
tools.querySelector('button')!.onclick = readStory;
function openTranscript() { if (location.hash==='#film-description') readStory(); }
window.addEventListener('hashchange',openTranscript,{signal});
openTranscript();

const [tall,square,wide] = film.querySelectorAll('source');
const ratio = matchMedia(tall.media);
const middle = matchMedia(square.media);
const squarePoster = new URL('./markets-square.webp',import.meta.url).href;
const landscape = film.poster;
const upright = new URL('./markets-portrait.webp',import.meta.url).href;
let pending: {time:number;playing:boolean;rate:number;muted:boolean;volume:number}|undefined;
function swapCut() {
  film.poster = ratio.matches ? upright : middle.matches ? squarePoster : landscape;
  const src = ratio.matches ? tall.src : middle.matches ? square.src : wide.src;
  if (src===film.src) return;
  if (film.readyState || !film.paused) {
    pending ??= {time:film.currentTime,playing:!film.paused,rate:film.playbackRate,muted:film.muted,volume:film.volume};
  }
  film.src = src;
  if (pending) film.load();
}
film.addEventListener('loadedmetadata',()=>{
  if (!pending) return;
  const {time,playing,rate,muted,volume}=pending;
  pending=undefined;
  film.currentTime=Math.min(time,film.duration);
  film.playbackRate=rate;
  film.muted=muted;
  film.volume=volume;
  if (playing && !document.hidden && !film.closest('[inert]')) void film.play().catch(()=>{});
},{signal});
ratio.addEventListener('change',swapCut,{signal});
middle.addEventListener('change',swapCut,{signal});
if (ratio.matches || middle.matches) film.poster=ratio.matches ? upright : squarePoster;
document.addEventListener('visibilitychange',()=>{ if (document.hidden) film.pause(); },{signal});
journey.querySelector('.film-jump')!.addEventListener('click',()=>{
  if (!journey.classList.contains('particle-morph')) void film.play().catch(()=>{});
},{signal});
const motion = matchMedia('(prefers-reduced-motion: reduce), (max-height: 349px), (max-width: 559px) and (max-height: 539px)');
let disposeJourney: (() => void) | undefined;
let revision = 0;
function stopJourney() {
  revision++;
  journey.classList.remove('loading-story');
  disposeJourney?.();
  disposeJourney = undefined;
}
function startJourney() {
  stopJourney();
  if (motion.matches) return;
  journey.classList.add('loading-story');
  const current = revision;
  void Promise.all([import('../../experiments/particle-morph'), import('three'), import('gsap'), import('gsap/ScrollTrigger')])
    .then(([module, T, { gsap }, { ScrollTrigger }]) => {
      if (current !== revision) return;
      gsap.registerPlugin(ScrollTrigger);
      disposeJourney = module.mountParticleMorph(journey, { gsap, ScrollTrigger, three: {
        Renderer: T.WebGLRenderer, Scene: T.Scene, Camera: T.PerspectiveCamera,
        Geometry: T.BufferGeometry, Attribute: T.BufferAttribute,
        Material: T.ShaderMaterial, Points: T.Points,
      } }, { homepage: true });
    }).catch(error => console.warn('Using static homepage story', error))
    .finally(() => { if (current === revision) journey.classList.remove('loading-story'); });
}
function restoreJourney(event: PageTransitionEvent) {
  if (event.persisted) startJourney();
}
motion.addEventListener('change', startJourney);
window.addEventListener('pagehide', stopJourney);
window.addEventListener('pageshow', restoreJourney);
if (import.meta.hot) import.meta.hot.dispose(() => {
  events.abort();
  motion.removeEventListener('change', startJourney);
  window.removeEventListener('pagehide', stopJourney);
  window.removeEventListener('pageshow', restoreJourney);
  stopJourney();
});
startJourney();
