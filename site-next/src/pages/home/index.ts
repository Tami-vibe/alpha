/// <reference types="vite/client" />
import { initializePage } from '../../shared/layout';
import './style.css';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('home');
initializeSecondaryNavigation();

// The HTML remains readable while the WebGL chunk loads or if it fails.
const journey = document.querySelector<HTMLElement>('#journey')!;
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
  void Promise.all([import('../../experiments/particle-morph'), import('./narrative'),
    import('three'), import('gsap'), import('gsap/ScrollTrigger')])
    .then(([module, { story }, T, { gsap }, { ScrollTrigger }]) => {
      if (current !== revision) return;
      gsap.registerPlugin(ScrollTrigger);
      disposeJourney = module.mountParticleMorph(journey, { gsap, ScrollTrigger, three: {
        Renderer: T.WebGLRenderer, Scene: T.Scene, Camera: T.PerspectiveCamera,
        Geometry: T.BufferGeometry, Attribute: T.BufferAttribute,
        Material: T.ShaderMaterial, Points: T.Points,
      } }, { story, density: navigator.hardwareConcurrency <= 4 ? 6800 : 12000 });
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

// Defer the market globe until it is nearly visible.
import { mountCinematicGlobe, type GlobeController } from '../../effects/cinematic-globe';
import { mountHeroEntrance } from '../../motion/hero-entrance';
import { mountHeroDataLabels, mountHeroStatReveal } from '../../effects/hero-data-labels';
const hero = document.querySelector<HTMLElement>('#top');
const heroGlobe = document.querySelector<HTMLCanvasElement>('#hero-globe');
let heroEntrance: ReturnType<typeof mountHeroEntrance> | undefined;
let disposeGlobe: GlobeController | undefined;
let disposeDataLabels: (() => void) | undefined;
let disposeStatReveal: (() => void) | undefined;

function loadGlobe(): void {
  if (!hero || !heroGlobe || heroEntrance) return;
  heroEntrance = mountHeroEntrance(hero, heroGlobe);
  try {
    disposeGlobe = mountCinematicGlobe(heroGlobe);
  } catch (error) {
    console.error('Homepage globe could not start', error);
  }
  const globeContainer = heroGlobe.closest<HTMLElement>('[data-globe]');
  if (globeContainer) disposeDataLabels = mountHeroDataLabels(globeContainer, disposeGlobe);
  // Premium text reveal for the bottom stat strip.
  const statStrip = hero.querySelector<HTMLElement>('.hero-stat-strip');
  if (statStrip) disposeStatReveal = mountHeroStatReveal(statStrip);
  // The hero copy starts hidden, so it is revealed even when the globe fails.
  heroEntrance.reveal();
}

function disposeHero(): void {
  market.disconnect();
  disposeGlobe?.();
  disposeGlobe = undefined;
  disposeDataLabels?.();
  disposeDataLabels = undefined;
  disposeStatReveal?.();
  disposeStatReveal = undefined;
  heroEntrance?.dispose();
  heroEntrance = undefined;
}
const market = new IntersectionObserver(([entry]) => {
  if (entry.isIntersecting) loadGlobe();
}, { rootMargin: '240px' });
function observeMarket() { if (hero) market.observe(hero); }
window.addEventListener('pagehide', disposeHero);
window.addEventListener('pageshow', observeMarket);
if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener('pagehide', disposeHero);
  window.removeEventListener('pageshow', observeMarket);
  market.disconnect();
  disposeHero();
});
observeMarket();

// Shared section motion; the existing hero retains its own lifecycle.
import { mountSectionMotion } from '../../motion/home';
let disposeSectionMotion: (() => void) | undefined;
function loadSectionMotion(): void {
  disposeSectionMotion ??= mountSectionMotion();
}
window.addEventListener('pagehide', () => {
  disposeSectionMotion?.();
  disposeSectionMotion = undefined;
});
window.addEventListener('pageshow', loadSectionMotion);
loadSectionMotion();
if (import.meta.hot) import.meta.hot.dispose(() => disposeSectionMotion?.());

// Card-local Canvas 2D backgrounds, independent of hero and shared motion.
import { mountCapabilityCanvases } from '../../effects/capability-canvases';
let disposeCapabilityCanvases: (() => void) | undefined;
function loadCapabilityCanvases(): void {
  disposeCapabilityCanvases ??= mountCapabilityCanvases();
}
window.addEventListener('pagehide', () => {
  disposeCapabilityCanvases?.();
  disposeCapabilityCanvases = undefined;
});
window.addEventListener('pageshow', loadCapabilityCanvases);
loadCapabilityCanvases();
if (import.meta.hot) import.meta.hot.dispose(() => disposeCapabilityCanvases?.());

import { mountScatteredAttention } from '../../effects/scattered-attention';
const scatteredCanvas = document.querySelector<HTMLCanvasElement>(
  '#build',
)?.parentElement?.nextElementSibling?.querySelector<HTMLCanvasElement>(':scope > canvas');
let disposeScatteredAttention: (() => void) | undefined;
function loadScatteredAttention(): void {
  if (scatteredCanvas) disposeScatteredAttention ??= mountScatteredAttention(scatteredCanvas);
}
window.addEventListener('pagehide', () => {
  disposeScatteredAttention?.();
  disposeScatteredAttention = undefined;
});
window.addEventListener('pageshow', loadScatteredAttention);
loadScatteredAttention();
if (import.meta.hot) import.meta.hot.dispose(() => disposeScatteredAttention?.());


