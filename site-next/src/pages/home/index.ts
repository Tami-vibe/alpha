/// <reference types="vite/client" />
import { initializePage } from '../../shared/layout';
import './style.css';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('home');
initializeSecondaryNavigation();

// The HTML remains readable while the WebGL chunk loads or if it fails.
const journey = document.querySelector<HTMLElement>('#journey')!;
const film = journey.querySelector<HTMLVideoElement>('#film video');
const portrait = film?.querySelector<HTMLSourceElement>('source[media]')?.media;
if (film && portrait && matchMedia(portrait).matches) {
  film.poster = new URL('./markets-portrait.webp', import.meta.url).href;
}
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
  motion.removeEventListener('change', startJourney);
  window.removeEventListener('pagehide', stopJourney);
  window.removeEventListener('pageshow', restoreJourney);
  stopJourney();
});
startJourney();
