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
  if (!/^#(register|login|dashboard|saved|preferences|account)$/.test(location.hash)) return;
  if (!hasPulseService) {
    // A static preview cannot accept passwords or create accounts.
    const message = document.createElement('dialog');
    message.className = 'pulse-availability';
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);
    message.innerHTML = `<form method="dialog"><h2>Pulse accounts are offline</h2>
      <p>The public indicators are available. You can sign in and save research once the account service is connected.</p>
      ${local ? '<p>On your Mac, install Go and PostgreSQL 17, then restart <code>npm run dev</code> in <code>site-next</code>. Check Terminal for the Pulse startup message.</p>' : ''}
      <button class="alpha-action">Explore public data</button></form>`;
    message.addEventListener('close', () => { message.remove(); history.replaceState(null, '', '/pulse/'); }, {once:true});
    document.body.append(message);
    message.showModal();
    return;
  }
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
