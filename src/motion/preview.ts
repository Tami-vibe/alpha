import type { mountParticleMorph, ParticleMorphConfig } from '../experiments/particle-morph';
import type { mountColophonSignal } from './ColophonSignal';
declare const __COLOPHON_SIGNAL_URL__: string;
declare const __PARTICLE_MORPH_URL__: string;
import { createMotionSystem } from './controller';
import type { MotionController, MotionDependencies, MotionConfig } from './types';
/** Adapter for this project's prebuilt single-file React app. */
declare global { interface Window {
  AlphaParticleMorph: { mount: typeof mountParticleMorph };
  AlphaParticleMorphConfig?: ParticleMorphConfig;
  AlphaColophonSignal: typeof mountColophonSignal;
  AlphaMotionRuntime: { mount(dependencies:MotionDependencies,config?:MotionConfig):MotionController };
} }
window.AlphaMotionRuntime={mount(dependencies,config){return createMotionSystem(document.body,dependencies,config);}};

window.AlphaColophonSignal = (section, three, gsap) => {
  let disposed = false;
  let cleanup: (() => void) | undefined;
  const moduleUrl = __COLOPHON_SIGNAL_URL__;
  void import(moduleUrl).then((module: { mountColophonSignal: typeof mountColophonSignal }) => {
    if (!disposed && section.isConnected) cleanup = module.mountColophonSignal(section, three, gsap);
  }).catch(error => { if (!disposed) console.error('Colophon Signal could not be loaded', error); });
  return () => { disposed = true; cleanup?.(); };
};

window.AlphaParticleMorph = { mount(section, dependencies, config) {
  let disposed = false;
  let cleanup: (() => void) | undefined;
  const moduleUrl = __PARTICLE_MORPH_URL__;
  void import(moduleUrl).then((module: { mountParticleMorph: typeof mountParticleMorph }) => {
    if (!disposed && section.isConnected) cleanup = module.mountParticleMorph(section, dependencies, config);
  }).catch(error => { if (!disposed) console.error('Particle Morph could not be loaded', error); });
  return () => { disposed = true; cleanup?.(); };
} };
