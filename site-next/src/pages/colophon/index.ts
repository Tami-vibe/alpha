/// <reference types="vite/client" />
import { initializePage } from '../../shared/layout';
import { initializeSecondaryNavigation } from '../../shared/secondary-navigation';
import './style.css';
import { mountParticleSphere } from './particle-sphere';
import { mountBooleanField } from './boolean-field';
import { mountLamed } from './lamed';
import { mountIdentity } from './identity';
import { mountMathLab } from './math-lab';
initializePage('colophon');
initializeSecondaryNavigation();
let disposeIdentity: (() => void) | undefined;
let disposeLamed: (() => void) | undefined;
let disposeBoolean: (() => void) | undefined;
let disposeSphere: (() => void) | undefined;
let disposeMath: (() => void) | undefined;
let disposeSignal: (() => void) | undefined;
let signalObserver: IntersectionObserver | undefined;
let disposeMorph: (() => void) | undefined;
let active = false;
let revision = 0;
let observer: IntersectionObserver | undefined;
function mount(): void {
  if (active) return;
  active = true;
  const current = ++revision;
  disposeLamed = mountLamed();
  disposeBoolean = mountBooleanField();
  disposeSphere = mountParticleSphere();
  disposeMath = mountMathLab();
  disposeIdentity = mountIdentity();
  const signal = document.querySelector<HTMLElement>('#colophon-signal');
  if (signal) {
    signalObserver = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      signalObserver?.disconnect();
      void Promise.all([import('../../motion/ColophonSignal'), import('three'), import('gsap')])
        .then(([module, T, { gsap }]) => {
          if (!active || current !== revision) return;
          disposeSignal = module.mountColophonSignal(signal, {
            Renderer: T.WebGLRenderer, Scene: T.Scene, Camera: T.OrthographicCamera,
            Geometry: T.BufferGeometry, Attribute: T.BufferAttribute,
            Material: T.ShaderMaterial, Points: T.Points,
          }, gsap);
        }).catch(error => console.error('Colophon Signal initialization failed', error));
    });
    signalObserver.observe(signal);
  }
  const study = document.querySelector<HTMLElement>('#particle-morph');
  if (!study) return;
  observer = new IntersectionObserver(entries => {
    if (!entries.some(entry => entry.isIntersecting)) return;
    observer?.disconnect();
    void Promise.all([import('../../experiments/particle-morph'), import('three'),
      import('gsap'), import('gsap/ScrollTrigger')]).then(([module, T, { gsap }, { ScrollTrigger }]) => {
      if (!active || current !== revision) return;
      gsap.registerPlugin(ScrollTrigger);
      disposeMorph = module.mountParticleMorph(study, { gsap, ScrollTrigger, three: {
        Renderer: T.WebGLRenderer, Scene: T.Scene, Camera: T.PerspectiveCamera,
        Geometry: T.BufferGeometry, Attribute: T.BufferAttribute,
        Material: T.ShaderMaterial, Points: T.Points,
      } });
    }).catch(error => { console.error('Colophon Particle Morph initialization failed', error); });
  });
  observer.observe(study);
}
function dispose(): void {
  disposeIdentity?.(); disposeIdentity = undefined;
  disposeLamed?.(); disposeLamed = undefined;
  disposeBoolean?.(); disposeBoolean = undefined;
  disposeSphere?.(); disposeSphere = undefined;
  disposeMath?.(); disposeMath = undefined;
  active = false; revision++; observer?.disconnect();
  signalObserver?.disconnect(); disposeSignal?.(); disposeSignal = undefined;
  disposeMorph?.(); disposeMorph = undefined;
}
window.addEventListener('pagehide', dispose);
window.addEventListener('pageshow', mount);
mount();
if (import.meta.hot) import.meta.hot.dispose(dispose);
