/// <reference types="vite/client" />
import { initializePage } from '../../shared/layout';
import './style.css';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
initializePage('home');
initializeSecondaryNavigation();

// Hero: Canvas 2D supply-and-demand globe, then the copy and globe entrance.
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
  disposeGlobe?.();
  disposeGlobe = undefined;
  disposeDataLabels?.();
  disposeDataLabels = undefined;
  disposeStatReveal?.();
  disposeStatReveal = undefined;
  heroEntrance?.dispose();
  heroEntrance = undefined;
}
window.addEventListener('pagehide', disposeHero);
window.addEventListener('pageshow', loadGlobe);
if (import.meta.hot) import.meta.hot.dispose(() => {
  window.removeEventListener('pagehide', disposeHero);
  window.removeEventListener('pageshow', loadGlobe);
  disposeHero();
});
loadGlobe();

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


