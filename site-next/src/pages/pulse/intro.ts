import { initializePage } from '../../shared/layout';
import { hasPulseService, initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './intro.css';
import { mountPreview } from './preview';

// The public entry has no imports from the data-bearing dashboard or its charts.
initializePage('pulse');
initializeSecondaryNavigation();

mountPreview(document.querySelector<HTMLElement>('[data-market-preview]')!);

const globe = document.querySelector<HTMLCanvasElement>('#hero-globe')!;
let dispose: (() => void) | undefined;
const observer = new IntersectionObserver(async ([entry]) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  const { mountCinematicGlobe } = await import('../../effects/cinematic-globe');
  if (globe.getClientRects().length) dispose = mountCinematicGlobe(globe);
}, {rootMargin:'260px'});
observer.observe(globe);
function stopGlobe() {
  observer.disconnect();
  dispose?.();
  dispose = undefined;
}
window.addEventListener('pagehide', stopGlobe);
window.addEventListener('pageshow', event => { if (event.persisted) observer.observe(globe); });
if (import.meta.hot) import.meta.hot.dispose(stopGlobe);

function openWorkspace() {
  if (!hasPulseService || !/^#(register|login|dashboard|saved|preferences|account)$/.test(location.hash)) return;
  window.removeEventListener('hashchange', openWorkspace);
  stopGlobe();
  document.getElementById('pulse-public')!.hidden = true;
  const root = document.getElementById('pulse-member')!;
  root.hidden = false;
  void import('./member').then(({mountMember}) => mountMember(root)).catch(() => {
    root.innerHTML = '<p role="alert">Could not load your workspace. <a href="/pulse/">Back to Pulse</a></p>';
  });
}
window.addEventListener('hashchange', openWorkspace);
openWorkspace();
