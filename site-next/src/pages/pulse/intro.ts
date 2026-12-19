import { initializePage } from '../../shared/layout';
import { hasPulseService, initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './intro.css';
import { mountPreview, period } from './preview';
import { latestComparison } from './public-series';

// The public entry has no imports from the data-bearing dashboard or its charts.
initializePage('pulse');
initializeSecondaryNavigation();

mountPreview(document.querySelector<HTMLElement>('[data-market-preview]')!);

const field = document.querySelector<HTMLCanvasElement>('#pulse-universe')!;
const globe = document.querySelector<HTMLCanvasElement>('#hero-globe')!;
const story = document.querySelector<HTMLElement>('.pulse-story')!;
const opening = story.querySelector<HTMLElement>('.pulse-opening')!;
const world = story.querySelector<HTMLElement>('.pulse-world')!;
const stage = story.querySelector<HTMLElement>('.pulse-stage')!;
const caption = story.querySelector<HTMLElement>('.pulse-caption')!;
const counter = caption.querySelector('[data-phase]')!;
const beat = caption.querySelector('[data-beat]')!;
const label = opening.querySelector('.alpha-label')!;
const summary = [...opening.querySelectorAll<HTMLElement>('.pulse-summary p')];
const example=latestComparison('US light vehicle sales','monthly');
if(example) {
  const {current,previous,fraction}=example;
  summary[2].textContent='US vehicle sales · '+period(current.date)+' vs '+period(previous.date)+' · '+
    (fraction<0?'−':fraction>0?'+':'')+Math.abs(fraction*100).toFixed(2)+'% in the seasonally adjusted annual rate (BEA).';
}
const chapters = [
  'Scroll to explore ↓', 'A drop in orders', 'National sales',
  'Local orders', 'Available stock', 'Test a change'
];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let controller: AbortController | undefined;
let paused = false;

// Native scrolling drives both layers. Measure text before enabling the pin so
// short screens and zoomed text always fall back to ordinary document flow.
async function mountStory(signal:AbortSignal) {
  const [{mountCinematicGlobe}, {mountUniverse}] = await Promise.all([
    import('../../effects/cinematic-globe'), import('./universe')
  ]);
  if (signal.aborted) return;
  const art = mountUniverse(field);
  globe.dataset.paused='true';
  const dispose = mountCinematicGlobe(globe,{network:true});
  const toggles = [...story.querySelectorAll<HTMLButtonElement>('.pulse-toggle')];
  let frame = 0, chapter = -1, distance = 0, start = 0, pinned = false;
  let lastArt:boolean|undefined, lastGlobe:boolean|undefined, lastProgress = -1;
  function sync() {
    frame = 0;
    const progress = pinned ? Math.min(1,Math.max(0,(scrollY-start)/distance)) : 0;
    const t = Math.min(1,progress/.77);
    const transition = pinned ? Math.min(1,Math.max(0,(progress-.775)/.10)) : 1;
    const active = transition >= .5;
    if (opening.inert !== (pinned && active)) opening.inert = pinned && active;
    if (world.inert !== (pinned && !active)) world.inert = pinned && !active;
    story.style.setProperty('--handoff',String(transition*transition*(3-2*transition)));
    const phase = Math.round(t*5);
    if (chapter !== phase) {
      chapter = phase;
      counter.textContent = '0'+(phase+1)+' / 06';
      beat.textContent = chapters[phase];
      label.textContent = phase === 0 ? 'Free market intelligence' : 'Example / Automotive';
      summary.forEach((p,i) => p.setAttribute('aria-hidden',String(i !== phase)));
      if (phase && !paused && !reduced.matches) {
        summary[phase].animate([{opacity:.25,transform:'translateY(5px)'},{opacity:1,transform:'none'}],{duration:190,easing:'ease-out'});
      }
    }
    caption.style.setProperty('--flow',String(Math.max(.03,t)));
    const showArt = !paused && !reduced.matches && (!pinned || transition<1);
    const showGlobe = !paused && !reduced.matches && transition>0;
    if(lastArt!==showArt) { art?.setPlaying(showArt); lastArt=showArt; }
    if(lastGlobe!==showGlobe) {
      globe.dispatchEvent(new CustomEvent('alpha:motion',{detail:showGlobe}));
      lastGlobe=showGlobe;
    }
    if(!paused && t!==lastProgress) { art?.setProgress(t); lastProgress=t; }
  }
  function enqueue(){ if(pinned && !frame) frame=requestAnimationFrame(sync); }
  function measure() {
    const height = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--header-height'));
    const limit = innerHeight-height;
    // Back can restore a position past both canvases before the first paint.
    // Layout depends on renderer support, never on a visible frame.
    pinned = !reduced.matches && !!art && limit>450;
    story.toggleAttribute('data-scroll',pinned);
    if (pinned && (field.clientHeight < 120 || [opening,world].some(el=>el.scrollHeight>Math.min(limit, stage.clientHeight)+1))) {
      pinned=false;
      story.removeAttribute('data-scroll');
    }
    start = story.getBoundingClientRect().top+scrollY-height;
    distance = Math.max(1,story.offsetHeight-stage.offsetHeight);
    caption.hidden = !pinned;
    for(const button of toggles) button.hidden = reduced.matches || (!art && opening.contains(button));
    if(frame)cancelAnimationFrame(frame);
    sync();
  }
  for (const button of toggles) {
    button.addEventListener('click',()=>{
      paused=!paused;
      toggles.forEach((control,i)=>{
        control.dataset.paused=String(paused);
        control.setAttribute('aria-label',(paused?'Play ':'Pause ')+(i?'globe':'particle')+' animation');
      });
      if(frame)cancelAnimationFrame(frame);
      sync();
    },{signal});
  }
  const resize = new ResizeObserver(measure);
  resize.observe(story.querySelector('.pulse-pitch')!);
  resize.observe(story.querySelector('.world-copy')!);
  window.addEventListener('scroll',enqueue,{passive:true,signal});
  window.addEventListener('resize',measure,{signal});
  reduced.addEventListener('change',measure,{signal});
  signal.addEventListener('abort',()=>{
    cancelAnimationFrame(frame); resize.disconnect();
    art?.dispose();dispose();
  },{once:true});
  measure();
}
function stopStory(){ controller?.abort(); }
function startStory(){
  stopStory();
  if(document.getElementById('pulse-public')!.hidden)return;
  // Reserve scroll distance synchronously for anchor links and history restoration.
  story.toggleAttribute('data-scroll', !reduced.matches && innerHeight > story.offsetTop + 450);
  controller=new AbortController();
  void mountStory(controller.signal).catch(()=>{
    story.removeAttribute('data-scroll');
    opening.inert = world.inert = false;
    caption.hidden=true;
  });
}
window.addEventListener('pagehide',event=>{ if(!event.persisted)stopStory(); });
if(import.meta.hot)import.meta.hot.dispose(stopStory);

function focusIndicators() {
  const target = document.getElementById('indicators')!;
  target.focus({preventScroll:true});
  target.scrollIntoView({behavior:'instant'});
}

function openWorkspace() {
  if (!/^#(register|login|dashboard|saved|preferences|account)$/.test(location.hash)) return;
  if (!hasPulseService) {
    // A static preview cannot accept passwords or create accounts.
    const message = document.createElement('dialog');
    message.className = 'pulse-availability';
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
    message.innerHTML = `<form method="dialog"><h2>Pulse accounts are offline</h2>
      <p>The public indicators are available. You can sign in and save research once the account service is connected.</p>
      ${local ? '<p>On your Mac, install Go and PostgreSQL 17, then restart <code>npm run dev</code> in <code>site-next</code>. Check Terminal for the Pulse startup message.</p>' : ''}
      <button class="alpha-action" value="explore">Explore public data</button></form>`;
    message.addEventListener('close', () => {
      message.remove();
      history.replaceState(null, '', location.pathname + location.search + (message.returnValue==='explore' ? '#indicators' : ''));
      if (message.returnValue==='explore') focusIndicators();
    }, {once:true});
    document.body.append(message);
    message.showModal();
    return;
  }
  window.removeEventListener('hashchange', openWorkspace);
  stopStory();
  document.getElementById('pulse-public')!.hidden = true;
  const root = document.getElementById('pulse-member')!;
  root.hidden = false;
  void import('./member').then(({mountMember}) => mountMember(root, () => {
    root.hidden = true;
    document.getElementById('pulse-public')!.hidden = false;
    window.addEventListener('hashchange', openWorkspace);
    startStory();
    focusIndicators();
  })).catch(() => {
    root.innerHTML = '<p role="alert">Could not load your workspace. <a href="/pulse/">Back to Pulse</a></p>';
  });
}
// Header links still work without JS. Keep the selected public reading through
// ordinary in-page navigation to the account service and back.
function openSession(event:MouseEvent) {
  if (!location.search || event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey ||
      event.altKey || event.shiftKey || !(event.target instanceof Element)) return;
  const link=event.target.closest<HTMLAnchorElement>('a[data-session-link],a[data-member-cta]');
  if (!link?.hash || link.pathname!==location.pathname || link.origin!==location.origin) return;
  event.preventDefault();
  location.hash=link.hash;
}
document.addEventListener('click',openSession);
window.addEventListener('hashchange', openWorkspace);
if(import.meta.hot) import.meta.hot.dispose(()=>{
  document.removeEventListener('click',openSession);
  window.removeEventListener('hashchange',openWorkspace);
});
openWorkspace();
startStory();
