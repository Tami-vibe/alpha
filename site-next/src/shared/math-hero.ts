import { mountCanvas } from '../pages/colophon/math-lab';
import { phyllotaxis, chladni, pixels, superformula } from '../pages/colophon/math-renderers';

/** Original secondary-page hero parameters, sharing the Colophon lifecycle. */
export function initializeMathHero(kind: 'company' | 'institutions' | 'data-security' | 'accessibility'): void {
  const canvas = document.querySelector<HTMLCanvasElement>('main canvas');
  if (!canvas) return;
  const studies = {
    company: { factory: phyllotaxis, value: 137.5, fps: 60 },
    institutions: { factory: chladni, value: 3, fps: 24 },
    'data-security': { factory: pixels, value: .42, fps: 24 },
    accessibility: { factory: superformula, value: 6, fps: 30 },
  };
  const study = studies[kind];
  let dispose: (() => void) | undefined;
  function mount(): void { dispose ??= mountCanvas(canvas!, study.factory, study.value, study.fps); }
  function unmount(): void { dispose?.(); dispose = undefined; }
  window.addEventListener('pagehide', unmount);
  window.addEventListener('pageshow', mount);
  mount();
  if (import.meta.hot) import.meta.hot.dispose(() => {
    unmount();
    window.removeEventListener('pagehide', unmount);
    window.removeEventListener('pageshow', mount);
  });
}
