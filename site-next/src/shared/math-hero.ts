import { mountCanvas } from '../pages/colophon/math-lab';
import { phyllotaxis, chladni, pixels, superformula, attractor } from '../pages/colophon/math-renderers';

/** Original secondary-page hero parameters, sharing the Colophon lifecycle. */
export function initializeMathHero(kind: 'capabilities' | 'institutions' | 'data-security' | 'accessibility' | 'investors'): void {
  const canvas = document.querySelector<HTMLCanvasElement>('main canvas');
  const art = canvas?.closest('.guide-art');
  if (!canvas || !art) return;
  const control = document.createElement('button');
  control.type = 'button';
  control.setAttribute('aria-label', 'Pause animation');
  art.removeAttribute('aria-hidden');
  canvas.setAttribute('aria-hidden','true');
  art.append(control);
  const studies = {
    capabilities: { factory: phyllotaxis, value: 137.5, fps: 30 },
    institutions: { factory: chladni, value: 3, fps: 24 },
    'data-security': { factory: pixels, value: .42, fps: 24 },
    investors: { factory: attractor, value: -1.4, fps: 30 },
    accessibility: { factory: superformula, value: 6, fps: 30 },
  };
  const study = studies[kind];
  let dispose: (() => void) | undefined;
  let paused = false;
  function mount(): void { if (!paused) dispose ??= mountCanvas(canvas!, study.factory, study.value, study.fps); }
  function unmount(): void { dispose?.(); dispose = undefined; }
  control.onclick = () => {
    paused = !paused;
    if (paused) unmount(); else mount();
    control.dataset.paused = String(paused);
    control.setAttribute('aria-label', paused ? 'Resume animation' : 'Pause animation');
  };
  window.addEventListener('pagehide', unmount);
  window.addEventListener('pageshow', mount);
  mount();
  if (import.meta.hot) import.meta.hot.dispose(() => {
    control.remove();
    unmount();
    window.removeEventListener('pagehide', unmount);
    window.removeEventListener('pageshow', mount);
  });
}
